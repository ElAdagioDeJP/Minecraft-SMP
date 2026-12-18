"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Pickaxe, X } from "lucide-react";

const SEEN_KEY = "venecoland_intro_seen_v1";
const MAX_STAGE = 6;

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
            <div className="cube-face cube-top" />
            <div className="cube-face cube-right" />
            <div className="cube-face cube-front">
              <svg className="intro-cracks" viewBox="0 0 190 190" style={{ opacity: stage / MAX_STAGE }} aria-hidden="true">
                <g fill="none" stroke="#1c0f08" strokeWidth="4" strokeLinecap="square">
                  <path d="M95 95 L55 50 M95 95 L140 55 M95 95 L50 140 M95 95 L142 138 M95 95 L95 35 M95 95 L95 158" />
                  <path d="M55 50 L34 42 M140 55 L162 44 M50 140 L32 158 M142 138 L164 154" strokeWidth="3" />
                </g>
              </svg>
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
