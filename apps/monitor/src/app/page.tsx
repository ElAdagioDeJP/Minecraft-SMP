"use client";

import {
  BarChart3,
  Blocks,
  Clock,
  DoorOpen,
  ExternalLink,
  Gamepad2,
  Hash,
  Hourglass,
  Lock,
  Monitor,
  Play,
  Plug,
  Scale,
  Skull,
  Sprout,
  Swords,
  Trophy,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { INVITE_URL } from "@/components/AppShell";
import { Badge, CopyIpButton, EmptyState, Skeleton, TabPanel, TabsList, Toast } from "@/components/ui";
import { fetchServerAddress, formatServerAddress, getOverview } from "@/lib/api-client";
import { fmtDate, fmtDur, fmtHours, fmtNum } from "@/lib/format";
import type { Overview } from "@/lib/types";

const MC_SERVER_ADDRESS = "62.171.130.185:25565";

const RANKING_TABS = [
  { value: "playtime", label: "Tiempo", testId: "ranking-tab-playtime" },
  { value: "pvp", label: "PvP", testId: "ranking-tab-pvp" },
  { value: "deaths", label: "Muertes", testId: "ranking-tab-deaths" },
  { value: "blocks", label: "Bloques", testId: "ranking-tab-blocks" },
] as const;

type RankingKey = (typeof RANKING_TABS)[number]["value"];

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "No se pudo cargar la información del servidor.";
}

