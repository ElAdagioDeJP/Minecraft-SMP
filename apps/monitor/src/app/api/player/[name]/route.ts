import { hasValidSession } from "@/lib/server/auth";
import { playerDetail } from "@/lib/server/data";
import { jsonResponse, errorResponse } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  ctx: { params: Promise<{ name: string }> },
) {
  try {
    if (!hasValidSession(req)) {
      return errorResponse("unauthorized", 401);
    }
    const { name } = await ctx.params;
    const data = await playerDetail(name ?? "");
    if (!data) {
      return errorResponse("player not found", 404);
    }
    return jsonResponse(data);
  } catch {
    return errorResponse("internal error", 500);
  }
}
