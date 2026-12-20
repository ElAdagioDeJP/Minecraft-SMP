import { hasValidSession } from "@/lib/server/auth";
import { END_HINT, endStatus } from "@/lib/server/data";
import { jsonResponse, errorResponse } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    if (!hasValidSession(req)) {
      return errorResponse("unauthorized", 401);
    }
    const end = await endStatus();
    return jsonResponse({
      ...end,
      hint: END_HINT,
      now: Math.floor(Date.now() / 1000),
    });
  } catch {
    return errorResponse("internal error", 500);
  }
}
