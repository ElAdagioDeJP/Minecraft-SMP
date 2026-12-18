"use client";

import { Compass, Eye, Flag, Flame, Lock, RefreshCw, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { AlertBox, Badge, Skeleton } from "@/components/ui";
import { getEndRaw } from "@/lib/api-client";
import type { EndStatus } from "@/lib/types";

interface NormalizedEnd {
  status: EndStatus | null;
  known: boolean;
}

function normalizeEnd(raw: unknown): NormalizedEnd {
  if (!raw || typeof raw !== "object") return { status: null, known: false };
  const record = raw as Record<string, unknown>;
  const candidates = [record, record.end, record.status, record.data];
  for (const candidate of candidates) {
    if (candidate && typeof candidate === "object") {
      const obj = candidate as Record<string, unknown>;
      if (typeof obj.locked === "boolean" || typeof obj.unlocked === "boolean") {
        const unlocked = typeof obj.unlocked === "boolean" ? obj.unlocked : !(obj.locked ?? true);
        return {
          status: {
            locked: typeof obj.locked === "boolean" ? obj.locked : !unlocked,
            unlocked,
            known: typeof obj.known === "boolean" ? obj.known : false,
            unlocked_at: typeof obj.unlocked_at === "number" ? obj.unlocked_at : null,
            hint: typeof obj.hint === "string" ? obj.hint : undefined,
            now: typeof obj.now === "number" ? obj.now : undefined,
          },
          known: true,
        };
      }
    }
  }
  return { status: null, known: false };
}

const END_RULES = [
  {
    icon: Lock,
    title: "End bloqueado absolutamente",
    text: "El portal del End permanece cerrado: no se puede colocar ningún ojo de ender mientras esté bloqueado.",
  },
  {
    icon: Flame,
    title: "Nether abierto desde el día 1",
    text: "La dimensión del Nether está disponible desde el primer día del servidor, con sus propias estructuras protegidas.",
  },
  {
    icon: Flag,
    title: "Expedición especial tras el 7 de enero",
    text: "La apertura del End será mediante una expedición especial organizada por la Administración después del 7 de enero.",
  },
  {
    icon: Eye,
    title: "Requisitos en su momento",
    text: "Los requisitos y detalles de la expedición se revelan en su momento por la Administración. Hasta entonces, el End sigue cerrado.",
  },
];

export default function EndPage() {
  const [end, setEnd] = useState<NormalizedEnd | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getEndRaw()
      .then((raw) => {
        if (cancelled) return;
        setEnd(normalizeEnd(raw));
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "No se pudo consultar el estado del End.");
        setEnd({ status: null, known: false });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  const status = end?.status ?? null;
  const isUnlocked = Boolean(status?.unlocked);

  return (
    <div data-testid="end-view" className="grid gap-8">
      <header>
        <h1 className="font-silk flex items-center gap-2 text-2xl font-bold text-white sm:text-3xl">
          <Sparkles className="h-8 w-8 text-[#fbbf24]" aria-hidden /> El End
        </h1>
        <p className="mt-2 max-w-2xl text-base leading-7 text-[#d4d4d8]">
          El portal del End permanece cerrado. Su apertura será una expedición especial organizada por la Administración.
        </p>
      </header>

      <section data-testid="end-status" aria-labelledby="end-estado-titulo" className="card-parchment p-5 pt-10 sm:p-6 sm:pt-11">
        {loading && !end ? (
          <div aria-busy="true" className="grid gap-3">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-20 w-full" />
            <p className="sr-only">Comprobando el estado del End…</p>
          </div>
        ) : (
          <div className="grid gap-4">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex h-16 w-16 shrink-0 items-center justify-center border border-black bg-[#18181b] text-[#fbbf24] shadow-sm">
                <Lock className="h-8 w-8" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <h2 id="end-estado-titulo" className="font-silk text-xl font-bold text-white sm:text-2xl">
                  {error && !status
                    ? "No se pudo comprobar el estado"
                    : isUnlocked
                      ? "El End está abierto"
                      : "El End está bloqueado"}
                </h2>
                <p className="mt-1">
                  <Badge variant={isUnlocked ? "green" : "gold"}>
                    <Lock className="h-4 w-4" aria-hidden />
                    {isUnlocked ? "Portal abierto" : "Portal bloqueado"}
                  </Badge>
                </p>
              </div>
              <button type="button" className="btn-mc-secondary" onClick={() => setReloadTick((tick) => tick + 1)} disabled={loading}>
                <RefreshCw className="h-4 w-4" aria-hidden /> Actualizar estado
              </button>
            </div>
            <p className="text-base leading-7 text-[#e4e4e7]">
              {isUnlocked
                ? "La expedición especial de la Administración ha abierto el portal del End. Sigue las indicaciones de la Administración durante la expedición."
                : "El portal del End está bloqueado absolutamente: no se puede colocar ningún ojo de ender mientras permanezca cerrado. El Nether, en cambio, está abierto desde el día 1."}
            </p>
            {status?.hint ? <p className="border border-black bg-[#18181b] p-3 text-sm leading-6 text-[#d4d4d8]">{status.hint}</p> : null}
            {error ? (
              <AlertBox title="No se pudo consultar el estado en vivo">{error} Las reglas de esta página siguen siendo las vigentes.</AlertBox>
            ) : null}
          </div>
        )}
      </section>

      <section aria-labelledby="end-reglas-titulo" className="grid gap-4">
        <h2 id="end-reglas-titulo" className="font-silk flex items-center gap-2 text-xl font-bold text-white sm:text-2xl">
          <Compass className="h-6 w-6 text-[#e4e4e7]" aria-hidden /> Cómo funciona El End
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          {END_RULES.map((rule) => {
            const Icon = rule.icon;
            return (
              <article key={rule.title} className="card-mc p-5">
                <span className="inline-flex h-12 w-12 items-center justify-center border border-black bg-[#27272a] text-white shadow-sm">
                  <Icon className="h-6 w-6" aria-hidden />
                </span>
                <h3 className="font-silk mt-3 text-base font-bold leading-6 text-white">{rule.title}</h3>
                <p className="mt-2 text-sm leading-6 text-[#d4d4d8]">{rule.text}</p>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
