# QA E2E — Venecoland Monitor (`tests/qa_playwright.py`)

Batería Playwright (Python) + Brave contra la app Next ya levantada. No implementa la app ni
añade dependencias a `package.json`: solo stdlib de Python + `playwright` ya instalado, lanzando
Brave en headless (`--no-sandbox --disable-gpu`).

Contrato verificado: `../docs/ui-contract.md` (data-testid y comportamiento) y
`../fixtures/rules.json` (v2.2, Escala de Perfil ids 1..5).

## Cómo ejecutarla (tras integrar UI/API)

Terminal 1, en `apps/monitor` (el `package.json` ya fija el puerto 8770):

```powershell
cd C:\Users\ElAdagioDeJP\Documents\Github\Minecraft-SMP\apps\monitor
pnpm dev
# o, después de `pnpm build`:
pnpm start
```

Terminal 2, en `apps/monitor`:

```powershell
cd C:\Users\ElAdagioDeJP\Documents\Github\Minecraft-SMP\apps\monitor
$env:MONITOR_URL = "http://127.0.0.1:8770"   # opcional: ya es el default
$env:STAFF_TOKEN = "<token-staff>"           # opcional: sin él, el login bueno se SALTA con aviso (no FAIL)
python tests/qa_playwright.py
echo $LASTEXITCODE                            # 0 = sin FAIL, 1 = hay FAIL
```

Comprobación de sintaxis sin levantar nada (lo único que se ejecutó al crear la batería):

```powershell
python -m py_compile tests\qa_playwright.py
```

## Variables de entorno

| Variable | Efecto |
|---|---|
| `MONITOR_URL` | Base URL. Default `http://127.0.0.1:8770`. También `--base-url`. |
| `STAFF_TOKEN` | Token staff para el login bueno de `/solicitudes` (header `X-Requests-Token`, vía UI). Si falta: SKIP con aviso, nunca FAIL. Nunca se imprime. También `--staff-token`. |
| `QA_TOKEN_OK=1` | ⚠ Solo si se autoriza **confirmar** un rechazo real en el flujo de Rechazar (muta datos). Por defecto se pulsa **Cancelar** y se verifica que el estado no cambió. Usar solo con solicitudes desechables. |
| `BRAVE_PATH` | Ruta a Brave. Default `C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe`; si no existe, Chromium de Playwright. |
| `QA_HEADED=1` | Ventana visible para debug. Por defecto headless. |

Salida: resumen final `OK/FAIL/WARN/SKIP` + lista de fallos; código de salida `1` si hay
algún FAIL. Screenshots en `tests/shots/` (`01-intro-*`, `03-home-desktop.png`,
`06/07-jugadores*`, `08-actividad.png`, `09-reglas-desktop.png`, `10-end.png`,
`11–16-solicitudes*`, `02-mobile-sheet.png`, `overflow-*` si falla el overflow, `emergency-*`).

Cada contexto (1440×950 y 390×844) nace limpio: `localStorage`/`sessionStorage` nuevos por
contexto. Se recogen errores `console`/`pageerror` y se exige **0** en uso normal; la **única**
excepción filtrada es el 401 esperado del login con clave mala **durante esa fase** de
`/solicitudes`.

## Qué comprueba cada bloque

- **APIs** (sin navegador): `GET /api/health` `{ok:true}`; `GET /api/requests/status`
  `{enabled:bool}`; `GET /api/rules` versión `2.2` si el endpoint responde (si no responde se
  avisa WARN y se contrasta el fixture local), `pranks.levels` ids 1..5 y warning EC4 del nivel 5;
  textos prohibidos ausentes en `/api/overview`, `/api/players`, `/api/end`, `/api/activity`
  (`survivor`, `warns`, `min_hours`, `week_ok`, `days_no_death`).
- **Intro (desktop)**: overlay + `intro-block` visibles en primera visita → clicks en el bloque
  hasta que aparece `intro-banner`/`intro-enter` (fallback avisado: Saltar) → Entrar deja
  `localStorage vc_intro_seen=1` → al recargar **no** reaparece.
- **Inicio**: `banner-hero` con `/images/banner.jpg` cargada (`naturalWidth>0`); `stat-cards`
  con exactamente 6 `stat-card` y sin `skeleton` pendiente dentro; `end-summary` con
  «expedición» y **sin** supervivientes / 14 días / shulkers / auto-unlock / 3h / OK / BAJO /
  warns; `server-info`, `weekly-activity`, `rankings` con los 4 `ranking-tab-*` accionables y
  `rankings-table` visible tras cada tab; `recent-deaths`/`recent-pvp` con items si la API trae
  datos (si trae 0, estado vacío); sin emojis en el texto visible (rangos emoji Unicode;
  los grafemas del español —áéíóúñ¡¿— no están en esos rangos).
- **Navegación desktop**: `sidebar`/`header`/`breadcrumb`/`footer`/`copy-ip`/`cta-invite`
  (href invitación, `target=_blank`, `rel=noopener`) y clicks en
  `sidebar-link-inicio|jugadores|actividad|reglas|end|solicitudes` verificando URL +
  breadcrumb actualizado en cada caso.
- **Jugadores**: `player-search` filtra por nombre, devuelve 0 con término inexistente y
  restaura al limpiar; `player-sort` ordena por deaths y por blocks (se elige la opción por
  valor/texto y se verifica monotonicidad contra `/api/players`); `player-card` (con
  `data-player`) abre `player-dialog` con «Esta semana», horas y Stats4Us; Escape cierra.
  Con 0–1 jugadores los chequeos de orden/dialog se saltan con aviso, no fallan.
