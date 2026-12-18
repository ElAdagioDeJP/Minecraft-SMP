"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, Menu, Pickaxe, X } from "lucide-react";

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
          <CopyIpButton variant="chip" />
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

export function CopyIpButton({ variant }: { variant?: "chip" }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  const onCopy = async () => {
    const text = "62.171.130.185:25565";
    let ok = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.top = "-1000px";
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand("copy");
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setCopied(true);
      showToast(`IP copiada: ${text}`);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 1900);
    } else {
      showToast(`No se pudo copiar. La IP es ${text}`);
    }
  };

  if (variant === "chip") {
    return (
      <button type="button" className="btn btn-outline btn-sm hide-md" data-copy="62.171.130.185:25565" onClick={onCopy} aria-label="Copiar IP del servidor">
        <code>62.171.130.185:25565</code>
        {copied ? <Check className="icon icon-xs" aria-hidden="true" /> : <Copy className="icon icon-xs" aria-hidden="true" />}
      </button>
    );
  }

  return (
    <button type="button" className="btn btn-outline btn-xs" data-copy="62.171.130.185:25565" onClick={onCopy} aria-label="Copiar IP del servidor">
      {copied ? <Check className="icon icon-xs" aria-hidden="true" /> : <Copy className="icon icon-xs" aria-hidden="true" />}
      <span className="copy-label">{copied ? "¡Copiada!" : "Copiar"}</span>
    </button>
  );
}

export function CopyIpHero() {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  const onCopy = async () => {
    const text = "62.171.130.185:25565";
    let ok = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.top = "-1000px";
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand("copy");
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setCopied(true);
      showToast(`IP copiada: ${text}`);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 1900);
    } else {
      showToast(`No se pudo copiar. La IP es ${text}`);
    }
  };

  return (
    <button type="button" className="btn btn-primary btn-lg hero-copy-btn" data-copy="62.171.130.185:25565" onClick={onCopy} aria-label="Copiar IP del servidor">
      <span className="hero-copy-main">
        <Pickaxe className="icon" aria-hidden="true" /> JUGAR: 62.171.130.185:25565
      </span>
      <span className="btn-sub">{copied ? "¡IP copiada! Pégala en Minecraft" : "Clic para copiar la IP · Java 26.4"}</span>
    </button>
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
