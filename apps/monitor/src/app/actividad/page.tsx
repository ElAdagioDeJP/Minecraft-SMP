"use client";

import { Activity, Award, Gamepad2, RefreshCw, Skull, Swords } from "lucide-react";
import { useEffect, useState } from "react";
import { AlertBox, Badge, EmptyState, Skeleton } from "@/components/ui";
import { getActivity } from "@/lib/api-client";
import { fmtDate, fmtDur, fmtNum } from "@/lib/format";
import type { RecentFeeds } from "@/lib/types";

function normalizeFeeds(raw: unknown): RecentFeeds {
  const record = (raw ?? {}) as Record<string, unknown>;
  const inner = (record.recent ?? record) as Record<string, unknown>;
  const pick = <T,>(key: string): T[] => (Array.isArray(inner[key]) ? (inner[key] as T[]) : []);
  return {
    deaths: pick("deaths"),
    pvp: pick("pvp"),
    sessions: pick("sessions"),
    advancements: pick("advancements"),
  };
}

function FeedSection({
  testId,
  title,
  icon: Icon,
  count,
  children,
  emptyTitle,
}: {
  testId: string;
  title: string;
  icon: typeof Skull;
  count: number;
  children: React.ReactNode;
  emptyTitle: string;
}) {
  const headingId = `${testId}-titulo`;
  return (
    <section data-testid={testId} aria-labelledby={headingId} className="card-mc p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={headingId} className="font-silk flex items-center gap-2 text-lg font-bold text-white">
          <Icon className="h-6 w-6 text-[#e4e4e7]" aria-hidden /> {title}
        </h2>
        <Badge variant="stone">
          {fmtNum(count)} {count === 1 ? "registro" : "registros"}
        </Badge>
      </div>
      <div className="mt-4">{count ? children : <EmptyState title={emptyTitle} />}</div>
    </section>
  );
}

export default function ActivityPage() {
  const [feeds, setFeeds] = useState<RecentFeeds | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const load = async (silent: boolean) => {
      if (!silent) setLoading(true);
      try {
        const raw = await getActivity();
        if (cancelled) return;
        setFeeds(normalizeFeeds(raw));
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "No se pudo cargar la actividad.");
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

  if (loading && !feeds) {
    return (
      <div className="grid gap-6" aria-busy="true">
        <Skeleton className="h-16 w-full" />
        <div className="grid gap-6 lg:grid-cols-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-64 w-full" />
          ))}
        </div>
        <p className="sr-only">Cargando actividad…</p>
      </div>
    );
  }

  if (!feeds) {
    return (
      <div className="grid gap-5">
        <h1 className="font-silk text-2xl font-bold text-white sm:text-3xl">Actividad</h1>
        <AlertBox title="No se pudo cargar la actividad">
          <p>{error ?? "No se pudo contactar el servidor."}</p>
          <button type="button" className="btn-mc mt-4" onClick={() => setReloadTick((tick) => tick + 1)}>
            <RefreshCw className="h-4 w-4" aria-hidden /> Reintentar
          </button>
        </AlertBox>
      </div>
    );
  }

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-silk flex items-center gap-2 text-2xl font-bold text-white sm:text-3xl">
            <Activity className="h-8 w-8 text-[#e4e4e7]" aria-hidden /> Actividad
          </h1>
          <p className="mt-2 max-w-2xl text-base leading-7 text-[#d4d4d8]">
            Lo último que ha pasado en el mundo: muertes, PvP, sesiones y avances de la comunidad.
          </p>
        </div>
        <button type="button" className="btn-mc-secondary" onClick={() => setReloadTick((tick) => tick + 1)}>
          <RefreshCw className="h-4 w-4" aria-hidden /> Actualizar
        </button>
      </div>

      {error ? <AlertBox title="No se pudo actualizar la actividad">{error} Se muestran los últimos datos disponibles.</AlertBox> : null}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <FeedSection testId="feed-deaths" title="Muertes" icon={Skull} count={feeds.deaths.length} emptyTitle="Sin muertes recientes">
          <ul className="grid gap-3">
            {feeds.deaths.map((death, index) => (
              <li key={index} className="border border-black bg-[#27272a] p-3">
                <p className="text-sm font-semibold leading-6 text-white">{death.message}</p>
                <p className="mt-1 text-xs text-[#a1a1aa]">
                  {death.victim ? `${death.victim} · ` : ""}
                  {fmtDate(death.ts)}
                  {death.weapon ? ` · ${death.weapon}` : death.killer_mob ? ` · ${death.killer_mob}` : ""}
                </p>
              </li>
            ))}
          </ul>
        </FeedSection>

        <FeedSection testId="feed-pvp" title="PvP" icon={Swords} count={feeds.pvp.length} emptyTitle="Sin PvP reciente">
          <ul className="grid gap-3">
            {feeds.pvp.map((kill, index) => (
              <li key={index} className="border border-black bg-[#27272a] p-3">
                <p className="text-sm font-semibold leading-6 text-white">{kill.message}</p>
                <p className="mt-1 text-xs text-[#a1a1aa]">
                  {kill.killer_player} eliminó a {kill.victim} · {fmtDate(kill.ts)}
                  {kill.weapon ? ` · ${kill.weapon}` : ""}
                </p>
              </li>
            ))}
          </ul>
        </FeedSection>

        <FeedSection testId="feed-sessions" title="Sesiones" icon={Gamepad2} count={feeds.sessions.length} emptyTitle="Sin sesiones recientes">
          <ul className="grid gap-3">
            {feeds.sessions.map((session, index) => (
              <li key={index} className="flex flex-wrap items-center justify-between gap-3 border border-black bg-[#27272a] p-3">
                <div className="min-w-0">
                  <p className="truncate font-bold text-white">{session.player}</p>
                  <p className="mt-1 text-xs text-[#a1a1aa]">
                    Entró {fmtDate(session.join_ts)}
                    {session.leave_ts ? ` · Salió ${fmtDate(session.leave_ts)}` : ""}
                  </p>
                </div>
                {session.leave_ts || session.seconds !== null ? (
                  <Badge variant="stone">
                    <Gamepad2 className="h-4 w-4" aria-hidden /> {session.seconds !== null && session.seconds !== undefined ? fmtDur(session.seconds) : "—"}
                  </Badge>
                ) : (
                  <Badge variant="green">En línea</Badge>
                )}
              </li>
            ))}
          </ul>
        </FeedSection>

        <FeedSection testId="feed-advancements" title="Avances" icon={Award} count={feeds.advancements.length} emptyTitle="Sin avances recientes">
          <ul className="grid gap-3">
            {feeds.advancements.map((advancement, index) => (
              <li key={index} className="flex flex-wrap items-center justify-between gap-3 border border-black bg-[#27272a] p-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold leading-6 text-white">{advancement.advancement}</p>
                  <p className="mt-1 text-xs text-[#a1a1aa]">
                    {advancement.player} · {fmtDate(advancement.ts)}
                  </p>
                </div>
                {advancement.kind ? <Badge>{advancement.kind}</Badge> : null}
              </li>
            ))}
          </ul>
        </FeedSection>
      </div>
    </div>
  );
}
