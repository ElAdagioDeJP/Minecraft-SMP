import { playerDetail } from "@/lib/server/data";
import { jsonResponse, errorResponse } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ name: string }> },
) {
  try {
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
