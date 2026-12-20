import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

/* -------------------------------------------------------------------------- */
/*  Tipos                                                                     */
/* -------------------------------------------------------------------------- */

export const APPLICATION_STATUSES = ["pending", "accepted", "rejected"] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export function isApplicationStatus(value: unknown): value is ApplicationStatus {
  return typeof value === "string" && (APPLICATION_STATUSES as readonly string[]).includes(value);
}

export type ApplicationRow = {
  id: number;
  created_ts: number;
  name: string;
  mc_nick: string;
  phone: string | null;
  discord: string;
  age: string | null;
  country: string | null;
  prank_level: number;
  answers_json: string;
  hours_week: string | null;
  accept_rules: number;
  status: ApplicationStatus;
  admin_notes: string | null;
  reviewed_ts: number | null;
  ip_hash: string | null;
};

export type ApplicationRecord = ApplicationRow & {
  answers: Record<string, unknown>;
};

export type NewApplication = {
  name: string;
  mc_nick: string;
  phone: string | null;
  discord: string;
  age: string | null;
  country: string | null;
  prank_level: number;
  answers_json: string;
  hours_week: string | null;
  ip_hash: string | null;
};

export type ApplicationPatch = {
  status?: ApplicationStatus;
  admin_notes?: string | null;
};

export type StatusCounts = {
  total: number;
  pending: number;
  accepted: number;
  rejected: number;
};

/* -------------------------------------------------------------------------- */
/*  Helpers HTTP                                                              */
/* -------------------------------------------------------------------------- */

/**
 * Respuesta JSON uniforme para toda la API. Fuerza `Cache-Control: no-store`
 * (los datos de solicitudes nunca deben cachearse) y permite cabeceras extra
 * como `Retry-After` o `WWW-Authenticate`.
 */
export function json(data: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  return new Response(JSON.stringify(data), { ...init, headers });
}

