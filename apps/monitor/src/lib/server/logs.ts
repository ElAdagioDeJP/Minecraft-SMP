import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { env } from "./env";
import { fileExists, queryAll, queryCount, queryGet, withReadOnlyDb } from "./db";
import {
  CARACAS_TZ,
  epochMsToServerNaive,
  formatVetDateTime,
  formatVetTime,
  serverNaiveToEpochMs,
  vetInputToEpochMs,
  zonedPartsFromEpoch,
  pad2,
} from "./time";

/**
 * Módulo de registros del servidor (solo Staff, solo lectura):
 *  - Ledger: auditoría de bloques/contenedores/entidades (búsqueda por fecha y hora).
 *  - Consola: latest.log + logs rotados (.log.gz) del servidor Minecraft.
 *  - Actividad: sesiones, muertes, PvP, chat, avances y eventos de audit.sqlite.
 *
 * Todas las horas que se devuelven a la UI van en hora de Venezuela (VET).
 * Los filtros de fecha/hora que llegan desde la UI se interpretan como VET.
 */

/* ============================================================ Ledger */

export const LEDGER_ACTION_LABELS: Record<string, string> = {
  "block-break": "Rompió bloque",
  "block-place": "Colocó bloque",
  "block-change": "Cambió bloque",
  "item-insert": "Guardó en contenedor",
  "item-remove": "Sacó de contenedor",
  "item-pick-up": "Recogió objeto",
  "item-drop": "Solté objeto",
  "entity-kill": "Mató entidad",
  "entity-change": "Cambió entidad",
  "entity-mount": "Montó entidad",
  "entity-dismount": "Desmontó entidad",
};

const LEDGER_SOURCE_LABELS: Record<string, string> = {
  player: "Jugador",
  gravity: "Gravedad",
  fluid: "Líquido",
  fire: "Fuego",
  broke: "Rotura",
  drown: "Ahogamiento",
  onFire: "En llamas",
  trample: "Pisoteo",
  fall: "Caída",
  lava: "Lava",
  explosion: "Explosión",
  creeper: "Creeper",
  tnt: "TNT",
};

function worldLabel(identifier: string): string {
  if (identifier === "minecraft:overworld") return "Overworld";
  if (identifier === "minecraft:the_nether") return "Nether";
  if (identifier === "minecraft:the_end") return "End";
  return identifier.replace(/^minecraft:/, "");
}

function prettyId(identifier: string | null): string | null {
  if (!identifier) return null;
  return identifier.replace(/^minecraft:/, "");
}

function actionLabel(action: string): string {
  return LEDGER_ACTION_LABELS[action] ?? action;
}

function sourceLabel(source: string): string {
  return LEDGER_SOURCE_LABELS[source] ?? source;
}

export interface LedgerMeta {
  available: boolean;
  total: number;
  minVet: string | null;
  maxVet: string | null;
  players: { name: string; count: number; lastVet: string | null }[];
  actions: { id: string; label: string; count: number }[];
  worlds: { id: string; label: string }[];
}

