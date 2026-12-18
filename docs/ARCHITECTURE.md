# Arquitectura — Venecoland Remaster

Este documento describe cómo se conectan la landing de invitación, el monitor del Staff, el servidor Minecraft y los datos del host. Todo el stack web es **Node.js/TypeScript** (Next.js 16 standalone); **no hay Python** en la web.

## 1. Diagrama general

```text
                              INTERNET (HTTPS 443)
                                       │
                                       ▼
                    ┌──────────────────────────────────────┐
                    │           Caddy (host VPS)           │
                    │  TLS automático + reverse proxy      │
                    │  (proceso del host, sin cambios)     │
                    └───────┬──────────────────────┬───────┘
                            │                      │
      invitacion.delfostrading.com        monitor.delfostrading.com
                            │                      │
                            ▼                      ▼
                127.0.0.1:8771          127.0.0.1:8770
        ┌────────────────────────┐   ┌───────────────────────────────┐
        │  venecoland-invitation │   │      venecoland-monitor       │
        │  Next.js 16 standalone │   │  Next.js 16 standalone        │
        │  (contenedor, host net)│   │  (contenedor, host net)       │
        │                        │   │                               │
        │  /  landing pública    │   │  /  /jugadores  /actividad    │
        │  POST /api/applications│   │  /reglas  /end  /solicitudes  │
        │  /api/admin/*          │◄──┼── API admin (X-Admin-Token)   │
        │  /api/health           │   │  /api/overview /api/players…  │
        └───────────┬────────────┘   └───────┬───────────────┬───────┘
                    │ rw                     │ ro            │ loopback
                    ▼                        ▼               ▼
     ╔══════════════════════════════════════════════════════════════════╗
     ║                     DATOS EN EL HOST VPS                         ║
     ║                                                                  ║
     ║  /opt/venecoland-invite/        (rw invitation · ro monitor)     ║
     ║    ├── applications.sqlite  ◄── solicitudes (WAL)                ║
     ║    ├── admin_token.txt      ◄── token admin (600)                ║
     ║    └── ip_salt.txt          ◄── salt hash de IPs (600)           ║
     ║                                                                  ║
     ║  /opt/venecoland-web/           (ro monitor)                     ║
     ║    ├── rules.json           ◄── reglas v2.2 / Escala de Perfil   ║
     ║    └── requests_token.txt   ◄── clave Staff (600)                ║
     ║                                                                  ║
     ║  /opt/minecraft/                (ro monitor)                     ║
     ║    ├── server/audit/audit.sqlite       ◄── auditoría             ║
     ║    ├── server/ledger-data/ledger.sqlite◄── Ledger                ║
     ║    ├── end_state.json                  ◄── estado del End        ║
     ║    └── reports/                        ◄── reportes              ║
     ║  /root/.mc-rcon                 (ro monitor) ◄── pass RCON (600) ║
     ║                                                                  ║
     ║  Servicios locales del host (solo loopback):                     ║
     ║    Minecraft :25565  ·  RCON 127.0.0.1:25575                     ║
     ║    stats4us http://127.0.0.1:8765/api/stats                      ║
     ╚══════════════════════════════════════════════════════════════════╝

  NAVEGADOR
    ├── Público    → https://invitacion.delfostrading.com  (landing + formulario)
    ├── Público    → https://monitor.delfostrading.com     (stats, jugadores, actividad, reglas, End)
    └── Staff      → https://monitor.delfostrading.com/solicitudes
                       └── clave Staff en X-Requests-Token (sessionStorage)
                           └── monitor → POST http://127.0.0.1:8771/api/admin/applications/:id
                                         con X-Admin-Token leído de admin_token.txt
```

### Por qué `network_mode: host`

Los dos contenedores comparten la red del host y el servidor Next escucha directamente en `127.0.0.1` (`HOSTNAME=127.0.0.1`, `PORT=8771` / `PORT=8770`). Ventajas:

- Caddy, que corre en el host, alcanza ambos servicios en `127.0.0.1` sin publicar puertos externos ni redes Docker puente.
- El monitor alcanza por loopback la API de invitación (`127.0.0.1:8771`), stats4us (`127.0.0.1:8765`) y RCON (`127.0.0.1:25575`), como si fuera un proceso más del host.
- Los contenedores **no usan `ports:`**; la única entrada desde Internet es Caddy (80/443).

Consecuencia operativa: los puertos 8770 y 8771 del host solo pueden tener un dueño. Los antiguos servicios systemd `venecoland-web` y `venecoland-invite` deben estar detenidos antes de `docker compose up`.

## 2. Componentes

