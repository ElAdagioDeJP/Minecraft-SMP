"use client";

import {
  Blocks,
  CalendarDays,
  Clock,
  Gamepad2,
  RefreshCw,
  Search,
  Skull,
  Swords,
  Trophy,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertBox, AvatarInitials, Badge, Dialog, EmptyState, Skeleton } from "@/components/ui";
import { getPlayer, getPlayers } from "@/lib/api-client";
import { fmtDate, fmtDur, fmtHours, fmtNum } from "@/lib/format";
import type { PlayerDetail, PlayerSummary } from "@/lib/types";

type SortKey = "tiempo" | "semana" | "muertes" | "pvp" | "bloques";

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "tiempo", label: "Tiempo total" },
  { value: "semana", label: "Esta semana" },
  { value: "muertes", label: "Muertes" },
  { value: "pvp", label: "PvP" },
  { value: "bloques", label: "Bloques rotos" },
];

function sortPlayers(players: PlayerSummary[], sort: SortKey): PlayerSummary[] {
  const copy = [...players];
  switch (sort) {
    case "semana":
      return copy.sort((a, b) => b.week_seconds - a.week_seconds);
    case "muertes":
      return copy.sort((a, b) => b.deaths - a.deaths);
    case "pvp":
      return copy.sort((a, b) => b.pvp_kills - a.pvp_kills);
    case "bloques":
      return copy.sort((a, b) => b.blocks_broken - a.blocks_broken);
    default:
      return copy.sort((a, b) => b.total_seconds - a.total_seconds);
  }
}

