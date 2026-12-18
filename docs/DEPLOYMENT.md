# Despliegue en el VPS (Contabo)

Guía paso a paso para desplegar **Venecoland Remaster** (invitación + monitor) con Docker Compose en el VPS Contabo, conviviendo con el servidor Minecraft, Caddy y los datos existentes. Sustituye a los servicios systemd antiguos `venecoland-web` (monitor) y `venecoland-invite` (invitación).

> **Resumen rápido** (con los servicios antiguos ya detenidos y los datos en su sitio):
> ```bash
> cd /opt/venecoland-apps
> bash scripts/vps-deploy.sh
> ```

## 0. Antes de empezar: qué hay en el VPS

| Recurso | Ruta / valor | Notas |
|---|---|---|
| Repo de apps web | `/opt/venecoland-apps` | Aquí se clona o descomprime este repositorio |
| Datos de invitación | `/opt/venecoland-invite/` | `applications.sqlite`, `admin_token.txt`, `ip_salt.txt` (rw para invitation, ro para monitor) |
| Reglas y clave Staff | `/opt/venecoland-web/` | `rules.json` (v2.2), `requests_token.txt` |
| Datos de Minecraft | `/opt/minecraft/` | `server/audit/audit.sqlite`, `server/ledger-data/ledger.sqlite`, `end_state.json`, `reports/` |
| RCON | `/root/.mc-rcon` | Archivo con la contraseña RCON (solo lo lee el monitor, montado `:ro`) |
| stats4us | `http://127.0.0.1:8765/api/stats` | Servicio local existente |
| Caddy | proceso del host | Ya hace reverse proxy a `127.0.0.1:8770` y `127.0.0.1:8771`; **no se toca** |
| Puertos | `8770` monitor, `8771` invitación | Se exponen solo en `127.0.0.1` (host network + `HOSTNAME=127.0.0.1`) |

**Montajes de archivo único:** `docker-compose.yml` monta `/opt/minecraft/end_state.json` y `/root/.mc-rcon` como archivos individuales. Si un archivo no existe en el host, Docker crea un **directorio vacío** con ese nombre y el contenedor falla al leerlo. Verifica antes con `ls -l`; `end_state.json` ya existe en el VPS. Si algún día falta `/root/.mc-rcon`, créalo con permisos `600` (no lo imprimas en terminales compartidas).

## 1. Instalar Docker y Compose v2

```bash
sudo apt-get update
sudo apt-get install -y docker.io docker-compose-v2 curl
sudo systemctl enable --now docker
docker --version
docker compose version
```

Si tu usuario no es `root`, añúdelo al grupo `docker` (cierra sesión y vuelve a entrar) o ejecuta los comandos con `sudo`:

```bash
sudo usermod -aG docker "$USER"
```

## 2. Subir el repositorio a `/opt/venecoland-apps`

**Opción A — git:**

```bash
sudo mkdir -p /opt/venecoland-apps
sudo chown "$USER":"$USER" /opt/venecoland-apps
git clone <URL-del-repositorio> /opt/venecoland-apps
cd /opt/venecoland-apps
git pull --ff-only   # en despliegues posteriores
```

**Opción B — tar desde tu máquina local** (sin incluir `node_modules`, `.next` ni `data`):

```bash
# En tu máquina, desde la raíz del repo:
tar --exclude='node_modules' --exclude='.next' --exclude='data' --exclude='*.sqlite*' \
    --exclude='.env' -czf venecoland-apps.tar.gz .
scp venecoland-apps.tar.gz root@<TU_VPS>:/tmp/

# En el VPS:
sudo mkdir -p /opt/venecoland-apps
sudo tar -xzf /tmp/venecoland-apps.tar.gz -C /opt/venecoland-apps
sudo chown -R "$USER":"$USER" /opt/venecoland-apps
cd /opt/venecoland-apps
```

