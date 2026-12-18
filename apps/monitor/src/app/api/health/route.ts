import { jsonResponse, errorResponse } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return jsonResponse({ ok: true, ts: Math.floor(Date.now() / 1000) });
  } catch {
    return errorResponse("internal error", 500);
  }
}
