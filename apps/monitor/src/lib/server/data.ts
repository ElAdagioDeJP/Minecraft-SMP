import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { env } from "./env";
import {
  fileExists,
  ledgerBlocks,
  queryAll,
  queryCount,
  queryGet,
  withReadOnlyDb,
  type SqlRow,
} from "./db";
import { rconCommand } from "./rcon";
import type {
  AdvancementFeedEntry,
  DeathFeedEntry,
  EndStatus,
  FeaturedStat,
  LeaderboardEntry,
  Leaderboards,
  Overview,
  PlayerDetail,
  PlayerResponse,
  PlayerSummary,
  PlayersResponse,
  PregenStatus,
  PvpFeedEntry,
  RecentFeeds,
  RulesData,
  ServerStatus,
  SessionFeedEntry,
  Stats4UsDetail,
  Stats4UsSummary,
  TopMined,
  WeeklyPlayer,
} from "../types";

/**
 * Capa de datos del monitor. Replica la lógica del backend Python
 * original (app.py), con la salvedad de que las amonestaciones (warns)
 * son privadas del Staff y NO se exponen en ningún campo público.
 */

export const END_HINT =
  "La apertura del End será mediante una expedición especial organizada por la Administración después del 7 de enero. Los requisitos se revelan en su momento.";

export const END_DEFAULT: EndStatus = {
  locked: true,
  unlocked: false,
  known: false,
  unlocked_at: null,
};

const CARACAS_TZ = "America/Caracas";

// ------------------------------------------------------------------ caché

interface CacheEntry<T> {
  expiresAt: number;
  value?: T;
  hasValue: boolean;
  promise: Promise<T> | null;
}

const cacheStore = new Map<string, CacheEntry<unknown>>();

/**
 * Caché en memoria con TTL y deduplicación de peticiones en vuelo.
 * Si fn() rechaza, la entrada se descarta y el error se propaga
 * (las fn usadas aquí capturan sus propios errores y devuelven defaults).
 */
async function cached<T>(
  key: string,
  ttlMs: number,
  fn: () => Promise<T>,
): Promise<T> {
  const now = Date.now();
  let entry = cacheStore.get(key) as CacheEntry<T> | undefined;
  if (!entry) {
    entry = { expiresAt: 0, hasValue: false, promise: null };
    cacheStore.set(key, entry as CacheEntry<unknown>);
  }
  if (entry.promise) return entry.promise;
  if (entry.hasValue && now < entry.expiresAt) return entry.value as T;

  const promise = (async () => fn())().then(
    (value) => {
      entry!.value = value;
      entry!.hasValue = true;
      entry!.expiresAt = Date.now() + ttlMs;
      entry!.promise = null;
      return value;
    },
    (err) => {
      entry!.promise = null;
      entry!.hasValue = false;
      entry!.value = undefined;
      throw err;
    },
  );
  entry.promise = promise;
  return promise;
}

// ------------------------------------------------------- utilidades de tipos

function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

function toInt(value: unknown): number {
  if (typeof value === "bigint") return Number(value);
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? Math.trunc(n) : 0;
}

function toNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "bigint") return Number(value);
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function toStringOrNull(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  return String(value);
}

function toBool(value: unknown): boolean {
  if (value === true || value === 1 || value === "1" || value === "true") {
    return true;
  }
  return false;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function rawFloat(stats: Record<string, Record<string, unknown>>, key: string): number {
  const v = stats[key]?.raw;
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

// ------------------------------------------------------------ semana (TZ)

function zonedParts(tz: string, utcMs: number): Record<string, number> {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(utcMs));
  const out: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== "literal") out[p.type] = Number.parseInt(p.value, 10);
  }
  return out;
}

/** Epoch (s) de las 00:00 en `tz` del día indicado. */
function zonedMidnightEpoch(tz: string, year: number, month: number, day: number): number {
  const desiredLocalAsUtc = Date.UTC(year, month - 1, day, 0, 0, 0);
  let guessUtc = desiredLocalAsUtc;
  // Iteración: desplazar el instante hasta que sus componentes locales en
  // `tz` coincidan con el día deseado a las 00:00 (converge en 1-2 pasos).
  for (let i = 0; i < 4; i++) {
    const p = zonedParts(tz, guessUtc);
    const localAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    const diff = desiredLocalAsUtc - localAsUtc;
    if (diff === 0) break;
    guessUtc += diff;
  }
  return Math.floor(guessUtc / 1000);
}

