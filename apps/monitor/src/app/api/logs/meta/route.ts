import { hasValidSession } from "@/lib/server/auth";
import { errorResponse, jsonResponse } from "@/lib/server/http";
import { getLogsMeta } from "@/lib/server/logs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Metadatos del módulo de registros (solo Staff con sesión válida). */
export async function GET(req: Request) {
  try {
    if (!hasValidSession(req)) {
      return errorResponse("unauthorized", 401);
    }
    return jsonResponse(getLogsMeta());
  } catch {
    return errorResponse("internal_error", 500);
  }
}
