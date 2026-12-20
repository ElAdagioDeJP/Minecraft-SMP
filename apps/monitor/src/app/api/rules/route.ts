import { hasValidSession } from "@/lib/server/auth";
import { loadRules } from "@/lib/server/data";
import { jsonResponse, errorResponse } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    if (!hasValidSession(req)) {
      return errorResponse("unauthorized", 401);
    }
    // Replica el comportamiento original: si no cargan ni RULES_FILE ni el
    // fixture, se devuelve { error } con 200.
    return jsonResponse(loadRules());
  } catch {
    return errorResponse("internal error", 500);
  }
}
