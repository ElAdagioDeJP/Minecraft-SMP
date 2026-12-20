import crypto from "node:crypto";
import fs from "node:fs";
import { env } from "./env";
import { isRequestsTokenValid } from "./requests";

/**
 * Sesión Staff del monitor (solo lado servidor).
 * Reutiliza la clave Staff existente (REQUESTS_TOKEN_FILE) sin crear secretos nuevos:
 * cookie httpOnly firmada con HMAC-SHA256 usando como secreto el digest SHA-256 de la clave.
 * Formato: v1.<exp>.<hmac-hex>  (exp = epoch segundos, TTL 12 h).
 * Nunca se loguea la clave (ver auth-log.ts).
 */

export const SESSION_COOKIE_NAME = "vc_staff_session";
export const SESSION_TTL_SECONDS = 12 * 60 * 60;

function readStaffKey(): string {
  try {
    return fs.readFileSync(env.REQUESTS_TOKEN_FILE, "utf-8").trim();
  } catch {
    return "";
  }
}

function signingSecret(): Buffer {
  const key = readStaffKey();
  return crypto.createHash("sha256").update(key, "utf-8").digest();
}

function signPayload(payload: string): string {
  return crypto.createHmac("sha256", signingSecret()).update(payload, "utf-8").digest("hex");
}

export function createSessionCookieValue(nowSec = Math.floor(Date.now() / 1000)): string {
  const exp = nowSec + SESSION_TTL_SECONDS;
  const payload = `v1.${exp}`;
  return `${payload}.${signPayload(payload)}`;
}

const SESSION_RE = /^v1\.(\d+)\.([0-9a-f]{64})$/;

export function isValidSessionCookieValue(
  value: string | null | undefined,
  nowSec = Math.floor(Date.now() / 1000),
): boolean {
  if (!value) return false;
  const match = SESSION_RE.exec(value.trim());
  if (!match) return false;
  const exp = Number(match[1]);
  if (!Number.isFinite(exp) || exp <= nowSec) return false;
  if (!readStaffKey()) return false;
  const expected = signPayload(`v1.${match[1]}`);
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(match[2], "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function verifyStaffKey(key: string | null | undefined): boolean {
  return isRequestsTokenValid(key ?? "");
}

function cookieFromHeader(req: Request, name: string): string | null {
  const header = req.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const trimmed = part.trim();
    if (trimmed.startsWith(`${name}=`)) {
      return decodeURIComponent(trimmed.slice(name.length + 1));
    }
  }
  return null;
}

export function hasValidSession(req: Request): boolean {
  return isValidSessionCookieValue(cookieFromHeader(req, SESSION_COOKIE_NAME));
}

/** Autoriza endpoints de solicitudes: cookie de sesión válida O header X-Requests-Token (legacy). */
export function hasValidRequestsAuth(req: Request): boolean {
  if (hasValidSession(req)) return true;
  return isRequestsTokenValid(req.headers.get("x-requests-token"));
}

/* ---------------- Rate-limit de login (en memoria, por IP) ---------------- */

const WINDOW_MS = 60_000;
const MAX_ATTEMPTS = 5;
const attempts = new Map<string, number[]>();

function prune(ip: string, now: number): number[] {
  const list = (attempts.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (list.length) attempts.set(ip, list);
  else attempts.delete(ip);
  return list;
}

export function isLoginRateLimited(ip: string, now = Date.now()): boolean {
  return prune(ip, now).length >= MAX_ATTEMPTS;
}

export function recordLoginAttempt(ip: string, now = Date.now()): void {
  const list = prune(ip, now);
  list.push(now);
  attempts.set(ip, list);
  // Limpieza oportunista si el mapa crece (IPs abandonadas).
  if (attempts.size > 1000) {
    for (const key of [...attempts.keys()]) prune(key, now);
  }
}