/* -------------------------------------------------------------------------- */
/*  SQLite (módulo nativo node:sqlite, inicialización perezosa)               */
/* -------------------------------------------------------------------------- */

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_ts INTEGER NOT NULL,
  name TEXT NOT NULL, mc_nick TEXT NOT NULL, phone TEXT, discord TEXT NOT NULL,
  age TEXT, country TEXT, prank_level INTEGER NOT NULL,
  answers_json TEXT NOT NULL, hours_week TEXT,
  accept_rules INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  admin_notes TEXT, reviewed_ts INTEGER,
  ip_hash TEXT
);
CREATE INDEX IF NOT EXISTS idx_applications_created ON applications(created_ts);
CREATE INDEX IF NOT EXISTS idx_applications_status ON applications(status);
`;

type DbGlobal = {
  __venecolandInviteDb?: { path: string; db: DatabaseSync };
};

const globalForDb = globalThis as unknown as DbGlobal;

export function getDbPath(): string {
  return process.env.INVITE_DB || path.join(process.cwd(), "data", "applications.sqlite");
}

function chmod600BestEffort(file: string): void {
  try {
    fs.chmodSync(file, 0o600);
  } catch {
    // En Windows / sistemas de archivos sin permisos POSIX no es crítico.
  }
}

function openDatabase(dbPath: string): DatabaseSync {
  const isMemory = dbPath === ":memory:" || dbPath.startsWith("file::memory:");
  if (!isMemory) {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  try {
    db.exec("PRAGMA journal_mode=WAL;");
    db.exec("PRAGMA busy_timeout=5000;");
    db.exec("PRAGMA synchronous=NORMAL;");
    db.exec(SCHEMA_SQL);
    // Migración idempotente: BDs existentes sin columna phone (filas viejas quedan NULL).
    const columns = db.prepare("PRAGMA table_info(applications)").all() as Array<Record<string, unknown>>;
    if (!columns.some((c) => String(c.name) === "phone")) {
      db.exec("ALTER TABLE applications ADD COLUMN phone TEXT");
    }
  } catch (err) {
    try {
      db.close();
    } catch {
      // ignore
    }
    throw err;
  }
  if (!isMemory) {
    chmod600BestEffort(dbPath);
  }
  return db;
}

/**
 * Devuelve la conexión SQLite del proceso. Se abre de forma perezosa en el
 * primer handler que la necesita (nunca en tiempo de build/import) y se
 * reutiliza entre hot reloads guardándola en globalThis.
 */
export function getDb(): DatabaseSync {
  const dbPath = getDbPath();
  const cached = globalForDb.__venecolandInviteDb;
  if (cached && cached.path === dbPath) {
    return cached.db;
  }
  if (cached) {
    try {
      cached.db.close();
    } catch {
      // ignore
    }
    globalForDb.__venecolandInviteDb = undefined;
  }
  const db = openDatabase(dbPath);
  globalForDb.__venecolandInviteDb = { path: dbPath, db };
  return db;
}

/* -------------------------------------------------------------------------- */
/*  Operaciones                                                               */
/* -------------------------------------------------------------------------- */

function parseAnswers(answersJson: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(answersJson);
    if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // answers_json corrupto: devolvemos objeto vacío en lugar de romper la respuesta.
  }
  return {};
}

function toRecord(row: Record<string, unknown>): ApplicationRecord {
  const answersJson = typeof row.answers_json === "string" ? row.answers_json : "{}";
  return {
    id: Number(row.id),
    created_ts: Number(row.created_ts),
    name: String(row.name ?? ""),
    mc_nick: String(row.mc_nick ?? ""),
    phone: row.phone === null || row.phone === undefined ? null : String(row.phone),
    discord: String(row.discord ?? ""),
    age: row.age === null || row.age === undefined ? null : String(row.age),
    country: row.country === null || row.country === undefined ? null : String(row.country),
    prank_level: Number(row.prank_level),
    answers_json: answersJson,
    hours_week: row.hours_week === null || row.hours_week === undefined ? null : String(row.hours_week),
    accept_rules: Number(row.accept_rules),
    status: (typeof row.status === "string" ? row.status : "pending") as ApplicationStatus,
    admin_notes: row.admin_notes === null || row.admin_notes === undefined ? null : String(row.admin_notes),
    reviewed_ts: row.reviewed_ts === null || row.reviewed_ts === undefined ? null : Number(row.reviewed_ts),
    ip_hash: row.ip_hash === null || row.ip_hash === undefined ? null : String(row.ip_hash),
    answers: parseAnswers(answersJson),
  };
}

export function insertApplication(input: NewApplication): number {
  const db = getDb();
  const createdTs = Math.floor(Date.now() / 1000);
  const stmt = db.prepare(`
    INSERT INTO applications (
      created_ts, name, mc_nick, phone, discord, age, country, prank_level,
      answers_json, hours_week, accept_rules, status, ip_hash
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending', ?)
  `);
  const result = stmt.run(
    createdTs,
    input.name,
    input.mc_nick,
    input.phone,
    input.discord,
    input.age,
    input.country,
    input.prank_level,
    input.answers_json,
    input.hours_week,
    input.ip_hash,
  );
  return Number(result.lastInsertRowid);
}

export function listApplications(status?: ApplicationStatus): ApplicationRecord[] {
  const db = getDb();
  const rows = status
    ? db.prepare("SELECT * FROM applications WHERE status = ? ORDER BY id DESC").all(status)
    : db.prepare("SELECT * FROM applications ORDER BY id DESC").all();
  return rows.map((row) => toRecord(row));
}

export function getApplication(id: number): ApplicationRecord | null {
  const db = getDb();
  const row = db.prepare("SELECT * FROM applications WHERE id = ?").get(id);
  return row ? toRecord(row) : null;
}

export function getStatusCounts(): StatusCounts {
  const db = getDb();
  const rows = db.prepare("SELECT status, COUNT(*) AS count FROM applications GROUP BY status").all();
  const counts: StatusCounts = { total: 0, pending: 0, accepted: 0, rejected: 0 };
  for (const row of rows) {
    const count = Number(row.count) || 0;
    counts.total += count;
    if (row.status === "pending") counts.pending += count;
    else if (row.status === "accepted") counts.accepted += count;
    else if (row.status === "rejected") counts.rejected += count;
  }
  return counts;
}

export function updateApplication(id: number, patch: ApplicationPatch): ApplicationRecord | null {
  const db = getDb();
  const existing = getApplication(id);
  if (!existing) return null;

  const sets: string[] = [];
  const params: Array<string | number | null> = [];

  if (patch.status !== undefined) {
    sets.push("status = ?");
    params.push(patch.status);
    sets.push("reviewed_ts = ?");
    params.push(patch.status === "pending" ? null : Math.floor(Date.now() / 1000));
  }
  if (patch.admin_notes !== undefined) {
    sets.push("admin_notes = ?");
    params.push(patch.admin_notes);
  }
  if (sets.length === 0) return existing;

  params.push(id);
  db.prepare(`UPDATE applications SET ${sets.join(", ")} WHERE id = ?`).run(...params);
  return getApplication(id);
}

export function deleteApplication(id: number): boolean {
  const db = getDb();
  const result = db.prepare("DELETE FROM applications WHERE id = ?").run(id);
  return Number(result.changes) > 0;
}

export function pingDb(): boolean {
  const db = getDb();
  const row = db.prepare("SELECT 1 AS ok").get();
  return row !== undefined && Number(row.ok) === 1;
}
