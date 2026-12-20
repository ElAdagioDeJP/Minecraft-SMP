"use client";

import { useEffect, useRef } from "react";

function SpriteSheet({ cls, src, frames = 4 }: { cls: string; src: string; frames?: number }) {
  return (
    <span className={`pg-sprite ${cls}`}>
      <img src={src} alt="" loading="lazy" decoding="async" draggable={false} data-frames={frames} />
    </span>
  );
}

export function PixelGrove() {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          el.dataset.paused = entry.isIntersecting ? "false" : "true";
        }
      },
      { rootMargin: "140px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={rootRef} className="pixel-grove" aria-hidden="true">
      {/* Cielo Mojang en 3 bandas planas (deja 8u transparentes arriba para la copa del roble) */}
      <div className="pg-sky" />
      <div className="pg-hills" />

      {/* Extensiones infinitas de terreno (sin costuras en pantallas anchas) */}
      <div className="pg-ext-left" />
      <div className="pg-fg-lower" />
      <div className="pg-fg-upper" />

      {/* Escenario 1:1 centrado (168x90 unidades logicas) + alas laterales en escritorio */}
      <div className="pg-stage">
        {/* Cielo: sol cuadrado iconico + nubes escalonadas */}
        <span className="pg-el pg-sun" />
        <span className="pg-el pg-cloud pg-cloud--a" />
        <span className="pg-el pg-cloud pg-cloud--b" />
        <span className="pg-el pg-cloud pg-cloud--wl" />
        <span className="pg-el pg-cloud pg-cloud--wr" />

        {/* Plano medio (escala 1x, paleta atmosferica) */}
        <span className="pg-el pg-small-tree pg-small-tree--wl2" />
        <span className="pg-el pg-small-tree pg-small-tree--wl" />
        <span className="pg-el pg-small-tree pg-small-tree--main" />
        <span className="pg-el pg-mg-cliff" />

        <SpriteSheet cls="pg-el pg-crafter" src="/images/grove/crafter-sheet.webp" />
        <SpriteSheet cls="pg-el pg-miner" src="/images/grove/miner-sheet.webp" />
        <SpriteSheet cls="pg-el pg-capy-mid-sit" src="/images/grove/capy-mid-sit-sheet.webp" />
        <SpriteSheet cls="pg-el pg-capy-mid-walk" src="/images/grove/capy-mid-walk-sheet.webp" />

        {/* Primer plano (escala 2x, paleta calida vibrante) */}
        <SpriteSheet cls="pg-el pg-capy-fg-stand" src="/images/grove/capy-fg-stand-sheet.webp" />
        <SpriteSheet cls="pg-el pg-steve" src="/images/grove/steve-sheet.webp" />
        <SpriteSheet cls="pg-el pg-chicken" src="/images/grove/chicken-sheet.webp" />
        <SpriteSheet cls="pg-el pg-wheat pg-wheat--main" src="/images/grove/wheat-sheet.webp" />

        {/* Pradera derecha (alas de escritorio: capibara loaf + bebe + trigo) */}
        <SpriteSheet cls="pg-el pg-capy-fg-loaf" src="/images/grove/capy-fg-loaf-sheet.webp" />
        <SpriteSheet cls="pg-el pg-capy-fg-baby" src="/images/grove/capy-fg-baby-sheet.webp" />
        <SpriteSheet cls="pg-el pg-wheat pg-wheat--wr" src="/images/grove/wheat-sheet.webp" />

        {/* Roble gigante en primer plano (sobresale 8u por encima de la linea del cielo) */}
        <span className="pg-el pg-big-tree" />
      </div>
    </div>
  );
}
