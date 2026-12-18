"use client";

import {
  Activity,
  Calendar,
  Check,
  ChevronDown,
  Crown,
  Flame,
  Lock,
  Map,
  RefreshCw,
  Scale,
  Shield,
  Sparkles,
  Swords,
  TriangleAlert,
  Users,
} from "lucide-react";
import type { ComponentType } from "react";
import { useEffect, useMemo, useState } from "react";
import { FlameEffect } from "@/components/FlameEffect";
import { PrankLevelCard } from "@/components/PrankLevelCard";
import { AlertBox, Badge, Skeleton } from "@/components/ui";
import { getRules } from "@/lib/api-client";
import { prankLevelsFromRules } from "@/lib/prank";
import type { RulesData } from "@/lib/types";

const ICONS: Record<string, ComponentType<{ className?: string; "aria-hidden"?: boolean }>> = {
  flame: Flame,
  lock: Lock,
  shield: Shield,
  calendar: Calendar,
  users: Users,
  map: Map,
  swords: Swords,
  activity: Activity,
  scale: Scale,
};

function RuleIcon({ name, className }: { name?: string; className?: string }) {
  const Icon = (name && ICONS[name.toLowerCase()]) || Sparkles;
  return <Icon className={className} aria-hidden />;
}

export default function RulesPage() {
  const [rules, setRules] = useState<RulesData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getRules()
      .then((data) => {
        if (cancelled) return;
        setRules(data);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "No se pudieron cargar las reglas.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  const levels = useMemo(() => prankLevelsFromRules(rules), [rules]);
  const sections = rules?.sections ?? [];
  const highlights = rules?.highlights ?? [];
  const ranks = rules?.ranks ?? [];
  const events = rules?.events ?? [];

  const toggleSection = (id: string) => {
    setClosed((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (loading && !rules) {
    return (
      <div className="grid gap-6" aria-busy="true">
        <Skeleton className="h-20 w-full" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-36 w-full" />
          ))}
        </div>
        <Skeleton className="h-72 w-full" />
        <div className="grid gap-5 lg:grid-cols-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-80 w-full" />
          ))}
        </div>
        <p className="sr-only">Cargando reglas…</p>
      </div>
    );
  }

  if (!rules) {
    return (
      <div className="grid gap-5">
        <h1 className="font-silk text-2xl font-bold text-white sm:text-3xl">Reglas y rangos</h1>
        <AlertBox title="No se pudieron cargar las reglas">
          <p>{error ?? "No se pudo contactar el servidor."}</p>
          <button type="button" className="btn-mc mt-4" onClick={() => setReloadTick((tick) => tick + 1)}>
            <RefreshCw className="h-4 w-4" aria-hidden /> Reintentar
          </button>
        </AlertBox>
      </div>
    );
  }

  return (
    <div data-testid="rules-content" className="grid gap-10">
      <header>
        <p className="flex flex-wrap items-center gap-2">
          <Badge variant="gold">
            <Scale className="h-4 w-4" aria-hidden /> {rules.scale_name || "Escala de Perfil"} v{rules.version || "—"}
          </Badge>
          {rules.updated ? <Badge>Actualizado {rules.updated}</Badge> : null}
        </p>
        <h1 className="font-silk mt-4 text-2xl font-bold text-white sm:text-3xl">Reglas y rangos</h1>
        {rules.tagline ? <p className="font-pixel mt-2 text-lg font-semibold text-[#e4e4e7]">{rules.tagline}</p> : null}
        {rules.philosophy ? <p className="mt-3 max-w-3xl text-base leading-7 text-[#d4d4d8]">{rules.philosophy}</p> : null}
      </header>

      {highlights.length ? (
        <section aria-label="Ideas clave">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {highlights.map((highlight, index) => (
              <article key={index} className="card-mc p-5">
                <span className="inline-flex h-12 w-12 items-center justify-center border border-black bg-[#27272a] text-white shadow-sm">
                  <RuleIcon name={highlight.icon} className="h-6 w-6" />
                </span>
                <h2 className="font-silk mt-3 text-base font-bold leading-6 text-white">{highlight.title}</h2>
                <p className="mt-2 text-sm leading-6 text-[#d4d4d8]">{highlight.text}</p>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {sections.length ? (
        <section aria-labelledby="secciones-titulo" className="grid gap-4">
          <h2 id="secciones-titulo" className="font-silk text-xl font-bold text-white sm:text-2xl">
            Reglas generales
          </h2>
          <div className="grid gap-4">
            {sections.map((section) => {
              const id = section.id || section.title;
              const isOpen = !closed.has(id);
              const buttonId = `regla-${id}-btn`;
              const panelId = `regla-${id}-panel`;
              return (
                <article key={id} data-testid="accordion-item" className="card-mc overflow-hidden">
                  <h3>
                    <button
                      type="button"
                      id={buttonId}
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => toggleSection(id)}
                      className="flex min-h-14 w-full items-center gap-3 bg-[#27272a] px-4 py-3 text-left text-white hover:bg-[#27272a] sm:px-5"
                    >
                      <RuleIcon name={section.icon} className="h-6 w-6 shrink-0 text-[#e4e4e7]" />
                      <span className="font-silk min-w-0 flex-1 text-base font-bold leading-7 sm:text-lg">{section.title}</span>
                      <ChevronDown className={`h-6 w-6 shrink-0 transition-transform duration-150 ${isOpen ? "rotate-180" : ""}`} aria-hidden />
                    </button>
                  </h3>
                  {isOpen ? (
                    <div id={panelId} role="region" aria-labelledby={buttonId} className="p-4 sm:p-5">
                      <ul className="grid gap-3">
                        {section.rules.map((rule, index) => (
                          <li key={index} className="flex items-start gap-3 text-sm leading-6 text-[#e4e4e7]">
                            <span aria-hidden className="mt-2 h-3 w-3 shrink-0 border border-black bg-[#fafafa]" />
                            <span>{rule}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        </section>
      ) : null}

      <section aria-labelledby="pranks-titulo" className="grid gap-5">
        <div className="max-w-3xl">
          <p className="font-silk text-sm font-bold uppercase tracking-[0.14em] text-[#fbbf24]">Escala de Perfil · Niveles 1 a 5</p>
          <h2 id="pranks-titulo" className="font-silk mt-2 flex items-center gap-3 text-xl font-bold text-white sm:text-2xl">
            <FlameEffect level={3} size={44} />
            Bromas según tu nivel
          </h2>
          {rules.pranks?.intro ? <p className="mt-3 text-base leading-7 text-[#d4d4d8]">{rules.pranks.intro}</p> : null}
          {rules.pranks?.rules?.length ? (
            <ul className="mt-4 grid gap-2">
              {rules.pranks.rules.map((rule, index) => (
                <li key={index} className="flex items-start gap-2 text-sm leading-6 text-[#e4e4e7]">
                  <Check className="mt-1 h-4 w-4 shrink-0 text-[#e4e4e7]" aria-hidden />
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <div className="grid items-start gap-6 md:grid-cols-2 xl:grid-cols-3">
          {levels.map((level) => (
            <PrankLevelCard key={level.id} level={level} />
          ))}
        </div>
      </section>

      {ranks.length ? (
        <section aria-labelledby="rangos-titulo" className="grid gap-4">
          <h2 id="rangos-titulo" className="font-silk text-xl font-bold text-white sm:text-2xl">
            Rangos
          </h2>
          <div className="grid gap-5 md:grid-cols-2">
            {ranks.map((rank, index) => (
              <article key={index} data-testid="rank-card" className="card-mc p-5 sm:p-6">
                <div className="flex flex-wrap items-center gap-3">
                  <span
                    className="inline-flex h-12 w-12 items-center justify-center border border-black text-black shadow-sm"
                    style={{ backgroundColor: rank.color || "#d4d4d8" }}
                    aria-hidden
                  >
                    <Crown className="h-6 w-6" aria-hidden />
                  </span>
                  <div>
                    <h3 className="font-press text-sm leading-6 text-white">{rank.name}</h3>
                    {rank.tag ? <p className="font-pixel text-base font-bold" style={{ color: rank.color || "#d4d4d8" }}>{rank.tag}</p> : null}
                  </div>
                </div>
                {rank.req ? <p className="mt-4 text-sm leading-6 text-[#d4d4d8]">{rank.req}</p> : null}
                {rank.perks?.length ? (
                  <ul className="mt-3 grid gap-2">
                    {rank.perks.map((perk, perkIndex) => (
                      <li key={perkIndex} className="flex items-start gap-2 text-sm leading-6 text-[#e4e4e7]">
                        <Check className="mt-1 h-4 w-4 shrink-0 text-[#e4e4e7]" aria-hidden />
                        <span>{perk}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {rules.warnings?.text ? (
        <section aria-labelledby="amonestaciones-titulo" className="card-parchment p-5 pt-10 sm:p-6 sm:pt-11">
          <h2 id="amonestaciones-titulo" className="font-silk flex items-center gap-2 text-xl font-bold text-[#fbbf24]">
            <TriangleAlert className="h-6 w-6 shrink-0" aria-hidden /> Amonestaciones
          </h2>
          {rules.warnings.max_valid ? (
            <p className="font-pixel mt-3 inline-block border border-black bg-[#18181b] px-3 py-1 text-lg font-bold text-white">
              Máximo {rules.warnings.max_valid} amonestaciones válidas
            </p>
          ) : null}
          <p className="mt-4 text-sm leading-6 text-[#e4e4e7]">{rules.warnings.text}</p>
          {rules.warnings.examples?.length ? (
            <ul className="mt-4 grid gap-2">
              {rules.warnings.examples.map((example, index) => (
                <li key={index} className="flex items-start gap-2 text-sm leading-6 text-[#d4d4d8]">
                  <span aria-hidden className="mt-2 h-3 w-3 shrink-0 border border-black bg-[#fbbf24]" />
                  <span>{example}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      {events.length ? (
        <section aria-labelledby="eventos-titulo" className="grid gap-4">
          <h2 id="eventos-titulo" className="font-silk text-xl font-bold text-white sm:text-2xl">
            Eventos del servidor
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {events.map((event, index) => (
              <article key={index} data-testid="event-card" className="card-mc p-5">
                <p className="flex items-center gap-2 text-[#e4e4e7]">
                  <Calendar className="h-5 w-5" aria-hidden />
                  <span className="font-silk text-xs font-bold uppercase tracking-wide">{event.when || "Próximamente"}</span>
                </p>
                <h3 className="font-silk mt-2 text-base font-bold leading-6 text-white">{event.name}</h3>
                {event.reward ? <p className="mt-2 text-sm leading-6 text-[#d4d4d8]">{event.reward}</p> : null}
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