El archivo `scripts/vps-deploy.sh` debe conservar finales de línea LF. Si lo subiste por tar desde Windows y bash se queja (`\r`), ejecuta `sed -i 's/\r$//' scripts/vps-deploy.sh` o corre `bash scripts/vps-deploy.sh`.

## 3. Backups previos y servicios systemd actuales

Antes de tocar nada, guarda una copia de la configuración actual de systemd y de las unidades:

```bash
STAMP="$(date +%Y%m%d-%H%M%S)"
sudo mkdir -p "/opt/venecoland-backups/systemd-$STAMP"
sudo cp -a /etc/systemd/system/venecoland-web.service \
           /etc/systemd/system/venecoland-invite.service \
           "/opt/venecoland-backups/systemd-$STAMP/" 2>/dev/null || true
systemctl cat venecoland-web venecoland-invite > "/opt/venecoland-backups/systemd-$STAMP/units.txt" 2>&1 || true
ls -la "/opt/venecoland-backups/systemd-$STAMP"
```

Detén y deshabilita los servicios antiguos para **liberar los puertos 8770 y 8771** (con `network_mode: host` los contenedores necesitan exactamente esos puertos en loopback):

```bash
sudo systemctl disable --now venecoland-web venecoland-invite
# Comprueba que ya no escuchan:
ss -ltnp | grep -E ':(8770|8771)\b' || echo "Puertos 8770/8771 libres"
```

No borres aún las unidades antiguas: hacen falta para el rollback.

## 4. Verificar datos y permisos

```bash
ls -la /opt/venecoland-invite /opt/venecoland-web
ls -la /opt/minecraft/server/audit/audit.sqlite \
       /opt/minecraft/server/ledger-data/ledger.sqlite \
       /opt/minecraft/end_state.json /root/.mc-rcon
```

- `/opt/venecoland-invite` debe ser escribible por el contenedor de invitación (corre como root). Si `admin_token.txt` o `ip_salt.txt` no existen, la app los genera al primer uso con permisos `600`; el directorio debe existir y permitir escritura.
- `/opt/venecoland-web/requests_token.txt` debe existir antes de usar la sección Solicitudes del monitor. Si no existe, créalo con una clave aleatoria (sin mostrar el valor):

```bash
[ -s /opt/venecoland-web/requests_token.txt ] || \
  (umask 077; openssl rand -base64 32 > /opt/venecoland-web/requests_token.txt)
chmod 600 /opt/venecoland-web/requests_token.txt
```

- No imprimas el contenido de los tokens en logs ni en terminales compartidas.

## 5. Construir y levantar el stack

```bash
cd /opt/venecoland-apps
docker compose build
docker compose up -d
# o, directamente, el script idempotente:
bash scripts/vps-deploy.sh
```

El script `scripts/vps-deploy.sh` es idempotente: construye, levanta, espera los healthchecks (hasta ~40 s por servicio), muestra `docker compose ps` e imprime las URLs. Si los servicios systemd antiguos siguen activos, solo avisa (no los detiene por ti).

> **Nota sobre el monitor y `next.config.ts`:** el monitor define `outputFileTracingRoot` apuntando a la raíz del monorepo. El Dockerfile multi-stage aplana el standalone si Next lo anida; aun así, revisa que `server.js` quede en `/app/server.js` dentro de la imagen (`docker compose run --rm --entrypoint sh monitor -c 'ls -la /app/server.js'`).

## 6. Verificación

