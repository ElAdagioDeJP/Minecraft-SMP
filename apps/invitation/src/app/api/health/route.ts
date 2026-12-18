import { json, pingDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  let db: "ok" | "error" = "ok";
  try {
    if (!pingDb()) db = "error";
  } catch (err) {
    db = "error";
    console.error("[api/health] db check failed:", err instanceof Error ? err.message : "unknown");
  }
  return json({
    ok: true,
    service: "venecoland-invite",
    version: "2.0",
    stack: "next",
    db,
    ts: Math.floor(Date.now() / 1000),
  });
}
