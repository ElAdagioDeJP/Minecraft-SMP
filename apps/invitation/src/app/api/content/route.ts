import content from "@/content/content.json";
import { json } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  try {
    return json(content);
  } catch (err) {
    console.error("[api/content] error:", err instanceof Error ? err.message : "unknown");
    return json({ ok: false, error: "Error interno." }, { status: 500 });
  }
}