function normalize(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function StatChip({ icon: Icon, label, value }: { icon: typeof Clock; label: string; value: string }) {
  return (
    <span className="badge-mc badge-mc-stone normal-case tracking-normal" title={label}>
      <Icon className="h-4 w-4 shrink-0" aria-hidden />
      <span className="sr-only">{label}: </span>
      {value}
    </span>
  );
}

function DetailTable({
  title,
  headers,
  rows,
  emptyText,
}: {
  title: string;
  headers: string[];
  rows: React.ReactNode[][];
  emptyText: string;
}) {
  return (
    <section className="grid gap-2">
      <h3 className="font-silk text-base font-bold text-white">{title}</h3>
      {rows.length ? (
        <div className="overflow-x-auto border border-black">
          <table className="table-mc min-w-[30rem]">
            <thead>
              <tr>
                {headers.map((header) => (
                  <th key={header} scope="col">
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={index}>
                  {row.map((cell, cellIndex) => (
                    <td key={cellIndex}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="border border-dashed border-[#27272a] p-3 text-sm text-[#d4d4d8]">{emptyText}</p>
      )}
    </section>
  );
}

export default function PlayersPage() {
  const [players, setPlayers] = useState<PlayerSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortKey>("tiempo");
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<PlayerDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailTick, setDetailTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const load = async (silent: boolean) => {
      if (!silent) setLoading(true);
      try {
        const response = await getPlayers();
        if (cancelled) return;
        setPlayers(response.players ?? []);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "No se pudo cargar la lista de jugadores.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load(false);
    const timer = window.setInterval(() => void load(true), 30000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [reloadTick]);

  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    setDetail(null);
    setDetailError(null);
    setDetailLoading(true);
    getPlayer(selected)
      .then((response) => {
        if (cancelled) return;
        setDetail(response.player);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setDetailError(err instanceof Error ? err.message : "No se pudo cargar la ficha del jugador.");
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selected, detailTick]);

  const closeDialog = useCallback(() => {
    setSelected(null);
    setDetail(null);
    setDetailError(null);
  }, []);

  const visiblePlayers = useMemo(() => {
    const query = normalize(search.trim());
    const filtered = query ? players.filter((player) => normalize(player.name).includes(query)) : players;
    return sortPlayers(filtered, sort);
  }, [players, search, sort]);

  const onlineCount = players.filter((player) => player.online).length;

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="font-silk text-2xl font-bold text-white sm:text-3xl">Jugadores</h1>
        <p className="mt-2 max-w-2xl text-base leading-7 text-[#d4d4d8]">
          Busca a un jugador y abre su ficha con estadísticas, sesiones, muertes, asesinatos y avances.
        </p>
      </div>

      <div className="card-mc grid gap-4 p-4 sm:grid-cols-[1fr_16rem_auto] sm:items-end sm:p-5">
        <div>
          <label htmlFor="player-search-input" className="font-silk text-sm font-bold text-white">
            Buscar jugador
          </label>
          <div className="relative mt-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-[#a1a1aa]" aria-hidden />
            <input
              id="player-search-input"
              data-testid="player-search"
              type="search"
              value={search}
              onChange={(event) => {
                const v = event.currentTarget.value;
                setSearch(v);
              }}
              placeholder="Escribe un nick…"
              className="input-mc pl-11"
              autoComplete="off"
            />
          </div>
        </div>
        <div>
          <label htmlFor="player-sort-select" className="font-silk text-sm font-bold text-white">
            Ordenar por
          </label>
          <select
            id="player-sort-select"
            data-testid="player-sort"
            value={sort}
            onChange={(event) => {
              const v = event.currentTarget.value;
              setSort(v as SortKey);
            }}
            className="select-mc mt-2"
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <p className="text-sm font-semibold text-[#d4d4d8]">
          <span className="font-pixel text-lg font-bold text-[#e4e4e7]">{fmtNum(onlineCount)}</span> en línea · {fmtNum(players.length)} registrados
        </p>
      </div>

      {error && !players.length ? (
        <AlertBox title="No se pudo cargar la lista de jugadores">
          <p>{error}</p>
          <button type="button" className="btn-mc mt-4" onClick={() => setReloadTick((tick) => tick + 1)}>
            <RefreshCw className="h-4 w-4" aria-hidden /> Reintentar
          </button>
        </AlertBox>
      ) : loading && !players.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-52 w-full" />
          ))}
          <p className="sr-only">Cargando jugadores…</p>
        </div>
      ) : (
        <>
          {error ? (
            <AlertBox title="No se pudo actualizar la lista">{error} Se muestran los últimos datos disponibles.</AlertBox>
          ) : null}
          {visiblePlayers.length ? (
            <div data-testid="players-grid" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {visiblePlayers.map((player) => (
                <article
                  key={player.name}
                  data-testid="player-card"
                  data-player={player.name}
                  role="button"
                  tabIndex={0}
                  aria-label={`Ver ficha de ${player.name}`}
                  onClick={() => setSelected(player.name)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setSelected(player.name);
                    }
                  }}
                  className="card-mc cursor-pointer p-5 transition-colors hover:bg-[#1c1c1f]"
                >
                  <div className="flex items-start gap-3">
                    <AvatarInitials name={player.name} />
                    <div className="min-w-0 flex-1">
                      <h2 className="font-pixel truncate text-xl font-bold text-white">{player.name}</h2>
                      <p className="mt-1 flex items-center gap-2 text-sm font-semibold">
                        <span aria-hidden className={`inline-block h-3 w-3 rounded-full border border-black ${player.online ? "bg-[#fafafa]" : "bg-[#6b6660]"}`} />
                        {player.online ? <span className="text-[#e4e4e7]">En línea</span> : <span className="text-[#a1a1aa]">Desconectado</span>}
                      </p>
                    </div>
                  </div>
                  <ul className="mt-4 flex flex-wrap gap-2" aria-label={`Estadísticas de ${player.name}`}>
                    <li>
                      <StatChip icon={Clock} label="Tiempo total" value={fmtDur(player.total_seconds)} />
                    </li>
                    <li>
                      <StatChip icon={CalendarDays} label="Esta semana" value={fmtHours(player.week_hours ?? player.week_seconds / 3600)} />
                    </li>
                    <li>
                      <StatChip icon={Gamepad2} label="Sesiones" value={fmtNum(player.sessions_count)} />
                    </li>
                    <li>
                      <StatChip icon={Skull} label="Muertes" value={fmtNum(player.deaths)} />
                    </li>
                    <li>
                      <StatChip icon={Swords} label="Asesinatos PvP" value={fmtNum(player.pvp_kills)} />
                    </li>
                    <li>
                      <StatChip icon={Blocks} label="Bloques rotos" value={fmtNum(player.blocks_broken)} />
                    </li>
                  </ul>
                  <p className="font-silk mt-4 text-xs font-bold uppercase tracking-wide text-[#e4e4e7]">Ver ficha completa</p>
                </article>
              ))}
            </div>
          ) : (
            <div data-testid="players-grid">
              <EmptyState title="Sin jugadores">
                {players.length ? "Ningún jugador coincide con tu búsqueda." : "Todavía no hay jugadores registrados en el servidor."}
              </EmptyState>
            </div>
          )}
        </>
      )}

      <Dialog
        open={selected !== null}
        onClose={closeDialog}
        title={detail?.name ?? selected ?? "Ficha del jugador"}
        description={detail ? (detail.online ? "Jugador en línea ahora mismo" : "Ficha histórica del jugador") : "Estadísticas y actividad del jugador"}
        testId="player-dialog"
        closeTestId="player-dialog-close"
      >
        {detailLoading ? (
          <div className="grid gap-3" aria-busy="true">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-40 w-full" />
            <Skeleton className="h-40 w-full" />
            <p className="sr-only">Cargando ficha del jugador…</p>
          </div>
        ) : detailError || !detail ? (
          <AlertBox title="No se pudo cargar la ficha">
            <p>{detailError ?? "Sin datos de este jugador."}</p>
            <button type="button" className="btn-mc mt-4" onClick={() => setDetailTick((tick) => tick + 1)}>
              <RefreshCw className="h-4 w-4" aria-hidden /> Reintentar
            </button>
          </AlertBox>
        ) : (
          <div className="grid gap-6">
            <section aria-label="Resumen del jugador" className="flex flex-wrap items-center gap-4 border border-black bg-[#09090b] p-4">
              <AvatarInitials name={detail.name} size={64} />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-pixel text-2xl font-bold text-white">{detail.name}</span>
                  {detail.online ? <Badge variant="green">En línea</Badge> : <Badge>Desconectado</Badge>}
                </p>
                <p className="mt-1 text-sm text-[#d4d4d8]">
                  Primera vez: {fmtDate(detail.first_seen_ts)} · Última vez: {fmtDate(detail.last_seen_ts ?? detail.last_left_ts)}
                </p>
              </div>
            </section>

            <section aria-label="Estadísticas principales" className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              {[
                { icon: Clock, label: "Tiempo total", value: fmtDur(detail.total_seconds) },
                { icon: CalendarDays, label: "Horas esta semana", value: fmtHours(detail.week_hours ?? detail.week_seconds / 3600) },
                { icon: Gamepad2, label: "Sesiones", value: fmtNum(detail.sessions_count) },
                { icon: Skull, label: "Muertes", value: fmtNum(Array.isArray(detail.deaths) ? detail.deaths.length : (detail.deaths as unknown as number)) },
                { icon: Swords, label: "Asesinatos PvP", value: fmtNum(detail.pvp_kills) },
                { icon: Blocks, label: "Bloques rotos / colocados", value: `${fmtNum(detail.blocks_broken)} / ${fmtNum(detail.blocks_placed)}` },
              ].map((stat) => {
                const Icon = stat.icon;
                return (
                  <div key={stat.label} className="border border-black bg-[#27272a] p-3">
                    <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#a1a1aa]">
                      <Icon className="h-4 w-4 text-[#e4e4e7]" aria-hidden /> {stat.label}
                    </p>
                    <p className="font-pixel mt-1 truncate text-xl font-bold text-white">{stat.value}</p>
                  </div>
                );
              })}
            </section>

            <section aria-label="Stats4Us" className="grid gap-3 border border-black bg-[#27272a] p-4">
              <h3 className="font-silk flex items-center gap-2 text-base font-bold text-white">
                <Trophy className="h-5 w-5 text-[#fbbf24]" aria-hidden /> Stats4Us
              </h3>
              {detail.stats4us || detail.stats4us_detail ? (
                <div className="grid gap-4">
                  {detail.stats4us ? (
                    <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                      {[
                        ["Bloques minados", detail.stats4us.blocks_mined],
                        ["Mobs eliminados", detail.stats4us.mob_kills],
                        ["Jugadores eliminados", detail.stats4us.player_kills],
                        ["Muertes", detail.stats4us.deaths],
                      ].map(([label, value]) => (
                        <div key={label as string} className="flex items-center justify-between gap-3 border-b-2 border-black/60 pb-2">
                          <dt className="text-[#d4d4d8]">{label}</dt>
                          <dd className="font-pixel font-bold text-white">{value === null || value === undefined ? "—" : fmtNum(value as number)}</dd>
                        </div>
                      ))}
                    </dl>
                  ) : null}
                  {detail.stats4us?.featured
                    ? Object.entries(detail.stats4us.featured).filter(([, v]) => v).map(([key, value]) => (
                        <p key={key} className="flex items-center justify-between gap-3 text-sm">
                          <span className="text-[#d4d4d8]">{key}</span>
                          <span className="font-pixel font-bold text-[#e4e4e7]">{value}</span>
                        </p>
                      ))
                    : null}
                  {detail.stats4us_detail?.featured_list?.length ? (
                    <div>
                      <h4 className="font-silk text-sm font-bold text-[#e4e4e7]">Destacados</h4>
                      <ul className="mt-2 grid gap-2">
                        {detail.stats4us_detail.featured_list.map((stat, index) => (
                          <li key={index} className="flex items-center justify-between gap-3 border border-black bg-[#18181b] px-3 py-2 text-sm">
                            <span className="text-white">{stat.name}</span>
                            <span className="font-pixel font-bold text-[#e4e4e7]">{stat.formatted ?? stat.raw ?? "—"}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {detail.stats4us_detail?.top_mined?.length ? (
                    <div>
                      <h4 className="font-silk text-sm font-bold text-[#e4e4e7]">Bloques más minados</h4>
                      <ul className="mt-2 grid gap-2">
                        {detail.stats4us_detail.top_mined.map((block, index) => (
                          <li key={index} className="flex items-center justify-between gap-3 border border-black bg-[#18181b] px-3 py-2 text-sm">
                            <span className="text-white">{block.name}</span>
                            <span className="font-pixel font-bold text-[#e4e4e7]">{block.formatted ?? fmtNum(block.value)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {!detail.stats4us && !detail.stats4us_detail ? <p className="text-sm text-[#d4d4d8]">Sin datos de Stats4Us para este jugador.</p> : null}
                </div>
              ) : (
                <p className="text-sm text-[#d4d4d8]">Sin datos de Stats4Us para este jugador.</p>
              )}
            </section>

            <DetailTable
              title="Sesiones"
              headers={["Entrada", "Salida", "Duración"]}
              emptyText="Sin sesiones registradas."
              rows={detail.sessions.map((session) => [
                fmtDate(session.join_ts),
                session.leave_ts ? fmtDate(session.leave_ts) : "En curso",
                session.seconds !== null && session.seconds !== undefined ? fmtDur(session.seconds) : session.leave_ts ? "—" : "En curso",
              ])}
            />
            <DetailTable
              title="Muertes"
              headers={["Fecha", "Mensaje", "Causante"]}
              emptyText="Sin muertes registradas."
              rows={detail.deaths.map((death) => [
                fmtDate(death.ts),
                death.message,
                death.killer_player ?? death.killer_mob ?? "—",
              ])}
            />
            <DetailTable
              title="Asesinatos PvP"
              headers={["Fecha", "Mensaje", "Víctima"]}
              emptyText="Sin asesinatos PvP registrados."
              rows={detail.kills.map((kill) => [fmtDate(kill.ts), kill.message, kill.victim])}
            />
            <DetailTable
              title="Avances"
              headers={["Fecha", "Avance", "Tipo"]}
              emptyText="Sin avances registrados."
              rows={detail.advancements.map((advancement) => [
                fmtDate(advancement.ts),
                advancement.advancement,
                advancement.kind ?? "—",
              ])}
            />
          </div>
        )}
      </Dialog>
    </div>
  );
}
