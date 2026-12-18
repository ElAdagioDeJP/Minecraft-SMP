<div align="center">

# Venecoland Remaster

**SMP vanilla 26.4 · Comunidad · Humor sano · Reglas claras**

Landing de invitación, formulario-entrevista y monitor del servidor en un monorepo **100 % Node.js / TypeScript**.

![Next.js](https://img.shields.io/badge/Next.js-16.5.3-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-24-5FA04E?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Docker Compose](https://img.shields.io/badge/Docker_Compose-ready-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![Cero Python](https://img.shields.io/badge/Cero_Python-web-3776AB?style=for-the-badge&logo=python&logoColor=white)

</div>

---

## ¿Qué es Venecoland Remaster?

**Venecoland Remaster** es un SMP vanilla de Minecraft (Fabric **26.4**, sin mods obligatorios ni chat de voz obligatorio) inspirado en EliteCraft 4: comunidad chill, pranks con lore, auditoría con Ledger, economía a partir del día 30 y consecuencias justas. La idea es **disfrutar, no cumplir horarios**.

Este repositorio contiene toda la infraestructura web del proyecto: la **invitación pública** con su formulario-entrevista y la **API admin** sobre SQLite, más el **monitor** con estadísticas, jugadores, actividad, reglas v2.2 y la gestión privada de **Solicitudes** para el Staff.

> **Cero Python en la web.** Todo el stack web es Node.js + TypeScript: Next.js 16 (App Router, `output: "standalone"`), React 19, Tailwind CSS v4 y `node:sqlite` como base de datos. No hay Flask, FastAPI ni scripts Python en `apps/`.

## Qué incluye

| App | Ruta | Puerto local | Qué hace |
|---|---|---|---|
| **Invitación** | `apps/invitation` | `8771` | Landing pública estilo Minecraft, formulario-entrevista con validación, honeypot y rate-limit; guarda solicitudes en SQLite (`applications.sqlite`); expone API admin protegida con token para listar, revisar, aceptar/rechazar, anotar y borrar solicitudes. |
| **Monitor** | `apps/monitor` | `8770` | Dashboard público/privado: estado del servidor, resumen y rankings, jugadores y ficha por jugador, actividad reciente, **El End** (sin spoilers), reglas v2.2 con la **Escala de Perfil**, y sección **Solicitudes** solo para el Staff con clave propia. |

## Stack tecnológico

| Capa | Tecnología |
|---|---|
| Framework | **Next.js 16.5.3** (App Router, Route Handlers, `output: "standalone"`) |
| UI | **React 19**, **Tailwind CSS v4** (`@tailwindcss/postcss`), `lucide-react`, `clsx` + `tailwind-merge` |
| Estilo | **Minecrafty**: fuentes pixel (Press Start 2P / Silkscreen / Pixelify Sans / VT323) + Noto Sans, texturas SVG tileables (tierra, hierba, piedra, madera), botones beveled con sombras duras y bordes escalonados (ver `docs/minecraft-design-notes.md`) |
| Componentes | Estructura tipo **shadcn/ui**: componentes propios en `src/components/ui`, utilidad `cn()` y patrones de composición accesibles (sin dependencias pesadas extra) |
| Datos | **`node:sqlite`** nativo de Node.js (`DatabaseSync`), WAL + `busy_timeout`, sin ORM ni binarios externos |
| Runtime | **Node.js 24** en Docker (`node:24-bookworm-slim`); local requiere Node `>= 22` (recomendado 24) |
| Despliegue | **Docker Compose v2** con `network_mode: host` + Caddy del host como reverse proxy |

## Estructura del repositorio

```text
Minecraft-SMP/
├── apps/
│   ├── invitation/                 # Landing pública + formulario + API admin (8771)
│   │   ├── src/
│   │   │   ├── app/                # page, layout, globals.css y Route Handlers /api/*
│   │   │   ├── components/         # UI Minecraft (ui/, secciones, formulario, admin)
│   │   │   ├── content/            # content.json (textos, reglas y Escala de Perfil)
│   │   │   └── lib/                # db (node:sqlite), validación, tokens, rate-limit
│   │   ├── public/                 # texturas, imágenes y assets estáticos
│   │   ├── Dockerfile
│   │   ├── .dockerignore
│   │   ├── next.config.ts          # output: "standalone"
│   │   ├── package.json
│   │   └── package-lock.json
│   └── monitor/                    # Dashboard + Solicitudes del Staff (8770)
│       ├── src/
│       │   ├── app/                # inicio, /jugadores, /actividad, /reglas, /end, /solicitudes y /api/*
│       │   ├── components/         # shell, gráficos/tablas, fichas, modales, UI Minecraft
│       │   └── lib/                # tipos, SQLite de auditoría/Ledger, stats4us, RCON, solicitudes
│       ├── fixtures/rules.json     # datos de ejemplo para desarrollo local
│       ├── docs/ui-contract.md     # contrato de UI/QA del monitor
│       ├── public/                 # texturas, banners e imágenes
│       ├── Dockerfile
│       ├── .dockerignore
│       ├── next.config.ts
│       ├── package.json
│       └── package-lock.json
├── docs/
│   ├── ARCHITECTURE.md             # arquitectura, flujos y seguridad
│   ├── DEPLOYMENT.md               # guía paso a paso de despliegue en el VPS
│   └── minecraft-design-notes.md   # lenguaje visual Minecraft (referencia de diseño)
├── scripts/
│   └── vps-deploy.sh               # build + up + espera de healthchecks + URLs
├── docker-compose.yml              # servicios invitation y monitor (host network)
├── .env.example                    # plantilla comentada de variables (sin secretos)
├── .gitignore
└── README.md
```

## Requisitos

| Entorno | Necesitas |
|---|---|
| Desarrollo local | **Node.js >= 22.5** (recomendado **24 LTS**) por `node:sqlite`; pnpm; Git |
| VPS / producción | Docker Engine + plugin `docker compose` v2; `curl`; Caddy en el host; el servidor Minecraft y sus plugins/datos ya desplegados en `/opt/minecraft` y `/opt/venecoland-web` |

> `next.config.ts` usa `output: "standalone"`. El Dockerfile multi-stage compila con `pnpm install --frozen-lockfile` y copia solo el servidor standalone, `.next/static` y `public/` a una imagen `node:24-bookworm-slim`.

## Desarrollo local

```bash
# Terminal 1 — Invitación (http://localhost:8771)
cd apps/invitation
pnpm install
pnpm dev
```

```bash
# Terminal 2 — Monitor (http://localhost:8770)
cd apps/monitor
pnpm install
pnpm dev
```

- En local, invitación crea por defecto `data/applications.sqlite`, `data/admin_token.txt` y `data/ip_salt.txt` (todo ignorado por Git). Puedes sobreescribir rutas con las variables de `.env.example`.
- Para el monitor en local puedes exportar `RULES_FILE=./fixtures/rules.json` y las rutas de datos que necesites; si algún origen no está disponible, la UI debe degradar con estados vacíos.
- Build de producción local: `pnpm build && pnpm start` dentro de cada app.

## Docker Compose y despliegue

```bash
# En el VPS, dentro de /opt/venecoland-apps
docker compose up -d --build
# o el script idempotente (build + up + healthchecks + URLs)
bash scripts/vps-deploy.sh
```

- **`network_mode: host`**: los contenedores no publican `ports:`. Next escucha directamente en `127.0.0.1:8771` (invitación) y `127.0.0.1:8770` (monitor) del host, gracias a `HOSTNAME` y `PORT`. Así el monitor alcanza `127.0.0.1:8771`, `127.0.0.1:8765` (stats4us) y `127.0.0.1:25575` (RCON) sin redes Docker extra.
- **Caddy del host** hace de reverse proxy HTTPS hacia `127.0.0.1:8771` y `127.0.0.1:8770` (el `Caddyfile` no cambia). Los dominios configurados en la app son `https://invitacion.delfostrading.com` y `https://monitor.delfostrading.com`.
- **Datos en el host (volúmenes):**

| Ruta en el host | Contenedor | Modo | Contenido |
|---|---|---|---|
| `/opt/venecoland-invite` | invitation | rw | `applications.sqlite` (+ WAL), `admin_token.txt`, `ip_salt.txt` |
| `/opt/venecoland-invite` | monitor | ro | misma SQLite y token admin en solo lectura |
| `/opt/venecoland-web` | monitor | ro | `rules.json` (v2.2) y `requests_token.txt` |
| `/opt/minecraft/server/audit` | monitor | ro | auditoría del servidor (`audit.sqlite`) |
| `/opt/minecraft/server/ledger-data` | monitor | ro | datos de Ledger (`ledger.sqlite`) |
| `/opt/minecraft/end_state.json` | monitor | ro | estado bloqueado/desbloqueado del End (sin spoilers) |
| `/opt/minecraft/reports` | monitor | ro | reportes del servidor |
| `/root/.mc-rcon` | monitor | ro | contraseña RCON (archivo, nunca en variables ni logs) |

> **Ojo con los montajes de archivo único** (`end_state.json`, `/root/.mc-rcon`): si el archivo no existe en el host, Docker crea un directorio vacío en su lugar y el contenedor falla. Crea/verifica esos archivos antes del primer `docker compose up`. En el VPS `end_state.json` ya existe.

- **Healthchecks**: ambos servicios consultan `GET /api/health` con `node -e "fetch(...)"` cada 30 s (`start_period: 20s`, 3 reintentos). `docker compose ps` debe mostrarlos como `healthy`.
- **Liberar puertos**: si aún corren los servicios systemd antiguos (`venecoland-web`, `venecoland-invite`), detenlos antes (`sudo systemctl disable --now venecoland-web venecoland-invite`). El detalle completo está en [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

## Variables de entorno

`.env.example` es solo una plantilla comentada (sin secretos). En el VPS los valores los inyecta `docker-compose.yml`; nunca guardes tokens reales en `.env.example` ni en el repositorio.

| Variable | App | Valor en producción | Descripción |
|---|---|---|---|
| `NODE_ENV` | ambas | `production` | Modo de ejecución |
| `PORT` | invitation | `8771` | Puerto HTTP (solo loopback con `HOSTNAME`) |
| `HOSTNAME` | invitation | `127.0.0.1` | Interfaz de escucha |
| `INVITE_DB` | ambas | `/opt/venecoland-invite/applications.sqlite` | Ruta SQLite de solicitudes (invitación escribe; monitor lee) |
| `INVITE_ADMIN_TOKEN_FILE` | invitation | `/opt/venecoland-invite/admin_token.txt` | Archivo con el token de administración (no el token) |
| `INVITE_IP_SALT_FILE` | invitation | `/opt/venecoland-invite/ip_salt.txt` | Archivo con el salt para hashear IPs (no el salt) |
| `PORT` | monitor | `8770` | Puerto HTTP (solo loopback con `HOSTNAME`) |
| `HOSTNAME` | monitor | `127.0.0.1` | Interfaz de escucha |
| `RULES_FILE` | monitor | `/opt/venecoland-web/rules.json` | Reglas del servidor (v2.2) |
| `REQUESTS_TOKEN_FILE` | monitor | `/opt/venecoland-web/requests_token.txt` | Archivo con la clave Staff de Solicitudes |
| `INVITE_TOKEN_FILE` | monitor | `/opt/venecoland-invite/admin_token.txt` | Token para llamar a la API admin de invitación |
| `AUDIT_DB` | monitor | `/opt/minecraft/server/audit/audit.sqlite` | Base de auditoría del servidor |
| `LEDGER_DB` | monitor | `/opt/minecraft/server/ledger-data/ledger.sqlite` | Base de Ledger |
| `END_STATE_FILE` | monitor | `/opt/minecraft/end_state.json` | Estado del End |
| `STATS4US_URL` | monitor | `http://127.0.0.1:8765/api/stats` | API local de stats4us |
| `INVITE_ADMIN_URL` | monitor | `http://127.0.0.1:8771` | API de invitación para gestionar Solicitudes |
| `RCON_HOST` | monitor | `127.0.0.1` | Host RCON del servidor Minecraft |
| `RCON_PORT` | monitor | `25575` | Puerto RCON |
| `RCON_PASSWORD_FILE` | monitor | `/root/.mc-rcon` | Archivo con la contraseña RCON |

> En local, invitación usa por defecto `./data/applications.sqlite`, `./data/admin_token.txt` y `./data/ip_salt.txt`. El monitor lee las rutas anteriores si están definidas.

## Endpoints API (resumen)

### Invitación (`127.0.0.1:8771`)

| Método y ruta | Auth | Descripción |
|---|---|---|
| `GET /api/health` | pública | Salud del servicio y ping a SQLite (`db: "ok" \| "error"`) |
| `GET /api/content` | pública | Contenido de la landing (`content.json`) |
| `GET /api/rules` | pública | Reglas/contenido para la landing |
| `POST /api/applications` | pública + rate-limit + honeypot | Crea una solicitud `pending`; responde `201 { ok, id, code, message }`; errores `400` (validación), `413` (cuerpo > 32 KB), `429` (rate-limit con `Retry-After`), `500` |
| `GET /api/admin/applications` | `X-Admin-Token` (o `Authorization: Bearer`) | Lista solicitudes y contadores; filtro opcional `?status=pending\|accepted\|rejected` |
| `GET /api/admin/applications/:id` | admin | Detalle de una solicitud |
| `POST /api/admin/applications/:id` | admin | Actualiza `status` y/o `admin_notes`; al pasar a `accepted`/`rejected` fija `reviewed_ts` (al reabrir a `pending` lo limpia) |
| `DELETE /api/admin/applications/:id` | admin | Elimina una solicitud |

### Monitor (`127.0.0.1:8770`)

| Método y ruta | Auth | Descripción |
|---|---|---|
| `GET /api/health` | pública | Salud del monitor |
| `GET /api/overview` | pública | Estado del servidor, totales, semana, rankings y feeds recientes |
| `GET /api/players` | pública | Resumen de jugadores (horas, sesiones, muertes, PvP, bloques, stats4us) |
| `GET /api/player/:name` | pública | Ficha detallada de un jugador |
| `GET /api/activity` | pública | Feeds de muertes, PvP, sesiones y avances |
| `GET /api/end` | pública | Estado del End sin spoilers |
| `GET /api/rules` | pública | Reglas v2.2, Escala de Perfil, rangos, warns y eventos |
| `GET /api/requests/status` | pública | Indica si la sección Solicitudes está habilitada (`{ enabled }`) |
| `POST /api/requests/list` | `X-Requests-Token` | Lista solicitudes y contadores para el Staff (lee la SQLite de invitación) |
| `POST /api/requests/:id` | `X-Requests-Token` | Cambia estado (`accepted`/`rejected`/`pending`) y/o notas; delega en la API admin de invitación con `X-Admin-Token` |

Las rutas de página del monitor son `/`, `/jugadores`, `/actividad`, `/reglas`, `/end` (públicas) y `/solicitudes` (privada del Staff, con la clave pedida en pantalla y guardada en `sessionStorage`).

## Escala de Perfil (pranks 1–5)

Cada miembro elige su nivel de consentimiento al entrar. **No puedes hacer una prank de nivel superior al tuyo ni al de tu víctima**; la víctima siempre puede pedir que se retire. Los niveles 4 y 5 requieren aprobación previa de la Administración y el nivel 5 exige además el waiver EC4. El día 1 del servidor no se permiten pranks.

| Nivel | Nombre | Emblema (arepa) | Color | Señal | Límite |
|:---:|---|---|---|---|---|
| 1 | **El Pacifista** | Arepa Lisa | `#E9D8A6` | Cero drama | Bromas visuales, carteles o detalles que se arreglan en segundos |
| 2 | **El Bromista** | Arepa de Queso | `#F6C445` | Aguanta el vacile | Sustos rápidos, animales sueltos o pequeños obstáculos |
| 3 | **El Saboteador** | Reina Pepiada | `#6FCF6A` | Ya molesta de verdad | Redstone, esconder cofres o arruinar rutinas sin destruir |
| 4 | **El Anarquista** | Arepa Pabellón | `#E14B3B` | Aprobación admin | Trampas letales y sabotaje complejo aprobados por el Staff |
| 5 | **El Extremista** | La Quemá | `#A855F7` | Aprobación + waiver EC4 | TNT, Withers y destrucción de base aprobados, con compensación/reparación |

## Seguridad y privacidad

- **Nunca subas secretos, tokens, bases SQLite ni `.env`** al repositorio: `.gitignore` excluye `*.sqlite*`, `*admin_token.txt`, `ip_salt.txt`, `requests_token.txt`, `.env*` (salvo `.env.example`), backups y logs.
- **Token admin de invitación**: vive en `/opt/venecoland-invite/admin_token.txt` (permisos `600`, se genera solo si no existe y se lee en cada petición para permitir rotación en caliente). Se envía en `X-Admin-Token` o `Authorization: Bearer` y se compara en tiempo constante.
- **Clave Staff de Solicitudes**: vive en `/opt/venecoland-web/requests_token.txt` (permisos `600`), se escribe en `/solicitudes` y se guarda solo en `sessionStorage`; el monitor la valida contra el archivo y no se registra en logs.
- **Formulario**: validación server-side, límite de cuerpo de 32 KB, honeypot `website`, rate-limit en memoria (máx. 6 envíos/hora y 3 s entre envíos por IP), IP **hasheada con salt** persistente (nunca se guarda la IP cruda).
- **Sin CORS abierto**: las APIs son same-origin; el navegador solo habla con el monitor a través de Caddy y el monitor llama a la invitación por loopback (`127.0.0.1`). Las respuestas JSON usan `Cache-Control: no-store`; los datos de solicitudes no se cachean.
- **El End sin spoilers**: el monitor solo muestra el estado bloqueado/desbloqueado; los requisitos de la expedición se revelan en su momento.
- **Rotación de tokens y backups**: procedimiento en [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md). `mc-backup` ya incluye `applications.sqlite` en sus snapshots.

## Documentación

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — diagrama de arquitectura, flujo de una solicitud y capas de seguridad.
- [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) — despliegue paso a paso en el VPS Contabo, verificación, rollback, rotación de tokens y backups.
- [`docs/minecraft-design-notes.md`](docs/minecraft-design-notes.md) — notas del lenguaje visual Minecrafty.

## Créditos

- **Comunidad y Staff de Venecoland Remaster**, por construir un SMP chill, con humor sano y reglas claras.
- Inspiración original: **EliteCraft 4**.
- Diseño visual basado en el lenguaje de **minecraft.net** (documentado en `docs/minecraft-design-notes.md`), con componentes y texturas propias.
- Stack open source: **Next.js**, **React**, **Tailwind CSS**, **TypeScript**, **Node.js** y **Lucide**.
- **Cero Python en la web**: solo Node.js/TypeScript de punta a punta. Hecho con cariño (y arepas) para la comunidad.
