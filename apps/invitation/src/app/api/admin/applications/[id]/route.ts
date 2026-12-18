import { checkAdminAuth } from "@/lib/admin-auth";
import {
  deleteApplication,
  getApplication,
  isApplicationStatus,
  json,
  updateApplication,
  type ApplicationPatch,
  type ApplicationStatus,
} from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 32768;
const MAX_ADMIN_NOTES = 4000;

type RouteContext = {
  params: Promise<{ id: string }>;
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Acepta solo enteros positivos formados por dígitos (ej. "12"). */
function parseId(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export async function GET(req: Request, ctx: RouteContext): Promise<Response> {
  try {
    const denied = checkAdminAuth(req);
    if (denied) return denied;

    const { id: rawId } = await ctx.params;
    const id = parseId(rawId);
    if (id === null) {
      return json({ ok: false, error: "ID inválido." }, { status: 400 });
    }

    const application = getApplication(id);
    if (!application) {
      return json({ ok: false, error: "Solicitud no encontrada." }, { status: 404 });
    }

    return json({ ok: true, application });
  } catch (err) {
    console.error("[api/admin/applications/[id]] GET error:", err instanceof Error ? err.message : "unknown");
    return json({ ok: false, error: "Error interno." }, { status: 500 });
  }
}

export async function POST(req: Request, ctx: RouteContext): Promise<Response> {
  try {
    const denied = checkAdminAuth(req);
    if (denied) return denied;

    const { id: rawId } = await ctx.params;
    const id = parseId(rawId);
    if (id === null) {
      return json({ ok: false, error: "ID inválido." }, { status: 400 });
    }

    // Parseo del cuerpo con límite de tamaño
    const contentLength = req.headers.get("content-length");
    if (contentLength !== null && Number(contentLength) > MAX_BODY_BYTES) {
      return json({ ok: false, error: "La solicitud es demasiado grande." }, { status: 413 });
    }
    let raw: string;
    try {
      raw = await req.text();
    } catch {
      return json({ ok: false, error: "JSON inválido." }, { status: 400 });
    }
    if (Buffer.byteLength(raw, "utf8") > MAX_BODY_BYTES) {
      return json({ ok: false, error: "La solicitud es demasiado grande." }, { status: 413 });
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return json({ ok: false, error: "JSON inválido." }, { status: 400 });
    }
    if (!isPlainObject(parsed)) {
      return json({ ok: false, error: "JSON inválido." }, { status: 400 });
    }

    const hasStatus = Object.prototype.hasOwnProperty.call(parsed, "status");
    const hasNotes = Object.prototype.hasOwnProperty.call(parsed, "admin_notes");
    if (!hasStatus && !hasNotes) {
      return json(
        { ok: false, error: "Nada que actualizar: envía status y/o admin_notes." },
        { status: 400 },
      );
    }

    const patch: ApplicationPatch = {};

    if (hasStatus) {
      const status = parsed.status;
      if (typeof status !== "string" || !isApplicationStatus(status)) {
        return json(
          { ok: false, error: "Estado inválido. Usa: pending, accepted o rejected." },
          { status: 400 },
        );
      }
      patch.status = status as ApplicationStatus;
    }

    if (hasNotes) {
      const notes = parsed.admin_notes;
      if (notes === null) {
        patch.admin_notes = null;
      } else if (typeof notes === "string") {
        const normalized = notes.replace(/\r\n?/g, "\n").trim();
        if (normalized.length > MAX_ADMIN_NOTES) {
          return json(
            { ok: false, error: "Las notas del admin son demasiado largas (máx. 4000)." },
            { status: 400 },
          );
        }
        patch.admin_notes = normalized === "" ? null : normalized;
      } else {
        return json({ ok: false, error: "admin_notes debe ser texto." }, { status: 400 });
      }
    }

    const application = updateApplication(id, patch);
    if (!application) {
      return json({ ok: false, error: "Solicitud no encontrada." }, { status: 404 });
    }

    return json({ ok: true, application });
  } catch (err) {
    console.error("[api/admin/applications/[id]] POST error:", err instanceof Error ? err.message : "unknown");
    return json({ ok: false, error: "Error interno." }, { status: 500 });
  }
}

export async function DELETE(req: Request, ctx: RouteContext): Promise<Response> {
  try {
    const denied = checkAdminAuth(req);
    if (denied) return denied;

    const { id: rawId } = await ctx.params;
    const id = parseId(rawId);
    if (id === null) {
      return json({ ok: false, error: "ID inválido." }, { status: 400 });
    }

    const deleted = deleteApplication(id);
    if (!deleted) {
      return json({ ok: false, error: "Solicitud no encontrada." }, { status: 404 });
    }

    return json({ ok: true, deleted: id });
  } catch (err) {
    console.error("[api/admin/applications/[id]] DELETE error:", err instanceof Error ? err.message : "unknown");
    return json({ ok: false, error: "Error interno." }, { status: 500 });
  }
}
