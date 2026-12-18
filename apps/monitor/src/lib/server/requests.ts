import crypto from "node:crypto";
import fs from "node:fs";
import { env } from "./env";
import {
  fileExists,
  queryAll,
  queryGet,
  runStatement,
  safeClose,
  openReadOnlyDb,
  openWritableDb,
  toPlainRow,
  type SqlParam,
} from "./db";
import type {
  Application,
  RequestStatus,
  RequestsListResponse,
  RequestUpdateResponse,
} from "../types";

/**
 * Solicitudes de invitación (sección privada del Staff).
 * Replica la lógica del backend Python original:
 *  - enabled = hay token Staff y existe la BD de invitaciones.
 *  - update: primero POST a la API admin de invitación; solo si la red
 *    falla o responde 5xx (u otros códigos no listados) se cae a UPDATE
 *    directo sobre SQLite. Los 400/403/404/409/422 se propagan sin fallback.
 * Nunca se exponen ip/ip_hash/user_agent ni tokens.
 */

export const REQUEST_STATUSES: readonly RequestStatus[] = [
  "pending",
  "accepted",
  "rejected",
];

export function isRequestStatus(value: unknown): value is RequestStatus {
  return (
    typeof value === "string" &&
    (REQUEST_STATUSES as readonly string[]).includes(value)
  );
}

function readSecret(filePath: string): string {
  try {
    return fs.readFileSync(filePath, "utf-8").trim();
  } catch {
    return "";
  }
}

export function requestsEnabled(): boolean {
  return readSecret(env.REQUESTS_TOKEN_FILE) !== "" && fileExists(env.INVITE_DB);
}

/**
 * Comparación timing-safe de la clave Staff.
 * Se comparan digests SHA-256 con crypto.timingSafeEqual para que la
 * comparación sea segura incluso cuando las longitudes difieren.
 */
export function isRequestsTokenValid(
  got: string | null | undefined,
): boolean {
  const expected = readSecret(env.REQUESTS_TOKEN_FILE);
  const provided = (got ?? "").trim();
  if (!expected || !provided) return false;
  const digest = (value: string) =>
    crypto.createHash("sha256").update(value, "utf-8").digest();
  return crypto.timingSafeEqual(digest(provided), digest(expected));
}

// -------------------------------------------------------- normalización

const SECRET_FIELDS = ["ip_hash", "ip", "user_agent"] as const;

export function normalizeApplication(row: Record<string, unknown>): Application {
  const out: Record<string, unknown> = { ...toPlainRow(row) };

  for (const field of SECRET_FIELDS) {
    delete out[field];
  }

  const rawAnswers = out.answers_json;
  if (typeof rawAnswers === "string") {
    try {
      out.answers = JSON.parse(rawAnswers) as unknown;
    } catch {
      out.answers = rawAnswers;
    }
  } else if (rawAnswers !== null && rawAnswers !== undefined) {
    out.answers = rawAnswers;
  } else {
    out.answers = {};
  }
  delete out.answers_json;

  if (out.prank_level !== null && out.prank_level !== undefined && out.prank_level !== "") {
    const n = Number(out.prank_level);
    if (Number.isFinite(n)) {
      out.prank_level = Math.trunc(n);
    }
  }

  return out as unknown as Application;
}

// ------------------------------------------------------------------ lista

export type ListRequestsResult =
  | { ok: true; data: RequestsListResponse }
  | { ok: false; error: string };

export function listRequests(): ListRequestsResult {
  let db: ReturnType<typeof openReadOnlyDb> | null = null;
  try {
    db = openReadOnlyDb(env.INVITE_DB, 5000);
    const rows = queryAll(
      db,
      "SELECT * FROM applications ORDER BY created_ts DESC, id DESC",
    );
    const applications = rows.map((r) => normalizeApplication(r));
    const counts = { total: applications.length, pending: 0, accepted: 0, rejected: 0 };
    for (const app of applications) {
      const st = app.status as string;
      if (st === "pending") counts.pending += 1;
      else if (st === "accepted") counts.accepted += 1;
      else if (st === "rejected") counts.rejected += 1;
    }
    return {
      ok: true,
      data: {
        applications,
        counts,
        now: Math.floor(Date.now() / 1000),
      },
    };
  } catch {
    return { ok: false, error: "db_unavailable" };
  } finally {
    safeClose(db ?? undefined);
  }
}

