"use client";

import { Check, TriangleAlert, X } from "lucide-react";
import { useId } from "react";
import type { PrankLevel } from "@/lib/types";
import { ArepaEmblem } from "./ArepaEmblem";
import { FlameEffect } from "./FlameEffect";

export function PrankLevelCard({ level }: { level: PrankLevel }) {
  const titleId = useId();
  const isExtremeLevel = level.id === 5;

  return (
    <article data-testid="prank-level-card" data-level={level.id} aria-labelledby={titleId} className="card-mc flex flex-col gap-4 p-5">
      <div className="flex items-start gap-3">
        <ArepaEmblem level={level.id} color={level.color} size={44} testId="prank-emblem" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 id={titleId} className="text-base font-semibold tracking-tight text-foreground">
              {level.name}
            </h3>
            <span
              className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium text-foreground"
              style={{ borderColor: `${level.color}66`, backgroundColor: `${level.color}1f` }}
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: level.color }} aria-hidden />
              Nivel {level.id}
            </span>
            {level.tag ? <span className="badge-mc">{level.tag}</span> : null}
          </div>
          {level.limit ? <p className="mt-1.5 text-sm text-muted-foreground">{level.limit}</p> : null}
        </div>
        <span data-testid="prank-flames" aria-hidden="true" className="pt-1">
          <FlameEffect level={level.id} size={13} />
        </span>
      </div>

      {level.desc ? <p className="text-sm leading-6 text-zinc-300">{level.desc}</p> : null}

      <div className="grid gap-4">
        {level.allowed?.length ? (
          <div>
            <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Permitido</h4>
            <ul className="mt-2 grid gap-2">
              {level.allowed.map((item, index) => (
                <li key={index} className="flex items-start gap-2 text-sm leading-6 text-zinc-200">
                  <Check className="mt-1 h-4 w-4 shrink-0 text-emerald-400" aria-hidden />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {level.not_allowed?.length ? (
          <div>
            <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">No permitido</h4>
            <ul className="mt-2 grid gap-2">
              {level.not_allowed.map((item, index) => (
                <li key={index} className="flex items-start gap-2 text-sm leading-6 text-zinc-300">
                  <X className="mt-1 h-4 w-4 shrink-0 text-red-400" aria-hidden />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      {isExtremeLevel && level.warning ? (
        <div
          data-testid="prank-warning"
          role="note"
          className="flex items-start gap-3 rounded-lg border border-red-500/40 bg-red-500/10 p-3.5"
        >
          <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-300" aria-hidden />
          <div>
            <h4 className="text-sm font-semibold text-red-200">Juramento EC4</h4>
            <p className="mt-1.5 text-sm leading-6 text-red-100/85">{level.warning}</p>
          </div>
        </div>
      ) : null}
    </article>
  );
}
