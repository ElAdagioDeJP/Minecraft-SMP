"use client";

import { useEffect, useRef } from "react";

function Frames() {
  return (
    <>
      <i style={{ ["--i" as string]: 0 }} />
      <i style={{ ["--i" as string]: 1 }} />
      <i style={{ ["--i" as string]: 2 }} />
      <i style={{ ["--i" as string]: 3 }} />
    </>
  );
}

function GroundActor({ cls }: { cls: string }) {
  return (
    <span className={`safari-actor ${cls}`}>
      <span className="safari-facing">
        <span className="safari-sprite">
          <Frames />
        </span>
      </span>
    </span>
  );
}

function MonkeyActor({ cls }: { cls: string }) {
  return (
    <span className={`safari-actor ${cls}`}>
      <span className="safari-pendulum">
        <span className="safari-facing">
          <span className="safari-sprite">
            <Frames />
          </span>
        </span>
      </span>
    </span>
  );
}

export function PixelSafari() {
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
      { rootMargin: "160px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={rootRef} className="pixel-safari" aria-hidden="true">
      <div className="safari-stars" />
      <div className="safari-drift safari-drift--far" />
      <div className="safari-drift safari-drift--mist" />

      <div className="safari-vines">
        <span className="safari-vine safari-vine--1" />
        <span className="safari-vine safari-vine--2" />
        <span className="safari-vine safari-vine--3" />
        <span className="safari-vine safari-vine--4" />
      </div>

      <div className="safari-ground" />

      <div className="safari-lane safari-lane--ground">
        <GroundActor cls="safari-actor--capy-b" />
        <GroundActor cls="safari-actor--baby-b" />
        <GroundActor cls="safari-actor--capy-a" />
        <GroundActor cls="safari-actor--baby-a" />
      </div>

      <div className="safari-lane safari-lane--air">
        <MonkeyActor cls="safari-actor--monkey-b" />
        <MonkeyActor cls="safari-actor--monkey-a" />
        <MonkeyActor cls="safari-actor--monkey-j" />
      </div>

      <div className="safari-canopy" />

      <div className="safari-fireflies">
        <i /><i /><i /><i /><i /><i />
      </div>

      <div className="safari-still">
        <span className="safari-still-actor safari-still__capy">
          <span className="safari-sprite"><Frames /></span>
        </span>
        <span className="safari-still-actor safari-still__baby">
          <span className="safari-sprite"><Frames /></span>
        </span>
        <span className="safari-still-actor safari-still__monkey">
          <span className="safari-sprite"><Frames /></span>
        </span>
      </div>
    </div>
  );
}
