import { hasValidSession } from "@/lib/server/auth";
import { overview } from "@/lib/server/data";
import { jsonResponse, errorResponse } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    if (!hasValidSession(req)) {
      return errorResponse("unauthorized", 401);
    }
    const data = await overview();
    return jsonResponse(data);
  } catch {
    return errorResponse("internal error", 500);
  }
}
