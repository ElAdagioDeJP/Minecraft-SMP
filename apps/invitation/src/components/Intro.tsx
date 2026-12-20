"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";

/** Etapas vanilla destroy_stage_0..9: 10 golpes/grietas acumulativas a pantalla completa. */
const MAX_STAGE = 10;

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

/* Grietas en pixeles: cuadraditos dentados en rejilla que avanzan desde el centro (no lineas largas). */
interface CrackPx {
  x: number;
  y: number;
  stage: number;
  fill: string;
}

const CRACK_FILLS = ["#160b04", "#241105", "#0d0602", "#2e1a08"] as const;
const DIRS8 = [
  [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1],
] as const;

function makeCracks(): CrackPx[] {
  const pxs: CrackPx[] = [];
  const seen = new Set<string>();
  const f = (seed: number) => {
    const v = Math.sin(seed * 997 + 31) * 10000;
    return v - Math.floor(v);
  };
  const walk = (sx: number, sy: number, ang: number, steps: number, stageOffset: number, seedBase: number) => {
    let dir = Math.round((((ang % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8;
    let x = sx;
    let y = sy;
    const pushPx = (px: number, py: number, stage: number, seed: number) => {
      const key = `${Math.round(px * 2)},${Math.round(py * 2)}`;
      if (seen.has(key)) return;
      seen.add(key);
      pxs.push({
        x: px,
        y: py,
        stage,
        fill: CRACK_FILLS[Math.floor(f(seed) * CRACK_FILLS.length) % CRACK_FILLS.length],
      });
    };
    for (let s = 0; s < steps; s++) {
      const stage = Math.min(MAX_STAGE, Math.max(1, stageOffset + 1 + Math.floor(s / 3)));
      pushPx(x, y, stage, seedBase + s * 13);
      const jitter = f(seedBase + s * 7 + 1);
      if (jitter < 0.14) dir = (dir + 1) % 8;
      else if (jitter > 0.86) dir = (dir + 7) % 8;
      const nx = x + DIRS8[dir][0] * 4;
      const ny = y + DIRS8[dir][1] * 4;
      if (nx < 4 || nx > 196 || ny < 4 || ny > 196) break;
      // Interpola cuadraditos entre paso y paso para que la grieta quede continua, sin huecos.
      const dist = Math.hypot(nx - x, ny - y);
      const count = Math.max(1, Math.ceil(dist / 1.5));
      for (let k = 1; k <= count; k++) {
        pushPx(x + ((nx - x) * k) / count, y + ((ny - y) * k) / count, stage, seedBase + s * 13 + k * 3);
      }
      x = nx;
      y = ny;
    }
  };
  for (let b = 0; b < 9; b++) {
    const ang = (b / 9) * Math.PI * 2 + (f(b * 3 + 1) - 0.5) * 0.5;
    walk(100, 100, ang, 40, Math.floor(f(b * 5 + 2) * 2), b * 1000);
    if (f(b * 11 + 4) > 0.5) {
      walk(100 + Math.round(Math.cos(ang) * 48), 100 + Math.round(Math.sin(ang) * 48), ang + (f(b * 13 + 6) > 0.5 ? 0.9 : -0.9), 12, 3, b * 2000 + 500);
    }
  }
  return pxs;
}

const CRACKS = makeCracks();

/* Tiles/chunks en los que se parte la pantalla al romperse (como un bloque de Minecraft, desde el centro). */
const TILE_COLS = 12;
const TILE_ROWS = 7;

interface TilePiece {
  id: number;
  tx: number;
  ty: number;
  rot: number;
  delay: number;
  bright: number;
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
        tx: Math.round((col - cx) * 16 + (fr(id * 3 + 1) - 0.5) * 70),
        ty: Math.round(90 + fr(id * 3 + 2) * 180 + (row - cy) * 18),
        rot: Math.round((fr(id * 3 + 3) - 0.5) * 55),
        delay: Math.round(dist * 55 + fr(id * 7 + 4) * 70),
        bright: Number((0.88 + fr(id * 5 + 5) * 0.24).toFixed(3)),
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
      later(() => setLeaving(true), 1000);
      later(() => finish(), 1800);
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
        className={`intro-dirt-full${shaking ? " shaking" : ""}${broken ? " is-broken" : ""}`}
        onClick={doHit}
        aria-label="Picar el bloque de tierra para entrar"
      >
        <span className="intro-dirt-bg" style={{ filter: `brightness(${brightness})` }} aria-hidden="true" />
        <svg className="intro-cracks-full" viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          {CRACKS.filter((s) => stage >= s.stage).map((s, i) => (
            <rect key={i} x={s.x - 1} y={s.y - 1} width={2.8} height={2.8} fill={s.fill} />
          ))}
        </svg>
        <span className="intro-tiles" aria-hidden="true">
          {TILES.map((t) => (
            <span
              key={t.id}
              className="intro-tile"
              style={{
                filter: `brightness(${t.bright})`,
                ["--tx" as string]: `${t.tx}px`,
                ["--ty" as string]: `${t.ty}px`,
                ["--rot" as string]: `${t.rot}deg`,
                animationDelay: `${t.delay}ms`,
              }}
            />
          ))}
        </span>
        {CRUMBLE.map((p) => (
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
              animationDelay: `${p.delay}s`,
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
