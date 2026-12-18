import { requestsEnabled } from "@/lib/server/requests";
import { jsonResponse, errorResponse } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return jsonResponse({ enabled: requestsEnabled() });
  } catch {
    return errorResponse("internal error", 500);
  }
}
