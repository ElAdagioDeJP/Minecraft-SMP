"use client";

import { useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Bomb, Check, Flame, Gauge, PartyPopper, Shield, Skull, TriangleAlert, Wrench, X } from "lucide-react";
import type { PrankLevel } from "./types";

export const LEVEL_SIGILS: Record<string, typeof Shield> = {
  shield: Shield,
  party: PartyPopper,
  wrench: Wrench,
  bomb: Bomb,
  skull: Skull,
};

export function FlameRow({ level }: { level: number }) {
  return (
    <span className="flame-row" role="img" aria-label={`Intensidad de fuego ${level} de 5`}>
      {Array.from({ length: 5 }, (_, i) => (
        <Flame key={i} className={`icon icon-xs${i < level ? " flame-on" : ""}`} aria-hidden="true" />
      ))}
    </span>
  );
}

export function PranksTabs({ levels }: { levels: PrankLevel[] }) {
  const [active, setActive] = useState<number>(levels[0]?.id ?? 1);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const activate = (level: number, focus = false) => {
    setActive(level);
    if (focus) {
      const idx = levels.findIndex((l) => l.id === level);
      tabRefs.current[idx]?.focus();
    }
  };

  const handleKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const idx = levels.findIndex((l) => l.id === active);
    let next: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (idx + 1) % levels.length;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = (idx - 1 + levels.length) % levels.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = levels.length - 1;
    if (next !== null) {
      e.preventDefault();
      activate(levels[next].id, true);
    }
  };

  return (
    <div className="tabs" id="prankExplorer">
      <div className="tabs-list prank-tabs" role="tablist" aria-label="Niveles de prank (Escala de Perfil)" onKeyDown={handleKey}>
        {levels.map((level, i) => {
          const isActive = level.id === active;
          const Sigil = LEVEL_SIGILS[level.sigil ?? "shield"] ?? Shield;
          return (
            <button
              key={level.id}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`tab-prank-${level.id}`}
              aria-controls={`panel-prank-${level.id}`}
              aria-selected={isActive}
              tabIndex={isActive ? 0 : -1}
              data-level={level.id}
              className={`tabs-trigger prank-tab${isActive ? " is-active" : ""}`}
              onClick={() => activate(level.id)}
              style={{ ["--lvl" as string]: level.color } as CSSProperties}
            >
              <Sigil className="icon icon-sm" aria-hidden="true" />
              <span className="pt-num">{level.id}</span>
              <span className="pt-name">{level.name}</span>
            </button>
          );
        })}
      </div>

      {levels.map((level) => {
        const isActive = level.id === active;
        const Sigil = LEVEL_SIGILS[level.sigil ?? "shield"] ?? Shield;
        return (
          <div
            key={level.id}
            className={`tabs-content prank-panel${isActive ? " is-active" : ""}`}
            role="tabpanel"
            id={`panel-prank-${level.id}`}
            aria-labelledby={`tab-prank-${level.id}`}
            data-level={level.id}
            hidden={!isActive}
            style={{ ["--lvl" as string]: level.color } as CSSProperties}
          >
            <div className="card prank-card">
              <div className="prank-grid">
                <div>
                  <div className="prank-head">
                    <span className="icon-box" aria-hidden="true">
                      <Sigil className="icon" />
                    </span>
                    <h3 className="prank-title">
                      {level.name}
                      {level.id === 5 ? <span className="prank-title-sub"> (Pranks Extremas)</span> : null}
                    </h3>
                    <span className="badge badge-lvl">Nivel {level.id}</span>
                    {level.tag ? <span className="badge badge-outline">{level.tag}</span> : null}
                    {level.id >= 4 ? <span className="badge badge-destructive">Aprobación del admin</span> : null}
                  </div>

                  <p className="prank-limit">
                    <Gauge className="icon icon-sm" aria-hidden="true" />
                    {level.limit}
                    <FlameRow level={level.id} />
                  </p>
                  <p className="prank-desc">{level.desc}</p>

                  {level.waiver ? (
                    <div className="alert alert-destructive pp-waiver" role="note">
                      <TriangleAlert className="icon" aria-hidden="true" />
                      <div>
                        <h4 className="alert-title">Juramento EC4 al elegir este nivel</h4>
                        <p className="alert-desc">{level.waiver}</p>
                      </div>
                    </div>
                  ) : null}

                  <div className="prank-cols">
                    <div className="prank-col prank-yes">
                      <h4>
                        <Check className="icon icon-sm" aria-hidden="true" /> Sí se puede
                      </h4>
                      <ul>
                        {level.allowed.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="prank-col prank-no">
                      <h4>
                        <X className="icon icon-sm" aria-hidden="true" /> No se puede
                      </h4>
                      <ul>
                        {level.not_allowed.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
