"use client";

import { Flag, Pickaxe } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

const STORAGE_KEY = "vc_intro_seen";
const BREAK_AT = 100;
/* Minado automático: el pico golpea solo; click/hold acelera. */
const AUTO_MINE_MS = 2600;

/* Etapas de grietas estilo vanilla destroy_stage_0..9 (10 niveles progresivos). */
const CRACK_PATHS = [
  "M48 22 L52 36",
  "M52 36 L44 50",
  "M44 50 L54 62",
  "M54 62 L50 78",
  "M44 50 L30 58",
  "M52 36 L66 44",
  "M30 58 L22 70",
  "M66 44 L78 52",
  "M54 62 L68 74",
  "M50 78 L58 90",
];

function CrackLayers({ progress }: { progress: number }) {
  const shown = progress <= 0 ? 0 : Math.min(10, Math.floor(progress / 10) + 1);
  if (!shown) return null;
  return (
    <svg viewBox="0 0 100 100" className="intro-crack pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true" focusable="false">
      {CRACK_PATHS.slice(0, shown).map((d, index) => (
        <path
          key={index}
          d={d}
          fill="none"
          stroke="#1d1208"
          strokeWidth={1.6 + index * 0.22}
          strokeLinejoin="miter"
          opacity={0.45 + index * 0.06}
        />
      ))}
      {shown >= 9 ? (
        <g fill="#1d1208">
          <rect x="28" y="36" width="8" height="6" />
          <rect x="62" y="58" width="9" height="6" />
          <rect x="46" y="72" width="7" height="6" />
        </g>
      ) : null}
    </svg>
  );
}

type Phase = "mine" | "exploding" | "leaving";

