import { hasValidRequestsAuth } from "@/lib/server/auth";
import {
  listRequests,
  requestsEnabled,
} from "@/lib/server/requests";
import { jsonResponse, errorResponse } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    if (!requestsEnabled()) {
      return errorResponse("requests_disabled", 503);
    }
    if (!hasValidRequestsAuth(req)) {
      return errorResponse("unauthorized", 401);
    }

    const result = listRequests();
    if (!result.ok) {
      return errorResponse(result.error, 503);
    }
    return jsonResponse(result.data);
  } catch {
    return errorResponse("internal error", 500);
  }
}