export default function HomePage() {
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [tab, setTab] = useState<RankingKey>("playtime");
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async (silent: boolean) => {
      if (!silent) setLoading(true);
      try {
        const overview = await getOverview();
        if (cancelled) return;
        setData(overview);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(errorMessage(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load(false);
    const timer = window.setInterval(() => void load(true), 25000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [reloadTick]);

  const closeToast = useCallback(() => setToast(null), []);
  const handleToast = useCallback((message: string) => setToast(message), []);

  if (loading && !data) {
    return (
      <div className="grid gap-6" aria-busy="true">
        <Skeleton className="h-72 w-full sm:h-96" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-28 w-full" />
          ))}
        </div>
        <Skeleton className="h-56 w-full" />
        <Skeleton className="h-64 w-full" />
        <p className="sr-only">Cargando el resumen del servidor…</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="grid gap-5">
        <h1 className="font-silk text-2xl font-bold text-white sm:text-3xl">Inicio</h1>
        <div role="alert" className="border border-black bg-[#3a1712] p-5 text-[#ffd9d2] shadow-sm">
          <p className="font-silk text-base font-bold text-white">No se pudo cargar el servidor</p>
          <p className="mt-2 text-sm leading-6">{error ?? "No se pudo contactar el servidor."}</p>
          <button type="button" className="btn-mc mt-4" onClick={() => setReloadTick((tick) => tick + 1)}>
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  const server = data.server;
  const totals = data.totals;
  const inviteUrl = data.invite_url || INVITE_URL;
  const address = formatServerAddress(server?.ip, server?.port);
  const maxPlayers = server?.max_players || 20;
  const weeklyPlayers = [...(data.weekly?.players ?? [])].sort((a, b) => (b.hours ?? b.seconds / 3600) - (a.hours ?? a.seconds / 3600));
  const maxWeeklyHours = weeklyPlayers.reduce((max, player) => Math.max(max, player.hours ?? player.seconds / 3600), 0);
  const rankingEntries = [...(data.leaderboards?.[tab] ?? [])].sort((a, b) => b.value - a.value);
  const maxRankingValue = rankingEntries.reduce((max, entry) => Math.max(max, entry.value), 0);
  const formatRankingValue = (value: number) => (tab === "playtime" ? fmtDur(value) : fmtNum(value));
  const endLocked = data.end ? !data.end.unlocked : true;
  const signalLevel = server?.online ? ((server.players_online ?? 0) > 0 ? 5 : 4) : 0;

  const statCards = [
    { icon: Users, label: "Jugadores en línea", value: `${fmtNum(server?.players_online ?? 0)} / ${fmtNum(maxPlayers)}` },
    { icon: Gamepad2, label: "Jugadores registrados", value: fmtNum(totals?.players ?? 0) },
    { icon: BarChart3, label: "Sesiones totales", value: fmtNum(totals?.sessions ?? 0) },
    { icon: Clock, label: "Tiempo jugado", value: fmtDur(totals?.playtime_seconds ?? 0) },
    { icon: Skull, label: "Muertes registradas", value: fmtNum(totals?.deaths ?? 0) },
    { icon: Swords, label: "Asesinatos PvP", value: fmtNum(totals?.pvp_kills ?? 0) },
  ];

  return (
    <div className="grid gap-10">
      <Toast message={toast} onClose={closeToast} />

      {/* Hero */}
      <section aria-labelledby="inicio-titulo" className="stepped-frame overflow-hidden border border-black bg-[#18181b] shadow-sm">
        <div data-testid="banner-hero" className="relative">
          <img
            src="/images/banner.jpg"
            alt="Paisaje de Venecoland Remaster con el mundo del servidor"
            className="h-80 w-full object-cover sm:h-[26rem]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" aria-hidden />
          <div className="absolute inset-x-0 bottom-0 p-4 sm:p-7">
            <p className="font-silk text-xs font-bold uppercase tracking-[0.14em] text-[#e4e4e7] sm:text-sm">SMP vanilla · Comunidad</p>
            <h1 id="inicio-titulo" className="font-press pixel-shadow mt-3 text-2xl leading-9 text-white sm:text-4xl sm:leading-13">
              VENECOLAND
              <span className="mt-1 block text-[#e4e4e7]">REMASTER</span>
            </h1>
            <p className="mt-3 max-w-2xl text-base leading-7 text-white">
              {server?.motd?.trim() ||
                "Un mundo survival para disfrutar con calma: humor sano, reglas claras y eventos de comunidad."}
            </p>
          </div>
        </div>
        <div className="tex-grass texture-band" aria-hidden />
        <div className="tex-dirt h-3 border-b-4 border-black" aria-hidden />
        <div className="grid gap-4 p-4 sm:p-6">
          <ul className="flex flex-wrap gap-2" aria-label="Datos rápidos del servidor">
            <li>
              <Badge variant="dark">
                <Hash className="h-4 w-4" aria-hidden /> Semilla {server?.seed || "—"}
              </Badge>
            </li>
            <li>
              <Badge variant="dark">
                <Users className="h-4 w-4" aria-hidden /> {maxPlayers} plazas
              </Badge>
            </li>
            <li>
              <Badge variant="dark">
                <DoorOpen className="h-4 w-4" aria-hidden /> Acceso libre · Sin premium
              </Badge>
            </li>
            <li>
              <Badge variant="dark">
                <Monitor className="h-4 w-4" aria-hidden /> Java
              </Badge>
            </li>
            <li>
              <Badge variant="dark">
                <Hourglass className="h-4 w-4" aria-hidden /> AFK libre
              </Badge>
            </li>
            <li>
              <Badge>
                <Lock className="h-4 w-4" aria-hidden /> End bloqueado
              </Badge>
            </li>
          </ul>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <a href={inviteUrl} target="_blank" rel="noopener" className="btn-mc w-full sm:w-auto">
              Solicitar invitación
              <ExternalLink className="h-4 w-4 shrink-0" aria-hidden />
            </a>
            <CopyIpButton ip={address || null} fetchIp={fetchServerAddress} className="btn-mc-secondary w-full sm:w-auto" onMessage={handleToast} responsiveLabel={false} />
            <Link href="/reglas" className="btn-mc-outline w-full sm:w-auto">
              <Scale className="h-4 w-4 shrink-0" aria-hidden /> Ver reglas
            </Link>
          </div>
        </div>
      </section>

      {/* Tarjeta estilo lista de multijugador de Minecraft */}
      <section data-testid="server-list-card" aria-label="Venecoland en la lista de servidores" className="border border-[#a8a8a8] bg-[#18181b] shadow-sm">
        <div className="tex-stone texture-band" aria-hidden />
        <div className="p-4 sm:p-5">
          <div className="flex items-center gap-4">
            <img
              src="/images/server-icon.png"
              alt=""
              aria-hidden
              width={64}
              height={64}
              className="h-16 w-16 shrink-0 border border-black [image-rendering:pixelated]"
            />
            <div className="min-w-0 flex-1">
              <p className="font-pixel truncate text-xl font-bold text-white" style={{ textShadow: "2px 2px 0 #18181b" }}>
                Venecoland
              </p>
              <p className="truncate text-sm text-[#d4d4d8]">{server?.motd?.trim() || "Venecoland Remaster"}</p>
              <p className="truncate text-xs text-[#a1a1aa]">Survival · Sin premium · AFK libre</p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <span className="font-pixel text-lg font-bold text-white" style={{ textShadow: "2px 2px 0 #18181b" }}>
                {fmtNum(server?.players_online ?? 0)}/{fmtNum(maxPlayers)}
              </span>
              <span className="flex items-end gap-[3px]" role="img" aria-label={`Señal del servidor: ${signalLevel} de 5 barras`}>
                {[6, 9, 12, 15, 18].map((height, index) => (
                  <span
                    key={index}
                    aria-hidden
                    className="block w-1 border border-black"
                    style={{ height, backgroundColor: index < signalLevel ? "#fafafa" : "#45403d" }}
                  />
                ))}
              </span>
              <span className="sr-only">{server?.online ? "Servidor en línea" : "Servidor sin conexión"}</span>
            </div>
          </div>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <CopyIpButton
              ip={MC_SERVER_ADDRESS}
              label="Entrar al servidor"
              className="btn-mc-stone w-full sm:flex-1"
              onMessage={handleToast}
              responsiveLabel={false}
              icon={<Play className="h-5 w-5 shrink-0" aria-hidden />}
            />
            <CopyIpButton
              ip={MC_SERVER_ADDRESS}
              label="Conexión directa"
              className="btn-mc-stone w-full sm:flex-1"
              onMessage={handleToast}
              responsiveLabel={false}
              icon={<Plug className="h-5 w-5 shrink-0" aria-hidden />}
            />
          </div>
          <p className="mt-2 text-center text-xs text-[#a1a1aa]">{MC_SERVER_ADDRESS} · Java</p>
        </div>
      </section>

      {error ? (
        <div role="alert" className="border border-black bg-[#3a1712] p-4 text-sm text-[#ffd9d2] shadow-sm">
          No se pudo actualizar la información ({error}). Se muestran los últimos datos disponibles.{" "}
          <button type="button" className="font-bold text-white underline" onClick={() => setReloadTick((tick) => tick + 1)}>
            Reintentar
          </button>
        </div>
      ) : null}

      {/* Stat cards */}
      <section aria-label="Resumen del servidor">
        <div data-testid="stat-cards" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {statCards.map((card) => {
            const Icon = card.icon;
            return (
              <article key={card.label} data-testid="stat-card" className="card-mc flex items-center gap-4 p-5">
                <span className="inline-flex h-14 w-14 shrink-0 items-center justify-center border border-black bg-[#27272a] text-white shadow-sm">
                  <Icon className="h-7 w-7" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="font-silk block text-xs font-bold uppercase tracking-wide text-[#a1a1aa]">{card.label}</span>
                  <span className="font-pixel mt-1 block truncate text-2xl font-bold text-white">{card.value}</span>
                </span>
              </article>
            );
          })}
        </div>
      </section>

      {/* Server info + End summary */}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section data-testid="server-info" aria-labelledby="server-info-titulo" className="card-mc p-5 sm:p-6">
          <h2 id="server-info-titulo" className="font-silk flex items-center gap-2 text-xl font-bold text-white">
            <Monitor className="h-6 w-6 text-[#e4e4e7]" aria-hidden /> Información del servidor
          </h2>
          <dl className="mt-5 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="font-silk text-xs font-bold uppercase tracking-wide text-[#a1a1aa]">Versión</dt>
              <dd className="mt-1 font-semibold text-white">{server?.version || "—"}</dd>
            </div>
            <div>
              <dt className="font-silk text-xs font-bold uppercase tracking-wide text-[#a1a1aa]">IP</dt>
              <dd className="mt-1 font-semibold text-white">{address || "—"}</dd>
            </div>
            <div>
              <dt className="font-silk text-xs font-bold uppercase tracking-wide text-[#a1a1aa]">Semilla</dt>
              <dd className="mt-1 break-all font-semibold text-white">{server?.seed || "—"}</dd>
            </div>
            <div>
              <dt className="font-silk text-xs font-bold uppercase tracking-wide text-[#a1a1aa]">Modalidad</dt>
              <dd className="mt-1 font-semibold text-white">Survival · Sin premium</dd>
            </div>
            <div>
              <dt className="font-silk text-xs font-bold uppercase tracking-wide text-[#a1a1aa]">Mundo</dt>
              <dd className="mt-1 font-semibold text-white">Mundo principal</dd>
            </div>
            <div>
              <dt className="font-silk text-xs font-bold uppercase tracking-wide text-[#a1a1aa]">Reglas clave</dt>
              <dd className="mt-1 font-semibold text-white">End bloqueado · 5 niveles</dd>
            </div>
          </dl>

          {data.pregen?.running ? (
            <div className="mt-5 border border-black bg-[#09090b] p-4">
              <p className="font-silk text-sm font-bold text-[#e4e4e7]">Pre-generando mundo</p>
              <div className="bar-mc mt-3" role="progressbar" aria-label="Progreso de pre-generación" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(data.pregen.percent ?? 0)}>
                <span style={{ width: `${Math.min(100, Math.max(0, data.pregen.percent ?? 0))}%` }} />
              </div>
              <p className="mt-2 text-sm text-[#d4d4d8]">
                {fmtNum(data.pregen.percent ?? 0)}%
                {data.pregen.processed !== undefined && data.pregen.total !== undefined
                  ? ` · ${fmtNum(data.pregen.processed)} / ${fmtNum(data.pregen.total)} chunks`
                  : ""}
                {data.pregen.eta ? ` · ETA ${data.pregen.eta}` : ""}
              </p>
            </div>
          ) : null}

          <div className="mt-5">
            <h3 className="font-silk text-sm font-bold uppercase tracking-wide text-[#a1a1aa]">Jugadores en línea</h3>
            {server?.player_names?.length ? (
              <ul className="mt-2 flex flex-wrap gap-2">
                {server.player_names.map((name) => (
                  <li key={name}>
                    <Badge variant="stone">{name}</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-[#d4d4d8]">Nadie en línea ahora mismo. ¡El mundo te espera!</p>
            )}
          </div>

          <div className="mt-5">
            <h3 className="font-silk text-sm font-bold uppercase tracking-wide text-[#a1a1aa]">Mods</h3>
            <ul className="mt-2 flex flex-wrap gap-2">
              {["Sin mods obligatorios", "Fabric", "Sodium", "Lithium", "Iris"].map((mod) => (
                <li key={mod}>
                  <Badge>{mod}</Badge>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section data-testid="end-summary" aria-labelledby="end-summary-titulo" className="card-parchment p-5 pt-10 sm:p-6 sm:pt-11">
          <div className="flex items-start gap-4">
            <span className="inline-flex h-14 w-14 shrink-0 items-center justify-center border border-black bg-[#18181b] text-[#fbbf24] shadow-sm">
              <Lock className="h-7 w-7" aria-hidden />
            </span>
            <div>
              <p className="font-silk text-xs font-bold uppercase tracking-[0.14em] text-[#fbbf24]">El End</p>
              <h2 id="end-summary-titulo" className="font-silk mt-1 text-xl font-bold text-white sm:text-2xl">
                {endLocked ? "El End está bloqueado" : "El End está abierto"}
              </h2>
            </div>
          </div>
          <p className="mt-4 text-sm leading-6 text-[#e4e4e7]">
            {endLocked
              ? "El portal del End permanece cerrado. Se abrirá con una expedición especial organizada por la Administración después del 7 de enero; los requisitos se revelan en su momento."
              : "La expedición especial de la Administración ha abierto el portal del End. Consulta las reglas de la expedición antes de entrar."}
          </p>
          <Link href="/end" className="btn-mc-outline mt-5">
            Ver El End
          </Link>
        </section>
      </div>

      {/* Weekly activity */}
      <section data-testid="weekly-activity" aria-labelledby="semanal-titulo" className="card-mc p-5 sm:p-6">
        <h2 id="semanal-titulo" className="font-silk flex items-center gap-2 text-xl font-bold text-white">
          <BarChart3 className="h-6 w-6 text-[#e4e4e7]" aria-hidden /> Actividad de la semana
        </h2>
        <p className="mt-2 text-sm text-[#a1a1aa]">Horas jugadas por cada jugador en los últimos 7 días.</p>
        {weeklyPlayers.length ? (
          <ul className="mt-5 grid gap-3">
            {weeklyPlayers.map((player) => {
              const hours = player.hours ?? player.seconds / 3600;
              const width = maxWeeklyHours > 0 ? Math.max(2, (hours / maxWeeklyHours) * 100) : 0;
              return (
                <li key={player.name} className="grid items-center gap-2 sm:grid-cols-[10rem_1fr_9rem] sm:gap-4">
                  <span className="truncate font-bold text-white">{player.name}</span>
                  <span className="bar-mc" role="img" aria-label={`${player.name}: ${fmtHours(hours)} esta semana`}>
                    <span style={{ width: `${width}%` }} />
                  </span>
                  <span className="font-pixel text-base font-bold text-[#e4e4e7] sm:text-right">
                    {fmtHours(hours)} <span className="text-sm font-semibold text-[#a1a1aa]">· {fmtNum(player.sessions)} ses.</span>
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="mt-5">
            <EmptyState title="Sin actividad esta semana">Todavía no hay horas registradas en los últimos 7 días.</EmptyState>
          </div>
        )}
      </section>

      {/* Rankings */}
      <section data-testid="rankings" aria-labelledby="rankings-titulo" className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="rankings-titulo" className="font-silk flex items-center gap-2 text-xl font-bold text-white sm:text-2xl">
            <Trophy className="h-7 w-7 text-[#fbbf24]" aria-hidden /> Rankings
          </h2>
        </div>
        <TabsList
          idBase="rankings"
          ariaLabel="Tipo de ranking"
          items={[...RANKING_TABS]}
          value={tab}
          onChange={(value) => setTab(value as RankingKey)}
        />
        {RANKING_TABS.map((item) => (
          <TabPanel key={item.value} idBase="rankings" value={item.value} activeValue={tab}>
            {item.value === tab ? (
              <div className="overflow-x-auto border border-black shadow-sm">
                <table data-testid="rankings-table" className="table-mc min-w-[34rem]">
                  <thead>
                    <tr>
                      <th scope="col" className="w-16">#</th>
                      <th scope="col">Jugador</th>
                      <th scope="col" className="w-40 text-right">Valor</th>
                      <th scope="col" className="hidden w-48 sm:table-cell">Nivel</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rankingEntries.length ? (
                      rankingEntries.map((entry, index) => (
                        <tr key={`${entry.name}-${index}`}>
                          <td>
                            <span
                              className={`font-pixel inline-flex h-8 w-8 items-center justify-center border border-black font-bold ${
                                index === 0 ? "bg-[#fbbf24] text-black" : index === 1 ? "bg-[#d4d4d8] text-black" : index === 2 ? "bg-[#b07a45] text-black" : "bg-[#27272a] text-[#d4d4d8]"
                              }`}
                            >
                              {index + 1}
                            </span>
                          </td>
                          <td className="font-bold text-white">{entry.name}</td>
                          <td className="font-pixel text-right text-lg font-bold text-[#e4e4e7]">{formatRankingValue(entry.value)}</td>
                          <td className="hidden sm:table-cell">
                            <span className="bar-mc block" aria-hidden>
                              <span style={{ width: `${maxRankingValue > 0 ? (entry.value / maxRankingValue) * 100 : 0}%` }} />
                            </span>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-[#d4d4d8]">
                          Todavía no hay datos en este ranking.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            ) : null}
          </TabPanel>
        ))}
        <p className="flex items-center gap-2 text-sm text-[#a1a1aa]">
          <Blocks className="h-4 w-4 text-[#e4e4e7]" aria-hidden />
          <Sprout className="h-4 w-4 text-[#e4e4e7]" aria-hidden />
          Los rankings se actualizan automáticamente cada pocos segundos.
        </p>
      </section>

      {/* Recent feeds */}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section data-testid="recent-deaths" aria-labelledby="muertes-titulo" className="card-mc p-5 sm:p-6">
          <h2 id="muertes-titulo" className="font-silk flex items-center gap-2 text-lg font-bold text-white">
            <Skull className="h-6 w-6 text-[#fca5a5]" aria-hidden /> Muertes recientes
          </h2>
          {data.recent?.deaths?.length ? (
            <ul className="mt-4 grid gap-3">
              {data.recent.deaths.map((death, index) => (
                <li key={index} className="border border-black bg-[#27272a] p-3">
                  <p className="text-sm font-semibold leading-6 text-white">{death.message}</p>
                  <p className="mt-1 text-xs text-[#a1a1aa]">
                    {death.victim ? `${death.victim} · ` : ""}
                    {fmtDate(death.ts)}
                    {death.weapon ? ` · ${death.weapon}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-4">
              <EmptyState title="Sin muertes recientes">No hay muertes registradas en el feed reciente.</EmptyState>
            </div>
          )}
        </section>

        <section data-testid="recent-pvp" aria-labelledby="pvp-titulo" className="card-mc p-5 sm:p-6">
          <h2 id="pvp-titulo" className="font-silk flex items-center gap-2 text-lg font-bold text-white">
            <Swords className="h-6 w-6 text-[#fbbf24]" aria-hidden /> PvP reciente
          </h2>
          {data.recent?.pvp?.length ? (
            <ul className="mt-4 grid gap-3">
              {data.recent.pvp.map((kill, index) => (
                <li key={index} className="border border-black bg-[#27272a] p-3">
                  <p className="text-sm font-semibold leading-6 text-white">{kill.message}</p>
                  <p className="mt-1 text-xs text-[#a1a1aa]">
                    {kill.killer_player} eliminó a {kill.victim} · {fmtDate(kill.ts)}
                    {kill.weapon ? ` · ${kill.weapon}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-4">
              <EmptyState title="Sin PvP reciente">No hay asesinatos entre jugadores en el feed reciente.</EmptyState>
            </div>
          )}
          <Link href="/actividad" className="btn-mc-outline mt-5">
            Ver toda la actividad
          </Link>
        </section>
      </div>
    </div>
  );
}
