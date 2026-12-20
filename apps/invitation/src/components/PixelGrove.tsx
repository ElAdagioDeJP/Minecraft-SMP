"use client";

import { useEffect, useRef } from "react";

function Sheet({ cls, src, frames }: { cls: string; src: string; frames: number }) {
  return (
    <span className={`pg-sheet ${cls}`}>
      <img src={src} alt="" loading="lazy" decoding="async" draggable={false} data-frames={frames} />
    </span>
  );
}

const BITS = [
  { cls: "pg-bit--1", src: "/images/grove/wood-chip-a.webp" },
  { cls: "pg-bit--2", src: "/images/grove/wood-chip-a.webp" },
  { cls: "pg-bit--3", src: "/images/grove/wood-chip-b.webp" },
  { cls: "pg-bit--4", src: "/images/grove/wood-chip-b.webp" },
  { cls: "pg-bit--5", src: "/images/grove/leaf-a.webp" },
  { cls: "pg-bit--6", src: "/images/grove/leaf-b.webp" },
  { cls: "pg-bit--7", src: "/images/grove/leaf-a.webp" },
];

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
      <div className="pg-sky">
        <span className="pg-sun" />
        <span className="pg-cloud pg-cloud--a" />
        <span className="pg-cloud pg-cloud--b" />
      </div>

      <div className="pg-ground" />
      <div className="pg-roots" />
      <span className="pg-root-knot pg-root-knot--a" />
      <span className="pg-root-knot pg-root-knot--b" />

      <div className="pg-wings">
        <span className="pg-wing pg-wing--l" />
        <span className="pg-wing pg-wing--r" />
      </div>

      <div className="pg-cast">
        <span className="pg-slot pg-bush pg-bush--l" />
        <span className="pg-slot pg-bush pg-bush--r" />
        <span className="pg-slot pg-bush pg-bush--m" />

        <div className="pg-slot pg-friend pg-slot--alex">
          <Sheet cls="pg-sheet--alex" src="/images/grove/friend-alex-wave-sheet.webp" frames={4} />
        </div>
        <div className="pg-slot pg-friend pg-slot--steve">
          <Sheet cls="pg-sheet--steve" src="/images/grove/friend-steve-sit-sheet.webp" frames={4} />
        </div>
        <div className="pg-slot pg-friend pg-slot--beanie">
          <Sheet cls="pg-sheet--beanie" src="/images/grove/friend-beanie-cheer-sheet.webp" frames={4} />
        </div>

        <span className="pg-slot pg-flower pg-flower--a" />
        <span className="pg-slot pg-flower pg-flower--b" />
        <span className="pg-slot pg-tuft" />

        <div className="pg-slot pg-slot--tree">
          <span className="pg-canopy" />
          <span className="pg-trunk" />
        </div>

        <div className="pg-slot pg-slot--chopper">
          <span className="pg-chopper-clip">
            <img className="pg-chopper-strip" src="/images/grove/zzjuan-chop-sheet.webp" alt="" loading="lazy" decoding="async" draggable={false} />
          </span>
          <span className="pg-impact" />
          <span className="pg-burst">
            {BITS.map((b) => (
              <i key={b.cls} className={`pg-bit ${b.cls}`} style={{ backgroundImage: `url(${b.src})` }} />
            ))}
          </span>
        </div>

        <div className="pg-slot pg-slot--chicken">
          <Sheet cls="pg-sheet--chicken" src="/images/grove/chicken-peck-sheet.webp" frames={4} />
        </div>

        <span className="pg-slot pg-tuft pg-tuft--2" />
      </div>
    </div>
  );
}