| Componente | Rol | Runtime | Datos que toca |
|---|---|---|---|
| **Caddy (host)** | Terminación TLS y reverse proxy por dominio | Proceso del host | Ninguno de la app |
| **Invitación** (`apps/invitation`) | Landing pública, formulario-entrevista y API admin | Next.js 16 standalone en `node:24-bookworm-slim`, root, puerto 8771 | `/opt/venecoland-invite` (rw) |
| **Monitor** (`apps/monitor`) | Dashboard público + sección Solicitudes del Staff | Next.js 16 standalone en `node:24-bookworm-slim`, root, puerto 8770 | `/opt/venecoland-invite`, `/opt/venecoland-web`, `/opt/minecraft/...`, `/root/.mc-rcon` (todos ro); API de invitación, stats4us y RCON por loopback |
| **Servidor Minecraft + plugins** | Juego, auditoría, Ledger, RCON, stats4us, End | Procesos del host | Escriben audit/ledger/end_state y stats4us |
| **`mc-backup`** | Snapshots del VPS | Host | Incluye `applications.sqlite` |

**Elección de `node:sqlite`**: tanto invitación como monitor leen SQLite con el módulo nativo `node:sqlite` de Node 24, sin ORM ni binarios nativos que compilar en la imagen. El monitor abre las bases del host en modo solo lectura.

## 3. Flujo de una solicitud

```text
Visitante                 Invitación (8771)                    SQLite                    Monitor (8770)                Staff
   │                            │                                 │                           │                          │
   │ 1. Llena formulario        │                                 │                           │                          │
   │    (landing pública)       │                                 │                           │                          │
   │──POST /api/applications───►│                                 │                           │                          │
   │   JSON validado            │ 2. Límite 32 KB                 │                           │                          │
   │                            │    honeypot `website`           │                           │                          │
   │                            │    rate-limit por hash de IP    │                           │                          │
   │                            │    (6/hora, 3 s entre envíos)   │                           │                          │
   │                            │    validación server-side       │                           │                          │
   │                            │──INSERT status='pending'───────►│                           │                          │
   │◄──201 {ok,id,code,message}─│    (ip_hash con salt)           │                           │                          │
   │                            │                                 │                           │                          │
   │                            │                                 │◄──SELECT (INVITE_DB ro)───│                          │
   │                            │                                 │                           │ 3. Staff abre /solicitudes│
   │                            │                                 │                           │◄──clave Staff + POST list─│
   │                            │                                 │                           │   (X-Requests-Token)     │
   │                            │                                 │                           │──POST /api/requests/list►│
   │                            │                                 │                           │◄──solicitudes + counts────│
   │                            │                                 │                           │                          │
   │                            │                                 │                           │ 4. Staff acepta/rechaza  │
   │                            │                                 │                           │◄──POST /api/requests/:id──│
   │                            │                                 │                           │   {status, admin_notes}  │
   │                            │◄──POST /api/admin/applications/:id (X-Admin-Token)──────────│                          │
   │                            │──UPDATE status, reviewed_ts,──►│                           │                          │
   │                            │  admin_notes                    │                           │                          │
   │                            │◄──200 {ok, application}─────────┼───────────────────────────│                          │
   │                            │                                 │                           │──200/404/502────────────►│
```

Notas del flujo:

- Una solicitud válida se guarda como `pending` y solo entonces cuenta para el rate-limit. El honeypot (`website` no vacío) y los envíos inválidos no se guardan.
- `reviewed_ts` se fija cuando el estado pasa a `accepted` o `rejected`; si el Staff reabre a `pending`, se limpia. Las notas (`admin_notes`, máx. 4000 caracteres) se pueden editar por separado.
- La sección `/solicitudes` del monitor es **privada del Staff**: el monitor valida `X-Requests-Token` contra `/opt/venecoland-web/requests_token.txt` y luego usa `X-Admin-Token` (leído de `/opt/venecoland-invite/admin_token.txt`) para hablar con la API admin de invitación. El navegador nunca ve el token admin.
- Si la API de invitación no está disponible, el monitor devuelve un error controlado y la UI muestra un estado de error sin romper la página.
- El resto de secciones del monitor (inicio, jugadores, actividad, reglas, End) son públicas y de solo lectura.

## 4. Seguridad y privacidad

### Superficie expuesta

