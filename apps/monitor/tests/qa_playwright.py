# -*- coding: utf-8 -*-
"""
Batería E2E QA de Venecoland Monitor (apps/monitor) con Playwright (Python) + Brave.

Uso normal (la app debe estar levantada en el puerto 8770):

    # Terminal 1 (en apps/monitor):
    pnpm dev                 # o: pnpm build && pnpm start

    # Terminal 2 (en apps/monitor):
    $env:MONITOR_URL = "http://127.0.0.1:8770"   # opcional, es el default
    $env:STAFF_TOKEN = "<token staff>"           # opcional; si falta, el bloque
                                                 # autenticado de Solicitudes se SALTA con aviso
    python tests/qa_playwright.py

Salida: código 0 si todo pasa, 1 si hay algún FAIL. Resumen final ok/FAIL/WARN/SKIP.
Screenshots en tests/shots/.

Variables de entorno:
  MONITOR_URL   Base URL (default http://127.0.0.1:8770)
  STAFF_TOKEN   Token staff para el login bueno de /solicitudes (nunca se imprime)
  QA_TOKEN_OK   Solo "1" si se autoriza CONFIRMAR un rechazo real (muta datos);
                por defecto el flujo de Rechazar se cancela y no muta nada.
  BRAVE_PATH    Ruta a Brave (default C:\\Program Files\\BraveSoftware\\...\\brave.exe)
  QA_HEADED=1   Ejecutar con ventana visible (debug). Por defecto headless.

Contrato verificado: docs/ui-contract.md + fixtures/rules.json (v2.3, Escala de Perfil 1..5).
Este script NO implementa la app ni añade dependencias: solo stdlib + playwright.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
import traceback
import unicodedata
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

# --------------------------------------------------------------------------
# Configuración global (se rellena en main() desde env/args)
# --------------------------------------------------------------------------
MONITOR_ROOT = Path(__file__).resolve().parent.parent
TESTS_DIR = Path(__file__).resolve().parent
SHOTS_DIR = TESTS_DIR / "shots"
FIXTURE_RULES_PATH = MONITOR_ROOT / "fixtures" / "rules.json"
DEFAULT_BRAVE = r"C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe"

BASE_URL = os.environ.get("MONITOR_URL", "http://127.0.0.1:8770").rstrip("/")
STAFF_TOKEN = os.environ.get("STAFF_TOKEN", "").strip()
QA_TOKEN_OK = os.environ.get("QA_TOKEN_OK", "").strip() == "1"
BRAVE_PATH = os.environ.get("BRAVE_PATH", DEFAULT_BRAVE)
HEADED = os.environ.get("QA_HEADED", "").strip() == "1"

FIXTURE_RULES: dict = {}
API_DATA: dict = {}          # payloads /api/* ya descargados (para expectativas UI)
SESSION_COOKIE: str = ""     # cookie de sesion Staff capturada en POST /api/auth/login
REQUESTS_SNAPSHOT: dict | None = None  # {str(id): application} vía POST /api/requests/list

# --------------------------------------------------------------------------
# Registro de resultados + errores de consola
# --------------------------------------------------------------------------
RESULTS: list[dict] = []
CONSOLE_ERRORS: list[dict] = []
CURRENT_PHASE = {"name": "startup"}


def set_phase(name: str) -> None:
    CURRENT_PHASE["name"] = name


def record(status: str, title: str, detail: str = "") -> bool:
    RESULTS.append({"status": status, "title": title, "detail": detail})
    prefix = {"PASS": "OK", "FAIL": "FAIL", "WARN": "WARN", "SKIP": "SKIP", "INFO": "INFO"}.get(status, status)
    line = f"[{prefix}] {title}"
    if detail:
        line += f" — {detail}"
    print(line, flush=True)
    return status != "FAIL"


def check(title: str, ok: bool, detail: str = "") -> bool:
    return record("PASS" if ok else "FAIL", title, detail)


def warn(title: str, detail: str = "") -> bool:
    return record("WARN", title, detail)


def skip(title: str, detail: str = "") -> bool:
    return record("SKIP", title, detail)


def info(title: str, detail: str = "") -> bool:
    return record("INFO", title, detail)


def snippet(text: str, n: int = 160) -> str:
    return " ".join(str(text or "").split())[:n]


def norm(text: str) -> str:
    """Minúsculas y sin acentos, para buscar frases en español de forma tolerante."""
    t = unicodedata.normalize("NFD", str(text or ""))
    t = "".join(c for c in t if unicodedata.category(c) != "Mn")
    return t.lower()


def attach_error_collectors(page, label: str) -> None:
    def on_console(msg):
        if msg.type == "error":
            CONSOLE_ERRORS.append({
                "kind": "console",
                "context": label,
                "phase": CURRENT_PHASE["name"],
                "text": msg.text,
            })

    def on_pageerror(err):
        CONSOLE_ERRORS.append({
            "kind": "pageerror",
            "context": label,
            "phase": CURRENT_PHASE["name"],
            "text": str(err),
        })

    page.on("console", on_console)
    page.on("pageerror", on_pageerror)


# --------------------------------------------------------------------------
# Helpers Playwright
# --------------------------------------------------------------------------
def tid_locator(page, tid: str):
    return page.locator(f'[data-testid="{tid}"]:visible')


def visible_count(page, tid: str) -> int:
    try:
        return tid_locator(page, tid).count()
    except Exception:
        return 0


def wait_until(fn, timeout: float = 8.0, interval: float = 0.25) -> bool:
    deadline = time.time() + timeout
    while True:
        try:
            if fn():
                return True
        except Exception:
            pass
        if time.time() >= deadline:
            return False
        time.sleep(interval)


def wait_visible_tid(page, tid: str, timeout: float = 10.0) -> bool:
    return wait_until(lambda: visible_count(page, tid) > 0, timeout=timeout, interval=0.3)


def tid_text(page, tid: str, timeout_ms: int = 3000) -> str:
    try:
        loc = tid_locator(page, tid).first
        loc.wait_for(state="visible", timeout=timeout_ms)
        return loc.inner_text(timeout=2000)
    except Exception:
        try:
            return page.evaluate(
                "(tid) => { const e=document.querySelector('[data-testid=\"'+tid+'\"]'); return e ? (e.innerText||'') : ''; }",
                tid,
            ) or ""
        except Exception:
            return ""


def body_text(page) -> str:
    try:
        return page.evaluate("() => (document.body ? document.body.innerText : '')") or ""
    except Exception:
        return ""


def screenshot(page, name: str, full_page: bool = True) -> str:
    SHOTS_DIR.mkdir(parents=True, exist_ok=True)
    path = SHOTS_DIR / name
    try:
        page.screenshot(path=str(path), full_page=full_page)
    except Exception:
        try:
            page.screenshot(path=str(path), full_page=False)
        except Exception as exc:
            print(f"  [shot FAIL] {name}: {exc}", flush=True)
            return str(path)
    print(f"  [shot] {path}", flush=True)
    return str(path)


def goto(page, path: str):
    url = BASE_URL + (path if path.startswith("/") else "/" + path)
    page.goto(url, wait_until="domcontentloaded", timeout=30000)
    try:
        page.wait_for_load_state("load", timeout=8000)
    except Exception:
        pass
    page.wait_for_timeout(350)
    return url


def click_tid(page, tid: str, timeout_ms: int = 8000):
    loc = tid_locator(page, tid).first
    loc.wait_for(state="visible", timeout=timeout_ms)
    loc.click(timeout=timeout_ms)


def page_path(page) -> str:
    try:
        p = urlparse(page.url).path
        return p if p else "/"
    except Exception:
        return "/"


def overflow_diff(page) -> int:
    try:
        data = page.evaluate(
            """() => {
              const de = document.documentElement;
              const b = document.body;
              const need = Math.max(de ? de.scrollWidth : 0, b ? b.scrollWidth : 0);
              const have = de ? de.clientWidth : window.innerWidth;
              return need - have;
            }"""
        )
        return int(data)
    except Exception:
        return 9999


def feed_item_info(page, tid: str) -> dict:
    """Cuenta items de un feed: tbody tr, o li/article/tr/[role=row]/ *-item con texto visible."""
    try:
        return page.evaluate(
            """(tid) => {
              const r = document.querySelector('[data-testid="' + tid + '"]');
              if (!r) return {count: -1, text: '', children: 0};
              const isVis = (e) => { const s = getComputedStyle(e); return s.display !== 'none' && s.visibility !== 'hidden' && e.getClientRects().length > 0; };
              const hasText = (e) => (e.innerText || e.textContent || '').trim().length > 0;
              let els;
              if (r.querySelector('tbody')) {
                els = Array.from(r.querySelectorAll('tbody tr'));
              } else {
                els = Array.from(r.querySelectorAll('li, article, tr, [role="row"], [data-testid$="-item"]'))
                  .filter(e => !e.closest('thead'));
              }
              return {
                count: els.filter(e => isVis(e) && hasText(e)).length,
                text: r.innerText || '',
                children: r.children.length
              };
            }""",
            tid,
        )
    except Exception:
        return {"count": -1, "text": "", "children": 0}


def new_page(browser, width: int, height: int, label: str):
    ctx = browser.new_context(
        viewport={"width": width, "height": height},
        locale="es-ES",
    )
    page = ctx.new_page()
    page.set_default_timeout(15000)
    page.set_default_navigation_timeout(30000)
    attach_error_collectors(page, label)
    return ctx, page


def safe_block(name: str, fn, page=None) -> None:
    try:
        fn(page) if page is not None else fn()
    except Exception as exc:  # un bloque roto no debe tumbar el resto
        record("FAIL", f"Bloque «{name}» excepción inesperada", f"{type(exc).__name__}: {exc}")
        traceback.print_exc()
        if page is not None:
            try:
                screenshot(page, f"emergency-{name}.png", full_page=False)
            except Exception:
                pass


# --------------------------------------------------------------------------
# APIs (sin navegador): expectativas + comprobaciones directas
# --------------------------------------------------------------------------
def _capture_session_cookie(headers, path: str) -> None:
    global SESSION_COOKIE
    if "/api/auth/login" not in path:
        return
    try:
        sc = headers.get("Set-Cookie") if headers is not None else None
    except Exception:
        sc = None
    if sc:
        SESSION_COOKIE = sc.split(";")[0].strip()


def api_request(method: str, path: str, body=None, token: str | None = None, timeout: int = 30, no_cookie: bool = False):
    url = BASE_URL + path
    data = None
    headers = {"Accept": "application/json"}
    if SESSION_COOKIE and not no_cookie:
        headers["Cookie"] = SESSION_COOKIE
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        headers["Content-Type"] = "application/json"
    if token:
        headers["X-Requests-Token"] = token
    req = urllib.request.Request(url, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            text = resp.read().decode("utf-8", "replace")
            status = resp.status
            err = ""
            _capture_session_cookie(resp.headers, path)
    except urllib.error.HTTPError as exc:
        status = exc.code
        _capture_session_cookie(getattr(exc, "headers", None), path)
        try:
            text = exc.read().decode("utf-8", "replace")
        except Exception:
            text = ""
        err = str(exc)
    except Exception as exc:  # conexión caída, timeout...
        return None, "", None, f"{type(exc).__name__}: {exc}"
    parsed = None
    try:
        parsed = json.loads(text) if text else None
    except Exception:
        parsed = None
    return status, text, parsed, err


def load_fixture() -> None:
    global FIXTURE_RULES
    try:
        FIXTURE_RULES = json.loads(FIXTURE_RULES_PATH.read_text(encoding="utf-8"))
        info("Fixture rules.json cargado", f"version={FIXTURE_RULES.get('version')} path={FIXTURE_RULES_PATH}")
    except Exception as exc:
        FIXTURE_RULES = {}
        warn("Fixture rules.json no legible (se usan valores esperados hardcodeados)", str(exc))


def expected_level_names() -> dict[int, str]:
    names = {1: "El Pacifista", 2: "El Bromista", 3: "El Saboteador", 4: "El Anarquista", 5: "El Extremista"}
    try:
        for lv in FIXTURE_RULES.get("pranks", {}).get("levels", []) or []:
            names[int(lv.get("id"))] = lv.get("name", names.get(int(lv.get("id")), ""))
    except Exception:
        pass
    return names


FORBIDDEN_API_TOKENS = ["survivor", "warns", "min_hours", "week_ok", "days_no_death"]


def block_apis() -> None:
    set_phase("apis")

    # /api/health
    st, _raw, parsed, err = api_request("GET", "/api/health")
    check("API GET /api/health {ok:true}",
          st == 200 and isinstance(parsed, dict) and parsed.get("ok") is True,
          f"status={st} body={snippet(str(parsed)[:200])} {err}")

    # Sin sesión: APIs protegidas -> 401 (health es la única pública de datos)
    for ep in ["/api/overview", "/api/players", "/api/end", "/api/activity", "/api/rules", "/api/requests/status"]:
        st0, _r0, _p0, _e0 = api_request("GET", ep, no_cookie=True)
        check(f"API sin sesion GET {ep} -> 401", st0 == 401, f"status={st0}")
    st0, _r0, _p0, _e0 = api_request("POST", "/api/requests/list", body={}, no_cookie=True)
    check("API sin sesion POST /api/requests/list -> 401", st0 == 401, f"status={st0}")

    # Login API: clave mala -> 401; clave Staff -> 200 + cookie httpOnly
    if STAFF_TOKEN:
        st0, _r0, _p0, _e0 = api_request("POST", "/api/auth/login", body={"key": "clave-mala-qa-no-valida-123"}, no_cookie=True)
        check("API login clave mala -> 401", st0 == 401, f"status={st0}")
        st1, _r1, _p1, _e1 = api_request("POST", "/api/auth/login", body={"key": STAFF_TOKEN}, no_cookie=True)
        check("API login clave Staff -> 200 + cookie de sesion",
              st1 == 200 and bool(SESSION_COOKIE), f"status={st1} cookie={'si' if SESSION_COOKIE else 'no'}")
    else:
        warn("API login Staff: STAFF_TOKEN no definido (se salta; el gate sin sesion ya se verifico)")

    # /api/requests/status (con sesión)
    st, _raw, parsed, err = api_request("GET", "/api/requests/status")
    enabled = parsed.get("enabled") if isinstance(parsed, dict) else None
    API_DATA["requests_enabled"] = enabled if isinstance(enabled, bool) else None
    check("API GET /api/requests/status {enabled:bool} con sesion",
          st == 200 and isinstance(enabled, bool),
          f"status={st} enabled={enabled!r} {err}")

    # /api/rules versión 2.3
    st, _raw, parsed, err = api_request("GET", "/api/rules")
    if st == 200 and isinstance(parsed, dict):
        check("API GET /api/rules version 2.3", str(parsed.get("version")) == "2.3",
              f"version={parsed.get('version')!r}")
        levels = ((parsed.get("pranks") or {}).get("levels") if isinstance(parsed.get("pranks"), dict) else None) or parsed.get("levels")
        ids = []
        warn5 = ""
        if isinstance(levels, list):
            for lv in levels:
                try:
                    ids.append(int(lv.get("id")))
                    if int(lv.get("id")) == 5:
                        warn5 = str(lv.get("warning") or "")
                except Exception:
                    pass
        check("API /api/rules pranks.levels ids 1..5", sorted(ids) == [1, 2, 3, 4, 5], f"ids={ids}")
        check("API /api/rules nivel 5 warning EC4", "Acepto bromas destructivas" in warn5,
              snippet(warn5, 120))
        API_DATA["rules"] = parsed
    elif st == 200:
        check("API GET /api/rules version 2.3", False, f"respuesta no es objeto JSON: {snippet(_raw)}")
    else:
        fixture_v = FIXTURE_RULES.get("version") if FIXTURE_RULES else "(sin fixture)"
        warn("API GET /api/rules no disponible (se acepta fixture local como referencia)",
             f"status={st} {err}; fixture version={fixture_v}")
        if FIXTURE_RULES:
            check("Fixture local rules.json version 2.3", str(fixture_v) == "2.3", f"version={fixture_v!r}")

    # Textos prohibidos en endpoints públicos de datos
    for key, path_ep in [("overview", "/api/overview"), ("players", "/api/players"),
                         ("end", "/api/end"), ("activity", "/api/activity")]:
        st, raw, parsed, err = api_request("GET", path_ep)
        if st != 200:
            record("FAIL", f"API GET {path_ep} disponible", f"status={st} {err}")
            continue
        API_DATA[key] = parsed
        lowered = (raw or "").lower()
        found = [tok for tok in FORBIDDEN_API_TOKENS if tok in lowered]
        check(f"API {path_ep} sin textos prohibidos {FORBIDDEN_API_TOKENS}",
              not found, f"encontrados={found}" if found else "limpio")

    # Resumen informativo de expectativas para UI (datos reales pueden venir vacíos)
    try:
        ov = API_DATA.get("overview") or {}
        recent = (ov.get("recent") or {}) if isinstance(ov, dict) else {}
        info("Expectativas API para UI",
             f"recent.deaths={len(recent.get('deaths') or [])} recent.pvp={len(recent.get('pvp') or [])} "
             f"enabled_requests={API_DATA.get('requests_enabled')}")
    except Exception:
        pass


def fetch_requests_snapshot(notify: bool = False):
    """POST /api/requests/list con el token staff. Devuelve {str(id): app} o None. No muta nada."""
    global REQUESTS_SNAPSHOT
    if not STAFF_TOKEN:
        return None
    st, _raw, parsed, err = api_request("POST", "/api/requests/list", body={}, token=STAFF_TOKEN)
    apps = None
    if st == 200 and parsed is not None:
        if isinstance(parsed, dict):
            apps = parsed.get("applications") or parsed.get("requests") or parsed.get("items")
        elif isinstance(parsed, list):
            apps = parsed
    if isinstance(apps, list):
        snap = {}
        for app in apps:
            if isinstance(app, dict) and app.get("id") is not None:
                snap[str(app.get("id"))] = app
        REQUESTS_SNAPSHOT = snap
        return snap
    if notify:
        warn("API POST /api/requests/list no usable para expectativas (la UI manda)",
             f"status={st} {err} body={snippet(_raw, 140)}")
    return None


def snapshot_status_map() -> dict:
    snap = REQUESTS_SNAPSHOT or {}
    return {k: str(v.get("status")) for k, v in snap.items() if isinstance(v, dict)}


# --------------------------------------------------------------------------
# Intro
# --------------------------------------------------------------------------
def overlay_visible(page) -> bool:
    return visible_count(page, "intro-overlay") > 0


def ensure_intro_dismissed(page, prefer_skip: bool = False) -> bool:
    """Salvavidas entre bloques: si el overlay sigue ahí, Saltar o golpear el bloque (el pico mina solo)."""
    for _ in range(20):
        if not overlay_visible(page):
            return True
        try:
            if prefer_skip and visible_count(page, "intro-skip") > 0:
                click_tid(page, "intro-skip", timeout_ms=3000)
            elif visible_count(page, "intro-block") > 0:
                tid_locator(page, "intro-block").first.click(timeout=2000)
            elif visible_count(page, "intro-skip") > 0:
                click_tid(page, "intro-skip", timeout_ms=3000)
            else:
                page.wait_for_timeout(300)
                continue
        except Exception:
            page.wait_for_timeout(300)
        page.wait_for_timeout(350)
    return not overlay_visible(page)


def login_via_ui(page, token: str | None = None) -> bool:
    """Login Staff en /login (cookie de sesion). Devuelve True si sale de /login."""
    tok = token or STAFF_TOKEN
    if not tok:
        return False
    try:
        try:
            page.wait_for_load_state("networkidle", timeout=8000)
        except Exception:
            pass
        page.wait_for_timeout(1200)
        inp = page.locator('[data-testid="login-key-input"]:visible').first
        inp.wait_for(state="visible", timeout=12000)
        for _attempt in range(3):
            try:
                inp.fill(tok)
                # Esperar a que React habilite el boton (input controlado) antes de clicar.
                wait_until(lambda: not page.locator('[data-testid="login-submit"]:visible').first.is_disabled()
                           if visible_count(page, "login-submit") > 0 else False, timeout=10, interval=0.25)
                click_tid(page, "login-submit")
            except Exception:
                # El click puede lanzar si la navegacion corta la accion: se verifica por URL abajo.
                pass
            if wait_until(lambda: page_path(page) != "/login", timeout=10, interval=0.3):
                return True
    except Exception:
        return page_path(page) != "/login"
    return page_path(page) != "/login"


def block_intro_desktop(page) -> None:
    set_phase("intro-desktop")
    goto(page, "/")
    ok_gate = wait_visible_tid(page, "login-form", timeout=12)
    check("Intro desktop: sin sesion redirige a /login (gate Staff)",
          ok_gate and page_path(page) == "/login", f"url={page.url}")
    if not STAFF_TOKEN:
        skip("Intro desktop tras login (STAFF_TOKEN no definido)")
        return
    if ok_gate:
        logged = login_via_ui(page)
        check("Intro desktop: login Staff OK", bool(logged), f"url={page.url}")
    ok_overlay = wait_visible_tid(page, "intro-overlay", timeout=10)
    already_revealed = False
    if not ok_overlay:
        try:
            seen_now = page.evaluate("() => localStorage.getItem('vc_intro_seen')")
        except Exception:
            seen_now = None
        already_revealed = seen_now == "1" and visible_count(page, "banner-hero") > 0
        if already_revealed:
            info("Intro desktop: overlay auto-completado durante la navegacion post-login (seen=1, web revelada)")
    check("Intro desktop: overlay visible en primera visita o auto-completado tras login", ok_overlay or already_revealed)
    ok_block = (wait_visible_tid(page, "intro-block", timeout=6) if ok_overlay else already_revealed)
    check("Intro desktop: intro-block visible (o auto-completado tras login)", ok_block)
    screenshot(page, "01-intro-first-desktop.png", full_page=False)
    if not ok_overlay and not already_revealed:
        return

    # El pico mina solo; los clicks en el bloque aceleran. Al romperse se revela la web (sin banner intermedio).
    revealed = False
    for _ in range(16):
        if not overlay_visible(page):
            revealed = True
            break
        if visible_count(page, "intro-block") > 0:
            try:
                tid_locator(page, "intro-block").first.click(timeout=1800)
            except Exception:
                pass
            page.wait_for_timeout(400)
        else:
            page.wait_for_timeout(300)
    if not revealed:
        revealed = wait_until(lambda: not overlay_visible(page), timeout=6, interval=0.3)

    check("Intro desktop: al romperse el bloque se revela la web sin paso intermedio",
          revealed, f"overlayVisible={overlay_visible(page)}")
    check("Intro desktop: sin paso intermedio (no hay intro-enter ni intro-banner)",
          visible_count(page, "intro-enter") == 0 and visible_count(page, "intro-banner") == 0)

    if revealed:
        screenshot(page, "02-intro-banner-desktop.png", full_page=False)
        entered_via = "bloque roto (revela web)"
    elif visible_count(page, "intro-skip") > 0:
        warn("Intro desktop: el bloque no llegó a banner; se usa Saltar como fallback")
        click_tid(page, "intro-skip")
        entered_via = "Saltar (fallback)"
    else:
        record("FAIL", "Intro desktop: ni intro-enter ni intro-skip disponibles para salir")
        return

    gone = wait_until(lambda: not overlay_visible(page), timeout=6)
    check(f"Intro desktop: overlay desaparece tras {entered_via}", gone)
    try:
        seen = page.evaluate("() => localStorage.getItem('vc_intro_seen')")
    except Exception:
        seen = None
    check("Intro desktop: localStorage vc_intro_seen=1", seen == "1", f"valor={seen!r}")

    # Al recargar NO debe reaparecer
    page.reload(wait_until="domcontentloaded", timeout=30000)
    try:
        page.wait_for_load_state("load", timeout=8000)
    except Exception:
        pass
    page.wait_for_timeout(900)
    check("Intro desktop: al recargar NO reaparece el overlay", not overlay_visible(page))


def block_intro_mobile_skip(page) -> None:
    set_phase("intro-mobile")
    goto(page, "/")
    ok_gate = wait_visible_tid(page, "login-form", timeout=12)
    check("Intro móvil: sin sesion redirige a /login (gate Staff)",
          ok_gate and page_path(page) == "/login", f"url={page.url}")
    if not STAFF_TOKEN:
        skip("Intro movil tras login (STAFF_TOKEN no definido)")
        return
    if ok_gate:
        logged = login_via_ui(page)
        check("Intro móvil: login Staff OK", bool(logged), f"url={page.url}")
    ok_overlay = wait_visible_tid(page, "intro-overlay", timeout=10)
    already_revealed_m = False
    if not ok_overlay:
        try:
            seen_now_m = page.evaluate("() => localStorage.getItem('vc_intro_seen')")
        except Exception:
            seen_now_m = None
        already_revealed_m = seen_now_m == "1" and visible_count(page, "banner-hero") > 0
        if already_revealed_m:
            info("Intro móvil: overlay auto-completado durante la navegacion post-login (seen=1, web revelada)")
    check("Intro móvil: overlay visible en primera visita o auto-completado tras login", ok_overlay or already_revealed_m)
    check("Intro móvil: intro-block visible (o auto-completado tras login)",
          (visible_count(page, "intro-block") > 0) if ok_overlay else already_revealed_m)
    screenshot(page, "01-intro-first-mobile.png", full_page=False)
    if not ok_overlay and not already_revealed_m:
        return
    if already_revealed_m and not ok_overlay:
        gone = True
        try:
            seen = page.evaluate("() => localStorage.getItem('vc_intro_seen')")
        except Exception:
            seen = None
        check("Intro móvil: overlay desaparece (auto-completado tras login)", gone)
        check("Intro móvil: localStorage vc_intro_seen=1", seen == "1", f"valor={seen!r}")
        page.reload(wait_until="domcontentloaded", timeout=30000)
        page.wait_for_timeout(900)
        check("Intro móvil: al recargar NO reaparece el overlay", not overlay_visible(page))
        return
    if visible_count(page, "intro-skip") > 0:
        click_tid(page, "intro-skip")
        via = "Saltar"
    else:
        # Sin Saltar visible: romper bloque -> Entrar (o Saltar si aparece)
        ensure_intro_dismissed(page, prefer_skip=False)
        via = "fallback bloque->Entrar/Saltar"
    gone = wait_until(lambda: not overlay_visible(page), timeout=6)
    check(f"Intro móvil: overlay desaparece ({via})", gone)
    try:
        seen = page.evaluate("() => localStorage.getItem('vc_intro_seen')")
    except Exception:
        seen = None
    check("Intro móvil: localStorage vc_intro_seen=1", seen == "1", f"valor={seen!r}")
    if gone:
        page.reload(wait_until="domcontentloaded", timeout=30000)
        page.wait_for_timeout(900)
        check("Intro móvil: al recargar NO reaparece el overlay", not overlay_visible(page))


# --------------------------------------------------------------------------
# Inicio
# --------------------------------------------------------------------------
EMOJI_RE = re.compile("[\U0001F000-\U0001FAFF\u2600-\u27BF\u2300-\u23FF\u2B00-\u2BFF\uFE0F]")
END_SUMMARY_FORBIDDEN = [
    ("supervivientes", r"superviv"), ("14 días", r"14\s*dias"), ("shulkers", r"shulker"),
    ("auto-unlock", r"auto[- ]unlock"), ("3h", r"\b3h\b"), ("OK", r"\bok\b"),
    ("BAJO", r"\bbajo\b"), ("warns", r"\bwarns\b"),
]
END_SPOILERS = [
    ("supervivientes/survivor", r"superviv|survivor"), ("14 días", r"14\s*dias"),
    ("shulkers", r"shulker"), ("auto-unlock", r"auto[- ]unlock"), ("3h", r"\b3h\b"),
    ("warns/min_hours/week_ok/days_no_death", r"warns|min_hours|week_ok|days_no_death"),
]


def recent_expected(key: str):
    try:
        ov = API_DATA.get("overview") or {}
        recent = (ov.get("recent") or {}) if isinstance(ov, dict) else {}
        val = recent.get(key)
        return len(val) if isinstance(val, list) else None
    except Exception:
        return None


def activity_expected(key: str):
    try:
        act = API_DATA.get("activity") or {}
        if isinstance(act, dict):
            val = act.get(key)
            if isinstance(val, list):
                return len(val)
    except Exception:
        pass
    return None


def block_home(page) -> None:
    set_phase("home-desktop")
    if page_path(page) != "/" or not page.url.startswith(BASE_URL):
        goto(page, "/")
    if overlay_visible(page):
        info("Inicio: overlay residual, se intenta cerrar antes de medir la Home")
        ensure_intro_dismissed(page)

    ok_banner = wait_visible_tid(page, "banner-hero", timeout=15)
    check("Inicio: banner-hero visible", ok_banner)
    if ok_banner:
        banner_info = {}
        try:
            banner_info = page.evaluate(
                """() => {
                  const root = document.querySelector('[data-testid="banner-hero"]');
                  if (!root) return {};
                  const img = root.tagName === 'IMG' ? root : root.querySelector('img');
                  return img ? {src: img.currentSrc || img.src || '', nat: img.naturalWidth || 0, complete: !!img.complete, alt: img.alt || ''}
                             : {src: '', nat: 0, complete: false, alt: '', noImg: true};
                }"""
            ) or {}
        except Exception:
            banner_info = {}
        src = str(banner_info.get("src") or "")
        check("Inicio: banner.jpg cargada (naturalWidth>0)",
              "banner.jpg" in src and int(banner_info.get("nat") or 0) > 0,
              f"src={snippet(src, 120)} naturalWidth={banner_info.get('nat')}")

    # stat-cards: 6 tarjetas y sin skeleton pendiente dentro del contenedor
    def stats_state():
        try:
            return page.evaluate(
                """() => {
                  const box = document.querySelector('[data-testid="stat-cards"]');
                  if (!box) return {total: -1, skel: -1, visibleCards: 0};
                  const cards = Array.from(box.querySelectorAll('[data-testid="stat-card"]'));
                  const skel = Array.from(box.querySelectorAll('[data-testid="skeleton"], .skeleton'))
                    .filter(e => { const s = getComputedStyle(e); return s.display !== 'none' && s.visibility !== 'hidden' && e.getClientRects().length > 0; });
                  return {total: cards.length, skel: skel.length, visibleCards: cards.filter(e => e.getClientRects().length > 0).length};
                }"""
            )
        except Exception:
            return {"total": -1, "skel": -1, "visibleCards": 0}

    ready = wait_until(lambda: (lambda s: s.get("total") == 6 and s.get("skel") == 0)(stats_state()), timeout=18, interval=0.4)
    stt = stats_state()
    check("Inicio: stat-cards con 6 stat-card sin skeleton pendiente",
          bool(ready), f"stat-card={stt.get('total')} visibles={stt.get('visibleCards')} skeleton={stt.get('skel')}")

    # end-summary: expedición, sin spoilers prohibidos
    if wait_visible_tid(page, "end-summary", timeout=12):
        txt = tid_text(page, "end-summary")
        nt = norm(txt)
        check("Inicio: end-summary con texto de sorpresa (sin expedicion ni fecha)", "sorpresa" in nt, snippet(txt, 160))
        found = [label for label, pat in END_SUMMARY_FORBIDDEN if re.search(pat, nt)]
        check("Inicio: end-summary SIN supervivientes/14 días/shulkers/auto-unlock/3h/OK/BAJO/warns",
              not found, f"encontrados={found}" if found else "limpio")
    else:
        record("FAIL", "Inicio: end-summary visible")

    check("Inicio: server-info visible", wait_visible_tid(page, "server-info", timeout=10))
    check("Inicio: weekly-activity visible", wait_visible_tid(page, "weekly-activity", timeout=10))

    ok_rank = wait_visible_tid(page, "rankings", timeout=12)
    check("Inicio: rankings visible", ok_rank)
    tabs = ["playtime", "pvp", "deaths", "blocks"]
    missing_tabs = [t for t in tabs if visible_count(page, f"ranking-tab-{t}") == 0]
    check("Inicio: ranking-tab-playtime/pvp/deaths/blocks presentes", not missing_tabs,
          f"faltan={missing_tabs}" if missing_tabs else "4 tabs")
    check("Inicio: rankings-table visible", wait_visible_tid(page, "rankings-table", timeout=10))
    for t in tabs:
        if visible_count(page, f"ranking-tab-{t}") == 0:
            continue
        try:
            click_tid(page, f"ranking-tab-{t}", timeout_ms=5000)
            ok_table = wait_visible_tid(page, "rankings-table", timeout=6)
            record("PASS" if ok_table else "FAIL", f"Inicio: tab ranking {t} accionable y tabla sigue visible")
        except Exception as exc:
            record("FAIL", f"Inicio: tab ranking {t} accionable", str(exc))

    for tid, key in [("recent-deaths", "deaths"), ("recent-pvp", "pvp")]:
        if not wait_visible_tid(page, tid, timeout=10):
            record("FAIL", f"Inicio: {tid} visible")
            continue
        finfo = feed_item_info(page, tid)
        expected = recent_expected(key)
        if expected is not None and expected > 0:
            check(f"Inicio: {tid} con items (API={expected})", int(finfo.get("count") or 0) > 0,
                  f"items DOM={finfo.get('count')} texto={snippet(finfo.get('text'), 120)}")
        else:
            check(f"Inicio: {tid} visible (API sin items: se acepta estado vacío)",
                  True, f"items DOM={finfo.get('count')} expectedAPI={expected} texto={snippet(finfo.get('text'), 120)}")

    text_body = body_text(page)
    m = EMOJI_RE.search(text_body)
    if m:
        ch = m.group(0)
        check("Inicio: sin emojis en el texto visible", False,
              f"encontrado U+{ord(ch[0]):04X} en «{snippet(text_body[max(0, m.start()-40):m.start()+40])}»")
    else:
        check("Inicio: sin emojis en el texto visible", True)

    screenshot(page, "03-home-desktop.png", full_page=True)


# --------------------------------------------------------------------------
# Navegación desktop (sidebar + breadcrumb) y shell
# --------------------------------------------------------------------------
def block_desktop_nav(page) -> None:
    set_phase("nav-desktop")
    if overlay_visible(page):
        ensure_intro_dismissed(page)
    goto(page, "/")
    check("Shell desktop: sidebar visible", wait_visible_tid(page, "sidebar", timeout=8))
    check("Shell desktop: header visible", visible_count(page, "header") > 0)
    check("Shell desktop: breadcrumb visible", visible_count(page, "breadcrumb") > 0)
    check("Shell desktop: footer presente", page.locator('[data-testid="footer"]').count() > 0)
    check("Shell desktop: copy-ip visible", visible_count(page, "copy-ip") > 0)

    cta = {}
    try:
        cta = page.evaluate(
            """() => {
              const e = document.querySelector('[data-testid="cta-invite"]');
              if (!e) return {};
              const a = e.tagName === 'A' ? e : e.closest('a');
              return a ? {href: a.href || '', target: a.target || '', rel: a.rel || ''} : {href: '', target: '', rel: '', noAnchor: true};
            }"""
        ) or {}
    except Exception:
        cta = {}
    check("Shell desktop: cta-invite -> invitación, _blank y noopener",
          "invitacion.delfostrading.com" in str(cta.get("href") or "") and cta.get("target") == "_blank" and "noopener" in str(cta.get("rel") or ""),
          f"href={cta.get('href')} target={cta.get('target')} rel={cta.get('rel')}")

    routes = [
        ("jugadores", "/jugadores", ["jugador"]),
        ("actividad", "/actividad", ["actividad"]),
        ("reglas", "/reglas", ["regla"]),
        ("end", "/end", ["end"]),
        ("solicitudes", "/solicitudes", ["solicitud"]),
        ("inicio", "/", ["inicio"]),
    ]
    for vista, path, labels in routes:
        tid = f"sidebar-link-{vista}"
        if visible_count(page, tid) == 0:
            record("FAIL", f"Nav desktop: sidebar-link-{vista} visible")
            try:
                goto(page, path)
            except Exception:
                pass
            continue
        try:
            click_tid(page, tid)
        except Exception as exc:
            record("FAIL", f"Nav desktop: click sidebar-link-{vista}", str(exc))
            try:
                goto(page, path)
            except Exception:
                pass
            continue

        def url_ok(p=path):
            cur = page_path(page)
            return cur == p if p == "/" else cur.startswith(p)

        if not wait_until(url_ok, timeout=9, interval=0.3):
            record("FAIL", f"Nav desktop: sidebar-link-{vista} lleva a {path}", f"url={page.url}")
            continue
        page.wait_for_timeout(700)
        bc = tid_text(page, "breadcrumb") if visible_count(page, "breadcrumb") > 0 else ""
        nbc = norm(bc)
        ok_bc = any(lbl in nbc for lbl in labels)
        path_txt = path
        check(f"Nav desktop: sidebar-link-{vista} + breadcrumb actualizado ({path_txt})",
              ok_bc, f"breadcrumb=«{snippet(bc, 100)}» url={page.url}")
        if vista == "jugadores":
            screenshot(page, "04-nav-jugadores-desktop.png", full_page=True)
        elif vista == "reglas":
            screenshot(page, "05-nav-reglas-desktop.png", full_page=True)


# --------------------------------------------------------------------------
# Jugadores
# --------------------------------------------------------------------------
def api_players_map() -> dict:
    out = {}
    try:
        data = API_DATA.get("players")
        lst = data.get("players") if isinstance(data, dict) else data
        if isinstance(lst, list):
            for p in lst:
                if isinstance(p, dict) and p.get("name"):
                    out[str(p.get("name"))] = p
    except Exception:
        pass
    return out


def player_card_names(page) -> list:
    try:
        return page.locator('[data-testid="player-card"]:visible').evaluate_all(
            "els => els.map(e => e.getAttribute('data-player') || ((e.innerText||'').split(String.fromCharCode(10))[0] || '').trim())"
        ) or []
    except Exception:
        return []


def player_card_attrs(page) -> list:
    try:
        return page.locator('[data-testid="player-card"]:visible').evaluate_all(
            "els => els.map(e => e.getAttribute('data-player'))"
        ) or []
    except Exception:
        return []


def select_sort_option(page, kind: str) -> tuple[bool, str]:
    """kind: 'deaths' | 'blocks'. Busca la opción del select por valor/texto."""
    info_sel = {}
    try:
        info_sel = page.evaluate(
            """() => {
              const e = document.querySelector('[data-testid="player-sort"]');
              if (!e) return {};
              return {tag: e.tagName, options: Array.from(e.options || []).map(o => ({value: o.value, text: (o.text || '').trim()}))};
            }"""
        ) or {}
    except Exception:
        info_sel = {}
    options = info_sel.get("options") or []
    needles = ["death", "muerte"] if kind == "deaths" else ["block", "bloque"]
    chosen = None
    for opt in options:
        hay = f"{opt.get('value','')} {opt.get('text','')}".lower()
        if any(n in hay for n in needles):
            chosen = opt
            break
    if not options and info_sel.get("tag") == "SELECT":
        return False, "select sin opciones"
    if info_sel.get("tag") not in (None, "SELECT") and not options:
        #posible dropdown custom: se intenta por texto visible
        word = "muerte" if kind == "deaths" else "bloque"
        try:
            click_tid(page, "player-sort")
            page.wait_for_timeout(400)
            page.get_by_text(re.compile(word, re.I)).first.click(timeout=4000)
            return True, f"custom dropdown -> {word}"
        except Exception as exc:
            return False, f"no se pudo elegir opción {kind}: {exc}"
    if chosen is None:
        return False, f"sin opción {kind} en {options}"
    try:
        tid_locator(page, "player-sort").first.select_option(value=str(chosen.get("value")))
        return True, f"value={chosen.get('value')!r} text={chosen.get('text')!r}"
    except Exception as exc:
        return False, f"select_option({chosen.get('value')!r}) falló: {exc}"


def block_jugadores(page) -> None:
    set_phase("jugadores")
    goto(page, "/jugadores")
    check("Jugadores: players-grid visible", wait_visible_tid(page, "players-grid", timeout=15))
    check("Jugadores: player-search visible", wait_visible_tid(page, "player-search", timeout=10))
    check("Jugadores: player-sort visible", wait_visible_tid(page, "player-sort", timeout=10))

    names0 = player_card_names(page)
    attrs0 = player_card_attrs(page)
    info("Jugadores: estado inicial", f"cards={len(names0)} names={names0[:6]}")
    if names0:
        check("Jugadores: player-card con data-player", all(bool(a) for a in attrs0),
              f"attrs={attrs0[:6]}")

    # --- Búsqueda ---------------------------------------------------------
    search_loc = tid_locator(page, "player-search").first
    if names0:
        target = str(names0[0])
        try:
            search_loc.fill(target)
        except Exception:
            search_loc.click()
            search_loc.press_sequentially(target)
        wait_until(lambda: len(player_card_names(page)) <= len(names0), timeout=4, interval=0.3)
        page.wait_for_timeout(600)
        names_f = player_card_names(page)
        ok_filter = len(names_f) >= 1 and all(norm(target) in norm(str(n)) or norm(str(n)) in norm(target) for n in names_f)
        check("Jugadores: player-search filtra por nombre", bool(ok_filter),
              f"query=«{target}» antes={[str(n) for n in names0[:5]]} después={[str(n) for n in names_f[:5]]}")
        # Sin resultados
        try:
            search_loc.fill("zzqqqa_noplayer_123")
        except Exception:
            pass
        wait_until(lambda: len(player_card_names(page)) == 0, timeout=4, interval=0.3)
        page.wait_for_timeout(500)
        grid_txt = tid_text(page, "players-grid")
        check("Jugadores: búsqueda sin resultados -> 0 cards (estado vacío aceptado)",
              len(player_card_names(page)) == 0 and visible_count(page, "players-grid") > 0,
              f"grid=«{snippet(grid_txt, 120)}»")
        # Restaurar
        try:
            search_loc.fill("")
        except Exception:
            pass
        wait_until(lambda: len(player_card_names(page)) == len(names0), timeout=4, interval=0.3)
        check("Jugadores: limpiar búsqueda restaura las cards",
              len(player_card_names(page)) == len(names0), f"cards={len(player_card_names(page))}")
    else:
        try:
            search_loc.fill("zzqqqa_noplayer_123")
            page.wait_for_timeout(600)
        except Exception:
            pass
        check("Jugadores: con 0 jugadores la búsqueda no rompe (sigue vacío)",
              len(player_card_names(page)) == 0 and visible_count(page, "players-grid") > 0)

    # --- Ordenación --------------------------------------------------------
    pmap = api_players_map()
    if len(names0) >= 2:
        for kind, api_key in [("deaths", "deaths"), ("blocks", "blocks_broken")]:
            before = player_card_names(page)
            ok_sel, det_sel = select_sort_option(page, kind)
            if not ok_sel:
                record("FAIL", f"Jugadores: player-sort puede elegir orden por {kind}", det_sel)
                continue
            wait_until(lambda b=before: player_card_names(page) != b, timeout=3, interval=0.3)
            page.wait_for_timeout(500)
            ordered = [str(n) for n in player_card_names(page)]
            if pmap and all(n in pmap for n in ordered):
                def metric(nm, key=api_key):
                    p = pmap.get(nm, {})
                    v = p.get(key)
                    if v is None and key == "blocks_broken":
                        v = p.get("blocks") or p.get("blocks_mined") or 0
                    try:
                        return float(v or 0)
                    except Exception:
                        return 0.0
                seq = [metric(nm) for nm in ordered]
                mono_dec = all(seq[i] >= seq[i + 1] for i in range(len(seq) - 1))
                mono_inc = all(seq[i] <= seq[i + 1] for i in range(len(seq) - 1))
                check(f"Jugadores: player-sort ordena por {kind}", bool(mono_dec or mono_inc),
                      f"{det_sel}; orden={ordered[:6]} valores={seq[:6]}")
            else:
                warn(f"Jugadores: orden por {kind} aplicado pero sin mapa API para verificar monotonicidad",
                     f"{det_sel}; orden={ordered[:6]}")
    else:
        skip("Jugadores: ordenación deaths/blocks (requiere >=2 jugadores o aviso de vacío)",
             f"cards={len(names0)}; se ejercita el select sin romper" if len(names0) == 1 else "0 jugadores (estado vacío)")
        if visible_count(page, "player-sort") > 0:
            try:
                select_sort_option(page, "deaths")
                page.wait_for_timeout(400)
            except Exception:
                pass

    screenshot(page, "06-jugadores.png", full_page=True)

    # --- Dialog de ficha ---------------------------------------------------
    names_now = player_card_names(page)
    if not names_now:
        skip("Jugadores: player-dialog (sin jugadores para abrir ficha)")
        return
    try:
        page.locator('[data-testid="player-card"]:visible').first.click(timeout=8000)
    except Exception as exc:
        record("FAIL", "Jugadores: click en player-card", str(exc))
        return
    ok_dialog = wait_visible_tid(page, "player-dialog", timeout=12)
    check("Jugadores: player-card abre player-dialog", ok_dialog)
    if ok_dialog:
        screenshot(page, "07-jugadores-dialog.png", full_page=False)
        dtext = tid_text(page, "player-dialog")
        nd = norm(dtext)
        missing = []
        if "esta semana" not in nd:
            missing.append("«Esta semana»")
        if "hora" not in nd:
            missing.append("horas")
        if "stats4us" not in nd:
            missing.append("Stats4Us")
        check("Jugadores: dialog con Esta semana/horas y Stats4Us", not missing,
              f"faltan={missing}" if missing else snippet(dtext, 140))
        check("Jugadores: player-dialog-close presente", visible_count(page, "player-dialog-close") > 0)
        page.keyboard.press("Escape")
        closed = wait_until(lambda: visible_count(page, "player-dialog") == 0, timeout=6, interval=0.3)
        if not closed and visible_count(page, "player-dialog-close") > 0:
            try:
                click_tid(page, "player-dialog-close")
            except Exception:
                pass
            closed = wait_until(lambda: visible_count(page, "player-dialog") == 0, timeout=4, interval=0.3)
        check("Jugadores: Escape cierra el dialog", bool(closed))


# --------------------------------------------------------------------------
# Actividad
# --------------------------------------------------------------------------
def block_actividad(page) -> None:
    set_phase("actividad")
    goto(page, "/actividad")
    feeds = [("feed-deaths", "deaths"), ("feed-pvp", "pvp"),
             ("feed-sessions", "sessions"), ("feed-advancements", "advancements")]
    missing = [tid for tid, _k in feeds if not wait_visible_tid(page, tid, timeout=12)]
    check("Actividad: feeds deaths/pvp/sessions/advancements visibles", not missing,
          f"faltan={missing}" if missing else "4 feeds")
    for tid, key in feeds:
        if visible_count(page, tid) == 0:
            continue
        finfo = feed_item_info(page, tid)
        expected = activity_expected(key)
        if expected is not None and expected > 0:
            check(f"Actividad: {tid} con items (API={expected})", int(finfo.get("count") or 0) > 0,
                  f"items DOM={finfo.get('count')} texto={snippet(finfo.get('text'), 120)}")
        else:
            check(f"Actividad: {tid} visible (API sin items: estado vacío aceptado)", True,
                  f"items DOM={finfo.get('count')} expectedAPI={expected}")
    txt = norm(body_text(page))
    check("Actividad: SIN amonestaciones en la página", "amonestac" not in txt,
          "se menciona amonestación" if "amonestac" in txt else "limpio")
    screenshot(page, "08-actividad.png", full_page=True)


# --------------------------------------------------------------------------
# Reglas
# --------------------------------------------------------------------------
def block_reglas(page) -> None:
    set_phase("reglas")
    goto(page, "/reglas")
    check("Reglas: rules-content visible", wait_visible_tid(page, "rules-content", timeout=15))

    cards = []
    try:
        cards = page.evaluate(
            """() => Array.from(document.querySelectorAll('[data-testid="prank-level-card"]'))
              .map(e => ({level: e.getAttribute('data-level'), text: (e.innerText || '').trim()}))"""
        ) or []
    except Exception:
        cards = []
    levels = []
    for c in cards:
        try:
            levels.append(int(c.get("level")))
        except Exception:
            levels.append(None)
    check("Reglas: 5 prank-level-card con data-level 1..5",
          len(cards) == 5 and sorted([x for x in levels if x is not None]) == [1, 2, 3, 4, 5],
          f"cards={len(cards)} levels={levels}")

    exp_names = expected_level_names()
    missing_names = []
    for c in cards:
        try:
            lv = int(c.get("level"))
        except Exception:
            continue
        exp = exp_names.get(lv, "")
        if exp and norm(exp) not in norm(c.get("text") or ""):
            missing_names.append(f"nivel {lv}: falta «{exp}»")
    check("Reglas: nombres de la Escala de Perfil por nivel (fixture v2.3)",
          not missing_names, "; ".join(missing_names) if missing_names else "nombres OK")

    # prank-warning: SOLO nivel 5, texto EC4
    warn_info = {}
    try:
        warn_info = page.evaluate(
            """() => {
              const all = Array.from(document.querySelectorAll('[data-testid="prank-warning"]'));
              const w = all[0] || null;
              if (!w) return {count: 0, text: '', level: null};
              let card = w.closest('[data-testid="prank-level-card"]');
              let level = card ? card.getAttribute('data-level') : null;
              if (!card) {
                const cards = Array.from(document.querySelectorAll('[data-testid="prank-level-card"]'));
                for (const c of cards) {
                  if (w.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_PRECEDING) level = c.getAttribute('data-level');
                }
              }
              let othersWithWarning = 0;
              for (const c of document.querySelectorAll('[data-testid="prank-level-card"]')) {
                if (c.getAttribute('data-level') !== '5' && c.querySelector('[data-testid="prank-warning"]')) othersWithWarning++;
              }
              return {count: all.length, text: (w.innerText || '').trim(), level: level, others: othersWithWarning};
            }"""
        ) or {}
    except Exception:
        warn_info = {}
    wlevel = str(warn_info.get("level")) if warn_info.get("level") is not None else None
    check("Reglas: prank-warning SOLO en nivel 5",
          int(warn_info.get("count") or 0) == 1 and wlevel == "5" and int(warn_info.get("others") or 0) == 0,
          f"count={warn_info.get('count')} nivel={wlevel} otrosNivelesConWarning={warn_info.get('others')}")
    check("Reglas: prank-warning texto EC4 «Acepto bromas destructivas»",
          "acepto bromas destructivas" in norm(warn_info.get("text") or ""),
          snippet(warn_info.get("text"), 160))

    check("Reglas: prank-flames presente", visible_count(page, "prank-flames") >= 1,
          f"visibles={visible_count(page, 'prank-flames')}")
    n_emblem = page.locator('[data-testid="prank-emblem"]').count()
    check("Reglas: prank-emblem presente", n_emblem >= 1, f"emblems DOM={n_emblem}")
    if 0 < n_emblem < 5:
        warn("Reglas: se esperaban emblemas por nivel (5) y hay menos", f"emblems={n_emblem}")

    n_rank = page.locator('[data-testid="rank-card"]').count()
    check("Reglas: 3 rank-card (Miembro/Moderador/Admin)", n_rank == 3, f"rank-card={n_rank}")
    n_event = page.locator('[data-testid="event-card"]').count()
    check("Reglas: 5 event-card", n_event == 5, f"event-card={n_event}")

    # Accordion: colapsa / expande con aria-expanded
    items = page.locator('[data-testid="accordion-item"]:visible')
    n_acc = page.locator('[data-testid="accordion-item"]').count()
    exp_sections = len(FIXTURE_RULES.get("sections") or []) if FIXTURE_RULES else 6
    check("Reglas: accordion-item (6 secciones según contrato/fixture)",
          n_acc == exp_sections, f"accordion-item={n_acc} esperado={exp_sections}")
    if items.count() > 0:
        first = items.first
        trigger = first.locator("[aria-expanded]").first
        try:
            initial = trigger.get_attribute("aria-expanded")
        except Exception:
            initial = None
        check("Reglas: accordion abierto por defecto (aria-expanded=true)", initial == "true",
              f"inicial={initial!r}")
        try:
            trigger.click(timeout=6000)
            flipped = wait_until(lambda: trigger.get_attribute("aria-expanded") != initial, timeout=5, interval=0.25)
            mid = trigger.get_attribute("aria-expanded")
            check("Reglas: accordion colapsa (aria-expanded cambia)", bool(flipped), f"{initial!r} -> {mid!r}")
            trigger.click(timeout=6000)
            back = wait_until(lambda: trigger.get_attribute("aria-expanded") == initial, timeout=5, interval=0.25)
            fin = trigger.get_attribute("aria-expanded")
            check("Reglas: accordion vuelve a expandirse (aria-expanded se restaura)", bool(back), f"final={fin!r}")
        except Exception as exc:
            record("FAIL", "Reglas: accordion colapsa/expande con click en el trigger", str(exc))
    else:
        record("FAIL", "Reglas: accordion-item visible para probar colapsar/expandir")

    screenshot(page, "09-reglas-desktop.png", full_page=True)


# --------------------------------------------------------------------------
# End
# --------------------------------------------------------------------------
def block_end(page) -> None:
    set_phase("end")
    goto(page, "/end")
    check("End: end-view visible", wait_visible_tid(page, "end-view", timeout=15))
    if wait_visible_tid(page, "end-status", timeout=10):
        txt = tid_text(page, "end-status")
        nt = norm(txt)
        check("End: end-status bloqueado", ("bloquead" in nt or "cerrado" in nt), snippet(txt, 160))
    else:
        record("FAIL", "End: end-status visible")

    view_txt = tid_text(page, "end-view") if visible_count(page, "end-view") > 0 else body_text(page)
    nv = norm(view_txt)
    check("End: expedición sin spoilers (supervivientes/shulkers/auto-unlock/14d/3h/warns)",
          not [label for label, pat in END_SPOILERS if re.search(pat, nv)],
          f"encontrados={[label for label, pat in END_SPOILERS if re.search(pat, nv)]}" if any(re.search(p, nv) for _l, p in END_SPOILERS) else "limpio")
    check("End: se menciona la sorpresa (sin expedicion ni fecha)", "sorpresa" in nv, snippet(view_txt, 160))
    screenshot(page, "10-end.png", full_page=True)


# --------------------------------------------------------------------------
# Solicitudes
# --------------------------------------------------------------------------
def request_card_infos(page) -> list:
    try:
        return page.locator('[data-testid="request-card"]:visible').evaluate_all(
            """els => els.map(e => ({
              id: e.getAttribute('data-req'),
              text: (e.innerText || '').trim(),
              actions: Array.from(e.querySelectorAll('[data-req-action]')).map(b => ({
                action: b.getAttribute('data-req-action'),
                id: b.getAttribute('data-req-id'),
                disabled: !!b.disabled
              }))
            }))"""
        ) or []
    except Exception:
        return []


def block_solicitudes(page) -> None:
    set_phase("solicitudes")
    goto(page, "/solicitudes")
    enabled_api = API_DATA.get("requests_enabled")
    stats_seen = wait_visible_tid(page, "requests-stats", timeout=18)
    page_norm = norm(body_text(page))
    unavailable_txt = any(s in page_norm for s in ["no disponible", "no-disponible", "desactivad", "deshabilitad", "no esta disponible"])

    if not stats_seen and unavailable_txt:
        info("Solicitudes: rama NO-DISPONIBLE (status.enabled=false o texto equivalente)",
             f"enabled_api={enabled_api!r}; sin stats y pagina declara no-disponible")
        check("Solicitudes: estado no-disponible aceptado cuando enabled=false", True,
              "stats ausente, texto de no-disponible presente")
        skip("Solicitudes: filtros/cards/rechazar/logout (rama no-disponible)")
        screenshot(page, "11-solicitudes-no-disponible.png", full_page=True)
        return

    if not stats_seen:
        record("FAIL", "Solicitudes: con sesion cookie -> requests-stats visible",
               f"enabled_api={enabled_api!r} texto=«{snippet(body_text(page), 160)}»")
        screenshot(page, "11-solicitudes-sin-login.png", full_page=False)
        return

    info("Solicitudes: rama SESION (cookie Staff del sitio)", f"enabled_api={enabled_api!r}")
    check("Solicitudes: la cookie de sesion autoriza sin segundo login (sin requests-login)",
          visible_count(page, "requests-login") == 0)
    check("Solicitudes: login bueno (cookie de sesion) -> requests-stats visible", True)
    snap0 = fetch_requests_snapshot(notify=True)

    stats_txt = tid_text(page, "requests-stats")
    int_tokens = re.findall(r"\b\d+\b", stats_txt)
    leaf_nums = 0
    try:
        leaf_nums = page.evaluate(
            """() => {
              const e = document.querySelector('[data-testid="requests-stats"]');
              if (!e) return 0;
              return Array.from(e.querySelectorAll('*')).filter(x => x.children.length === 0 && /^\\d+$/.test((x.innerText || '').trim())).length;
            }"""
        ) or 0
    except Exception:
        leaf_nums = 0
    check("Solicitudes: requests-stats con 4 contadores",
          len(int_tokens) >= 4 or int(leaf_nums) >= 4,
          f"tokensNum={int_tokens[:8]} hojasNumericas={leaf_nums} texto=«{snippet(stats_txt, 160)}»")
    check("Solicitudes: requests-refresh y requests-logout visibles",
          visible_count(page, "requests-refresh") > 0 and visible_count(page, "requests-logout") > 0)

    # Refresh no debe romper la vista autenticada
    try:
        click_tid(page, "requests-refresh")
        page.wait_for_timeout(900)
    except Exception as exc:
        record("FAIL", "Solicitudes: requests-refresh accionable", str(exc))
    check("Solicitudes: tras refresh sigue requests-stats", visible_count(page, "requests-stats") > 0)
    screenshot(page, "14-solicitudes-stats.png", full_page=True)

    # --- Filtros -------------------------------------------------------------
    filters = ["all", "pending", "accepted", "rejected"]
    for f in filters:
        tid = f"request-filter-{f}"
        if visible_count(page, tid) == 0:
            record("FAIL", f"Solicitudes: {tid} visible")
            continue
        try:
            click_tid(page, tid)
            page.wait_for_timeout(800)
        except Exception as exc:
            record("FAIL", f"Solicitudes: click {tid}", str(exc))
            continue
        cards = request_card_infos(page)
        ids = [str(c.get("id")) for c in cards]
        if snap0 and ids and all(i in snap0 for i in ids):
            statuses = [str(snap0[i].get("status")) for i in ids]
            ok_f = f == "all" or all(s == f for s in statuses)
            check(f"Solicitudes: filtro {f} coherente con estados",
                  bool(ok_f), f"cards={ids[:6]} estados={statuses[:6]}")
        else:
            has_list = visible_count(page, "requests-list") > 0
            txt = norm(body_text(page))
            empty = any(s in txt for s in ["sin solicitud", "no hay solicitud", "ninguna solicitud", "sin resultados"])
            check(f"Solicitudes: filtro {f} deja lista/estado vacío visible",
                  bool(has_list or empty or cards), f"cards={len(cards)} listaVisible={has_list} vacío={empty}")

    # Volver a «all» para inspeccionar cards
    if visible_count(page, "request-filter-all") > 0:
        try:
            click_tid(page, "request-filter-all")
            page.wait_for_timeout(800)
        except Exception:
            pass

    # --- Cards ---------------------------------------------------------------
    cards = request_card_infos(page)
    api_count = len(snap0) if snap0 is not None else None
    if not cards:
        txt = norm(body_text(page))
        empty = any(s in txt for s in ["sin solicitud", "no hay solicitud", "ninguna solicitud", "sin resultados", "0 solicitud"])
        if api_count is not None and api_count > 0:
            record("FAIL", "Solicitudes: hay datos en API pero no se ven request-card",
                   f"api={api_count} cards=0")
        else:
            check("Solicitudes: sin datos -> estado vacío (0 request-card aceptado)", bool(empty or visible_count(page, "requests-list") > 0),
                  f"api={api_count} textoVacío={empty}")
        skip("Solicitudes: detalle de request-card y flujo Rechazar (sin datos)", f"api={api_count}")
    else:
        first = cards[0]
        level_words = ["pacifista", "bromista", "saboteador", "anarquista", "extremista"]
        problems = []
        if not first.get("id"):
            problems.append("sin data-req")
        app_data = (snap0 or {}).get(str(first.get("id"))) if snap0 else None
        ctext = str(first.get("text") or "")
        nctext = norm(ctext)
        if app_data:
            for cand in [app_data.get("mc_nick"), app_data.get("name")]:
                if cand:
                    if norm(str(cand)) in nctext:
                        break
            else:
                problems.append("no se ve el nick/nombre esperado")
            lvl = app_data.get("prank_level")
            lvl_name = ""
            try:
                lvl_name = norm(expected_level_names().get(int(lvl), ""))
            except Exception:
                pass
            has_lvl = (lvl_name and lvl_name in nctext) or re.search(r"\b" + str(lvl) + r"\b", ctext) is not None or "nivel" in nctext
            if not has_lvl:
                problems.append(f"no se ve el nivel ({lvl})")
        else:
            if not (any(w in nctext for w in level_words) or re.search(r"\bnivel\b|\b[1-5]\b", nctext)):
                problems.append("sin nivel reconocible en la card")
        actions = first.get("actions") or []
        bad_actions = [a for a in actions if a.get("action") not in ("accepted", "rejected", "pending")]
        if not actions:
            problems.append("sin botones data-req-action")
        if bad_actions:
            problems.append(f"acciones raras={bad_actions}")
        ids_ok = all(str(a.get("id")) == str(first.get("id")) for a in actions) if actions else False
        if actions and not ids_ok:
            problems.append("data-req-id no coincide con data-req de la card")
        check("Solicitudes: request-card con nombre/nivel y botones data-req-action correctos",
              not problems, "; ".join(problems) if problems else f"id={first.get('id')} acciones={[a.get('action') for a in actions]}")
        phone_val = (app_data or {}).get("phone") if app_data else None
        phone_ok = ("teléfono" in nctext) or ("telefono" in nctext)
        if phone_val:
            digits = re.sub(r"\D", "", str(phone_val))
            phone_ok = phone_ok and (digits in re.sub(r"\D", "", ctext))
        check("Solicitudes: campo Telefono visible en la card (tolera null/ausente)",
              bool(phone_ok), f"phone={phone_val!r}")

        # --- Rechazar: abre alert-dialog; Cancelar NO muta (confirmar solo con QA_TOKEN_OK=1) ---
        target_id = None
        app_pending = None
        if snap0:
            for cid, app in snap0.items():
                if str(app.get("status")) == "pending" and any(str(c.get("id")) == cid for c in cards):
                    target_id, app_pending = cid, app
                    break
        if target_id is None:
            for c in cards:
                if any(a.get("action") == "rejected" for a in (c.get("actions") or [])):
                    target_id = str(c.get("id"))
                    break
        if target_id is None:
            skip("Solicitudes: flujo Rechazar (ninguna card pendiente con botón rejected visible)")
        else:
            before_ui = [(str(c.get("id")), tuple(sorted((a.get("action"), str(a.get("id"))) for a in (c.get("actions") or [])))) for c in cards]
            fetch_requests_snapshot(notify=False)
            before_status = snapshot_status_map()
            btn_sel = f'[data-testid="request-card"][data-req="{target_id}"] [data-req-action="rejected"]:visible'
            try:
                page.locator(btn_sel).first.click(timeout=8000)
            except Exception as exc:
                record("FAIL", "Solicitudes: botón Rechazar clicable en la card", str(exc))
                btn_sel = None
            if btn_sel:
                ok_alert = wait_visible_tid(page, "alert-dialog", timeout=10)
                check("Solicitudes: Rechazar abre alert-dialog", ok_alert)
                if ok_alert:
                    screenshot(page, "15-solicitudes-alert-rechazar.png", full_page=False)
                    check("Solicitudes: alert-dialog con alert-cancel y alert-confirm",
                          visible_count(page, "alert-cancel") > 0 and visible_count(page, "alert-confirm") > 0)
                    try:
                        focus_tid = page.evaluate("() => { const a=document.activeElement; return a ? (a.getAttribute('data-testid') || a.tagName) : null; }")
                    except Exception:
                        focus_tid = None
                    info("Solicitudes: foco inicial en alert-dialog", f"activeElement={focus_tid!r} (contrato: alert-cancel)")
                    if QA_TOKEN_OK:
                        warn("Solicitudes: QA_TOKEN_OK=1 -> se CONFIRMA el rechazo (muta datos reales; úsalo solo con datos desechables)")
                        try:
                            click_tid(page, "alert-confirm")
                        except Exception as exc:
                            record("FAIL", "Solicitudes: alert-confirm clicable", str(exc))
                        closed = wait_until(lambda: visible_count(page, "alert-dialog") == 0, timeout=8, interval=0.3)
                        check("Solicitudes: tras confirmar, alert-dialog se cierra", bool(closed))
                        fetch_requests_snapshot(notify=False)
                        after_status = snapshot_status_map()
                        if after_status:
                            check("Solicitudes: tras confirmar, la solicitud queda rejected",
                                  after_status.get(str(target_id)) == "rejected",
                                  f"antes={before_status.get(str(target_id))} después={after_status.get(str(target_id))}")
                        else:
                            # Sin mapa API: bajo el filtro «pending» la card confirmada ya no debe salir.
                            page.wait_for_timeout(800)
                            if visible_count(page, "request-filter-pending") > 0:
                                try:
                                    click_tid(page, "request-filter-pending")
                                    page.wait_for_timeout(800)
                                except Exception:
                                    pass
                            pending_ids = [str(c.get("id")) for c in request_card_infos(page)]
                            check("Solicitudes: tras confirmar (sin mapa API) la card ya no está en pendientes",
                                  str(target_id) not in pending_ids,
                                  f"target={target_id} pendientesVisibles={pending_ids[:6]}")
                    else:
                        try:
                            click_tid(page, "alert-cancel")
                        except Exception as exc:
                            record("FAIL", "Solicitudes: alert-cancel clicable", str(exc))
                        closed = wait_until(lambda: visible_count(page, "alert-dialog") == 0, timeout=8, interval=0.3)
                        check("Solicitudes: Cancelar cierra alert-dialog sin confirmar", bool(closed))
                        page.wait_for_timeout(700)
                        fetch_requests_snapshot(notify=False)
                        after_status = snapshot_status_map()
                        after_ui = [(str(c.get("id")), tuple(sorted((a.get("action"), str(a.get("id"))) for a in (c.get("actions") or [])))) for c in request_card_infos(page)]
                        if before_status and after_status:
                            check("Solicitudes: Cancelar NO cambia el estado (API)",
                                  before_status == after_status,
                                  f"target antes={before_status.get(str(target_id))} después={after_status.get(str(target_id))}")
                        else:
                            check("Solicitudes: Cancelar NO cambia el estado (UI: mismas cards/acciones)",
                                  before_ui == after_ui, f"target={target_id}")

    # --- Logout ---------------------------------------------------------------
    set_phase("requests-logout")
    if visible_count(page, "requests-logout") > 0:
        try:
            click_tid(page, "requests-logout")
        except Exception as exc:
            record("FAIL", "Solicitudes: requests-logout clicable", str(exc))
            return
        back_login = wait_visible_tid(page, "login-form", timeout=12)
        check("Solicitudes: cerrar sesion vuelve a /login (gate Staff)",
              bool(back_login) and page_path(page) == "/login", f"url={page.url}")
        try:
            tok = page.evaluate("() => sessionStorage.getItem('vc_requests_token')")
        except Exception:
            tok = "<no legible>"
        check("Solicitudes: logout limpia sessionStorage vc_requests_token",
              tok in (None, ""), f"valor={tok!r}")
        screenshot(page, "16-solicitudes-tras-logout.png", full_page=False)
        # Clave mala en /login (401 esperado: se filtra SOLO en esta fase) y re-login bueno
        set_phase("login-bad")
        try:
            page.locator('[data-testid="login-key-input"]:visible').first.fill("clave-mala-qa-no-valida-123")
            click_tid(page, "login-submit")
        except Exception as exc:
            record("FAIL", "Login: inputs utilizables tras logout", str(exc))
            return
        err_seen = wait_visible_tid(page, "login-error", timeout=12)
        check("Login: clave mala -> login-error visible", err_seen)
        if err_seen:
            etxt = tid_text(page, "login-error")
            check("Login: login-error con texto de Alert", len(etxt.strip()) > 2, snippet(etxt, 140))
        check("Login: clave mala se queda en /login", page_path(page) == "/login", f"url={page.url}")
        page.wait_for_timeout(2200)
        set_phase("login-good-again")
        if STAFF_TOKEN:
            ok_again = login_via_ui(page)
            check("Login: login bueno tras logout -> entra de nuevo", bool(ok_again), f"url={page.url}")
    else:
        record("FAIL", "Solicitudes: requests-logout visible para cerrar sesión")


# --------------------------------------------------------------------------
# Overflow horizontal (ambos anchos, todas las rutas)
# --------------------------------------------------------------------------
ROUTES_OVERFLOW = ["/", "/jugadores", "/actividad", "/reglas", "/end", "/solicitudes"]
ROUTE_CONTAINER = {"/": "banner-hero", "/jugadores": "players-grid", "/actividad": "feed-deaths",
                   "/reglas": "rules-content", "/end": "end-view"}


def block_overflow(page, label: str) -> None:
    set_phase(f"overflow-{label}")
    for route in ROUTES_OVERFLOW:
        try:
            goto(page, route)
        except Exception as exc:
            record("FAIL", f"Overflow {label}: cargar {route}", str(exc))
            continue
        tid = ROUTE_CONTAINER.get(route)
        if tid:
            wait_visible_tid(page, tid, timeout=10)
        else:
            wait_visible_tid(page, "requests-login", timeout=6)  # o estado no-disponible
        page.wait_for_timeout(800)
        diff = overflow_diff(page)
        ok = diff <= 1
        check(f"Overflow {label} {route}: scrollWidth-clientWidth <= 1", ok, f"diff={diff}px ancho={page.viewport_size}")
        if not ok:
            slug = route.strip("/").replace("/", "-") or "inicio"
            screenshot(page, f"overflow-{label}-{slug}.png", full_page=False)


# --------------------------------------------------------------------------
# Móvil: Sheet + navegación a Reglas
# --------------------------------------------------------------------------
def block_mobile_nav(page) -> None:
    set_phase("nav-mobile")
    goto(page, "/")
    check("Móvil: menu-button visible", wait_visible_tid(page, "menu-button", timeout=10))
    try:
        click_tid(page, "menu-button")
    except Exception as exc:
        record("FAIL", "Móvil: menu-button abre el Sheet", str(exc))
        return
    sheet_link = wait_until(lambda: visible_count(page, "sidebar-link-reglas") > 0, timeout=7, interval=0.3)
    dialogs_open = 0
    try:
        dialogs_open = page.locator('[role="dialog"]:visible').count()
    except Exception:
        dialogs_open = 0
    check("Móvil: Sheet abierto con enlaces de navegación", bool(sheet_link or dialogs_open > 0),
          f"sidebar-link-reglas visible={sheet_link} dialogs={dialogs_open}")
    screenshot(page, "02-mobile-sheet.png", full_page=False)
    if not sheet_link:
        record("FAIL", "Móvil: enlace a Reglas visible dentro del Sheet")
        return
    had_dialog = dialogs_open > 0
    try:
        click_tid(page, "sidebar-link-reglas")
    except Exception as exc:
        record("FAIL", "Móvil: click en Reglas dentro del Sheet", str(exc))
        return
    ok_url = wait_until(lambda: page_path(page).startswith("/reglas"), timeout=9, interval=0.3)
    check("Móvil: desde el Sheet se navega a /reglas", bool(ok_url), f"url={page.url}")
    check("Móvil: rules-content visible tras navegar", wait_visible_tid(page, "rules-content", timeout=12))

    def sheet_closed():
        if had_dialog:
            try:
                return page.locator('[role="dialog"]:visible').count() == 0
            except Exception:
                return visible_count(page, "sidebar-link-reglas") == 0
        return visible_count(page, "sidebar-link-reglas") == 0

    closed = wait_until(sheet_closed, timeout=6, interval=0.3)
    check("Móvil: el Sheet se cierra tras navegar a Reglas", bool(closed))
    screenshot(page, "03-mobile-reglas.png", full_page=True)
    # Home móvil para screenshot general
    try:
        goto(page, "/")
        wait_visible_tid(page, "banner-hero", timeout=10)
        page.wait_for_timeout(700)
        screenshot(page, "04-mobile-home.png", full_page=True)
    except Exception:
        pass


# --------------------------------------------------------------------------
# Consola: 0 errores en uso normal (solo se filtra el 401 del login malo)
# --------------------------------------------------------------------------
def block_console() -> None:
    set_phase("final-console-check")
    filtered = []
    unfiltered = []
    for err in CONSOLE_ERRORS:
        text = str(err.get("text") or "")
        phase = err.get("phase") or ""
        if (err.get("kind") == "console" and phase in ("requests-bad-login", "login-bad")
                and ("401" in text or "requests" in text.lower() or "auth" in text.lower() or "login" in text.lower())):
            filtered.append(err)
        else:
            unfiltered.append(err)
    if filtered:
        info("Consola: errores 401 esperados del login con clave mala filtrados",
             f"filtrados={len(filtered)} fases={[e.get('phase') for e in filtered][:4]}")
    lines = []
    for e in unfiltered[:20]:
        lines.append(f"[{e.get('kind')}/{e.get('context')}/{e.get('phase')}] {snippet(e.get('text'), 220)}")
    check("Consola/pageerror: 0 errores en uso normal (solo se filtra el 401 de Solicitudes)",
          len(unfiltered) == 0,
          " | ".join(lines) if lines else f"errores filtrados={len(filtered)}")


# --------------------------------------------------------------------------
# Main
# --------------------------------------------------------------------------
def parse_args():
    global BASE_URL, STAFF_TOKEN, QA_TOKEN_OK, BRAVE_PATH, HEADED
    ap = argparse.ArgumentParser(description="QA E2E Venecoland Monitor (Playwright Python + Brave)")
    ap.add_argument("--base-url", default=None, help="Default: env MONITOR_URL o http://127.0.0.1:8770")
    ap.add_argument("--staff-token", default=None, help="Default: env STAFF_TOKEN (si falta se salta el login bueno)")
    ap.add_argument("--brave-path", default=None, help="Default: env BRAVE_PATH o la ruta estándar de Brave")
    ap.add_argument("--headed", action="store_true", help="Con ventana (debug). Default headless.")
    args = ap.parse_args()
    if args.base_url:
        BASE_URL = args.base_url.rstrip("/")
    if args.staff_token is not None:
        STAFF_TOKEN = args.staff_token.strip()
    if args.brave_path:
        BRAVE_PATH = args.brave_path
    if args.headed:
        HEADED = True


def resolve_brave() -> str | None:
    if BRAVE_PATH and Path(BRAVE_PATH).exists():
        return BRAVE_PATH
    if BRAVE_PATH and BRAVE_PATH != DEFAULT_BRAVE:
        warn("Brave no encontrado en BRAVE_PATH, se usa el Chromium de Playwright", BRAVE_PATH)
        return None
    if Path(DEFAULT_BRAVE).exists():
        return DEFAULT_BRAVE
    warn("Brave no encontrado en la ruta estándar, se usa el Chromium de Playwright", DEFAULT_BRAVE)
    return None


def summary_and_exit_code() -> int:
    counts = {"PASS": 0, "FAIL": 0, "WARN": 0, "SKIP": 0, "INFO": 0}
    for r in RESULTS:
        counts[r["status"]] = counts.get(r["status"], 0) + 1
    print("\n================ RESUMEN QA ================")
    print(f"Base URL: {BASE_URL}")
    print(f"Screenshots: {SHOTS_DIR}")
    print(f"OK (PASS): {counts.get('PASS',0)}")
    print(f"FAIL:      {counts.get('FAIL',0)}")
    print(f"WARN:      {counts.get('WARN',0)}")
    print(f"SKIP:      {counts.get('SKIP',0)}")
    print(f"INFO:      {counts.get('INFO',0)}")
    print(f"Errores consola/pageerror crudos: {len(CONSOLE_ERRORS)}")
    if counts.get("FAIL", 0) > 0:
        print("\nFallos:")
        for r in RESULTS:
            if r["status"] == "FAIL":
                print(f"  - {r['title']} :: {snippet(r['detail'], 220)}")
        print("\nRESULTADO: FAIL")
        return 1
    print("\nRESULTADO: OK (sin FAIL; revisa WARN/SKIP si aplica)")
    return 0


def main() -> int:
    parse_args()
    SHOTS_DIR.mkdir(parents=True, exist_ok=True)
    print("=" * 72)
    print("QA Playwright — Venecoland Monitor")
    print(f"BASE_URL    = {BASE_URL}")
    print(f"STAFF_TOKEN = {'(definido, oculto)' if STAFF_TOKEN else '(no definido: login bueno se SALTA)'}")
    print(f"QA_TOKEN_OK = {QA_TOKEN_OK} (1 = se confirma rechazo real, muta datos)")
    print(f"BRAVE_PATH  = {BRAVE_PATH}")
    print(f"HEADLESS    = {not HEADED}")
    print(f"SHOTS       = {SHOTS_DIR}")
    print("=" * 72, flush=True)

    load_fixture()
    safe_block("apis", block_apis)

    brave = resolve_brave()
    launch_kwargs = {
        "headless": not HEADED,
        "args": ["--no-sandbox", "--disable-gpu"],
    }
    if brave:
        launch_kwargs["executable_path"] = brave

    try:
        with sync_playwright() as pw:
            try:
                browser = pw.chromium.launch(**launch_kwargs)
            except Exception as exc:
                record("FAIL", "Lanzar Brave/Chromium headless", f"{type(exc).__name__}: {exc}")
                browser = None
            if browser is not None:
                # ---- Desktop 1440x950 (un contexto limpio para todo el viaje) ----
                ctx_d, page_d = new_page(browser, 1440, 950, "desktop")
                try:
                    safe_block("intro-desktop", block_intro_desktop, page_d)
                    safe_block("home", block_home, page_d)
                    safe_block("nav-desktop", block_desktop_nav, page_d)
                    safe_block("jugadores", block_jugadores, page_d)
                    safe_block("actividad", block_actividad, page_d)
                    safe_block("reglas", block_reglas, page_d)
                    safe_block("end", block_end, page_d)
                    safe_block("solicitudes", block_solicitudes, page_d)
                    safe_block("overflow-desktop", lambda p: block_overflow(p, "desktop"), page_d)
                finally:
                    try:
                        ctx_d.close()
                    except Exception:
                        pass

                # ---- Móvil 390x844 (contexto nuevo: storage limpio) ----
                ctx_m, page_m = new_page(browser, 390, 844, "mobile")
                try:
                    safe_block("intro-mobile", block_intro_mobile_skip, page_m)
                    safe_block("nav-mobile", block_mobile_nav, page_m)
                    safe_block("overflow-mobile", lambda p: block_overflow(p, "mobile"), page_m)
                finally:
                    try:
                        ctx_m.close()
                    except Exception:
                        pass
                try:
                    browser.close()
                except Exception:
                    pass
    except Exception as exc:
        record("FAIL", "Ejecución Playwright (excepción global)", f"{type(exc).__name__}: {exc}")
        traceback.print_exc()

    safe_block("consola-final", block_console)
    return summary_and_exit_code()


if __name__ == "__main__":
    sys.exit(main())