```bash
# Salud directa en loopback (deben responder JSON con "ok": true)
curl -fsS http://127.0.0.1:8771/api/health; echo
curl -fsS http://127.0.0.1:8770/api/health; echo

# Estado de contenedores (deben figurar como healthy tras ~20-30 s)
docker compose ps

# Salud a través de Caddy y certificados HTTPS
curl -fsS https://invitacion.delfostrading.com/api/health; echo
curl -fsS https://monitor.delfostrading.com/api/health; echo
curl -fsSI https://invitacion.delfostrading.com | head -n 5
curl -fsSI https://monitor.delfostrading.com | head -n 5
echo | openssl s_client -servername invitacion.delfostrading.com -connect invitacion.delfostrading.com:443 2>/dev/null | openssl x509 -noout -subject -issuer -dates
echo | openssl s_client -servername monitor.delfostrading.com -connect monitor.delfostrading.com:443 2>/dev/null | openssl x509 -noout -subject -issuer -dates
```

Comprobaciones funcionales recomendadas:

1. Abre `https://invitacion.delfostrading.com`, envía una solicitud de prueba y confirma que aparece en `https://monitor.delfostrading.com/solicitudes` (pide la clave Staff de `/opt/venecoland-web/requests_token.txt`).
2. En el monitor, acepta/rechaza la solicitud de prueba y verifica que el cambio se refleja en SQLite (`reviewed_ts` se fija al revisar).
3. Revisa `/jugadores`, `/actividad`, `/reglas` y `/end` (sin spoilers) con datos reales.
4. Borra la solicitud de prueba si no debe quedar en producción.

### Caddyfile

**No hay cambios.** Caddy sigue escuchando 80/443 en el host y haciendo reverse proxy a los mismos destinos loopback de siempre:

```caddyfile
invitacion.delfostrading.com {
    reverse_proxy 127.0.0.1:8771
}

monitor.delfostrading.com {
    reverse_proxy 127.0.0.1:8770
}
```

Si Caddy no recarga solo (no debería hacer falta), `sudo systemctl reload caddy` y revisa `journalctl -u caddy -n 50 --no-pager`. Los certificados los sigue gestionando Caddy; no hay que emitir nada nuevo.

## 7. Logs y operación diaria

```bash
cd /opt/venecoland-apps
docker compose logs -f                 # ambos servicios
docker compose logs -f invitation      # solo invitación
docker compose logs -f monitor         # solo monitor
docker compose ps
docker compose restart monitor         # reinicio puntual
docker compose down                    # detener (los datos en /opt NO se borran)
docker compose up -d --build           # actualizar tras git pull
```

- Los logs de la app no deben contener tokens ni contraseñas; si ves alguno, rota el secreto afectado.
- Las imágenes se reconstruyen con `docker compose build` tras cada `git pull`; `vps-deploy.sh` ya hace build + up + espera.
- `restart: unless-stopped` mantiene ambos contenedores arriba tras reinicios del VPS, siempre que el demonio Docker esté habilitado.

## 8. Rollback a los servicios systemd antiguos

Si algo falla y hay que volver atrás:

```bash
cd /opt/venecoland-apps
docker compose down                     # libera 8770/8771

# Las unidades originales siguen en /etc/systemd/system (no las borramos)
sudo systemctl daemon-reload
sudo systemctl enable --now venecoland-web venecoland-invite

# Verificación
systemctl status venecoland-web venecoland-invite --no-pager
curl -fsS http://127.0.0.1:8770/api/health; echo
curl -fsS http://127.0.0.1:8771/api/health; echo
```

- Si las unidades se hubieran editado o eliminado, restáuralas desde `/opt/venecoland-backups/systemd-<STAMP>/` y ejecuta `sudo systemctl daemon-reload`.
- La base SQLite `applications.sqlite` es la misma en ambos modos (está en `/opt/venecoland-invite`), así que las solicitudes recibidas durante la etapa Docker se conservan al volver a systemd.
- Si el rollback es por un montaje de archivo único, recuerda que Docker pudo haber creado un **directorio** vacío en `/opt/minecraft/end_state.json` o `/root/.mc-rcon`; retíralo solo si estás seguro de que es el directorio vacío creado por Docker y restaura el archivo real antes de reintentar.

## 9. Rotación de tokens y clave Staff