| Capa | Control |
|---|---|
| Red | Contenedores en `127.0.0.1` vía `network_mode: host`; solo Caddy escucha en 80/443. Sin `ports:` publicados |
| Caddy | TLS automático, proxy inverso por dominio; añade cabeceras TLS del host |
| Next.js | Sin CORS abierto: las APIs se consumen same-origin a través de Caddy; el monitor llama a invitación por loopback |
| Respuestas API | JSON con `Cache-Control: no-store` (datos de solicitudes nunca se cachean); errores genéricos `{ ok: false, error }` sin filtrar stack traces |
| Archivos | `Dockerfile` multi-stage: solo standalone + estáticos + `public/`; `.dockerignore` excluye `node_modules`, `.next`, `data`, `.env*`, `Dockerfile`, `public/uploads`, logs |

### Formulario de invitación

- **Validación server-side** de todos los campos (longitudes, edades, respuestas obligatorias, `prank_level` 1–5, waiver del nivel 5) además de la validación de UX en cliente.
- **Límite de cuerpo**: 32 768 bytes, comprobado por `Content-Length` y por longitud real en UTF-8 (`413`).
- **Honeypot antispam**: campo `website`; si llega con contenido se responde `400` genérico sin guardar ni consumir rate-limit.
- **Rate-limit en memoria** por hash de IP: máximo 6 solicitudes guardadas por hora y mínimo 3 s entre envíos; al exceder responde `429` con `Retry-After`. Los envíos inválidos no cuentan. El estado vive en `globalThis` y se reinicia con el proceso (aceptable para un único contenedor).
- **IP hasheada**: la IP del cliente (primer valor de `X-Forwarded-For` puesto por Caddy, o `X-Real-IP`) se combina con un salt persistente en `/opt/venecoland-invite/ip_salt.txt` (permisos `600`, generado si no existe) y se guarda solo el hash (`ip_hash`); nunca la IP cruda.

### Tokens y secretos

| Secreto | Ubicación en el host | Permisos | Quién lo usa | Cómo se valida |
|---|---|---|---|---|
| Token admin de invitación | `/opt/venecoland-invite/admin_token.txt` | `600` | API admin de invitación; monitor (lo lee del volumen ro) | Cabecera `X-Admin-Token` o `Authorization: Bearer`; comparación en tiempo constante (SHA-256 + `timingSafeEqual`). Se lee en cada petición, lo que permite rotarlo sin reiniciar; si falta, se genera con 32 bytes aleatorios base64url |
| Clave Staff de Solicitudes | `/opt/venecoland-web/requests_token.txt` | `600` | Monitor y navegador del Staff | El monitor la compara con `X-Requests-Token`; el navegador la guarda solo en `sessionStorage` y se descarta al cerrar la pestaña |
| Salt de hash de IP | `/opt/venecoland-invite/ip_salt.txt` | `600` | Invitación | 16 bytes aleatorios en hex; se genera si no existe |
| Contraseña RCON | `/root/.mc-rcon` | `600` | Monitor (montaje `:ro`) | Se lee del archivo; nunca se pasa por variable de entorno ni se escribe en logs |
| Reglas | `/opt/venecoland-web/rules.json` | lectura | Monitor | Dato público, montado `:ro` |

- **Nunca** se guardan tokens en el repositorio, en `.env.example`, en `docker-compose.yml` ni en logs. `.gitignore` cubre `.env*` (salvo `.env.example`), `*.sqlite*`, `*admin_token.txt`, `ip_salt.txt`, `requests_token.txt`, backups y logs.
- Los bind mounts del monitor son **solo lectura** (`:ro`); únicamente invitación escribe en `/opt/venecoland-invite`.
- Los contenedores corren como root de forma deliberada: el monitor necesita leer `/root/.mc-rcon` y ambos leen/escriben rutas de `/opt` montadas del host. El aislamiento frente a Internet lo da el loopback + Caddy, no el usuario Linux.

### Cabeceras y autenticación

- `X-Admin-Token` (o `Authorization: Bearer …`) para la API admin de invitación. Sin token o token incorrecto → `401` con `WWW-Authenticate: Bearer`.
- `X-Requests-Token` para `/api/requests/list` y `/api/requests/:id` del monitor. Sin clave válida → `401`.
- Las claves nunca se incluyen en query strings ni en URLs.
- Los endpoints públicos (`/api/health`, `/api/overview`, `/api/players`, `/api/player/:name`, `/api/activity`, `/api/end`, `/api/rules`, `/api/requests/status`, `/api/content`, `/api/applications`) no exponen secretos ni datos personales de solicitudes.
- `ip_hash` y `admin_notes` no salen de la API admin; la lista pública de solicitudes no existe.

### Privacidad y contenido

