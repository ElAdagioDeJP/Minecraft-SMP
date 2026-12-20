import { hasValidRequestsAuth } from "@/lib/server/auth";
import {
  isRequestStatus,
  requestsEnabled,
  updateRequest,
} from "@/lib/server/requests";
import { jsonResponse, errorResponse, readLimitedJson } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    if (!requestsEnabled()) {
      return errorResponse("requests_disabled", 503);
    }
    if (!hasValidRequestsAuth(req)) {
      return errorResponse("unauthorized", 401);
    }

    const { id } = await ctx.params;
    const rawId = (id ?? "").trim();
    if (!/^\d+$/.test(rawId)) {
      return errorResponse("bad_id", 400);
    }
    const appId = Number(rawId);
    if (!Number.isSafeInteger(appId)) {
      return errorResponse("bad_id", 400);
    }

    const body = await readLimitedJson(req, 16384);
    if (!body.ok) {
      return errorResponse(body.error, 400);
    }

    const obj =
      body.value !== null &&
      typeof body.value === "object" &&
      !Array.isArray(body.value)
        ? (body.value as Record<string, unknown>)
        : {};

    const status = obj.status;
    if (!isRequestStatus(status)) {
      return errorResponse("bad_status", 400);
    }

    const notes = obj.admin_notes;
    if (notes !== undefined && notes !== null && typeof notes !== "string") {
      return errorResponse("bad_notes", 400);
    }
    if (typeof notes === "string" && notes.length > 2000) {
      return errorResponse("bad_notes", 400);
    }

    const result = await updateRequest(
      appId,
      status,
      typeof notes === "string" ? notes : null,
    );
    if (!result.ok) {
      if (result.error === "not_found") {
        return errorResponse("not_found", 404);
      }
      if (result.error === "db_unavailable") {
        return errorResponse("db_unavailable", 503);
      }
      return errorResponse(result.error || "update_failed", 502);
    }

    return jsonResponse({ ok: true, application: result.application });
  } catch {
    return errorResponse("internal error", 500);
  }
}