export function getLedgerMeta(): LedgerMeta {
  const empty: LedgerMeta = { available: false, total: 0, minVet: null, maxVet: null, players: [], actions: [], worlds: [] };
  if (!fileExists(env.LEDGER_DB)) return empty;
  try {
    return withReadOnlyDb(env.LEDGER_DB, (db) => {
      const total = queryCount(db, "SELECT COUNT(*) FROM actions");
      const range = queryGet(db, "SELECT MIN(time) AS min_time, MAX(time) AS max_time FROM actions");
      const toVet = (raw: unknown): string | null => {
        if (typeof raw !== "string" || !raw) return null;
        const ms = serverNaiveToEpochMs(raw);
        return ms === null ? null : formatVetDateTime(ms);
      };
      const actions = queryAll(
        db,
        `SELECT ai.action_identifier AS action, COUNT(*) AS c
           FROM actions a JOIN ActionIdentifiers ai ON ai.id = a.action_id
          GROUP BY ai.action_identifier ORDER BY c DESC, ai.action_identifier ASC`,
      ).map((r) => ({
        id: String(r.action ?? ""),
        label: actionLabel(String(r.action ?? "")),
        count: Number(r.c ?? 0),
      }));
      const players = queryAll(
        db,
        `SELECT p.player_name AS name, COUNT(*) AS c, MAX(a.time) AS last_time
           FROM actions a JOIN players p ON p.id = a.player_id
          GROUP BY p.player_name ORDER BY c DESC, p.player_name ASC`,
      ).map((r) => ({
        name: String(r.name ?? ""),
        count: Number(r.c ?? 0),
        lastVet: toVet(r.last_time),
      }));
      const worlds = queryAll(db, "SELECT identifier FROM worlds ORDER BY id").map((r) => {
        const id = String(r.identifier ?? "");
        return { id, label: worldLabel(id) };
      });
      return {
        available: true,
        total,
        minVet: toVet(range?.min_time),
        maxVet: toVet(range?.max_time),
        players,
        actions,
        worlds,
      };
    });
  } catch {
    return empty;
  }
}

export interface LedgerSearchInput {
  from?: string | null;
  to?: string | null;
  player?: string | null;
  actions?: string[] | null;
  object?: string | null;
  world?: string | null;
  order?: "desc" | "asc";
  limit?: number;
  offset?: number;
}

export interface LedgerActionRow {
  id: number;
  ts: number;
  iso: string;
  vet: string;
  timeRaw: string;
  action: string;
  actionLabel: string;
  player: string | null;
  target: string | null;
  targetName: string | null;
  object: string | null;
  oldObject: string | null;
  world: string;
  worldLabel: string;
  x: number;
  y: number;
  z: number;
  source: string;
  sourceLabel: string;
  rolledBack: boolean;
}

export interface LedgerSummaryRow {
  player: string;
  removals: number;
  inserts: number;
  breaks: number;
  places: number;
  changes: number;
  picks: number;
  drops: number;
  entities: number;
  total: number;
  lastVet: string | null;
}

export interface LedgerSearchData {
  from: string | null;
  to: string | null;
  fromVet: string | null;
  toVet: string | null;
  total: number;
  limit: number;
  offset: number;
  order: "desc" | "asc";
  actions: LedgerActionRow[];
  summary: LedgerSummaryRow[];
}

export type LedgerSearchResult =
  | { ok: true; data: LedgerSearchData }
  | { ok: false; error: "bad_range" | "db_unavailable" };