export function IntroOverlay() {
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>("mine");
  const [progress, setProgress] = useState(0);
  const [holding, setHolding] = useState(false);
  const [burstKey, setBurstKey] = useState(0);
  const rafRef = useRef<number | null>(null);
  const timersRef = useRef<number[]>([]);
  const lastTickRef = useRef(0);
  const blockRef = useRef<HTMLButtonElement>(null);
  const progressRef = useRef(0);
  const phaseRef = useRef<Phase>("mine");
  const holdingRef = useRef(false);
  const lastStageRef = useRef(0);

  const later = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const close = useCallback(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      /* sin localStorage: se cierra igualmente */
    }
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    holdingRef.current = false;
    setHolding(false);
    setOpen(false);
  }, []);

  const beginBreak = useCallback(() => {
    if (phaseRef.current !== "mine") return;
    phaseRef.current = "exploding";
    setPhase("exploding");
    holdingRef.current = false;
    setHolding(false);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    setBurstKey((key) => key + 1);
    later(() => {
      phaseRef.current = "leaving";
      setPhase("leaving");
    }, 450);
    later(close, 780);
  }, [close, later]);

  const applyProgress = useCallback(
    (next: number) => {
      const clamped = Math.min(BREAK_AT, Math.max(0, next));
      progressRef.current = clamped;
      setProgress(clamped);
      const stage = Math.floor(clamped / 25);
      if (stage > lastStageRef.current) {
        lastStageRef.current = stage;
        setBurstKey((key) => key + 1);
      }
      if (clamped >= BREAK_AT) beginBreak();
    },
    [beginBreak],
  );

  /* Decidir visibilidad en el cliente (evita mismatch SSR). */
  useEffect(() => {
    let seen: string | null = null;
    try {
      seen = window.localStorage.getItem(STORAGE_KEY);
    } catch {
      seen = "1";
    }
    if (seen === "1") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      try {
        window.localStorage.setItem(STORAGE_KEY, "1");
      } catch {
        /* ignorar */
      }
      return;
    }
    setOpen(true);
  }, []);

  /* Bloquear scroll mientras está abierto. */
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  /* Minado automático: el pico golpea solo; mantener pulsado acelera x2. */
  useEffect(() => {
    if (!open || phase !== "mine") return;
    blockRef.current?.focus({ preventScroll: true });
    lastTickRef.current = performance.now();
    const tick = (now: number) => {
      const delta = now - lastTickRef.current;
      lastTickRef.current = now;
      const rate = holdingRef.current ? 2 : 1;
      applyProgress(progressRef.current + (delta / AUTO_MINE_MS) * 100 * rate);
      if (phaseRef.current === "mine") {
        rafRef.current = requestAnimationFrame(tick);
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    };
  }, [open, phase, applyProgress]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const tapBlock = useCallback(() => {
    if (phaseRef.current !== "mine") return;
    setBurstKey((key) => key + 1);
    applyProgress(progressRef.current + 10);
  }, [applyProgress]);

  const startHolding = useCallback(() => {
    if (phaseRef.current !== "mine") return;
    holdingRef.current = true;
    setHolding(true);
  }, []);

  const stopHolding = useCallback(() => {
    holdingRef.current = false;
    setHolding(false);
  }, []);

  if (!open) return null;

  const stage = Math.min(9, Math.floor(progress / 10));

  return (
    <div
      data-testid="intro-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Bienvenida a Venecoland Remaster"
      className={`fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-background p-4 transition-opacity duration-300 ${
        phase === "leaving" ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      <button
        type="button"
        data-testid="intro-skip"
        onClick={close}
        className="btn-mc-secondary absolute right-4 top-4 z-10 min-h-10"
      >
        <Flag className="h-4 w-4" aria-hidden />
        Saltar
      </button>

      <div className="intro-fade-in flex w-full max-w-xl flex-col items-center py-14 text-center">
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">Venecoland Remaster</p>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">Rompe el bloque</h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-muted-foreground">
          El pico está rompiendo el bloque de tierra. Toca el bloque para acelerarlo.
        </p>

        <div className="relative mt-10 px-16 sm:px-24">
          {/* Pico animado entrando por la derecha y golpeando */}
          <span className="intro-pickaxe-swing pointer-events-none absolute -right-2 top-2 z-10 text-zinc-300 sm:-right-6 sm:top-4" aria-hidden="true">
            <Pickaxe className="h-24 w-24 sm:h-32 sm:w-32" strokeWidth={1.4} />
          </span>

          {/* Partículas al impactar (se re-montan en cada etapa/golpe) */}
          {burstKey > 0 && phase === "mine" ? (
            <div key={burstKey} className="pointer-events-none absolute inset-0 z-10" aria-hidden>
              {[
                { left: "30%", top: "38%", dx: "-42px", dy: "74px", color: "#a16207" },
                { left: "46%", top: "30%", dx: "-12px", dy: "92px", color: "#854d0e" },
                { left: "62%", top: "36%", dx: "20px", dy: "84px", color: "#a16207" },
                { left: "52%", top: "52%", dx: "38px", dy: "68px", color: "#713f12" },
                { left: "38%", top: "58%", dx: "-30px", dy: "64px", color: "#ca8a04" },
              ].map((particle, index) => (
                <span
                  key={index}
                  className="intro-particle-burst"
                  style={
                    {
                      left: particle.left,
                      top: particle.top,
                      backgroundColor: particle.color,
                      "--dx": particle.dx,
                      "--dy": particle.dy,
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
          ) : null}

          <button
            ref={blockRef}
            type="button"
            data-testid="intro-block"
            aria-label="Bloque de tierra. Tócalo para acelerar el minado."
            aria-describedby="intro-mine-hint"
            onClick={tapBlock}
            onPointerDown={() => startHolding()}
            onPointerUp={stopHolding}
            onPointerLeave={stopHolding}
            onPointerCancel={stopHolding}
            onKeyDown={(event) => {
              if ((event.key === "Enter" || event.key === " ") && !event.repeat) {
                event.preventDefault();
                startHolding();
              }
            }}
            onKeyUp={(event) => {
              if (event.key === "Enter" || event.key === " ") stopHolding();
            }}
            className={`relative block touch-none select-none ${phase === "exploding" ? "intro-explode" : ""} ${burstKey > 0 && phase === "mine" ? "intro-block-hit" : ""}`}
            style={{ WebkitTapHighlightColor: "transparent" }}
          >
            <img
              src="/images/grass-block.svg"
              alt=""
              draggable={false}
              className="h-48 w-48 [image-rendering:pixelated] drop-shadow-sm sm:h-60 sm:w-60"
            />
            <CrackLayers progress={progress} />
          </button>
        </div>

        <div className="mt-8 w-full max-w-sm">
          <div
            role="progressbar"
            aria-label="Progreso de minado"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress)}
            className="h-2 w-full overflow-hidden rounded-full bg-muted"
          >
            <span className="block h-full rounded-full bg-primary transition-[width] duration-150" style={{ width: `${progress}%` }} />
          </div>
          <p id="intro-mine-hint" className="mt-3 flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Pickaxe className="h-4 w-4" aria-hidden />
            {progress >= 100 ? "¡Bloque roto!" : progress >= 70 ? "Casi… un último golpe" : "Rompiendo el bloque…"}
          </p>
        </div>
      </div>
    </div>
  );
}
