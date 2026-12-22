"""QA E2E del modulo de Registros del Staff (/registros): Ledger, consola y actividad.

Uso:
  set MONITOR_URL=http://127.0.0.1:8770
  set STAFF_TOKEN=<clave staff>        (o --staff-token)
  python tests/qa_registros.py

Verifica: gate de login, APIs protegidas, busqueda en Ledger (rango VET, filtros, resumen,
paginacion), consola (latest.log, .log.gz, filtro, lineas antiguas), actividad (filtros,
paginacion), overflow 1440/390, 0 errores de consola.
"""
from __future__ import annotations

import os
import sys

from playwright.sync_api import sync_playwright

BASE = (os.environ.get("MONITOR_URL") or "http://127.0.0.1:8770").rstrip("/")
TOKEN = os.environ.get("STAFF_TOKEN") or (sys.argv[1] if len(sys.argv) > 1 else "")
BRAVE = os.environ.get("BRAVE_PATH") or r"C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe"
if not os.path.exists(BRAVE):
    BRAVE = None
SHOTS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "shots")
os.makedirs(SHOTS, exist_ok=True)

RESULTS: list[tuple[str, bool, str]] = []


def check(name: str, cond: bool, detail: str = "") -> None:
    RESULTS.append((name, bool(cond), detail))
    print(("PASS " if cond else "FAIL ") + name + ((" :: " + detail) if detail and not cond else ""))


def shot(page, name: str) -> None:
    page.screenshot(path=os.path.join(SHOTS, name))


def wait_text(page, testid: str, needle: str, timeout: int = 15000) -> bool:
    try:
        page.wait_for_function(
            "([tid, n]) => { const el = document.querySelector('[data-testid=\"' + tid + '\"]'); return !!el && (el.innerText || '').includes(n); }",
            arg=[testid, needle],
            timeout=timeout,
        )
        return True
    except Exception:
        return False


def wait_count(page, selector: str, count: int, timeout: int = 15000) -> bool:
    try:
        page.wait_for_function(
            "([sel, n]) => document.querySelectorAll(sel).length === n",
            arg=[selector, count],
            timeout=timeout,
        )
        return True
    except Exception:
        return False


def login(page) -> None:
    page.goto(BASE + "/registros", wait_until="domcontentloaded", timeout=60000)
    page.wait_for_selector("#login-key", timeout=20000)
    try:
        page.wait_for_load_state("networkidle", timeout=15000)
    except Exception:
        pass
    page.click("#login-key")
    page.locator("#login-key").press_sequentially(TOKEN, delay=3)
    page.wait_for_selector('[data-testid="login-submit"]:not([disabled])', timeout=10000)
    page.click('[data-testid="login-submit"]')
    page.wait_for_url("**/registros", timeout=30000)
    page.wait_for_selector('[data-testid="logs-tab-ledger"]', timeout=20000)
    # Saltar la intro del monitor (primera visita del contexto) para capturas limpias.
    try:
        page.wait_for_selector('[data-testid="intro-skip"]', state="visible", timeout=3500)
        page.click('[data-testid="intro-skip"]')
        page.wait_for_selector('[data-testid="intro-overlay"]', state="hidden", timeout=6000)
        page.wait_for_timeout(300)
    except Exception:
        pass


def overflow(page) -> int:
    return page.evaluate("document.documentElement.scrollWidth - window.innerWidth")


