"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import gsap from "gsap";

/** Etapas vanilla destroy_stage_0..9: 10 golpes/grietas acumulativas a pantalla completa. */
const MAX_STAGE = 10;
const AUTO_HIT_MS = 650;
const LEAVE_DELAY_MS = 450;
const OVERLAY_FADE_MS = 650;
const SOUND_URL = "/sounds/breaking-stone.mp3";
const SOUND_VOLUME = 0.55;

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

/** Estado público (solo lectura) para QA/Playwright: sin datos sensibles. */
interface IntroAudioDebug {
  unlocked: boolean;
  context: string;
  hits: number;
  attempts: number;
  plays: number;
  blockedBeforeGesture: number;
  activeSources: number;
  playing: boolean;
  stopped: boolean;
  stoppedReason: string | null;
  lastPlayAt: number | null;
  lastStopAt: number | null;
}

declare global {
  interface Window {
    __venecolandIntroAudio?: IntroAudioDebug;
  }
}

interface IntroAudioEngine {
  preload: () => void;
  unlock: () => void;
  playHit: (stage: number, fromGesture: boolean) => void;
  stop: (reason: string) => void;
  dispose: () => void;
}

/**
 * Motor de audio WebAudio para la intro.
 * - No crea el AudioContext hasta el primer gesto (pointerdown/keydown), así no hay
 *   warnings ni intentos bloqueados por la política de autoplay.
 * - El MP3 se descarga y decodifica en un OfflineAudioContext al montar: en el primer
 *   golpe el buffer ya está listo y el sonido arranca síncrono con el impacto.
 * - Cada golpe reproduce una fuente nueva (sin loop) y reinicia la anterior.
 * - stop() detiene todas las fuentes, lleva la ganancia a 0, desconecta y suspende
 *   el contexto en el mismo tick; dispose() además lo cierra y limpia listeners.
 */
