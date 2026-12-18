#!/usr/bin/env bash
# =============================================================================
# Venecoland Remaster — despliegue idempotente en el VPS
# -----------------------------------------------------------------------------
# Uso (desde /opt/venecoland-apps o cualquier ruta del repo):
#   bash scripts/vps-deploy.sh
#
# Requisitos en el VPS:
#   - Docker Engine + plugin `docker compose` (v2)
#   - curl
#   - Los servicios systemd antiguos (venecoland-web, venecoland-invite) deben
#     estar detenidos para liberar 8770/8771 ANTES de levantar el stack.
#     Este script solo avisa si siguen activos; no los detiene por ti.
# =============================================================================
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

INVITE_HEALTH_URL="${INVITE_HEALTH_URL:-http://127.0.0.1:8771/api/health}"
MONITOR_HEALTH_URL="${MONITOR_HEALTH_URL:-http://127.0.0.1:8770/api/health}"
HEALTH_RETRIES="${HEALTH_RETRIES:-40}" # ~40 s por servicio (1 intento/s)
INVITE_PUBLIC_URL="${INVITE_PUBLIC_URL:-https://invitacion.delfostrading.com}"
MONITOR_PUBLIC_URL="${MONITOR_PUBLIC_URL:-https://monitor.delfostrading.com}"

log() { printf '\033[1;32m==>\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m[aviso]\033[0m %s\n' "$*" >&2; }
fail() { printf '\033[1;31m[error]\033[0m %s\n' "$*" >&2; exit 1; }

command -v docker >/dev/null 2>&1 || fail "docker no está instalado o no está en el PATH."
docker compose version >/dev/null 2>&1 || fail "El plugin 'docker compose' (v2) no está disponible."
command -v curl >/dev/null 2>&1 || fail "curl no está instalado."

if command -v systemctl >/dev/null 2>&1; then
  for svc in venecoland-web venecoland-invite; do
    if systemctl is-active --quiet "$svc" 2>/dev/null; then
      warn "El servicio systemd '$svc' sigue activo y puede ocupar 8770/8771."
      warn "Detenlo antes de continuar: sudo systemctl disable --now $svc"
    fi
  done
fi

log "Directorio del proyecto: $ROOT_DIR"

log "1/4 Construyendo imágenes (docker compose build)..."
docker compose build

log "2/4 Levantando servicios (docker compose up -d)..."
docker compose up -d

wait_for_health() {
  local label="$1" url="$2" service="$3" attempt
  for ((attempt = 1; attempt <= HEALTH_RETRIES; attempt++)); do
    if curl -fsS --max-time 3 "$url" >/dev/null 2>&1; then
      log "  [ok] $label responde en $url (intento $attempt/$HEALTH_RETRIES)"
      return 0
    fi
    sleep 1
  done
  printf '\033[1;31m[error]\033[0m %s no pasó el healthcheck tras %s s (%s)\n' \
    "$label" "$HEALTH_RETRIES" "$url" >&2
  docker compose logs --tail=80 "$service" >&2 || true
  return 1
}

log "3/4 Esperando healthchecks (~${HEALTH_RETRIES}s máx. por servicio)..."
wait_for_health "invitation" "$INVITE_HEALTH_URL" "invitation"
wait_for_health "monitor" "$MONITOR_HEALTH_URL" "monitor"

log "4/4 Estado de los contenedores:"
docker compose ps

cat <<EOF

=============================================================================
 Venecoland Remaster desplegado correctamente
=============================================================================
 Invitación (local):   http://127.0.0.1:8771
 Invitación (pública): $INVITE_PUBLIC_URL
 Monitor (local):      http://127.0.0.1:8770
 Monitor (pública):    $MONITOR_PUBLIC_URL
 Healthchecks:         $INVITE_HEALTH_URL
                       $MONITOR_HEALTH_URL
 Logs:                 docker compose logs -f
=============================================================================
EOF
