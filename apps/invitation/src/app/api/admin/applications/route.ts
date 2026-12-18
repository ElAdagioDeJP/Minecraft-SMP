import { checkAdminAuth } from "@/lib/admin-auth";
import {
  getStatusCounts,
  isApplicationStatus,
  json,
  listApplications,
  type ApplicationStatus,
} from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request): Promise<Response> {
  try {
    const denied = checkAdminAuth(req);
    if (denied) return denied;

    const url = new URL(req.url);
    const statusParam = url.searchParams.get("status");
    let status: ApplicationStatus | undefined;
    if (statusParam !== null && statusParam !== "") {
      if (!isApplicationStatus(statusParam)) {
        return json({ ok: false, error: "Estado inválido." }, { status: 400 });
      }
      status = statusParam;
    }

    const counts = getStatusCounts();
    const applications = listApplications(status);

    return json({
      ok: true,
      count: applications.length,
      counts,
      applications,
    });
  } catch (err) {
    console.error("[api/admin/applications] GET error:", err instanceof Error ? err.message : "unknown");
    return json({ ok: false, error: "Error interno." }, { status: 500 });
  }
}