function createIntroAudioEngine(): IntroAudioEngine {
  const debug: IntroAudioDebug = {
    unlocked: false,
    context: "none",
    hits: 0,
    attempts: 0,
    plays: 0,
    blockedBeforeGesture: 0,
    activeSources: 0,
    playing: false,
    stopped: false,
    stoppedReason: null,
    lastPlayAt: null,
    lastStopAt: null,
  };
  if (typeof window !== "undefined") window.__venecolandIntroAudio = debug;

  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let buffer: AudioBuffer | null = null;
  let rawBuffer: ArrayBuffer | null = null;
  let preloadPromise: Promise<AudioBuffer | null> | null = null;
  let pendingRate: number | null = null;
  let flushing = false;
  let stopped = false;
  let disposed = false;
  const sources = new Set<AudioBufferSourceNode>();

  const syncDebug = () => {
    debug.activeSources = sources.size;
    debug.playing = sources.size > 0;
    if (ctx) debug.context = ctx.state;
  };

  const stopSourcesNow = () => {
    for (const src of Array.from(sources)) {
      try {
        src.onended = null;
      } catch {
        /* noop */
      }
      try {
        src.stop(0);
      } catch {
        /* ya detenida */
      }
      try {
        src.disconnect();
      } catch {
        /* noop */
      }
    }
    sources.clear();
    syncDebug();
  };

  const ensureContext = () => {
    if (ctx || stopped || disposed) return;
    try {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) {
        debug.context = "unavailable";
        return;
      }
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = SOUND_VOLUME;
      master.connect(ctx.destination);
      ctx.addEventListener("statechange", syncDebug);
      syncDebug();
    } catch {
      ctx = null;
      master = null;
      debug.context = "unavailable";
    }
  };

  const decodeRaw = async (raw: ArrayBuffer): Promise<AudioBuffer | null> => {
    // Preferimos OfflineAudioContext para decodificar antes del gesto sin crear
    // un AudioContext real (que el navegador dejaría suspendido o avisaría).
    try {
      const Offline =
        window.OfflineAudioContext ||
        (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
      if (Offline) {
        const offline = new Offline(1, 1, 44100);
        const decoded = await offline.decodeAudioData(raw.slice(0));
        if (decoded) return decoded;
      }
    } catch {
      /* probamos con el contexto real si existe */
    }
    if (ctx) {
      try {
        return await ctx.decodeAudioData(raw.slice(0));
      } catch {
        return null;
      }
    }
    return null;
  };

  const preload = () => {
    if (preloadPromise) return;
    preloadPromise = (async () => {
      try {
        const res = await fetch(SOUND_URL, { cache: "force-cache" });
        if (!res.ok) return null;
        const raw = await res.arrayBuffer();
        if (stopped || disposed) return null;
        const decoded = await decodeRaw(raw);
        if (stopped || disposed) return null;
        if (decoded) {
          buffer = decoded;
          return decoded;
        }
        rawBuffer = raw;
        return null;
      } catch {
        return null;
      }
    })();
  };

  const getBuffer = async (): Promise<AudioBuffer | null> => {
    if (buffer) return buffer;
    if (preloadPromise) await preloadPromise;
    if (buffer) return buffer;
    if (rawBuffer && ctx) {
      try {
        const decoded = await ctx.decodeAudioData(rawBuffer.slice(0));
        if (decoded) {
          buffer = decoded;
          return buffer;
        }
      } catch {
        /* sin audio disponible */
      }
    }
    return null;
  };

  const startSource = (rate: number) => {
    if (stopped || disposed || !ctx || !master || !buffer || ctx.state !== "running") return;
    stopSourcesNow();
    let src: AudioBufferSourceNode;
    try {
      src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = false;
      src.playbackRate.value = rate;
      src.connect(master);
    } catch {
      return;
    }
    sources.add(src);
    debug.plays += 1;
    debug.lastPlayAt = Date.now();
    syncDebug();
    src.onended = () => {
      sources.delete(src);
      try {
        src.disconnect();
      } catch {
        /* noop */
      }
      syncDebug();
    };
    try {
      src.start(0);
    } catch {
      sources.delete(src);
      try {
        src.disconnect();
      } catch {
        /* noop */
      }
      syncDebug();
    }
  };

  const flushPending = async () => {
    if (flushing) return;
    flushing = true;
    try {
      while (pendingRate !== null && !stopped && !disposed) {
        const rate = pendingRate;
        pendingRate = null;
        if (!ctx) ensureContext();
        if (!ctx) break;
        if (ctx.state !== "running") {
          try {
            await ctx.resume();
          } catch {
            break;
          }
        }
        if (stopped || disposed) break;
        if (ctx.state !== "running") break;
        const buf = await getBuffer();
        if (stopped || disposed || !ctx || ctx.state !== "running" || !buf) break;
        if (pendingRate !== null) continue; // un golpe más reciente reemplaza a este
        startSource(rate);
      }
    } finally {
      flushing = false;
    }
  };

  const unlock = () => {
    if (stopped || disposed) return;
    ensureContext();
    if (!ctx) return;
    const markRunning = () => {
      syncDebug();
      debug.unlocked = !!ctx && ctx.state === "running";
      if (pendingRate !== null) void flushPending();
    };
    if (ctx.state === "suspended") {
      void ctx
        .resume()
        .then(markRunning)
        .catch(() => {
          debug.unlocked = false;
        });
    } else {
      markRunning();
    }
  };

  const playHit = (stage: number, fromGesture: boolean) => {
    if (stopped || disposed) return;
    debug.hits += 1;
    debug.attempts += 1;
    const rate = 0.94 + (stage % 5) * 0.03;
    if (!fromGesture) {
      // Golpe automático antes de un gesto: el navegador lo bloquearía por autoplay.
      if (!ctx || ctx.state !== "running" || !buffer) {
        debug.blockedBeforeGesture += 1;
        return;
      }
      startSource(rate);
      return;
    }
    unlock();
    // Camino rápido: dentro del gesto, con contexto corriendo y buffer listo,
    // la fuente arranca síncrona con la animación de impacto.
    if (ctx && ctx.state === "running" && buffer) {
      startSource(rate);
      return;
    }
    pendingRate = rate;
    void flushPending();
  };

  const stop = (reason: string) => {
    if (stopped) return;
    stopped = true;
    pendingRate = null;
    debug.stopped = true;
    debug.stoppedReason = reason;
    debug.lastStopAt = Date.now();
    debug.unlocked = false;
    stopSourcesNow();
    if (master && ctx) {
      try {
        const now = ctx.currentTime;
        master.gain.cancelScheduledValues(now);
        master.gain.setValueAtTime(0, now);
      } catch {
        /* noop */
      }
      try {
        master.disconnect();
      } catch {
        /* noop */
      }
      master = null;
    }
    if (ctx) {
      try {
        void ctx.suspend().catch(() => undefined);
      } catch {
        /* noop */
      }
    }
    syncDebug();
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    if (!stopped) stop("unmount");
    pendingRate = null;
    const closing = ctx;
    ctx = null;
    master = null;
    if (closing) {
      try {
        closing.removeEventListener("statechange", syncDebug);
      } catch {
        /* noop */
      }
      try {
        void closing.close().catch(() => undefined);
      } catch {
        /* noop */
      }
    }
    debug.context = "closed";
    debug.unlocked = false;
    debug.activeSources = 0;
    debug.playing = false;
    if (typeof window !== "undefined") window.__venecolandIntroAudio = debug;
  };

  return { preload, unlock, playHit, stop, dispose };
}

