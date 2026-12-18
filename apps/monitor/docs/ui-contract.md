# Contrato UI / QA — Monitor Venecoland (Next.js 16, apps/monitor)

App Router con rutas reales:
- `/` → Inicio
- `/jugadores` → Jugadores + modal de ficha
- `/actividad` → Actividad
- `/reglas` → Reglas y rangos (nueva Escala de Perfil 1–5)
- `/end` → El End
- `/solicitudes` → Solicitudes (privada del Staff)

El layout raíz (AppShell) incluye sidebar/header/breadcrumb/footer + `IntroOverlay` (primera visita).
Los datos se consumen SIEMPRE desde las API routes del propio Next (`/api/overview`, `/api/players`,
`/api/player/<n>`, `/api/activity`, `/api/end`, `/api/rules`, `/api/health`, `/api/requests/status`,
`/api/requests/list`, `/api/requests/<id>`). Los tipos están en `src/lib/types.ts`.

## data-testid obligatorios

App shell:
- `sidebar` (aside), `sidebar-link-<vista>` (`inicio|jugadores|actividad|reglas|end|solicitudes`)
- `header`, `breadcrumb`, `menu-button` (móvil), `copy-ip`, `cta-invite` (href https://invitacion.delfostrading.com, target _blank, rel noopener)
- `intro-overlay` (solo primera visita), `intro-block` (bloque de tierra 3D que se rompe), `intro-skip` (botón Saltar)
- `footer`

Inicio (`/`):
- `banner-hero` (imagen/banner hero con `banner.jpg`)
- `stat-cards` con 6 `stat-card`
- `end-summary`, `server-info`
- `weekly-activity`
- `rankings`, `rankings-table` (table), `ranking-tab-playtime|pvp|deaths|blocks`
- `recent-deaths`, `recent-pvp`

Jugadores (`/jugadores`):
- `player-search` (input), `player-sort` (select), `players-grid`, `player-card` (article con `data-player="Nick"`, role button, tabindex 0)
- `player-dialog` (contenedor del Dialog de ficha), `player-dialog-close`

Actividad (`/actividad`):
- `feed-deaths`, `feed-pvp`, `feed-sessions`, `feed-advancements`

Reglas (`/reglas`):
- `rules-content`, `prank-level-card` (5, con `data-level="1..5"`), `prank-emblem` (emblema arepa), `prank-flames` (fuego animado por nivel), `prank-warning` (solo nivel 5, juramento EC4)
- `accordion-item` (6 secciones de reglas generales, abiertas por defecto; trigger con aria-expanded)
- `rank-card` (2), `event-card` (5)

End (`/end`): `end-view`, `end-status`.

Solicitudes (`/solicitudes`):
- `requests-login`, `requests-token-input`, `requests-login-submit`, `requests-error`
- `requests-stats` (4 contadores), `requests-refresh`, `requests-logout`
- `request-filter-all|pending|accepted|rejected`
- `requests-list`, `request-card` (article con `data-req="<id>"`)
- botones de acción con `data-req-action="accepted|rejected|pending"` y `data-req-id="<id>"`
- `alert-dialog` (solo abierto al pulsar Rechazar), `alert-cancel`, `alert-confirm`
Skeletons: cualquier skeleton lleva `data-testid="skeleton"` (y `class="skeleton"` si se quiere).

## Comportamiento
- Intro (shadcn limpio): si `localStorage.getItem("vc_intro_seen") !== "1"`, overlay zinc a pantalla completa
  con bloque de tierra 3D en el centro y pico que entra por la derecha golpeando (swing); grietas por etapas y
  partículas al impactar; mina solo (~2,6s) y click en el bloque acelera. Al romperse, el bloque estalla y se
  revela la web directamente (sin paso de bienvenida intermedio; no existen `intro-banner` ni `intro-enter`).
  Botón Saltar arriba a la derecha; romper/Saltar guardan `vc_intro_seen=1`. `prefers-reduced-motion`: salta directo.
- Estilo: shadcn/ui new-york dark zinc (tokens oklch en `globals.css`), Geist + Geist Mono, iconos lucide por
  nivel (Shield, PartyPopper, Wrench, Bomb, Skull) con el color como dot/badge; fuego de estatus como fila
  sutil de iconos Flame. Sin texturas pixel, sin fuentes pixel, sin pergaminos ni emojis.
- Solicitudes: clave Staff en `sessionStorage` (`vc_requests_token`); POST a `/api/requests/list` y
  `/api/requests/<id>` con header `X-Requests-Token`. Rechazar abre AlertDialog con Cancelar/Rechazar
  (foco inicial en Cancelar); aceptar/reabrir actúan directo. Filtros por estado. Notas del Staff.
- Niveles: los datos salen de `/api/rules` (`pranks.levels`, ids 1..5, color, emblem, warning nivel 5).
- Errores de red/API: mostrar Alert/empty state, nunca romper consola (0 errores de consola en uso normal).
- Responsive 1440 y 390 sin scroll horizontal.
