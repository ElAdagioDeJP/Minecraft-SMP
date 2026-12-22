/* Contratos de datos compartidos entre API routes (servidor) y UI (cliente). */

export interface ServerStatus {
  online: boolean;
  players_online: number;
  max_players: number;
  player_names: string[];
  version: string;
  motd: string;
  ip: string;
  port: number;
  seed: string;
}

export interface PregenStatus {
  running: boolean;
  known?: boolean;
  processed?: number;
  percent?: number;
  eta?: string;
  rate?: number;
  total?: number;
}

export interface EndStatus {
  locked: boolean;
  unlocked: boolean;
  known: boolean;
  unlocked_at: number | null;
  hint?: string;
  now?: number;
}

export interface Totals {
  players: number;
  sessions: number;
  playtime_seconds: number;
  deaths: number;
  pvp_kills: number;
  chat_messages: number;
  advancements: number;
  online: number;
}

export interface WeeklyPlayer {
  name: string;
  seconds: number;
  hours: number;
  sessions: number;
  deaths: number;
  pvp_kills: number;
}

export interface Weekly {
  week_start_ts: number;
  players: WeeklyPlayer[];
}

export interface LeaderboardEntry {
  name: string;
  value: number;
}

export interface Leaderboards {
  playtime: LeaderboardEntry[];
  deaths: LeaderboardEntry[];
  pvp: LeaderboardEntry[];
  blocks: LeaderboardEntry[];
}

export interface DeathFeedEntry {
  ts: number;
  victim?: string;
  message: string;
  killer_player: string | null;
  killer_mob: string | null;
  weapon: string | null;
}

export interface PvpFeedEntry {
  ts: number;
  killer_player: string;
  victim: string;
  message: string;
  weapon: string | null;
}

export interface SessionFeedEntry {
  player: string;
  join_ts: number;
  leave_ts: number | null;
  seconds: number | null;
  open: number | boolean;
}

export interface AdvancementFeedEntry {
  ts: number;
  player: string;
  kind: string | null;
  advancement: string;
}

export interface RecentFeeds {
  deaths: DeathFeedEntry[];
  pvp: PvpFeedEntry[];
  sessions: SessionFeedEntry[];
  advancements: AdvancementFeedEntry[];
}

export interface Overview {
  now: number;
  server: ServerStatus;
  pregen: PregenStatus;
  end: EndStatus;
  totals: Totals;
  weekly: Weekly;
  leaderboards: Leaderboards;
  recent: RecentFeeds;
  invite_url: string;
}

export interface Stats4UsSummary {
  featured: Record<string, string | null> | null;
  blocks_mined: number | null;
  mob_kills: number | null;
  player_kills: number | null;
  deaths: number | null;
}

export interface PlayerSummary {
  name: string;
  online: boolean;
  first_seen_ts: number | null;
  last_seen_ts: number | null;
  last_left_ts: number | null;
  total_seconds: number;
  week_seconds: number;
  week_hours: number;
  sessions_count: number;
  deaths: number;
  pvp_kills: number;
  blocks_broken: number;
  blocks_placed: number;
  stats4us: Stats4UsSummary | null;
}

export interface PlayersResponse {
  now: number;
  week_start_ts: number;
  players: PlayerSummary[];
}

export interface PlayerSession {
  join_ts: number;
  leave_ts: number | null;
  seconds: number | null;
  open: number | boolean;
}

export interface PlayerDeath {
  ts: number;
  message: string;
  killer_player: string | null;
  killer_mob: string | null;
  weapon: string | null;
}

export interface PlayerKill {
  ts: number;
  victim: string;
  message: string;
  weapon: string | null;
}

export interface PlayerAdvancement {
  ts: number;
  kind: string | null;
  advancement: string;
}

export interface FeaturedStat {
  name: string;
  formatted?: string | null;
  raw?: string | number | null;
}

export interface TopMined {
  name: string;
  value: number;
  formatted?: string | null;
}

export interface Stats4UsDetail {
  uuid: string | null;
  featured_list: FeaturedStat[];
  top_mined: TopMined[];
  blocks_mined: number;
  stat_count: number;
}