export function Intro() {
  // El overlay se renderiza también en SSR (primer paint = intro, sin flash de la web).
  // La parte cliente hidrata encima y controla minado, sonido y salida.
  const [visible, setVisible] = useState(true);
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
  const timeoutsRef = useRef<Set<number>>(new Set());
  const audioRef = useRef<IntroAudioEngine | null>(null);

  const later = useCallback((fn: () => void, ms: number) => {
    const t = window.setTimeout(() => {
      timeoutsRef.current.delete(t);
      fn();
    }, ms);
    timeoutsRef.current.add(t);
    return t;
  }, []);

  const clearLater = useCallback(() => {
    timeoutsRef.current.forEach((t) => window.clearTimeout(t));
    timeoutsRef.current.clear();
  }, []);

  const clearMining = useCallback(() => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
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

  const leave = useCallback(
    (reason: string) => {
      if (doneRef.current) return;
      doneRef.current = true;
      clearMining();
      clearLater();
      // Al romper, saltar o desmontar: silencio inmediato (fuentes stop + gain 0).
      audioRef.current?.stop(reason);
      revealPage();
      setLeaving(true);
      later(() => {
        // El overlay desaparece: cerramos el AudioContext y liberamos el motor.
        audioRef.current?.dispose();
        audioRef.current = null;
        setVisible(false);
      }, OVERLAY_FADE_MS + 80);
    },
    [clearLater, clearMining, later, revealPage],
  );

  const doHit = useCallback(
    (fromGesture: boolean) => {
      if (doneRef.current || stageRef.current >= MAX_STAGE) return;
      const next = Math.min(MAX_STAGE, stageRef.current + 1);
      stageRef.current = next;
      setStage(next);
      try {
        gsap.fromTo(
          ".intro-dirt-bg",
          { x: -2, y: 1 },
          { x: 0, y: 0, duration: 0.16, ease: "power1.out", overwrite: "auto", clearProps: "transform" },
        );
      } catch {
        /* sin GSAP/DOM: sin shake */
      }
      const small = smallRef.current;
      setParticles(
        burst(
          next * 13 + 7,
          next >= MAX_STAGE ? (small ? 14 : 22) : small ? 7 : 10,
          next >= MAX_STAGE ? (small ? 120 : 170) : small ? 80 : 105,
        ),
      );
      if (next >= MAX_STAGE) {
        // El bloque se rompe: cortamos minado y audio en el mismo tick.
        clearMining();
        audioRef.current?.stop("break");
        setBroken(true);
        later(() => leave("break"), LEAVE_DELAY_MS);
        return;
      }
      audioRef.current?.playHit(next, fromGesture);
    },
    [clearMining, later, leave],
  );

  const hitRef = useRef(doHit);
  hitRef.current = doHit;

  useEffect(() => {
    const audio = createIntroAudioEngine();
    audioRef.current = audio;

    const reduced = !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      // reduced-motion: sin intro (el CSS crítico ya la oculta desde el primer paint).
      audio.stop("reduced-motion");
      document.body.classList.remove("intro-playing");
      document.body.classList.add("intro-done");
      setVisible(false);
      return () => {
        audio.dispose();
        if (audioRef.current === audio) audioRef.current = null;
      };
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
    document.body.classList.remove("intro-done");

    audio.preload();
    const onGesture = () => audio.unlock();
    window.addEventListener("pointerdown", onGesture, { capture: true, passive: true });
    window.addEventListener("keydown", onGesture, { capture: true });

    const iv = window.setInterval(() => hitRef.current(false), AUTO_HIT_MS);
    intervalRef.current = iv;

    return () => {
      window.clearInterval(iv);
      if (intervalRef.current === iv) intervalRef.current = null;
      window.removeEventListener("pointerdown", onGesture, { capture: true });
      window.removeEventListener("keydown", onGesture, { capture: true });
      timeoutsRef.current.forEach((t) => window.clearTimeout(t));
      timeoutsRef.current.clear();
      audio.dispose();
      if (audioRef.current === audio) audioRef.current = null;
      document.body.classList.remove("intro-playing");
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
        onClick={() => hitRef.current(true)}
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

      <button type="button" id="intro-skip" className="btn btn-ghost btn-sm intro-skip" onClick={() => leave("skip")}>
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