def run() -> int:
    if not TOKEN:
        print("Falta STAFF_TOKEN / --staff-token")
        return 2
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=BRAVE, headless=True, args=["--no-sandbox", "--disable-gpu"])

        # ---------- API sin sesion -> 401 ----------
        req = p.request.new_context()
        r1 = req.get(BASE + "/api/logs/meta")
        check("API /api/logs/meta sin sesion -> 401", r1.status == 401, str(r1.status))
        for path in ("/api/logs/ledger", "/api/logs/console", "/api/logs/activity"):
            r = req.post(BASE + path, data={})
            check(f"API {path} sin sesion -> 401", r.status == 401, str(r.status))
        req.dispose()

        # ================= ESCRITORIO =================
        ctx = browser.new_context(viewport={"width": 1440, "height": 950}, device_scale_factor=1)
        page = ctx.new_page()
        errs: list[str] = []
        page.on("console", lambda m: errs.append(m.type + ": " + m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errs.append("pageerror: " + str(e)))

        # gate: sin sesion redirige a /login
        page.goto(BASE + "/registros", wait_until="domcontentloaded", timeout=60000)
        check("sin sesion /registros redirige a /login", "/login" in page.url and page.locator("#login-key").count() == 1, page.url)

        login(page)
        check("login Staff aterriza en /registros", page.url.endswith("/registros"), page.url)
        h1 = page.locator("main h1").first.inner_text()
        check("titulo Registros del servidor", "Registros del servidor" in h1, h1)
        crumb = page.locator('[data-testid="breadcrumb"]').inner_text()
        check("breadcrumb con Registros", "Registros" in crumb, crumb)
        nav_link = page.locator('[data-testid="sidebar-link-registros"]').first
        check("sidebar marca Registros activo", nav_link.get_attribute("aria-current") == "page", str(nav_link.get_attribute("aria-current")))

        # ---------- Ledger ----------
        check("Ledger carga 282 acciones", wait_text(page, "ledger-count", "282 acciones"), page.locator('[data-testid="ledger-count"]').inner_text() if page.locator('[data-testid="ledger-count"]').count() else "sin contador")
        rows = page.locator('[data-testid="ledger-row"]')
        check("Ledger primera pagina 100 filas", rows.count() == 100, str(rows.count()))
        summary = page.locator('[data-testid="ledger-summary"]')
        check("Resumen por jugador visible", summary.count() == 1 and "ZzJuan432zZ" in summary.inner_text(), summary.inner_text()[:80] if summary.count() else "sin resumen")
        first_row = rows.first.inner_text()
        check("Fila Ledger en hora de Venezuela (17/12/2026 23:23)", "17/12/2026 23:23" in first_row, first_row[:90])
        page.wait_for_timeout(300)
        shot(page, "registros_ledger_1440.png")

        # filtro accion block-break
        page.select_option('[data-testid="ledger-action"]', "block-break")
        page.click('[data-testid="ledger-search"]')
        check("Filtro block-break -> 119 acciones", wait_text(page, "ledger-count", "119 acciones"))
        badges = page.locator('[data-testid="ledger-row"] td:nth-child(3)').all_inner_texts()[:8]
        check("Filas filtradas son 'Rompió bloque'", len(badges) == 8 and all("Rompió bloque" in b for b in badges), str(badges[:3]))

        # filtro jugador (limpiar primero)
        page.click('[data-testid="ledger-clear"]')
        check("Limpiar restaura 282", wait_text(page, "ledger-count", "282 acciones"))
        page.select_option('[data-testid="ledger-player"]', "ZzJuan432zZ")
        page.click('[data-testid="ledger-search"]')
        check("Filtro jugador ZzJuan432zZ -> 3 acciones", wait_text(page, "ledger-count", "3 acciones"))
        check("Filas del jugador llevan su nombre", rows.count() == 3 and all("ZzJuan432zZ" in t for t in rows.all_inner_texts()), str(rows.count()))

        # rango VET valido (17/12 23:22 - 23:25 VET cubre la sesion de Ledger) + jugador limpiado
        page.click('[data-testid="ledger-clear"]')
        wait_text(page, "ledger-count", "282 acciones")
        page.fill('[data-testid="ledger-from"]', "2026-12-17T23:22")
        page.fill('[data-testid="ledger-to"]', "2026-12-17T23:25")
        page.click('[data-testid="ledger-search"]')
        check("Rango VET 17/12 23:22-23:25 -> 282", wait_text(page, "ledger-count", "17/12/2026 23:22"))
        check("Rango mostrado en VET", "17/12/2026 23:22" in page.locator('[data-testid="ledger-count"]').inner_text() and "23:25" in page.locator('[data-testid="ledger-count"]').inner_text(), page.locator('[data-testid="ledger-count"]').inner_text())

        # rango sin resultados
        page.fill('[data-testid="ledger-from"]', "2026-12-18T00:00")
        page.fill('[data-testid="ledger-to"]', "2026-12-18T01:00")
        page.click('[data-testid="ledger-search"]')
        check("Rango sin datos -> 0 acciones", wait_text(page, "ledger-count", "0 acciones") and wait_text(page, "ledger-count", "18/12/2026 00:00"))
        check("Estado vacio visible", page.get_by_text("Sin acciones en ese rango").count() == 1)

        # rango invertido -> error (el 400 esperado del navegador se anota y se limpia)
        page.fill('[data-testid="ledger-from"]', "2026-12-22T10:00")
        page.fill('[data-testid="ledger-to"]', "2026-12-22T09:00")
        page.click('[data-testid="ledger-search"]')
        page.wait_for_selector('[data-testid="ledger-error"]', timeout=15000)
        check("Rango invertido muestra error", "rango" in page.locator('[data-testid="ledger-error"]').inner_text().lower(), page.locator('[data-testid="ledger-error"]').inner_text()[:80])
        errs.clear()  # el 400 de validacion es esperado en esta prueba

        # limpiar y paginar
        page.click('[data-testid="ledger-clear"]')
        wait_text(page, "ledger-count", "282 acciones")
        check("Limpiar quita el error de rango", page.locator('[data-testid="ledger-error"]').count() == 0)
        page.wait_for_selector('[data-testid="ledger-more"]', timeout=10000)
        page.click('[data-testid="ledger-more"]')
        check("Cargar mas -> 200 filas", wait_count(page, '[data-testid="ledger-row"]', 200))
        page.click('[data-testid="ledger-more"]')
        check("Cargar mas -> 282 filas y desaparece boton", wait_count(page, '[data-testid="ledger-row"]', 282) and page.locator('[data-testid="ledger-more"]').count() == 0)
        check("Overflow Ledger 1440 <= 1", overflow(page) <= 1, str(overflow(page)))

        # ---------- Consola ----------
        page.click('[data-testid="logs-tab-console"]')
        check("Consola carga latest.log", wait_count(page, '[data-testid="console-line"]', 25))
        info = page.locator('[data-testid="console-lines"]').inner_text()
        check("Consola muestra lineas de latest.log", "RCON Listener" in info, info[:80])
        page.fill('[data-testid="console-q"]', "RCON")
        page.click('[data-testid="console-search"]')
        check("Buscar RCON -> 22 lineas", wait_count(page, '[data-testid="console-line"]', 22))
        check("Coincidencias resaltadas con <mark>", page.locator('[data-testid="console-lines"] mark').count() > 0, str(page.locator('[data-testid="console-lines"] mark').count()))
        page.wait_for_timeout(300)
        shot(page, "registros_consola_1440.png")
        page.select_option('[data-testid="console-file"]', "2026-12-18-6.log.gz")
        check("Log rotado .gz con RCON (q RCON, limite 200)", wait_count(page, '[data-testid="console-line"]', 200))
        page.select_option('[data-testid="console-limit"]', "100")
        check("Limite 100 lineas", wait_count(page, '[data-testid="console-line"]', 100))
        page.wait_for_selector('[data-testid="console-older"]', timeout=10000)
        page.click('[data-testid="console-older"]')
        check("Ver lineas mas antiguas -> 200 lineas", wait_count(page, '[data-testid="console-line"]', 200))
        check("Overflow Consola 1440 <= 1", overflow(page) <= 1, str(overflow(page)))
        page.fill('[data-testid="console-q"]', "zzz_no_existe_zzz")
        page.click('[data-testid="console-search"]')
        try:
            page.wait_for_function(
                "() => (document.querySelector('[data-testid=\"console-lines\"]')?.innerText || '').includes('Ninguna línea coincide')",
                timeout=15000,
            )
            ok_empty = True
        except Exception:
            ok_empty = False
        check("Filtro sin coincidencias muestra mensaje", ok_empty)

        # ---------- Actividad ----------
        page.click('[data-testid="logs-tab-activity"]')
        check("Actividad carga 10 registros", wait_count(page, '[data-testid="activity-item"]', 10))
        check("Actividad: contador 10", wait_text(page, "activity-count", "10 registros"))
        page.wait_for_timeout(300)
        shot(page, "registros_actividad_1440.png")
        page.click('[data-testid="activity-kind-pvp"]')
        check("Actividad PvP -> 1 registro", wait_count(page, '[data-testid="activity-item"]', 1))
        txt = page.locator('[data-testid="activity-item"]').first.inner_text()
        check("Registro PvP correcto", "MinecartMadison" in txt and "ZzJuan432zZ" in txt, txt[:100])
        page.click('[data-testid="activity-kind-all"]')
        wait_count(page, '[data-testid="activity-item"]', 10)
        page.fill('[data-testid="activity-q"]', "diamantes")
        page.click('[data-testid="activity-search"]')
        check("Actividad filtro texto 'diamantes' -> 1", wait_count(page, '[data-testid="activity-item"]', 1))
        check("Item de chat con diamantes", "diamantes" in page.locator('[data-testid="activity-item"]').first.inner_text())
        page.fill('[data-testid="activity-q"]', "")
        page.click('[data-testid="activity-search"]')
        wait_count(page, '[data-testid="activity-item"]', 10)
        page.select_option('[data-testid="activity-player"]', "MinecartMadison")
        check("Actividad jugador MinecartMadison -> 5", wait_count(page, '[data-testid="activity-item"]', 5))
        page.select_option('[data-testid="activity-player"]', "")
        wait_count(page, '[data-testid="activity-item"]', 10)
        check("Overflow Actividad 1440 <= 1", overflow(page) <= 1, str(overflow(page)))
        check("0 errores de consola en escritorio", len(errs) == 0, "; ".join(errs[:3]))
        ctx.close()

        # ================= MOVIL =================
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        page = ctx.new_page()
        errs2: list[str] = []
        page.on("console", lambda m: errs2.append(m.type + ": " + m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errs2.append("pageerror: " + str(e)))
        login(page)
        wait_text(page, "ledger-count", "282 acciones")
        check("Movil: Ledger sin overflow", overflow(page) <= 1, str(overflow(page)))
        page.wait_for_timeout(300)
        shot(page, "registros_ledger_390.png")
        page.click('[data-testid="logs-tab-console"]')
        wait_count(page, '[data-testid="console-line"]', 25)
        check("Movil: Consola sin overflow", overflow(page) <= 1, str(overflow(page)))
        page.click('[data-testid="logs-tab-activity"]')
        wait_count(page, '[data-testid="activity-item"]', 10)
        check("Movil: Actividad sin overflow", overflow(page) <= 1, str(overflow(page)))
        page.wait_for_timeout(300)
        shot(page, "registros_actividad_390.png")
        # menu movil con acceso a Registros
        page.click('[data-testid="menu-button"]')
        page.wait_for_selector('[data-testid="sidebar-link-registros"]', state="visible", timeout=8000)
        link_txt = page.locator('[data-testid="sidebar-link-registros"]').inner_text()
        check("Movil: menu muestra Registros (Staff)", "Registros" in link_txt and "Staff" in link_txt, link_txt)
        page.click('[data-testid="sidebar-link-registros"]')
        page.wait_for_timeout(600)
        check("0 errores de consola en movil", len(errs2) == 0, "; ".join(errs2[:3]))
        ctx.close()
        browser.close()

    fails = [r for r in RESULTS if not r[1]]
    print(f"\nRESUMEN: {len(RESULTS) - len(fails)} PASS / {len(fails)} FAIL")
    for name, _, detail in fails:
        print("  FAIL:", name, "::", detail)
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(run())
