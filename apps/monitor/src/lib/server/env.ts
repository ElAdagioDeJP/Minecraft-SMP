import path from "node:path";

/**
 * Configuración del servidor (solo lado servidor).
 * Defaults = VPS en producción; cualquier variable puede sobreescribirse
 * por entorno para desarrollo local (DBs fixture, URLs locales, etc.).
 */

function envString(name: string, fallback: string): string {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  const trimmed = raw.trim();
  return trimmed === "" ? fallback : trimmed;
}

function envInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  const n = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(n) ? n : fallback;
}

function stripTrailingSlashes(value: string): string {
  return value.replace(/\/+$/, "");
}

const inviteDir = envString("INVITE_DIR", "/opt/venecoland-invite");

export const env = {
  // Bases de datos y archivos en el VPS
  AUDIT_DB: envString("AUDIT_DB", "/opt/minecraft/server/audit/audit.sqlite"),
  LEDGER_DB: envString("LEDGER_DB", "/opt/minecraft/server/ledger-data/ledger.sqlite"),
  END_STATE_FILE: envString("END_STATE_FILE", "/opt/minecraft/end_state.json"),
  RULES_FILE: envString("RULES_FILE", "/opt/venecoland-web/rules.json"),
  // Logs de consola de Minecraft (latest.log + rotados .log.gz, solo lectura)
  MC_LOGS_DIR: envString("MC_LOGS_DIR", "/opt/minecraft/server/logs"),

  // Solicitudes (web de invitación, mismo VPS)
  INVITE_DIR: inviteDir,
  INVITE_DB: envString("INVITE_DB", path.join(inviteDir, "applications.sqlite")),
  INVITE_TOKEN_FILE: envString(
    "INVITE_TOKEN_FILE",
    path.join(inviteDir, "admin_token.txt"),
  ),
  INVITE_ADMIN_URL: stripTrailingSlashes(
    envString("INVITE_ADMIN_URL", "http://127.0.0.1:8771"),
  ),
  REQUESTS_TOKEN_FILE: envString(
    "REQUESTS_TOKEN_FILE",
    "/opt/venecoland-web/requests_token.txt",
  ),
  // Log de autenticación (login OK/fallo/logout, sin claves).
  // Default: ruta escribible dentro del contenedor (montada como volumen dedicado en compose).
  MONITOR_AUTH_LOG_FILE: envString(
    "MONITOR_AUTH_LOG_FILE",
    "/var/log/venecoland-monitor/auth.log",
  ),

  // Stats4Us (sidecar local en el VPS)
  STATS4US_URL: envString("STATS4US_URL", "http://127.0.0.1:8765/api/stats"),

  // RCON de Minecraft
  RCON_HOST: envString("RCON_HOST", "127.0.0.1"),
  RCON_PORT: envInt("RCON_PORT", 25575),
  RCON_PASSWORD_FILE: envString("RCON_PASSWORD_FILE", "/root/.mc-rcon"),
  // Override opcional por entorno (dev local / pruebas). Vacío = usar el archivo.
  // No se recorta: una contraseña podría contener espacios significativos.
  RCON_PASSWORD: process.env.RCON_PASSWORD ?? "",

  // Datos públicos del servidor
  INVITE_URL: stripTrailingSlashes(
    envString("INVITE_URL", "https://invitacion.delfostrading.com"),
  ),
  SERVER_IP: envString("SERVER_IP", "62.171.130.185"),
  SERVER_PORT: envInt("SERVER_PORT", 25565),
  SERVER_VERSION: envString("SERVER_VERSION", "26.4"),
  MOTD: envString("MOTD", "Venecoland Remaster"),
  SEED: envString("SEED", "5634506169931827248"),
  PREGEN_TOTAL_CHUNKS: envInt("PREGEN_TOTAL_CHUNKS", 1002001),
} as const;

export type ServerEnv = typeof env;

// Accesos individuales por conveniencia.
export const AUDIT_DB = env.AUDIT_DB;
export const LEDGER_DB = env.LEDGER_DB;
export const END_STATE_FILE = env.END_STATE_FILE;
export const RULES_FILE = env.RULES_FILE;
export const MC_LOGS_DIR = env.MC_LOGS_DIR;
export const INVITE_DIR = env.INVITE_DIR;
export const INVITE_DB = env.INVITE_DB;
export const INVITE_TOKEN_FILE = env.INVITE_TOKEN_FILE;
export const INVITE_ADMIN_URL = env.INVITE_ADMIN_URL;
export const REQUESTS_TOKEN_FILE = env.REQUESTS_TOKEN_FILE;
export const MONITOR_AUTH_LOG_FILE = env.MONITOR_AUTH_LOG_FILE;
export const STATS4US_URL = env.STATS4US_URL;
export const RCON_HOST = env.RCON_HOST;
export const RCON_PORT = env.RCON_PORT;
export const RCON_PASSWORD_FILE = env.RCON_PASSWORD_FILE;
export const INVITE_URL = env.INVITE_URL;
export const SERVER_IP = env.SERVER_IP;
export const SERVER_PORT = env.SERVER_PORT;
export const SERVER_VERSION = env.SERVER_VERSION;
export const MOTD = env.MOTD;
export const SEED = env.SEED;
export const PREGEN_TOTAL_CHUNKS = env.PREGEN_TOTAL_CHUNKS;
