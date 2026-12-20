"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import gsap from "gsap";

/** Etapas vanilla destroy_stage_0..9: 10 golpes/grietas acumulativas a pantalla completa. */
const MAX_STAGE = 10;
const LEAVE_DELAY_MS = 450;
const OVERLAY_FADE_MS = 650;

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

function makeCrumble(count: number): CrumblePiece[] {
  return Array.from({ length: count }, (_, i) => {
    const f = (n: number) => {
      const v = Math.sin(i * 997 + n * 131) * 10000;
      return v - Math.floor(v);
    };
    return {
      id: i,
      left: `${(f(1) * 100).toFixed(2)}%`,
      top: `${(f(2) * 100).toFixed(2)}%`,
      size: 6 + Math.floor(f(3) * 10),
      color: CRUMBLE_COLORS[Math.floor(f(4) * CRUMBLE_COLORS.length) % CRUMBLE_COLORS.length],
      threshold: 1 + Math.floor(f(5) * MAX_STAGE),
      dx: Math.round(-90 + f(6) * 180),
      dy: Math.round(50 + f(7) * 170),
      rot: Math.round(f(8) * 360 - 180),
      delay: Number((f(9) * 0.15).toFixed(3)),
    };
  });
}

interface TilePiece {
  id: number;
  col: number;
  row: number;
  tx: number;
  ty: number;
  rot: number;
  delay: number;
}

function makeTiles(cols: number, rows: number): TilePiece[] {
  const tiles: TilePiece[] = [];
  const cx = (cols - 1) / 2;
  const cy = (rows - 1) / 2;
  const fr = (seed: number) => {
    const v = Math.sin(seed * 733 + 17) * 10000;
    return v - Math.floor(v);
  };
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const id = row * cols + col;
      const dist = Math.hypot(col - cx, row - cy);
      tiles.push({
        id,
        col,
        row,
        tx: Math.round((col - cx) * 18 + (fr(id * 3 + 1) - 0.5) * 70),
        ty: Math.round(90 + fr(id * 3 + 2) * 170 + (row - cy) * 20),
        rot: Math.round((fr(id * 3 + 3) - 0.5) * 50),
        delay: Math.round(dist * 28 + fr(id * 7 + 4) * 40),
      });
    }
  }
  return tiles;
}

interface Particle {
  id: number;
  x: number;
  y: number;
  r: number;
  s: number;
}

function burst(seed: number, count: number, spread: number): Particle[] {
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
  const [tileCols, setTileCols] = useState(8);
  const [tileRows, setTileRows] = useState(5);
  const [tiles, setTiles] = useState<TilePiece[]>(() => makeTiles(8, 5));
  const [crumble, setCrumble] = useState<CrumblePiece[]>(() => makeCrumble(64));

  const stageRef = useRef(0);
  const doneRef = useRef(false);
  const smallRef = useRef(false);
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
    const small = smallRef.current;
    setParticles(burst(next * 13 + 7, next >= MAX_STAGE ? (small ? 14 : 22) : small ? 7 : 10, next >= MAX_STAGE ? (small ? 120 : 170) : small ? 80 : 105));
    if (next >= MAX_STAGE) {
      setBroken(true);
      later(() => leave(), LEAVE_DELAY_MS);
    }
  }, [leave, later, playHitSound]);

  const hitRef = useRef(doHit);
  hitRef.current = doHit;

  useEffect(() => {
    const reduced = !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      document.body.classList.add("intro-done");
      return;
    }
    const small = !!window.matchMedia?.("(max-width: 680px)").matches;
    smallRef.current = small;
    const cols = small ? 6 : 8;
    const rows = small ? 4 : 5;
    setTileCols(cols);
    setTileRows(rows);
    setTiles(makeTiles(cols, rows));
    setCrumble(makeCrumble(small ? 24 : 64));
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
      <button
        type="button"
        id="intro-dirt"
        className={`intro-dirt-full${broken ? " is-broken" : ""}`}
        onClick={doHit}
        aria-label="Picar el bloque de tierra para entrar"
      >
        <span className="intro-dirt-bg" aria-hidden="true" />
        {stage > 0 && !broken ? (
          <img
            className="intro-crack-img"
            src={`/textures/cracks/destroy_stage_${Math.min(MAX_STAGE - 1, stage - 1)}.webp`}
            alt=""
            aria-hidden="true"
            draggable={false}
          />
        ) : null}
        <span
          className="intro-tiles"
          style={{ gridTemplateColumns: `repeat(${tileCols}, 1fr)`, gridTemplateRows: `repeat(${tileRows}, 1fr)` }}
          aria-hidden="true"
        >
          {tiles.map((t) => (
            <span
              key={t.id}
              className="intro-tile"
              style={{
                backgroundPosition: `${(-(t.col / tileCols) * 100).toFixed(4)}vw ${(-(t.row / tileRows) * 100).toFixed(4)}dvh`,
                ["--tx" as string]: `${t.tx}px`,
                ["--ty" as string]: `${t.ty}px`,
                ["--rot" as string]: `${t.rot}deg`,
                ["--delay" as string]: `${t.delay}ms`,
              }}
            />
          ))}
        </span>
        <span className="intro-dim" style={{ opacity: Math.min(0.36, stage * 0.035) }} aria-hidden="true" />
        {crumble.map((p) => (
          <span
            key={p.id}
            className={`intro-crumble${stage >= p.threshold ? " is-off" : ""}`}
            style={{
              left: p.left,
              top: p.top,
              width: p.size,
              height: p.size,
              background: p.color,
              ["--tx" as string]: `${p.dx}px`,
              ["--ty" as string]: `${p.dy}px`,
              ["--rot" as string]: `${p.rot}deg`,
              ["--delay" as string]: `${p.delay}s`,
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