function readApplicationRow(appId: number): Record<string, unknown> | undefined {
  const db = openReadOnlyDb(env.INVITE_DB, 5000);
  try {
    return queryGet(db, "SELECT * FROM applications WHERE id = ?", [appId]);
  } finally {
    safeClose(db);
  }
}

// -------------------------------------------------------------- update

export type UpdateRequestResult =
  | { ok: true; application: Application | null }
  | { ok: false; error: string };

async function postToInviteAdmin(
  appId: number,
  status: RequestStatus,
  notes: string,
  inviteToken: string,
): Promise<{ kind: "2xx" } | { kind: "reject"; code: number } | { kind: "fallback" }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(
      `${env.INVITE_ADMIN_URL}/api/admin/applications/${appId}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Admin-Token": inviteToken,
          Authorization: `Bearer ${inviteToken}`,
          "User-Agent": "venecoland-monitor/1.0",
        },
        body: JSON.stringify({ status, admin_notes: notes || null }),
        signal: controller.signal,
        cache: "no-store",
      },
    );
    if (res.status >= 200 && res.status < 300) {
      return { kind: "2xx" };
    }
    if ([400, 403, 404, 409, 422].includes(res.status)) {
      return { kind: "reject", code: res.status };
    }
    return { kind: "fallback" };
  } catch {
    return { kind: "fallback" };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Actualiza una solicitud. `notes` se recorta y se limita a 2000 caracteres
 * (la ruta además rechaza con bad_notes si la cadena supera ese límite).
 */
export async function updateRequest(
  appId: number,
  status: RequestStatus,
  notesInput?: string | null,
): Promise<UpdateRequestResult> {
  const notes = (notesInput ?? "").trim().slice(0, 2000);

  const inviteToken = readSecret(env.INVITE_TOKEN_FILE);
  if (inviteToken) {
    const viaApi = await postToInviteAdmin(appId, status, notes, inviteToken);
    if (viaApi.kind === "reject") {
      return { ok: false, error: `invite_api_${viaApi.code}` };
    }
    if (viaApi.kind === "2xx") {
      try {
        const row = readApplicationRow(appId);
        if (!row) {
          return { ok: false, error: "not_found" };
        }
        return { ok: true, application: normalizeApplication(row) };
      } catch {
        // La API admin ya actualizó: éxito sin fila releída (como el original).
        return { ok: true, application: null };
      }
    }
    // kind === "fallback": red / 5xx / otros códigos -> UPDATE directo.
  }

  // Fallback: escritura directa a la SQLite de invitación.
  let db: ReturnType<typeof openWritableDb> | null = null;
  try {
    try {
      db = openWritableDb(env.INVITE_DB, 8000);
    } catch {
      return { ok: false, error: "db_unavailable" };
    }

    const existing = queryGet(db, "SELECT id FROM applications WHERE id = ?", [
      appId,
    ] as SqlParam[]);
    if (!existing) {
      return { ok: false, error: "not_found" };
    }

    const reviewedTs =
      status === "pending" ? null : Math.floor(Date.now() / 1000);
    runStatement(
      db,
      "UPDATE applications SET status = ?, admin_notes = ?, reviewed_ts = ? WHERE id = ?",
      [status, notes || null, reviewedTs, appId] as SqlParam[],
    );

    const row = queryGet(db, "SELECT * FROM applications WHERE id = ?", [appId]);
    if (!row) {
      return { ok: false, error: "update_failed" };
    }
    return { ok: true, application: normalizeApplication(row) };
  } catch {
    return { ok: false, error: "update_failed" };
  } finally {
    safeClose(db ?? undefined);
  }
}

export type { RequestUpdateResponse };
