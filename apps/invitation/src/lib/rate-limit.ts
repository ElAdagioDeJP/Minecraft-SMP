import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/* -------------------------------------------------------------------------- */
/*  Rate limit en memoria (globalThis para sobrevivir hot reload)             */
/* -------------------------------------------------------------------------- */

const WINDOW_MS = 3600 * 1000; // 1 hora
const MAX_PER_WINDOW = 6; // máx. 6 solicitudes guardadas por hora
const MIN_INTERVAL_MS = 3000; // mín. 3 s entre envíos válidos
const MAX_TRACKED_KEYS = 5000; // tope defensivo de memoria

type IpSaltGlobal = {
  __venecolandInviteRateLimit?: Map<string, number[]>;
  __venecolandInviteIpSalt?: { file: string; salt: string };
};

const globalForRateLimit = globalThis as unknown as IpSaltGlobal;

function getStore(): Map<string, number[]> {
  if (!globalForRateLimit.__venecolandInviteRateLimit) {
    globalForRateLimit.__venecolandInviteRateLimit = new Map<string, number[]>();
  }
  return globalForRateLimit.__venecolandInviteRateLimit;
}

export type RateLimitResult =
  | { allowed: true }
  | { allowed: false; error: string; retryAfter: number };

function freshTimestamps(store: Map<string, number[]>, key: string, now: number): number[] {
  const cutoff = now - WINDOW_MS;
  const existing = store.get(key);
  if (!existing || existing.length === 0) return [];
  const fresh = existing.filter((ts) => ts > cutoff);
  if (fresh.length === 0) {
    store.delete(key);
  } else if (fresh.length !== existing.length) {
    store.set(key, fresh);
  }
  return fresh;
}

/** Comprueba si la IP puede enviar otra solicitud. No modifica el estado. */
export function checkRateLimit(key: string, now: number = Date.now()): RateLimitResult {
  const store = getStore();
  const timestamps = freshTimestamps(store, key, now);

  if (timestamps.length >= MAX_PER_WINDOW) {
    const oldest = timestamps[0];
    const retryAfterMs = Math.max(0, oldest + WINDOW_MS - now);
    return {
      allowed: false,
      error: "Has enviado varias solicitudes seguidas. Espera un rato antes de intentarlo de nuevo.",
      retryAfter: Math.max(1, Math.ceil(retryAfterMs / 1000)),
    };
  }

  if (timestamps.length > 0) {
    const last = timestamps[timestamps.length - 1];
    if (now - last < MIN_INTERVAL_MS) {
      const retryAfterMs = Math.max(0, last + MIN_INTERVAL_MS - now);
      return {
        allowed: false,
        error: "Espera unos segundos antes de enviar otra solicitud.",
        retryAfter: Math.max(1, Math.ceil(retryAfterMs / 1000)),
      };
    }
  }

  return { allowed: true };
}

/** Registra un envío válido (llamar SOLO tras insertar la solicitud en la DB). */
export function recordSubmission(key: string, now: number = Date.now()): void {
  const store = getStore();
  const timestamps = freshTimestamps(store, key, now);
  timestamps.push(now);
  store.set(key, timestamps);

  if (store.size > MAX_TRACKED_KEYS) {
    const cutoff = now - WINDOW_MS;
    for (const [k, list] of store) {
      const fresh = list.filter((ts) => ts > cutoff);
      if (fresh.length === 0) store.delete(k);
      else if (fresh.length !== list.length) store.set(k, fresh);
    }
    // Si aún así se supera el tope, descartamos las claves más antiguas.
    while (store.size > MAX_TRACKED_KEYS) {
      const oldestKey = store.keys().next().value;
      if (oldestKey === undefined) break;
      store.delete(oldestKey);
    }
  }
}

/* -------------------------------------------------------------------------- */
/*  IP del cliente + hash con salt persistente                                */
/* -------------------------------------------------------------------------- */

function chmod600BestEffort(file: string): void {
  try {
    fs.chmodSync(file, 0o600);
  } catch {
    // best-effort (Windows / FS sin permisos POSIX)
  }
}

function getIpSaltFilePath(): string {
  return process.env.INVITE_IP_SALT_FILE || path.join(process.cwd(), "data", "ip_salt.txt");
}

function readSaltFile(file: string): string | null {
  try {
    const raw = fs.readFileSync(file, "utf8").trim();
    return raw.length > 0 ? raw : null;
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === "ENOENT") return null;
    throw err;
  }
}

/** Lee el salt (o lo crea si no existe). Se cachea por ruta de archivo. */
function getOrCreateIpSalt(): string {
  const file = getIpSaltFilePath();
  const cached = globalForRateLimit.__venecolandInviteIpSalt;
  if (cached && cached.file === file) return cached.salt;

  let salt = readSaltFile(file);
  if (!salt) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const generated = crypto.randomBytes(16).toString("hex"); // 32 hex chars
    try {
      fs.writeFileSync(file, `${generated}\n`, { encoding: "utf8", mode: 0o600, flag: "wx" });
      salt = generated;
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code === "EEXIST") {
        // Otra instancia/PID lo creó a la vez: releemos; si está vacío lo reescribimos.
        salt = readSaltFile(file);
        if (!salt) {
          fs.writeFileSync(file, `${generated}\n`, { encoding: "utf8", mode: 0o600 });
          salt = generated;
        }
      } else {
        throw err;
      }
    }
    chmod600BestEffort(file);
  }

  globalForRateLimit.__venecolandInviteIpSalt = { file, salt };
  return salt;
}

/** IP del cliente: primer valor de X-Forwarded-For, luego X-Real-IP, o "unknown". */
export function extractClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

/** sha256(salt + "|" + ip).slice(0, 32) */
export function getClientIpHash(req: Request): string {
  const ip = extractClientIp(req);
  const salt = getOrCreateIpSalt();
  return crypto.createHash("sha256").update(`${salt}|${ip}`, "utf8").digest("hex").slice(0, 32);
}