/** Lunes 00:00 (America/Caracas) de la semana que contiene a `t` (epoch s). */
export function weekStartEpoch(t: number = nowSeconds()): number {
  try {
    const local = zonedParts(CARACAS_TZ, t * 1000);
    const ymdUtc = Date.UTC(local.year, local.month - 1, local.day);
    const dow = new Date(ymdUtc).getUTCDay(); // 0=domingo
    const daysSinceMonday = (dow + 6) % 7;
    const monday = new Date(ymdUtc - daysSinceMonday * 86400000);
    return zonedMidnightEpoch(
      CARACAS_TZ,
      monday.getUTCFullYear(),
      monday.getUTCMonth() + 1,
      monday.getUTCDate(),
    );
  } catch {
    // Fallback simple: lunes UTC 00:00.
    const d = new Date(t * 1000);
    const dow = d.getUTCDay();
    const midnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    return Math.floor((midnight - ((dow + 6) % 7) * 86400000) / 1000);
  }
}

// ------------------------------------------------------------------- RCON

async function fetchServerStatus(): Promise<ServerStatus> {
  const out = await rconCommand("list");
  const online = out !== null;
  let names: string[] = [];
  let maxPlayers = 20;
  if (out) {
    const m = out.match(/There are (\d+) of a max of (\d+) players online:?(.*)/);
    if (m) {
      maxPlayers = Number.parseInt(m[2], 10) || 20;
      names = m[3]
        .trim()
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);
    }
  }
  return {
    online,
    players_online: names.length,
    max_players: maxPlayers,
    player_names: names,
    version: env.SERVER_VERSION,
    motd: env.MOTD,
    ip: env.SERVER_IP,
    port: env.SERVER_PORT,
    seed: env.SEED,
  };
}

export async function serverStatus(): Promise<ServerStatus> {
  return cached("server", 5000, fetchServerStatus);
}

async function fetchPregenStatus(): Promise<PregenStatus> {
  const out = await rconCommand("chunky progress");
  if (out === null) {
    return { running: false, known: false };
  }
  const m = out.match(
    /Processed: (\d+) chunks \(([\d.]+)%\), ETA: ([\d:]+), Rate: ([\d.,]+) cps/,
  );
  if (m && out.includes("Task running")) {
    return {
      running: true,
      known: true,
      processed: Number.parseInt(m[1], 10),
      percent: Number.parseFloat(m[2]),
      eta: m[3],
      rate: Number(m[4].replaceAll(",", ".")),
      total: env.PREGEN_TOTAL_CHUNKS,
    };
  }
  return { running: false, known: true };
}

export async function pregenStatus(): Promise<PregenStatus> {
  return cached("pregen", 15000, fetchPregenStatus);
}

async function fetchEndStatus(): Promise<EndStatus> {
  const out = await rconCommand("scoreboard players get #end_unlocked ec_data");
  let known = false;
  let unlocked = false;
  if (out) {
    const m = out.match(/has (\d+)/);
    if (m) {
      known = true;
      unlocked = Number.parseInt(m[1], 10) >= 1;
    }
  }
  let unlockedAt: number | null = null;
  try {
    const raw = fs.readFileSync(env.END_STATE_FILE, "utf-8");
    const st = asRecord(JSON.parse(raw));
    if (st) {
      if (!known) {
        unlocked = Boolean(st.unlocked);
        known = true;
      }
      if (unlocked) {
        unlockedAt = toNumberOrNull(st.unlocked_at);
      }
    }
  } catch {
    // Sin archivo de estado: se conserva lo que diga (o no) RCON.
  }
  return {
    locked: !unlocked,
    unlocked,
    known,
    unlocked_at: unlocked ? unlockedAt : null,
  };
}

export async function endStatus(): Promise<EndStatus> {
  return cached("end", 10000, fetchEndStatus);
}

// --------------------------------------------------------------- Stats4Us

