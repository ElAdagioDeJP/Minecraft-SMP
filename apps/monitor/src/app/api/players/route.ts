import { playersResponse } from "@/lib/server/data";
import { jsonResponse, errorResponse } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const data = await playersResponse();
    return jsonResponse(data);
  } catch {
    return errorResponse("internal error", 500);
  }
}