Los tokens se leen desde archivo; no hace falta reconstruir imágenes. Tras rotar, reinicia el servicio correspondiente si la app cachea el valor (invitación lee el token en cada petición, pero reiniciar es una forma simple de estar seguros).

### Token admin de invitación (`/opt/venecoland-invite/admin_token.txt`)

Lo usan la API admin de invitación y el monitor (vía `INVITE_TOKEN_FILE`). Para rotarlo:

```bash
cd /opt/venecoland-apps
STAMP="$(date +%Y%m%d-%H%M%S)"
sudo cp -a /opt/venecoland-invite/admin_token.txt \
           "/opt/venecoland-invite/admin_token.txt.bak-$STAMP"
(umask 077; openssl rand -base64 48 | tr -d '\n' > /opt/venecoland-invite/admin_token.txt.new)
sudo mv /opt/venecoland-invite/admin_token.txt.new /opt/venecoland-invite/admin_token.txt
sudo chmod 600 /opt/venecoland-invite/admin_token.txt
docker compose restart invitation monitor

# Verificación: sin token debe dar 401; con el token nuevo, 200
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8771/api/admin/applications
NEW_TOKEN="$(sudo cat /opt/venecoland-invite/admin_token.txt)"
curl -fsS -H "X-Admin-Token: $NEW_TOKEN" http://127.0.0.1:8771/api/admin/applications | head -c 200; echo
unset NEW_TOKEN
```

Borra el `.bak` cuando confirmes que todo funciona. Si el archivo se borra por completo, invitación generará uno nuevo automáticamente (el monitor lo leerá del mismo volumen); aun así, reinicia ambos servicios.

### Clave Staff de Solicitudes (`/opt/venecoland-web/requests_token.txt`)

La usan el navegador del Staff (se vuelve a pedir al recargar; se guarda en `sessionStorage`) y el monitor para validar `X-Requests-Token`. Para rotarla:

```bash
cd /opt/venecoland-apps
STAMP="$(date +%Y%m%d-%H%M%S)"
sudo cp -a /opt/venecoland-web/requests_token.txt \
           "/opt/venecoland-web/requests_token.txt.bak-$STAMP"
(umask 077; openssl rand -base64 32 | tr -d '\n' > /opt/venecoland-web/requests_token.txt.new)
sudo mv /opt/venecoland-web/requests_token.txt.new /opt/venecoland-web/requests_token.txt
sudo chmod 600 /opt/venecoland-web/requests_token.txt
docker compose restart monitor

# Verificación: sin clave debe rechazar; con la clave nueva, debe listar
curl -s -o /dev/null -w '%{http_code}\n' -X POST http://127.0.0.1:8770/api/requests/list
STAFF_KEY="$(sudo cat /opt/venecoland-web/requests_token.txt)"
curl -fsS -X POST -H "X-Requests-Token: $STAFF_KEY" http://127.0.0.1:8770/api/requests/list | head -c 200; echo
unset STAFF_KEY
```

Avisa al Staff que la clave anterior deja de funcionar y que deben introducir la nueva en `/solicitudes`.

### Salt de hash de IP (`/opt/venecoland-invite/ip_salt.txt`)

Rotarlo cambia el hash de las IPs nuevas; las solicitudes antiguas conservan su `ip_hash` anterior. Solo tiene sentido si sospechas que el salt se filtró: guarda copia, genera 32 hex chars nuevos (`openssl rand -hex 16`), reemplaza el archivo con permisos `600` y reinicia `invitation`.

### Otros secretos

- **Contraseña RCON** (`/root/.mc-rcon`): si se rota, actualiza el archivo y la configuración del servidor Minecraft, y reinicia `monitor`.
- **Tokens de stats4us**: no están en el compose; si se añaden, usa archivos `600` o variables inyectadas fuera del repo, nunca valores en `docker-compose.yml` versionado.

## 10. Backups

