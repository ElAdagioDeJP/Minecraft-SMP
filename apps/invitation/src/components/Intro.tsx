"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Pickaxe, X } from "lucide-react";

const SEEN_KEY = "venecoland_intro_seen_v1";
/** Etapas vanilla destroy_stage_0..9: 10 golpes/grietas acumulativas. */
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

function CrackOverlay({ stage, opacity }: { stage: number; opacity: number }) {
  return (
    <svg className="intro-cracks" viewBox="0 0 190 190" style={{ opacity }} aria-hidden="true">
      <g fill="none" stroke="#160b04" strokeWidth="4" strokeLinecap="square">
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

const DUST = [
  { left: "12%", top: "22%", delay: "0s" },
  { left: "78%", top: "18%", delay: "1.4s" },
  { left: "24%", top: "68%", delay: "2.2s" },
  { left: "86%", top: "62%", delay: "0.8s" },
  { left: "58%", top: "12%", delay: "2.9s" },
  { left: "40%", top: "82%", delay: "1.9s" },
] as const;

export function Intro() {
  const [visible, setVisible] = useState(false);
  const [stage, setStage] = useState(0);
  const [swingKey, setSwingKey] = useState(0);
  const [shaking, setShaking] = useState(false);
  const [broken, setBroken] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [flash, setFlash] = useState(false);
  const [particles, setParticles] = useState<Particle[]>([]);

  const stageRef = useRef(0);
  const doneRef = useRef(false);
  const timers = useRef<number[]>([]);

  const finish = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    try {
      localStorage.setItem(SEEN_KEY, "1");
    } catch {
      /* storage no disponible */
    }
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
    setSwingKey((k) => k + 1);
    setShaking(true);
    later(() => setShaking(false), 150);
    setParticles(burst(next * 13 + 7, next >= MAX_STAGE ? 22 : 10, next >= MAX_STAGE ? 170 : 105));
    if (next >= MAX_STAGE) {
      setBroken(true);
      setFlash(true);
      later(() => setLeaving(true), 520);
      later(() => finish(), 1250);
    }
  }, [finish, later]);

  const hitRef = useRef(doHit);
  hitRef.current = doHit;

  useEffect(() => {
    let seen = false;
    try {
      seen = localStorage.getItem(SEEN_KEY) === "1";
    } catch {
      seen = false;
    }
    if (seen) return;
    const reduced = !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return; // directo a la web
    setVisible(true);
    document.body.style.overflow = "hidden";
    const iv = window.setInterval(() => hitRef.current(), 420);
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

  return (
    <div
      id="intro-overlay"
      className={`intro-overlay${leaving ? " is-leaving" : ""}`}
      data-step={broken ? "broken" : "mining"}
      role="dialog"
      aria-modal="true"
      aria-label="Bienvenida a Venecoland Remaster"
    >
      <button type="button" id="intro-skip" className="btn btn-ghost btn-sm intro-skip" onClick={finish}>
        Saltar <X className="icon icon-sm" aria-hidden="true" />
      </button>

      <div className="intro-scene">
        {DUST.map((d, i) => (
          <span key={i} className="intro-dust" style={{ left: d.left, top: d.top, animationDelay: d.delay }} aria-hidden="true" />
        ))}

        <div className="intro-cube-wrap">
          <div className={`intro-cube${shaking ? " shaking" : ""}${broken ? " broken" : ""}`} aria-hidden="true">
            <div className="cube-face cube-top">
              <CrackOverlay stage={stage} opacity={0.45} />
            </div>
            <div className="cube-face cube-right">
              <CrackOverlay stage={stage} opacity={0.8} />
            </div>
            <div className="cube-face cube-front">
              <CrackOverlay stage={stage} opacity={0.95} />
            </div>
          </div>

          <button type="button" id="intro-dirt" className="intro-hitzone" onClick={doHit} aria-label="Picar el bloque de tierra" />

          {particles.map((p) => (
            <span
              key={p.id}
              className="intro-particle"
              style={{ ["--px" as string]: `${p.x}px`, ["--py" as string]: `${p.y}px`, ["--r" as string]: `${p.r}deg`, width: p.s, height: p.s }}
              aria-hidden="true"
            />
          ))}
        </div>

        <div className="intro-pickaxe" key={swingKey} aria-hidden="true">
          <Pickaxe style={{ width: "100%", height: "100%", color: "#67e8f9" }} strokeWidth={1.4} />
        </div>

        <div className="intro-caption">
          <h2>{broken ? "¡Bloque roto!" : "Rompe el bloque para entrar"}</h2>
          <p>{broken ? "Bienvenido a Venecoland Remaster." : "Haz clic en el bloque de tierra para picarlo más rápido."}</p>
          <div className="intro-progress" aria-hidden="true">
            {Array.from({ length: MAX_STAGE }, (_, i) => (
              <i key={i} className={i < stage ? "on" : ""} />
            ))}
          </div>
        </div>

        <div className={`intro-flash${flash ? " go" : ""}`} aria-hidden="true" />
      </div>
    </div>
  );
}
