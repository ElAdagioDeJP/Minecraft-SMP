import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { env } from "./env";

/**
 * Módulo de logs de autenticación del monitor.
 * Registra login OK/fallo y logout en MONITOR_AUTH_LOG_FILE (append, 600).
 * Nunca registra la clave ni la IP en claro (solo hash corto).
 */
export type AuthLogEvent = "login" | "logout";
export type AuthLogResult = "ok" | "fail" | "rate_limited";

export function hashIpShort(ip: string): string {
  const clean = (ip || "").trim();
  if (!clean || clean === "unknown") return "unknown";
  return crypto.createHash("sha256").update(clean, "utf-8").digest("hex").slice(0, 12);
}

export function clientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for") ?? "";
  const first = forwarded.split(",")[0]?.trim();
  if (first) return first;
  return (
    req.headers.get("x-real-ip")?.trim() ||
    req.headers.get("cf-connecting-ip")?.trim() ||
    "unknown"
  );
}

export function appendAuthLog(event: AuthLogEvent, result: AuthLogResult, ip: string): void {
  try {
    const file = env.MONITOR_AUTH_LOG_FILE;
    const dir = path.dirname(file);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const line = `${new Date().toISOString()} ${event} ${result} ip:${hashIpShort(ip)}\n`;
    fs.appendFileSync(file, line, { encoding: "utf-8", mode: 0o600, flag: "a" });
  } catch {
    /* el log nunca debe tumbar el login */
  }
}