- **Solicitudes**: solo el Staff autenticado ve los datos personales (nombre, nick, Discord, edad, país, respuestas). No se muestran en el monitor público ni en la landing.
- **El End sin spoilers**: `/api/end` y la página `/end` solo exponen si está bloqueado/desbloqueado y el aviso público; los requisitos de la expedición no se filtran.
- **Reglas v2.2**: el monitor sirve `rules.json` del host (la landing usa su `content.json` alineado); la Escala de Perfil 1–5, colores y emblemas de arepa se renderizan desde esos datos.
- **Logs**: los errores se registran con mensajes genéricos; no se imprimen tokens, contraseñas ni contenido completo de solicitudes.

## 5. Estructura de datos

### `applications` (SQLite, `/opt/venecoland-invite/applications.sqlite`)

| Columna | Tipo | Notas |
|---|---|---|
| `id` | INTEGER PK AUTOINCREMENT | Código público `#000123` |
| `created_ts` | INTEGER | Unix segundos |
| `name`, `mc_nick`, `discord` | TEXT | Datos de contacto |
| `age`, `country` | TEXT / NULL | Opcionales |
| `prank_level` | INTEGER | 1–5 (Escala de Perfil) |
| `answers_json` | TEXT | Respuestas de la entrevista + `accept_contact` + `waiver_ack` |
| `hours_week` | TEXT / NULL | Informativo (no hay mínimo de horas) |
| `accept_rules` | INTEGER | 1 al aceptar |
| `status` | TEXT | `pending` \| `accepted` \| `rejected` |
| `admin_notes` | TEXT / NULL | Notas privadas del Staff |
| `reviewed_ts` | INTEGER / NULL | Se fija al revisar (`accepted`/`rejected`) |
| `ip_hash` | TEXT / NULL | Hash con salt; nunca IP cruda |

Índices por `created_ts` y `status`. La base se abre en modo WAL con `busy_timeout=5000` y `synchronous=NORMAL`; se inicializa de forma perezosa (nunca en tiempo de build).

### Otras fuentes del monitor (solo lectura)

| Fuente | Uso |
|---|---|
| `rules.json` | Reglas, pranks, rangos, warns y eventos |
| `audit.sqlite` / `ledger.sqlite` | Actividad, muertes, PvP, sesiones, avances, bloques |
| `end_state.json` | Estado del End sin spoilers |
| `reports/` | Reportes del servidor |
| `stats4us` (`127.0.0.1:8765`) | Estadísticas complementarias por jugador |
| RCON (`127.0.0.1:25575`) | Estado en vivo del servidor (jugadores online, versión, MOTD) |

## 6. Despliegue y ciclo de vida

```text
git pull / tar  →  docker compose build  →  docker compose up -d
                                                   │
                     healthcheck /api/health ◄─────┤ (node fetch cada 30 s, start_period 20 s)
                     (invitación + monitor)        │
                                                   ▼
                              Caddy (host) → HTTPS → navegador
```

- **Healthchecks**: `node -e "fetch('http://127.0.0.1:877X/api/health')…"` dentro de cada contenedor; `docker compose ps` muestra `healthy`.
- **Idempotencia**: `scripts/vps-deploy.sh` construye, levanta, espera hasta ~40 s por healthcheck, muestra `ps` e imprime URLs.
- **Rollback**: `docker compose down` + `systemctl enable --now venecoland-web venecoland-invite`; los datos permanecen en `/opt` y la SQLite es la misma. Detalle en [`DEPLOYMENT.md`](DEPLOYMENT.md).
- **Backups**: `mc-backup` incluye `applications.sqlite`; para copias manuales consistentes se usa `.backup` de SQLite (ver `DEPLOYMENT.md`).

## 7. Decisiones de diseño

1. **Dos apps Next.js independientes** en lugar de una sola: la invitación puede estar pública y ligera; el monitor tiene acceso de solo lectura a muchos datos del host y su propia clave Staff. Cada una se construye y despliega por separado.
2. **SQLite compartida como contrato de datos**: invitación escribe; monitor lee y delega las mutaciones en la API admin (nunca escribe la base directamente). Así hay una sola fuente de verdad y una única ruta de auditoría para cambios de estado.
3. **Archivos para secretos** en lugar de variables de entorno: permite rotación sin reconstruir imágenes, permisos `600` y evita que los secretos queden en `docker inspect` o en el repo.
4. **`network_mode: host`** para integración simple con Caddy, stats4us, RCON y el servidor Minecraft en un único VPS.
5. **Cero Python**: `node:sqlite` + Next.js cubren persistencia, API, renderizado y healthchecks con un solo runtime (Node 24), reduciendo dependencias y superficie de ataque.
