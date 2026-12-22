import { hasValidSession } from "@/lib/server/auth";
import { errorResponse, jsonResponse, readLimitedJson } from "@/lib/server/http";
import { queryActivity, type ActivityInput } from "@/lib/server/logs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function optString(value: unknown, maxLen: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().slice(0, maxLen);
  return trimmed === "" ? null : trimmed;
}

function optInt(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return Math.trunc(value);
  if (typeof value === "string" && /^\d+$/.test(value.trim())) return Number(value.trim());
  return undefined;
}

/** Actividad de jugadores (sesiones, muertes, PvP, chat, avances, eventos) de audit.sqlite. Solo Staff. */
export async function POST(req: Request) {
  try {
    if (!hasValidSession(req)) {
      return errorResponse("unauthorized", 401);
    }
    const limited = await readLimitedJson(req, 8192);
    if (!limited.ok) {
      return errorResponse(limited.error, 400);
    }
    const body = asRecord(limited.value);
    const input: ActivityInput = {
      kind: optString(body.kind, 24),
      player: optString(body.player, 32),
      q: optString(body.q, 200),
      from: optString(body.from, 32),
      to: optString(body.to, 32),
      limit: optInt(body.limit),
      offset: optInt(body.offset),
    };
    const result = queryActivity(input);
    if (!result.ok) {
      return errorResponse(result.error, result.error === "bad_range" ? 400 : 503);
    }
    return jsonResponse(result.data);
  } catch {
    return errorResponse("internal_error", 500);
  }
}