- **`mc-backup` ya snapshoteará `applications.sqlite`** (y sus archivos WAL/SHM si existen) junto con el resto de datos del servidor. No dupliques un backup propio dentro del contenedor: el volumen `/opt/venecoland-invite` es un bind mount del host, así que las herramientas de backup del host lo ven directamente.
- Para un backup manual consistente de SQLite (sin parar el servicio), usa la API de backup en línea:

```bash
STAMP="$(date +%Y%m%d-%H%M%S)"
mkdir -p /opt/venecoland-backups/invite
sqlite3 /opt/venecoland-invite/applications.sqlite \
  ".backup '/opt/venecoland-backups/invite/applications-$STAMP.sqlite'"
chmod 600 "/opt/venecoland-backups/invite/applications-$STAMP.sqlite"
```

- Guarda también copia de `/opt/venecoland-invite/admin_token.txt`, `/opt/venecoland-invite/ip_salt.txt` y `/opt/venecoland-web/requests_token.txt` en un lugar seguro fuera del repo (nunca en Git).
- **Restauración**: detén el stack (`docker compose down`), sustituye `/opt/venecoland-invite/applications.sqlite` por el snapshot (elimina `-wal`/`-shm` antiguos si quedaron), restaura permisos y vuelve a levantar (`docker compose up -d`). Si solo restauras la base, reinicia ambos servicios.

## 11. Solución de problemas

| Síntoma | Causa probable | Solución |
|---|---|---|
| `address already in use` en 8770/8771 | Servicios systemd antiguos siguen activos | `sudo systemctl disable --now venecoland-web venecoland-invite` |
| Monitor `unhealthy` con error `ENOTDIR` / `EISDIR` en `end_state.json` o `.mc-rcon` | Mount de archivo único inexistente; Docker creó un directorio | Verifica el archivo real; elimina el directorio vacío creado por Docker y restaura el archivo; `docker compose up -d --force-recreate` |
| `GET /api/health` de invitación responde `db: "error"` | Permisos/volumen de `/opt/venecoland-invite` o SQLite corrupta | Revisa `docker compose logs invitation`; confirma que el directorio existe y es escribible; restaura backup si hace falta |
| `/solicitudes` dice que no está habilitada o rechaza la clave | Falta `/opt/venecoland-web/requests_token.txt` o el monitor no puede leerlo | Crea el archivo con `600`, verifica el mount `:ro` y reinicia `monitor` |
| El monitor no ve solicitudes nuevas | `INVITE_DB` o `INVITE_ADMIN_URL` incorrectos, o invitación caída | `curl http://127.0.0.1:8771/api/health`; revisa variables y logs de ambos |
| Caddy devuelve 502 | El contenedor no escucha en `127.0.0.1:8770/8771` | `docker compose ps`, `curl` directo a loopback; revisa que no haya otro proceso en el puerto |
| `server.js: not found` al arrancar | Standalone anidado por `outputFileTracingRoot` | Reconstruye la imagen con el Dockerfile actual (aplana el standalone) y revisa `docker compose logs` |

## Checklist final

- [ ] Docker + `docker-compose-v2` instalados y demonio habilitado.
- [ ] Repo en `/opt/venecoland-apps` (git o tar).
- [ ] Backup de unidades systemd antiguas realizado.
- [ ] `venecoland-web` y `venecoland-invite` deshabilitados y detenidos; puertos 8770/8771 libres.
- [ ] Archivos y directorios de datos verificados (especialmente `end_state.json`, `/root/.mc-rcon` y `requests_token.txt`).
- [ ] `bash scripts/vps-deploy.sh` completado y ambos contenedores `healthy`.
- [ ] `curl` de salud correcto en loopback y vía HTTPS con certificados válidos.
- [ ] Solicitud de prueba creada, revisada y eliminada; `/solicitudes` operativa con la clave Staff.
- [ ] Caddyfile sin cambios; logs revisados.
