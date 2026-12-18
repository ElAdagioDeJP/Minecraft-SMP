import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { json } from "@/lib/db";

/* -------------------------------------------------------------------------- */
/*  Token de administración (archivo en disco, con rotación en caliente)      */
/* -------------------------------------------------------------------------- */

export function getAdminTokenFilePath(): string {
  return process.env.INVITE_ADMIN_TOKEN_FILE || path.join(process.cwd(), "data", "admin_token.txt");
}

function chmod600BestEffort(file: string): void {
  try {
    fs.chmodSync(file, 0o600);
  } catch {
    // best-effort (Windows / FS sin permisos POSIX)
  }
}

function readTokenFile(file: string): string | null {
  try {
    const raw = fs.readFileSync(file, "utf8").trim();
    return raw.length > 0 ? raw : null;
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === "ENOENT") return null;
    throw err;
  }
}

/**
 * Lee el token desde disco en cada llamada (no se cachea: permite rotar el
 * archivo sin reiniciar). Si el archivo no existe, lo crea con 32 bytes
 * aleatorios en base64url y permisos 600.
 */
export function getOrCreateAdminToken(): string {
  const file = getAdminTokenFilePath();
  const existing = readTokenFile(file);
  if (existing) return existing;

  fs.mkdirSync(path.dirname(file), { recursive: true });
  const generated = crypto.randomBytes(32).toString("base64url");

  try {
    fs.writeFileSync(file, `${generated}\n`, { encoding: "utf8", mode: 0o600, flag: "wx" });
    chmod600BestEffort(file);
    return generated;
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code !== "EEXIST") throw err;
  }

  // Otra instancia lo creó entre la lectura y la escritura.
  const raced = readTokenFile(file);
  if (raced) return raced;

  // El archivo existía pero estaba vacío: lo rellenamos.
  fs.writeFileSync(file, `${generated}\n`, { encoding: "utf8", mode: 0o600 });
  chmod600BestEffort(file);
  return generated;
}

/** Comparación en tiempo constante (sha256 + timingSafeEqual). */
export function safeTokenEqual(provided: string, expected: string): boolean {
  const a = crypto.createHash("sha256").update(provided, "utf8").digest();
  const b = crypto.createHash("sha256").update(expected, "utf8").digest();
  return crypto.timingSafeEqual(a, b);
}

/** Extrae el token de `X-Admin-Token` o `Authorization: Bearer <token>`. */
export function extractAdminToken(req: Request): string | null {
  const headerToken = req.headers.get("x-admin-token")?.trim();
  if (headerToken) return headerToken;

  const authorization = req.headers.get("authorization")?.trim();
  if (authorization) {
    const match = /^Bearer\s+(.+)$/i.exec(authorization);
    const bearer = match?.[1]?.trim();
    if (bearer) return bearer;
  }
  return null;
}

export function isAdminAuthorized(req: Request): boolean {
  try {
    // Garantiza que el archivo exista aunque la petición llegue sin token.
    const expected = getOrCreateAdminToken();
    const provided = extractAdminToken(req);
    if (!provided) return false;
    return safeTokenEqual(provided, expected);
  } catch {
    // No logueamos tokens ni detalles del archivo.
    return false;
  }
}

export function unauthorizedResponse(): Response {
  return json(
    { ok: false, error: "No autorizado." },
    { status: 401, headers: { "WWW-Authenticate": "Bearer" } },
  );
}

/**
 * Devuelve una Response 401 si la petición no está autorizada, o `null` si lo
 * está. Uso en handlers: `const denied = checkAdminAuth(req); if (denied) return denied;`
 */
export function checkAdminAuth(req: Request): Response | null {
  return isAdminAuthorized(req) ? null : unauthorizedResponse();
}
