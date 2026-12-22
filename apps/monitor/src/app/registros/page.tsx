"use client";

import {
  Activity,
  Boxes,
  ChevronUp,
  FileText,
  RefreshCw,
  RotateCcw,
  ScrollText,
  Search,
  Terminal,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { AlertBox, Badge, EmptyState, Skeleton, TabPanel, TabsList } from "@/components/ui";
import {
  ApiError,
  fetchActivityLogs,
  fetchConsoleLogs,
  getLogsMeta,
  searchLedgerLogs,
  type ActivityLogsPayload,
  type LedgerSearchPayload,
} from "@/lib/api-client";
import { fmtNum } from "@/lib/format";
import type {
  ActivityItem,
  ActivityKind,
  ActivityLogsResponse,
  ConsoleSearchResponse,
  LedgerActionRow,
  LedgerSearchResponse,
  LedgerSummaryRow,
  LogsMetaResponse,
} from "@/lib/types";

/* ============================================================ utilidades */

function errText(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return "No se pudo completar la consulta. Inténtalo de nuevo.";
}

function vetInputFromMs(ms: number): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Caracas",
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(ms));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

function sizeText(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function Highlighted({ text, q }: { text: string; q: string }) {
  const tokens = Array.from(new Set(q.trim().toLowerCase().split(/\s+/).filter(Boolean)));
  if (!tokens.length) return <>{text}</>;
  const re = new RegExp(`(${tokens.map(escapeRegExp).join("|")})`, "gi");
  const parts = text.split(re);
  const tokenSet = new Set(tokens);
  return (
    <>
      {parts.map((part, index) =>
        part && tokenSet.has(part.toLowerCase()) ? (
          <mark key={index} className="rounded-sm bg-amber-400/30 px-0.5 text-amber-100">
            {part}
          </mark>
        ) : (
          <span key={index}>{part}</span>
        ),
      )}
    </>
  );
}

const ACTION_BADGE: Record<string, "red" | "green" | "gold" | "stone"> = {
  "item-remove": "red",
  "block-break": "red",
  "entity-kill": "red",
  "item-insert": "green",
  "block-place": "green",
  "item-pick-up": "gold",
  "item-drop": "gold",
  "block-change": "stone",
  "entity-change": "stone",
  "entity-mount": "stone",
  "entity-dismount": "stone",
};

/* ============================================================ pestaña Ledger */

interface LedgerDraft {
  from: string;
  to: string;
  player: string;
  action: string;
  object: string;
  world: string;
  order: "desc" | "asc";
}

const EMPTY_DRAFT: LedgerDraft = { from: "", to: "", player: "", action: "", object: "", world: "", order: "desc" };
const LEDGER_PAGE = 100;

function ledgerActions(draftAction: string): string[] {
  if (!draftAction) return [];
  if (draftAction === "containers") return ["item-remove", "item-insert"];
  if (draftAction === "blocks") return ["block-break", "block-place", "block-change"];
  return [draftAction];
}

function buildLedgerPayload(draft: LedgerDraft, offset: number): LedgerSearchPayload {
  return {
    from: draft.from || null,
    to: draft.to || null,
    player: draft.player || null,
    actions: ledgerActions(draft.action),
    object: draft.object.trim() || null,
    world: draft.world || null,
    order: draft.order,
    limit: LEDGER_PAGE,
    offset,
  };
}

function LedgerTab({ meta }: { meta: LogsMetaResponse }) {
  const [draft, setDraft] = useState<LedgerDraft>(EMPTY_DRAFT);
  const [result, setResult] = useState<LedgerSearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reqSeq = useRef(0);
  const started = useRef(false);
  const appliedRef = useRef<LedgerDraft>(EMPTY_DRAFT);

  const runSearch = useCallback(async (d: LedgerDraft, offset = 0, append = false) => {
    const seq = ++reqSeq.current;
    setError(null);
    if (!append) appliedRef.current = d;
    if (append) setLoadingMore(true);
    else setLoading(true);
    try {
      const res = await searchLedgerLogs(buildLedgerPayload(d, offset));
      if (seq !== reqSeq.current) return;
      setResult((prev) => {
        if (!append || !prev || offset === 0) return res;
        return { ...res, actions: [...prev.actions, ...res.actions] };
      });
    } catch (err) {
      if (seq !== reqSeq.current) return;
      setError(errText(err));
    } finally {
      if (seq === reqSeq.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, []);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (meta.ledger.available) void runSearch(EMPTY_DRAFT, 0, false);
  }, [meta.ledger.available, runSearch]);

  const setField = <K extends keyof LedgerDraft>(key: K, value: LedgerDraft[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void runSearch(draft, 0, false);
  };

  const applyPreset = (hours: number | null) => {
    let next: LedgerDraft;
    if (hours === null) {
      next = { ...draft, from: "", to: "" };
    } else {
      const now = Date.now();
      next = { ...draft, from: vetInputFromMs(now - hours * 3_600_000), to: vetInputFromMs(now) };
    }
    setDraft(next);
    void runSearch(next, 0, false);
  };

  const clearAll = () => {
    setDraft(EMPTY_DRAFT);
    void runSearch(EMPTY_DRAFT, 0, false);
  };

  if (!meta.ledger.available) {
    return (
      <AlertBox variant="info" title="Ledger no está disponible">
        No se encontró la base de auditoría del mundo (<code>ledger.sqlite</code>). Cuando el servidor registre
        acciones aparecerán aquí.
      </AlertBox>
    );
  }

  const extraActions = meta.ledger.actions.filter(
    (a) => !["item-remove", "block-break", "item-insert", "block-place", "block-change", "entity-kill"].includes(a.id),
  );
  const knownIds = new Set(meta.ledger.actions.map((a) => a.id));

  return (
    <div className="grid gap-5">
      <div className="card-mc grid gap-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-silk flex items-center gap-2 text-lg font-bold text-white">
              <Boxes className="h-5 w-5 text-[#e4e4e7]" aria-hidden /> Bloques, cofres y entidades (Ledger)
            </h2>
            <p className="mt-1 text-sm leading-6 text-[#d4d4d8]">
              ¿Un robo? Elige el día y la franja horaria en <strong className="text-white">hora de Venezuela</strong>,
              pulsa Buscar y mira quién tiene «Sacó de contenedor» o «Rompió bloque».
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-mc-secondary h-8 px-3 text-xs" onClick={() => applyPreset(1)}>
              Última hora
            </button>
            <button type="button" className="btn-mc-secondary h-8 px-3 text-xs" onClick={() => applyPreset(24)}>
              Últimas 24 h
            </button>
            <button type="button" className="btn-mc-secondary h-8 px-3 text-xs" onClick={() => applyPreset(24 * 7)}>
              Últimos 7 días
            </button>
            <button type="button" className="btn-mc-secondary h-8 px-3 text-xs" onClick={() => applyPreset(null)}>
              Todo
            </button>
          </div>
        </div>

        <p className="text-xs leading-5 text-muted-foreground">
          {fmtNum(meta.ledger.total)} acciones registradas
          {meta.ledger.minVet && meta.ledger.maxVet ? (
            <>
              {" "}
              · desde el {meta.ledger.minVet} hasta el {meta.ledger.maxVet} (VET)
            </>
          ) : null}
          . Horas mostradas en VET (UTC−4); el registro guarda la hora del servidor y se convierte automáticamente.
        </p>

        <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Filtros de Ledger">
          <div>
            <label htmlFor="ledger-from" className="font-silk text-xs font-bold uppercase tracking-wide text-[#a1a1aa]">
              Desde (VET)
            </label>
            <input
              id="ledger-from"
              data-testid="ledger-from"
              type="datetime-local"
              className="input-mc mt-1.5"
              value={draft.from}
              onChange={(e) => setField("from", e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="ledger-to" className="font-silk text-xs font-bold uppercase tracking-wide text-[#a1a1aa]">
              Hasta (VET)
            </label>
            <input
              id="ledger-to"
              data-testid="ledger-to"
              type="datetime-local"
              className="input-mc mt-1.5"
              value={draft.to}
              onChange={(e) => setField("to", e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="ledger-player" className="font-silk text-xs font-bold uppercase tracking-wide text-[#a1a1aa]">
              Jugador
            </label>
            <select
              id="ledger-player"
              data-testid="ledger-player"
              className="select-mc mt-1.5"
              value={draft.player}
              onChange={(e) => setField("player", e.target.value)}
            >
              <option value="">Todos los jugadores</option>
              {meta.ledger.players.map((p) => (
                <option key={p.name} value={p.name}>
                  {p.name} ({fmtNum(p.count)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ledger-action" className="font-silk text-xs font-bold uppercase tracking-wide text-[#a1a1aa]">
              Acción
            </label>
            <select
              id="ledger-action"
              data-testid="ledger-action"
              className="select-mc mt-1.5"
              value={draft.action}
              onChange={(e) => setField("action", e.target.value)}
            >
              <option value="">Todas las acciones</option>
              <option value="containers">Cofres y contenedores (sacó / guardó)</option>
              <option value="blocks">Bloques (rompió / colocó / cambió)</option>
              <option value="item-remove">Solo sacó de contenedor (robo)</option>
              <option value="block-break">Solo rompió bloque</option>
              <option value="entity-kill">Solo mató entidad</option>
              {extraActions.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label} ({fmtNum(a.count)})
                </option>
              ))}
              {knownIds.has("item-insert") ? <option value="item-insert">Solo guardó en contenedor</option> : null}
              {knownIds.has("block-place") ? <option value="block-place">Solo colocó bloque</option> : null}
              {knownIds.has("block-change") ? <option value="block-change">Solo cambió bloque</option> : null}
            </select>
          </div>
          <div>
            <label htmlFor="ledger-object" className="font-silk text-xs font-bold uppercase tracking-wide text-[#a1a1aa]">
              Objeto o bloque
            </label>
            <input
              id="ledger-object"
              data-testid="ledger-object"
              type="text"
              className="input-mc mt-1.5"
              placeholder="Ej. diamond, chest, shulker…"
              maxLength={80}
              value={draft.object}
              onChange={(e) => setField("object", e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="ledger-world" className="font-silk text-xs font-bold uppercase tracking-wide text-[#a1a1aa]">
              Mundo
            </label>
            <select
              id="ledger-world"
              data-testid="ledger-world"
              className="select-mc mt-1.5"
              value={draft.world}
              onChange={(e) => setField("world", e.target.value)}
            >
              <option value="">Todos los mundos</option>
              {meta.ledger.worlds.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ledger-order" className="font-silk text-xs font-bold uppercase tracking-wide text-[#a1a1aa]">
              Orden
            </label>
            <select
              id="ledger-order"
              data-testid="ledger-order"
              className="select-mc mt-1.5"
              value={draft.order}
              onChange={(e) => setField("order", e.target.value === "asc" ? "asc" : "desc")}
            >
              <option value="desc">Más recientes primero</option>
              <option value="asc">Más antiguos primero</option>
            </select>
          </div>
          <div className="flex items-end gap-2">
            <button type="submit" data-testid="ledger-search" className="btn-mc flex-1" disabled={loading}>
              <Search className="h-4 w-4" aria-hidden /> {loading ? "Buscando…" : "Buscar"}
            </button>
            <button type="button" data-testid="ledger-clear" className="btn-mc-outline" onClick={clearAll} disabled={loading}>
              <RotateCcw className="h-4 w-4" aria-hidden /> Limpiar
            </button>
          </div>
        </form>
      </div>

      {error ? (
        <AlertBox testId="ledger-error" title="No se pudo consultar Ledger">
          <p>{error}</p>
        </AlertBox>
      ) : null}

      {loading && !result ? (
        <div className="grid gap-3" aria-busy="true">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      ) : null}

      {result ? (
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#d4d4d8]" data-testid="ledger-count">
            <Badge variant="stone">{fmtNum(result.total)} acciones</Badge>
            <Badge variant="dark">{fmtNum(result.summary.length)} jugadores</Badge>
            {result.fromVet || result.toVet ? (
              <span className="text-muted-foreground">
                Rango: {result.fromVet ?? "inicio"} → {result.toVet ?? "ahora"} (VET)
              </span>
            ) : (
              <span className="text-muted-foreground">Sin límite de fechas (todo el registro)</span>
            )}
            {loading ? <span className="text-muted-foreground">Actualizando…</span> : null}
          </div>

          {result.summary.length ? <LedgerSummary summary={result.summary} /> : null}

          {result.actions.length ? (
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="overflow-x-auto">
                <table className="table-mc w-full min-w-[720px] text-sm" data-testid="ledger-table">
                  <thead>
                    <tr>
                      <th scope="col">Hora (VET)</th>
                      <th scope="col">Jugador</th>
                      <th scope="col">Acción</th>
                      <th scope="col">Objeto / bloque</th>
                      <th scope="col">Lugar</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.actions.map((row) => (
                      <LedgerRow key={row.id} row={row} />
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <EmptyState title="Sin acciones en ese rango">
              Prueba ampliando las fechas (o pulsa «Todo») y revisa que el jugador, la acción o el objeto no filtren de más.
            </EmptyState>
          )}

          {result.actions.length ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                Mostrando {fmtNum(result.actions.length)} de {fmtNum(result.total)} acciones
              </p>
              {result.actions.length < result.total ? (
                <button
                  type="button"
                  data-testid="ledger-more"
                  className="btn-mc-outline"
                  disabled={loadingMore}
                  onClick={() => void runSearch(appliedRef.current, result.actions.length, true)}
                >
                  {loadingMore ? "Cargando…" : "Cargar más"}
                </button>
              ) : null}
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function LedgerSummary({ summary }: { summary: LedgerSummaryRow[] }) {
  return (
    <section className="card-mc p-4 sm:p-5" data-testid="ledger-summary">
      <h2 className="font-silk text-base font-bold text-white">Resumen por jugador en este filtro</h2>
      <p className="mt-1 text-sm leading-6 text-[#d4d4d8]">
        Las columnas <strong className="text-[#fca5a5]">Sacó</strong> y <strong className="text-[#fca5a5]">Rompió</strong>{" "}
        son las clave para identificar un robo; «Guardó» y «Colocó» ayudan a ver si escondió o repuso algo.
      </p>
      <div className="mt-3 overflow-x-auto">
        <table className="table-mc w-full min-w-[640px] text-sm">
          <thead>
            <tr>
              <th scope="col">Jugador</th>
              <th scope="col" className="text-right">Sacó</th>
              <th scope="col" className="text-right">Guardó</th>
              <th scope="col" className="text-right">Rompió</th>
              <th scope="col" className="text-right">Colocó</th>
              <th scope="col" className="text-right">Otros</th>
              <th scope="col" className="text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {summary.map((row) => {
              const otros = row.changes + row.picks + row.drops + row.entities;
              const name = row.player || "Sin jugador (mundo)";
              return (
                <tr key={row.player || "__none__"} data-testid="ledger-summary-row">
                  <td>
                    <span className={row.player ? "font-bold text-white" : "italic text-muted-foreground"}>{name}</span>
                    {row.lastVet ? <span className="block text-xs text-muted-foreground">Última: {row.lastVet}</span> : null}
                  </td>
                  <td className={`text-right font-mono ${row.removals ? "font-bold text-[#fca5a5]" : "text-muted-foreground"}`}>
                    {fmtNum(row.removals)}
                  </td>
                  <td className={`text-right font-mono ${row.inserts ? "text-[#86efac]" : "text-muted-foreground"}`}>
                    {fmtNum(row.inserts)}
                  </td>
                  <td className={`text-right font-mono ${row.breaks ? "font-bold text-[#fca5a5]" : "text-muted-foreground"}`}>
                    {fmtNum(row.breaks)}
                  </td>
                  <td className={`text-right font-mono ${row.places ? "text-[#86efac]" : "text-muted-foreground"}`}>
                    {fmtNum(row.places)}
                  </td>
                  <td className={`text-right font-mono ${otros ? "text-[#e4e4e7]" : "text-muted-foreground"}`}>
                    {fmtNum(otros)}
                  </td>
                  <td className="text-right font-mono font-bold text-white">{fmtNum(row.total)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function LedgerRow({ row }: { row: LedgerActionRow }) {
  const variant = ACTION_BADGE[row.action] ?? "stone";
  const who = row.player ?? "—";
  return (
    <tr data-testid="ledger-row">
      <td className="whitespace-nowrap font-mono text-xs text-[#e4e4e7]">{row.vet}</td>
      <td className="whitespace-nowrap">
        {row.player ? <span className="font-semibold text-white">{who}</span> : <span className="text-muted-foreground">—</span>}
      </td>
      <td className="whitespace-nowrap">
        <Badge variant={variant}>{row.actionLabel}</Badge>
        {row.rolledBack ? (
          <span className="ml-1.5 align-middle">
            <Badge variant="dark">rollback</Badge>
          </span>
        ) : null}
      </td>
      <td>
        <span className="font-mono text-xs text-[#fafafa]">{row.targetName ?? "—"}</span>
        {row.action === "block-change" && row.oldObject ? (
          <span className="block text-xs text-muted-foreground">antes: {row.oldObject.replace(/^minecraft:/, "")}</span>
        ) : null}
      </td>
      <td className="whitespace-nowrap text-xs text-[#d4d4d8]">
        <span className="font-semibold">{row.worldLabel}</span>{" "}
        <span className="font-mono text-muted-foreground">
          {row.x}, {row.y}, {row.z}
        </span>
        {row.source !== "player" ? <span className="block text-muted-foreground">Causa: {row.sourceLabel}</span> : null}
      </td>
    </tr>
  );
}

/* ============================================================ pestaña Consola */

const CONSOLE_LIMITS = [100, 200, 500, 1000] as const;

function ConsoleTab({ meta }: { meta: LogsMetaResponse }) {
  const files = meta.console.files;
  const [file, setFile] = useState(files[0]?.name ?? "");
  const [qDraft, setQDraft] = useState("");
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState<number>(200);
  const [result, setResult] = useState<ConsoleSearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reqSeq = useRef(0);
  const started = useRef(false);
  const viewerRef = useRef<HTMLDivElement>(null);
  const keepScroll = useRef(false);

  const load = useCallback(async (fileArg: string, qArg: string, limitArg: number, offset = 0, append = false) => {
    if (!fileArg) return;
    const seq = ++reqSeq.current;
    setError(null);
    if (append) {
      keepScroll.current = true;
      setLoadingOlder(true);
    } else {
      keepScroll.current = false;
      setLoading(true);
    }
    try {
      const res = await fetchConsoleLogs({ file: fileArg, q: qArg, limit: limitArg, offset });
      if (seq !== reqSeq.current) return;
      setResult((prev) => {
        if (!append || !prev || offset === 0) return res;
        return { ...res, lines: [...res.lines, ...prev.lines] };
      });
    } catch (err) {
      if (seq !== reqSeq.current) return;
      setError(errText(err));
    } finally {
      if (seq === reqSeq.current) {
        setLoading(false);
        setLoadingOlder(false);
      }
    }
  }, []);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (meta.console.available && files[0]) void load(files[0].name, "", 200, 0, false);
  }, [meta.console.available, files, load]);

  // Auto-scroll al final (línea más reciente) tras una carga nueva; al prepender líneas antiguas no se mueve.
  useEffect(() => {
    const el = viewerRef.current;
    if (!el || !result || keepScroll.current) return;
    el.scrollTop = el.scrollHeight;
  }, [result]);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const cleanQ = qDraft.trim();
    setQ(cleanQ);
    void load(file, cleanQ, limit, 0, false);
  };

  const onFileChange = (nextFile: string, nextLimit = limit) => {
    setFile(nextFile);
    void load(nextFile, q, nextLimit, 0, false);
  };

  const onLimitChange = (nextLimit: number) => {
    setLimit(nextLimit);
    void load(file, q, nextLimit, 0, false);
  };

  if (!meta.console.available) {
    return (
      <AlertBox variant="info" title="Sin logs de consola">
        No se encontraron archivos <code>latest.log</code> ni rotados en el directorio de logs del servidor.
      </AlertBox>
    );
  }

  const info = files.find((f) => f.name === file);
  const lines = result?.lines ?? [];

  return (
    <div className="grid gap-4">
      <div className="card-mc grid gap-4 p-4 sm:p-5">
        <div>
          <h2 className="font-silk flex items-center gap-2 text-lg font-bold text-white">
            <Terminal className="h-5 w-5 text-[#e4e4e7]" aria-hidden /> Consola del servidor
          </h2>
          <p className="mt-1 text-sm leading-6 text-[#d4d4d8]">
            <code>latest.log</code> y archivos rotados (<code>.log.gz</code>). Varias palabras en el filtro = todas deben
            aparecer. Las horas de cada línea son hora del servidor (CET/CEST, +5 h respecto a VET en invierno).
          </p>
        </div>
        <form onSubmit={onSubmit} className="grid gap-3 lg:grid-cols-12" aria-label="Filtros de consola">
          <div className="lg:col-span-4">
            <label htmlFor="console-file" className="font-silk text-xs font-bold uppercase tracking-wide text-[#a1a1aa]">
              Archivo
            </label>
            <select
              id="console-file"
              data-testid="console-file"
              className="select-mc mt-1.5"
              value={file}
              onChange={(e) => onFileChange(e.target.value)}
            >
              {files.map((f) => (
                <option key={f.name} value={f.name}>
                  {f.current ? "latest.log (actual)" : `${f.dateLabel ?? "log"} · ${f.name}`} — {sizeText(f.sizeBytes)}
                </option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-4">
            <label htmlFor="console-q" className="font-silk text-xs font-bold uppercase tracking-wide text-[#a1a1aa]">
              Buscar texto
            </label>
            <input
              id="console-q"
              data-testid="console-q"
              type="text"
              className="input-mc mt-1.5"
              placeholder="Ej. diamond, joined, ERROR, nick…"
              maxLength={200}
              value={qDraft}
              onChange={(e) => setQDraft(e.target.value)}
            />
          </div>
          <div className="lg:col-span-2">
            <label htmlFor="console-limit" className="font-silk text-xs font-bold uppercase tracking-wide text-[#a1a1aa]">
              Líneas
            </label>
            <select
              id="console-limit"
              data-testid="console-limit"
              className="select-mc mt-1.5"
              value={limit}
              onChange={(e) => onLimitChange(Number(e.target.value))}
            >
              {CONSOLE_LIMITS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end gap-2 lg:col-span-2">
            <button type="submit" data-testid="console-search" className="btn-mc flex-1" disabled={loading}>
              <Search className="h-4 w-4" aria-hidden /> {loading ? "Buscando…" : "Buscar"}
            </button>
            <button
              type="button"
              data-testid="console-refresh"
              className="btn-mc-outline"
              title="Recargar el archivo"
              aria-label="Recargar el archivo"
              onClick={() => void load(file, q, limit, 0, false)}
              disabled={loading}
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden />
            </button>
          </div>
        </form>
        {info ? (
          <p className="text-xs text-muted-foreground">
            <FileText className="mr-1 inline h-3.5 w-3.5" aria-hidden />
            {file} · {sizeText(info.sizeBytes)} · modificado {result?.mtimeVet ?? info.mtimeVet} (VET)
            {result ? (
              <>
                {" "}
                · {fmtNum(result.matched)} {result.matched === 1 ? "línea coincide" : "líneas coinciden"} de{" "}
                {fmtNum(result.totalLines)}
                {result.q ? (
                  <>
                    {" "}
                    con «<span className="text-[#e4e4e7]">{result.q}</span>»
                  </>
                ) : null}
                {result.truncated ? " · archivo muy grande: se leyó solo el final" : ""}
              </>
            ) : null}
          </p>
        ) : null}
      </div>

      {error ? (
        <AlertBox testId="console-error" title="No se pudo leer el log">
          <p>{error}</p>
        </AlertBox>
      ) : null}

      {result?.hasMore ? (
        <div>
          <button
            type="button"
            data-testid="console-older"
            className="btn-mc-outline"
            disabled={loadingOlder}
            onClick={() => void load(file, q, limit, (result.offset ?? 0) + limit, true)}
          >
            <ChevronUp className="h-4 w-4" aria-hidden /> {loadingOlder ? "Cargando…" : "Ver líneas más antiguas"}
          </button>
        </div>
      ) : null}

      <div
        ref={viewerRef}
        data-testid="console-lines"
        className="max-h-[65vh] overflow-auto rounded-xl border border-border bg-[#09090b] p-3 font-mono text-xs leading-5"
      >
        {loading && !result ? (
          <div className="grid gap-2" aria-busy="true">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        ) : lines.length ? (
          lines.map((line) => (
            <div key={line.n} className="flex gap-3 whitespace-pre-wrap break-words" data-testid="console-line">
              <span className="w-9 shrink-0 select-none text-right text-zinc-600">{line.n}</span>
              <span className="min-w-0 flex-1 text-zinc-200">
                <Highlighted text={line.text} q={result?.q ?? ""} />
              </span>
            </div>
          ))
        ) : (
          <p className="px-1 py-4 text-sm text-muted-foreground">
            {result ? "Ninguna línea coincide con el filtro." : "Selecciona un archivo y pulsa Buscar."}
          </p>
        )}
      </div>
    </div>
  );
}

/* ============================================================ pestaña Actividad */

const ACTIVITY_TABS: { value: string; label: string; testId: string }[] = [
  { value: "all", label: "Todo", testId: "activity-kind-all" },
  { value: "sessions", label: "Sesiones", testId: "activity-kind-sessions" },
  { value: "deaths", label: "Muertes", testId: "activity-kind-deaths" },
  { value: "pvp", label: "PvP", testId: "activity-kind-pvp" },
  { value: "chat", label: "Chat", testId: "activity-kind-chat" },
  { value: "advancements", label: "Avances", testId: "activity-kind-advancements" },
  { value: "events", label: "Eventos", testId: "activity-kind-events" },
];

const ACTIVITY_PAGE = 50;

const ACTIVITY_BADGE: Record<ActivityKind, "green" | "red" | "gold" | "stone" | "dark"> = {
  sessions: "green",
  deaths: "red",
  pvp: "red",
  chat: "dark",
  advancements: "gold",
  events: "gold",
};

function ActivityTab({ meta }: { meta: LogsMetaResponse }) {
  const [kind, setKind] = useState("all");
  const [player, setPlayer] = useState("");
  const [qDraft, setQDraft] = useState("");
  const [q, setQ] = useState("");
  const [result, setResult] = useState<ActivityLogsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reqSeq = useRef(0);
  const started = useRef(false);

  const load = useCallback(
    async (filters: { kind: string; player: string; q: string }, offset = 0, append = false) => {
      const payload: ActivityLogsPayload = {
        kind: filters.kind,
        player: filters.player || null,
        q: filters.q || null,
        limit: ACTIVITY_PAGE,
        offset,
      };
      const seq = ++reqSeq.current;
      setError(null);
      if (append) setLoadingMore(true);
      else setLoading(true);
      try {
        const res = await fetchActivityLogs(payload);
        if (seq !== reqSeq.current) return;
        setResult((prev) => {
          if (!append || !prev || offset === 0) return res;
          return { ...res, items: [...prev.items, ...res.items] };
        });
      } catch (err) {
        if (seq !== reqSeq.current) return;
        setError(errText(err));
      } finally {
        if (seq === reqSeq.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (meta.audit.available) void load({ kind: "all", player: "", q: "" }, 0, false);
  }, [meta.audit.available, load]);

  if (!meta.audit.available) {
    return (
      <AlertBox variant="info" title="Auditoría de jugadores no disponible">
        No se encontró <code>audit.sqlite</code>. Cuando el servidor registre sesiones, muertes, chat o avances
        aparecerán aquí.
      </AlertBox>
    );
  }

  const counts = meta.audit.counts;
  const allCount = counts.sessions + counts.deaths + counts.chat + counts.advancements + counts.events;
  const countFor: Record<string, number> = {
    all: allCount,
    sessions: counts.sessions,
    deaths: counts.deaths,
    pvp: counts.pvp,
    chat: counts.chat,
    advancements: counts.advancements,
    events: counts.events,
  };
  const tabItems = ACTIVITY_TABS.map((t) => ({
    value: t.value,
    label: `${t.label} (${fmtNum(countFor[t.value] ?? 0)})`,
    testId: t.testId,
  }));

  const changeKind = (nextKind: string) => {
    setKind(nextKind);
    void load({ kind: nextKind, player, q }, 0, false);
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const cleanQ = qDraft.trim();
    setQ(cleanQ);
    void load({ kind, player, q: cleanQ }, 0, false);
  };

  const items = result?.items ?? [];

  return (
    <div className="grid gap-4">
      <div className="card-mc grid gap-4 p-4 sm:p-5">
        <div>
          <h2 className="font-silk flex items-center gap-2 text-lg font-bold text-white">
            <Activity className="h-5 w-5 text-[#e4e4e7]" aria-hidden /> Actividad de jugadores
          </h2>
          <p className="mt-1 text-sm leading-6 text-[#d4d4d8]">
            Sesiones, muertes, PvP, chat, avances y eventos del servidor (<code>audit.sqlite</code>), en hora de
            Venezuela.
          </p>
        </div>
        <TabsList
          idBase="activity-kind"
          ariaLabel="Filtrar actividad por tipo"
          items={tabItems}
          value={kind}
          onChange={changeKind}
        />
        <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-12" aria-label="Filtros de actividad">
          <div className="sm:col-span-4">
            <label htmlFor="activity-player" className="font-silk text-xs font-bold uppercase tracking-wide text-[#a1a1aa]">
              Jugador
            </label>
            <select
              id="activity-player"
              data-testid="activity-player"
              className="select-mc mt-1.5"
              value={player}
              onChange={(e) => {
                const next = e.target.value;
                setPlayer(next);
                void load({ kind, player: next, q }, 0, false);
              }}
            >
              <option value="">Todos los jugadores</option>
              {meta.audit.players.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-5">
            <label htmlFor="activity-q" className="font-silk text-xs font-bold uppercase tracking-wide text-[#a1a1aa]">
              Buscar texto
            </label>
            <input
              id="activity-q"
              data-testid="activity-q"
              type="text"
              className="input-mc mt-1.5"
              placeholder="Ej. diamante, joined, murió…"
              maxLength={200}
              value={qDraft}
              onChange={(e) => setQDraft(e.target.value)}
            />
          </div>
          <div className="flex items-end gap-2 sm:col-span-3">
            <button type="submit" data-testid="activity-search" className="btn-mc flex-1" disabled={loading}>
              <Search className="h-4 w-4" aria-hidden /> {loading ? "Buscando…" : "Buscar"}
            </button>
            <button
              type="button"
              data-testid="activity-refresh"
              className="btn-mc-outline"
              title="Actualizar"
              aria-label="Actualizar"
              onClick={() => void load({ kind, player, q }, 0, false)}
              disabled={loading}
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden />
            </button>
          </div>
        </form>
      </div>

      {error ? (
        <AlertBox testId="activity-error" title="No se pudo consultar la actividad">
          <p>{error}</p>
        </AlertBox>
      ) : null}

      {result ? (
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground" data-testid="activity-count">
          <Badge variant="stone">{fmtNum(result.total)} registros</Badge>
          {result.q ? <span>Filtro de texto: «{result.q}»</span> : null}
          {loading ? <span>Actualizando…</span> : null}
        </div>
      ) : null}

      {loading && !result ? (
        <div className="grid gap-2" aria-busy="true">
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
        </div>
      ) : result && items.length === 0 ? (
        <EmptyState title="Sin registros para ese filtro">
          Prueba con otro tipo de actividad, otro jugador o limpia la búsqueda de texto.
        </EmptyState>
      ) : (
        <ul className="grid gap-2" data-testid="activity-list">
          {items.map((item) => (
            <ActivityRow key={item.key} item={item} />
          ))}
        </ul>
      )}

      {result && items.length ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            Mostrando {fmtNum(items.length)} de {fmtNum(result.total)} registros
          </p>
          {items.length < result.total ? (
            <button
              type="button"
              data-testid="activity-more"
              className="btn-mc-outline"
              disabled={loadingMore}
              onClick={() => void load({ kind, player, q }, items.length, true)}
            >
              {loadingMore ? "Cargando…" : "Cargar más"}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function ActivityRow({ item }: { item: ActivityItem }) {
  return (
    <li
      data-testid="activity-item"
      data-kind={item.kind}
      className="flex flex-wrap items-start gap-x-3 gap-y-1.5 rounded-lg border border-border bg-card px-3 py-2.5 text-sm"
    >
      <time className="whitespace-nowrap pt-0.5 font-mono text-xs text-muted-foreground">{item.vet}</time>
      <Badge variant={ACTIVITY_BADGE[item.kind] ?? "stone"}>{item.kindLabel}</Badge>
      {item.player ? <span className="font-semibold text-white">{item.player}</span> : null}
      <span className="min-w-0 flex-1 basis-48 break-words text-[#e4e4e7]">{item.text}</span>
    </li>
  );
}

/* ============================================================ página */

type LogsTab = "ledger" | "console" | "activity";

export default function LogsPage() {
  const [tab, setTab] = useState<LogsTab>("ledger");
  const [meta, setMeta] = useState<LogsMetaResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    getLogsMeta()
      .then((data) => {
        if (cancelled) return;
        setMeta(data);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(errText(err));
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tick]);

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-silk flex flex-wrap items-center gap-2 text-2xl font-bold text-white sm:text-3xl">
            <ScrollText className="h-8 w-8 text-[#e4e4e7]" aria-hidden /> Registros del servidor
            <Badge variant="gold">Staff</Badge>
          </h1>
          <p className="mt-2 max-w-3xl text-base leading-7 text-[#d4d4d8]">
            Logs del servidor para el Staff: auditoría de bloques y cofres (Ledger), consola de Minecraft y actividad de
            jugadores. Con la fecha y la hora de un robo puedes ver quién rompió o sacó objetos de los cofres.
          </p>
        </div>
        <button
          type="button"
          data-testid="logs-refresh-meta"
          className="btn-mc-secondary"
          disabled={loading}
          onClick={() => setTick((t) => t + 1)}
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden /> Actualizar
        </button>
      </div>

      {loading && !meta ? (
        <div className="grid gap-4" aria-busy="true">
          <Skeleton className="h-10 w-full max-w-xl" />
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-72 w-full" />
          <p className="sr-only">Cargando registros del servidor.</p>
        </div>
      ) : null}

      {error && !meta ? (
        <AlertBox testId="logs-error" title="No se pudieron cargar los registros">
          <p>
            {error}{" "}
            <button type="button" className="font-bold text-white underline" onClick={() => setTick((t) => t + 1)}>
              Reintentar
            </button>
          </p>
        </AlertBox>
      ) : null}

      {meta ? (
        <>
          <TabsList
            idBase="logs"
            ariaLabel="Secciones de registros del servidor"
            items={[
              { value: "ledger", label: "Bloques y cofres (Ledger)", testId: "logs-tab-ledger" },
              { value: "console", label: "Consola", testId: "logs-tab-console" },
              { value: "activity", label: "Actividad", testId: "logs-tab-activity" },
            ]}
            value={tab}
            onChange={(value) => setTab(value as LogsTab)}
          />
          <TabPanel idBase="logs" value="ledger" activeValue={tab}>
            <LedgerTab meta={meta} />
          </TabPanel>
          <TabPanel idBase="logs" value="console" activeValue={tab}>
            <ConsoleTab meta={meta} />
          </TabPanel>
          <TabPanel idBase="logs" value="activity" activeValue={tab}>
            <ActivityTab meta={meta} />
          </TabPanel>
          <p className="text-xs leading-5 text-muted-foreground">
            Datos en solo lectura desde Ledger, los logs de consola y <code>audit.sqlite</code>. Módulo privado del
            Staff: requiere la sesión iniciada del monitor. Referencia de horas:{" "}
            <span className="font-mono">{meta.now.vet}</span> (VET).
          </p>
        </>
      ) : null}
    </div>
  );
}
