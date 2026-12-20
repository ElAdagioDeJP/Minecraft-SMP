"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import gsap from "gsap";

/** Etapas vanilla destroy_stage_0..9: 10 golpes/grietas acumulativas a pantalla completa. */
const MAX_STAGE = 10;
const LEAVE_DELAY_MS = 450;
const OVERLAY_FADE_MS = 650;

/* Trocitos de tierra repartidos por toda la pantalla: se despegan y caen por etapas (sin lineas de grieta). */
interface CrumblePiece {
  id: number;
  left: string;
  top: string;
  size: number;
  color: string;
  threshold: number;
  dx: number;
  dy: number;
  rot: number;
  delay: number;
}

const CRUMBLE_COLORS = ["#6b4a32", "#79553a", "#866043", "#9b7653", "#5d3f2a", "#a3805d"] as const;

function makeCrumble(count = 130): CrumblePiece[] {
  return Array.from({ length: count }, (_, i) => {
    const f = (n: number) => {
      const v = Math.sin(i * 997 + n * 131) * 10000;
      return v - Math.floor(v);
    };
    return {
      id: i,
      left: `${(f(1) * 100).toFixed(2)}%`,
      top: `${(f(2) * 100).toFixed(2)}%`,
      size: 7 + Math.floor(f(3) * 12),
      color: CRUMBLE_COLORS[Math.floor(f(4) * CRUMBLE_COLORS.length) % CRUMBLE_COLORS.length],
      threshold: 1 + Math.floor(f(5) * MAX_STAGE),
      dx: Math.round(-90 + f(6) * 180),
      dy: Math.round(50 + f(7) * 170),
      rot: Math.round(f(8) * 360 - 180),
      delay: Number((f(9) * 0.15).toFixed(3)),
    };
  });
}

const CRUMBLE = makeCrumble();


/* Tiles/chunks en los que se parte la pantalla al romperse (como un bloque de Minecraft, desde el centro). */
const TILE_COLS = 12;
const TILE_ROWS = 7;

interface TilePiece {
  id: number;
  col: number;
  row: number;
  tx: number;
  ty: number;
  rot: number;
  delay: number;
}

function makeTiles(): TilePiece[] {
  const tiles: TilePiece[] = [];
  const cx = (TILE_COLS - 1) / 2;
  const cy = (TILE_ROWS - 1) / 2;
  const fr = (seed: number) => {
    const v = Math.sin(seed * 733 + 17) * 10000;
    return v - Math.floor(v);
  };
  for (let row = 0; row < TILE_ROWS; row++) {
    for (let col = 0; col < TILE_COLS; col++) {
      const id = row * TILE_COLS + col;
      const dist = Math.hypot(col - cx, row - cy);
      tiles.push({
        id,
        col,
        row,
        tx: Math.round((col - cx) * 16 + (fr(id * 3 + 1) - 0.5) * 70),
        ty: Math.round(90 + fr(id * 3 + 2) * 180 + (row - cy) * 18),
        rot: Math.round((fr(id * 3 + 3) - 0.5) * 55),
        delay: Math.round(dist * 28 + fr(id * 7 + 4) * 40),
      });
    }
  }
  return tiles;
}