function escapeLike(term: string): string {
  return term.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

export function searchLedger(input: LedgerSearchInput): LedgerSearchResult {
  if (!fileExists(env.LEDGER_DB)) return { ok: false, error: "db_unavailable" };

  const fromRaw = (input.from ?? "").trim();
  const toRaw = (input.to ?? "").trim();
  let fromMs: number | null = null;
  let toMs: number | null = null;
  if (fromRaw) {
    fromMs = vetInputToEpochMs(fromRaw);
    if (fromMs === null) return { ok: false, error: "bad_range" };
  }
  if (toRaw) {
    toMs = vetInputToEpochMs(toRaw);
    if (toMs === null) return { ok: false, error: "bad_range" };
  }
  if (fromMs !== null && toMs !== null && fromMs > toMs) return { ok: false, error: "bad_range" };
  // "Hasta" con precisión de minuto: incluye hasta el final de ese minuto.
  const toMsInclusive = toMs !== null ? toMs + 59_999 : null;

  const order: "desc" | "asc" = input.order === "asc" ? "asc" : "desc";
  const limit = Math.min(500, Math.max(1, Math.trunc(Number(input.limit) || 100)));
  const offset = Math.max(0, Math.trunc(Number(input.offset) || 0));

  const where: string[] = [];
  const params: (string | number)[] = [];

  if (fromMs !== null) {
    where.push("a.time >= ?");
    params.push(epochMsToServerNaive(fromMs));
  }
  if (toMsInclusive !== null) {
    where.push("a.time <= ?");
    params.push(epochMsToServerNaive(toMsInclusive));
  }
  const player = (input.player ?? "").trim();
  if (player) {
    where.push("p.player_name = ? COLLATE NOCASE");
    params.push(player);
  }
  const wantedActions = (input.actions ?? []).map((a) => String(a).trim()).filter(Boolean);
  if (wantedActions.length) {
    where.push(`ai.action_identifier IN (${wantedActions.map(() => "?").join(",")})`);
    params.push(...wantedActions);
  }
  const object = (input.object ?? "").trim();
  if (object) {
    const like = `%${escapeLike(object)}%`;
    where.push("(oi.identifier LIKE ? ESCAPE '\\' OR ooi.identifier LIKE ? ESCAPE '\\')");
    params.push(like, like);
  }
  const world = (input.world ?? "").trim();
  if (world) {
    where.push("w.identifier = ?");
    params.push(world);
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const fromSql = `FROM actions a
    JOIN ActionIdentifiers ai ON ai.id = a.action_id
    JOIN worlds w ON w.id = a.world_id
    JOIN sources s ON s.id = a.source
    LEFT JOIN players p ON p.id = a.player_id
    LEFT JOIN ObjectIdentifiers oi ON oi.id = a.object_id
    LEFT JOIN ObjectIdentifiers ooi ON ooi.id = a.old_object_id`;

  try {
    return withReadOnlyDb(env.LEDGER_DB, (db): LedgerSearchResult => {
      const total = queryCount(db, `SELECT COUNT(*) ${fromSql} ${whereSql}`, params);
      const dir = order === "asc" ? "ASC" : "DESC";
      const rows = queryAll(
        db,
        `SELECT a.id AS id, a.time AS time, ai.action_identifier AS action,
                p.player_name AS player, oi.identifier AS object, ooi.identifier AS old_object,
                w.identifier AS world, a.x AS x, a.y AS y, a.z AS z,
                s.name AS source, a.rolled_back AS rolled_back
           ${fromSql} ${whereSql}
          ORDER BY a.time ${dir}, a.id ${dir}
          LIMIT ? OFFSET ?`,
        [...params, limit, offset],
      );
      const actions: LedgerActionRow[] = rows.map((r) => {
        const timeRaw = String(r.time ?? "");
        const epoch = serverNaiveToEpochMs(timeRaw);
        const ts = epoch === null ? 0 : Math.floor(epoch / 1000);
        const action = String(r.action ?? "");
        const objectRaw = typeof r.object === "string" ? r.object : null;
        const oldObjectRaw = typeof r.old_object === "string" ? r.old_object : null;
        const target = action === "block-break" ? oldObjectRaw ?? objectRaw : objectRaw ?? oldObjectRaw;
        const worldRaw = String(r.world ?? "");
        const source = String(r.source ?? "");
        return {
          id: Number(r.id ?? 0),
          ts,
          iso: epoch === null ? "" : new Date(epoch).toISOString(),
          vet: epoch === null ? timeRaw : formatVetDateTime(epoch),
          timeRaw,
          action,
          actionLabel: actionLabel(action),
          player: typeof r.player === "string" && r.player ? r.player : null,
          target,
          targetName: prettyId(target),
          object: objectRaw,
          oldObject: oldObjectRaw,
          world: worldRaw,
          worldLabel: worldLabel(worldRaw),
          x: Number(r.x ?? 0),
          y: Number(r.y ?? 0),
          z: Number(r.z ?? 0),
          source,
          sourceLabel: sourceLabel(source),
          rolledBack: Boolean(r.rolled_back),
        };
      });

      // Resumen por jugador sobre TODAS las filas que cumplen el filtro (sin paginar).
      const agg = queryAll(
        db,
        `SELECT COALESCE(p.player_name, '') AS player, ai.action_identifier AS action,
                COUNT(*) AS c, MAX(a.time) AS last_time
           ${fromSql} ${whereSql}
          GROUP BY p.player_name, ai.action_identifier`,
        params,
      );
      const byPlayer = new Map<string, LedgerSummaryRow>();
      const lastEpochByPlayer = new Map<string, number>();
      for (const r of agg) {
        const name = String(r.player ?? "");
        const action = String(r.action ?? "");
        const count = Number(r.c ?? 0);
        const lastRaw = typeof r.last_time === "string" ? r.last_time : null;
        const lastEpoch = lastRaw ? serverNaiveToEpochMs(lastRaw) : null;
        const row = byPlayer.get(name) ?? {
          player: name,
          removals: 0,
          inserts: 0,
          breaks: 0,
          places: 0,
          changes: 0,
          picks: 0,
          drops: 0,
          entities: 0,
          total: 0,
          lastVet: null,
        };
        if (action === "item-remove") row.removals += count;
        else if (action === "item-insert") row.inserts += count;
        else if (action === "block-break") row.breaks += count;
        else if (action === "block-place") row.places += count;
        else if (action === "block-change") row.changes += count;
        else if (action === "item-pick-up") row.picks += count;
        else if (action === "item-drop") row.drops += count;
        else if (action.startsWith("entity-")) row.entities += count;
        row.total += count;
        if (lastEpoch !== null) {
          const prev = lastEpochByPlayer.get(name);
          if (prev === undefined || lastEpoch > prev) {
            lastEpochByPlayer.set(name, lastEpoch);
            row.lastVet = formatVetDateTime(lastEpoch);
          }
        }
        byPlayer.set(name, row);
      }
      const summary = Array.from(byPlayer.values()).sort(
        (a, b) => b.removals - a.removals || b.breaks - a.breaks || b.total - a.total || a.player.localeCompare(b.player),
      );

      return {
        ok: true,
        data: {
          from: fromMs === null ? null : new Date(fromMs).toISOString(),
          to: toMs === null ? null : new Date(toMs).toISOString(),
          fromVet: fromMs === null ? null : formatVetDateTime(fromMs, false),
          toVet: toMs === null ? null : formatVetDateTime(toMs, false),
          total,
          limit,
          offset,
          order,
          actions,
          summary,
        },
      };
    });
  } catch {
    return { ok: false, error: "db_unavailable" };
  }
}

/* ============================================================ Consola */

export interface ConsoleFileInfo {
  name: string;
  sizeBytes: number;
  mtimeMs: number;
  mtimeVet: string;
  current: boolean;
  dateLabel: string | null;
}

const LOG_FILE_RE = /^[A-Za-z0-9._-]+\.log(?:\.gz)?$/;

export function listConsoleFiles(): ConsoleFileInfo[] {
  const dir = env.MC_LOGS_DIR;
  if (!dir || !fileExists(dir)) return [];
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    const files: ConsoleFileInfo[] = [];
    for (const entry of entries) {
      if (!entry.isFile() || !LOG_FILE_RE.test(entry.name)) continue;
      try {
        const stat = fs.statSync(path.join(dir, entry.name));
        const m = /^(\d{4}-\d{2}-\d{2})-/.exec(entry.name);
        files.push({
          name: entry.name,
          sizeBytes: stat.size,
          mtimeMs: stat.mtimeMs,
          mtimeVet: formatVetDateTime(stat.mtimeMs, false),
          current: entry.name === "latest.log",
          dateLabel: m ? m[1] : null,
        });
      } catch {
        // archivo rotado/borrado entre readdir y stat: se omite
      }
    }
    files.sort((a, b) => {
      if (a.current !== b.current) return a.current ? -1 : 1;
      return b.name.localeCompare(a.name, "en", { numeric: true });
    });
    return files;
  } catch {
    return [];
  }
}

export interface ConsoleSearchInput {
  file?: string | null;
  q?: string | null;
  limit?: number;
  offset?: number;
}

export interface ConsoleLine {
  n: number;
  text: string;
}

export interface ConsoleSearchData {
  file: string;
  q: string;
  totalLines: number;
  matched: number;
  lines: ConsoleLine[];
  offset: number;
  limit: number;
  hasMore: boolean;
  truncated: boolean;
  mtimeVet: string | null;
}

export type ConsoleSearchResult =
  | { ok: true; data: ConsoleSearchData }
  | { ok: false; error: "bad_file" | "unavailable" };

function readLogText(filePath: string): { text: string; truncated: boolean } {
  if (filePath.toLowerCase().endsWith(".gz")) {
    const buf = fs.readFileSync(filePath);
    return { text: zlib.gunzipSync(buf).toString("utf-8"), truncated: false };
  }
  const stat = fs.statSync(filePath);
  const MAX_PLAIN_BYTES = 16 * 1024 * 1024;
  if (stat.size > MAX_PLAIN_BYTES) {
    const fd = fs.openSync(filePath, "r");
    try {
      const buf = Buffer.alloc(MAX_PLAIN_BYTES);
      fs.readSync(fd, buf, 0, MAX_PLAIN_BYTES, stat.size - MAX_PLAIN_BYTES);
      return { text: buf.toString("utf-8"), truncated: true };
    } finally {
      fs.closeSync(fd);
    }
  }
  return { text: fs.readFileSync(filePath, "utf-8"), truncated: false };
}

export function searchConsoleLog(input: ConsoleSearchInput): ConsoleSearchResult {
  const dir = env.MC_LOGS_DIR;
  const files = listConsoleFiles();
  if (!dir || !files.length) return { ok: false, error: "unavailable" };

  const requested = (input.file ?? "").trim();
  const info = requested ? files.find((f) => f.name === requested) : files[0];
  if (!info) return { ok: false, error: "bad_file" };

  const q = (input.q ?? "").trim();
  const tokens = q.toLowerCase().split(/\s+/).filter(Boolean);
  const limit = Math.min(1000, Math.max(20, Math.trunc(Number(input.limit) || 200)));
  const offset = Math.max(0, Math.trunc(Number(input.offset) || 0));

  try {
    const { text, truncated } = readLogText(path.join(dir, info.name));
    const all = text.replace(/\r\n/g, "\n").split("\n");
    if (all.length && all[all.length - 1] === "") all.pop();
    const totalLines = all.length;

    const matchedIdx: number[] = [];
    if (!tokens.length) {
      for (let i = 0; i < totalLines; i += 1) matchedIdx.push(i);
    } else {
      for (let i = 0; i < totalLines; i += 1) {
        const lower = all[i].toLowerCase();
        if (tokens.every((t) => lower.includes(t))) matchedIdx.push(i);
      }
    }

    // Ventana desde el final (lo más reciente primero al pedir offset creciente).
    const end = matchedIdx.length - offset;
    const start = Math.max(0, end - limit);
    const slice = end > 0 ? matchedIdx.slice(Math.max(0, start), Math.max(0, end)) : [];
    const lines: ConsoleLine[] = slice.map((idx) => ({ n: idx + 1, text: all[idx] }));

    return {
      ok: true,
      data: {
        file: info.name,
        q,
        totalLines,
        matched: matchedIdx.length,
        lines,
        offset,
        limit,
        hasMore: start > 0,
        truncated,
        mtimeVet: info.mtimeVet,
      },
    };
  } catch {
    return { ok: false, error: "bad_file" };
  }
}

/* ============================================================ Actividad (audit.sqlite) */

export type ActivityKind = "sessions" | "deaths" | "pvp" | "chat" | "advancements" | "events";
export const ACTIVITY_KINDS: readonly ActivityKind[] = ["sessions", "deaths", "pvp", "chat", "advancements", "events"];
const ACTIVITY_KIND_LABELS: Record<string, string> = {
  sessions: "Sesiones",
  deaths: "Muertes",
  pvp: "PvP",
  chat: "Chat",
  advancements: "Avances",
  events: "Eventos",
};

export interface AuditMeta {
  available: boolean;
  counts: { sessions: number; deaths: number; pvp: number; chat: number; advancements: number; events: number };
  players: string[];
}

export function getAuditMeta(): AuditMeta {
  const empty: AuditMeta = {
    available: false,
    counts: { sessions: 0, deaths: 0, pvp: 0, chat: 0, advancements: 0, events: 0 },
    players: [],
  };
  if (!fileExists(env.AUDIT_DB)) return empty;
  try {
    return withReadOnlyDb(env.AUDIT_DB, (db) => {
      const counts = {
        sessions: queryCount(db, "SELECT COUNT(*) FROM sessions"),
        deaths: queryCount(db, "SELECT COUNT(*) FROM deaths"),
        pvp: queryCount(db, "SELECT COUNT(*) FROM deaths WHERE killer_player IS NOT NULL AND killer_player <> ''"),
        chat: queryCount(db, "SELECT COUNT(*) FROM chat"),
        advancements: queryCount(db, "SELECT COUNT(*) FROM advancements"),
        events: queryCount(db, "SELECT COUNT(*) FROM events"),
      };
      const rows = queryAll(
        db,
        `SELECT name FROM (
           SELECT name FROM players
           UNION SELECT player FROM sessions
           UNION SELECT victim FROM deaths
           UNION SELECT killer_player FROM deaths WHERE killer_player IS NOT NULL AND killer_player <> ''
           UNION SELECT player FROM chat
           UNION SELECT player FROM advancements
           UNION SELECT player FROM events WHERE player IS NOT NULL AND player <> ''
         ) WHERE name IS NOT NULL AND name <> '' ORDER BY name COLLATE NOCASE`,
      );
      const players = rows.map((r) => String(r.name ?? "")).filter(Boolean);
      return { available: true, counts, players };
    });
  } catch {
    return empty;
  }
}

export interface ActivityInput {
  kind?: string | null;
  player?: string | null;
  q?: string | null;
  from?: string | null;
  to?: string | null;
  limit?: number;
  offset?: number;
}

export interface ActivityItem {
  key: string;
  ts: number;
  iso: string;
  vet: string;
  kind: ActivityKind;
  kindLabel: string;
  player: string | null;
  text: string;
}

export interface ActivityData {
  kind: string;
  q: string;
  total: number;
  limit: number;
  offset: number;
  items: ActivityItem[];
}

export type ActivityResult = { ok: true; data: ActivityData } | { ok: false; error: "bad_range" | "db_unavailable" };

function durText(seconds: number): string {
  const s = Math.max(0, Math.trunc(seconds));
  if (s < 60) return `${s} seg`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rm = m % 60;
  return rm === 0 ? `${h} h` : `${h} h ${rm} min`;
}

function makeActivityItem(
  ts: number,
  kind: ActivityKind,
  player: string | null,
  text: string,
  key: string,
): ActivityItem {
  const epochMs = ts * 1000;
  return {
    key,
    ts,
    iso: new Date(epochMs).toISOString(),
    vet: formatVetDateTime(epochMs),
    kind,
    kindLabel: ACTIVITY_KIND_LABELS[kind] ?? kind,
    player: player && player.trim() ? player : null,
    text,
  };
}

const PER_TABLE_CAP = 2000;

export function queryActivity(input: ActivityInput): ActivityResult {
  if (!fileExists(env.AUDIT_DB)) return { ok: false, error: "db_unavailable" };

  const kindRaw = (input.kind ?? "all").trim().toLowerCase();
  const kind = kindRaw === "all" || (ACTIVITY_KINDS as readonly string[]).includes(kindRaw) ? kindRaw : "all";

  let fromMs: number | null = null;
  let toMs: number | null = null;
  if ((input.from ?? "").trim()) {
    fromMs = vetInputToEpochMs(String(input.from));
    if (fromMs === null) return { ok: false, error: "bad_range" };
  }
  if ((input.to ?? "").trim()) {
    toMs = vetInputToEpochMs(String(input.to));
    if (toMs === null) return { ok: false, error: "bad_range" };
  }
  if (fromMs !== null && toMs !== null && fromMs > toMs) return { ok: false, error: "bad_range" };
  const fromSec = fromMs === null ? 0 : Math.floor(fromMs / 1000);
  const toSec = toMs === null ? Math.floor(Date.now() / 1000) + 86400 * 365 : Math.floor((toMs + 59_999) / 1000);

  const player = (input.player ?? "").trim();
  const tokens = (input.q ?? "").trim().toLowerCase().split(/\s+/).filter(Boolean);
  const limit = Math.min(200, Math.max(1, Math.trunc(Number(input.limit) || 50)));
  const offset = Math.max(0, Math.trunc(Number(input.offset) || 0));

  const want = (k: ActivityKind): boolean => kind === "all" || kind === k;

  try {
    return withReadOnlyDb(env.AUDIT_DB, (db): ActivityResult => {
      const items: ActivityItem[] = [];

      if (want("sessions")) {
        const params: (string | number)[] = [fromSec, toSec];
        let sql = `SELECT id, player, join_ts, leave_ts, seconds, open FROM sessions WHERE join_ts >= ? AND join_ts <= ?`;
        if (player) {
          sql += " AND player = ? COLLATE NOCASE";
          params.push(player);
        }
        sql += " ORDER BY join_ts DESC LIMIT ?";
        params.push(PER_TABLE_CAP);
        for (const r of queryAll(db, sql, params)) {
          const joinTs = Number(r.join_ts ?? 0);
          const leaveTs = r.leave_ts === null || r.leave_ts === undefined ? null : Number(r.leave_ts);
          const secs = r.seconds === null || r.seconds === undefined ? 0 : Number(r.seconds);
          const who = String(r.player ?? "");
          const status = leaveTs ? `sesión de ${durText(secs)}` : "sesión en curso";
          const text = `${status} · entró ${formatVetTime(joinTs * 1000)}${leaveTs ? ` · salió ${formatVetTime(leaveTs * 1000)}` : ""}`;
          items.push(makeActivityItem(joinTs, "sessions", who, text, `session-${r.id}`));
        }
      }

      if (want("deaths") || (kind === "pvp")) {
        const params: (string | number)[] = [fromSec, toSec];
        let sql = `SELECT id, ts, victim, message, killer_player, weapon FROM deaths WHERE ts >= ? AND ts <= ?`;
        if (kind === "pvp") sql += " AND killer_player IS NOT NULL AND killer_player <> ''";
        if (player) {
          sql += " AND (victim = ? COLLATE NOCASE OR killer_player = ? COLLATE NOCASE)";
          params.push(player, player);
        }
        sql += " ORDER BY ts DESC LIMIT ?";
        params.push(PER_TABLE_CAP);
        for (const r of queryAll(db, sql, params)) {
          const ts = Number(r.ts ?? 0);
          const killer = typeof r.killer_player === "string" ? r.killer_player : null;
          if (kind === "pvp" && !killer) continue;
          const victim = String(r.victim ?? "");
          const message = String(r.message ?? "").trim();
          const text = message || `${victim}${killer ? ` fue eliminado por ${killer}` : " murió"}`;
          items.push(
            makeActivityItem(ts, kind === "pvp" ? "pvp" : "deaths", victim || killer || null, text, `death-${r.id}`),
          );
        }
      }

      if (want("chat")) {
        const params: (string | number)[] = [fromSec, toSec];
        let sql = `SELECT id, ts, player, message FROM chat WHERE ts >= ? AND ts <= ?`;
        if (player) {
          sql += " AND player = ? COLLATE NOCASE";
          params.push(player);
        }
        sql += " ORDER BY ts DESC LIMIT ?";
        params.push(PER_TABLE_CAP);
        for (const r of queryAll(db, sql, params)) {
          items.push(
            makeActivityItem(Number(r.ts ?? 0), "chat", String(r.player ?? ""), String(r.message ?? ""), `chat-${r.id}`),
          );
        }
      }

      if (want("advancements")) {
        const params: (string | number)[] = [fromSec, toSec];
        let sql = `SELECT id, ts, player, kind, advancement FROM advancements WHERE ts >= ? AND ts <= ?`;
        if (player) {
          sql += " AND player = ? COLLATE NOCASE";
          params.push(player);
        }
        sql += " ORDER BY ts DESC LIMIT ?";
        params.push(PER_TABLE_CAP);
        for (const r of queryAll(db, sql, params)) {
          const kindTxt = typeof r.kind === "string" && r.kind ? r.kind : "";
          items.push(
            makeActivityItem(
              Number(r.ts ?? 0),
              "advancements",
              String(r.player ?? ""),
              `${String(r.advancement ?? "")}${kindTxt ? ` (${kindTxt})` : ""}`,
              `adv-${r.id}`,
            ),
          );
        }
      }

      if (want("events")) {
        const params: (string | number)[] = [fromSec, toSec];
        let sql = `SELECT id, ts, type, player, detail FROM events WHERE ts >= ? AND ts <= ?`;
        if (player) {
          sql += " AND player = ? COLLATE NOCASE";
          params.push(player);
        }
        sql += " ORDER BY ts DESC LIMIT ?";
        params.push(PER_TABLE_CAP);
        for (const r of queryAll(db, sql, params)) {
          const type = String(r.type ?? "evento");
          const detail = typeof r.detail === "string" ? r.detail.trim() : "";
          const text = detail ? `${type} · ${detail}` : type;
          items.push(
            makeActivityItem(
              Number(r.ts ?? 0),
              "events",
              typeof r.player === "string" ? r.player : null,
              text,
              `event-${r.id}`,
            ),
          );
        }
      }

      // Búsqueda de texto (todas las palabras deben aparecer en texto o jugador)
      let filtered = items;
      if (tokens.length) {
        filtered = items.filter((it) => {
          const haystack = `${it.player ?? ""} ${it.text}`.toLowerCase();
          return tokens.every((t) => haystack.includes(t));
        });
      }
      filtered.sort((a, b) => b.ts - a.ts || a.key.localeCompare(b.key));

      return {
        ok: true,
        data: {
          kind,
          q: tokens.join(" "),
          total: filtered.length,
          limit,
          offset,
          items: filtered.slice(offset, offset + limit),
        },
      };
    });
  } catch {
    return { ok: false, error: "db_unavailable" };
  }
}

/* ============================================================ Meta conjunta */

export interface LogsMetaData {
  now: { epochMs: number; vet: string; vetInput: string };
  ledger: LedgerMeta;
  console: { available: boolean; files: ConsoleFileInfo[] };
  audit: AuditMeta;
}

export function getLogsMeta(): LogsMetaData {
  const nowMs = Date.now();
  const p = zonedPartsFromEpoch(nowMs, CARACAS_TZ);
  const files = listConsoleFiles();
  return {
    now: {
      epochMs: nowMs,
      vet: formatVetDateTime(nowMs),
      vetInput: `${p.year}-${pad2(p.month)}-${pad2(p.day)}T${pad2(p.hour)}:${pad2(p.minute)}`,
    },
    ledger: getLedgerMeta(),
    console: { available: files.length > 0, files },
    audit: getAuditMeta(),
  };
}