export interface PlayerDetail extends Omit<PlayerSummary, "deaths"> {
  sessions: PlayerSession[];
  /* En el detalle, `deaths` es la lista de muertes (sobrescribe el contador del resumen, igual que en el Python original). */
  deaths: PlayerDeath[];
  kills: PlayerKill[];
  advancements: PlayerAdvancement[];
  stats4us_detail: Stats4UsDetail | null;
}

export interface PlayerResponse {
  now: number;
  player: PlayerDetail;
}

export interface HealthResponse {
  ok: boolean;
  ts: number;
}

export interface RequestsStatusResponse {
  enabled: boolean;
}

/* ---------- Reglas (rules.json v2.2) ---------- */

export interface RuleHighlight {
  icon?: string;
  title: string;
  text: string;
}

export interface RuleSection {
  id: string;
  icon?: string;
  title: string;
  rules: string[];
}

export interface PrankLevel {
  id: number;
  name: string;
  emblem?: string;
  tag?: string;
  color: string;
  limit?: string;
  desc?: string;
  warning?: string;
  allowed: string[];
  not_allowed: string[];
}

export interface PrankInfo {
  intro?: string;
  rules?: string[];
  levels: PrankLevel[];
}

export interface RankInfo {
  name: string;
  color?: string;
  tag?: string;
  req?: string;
  perks?: string[];
}

export interface WarningsInfo {
  max_valid?: number;
  text?: string;
  examples?: string[];
}

export interface EventInfo {
  name: string;
  when?: string;
  reward?: string;
}

export interface RulesData {
  version: string;
  updated?: string;
  scale_name?: string;
  tagline?: string;
  philosophy?: string;
  highlights?: RuleHighlight[];
  sections?: RuleSection[];
  pranks?: PrankInfo;
  ranks?: RankInfo[];
  warnings?: WarningsInfo;
  events?: EventInfo[];
}

/* ---------- Solicitudes (privadas del Staff) ---------- */

export type RequestStatus = "pending" | "accepted" | "rejected";

export interface ApplicationAnswers {
  [key: string]: unknown;
}

export interface Application {
  id: number;
  created_ts: number;
  name: string;
  mc_nick: string;
  discord: string;
  phone?: string | null;
  age?: string | null;
  country?: string | null;
  prank_level: number;
  answers: ApplicationAnswers | unknown[] | string;
  hours_week?: string | null;
  accept_rules?: number | boolean;
  status: RequestStatus;
  admin_notes?: string | null;
  reviewed_ts?: number | null;
}

export interface RequestsListResponse {
  applications: Application[];
  counts: { total: number; pending: number; accepted: number; rejected: number };
  now: number;
}

export interface RequestUpdateResponse {
  ok: true;
  application: Application | null;
}

export interface ApiError {
  error: string;
}

export interface ActivityResponse extends RecentFeeds {}

/* ---------- Registros del servidor (solo Staff): Ledger, consola y actividad ---------- */

export interface LedgerMetaPlayer {
  name: string;
  count: number;
  lastVet: string | null;
}

export interface LedgerMetaAction {
  id: string;
  label: string;
  count: number;
}

export interface LedgerMetaWorld {
  id: string;
  label: string;
}

export interface LedgerMeta {
  available: boolean;
  total: number;
  minVet: string | null;
  maxVet: string | null;
  players: LedgerMetaPlayer[];
  actions: LedgerMetaAction[];
  worlds: LedgerMetaWorld[];
}

export interface ConsoleFileInfo {
  name: string;
  sizeBytes: number;
  mtimeMs: number;
  mtimeVet: string;
  current: boolean;
  dateLabel: string | null;
}

export interface AuditMeta {
  available: boolean;
  counts: { sessions: number; deaths: number; pvp: number; chat: number; advancements: number; events: number };
  players: string[];
}

export interface LogsMetaResponse {
  now: { epochMs: number; vet: string; vetInput: string };
  ledger: LedgerMeta;
  console: { available: boolean; files: ConsoleFileInfo[] };
  audit: AuditMeta;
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

export interface LedgerSearchResponse {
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

export interface ConsoleLine {
  n: number;
  text: string;
}

export interface ConsoleSearchResponse {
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

export type ActivityKind = "sessions" | "deaths" | "pvp" | "chat" | "advancements" | "events";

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

export interface ActivityLogsResponse {
  kind: string;
  q: string;
  total: number;
  limit: number;
  offset: number;
  items: ActivityItem[];
}