const TILES = makeTiles();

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
  const [broken, setBroken] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [particles, setParticles] = useState<Particle[]>([]);

  const stageRef = useRef(0);
  const doneRef = useRef(false);
  const intervalRef = useRef<number | null>(null);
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

  const later = useCallback((fn: () => void, ms: number) => {
    const t = window.setTimeout(fn, ms);
    timers.current.push(t);
    return t;
  }, []);

  const revealPage = useCallback(() => {
    document.body.classList.remove("intro-playing");
    document.body.classList.add("intro-done");
    try {
      // El modal del hero surge desde abajo mientras la intro se desvanece (GSAP).
      gsap.fromTo(
        ".hero-center-card",
        { y: 56, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.85,
          ease: "back.out(1.4)",
          clearProps: "transform,opacity",
        },
      );
    } catch {
      /* sin GSAP/DOM: la card queda visible por defecto */
    }
  }, []);

  const leave = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    revealPage();
    setLeaving(true);
    // El overlay solo se desmonta cuando ya terminó su fade (sin cortes).
    later(() => {
      document.body.style.overflow = "";
      setVisible(false);
    }, OVERLAY_FADE_MS + 80);
  }, [later, revealPage]);

  const doHit = useCallback(() => {
    if (doneRef.current || stageRef.current >= MAX_STAGE) return;
    const next = Math.min(MAX_STAGE, stageRef.current + 1);
    stageRef.current = next;
    setStage(next);
    playHitSound(next);
    gsap.fromTo(".intro-dirt-bg", { x: -2, y: 1 }, { x: 0, y: 0, duration: 0.16, ease: "power1.out", overwrite: "auto", clearProps: "transform" });
    setParticles(burst(next * 13 + 7, next >= MAX_STAGE ? 22 : 10, next >= MAX_STAGE ? 170 : 105));
    if (next >= MAX_STAGE) {
      setBroken(true);
      later(() => leave(), LEAVE_DELAY_MS);
    }
  }, [leave, later, playHitSound]);

  const hitRef = useRef(doHit);
  hitRef.current = doHit;

  useEffect(() => {
    // El efecto de tierra a pantalla completa sale en cada carga/recarga.
    const reduced = !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      document.body.classList.add("intro-done");
      return; // directo a la web
    }
    document.body.classList.add("intro-playing");
    setVisible(true);
    document.body.style.overflow = "hidden";
    const iv = window.setInterval(() => hitRef.current(), 650);
    intervalRef.current = iv;
    return () => {
      window.clearInterval(iv);
      intervalRef.current = null;
      document.body.style.overflow = "";
      document.body.classList.remove("intro-playing");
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

  // GSAP: al romperse, los tiles caen desde el centro (retardo por distancia, via data-delay).
  useEffect(() => {
    if (!broken) return;
    const tiles = gsap.utils.toArray<HTMLElement>(".intro-tile");
    if (!tiles.length) return;
    gsap.to(tiles, {
      x: (_i, t) => parseFloat(t.style.getPropertyValue("--tx")) || 0,
      y: (_i, t) => parseFloat(t.style.getPropertyValue("--ty")) || 0,
      rotation: (_i, t) => parseFloat(t.style.getPropertyValue("--rot")) || 0,
      opacity: 0,
      duration: 0.6,
      ease: "power1.in",
      delay: (_i, t) => (parseFloat(t.dataset.delay || "0") || 0) / 1000,
    });
  }, [broken]);

  // GSAP: los trocitos de esta etapa se despegan y caen.
  useEffect(() => {
    if (stage <= 0) return;
    const els = gsap.utils.toArray<HTMLElement>(`.intro-crumble[data-threshold="${stage}"]`);
    if (!els.length) return;
    gsap.to(els, {
      x: (_i, t) => parseFloat(t.style.getPropertyValue("--tx")) || 0,
      y: (_i, t) => parseFloat(t.style.getPropertyValue("--ty")) || 0,
      rotation: (_i, t) => parseFloat(t.style.getPropertyValue("--rot")) || 0,
      scale: 0.6,
      opacity: 0,
      duration: 0.8,
      ease: "power1.in",
      delay: (_i, t) => parseFloat(t.dataset.delay || "0") || 0,
    });
  }, [stage]);

  // GSAP: estallido de particulas del golpe actual.
  useEffect(() => {
    if (!particles.length) return;
    gsap.fromTo(
      ".intro-particle",
      { x: 0, y: 0, rotation: 0, opacity: 1, scale: 1 },
      {
        x: (_i, t) => parseFloat(t.style.getPropertyValue("--px")) || 0,
        y: (_i, t) => parseFloat(t.style.getPropertyValue("--py")) || 0,
        rotation: (_i, t) => parseFloat(t.style.getPropertyValue("--r")) || 0,
        scale: 0.35,
        opacity: 0,
        duration: 0.75,
        ease: "power1.out",
        overwrite: "auto",
      },
    );
  }, [particles]);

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
        className={`intro-dirt-full${broken ? " is-broken" : ""}`}
        onClick={doHit}
        aria-label="Picar el bloque de tierra para entrar"
      >
        <span className="intro-dirt-bg" style={{ filter: `brightness(${brightness})` }} aria-hidden="true" />
        {stage > 0 && !broken ? (
          <img
            className="intro-crack-img"
            src={`/textures/cracks/destroy_stage_${Math.min(MAX_STAGE - 1, stage - 1)}.webp`}
            alt=""
            aria-hidden="true"
          />
        ) : null}
        <span className="intro-tiles" style={{ filter: `brightness(${brightness})` }} aria-hidden="true">
          {TILES.map((t) => (
            <span
              key={t.id}
              className="intro-tile"
              data-delay={t.delay}
              style={{
                backgroundPosition: `${(t.col / (TILE_COLS - 1)) * 100}% ${(t.row / (TILE_ROWS - 1)) * 100}%`,
                ["--tx" as string]: `${t.tx}px`,
                ["--ty" as string]: `${t.ty}px`,
                ["--rot" as string]: `${t.rot}deg`,
              }}
            />
          ))}
        </span>
        {CRUMBLE.map((p) => (
          <span
            key={p.id}
            className="intro-crumble"
            data-threshold={p.threshold}
            data-delay={p.delay}
            style={{
              left: p.left,
              top: p.top,
              width: p.size,
              height: p.size,
              background: p.color,
              ["--tx" as string]: `${p.dx}px`,
              ["--ty" as string]: `${p.dy}px`,
              ["--rot" as string]: `${p.rot}deg`,
            }}
            aria-hidden="true"
          />
        ))}
        {particles.map((p) => (
          <span
            key={p.id}
            className="intro-particle"
            style={{ ["--px" as string]: `${p.x}px`, ["--py" as string]: `${p.y}px`, ["--r" as string]: `${p.r}deg`, width: p.s, height: p.s }}
            aria-hidden="true"
          />
        ))}
      </button>

      <button type="button" id="intro-skip" className="btn btn-ghost btn-sm intro-skip" onClick={leave}>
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
