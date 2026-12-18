import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { env } from "./env";

/**
 * Helpers de acceso a SQLite con node:sqlite (DatabaseSync, built-in).
 * Siempre se cierra la conexión. Los archivos inexistentes se manejan
 * con gracia en el llamador (nunca se crashea el proceso).
 */

export type SqlParam = string | number | bigint | null;
export type SqlRow = Record<string, unknown>;

function toPlainValue(value: unknown): unknown {
  if (typeof value === "bigint") {
    // Los IDs/contadores esperados caben en Number con seguridad.
    return Number(value);
  }
  if (value instanceof Uint8Array) {
    return Buffer.from(value).toString("utf-8");
  }
  return value;
}

export function toPlainRow(
  row: Record<string, unknown> | undefined,
): SqlRow | undefined {
  if (!row) return undefined;
  const out: SqlRow = {};
  for (const [key, value] of Object.entries(row)) {
    out[key] = toPlainValue(value);
  }
  return out;
}

export function safeClose(db: DatabaseSync | null | undefined): void {
  if (!db) return;
  try {
    db.close();
  } catch {
    // Ya cerrada o nunca abierta: sin efecto.
  }
}

export function fileExists(filePath: string): boolean {
  try {
    return fs.existsSync(filePath);
  } catch {
    return false;
  }
}

/** Abre una base en modo read-only. Lanza si el archivo no existe. */
export function openReadOnlyDb(
  filePath: string,
  timeoutMs = 5000,
): DatabaseSync {
  return new DatabaseSync(filePath, { readOnly: true, timeout: timeoutMs });
}

/** Abre una base en modo lectura/escritura (fallback de solicitudes). */
export function openWritableDb(
  filePath: string,
  timeoutMs = 8000,
): DatabaseSync {
  return new DatabaseSync(filePath, { timeout: timeoutMs });
}

export function withReadOnlyDb<T>(
  filePath: string,
  fn: (db: DatabaseSync) => T,
  timeoutMs = 5000,
): T {
  const db = openReadOnlyDb(filePath, timeoutMs);
  try {
    return fn(db);
  } finally {
    safeClose(db);
  }
}

export function withWritableDb<T>(
  filePath: string,
  fn: (db: DatabaseSync) => T,
  timeoutMs = 8000,
): T {
  const db = openWritableDb(filePath, timeoutMs);
  try {
    return fn(db);
  } finally {
    safeClose(db);
  }
}

export function queryAll(
  db: DatabaseSync,
  sql: string,
  params: SqlParam[] = [],
): SqlRow[] {
  const rows = db.prepare(sql).all(...params) as Record<string, unknown>[];
  return rows.map((r) => toPlainRow(r) as SqlRow);
}

export function queryGet(
  db: DatabaseSync,
  sql: string,
  params: SqlParam[] = [],
): SqlRow | undefined {
  const row = db.prepare(sql).get(...params) as
    | Record<string, unknown>
    | undefined;
  return toPlainRow(row);
}

export function runStatement(
  db: DatabaseSync,
  sql: string,
  params: SqlParam[] = [],
): { changes: number; lastInsertRowid: number } {
  const res = db.prepare(sql).run(...params);
  return {
    changes: Number(res.changes),
    lastInsertRowid:
      typeof res.lastInsertRowid === "bigint"
        ? Number(res.lastInsertRowid)
        : Number(res.lastInsertRowid),
  };
}

/** Primer valor de la primera fila como entero (0 si no hay fila/valor). */
export function queryCount(
  db: DatabaseSync,
  sql: string,
  params: SqlParam[] = [],
): number {
  const row = queryGet(db, sql, params);
  if (!row) return 0;
  const first = Object.values(row)[0];
  const n = typeof first === "bigint" ? Number(first) : Number(first ?? 0);
  return Number.isFinite(n) ? Math.trunc(n) : 0;
}

export interface LedgerBlocks {
  broken: number;
  placed: number;
}

/**
 * Totales de bloques rotos/colocados por jugador desde Ledger.
 * Devuelve {} si Ledger no está disponible (nunca lanza).
 */
export function ledgerBlocks(
  ledgerDbPath: string = env.LEDGER_DB,
): Record<string, LedgerBlocks> {
  const res: Record<string, LedgerBlocks> = {};
  if (!ledgerDbPath || !fileExists(ledgerDbPath)) return res;
  try {
    withReadOnlyDb(
      ledgerDbPath,
      (db) => {
        const rows = queryAll(
          db,
          `SELECT p.player_name AS player_name,
                  ai.action_identifier AS action_identifier,
                  COUNT(*) AS c
             FROM actions a
             JOIN players p ON p.id = a.player_id
             JOIN ActionIdentifiers ai ON ai.id = a.action_id
            WHERE ai.action_identifier IN ('block-break','block-place')
            GROUP BY p.player_name, ai.action_identifier`,
        );
        for (const row of rows) {
          const name = typeof row.player_name === "string" ? row.player_name : String(row.player_name ?? "");
          const act = row.action_identifier;
          const cnt = Number(row.c ?? 0);
          if (!name) continue;
          const entry = res[name.toLowerCase()] ?? { broken: 0, placed: 0 };
          if (act === "block-break") entry.broken = Number.isFinite(cnt) ? Math.trunc(cnt) : 0;
          else if (act === "block-place") entry.placed = Number.isFinite(cnt) ? Math.trunc(cnt) : 0;
          res[name.toLowerCase()] = entry;
        }
      },
      5000,
    );
  } catch {
    return {};
  }
  return res;
}