- **Actividad**: los 4 `feed-*` visibles, con items si la API los trae, y **sin**
  «amonestaciones» en toda la página.
- **Reglas**: `rules-content`; 5 `prank-level-card` con `data-level` 1..5 y los nombres de la
  fixture v2.2; `prank-warning` **único y solo en el nivel 5**, con «Acepto bromas destructivas»
  (EC4); `prank-flames` presente; `prank-emblem` presente; 2 `rank-card`; 5 `event-card`;
  `accordion-item` (6 según fixture) abierto por defecto y colapsa/expande con `aria-expanded`.
- **End**: `end-view`/`end-status` bloqueado, mención a la expedición y sin spoilers
  (supervivientes/shulkers/auto-unlock/14 días/3h/warns…).
- **Solicitudes**: si `enabled=false` se acepta el estado no-disponible (se reporta la rama) y
  se salta el login; si hay login: clave mala → `requests-error` (Alert con `role=alert` o
  descendiente) y sigue en login; con `STAFF_TOKEN`: `requests-stats` con 4 contadores,
  refresh, filtros `request-filter-*` coherentes con el estado por solicitud
  (vía `POST /api/requests/list` solo lectura), `request-card` con nombre/nivel y botones
  `data-req-action`/`data-req-id` correctos; **Rechazar abre `alert-dialog` y Cancelar no
  cambia el estado** (solo se confirma si `QA_TOKEN_OK=1`); logout vuelve al login y limpia
  `sessionStorage vc_requests_token`.
- **Móvil (390×844)**: intro con Saltar (storage limpio), `menu-button` abre el Sheet, se
  navega a Reglas desde el Sheet y este se cierra (sin `role=dialog` visible, o sin enlaces
  visibles si el Sheet no usa ese rol).
- **Overflow**: en 1440 y en 390, `scrollWidth - clientWidth <= 1` en `/`, `/jugadores`,
  `/actividad`, `/reglas`, `/end`, `/solicitudes`.

Datos reales vacíos (0 jugadores/solicitudes): la batería usa los payloads `/api/*` como
expectativa — si la API trae 0, acepta estado vacío; solo exige filas concretas cuando la API
dice que las hay.

## Supuestos sobre la UI (los debe cumplir el integrador según `docs/ui-contract.md`)

- Todos los `data-testid` del contrato existen y son los elementos descritos (p. ej.
  `banner-hero` es/contiene una `<img>` con `banner.jpg`; `stat-card`×6 dentro de `stat-cards`;
  `rankings-table` es la tabla; `player-card` es `article[data-player]`; `player-sort` es un
  `<select>` con opciones de muertes/bloques reconocibles por valor o texto).
- Items de feeds/recientes como `li`/`article`/`tr` en `tbody`/`[role=row]`/`*-item`
  **dentro** del contenedor `data-testid` del feed (así se cuentan).
- Skeletons con `data-testid="skeleton"` dentro de `stat-cards` mientras cargan (o clase
  `skeleton`) y desaparecen al llegar los datos.
- Intro: clicks repetidos en `intro-block` terminan mostrando `intro-banner`/`intro-enter`;
  Saltar cierra sin animación; ambos guardan `vc_intro_seen=1`.
- En móvil el `sidebar` está oculto (`:visible` lo excluye) y el Sheet es un `role=dialog`
  (Radix) que se cierra al navegar; `breadcrumb` contiene la etiqueta de la vista
  (Inicio/Jugadores/Actividad/Regla…/End/Solicitud…).
- `end-status` dice «bloqueado» (o «cerrado») y `end-summary`/`/end` mencionan la expedición
  sin revelar requisitos.
- Solicitudes: token en `sessionStorage vc_requests_token`; error de login = Alert montado
  sobre `requests-error`; `requests-stats` muestra los 4 contadores como números en el texto;
  Rechazar abre `alert-dialog` con `alert-cancel`/`alert-confirm`, aceptar/reabrir no confirman.
- Cero errores de consola/pageerror en uso normal (incluido favicon y futuros 404 de recursos):
  la batería es estricta salvo el 401 del login malo durante esa fase.

## QA del módulo de Registros (`tests/qa_registros.py`)

Batería Playwright del módulo Staff `/registros` (Ledger + consola + actividad) en la app levantada:

```powershell
cd apps/monitor
$env:MONITOR_URL = "http://127.0.0.1:8770"   # o https://monitor.delfostrading.com
$env:STAFF_TOKEN = "<clave-staff>"           # en el VPS: /opt/venecoland-web/requests_token.txt
python tests/qa_registros.py
```

- Comprueba 401 sin sesión en `/api/logs/meta|ledger|console|activity`, gate de `/registros`, búsqueda por rango
  en hora de Venezuela (VET) y filtros de Ledger, resumen por jugador, paginación, consola (`latest.log` y
  `.log.gz`, filtro con resaltado y líneas antiguas), actividad (tabs, filtros, jugador), overflow 1440/390 y
  0 errores de consola.
- Para desarrollo local se apuntan `LEDGER_DB`, `AUDIT_DB`, `MC_LOGS_DIR` y `REQUESTS_TOKEN_FILE` a fixtures.
  El bloque de actividad usa un fixture sintético (10 registros: 2 sesiones, 2 muertes de las cuales 1 PvP,
  2 chat, 2 avances y 2 eventos); contra los datos reales de producción se verifica con el script de producción.
- Capturas: `tests/shots/registros_ledger_1440.png`, `registros_consola_1440.png`, `registros_actividad_1440.png`,
  `registros_ledger_390.png`, `registros_actividad_390.png`.
