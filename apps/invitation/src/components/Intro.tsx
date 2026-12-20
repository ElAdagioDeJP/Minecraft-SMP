"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";

/** Etapas vanilla destroy_stage_0..9: 10 golpes/grietas acumulativas a pantalla completa. */
const MAX_STAGE = 10;

const CRACK_LAYERS: string[] = [
  "M95 95 L88 62 L96 38",
  "M92 78 L70 60 L52 58",
  "M95 95 L66 118 L44 128",
  "M95 95 L124 116 L142 140",
  "M88 62 L112 44 L128 30",
  "M66 118 L58 142 L62 166",
  "M124 116 L138 138 L132 164",
  "M70 60 L58 36 M140 55 L162 48 M44 128 L24 136 M142 140 L164 150",
  "M95 95 L95 168 M52 58 L30 34 M112 44 L138 22 M58 142 L40 162 M138 138 L158 168",
  "M38 78 L66 88 M152 78 L124 90 M78 152 L88 124 M116 152 L106 124 M34 100 L58 104 M128 58 L156 62",
];

function CrackOverlay({ stage }: { stage: number }) {
  return (
    <svg className="intro-cracks-full" viewBox="0 0 190 190" style={{ opacity: stage > 0 ? 0.95 : 0 }} aria-hidden="true">
      <g fill="none" stroke="#160b04" strokeWidth="2.4" strokeLinecap="square">
        {CRACK_LAYERS.slice(0, Math.max(0, Math.min(MAX_STAGE, stage))).map((d, i) => (
          <path key={i} d={d} />
        ))}
      </g>
    </svg>
  );
}

interface Particle {
  id: number;
  x: number;
  y: number;
  r: number;
  s: number;
}

function burst(seed: number, count = 10, spread = 110): Particle[] {
  return Array.from({ length: count }, (_, i) => {
    const v = Math.sin(seed * 997 + i * 131) * 10000;
    const frac = v - Math.floor(v);
    const v2 = Math.sin(seed * 331 + i * 77) * 10000;
    const frac2 = v2 - Math.floor(v2);
    return {
      id: seed * 1000 + i,
      x: Math.round(-spread + frac * spread * 2),
      y: Math.round(-30 + frac2 * (spread + 70)),
      r: Math.round(frac * 360),
      s: 6 + (i % 3) * 3,
    };
  });
}

export function Intro() {
  const [visible, setVisible] = useState(false);
  const [stage, setStage] = useState(0);
  const [shaking, setShaking] = useState(false);
  const [broken, setBroken] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [particles, setParticles] = useState<Particle[]>([]);

  const stageRef = useRef(0);
  const doneRef = useRef(false);
  const timers = useRef<number[]>([]);
  const soundRef = useRef<HTMLAudioElement | null>(null);

  const playHitSound = useCallback((stage: number) => {
    try {
      if (!soundRef.current) {
        soundRef.current = new Audio("/sounds/breaking-stone.mp3");
        soundRef.current.volume = 0.55;
        soundRef.current.preload = "auto";
      }
      const a = soundRef.current;
      a.playbackRate = 0.94 + (stage % 5) * 0.03;
      a.currentTime = 0;
      void a.play().catch(() => {
        /* El navegador puede bloquearlo hasta el primer clic: sin error visible. */
      });
    } catch {
      /* Sin audio disponible: la intro sigue en silencio. */
    }
  }, []);

  const finish = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    document.body.style.overflow = "";
    setVisible(false);
  }, []);

  const later = useCallback((fn: () => void, ms: number) => {
    const t = window.setTimeout(fn, ms);
    timers.current.push(t);
    return t;
  }, []);

  const doHit = useCallback(() => {
    if (doneRef.current || stageRef.current >= MAX_STAGE) return;
    const next = Math.min(MAX_STAGE, stageRef.current + 1);
    stageRef.current = next;
    setStage(next);
    playHitSound(next);
    setShaking(true);
    later(() => setShaking(false), 150);
    setParticles(burst(next * 13 + 7, next >= MAX_STAGE ? 22 : 10, next >= MAX_STAGE ? 170 : 105));
    if (next >= MAX_STAGE) {
      setBroken(true);
      later(() => setLeaving(true), 350);
      later(() => finish(), 1000);
    }
  }, [finish, later, playHitSound]);

  const hitRef = useRef(doHit);
  hitRef.current = doHit;

  useEffect(() => {
    // El efecto de tierra a pantalla completa sale en cada carga/recarga.
    const reduced = !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return; // directo a la web
    setVisible(true);
    document.body.style.overflow = "hidden";
    const iv = window.setInterval(() => hitRef.current(), 650);
    timers.current.push(iv);
    return () => {
      window.clearInterval(iv);
      document.body.style.overflow = "";
    };
  }, []);

  useEffect(() => {
    const list = timers.current;
    return () => {
      list.forEach((t) => {
        window.clearTimeout(t);
        window.clearInterval(t);
      });
    };
  }, []);

  if (!visible) return null;

  const brightness = 1 - stage * 0.035;

  return (
    <div
      id="intro-overlay"
      className={`intro-overlay${leaving ? " is-leaving" : ""}`}
      data-step={broken ? "broken" : "mining"}
      role="dialog"
      aria-modal="true"
      aria-label="Bienvenida a Venecoland Remaster"
    >
      <button
        type="button"
        id="intro-dirt"
        className={`intro-dirt-full${shaking ? " shaking" : ""}`}
        onClick={doHit}
        aria-label="Picar el bloque de tierra para entrar"
      >
        <span className="intro-dirt-bg" style={{ filter: `brightness(${brightness})` }} aria-hidden="true" />
        <CrackOverlay stage={stage} />
        {particles.map((p) => (
          <span
            key={p.id}
            className="intro-particle"
            style={{ ["--px" as string]: `${p.x}px`, ["--py" as string]: `${p.y}px`, ["--r" as string]: `${p.r}deg`, width: p.s, height: p.s }}
            aria-hidden="true"
          />
        ))}
      </button>

      <button type="button" id="intro-skip" className="btn btn-ghost btn-sm intro-skip" onClick={finish}>
        Saltar <X className="icon icon-sm" aria-hidden="true" />
      </button>

      <div className="intro-caption">
        <h2>{broken ? "¡Bienvenido a Venecoland Remaster!" : "Rompe el bloque para entrar"}</h2>
        <p>{broken ? "Ya puedes pasar." : "La pantalla es un bloque de tierra: haz clic para picarlo más rápido."}</p>
        <div className="intro-progress" aria-hidden="true">
          {Array.from({ length: MAX_STAGE }, (_, i) => (
            <i key={i} className={i < stage ? "on" : ""} />
          ))}
        </div>
      </div>
    </div>
  );
}
