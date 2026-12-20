"use client";

import { useEffect, useRef, useState } from "react";
import { Menu, X } from "lucide-react";

export function showToast(msg: string) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("is-on");
  window.setTimeout(() => el.classList.remove("is-on"), 2300);
}

const NAV = [
  { href: "#filosofia", label: "Filosofía" },
  { href: "#pranks", label: "Pranks" },
  { href: "#reglas", label: "Reglas" },
  { href: "#invitacion", label: "Invitación" },
  { href: "#faq", label: "FAQ" },
];

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  const close = () => setOpen(false);

  return (
    <header ref={headerRef} className="site-header" id="topbar">
      <div className="container-x header-inner">
        <a className="brand" href="#inicio" aria-label="Venecoland Remaster — Inicio">
          <span className="brand-logo" aria-hidden="true">
            <img src="/images/logo-shield-128.png" alt="" width={40} height={40} />
          </span>
          <span className="brand-name">
            Venecoland <span className="brand-muted">Remaster</span>
          </span>
          <span className="badge badge-outline">Invitación</span>
        </a>
        <nav className="main-nav" aria-label="Principal">
          {NAV.map((item) => (
            <a key={item.href} href={item.href}>
              {item.label}
            </a>
          ))}
        </nav>
        <div className="header-actions">
          <a className="btn btn-primary btn-sm header-cta" href="#invitacion">
            Solicitar invitación
          </a>
          <button
            type="button"
            className="btn btn-ghost btn-icon nav-toggle"
            id="navToggle"
            aria-expanded={open}
            aria-controls="mobileNav"
            aria-label={open ? "Cerrar menú" : "Abrir menú"}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X className="icon" aria-hidden="true" /> : <Menu className="icon" aria-hidden="true" />}
          </button>
        </div>
      </div>
      {open ? (
        <div className="mobile-nav" id="mobileNav">
          <nav className="container-x" aria-label="Menú móvil">
            {NAV.map((item) => (
              <a key={item.href} href={item.href} onClick={close}>
                {item.label}
              </a>
            ))}
            <a href="#como" onClick={close}>
              Cómo funciona
            </a>
            <a className="btn btn-primary btn-block" href="#invitacion" onClick={close}>
              Solicitar invitación
            </a>
          </nav>
        </div>
      ) : (
        <div className="mobile-nav" id="mobileNav" hidden>
          <nav className="container-x" aria-label="Menú móvil" />
        </div>
      )}
    </header>
  );
}

export function RevealObserver() {
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]"));
    const reduced = !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced || !("IntersectionObserver" in window)) {
      els.forEach((el) => el.classList.add("is-in"));
      return;
    }
    els.forEach((el) => el.classList.add("reveal"));
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-in");
            io.unobserve(entry.target);
          }
        });
      },
      { rootMargin: "0px 0px -6% 0px", threshold: 0.06 },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
  return null;
}
