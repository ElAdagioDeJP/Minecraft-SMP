import { hasValidSession } from "@/lib/server/auth";
import { errorResponse, jsonResponse, readLimitedJson } from "@/lib/server/http";
import { searchLedger, type LedgerSearchInput } from "@/lib/server/logs";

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

/** Búsqueda en Ledger (bloques, cofres y entidades). Solo Staff. */
export async function POST(req: Request) {
  try {
    if (!hasValidSession(req)) {
      return errorResponse("unauthorized", 401);
    }
    const limited = await readLimitedJson(req, 16384);
    if (!limited.ok) {
      return errorResponse(limited.error, 400);
    }
    const body = asRecord(limited.value);
    const rawActions = Array.isArray(body.actions) ? body.actions : [];
    const actions = rawActions
      .filter((a): a is string => typeof a === "string")
      .map((a) => a.trim())
      .filter(Boolean)
      .slice(0, 20);

    const input: LedgerSearchInput = {
      from: optString(body.from, 32),
      to: optString(body.to, 32),
      player: optString(body.player, 32),
      actions,
      object: optString(body.object, 80),
      world: optString(body.world, 80),
      order: body.order === "asc" ? "asc" : "desc",
      limit: optInt(body.limit),
      offset: optInt(body.offset),
    };

    const result = searchLedger(input);
    if (!result.ok) {
      return errorResponse(result.error, result.error === "bad_range" ? 400 : 503);
    }
    return jsonResponse(result.data);
  } catch {
    return errorResponse("internal_error", 500);
  }
}