interface Stats4UsEntry {
  uuid: string | null;
  name: string | null;
  online: unknown;
  featured: Record<string, string | null>;
  featured_list: FeaturedStat[];
  play_ticks: number;
  deaths: number;
  mob_kills: number;
  player_kills: number;
  blocks_mined: number;
  top_mined: TopMined[];
  stat_count: number;
}

export type Stats4UsMap = Record<string, Stats4UsEntry>;

async function fetchStats4UsRaw(): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(env.STATS4US_URL, {
      headers: { "User-Agent": "venecoland-monitor/1.0" },
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as unknown;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function buildStats4UsMap(raw: unknown): Stats4UsMap {
  const res: Stats4UsMap = {};
  const root = asRecord(raw);
  if (!root) return res;

  for (const plRaw of asArray(root.players)) {
    const pl = asRecord(plRaw);
    if (!pl) continue;

    const stats: Record<string, Record<string, unknown>> = {};
    for (const stRaw of asArray(pl.stats)) {
      const st = asRecord(stRaw);
      const key = st?.key;
      if (st && typeof key === "string" && key) {
        stats[key] = st;
      }
    }

    const featured: Record<string, string | null> = {};
    for (const fRaw of asArray(pl.featured)) {
      const f = asRecord(fRaw);
      if (f && typeof f.name === "string" && f.name) {
        const formatted = f.formatted;
        featured[f.name] =
          typeof formatted === "string"
            ? formatted
            : formatted === null || formatted === undefined
              ? null
              : String(formatted);
      }
    }

    let mined = 0;
    const topMined: TopMined[] = [];
    for (const [key, st] of Object.entries(stats)) {
      if (key.startsWith("minecraft:mined|")) {
        const v = Math.trunc(Number(st.raw ?? 0) || 0);
        mined += v;
        if (v > 0) {
          const stName = st.name;
          const name =
            typeof stName === "string" && stName
              ? stName
              : key.slice(key.lastIndexOf("|") + 1);
          const formatted = st.formatted;
          topMined.push({
            name,
            value: v,
            formatted:
              typeof formatted === "string"
                ? formatted
                : formatted === null || formatted === undefined
                  ? null
                  : String(formatted),
          });
        }
      }
    }
    topMined.sort((a, b) => b.value - a.value);

    const key = String(pl.name ?? "").toLowerCase();
    res[key] = {
      uuid: toStringOrNull(pl.uuid),
      name: toStringOrNull(pl.name),
      online: pl.online ?? null,
      featured,
      featured_list: asArray(pl.featured).filter(
        (f): f is FeaturedStat => asRecord(f) !== null,
      ) as FeaturedStat[],
      play_ticks: rawFloat(stats, "minecraft:custom|minecraft:play_time"),
      deaths: rawFloat(stats, "minecraft:custom|minecraft:deaths"),
      mob_kills: rawFloat(stats, "minecraft:custom|minecraft:mob_kills"),
      player_kills: rawFloat(stats, "minecraft:custom|minecraft:player_kills"),
      blocks_mined: mined,
      top_mined: topMined.slice(0, 10),
      stat_count: Object.keys(stats).length,
    };
  }
  return res;
}

export async function stats4usMap(): Promise<Stats4UsMap> {
  const raw = await cached("s4u", 30000, fetchStats4UsRaw);
  return buildStats4UsMap(raw);
}

function stats4usSummary(entry: Stats4UsEntry | undefined): Stats4UsSummary | null {
  if (!entry) return null;
  return {
    featured: entry.featured,
    blocks_mined: entry.blocks_mined,
    mob_kills: entry.mob_kills,
    player_kills: entry.player_kills,
    deaths: entry.deaths,
  };
}

async function cachedLedgerBlocks(): Promise<Record<string, { broken: number; placed: number }>> {
  return cached("ledger_blocks", 30000, async () => ledgerBlocks());
}

// ---------------------------------------------------------------- jugadores

export interface BuildPlayersResult {
  players: PlayerSummary[];
  weekStartTs: number;
}

export async function buildPlayers(
  nowSec: number = nowSeconds(),
): Promise<BuildPlayersResult> {
  const weekStartTs = weekStartEpoch(nowSec);
  const s4u = await stats4usMap();
  const led = await cachedLedgerBlocks();
  const players: PlayerSummary[] = [];

  if (!fileExists(env.AUDIT_DB)) {
    return { players, weekStartTs };
  }

  try {
    withReadOnlyDb(env.AUDIT_DB, (c) => {
      let prows: SqlRow[] = [];
      try {
        prows = queryAll(c, "SELECT * FROM players ORDER BY name");
      } catch {
        prows = [];
      }

      for (const p of prows) {
        const nameRaw = p.name;
        if (nameRaw === null || nameRaw === undefined || String(nameRaw) === "") {
          continue;
        }
        const name = String(nameRaw);

        let total = 0;
        let sessionsCount = 0;
        let weekSeconds = 0;
        let deaths = 0;
        let pvpKills = 0;
        try {
          total = toInt(p.total_seconds);
          const openRows = queryAll(c, "SELECT join_ts FROM sessions WHERE player = ? AND open = 1", [name]);
          for (const r of openRows) {
            total += Math.max(0, nowSec - toInt(r.join_ts));
          }
          sessionsCount = queryCount(c, "SELECT COUNT(*) AS c FROM sessions WHERE player = ?", [name]);
          weekSeconds = 0;
          const weekRows = queryAll(
            c,
            "SELECT join_ts, leave_ts, open FROM sessions WHERE player = ? AND (leave_ts IS NULL OR leave_ts > ?)",
            [name, weekStartTs],
          );
          for (const r of weekRows) {
            const start = Math.max(toInt(r.join_ts), weekStartTs);
            const end = toBool(r.open) ? nowSec : toNumberOrNull(r.leave_ts);
            if (end !== null && end > start) {
              weekSeconds += end - start;
            }
          }
          deaths = queryCount(c, "SELECT COUNT(*) AS c FROM deaths WHERE victim = ?", [name]);
          pvpKills = queryCount(c, "SELECT COUNT(*) AS c FROM deaths WHERE killer_player = ?", [name]);
        } catch {
          total = 0;
          sessionsCount = 0;
          weekSeconds = 0;
          deaths = 0;
          pvpKills = 0;
        }

        const lb = led[name.toLowerCase()] ?? { broken: 0, placed: 0 };
        players.push({
          name,
          online: toBool(p.online),
          first_seen_ts: toNumberOrNull(p.first_seen_ts),
          last_seen_ts: toNumberOrNull(p.last_seen_ts),
          last_left_ts: toNumberOrNull(p.last_left_ts),
          total_seconds: total,
          week_seconds: weekSeconds,
          week_hours: Math.round((weekSeconds / 3600) * 100) / 100,
          sessions_count: sessionsCount,
          deaths,
          pvp_kills: pvpKills,
          blocks_broken: lb.broken,
          blocks_placed: lb.placed,
          stats4us: stats4usSummary(s4u[name.toLowerCase()]),
        });
      }
    });
  } catch {
    // Sin BD de auditoría accesible: lista vacía (nunca crashear).
    return { players: [], weekStartTs };
  }

  return { players, weekStartTs };
}

export async function playersResponse(
  nowSec: number = nowSeconds(),
): Promise<PlayersResponse> {
  const { players, weekStartTs } = await buildPlayers(nowSec);
  const sorted = [...players].sort((a, b) => {
    if (b.total_seconds !== a.total_seconds) return b.total_seconds - a.total_seconds;
    return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
  });
  return { now: nowSeconds(), week_start_ts: weekStartTs, players: sorted };
}

// ------------------------------------------------------------------- feeds

function queryRecentFeedsWithDb(db: Parameters<typeof queryAll>[0], limit: number): RecentFeeds {
  const out: RecentFeeds = { deaths: [], pvp: [], sessions: [], advancements: [] };

  try {
    out.deaths = queryAll(
      db,
      "SELECT ts, victim, message, killer_player, killer_mob, weapon FROM deaths ORDER BY ts DESC LIMIT ?",
      [limit],
    ).map((r): DeathFeedEntry => ({
      ts: toInt(r.ts),
      victim: toStringOrNull(r.victim) ?? undefined,
      message: r.message === null || r.message === undefined ? "" : String(r.message),
      killer_player: toStringOrNull(r.killer_player),
      killer_mob: toStringOrNull(r.killer_mob),
      weapon: toStringOrNull(r.weapon),
    }));
  } catch {
    out.deaths = [];
  }

  try {
    out.pvp = queryAll(
      db,
      "SELECT ts, killer_player, victim, message, weapon FROM deaths WHERE killer_player IS NOT NULL ORDER BY ts DESC LIMIT ?",
      [limit],
    ).map((r): PvpFeedEntry => ({
      ts: toInt(r.ts),
      killer_player: toStringOrNull(r.killer_player) ?? "",
      victim: toStringOrNull(r.victim) ?? "",
      message: r.message === null || r.message === undefined ? "" : String(r.message),
      weapon: toStringOrNull(r.weapon),
    }));
  } catch {
    out.pvp = [];
  }

  try {
    out.sessions = queryAll(
      db,
      "SELECT player, join_ts, leave_ts, seconds, open FROM sessions ORDER BY join_ts DESC LIMIT ?",
      [limit],
    ).map((r): SessionFeedEntry => ({
      player: toStringOrNull(r.player) ?? "",
      join_ts: toInt(r.join_ts),
      leave_ts: toNumberOrNull(r.leave_ts),
      seconds: toNumberOrNull(r.seconds),
      open: r.open === null || r.open === undefined ? 0 : (r.open as number | boolean),
    }));
  } catch {
    out.sessions = [];
  }

  try {
    out.advancements = queryAll(
      db,
      "SELECT ts, player, kind, advancement FROM advancements ORDER BY id DESC LIMIT ?",
      [limit],
    ).map((r): AdvancementFeedEntry => ({
      ts: toInt(r.ts),
      player: toStringOrNull(r.player) ?? "",
      kind: toStringOrNull(r.kind),
      advancement: toStringOrNull(r.advancement) ?? "",
    }));
  } catch {
    try {
      out.advancements = queryAll(
        db,
        "SELECT ts, player, kind, advancement FROM advancements ORDER BY ts DESC LIMIT ?",
        [limit],
      ).map((r): AdvancementFeedEntry => ({
        ts: toInt(r.ts),
        player: toStringOrNull(r.player) ?? "",
        kind: toStringOrNull(r.kind),
        advancement: toStringOrNull(r.advancement) ?? "",
      }));
    } catch {
      out.advancements = [];
    }
  }

  return out;
}

export function recentFeeds(limit = 8): RecentFeeds {
  const empty: RecentFeeds = { deaths: [], pvp: [], sessions: [], advancements: [] };
  if (!fileExists(env.AUDIT_DB)) return empty;
  try {
    return withReadOnlyDb(env.AUDIT_DB, (db) => queryRecentFeedsWithDb(db, limit));
  } catch {
    return empty;
  }
}

// ----------------------------------------------------------------- overview

function leaderboard(
  players: PlayerSummary[],
  pick: (p: PlayerSummary) => number,
): LeaderboardEntry[] {
  return [...players]
    .sort((a, b) => pick(b) - pick(a))
    .filter((p) => pick(p) > 0)
    .slice(0, 10)
    .map((p) => ({ name: p.name, value: pick(p) }));
}

export async function overview(nowSec: number = nowSeconds()): Promise<Overview> {
  const server = await serverStatus().catch(() => ({
    online: false,
    players_online: 0,
    max_players: 20,
    player_names: [] as string[],
    version: env.SERVER_VERSION,
    motd: env.MOTD,
    ip: env.SERVER_IP,
    port: env.SERVER_PORT,
    seed: env.SEED,
  }));
  const pregen = await pregenStatus().catch(() => ({ running: false, known: false }) as PregenStatus);
  const end = { ...(await endStatus().catch(() => ({ ...END_DEFAULT }))) };

  const { players, weekStartTs } = await buildPlayers(nowSec);

  const totals: Overview["totals"] = {
    players: players.length,
    sessions: 0,
    playtime_seconds: players.reduce((acc, p) => acc + p.total_seconds, 0),
    deaths: 0,
    pvp_kills: 0,
    chat_messages: 0,
    advancements: 0,
    online: server.players_online,
  };

  let recent: RecentFeeds = { deaths: [], pvp: [], sessions: [], advancements: [] };
  if (fileExists(env.AUDIT_DB)) {
    try {
      withReadOnlyDb(env.AUDIT_DB, (c) => {
        const tryCount = (sql: string): number => {
          try {
            return queryCount(c, sql);
          } catch {
            return 0;
          }
        };
        totals.sessions = tryCount("SELECT COUNT(*) AS c FROM sessions");
        totals.deaths = tryCount("SELECT COUNT(*) AS c FROM deaths");
        totals.pvp_kills = tryCount(
          "SELECT COUNT(*) AS c FROM deaths WHERE killer_player IS NOT NULL",
        );
        totals.chat_messages = tryCount("SELECT COUNT(*) AS c FROM chat");
        totals.advancements = tryCount("SELECT COUNT(*) AS c FROM advancements");
        recent = queryRecentFeedsWithDb(c, 8);
      });
    } catch {
      // Totales parciales / feeds vacíos.
    }
  }

  const weekly: WeeklyPlayer[] = [...players]
    .sort((a, b) => b.week_seconds - a.week_seconds)
    .map((p) => ({
      name: p.name,
      seconds: p.week_seconds,
      hours: p.week_hours,
      sessions: p.sessions_count,
      deaths: p.deaths,
      pvp_kills: p.pvp_kills,
    }));

  const leaderboards: Leaderboards = {
    playtime: leaderboard(players, (p) => p.total_seconds),
    deaths: leaderboard(players, (p) => p.deaths),
    pvp: leaderboard(players, (p) => p.pvp_kills),
    blocks: leaderboard(players, (p) => p.blocks_broken),
  };

  return {
    now: nowSeconds(),
    server,
    pregen,
    end,
    totals,
    weekly: { week_start_ts: weekStartTs, players: weekly },
    leaderboards,
    recent,
    invite_url: env.INVITE_URL,
  };
}

// ------------------------------------------------------------- player detalle

export async function playerDetail(
  name: string,
  nowSec: number = nowSeconds(),
): Promise<PlayerResponse | null> {
  const queried = decodeURIComponentSafe(name)?.trim() ?? "";
  if (!queried) return null;

  const { players } = await buildPlayers(nowSec);
  const target = players.find((p) => p.name.toLowerCase() === queried.toLowerCase());
  if (!target) return null;

  const detail: PlayerDetail = {
    ...target,
    sessions: [],
    deaths: [],
    kills: [],
    advancements: [],
    stats4us_detail: null,
  };

  if (fileExists(env.AUDIT_DB)) {
    try {
      withReadOnlyDb(env.AUDIT_DB, (c) => {
        try {
          try {
            detail.sessions = queryAll(
              c,
              "SELECT join_ts, leave_ts, seconds, open FROM sessions WHERE player = ? ORDER BY id DESC LIMIT 12",
              [target.name],
            ).map((r) => ({
              join_ts: toInt(r.join_ts),
              leave_ts: toNumberOrNull(r.leave_ts),
              seconds: toNumberOrNull(r.seconds),
              open: r.open === null || r.open === undefined ? 0 : (r.open as number | boolean),
            }));
          } catch {
            detail.sessions = queryAll(
              c,
              "SELECT join_ts, leave_ts, seconds, open FROM sessions WHERE player = ? ORDER BY join_ts DESC LIMIT 12",
              [target.name],
            ).map((r) => ({
              join_ts: toInt(r.join_ts),
              leave_ts: toNumberOrNull(r.leave_ts),
              seconds: toNumberOrNull(r.seconds),
              open: r.open === null || r.open === undefined ? 0 : (r.open as number | boolean),
            }));
          }
        } catch {
          detail.sessions = [];
        }

        try {
          detail.deaths = queryAll(
            c,
            "SELECT ts, message, killer_player, killer_mob, weapon FROM deaths WHERE victim = ? ORDER BY ts DESC LIMIT 12",
            [target.name],
          ).map((r) => ({
            ts: toInt(r.ts),
            message: r.message === null || r.message === undefined ? "" : String(r.message),
            killer_player: toStringOrNull(r.killer_player),
            killer_mob: toStringOrNull(r.killer_mob),
            weapon: toStringOrNull(r.weapon),
          }));
        } catch {
          detail.deaths = [];
        }

        try {
          detail.kills = queryAll(
            c,
            "SELECT ts, victim, message, weapon FROM deaths WHERE killer_player = ? ORDER BY ts DESC LIMIT 12",
            [target.name],
          ).map((r) => ({
            ts: toInt(r.ts),
            victim: toStringOrNull(r.victim) ?? "",
            message: r.message === null || r.message === undefined ? "" : String(r.message),
            weapon: toStringOrNull(r.weapon),
          }));
        } catch {
          detail.kills = [];
        }

        try {
          try {
            detail.advancements = queryAll(
              c,
              "SELECT ts, kind, advancement FROM advancements WHERE player = ? ORDER BY id DESC LIMIT 12",
              [target.name],
            ).map((r) => ({
              ts: toInt(r.ts),
              kind: toStringOrNull(r.kind),
              advancement: toStringOrNull(r.advancement) ?? "",
            }));
          } catch {
            detail.advancements = queryAll(
              c,
              "SELECT ts, kind, advancement FROM advancements WHERE player = ? ORDER BY ts DESC LIMIT 12",
              [target.name],
            ).map((r) => ({
              ts: toInt(r.ts),
              kind: toStringOrNull(r.kind),
              advancement: toStringOrNull(r.advancement) ?? "",
            }));
          }
        } catch {
          detail.advancements = [];
        }
      });
    } catch {
      // Detalle parcial con el resumen ya construido.
    }
  }

  const s4 = (await stats4usMap())[target.name.toLowerCase()];
  if (s4) {
    const detailStats: Stats4UsDetail = {
      uuid: s4.uuid,
      featured_list: s4.featured_list,
      top_mined: s4.top_mined,
      blocks_mined: s4.blocks_mined,
      stat_count: s4.stat_count,
    };
    detail.stats4us_detail = detailStats;
  }

  return { now: nowSeconds(), player: detail };
}

function decodeURIComponentSafe(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

// ------------------------------------------------------------------- reglas

function fixtureRulesCandidates(): string[] {
  const candidates: string[] = [];
  const seen = new Set<string>();
  const push = (p: string) => {
    const resolved = path.resolve(p);
    if (!seen.has(resolved)) {
      seen.add(resolved);
      candidates.push(resolved);
    }
  };
  push(path.join(process.cwd(), "fixtures", "rules.json"));
  try {
    const here = path.dirname(fileURLToPath(import.meta.url));
    // src/lib/server -> src/lib -> src -> raíz de la app
    push(path.resolve(here, "../../../fixtures/rules.json"));
    // Compatibilidad: ruta relativa corta mencionada en el encargo.
    push(path.resolve(here, "../../fixtures/rules.json"));
  } catch {
    // Sin import.meta.url utilizable: vale process.cwd().
  }
  return candidates;
}

function parseRulesObject(text: string): RulesData {
  const parsed = JSON.parse(text) as unknown;
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("rules file is not a JSON object");
  }
  return parsed as RulesData;
}

/**
 * Lee RULES_FILE; si falta o es inválido, usa el fixture del repo
 * (fixtures/rules.json) como fallback para desarrollo local.
 * Si tampoco carga, devuelve { error } (como el backend original).
 */
export function loadRules(): RulesData | { error: string } {
  let lastError: unknown = null;

  try {
    const text = fs.readFileSync(env.RULES_FILE, "utf-8");
    return parseRulesObject(text);
  } catch (err) {
    lastError = err;
  }

  for (const candidate of fixtureRulesCandidates()) {
    try {
      const text = fs.readFileSync(candidate, "utf-8");
      return parseRulesObject(text);
    } catch (err) {
      lastError = err;
    }
  }

  const message =
    lastError instanceof Error ? lastError.message : "rules unavailable";
  return { error: message || "rules unavailable" };
}

// Alias en estilo get* para las rutas.
export const getOverview = overview;
export const getPlayers = playersResponse;
export const getPlayerDetail = playerDetail;
export const getRecentFeeds = recentFeeds;
export const getServerStatus = serverStatus;
export const getPregenStatus = pregenStatus;
export const getEndStatus = endStatus;
