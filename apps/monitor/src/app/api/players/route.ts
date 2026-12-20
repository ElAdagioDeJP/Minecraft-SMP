import { hasValidSession } from "@/lib/server/auth";
import { playersResponse } from "@/lib/server/data";
import { jsonResponse, errorResponse } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    if (!hasValidSession(req)) {
      return errorResponse("unauthorized", 401);
    }
    const data = await playersResponse();
    return jsonResponse(data);
  } catch {
    return errorResponse("internal error", 500);
  }
}
