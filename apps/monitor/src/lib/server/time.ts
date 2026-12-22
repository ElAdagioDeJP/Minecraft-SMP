/**
 * Utilidades de zona horaria para el módulo de registros (solo servidor).
 *
 * - Ledger y la consola de Minecraft escriben horas locales del VPS (Europe/Berlin).
 * - La web del Staff muestra todo en hora de Venezuela (America/Caracas) y los filtros
 *   de fecha/hora que llegan del navegador se interpretan también como VET.
 */

export const CARACAS_TZ = "America/Caracas";
export const SERVER_TZ = "Europe/Berlin";

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

const dtfCache = new Map<string, Intl.DateTimeFormat>();

function getDtf(timeZone: string): Intl.DateTimeFormat {
  let fmt = dtfCache.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    dtfCache.set(timeZone, fmt);
  }
  return fmt;
}

export function zonedPartsFromEpoch(epochMs: number, timeZone: string): ZonedParts {
  const parts = getDtf(timeZone).formatToParts(new Date(epochMs));
  const get = (type: string): number => {
    const found = parts.find((p) => p.type === type);
    return found ? Number(found.value) : 0;
  };
  let hour = get("hour");
  if (hour === 24) hour = 0;
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour,
    minute: get("minute"),
    second: get("second"),
  };
}

/** Diferencia (ms) entre la hora de pared de `timeZone` en `epochMs` y UTC. */
function zoneOffsetMs(epochMs: number, timeZone: string): number {
  const p = zonedPartsFromEpoch(epochMs, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(epochMs / 1000) * 1000;
}

/** Convierte una hora de pared (sin zona) de `timeZone` a epoch ms. */
export function zonedNaiveToEpochMs(parts: ZonedParts & { ms?: number }, timeZone: string): number {
  const guess = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
    parts.ms ?? 0,
  );
  let epoch = guess - zoneOffsetMs(guess, timeZone);
  // Segundo cálculo para caer del lado correcto en cambios de horario de verano.
  const off2 = zoneOffsetMs(epoch, timeZone);
  epoch = guess - off2;
  return epoch;
}

const NAIVE_RE = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,6}))?$/;

export function parseNaiveDateTime(value: string): (ZonedParts & { ms: number }) | null {
  const m = NAIVE_RE.exec(value.trim());
  if (!m) return null;
  const frac = m[7] ?? "0";
  const ms = Number(frac.padEnd(3, "0").slice(0, 3));
  return {
    year: Number(m[1]),
    month: Number(m[2]),
    day: Number(m[3]),
    hour: Number(m[4]),
    minute: Number(m[5]),
    second: Number(m[6]),
    ms: Number.isFinite(ms) ? ms : 0,
  };
}

/** Hora local del servidor (texto de Ledger) -> epoch ms. */
export function serverNaiveToEpochMs(value: string): number | null {
  const parsed = parseNaiveDateTime(value);
  if (!parsed) return null;
  return zonedNaiveToEpochMs(parsed, SERVER_TZ);
}

/** epoch ms -> texto con el mismo formato que Ledger ("YYYY-MM-DD HH:mm:ss.SSS" en hora del servidor). */
export function epochMsToServerNaive(epochMs: number): string {
  const p = zonedPartsFromEpoch(epochMs, SERVER_TZ);
  const ms = ((Math.trunc(epochMs) % 1000) + 1000) % 1000;
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)} ${pad2(p.hour)}:${pad2(p.minute)}:${pad2(p.second)}.${String(ms).padStart(3, "0")}`;
}

/** epoch ms -> "dd/mm/yyyy hh:mm:ss" en hora de Venezuela. */
export function formatVetDateTime(epochMs: number, withSeconds = true): string {
  const p = zonedPartsFromEpoch(epochMs, CARACAS_TZ);
  const base = `${pad2(p.day)}/${pad2(p.month)}/${p.year} ${pad2(p.hour)}:${pad2(p.minute)}`;
  return withSeconds ? `${base}:${pad2(p.second)}` : base;
}

/** epoch ms -> "hh:mm" en hora de Venezuela. */
export function formatVetTime(epochMs: number): string {
  const p = zonedPartsFromEpoch(epochMs, CARACAS_TZ);
  return `${pad2(p.hour)}:${pad2(p.minute)}`;
}

/** epoch ms -> "YYYY-MM-DDTHH:mm" en hora de Venezuela (para inputs datetime-local). */
export function formatVetInput(epochMs: number): string {
  const p = zonedPartsFromEpoch(epochMs, CARACAS_TZ);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}T${pad2(p.hour)}:${pad2(p.minute)}`;
}

const VET_INPUT_RE = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/;

/** Valor de un <input type="datetime-local"> interpretado como hora de Venezuela -> epoch ms. */
export function vetInputToEpochMs(value: string): number | null {
  const m = VET_INPUT_RE.exec(value.trim());
  if (!m) return null;
  return zonedNaiveToEpochMs(
    {
      year: Number(m[1]),
      month: Number(m[2]),
      day: Number(m[3]),
      hour: Number(m[4]),
      minute: Number(m[5]),
      second: m[6] ? Number(m[6]) : 0,
      ms: 0,
    },
    CARACAS_TZ,
  );
}
