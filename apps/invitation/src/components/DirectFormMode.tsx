"use client";

import { useEffect } from "react";

/**
 * Modo directo (/formulario): la web se abre sin la intro de tierra, hace scroll
 * inmediato a la sección del formulario (#invitacion) y, en escritorio, enfoca
 * el primer campo (en móvil no enfoca para no abrir el teclado de golpe).
 */
export function DirectFormMode() {
  useEffect(() => {
    document.body.classList.remove("intro-playing");
    document.body.classList.add("intro-done");

    const land = (focusFirst: boolean) => {
      // Directo a la tarjeta del formulario (los campos visibles desde el primer vistazo).
      const target = document.getElementById("formCard") ?? document.getElementById("invitacion");
      if (!target) return;
      const header = document.querySelector<HTMLElement>(".site-header");
      const headerH = header && header.offsetParent !== null ? header.offsetHeight : 0;
      const offset = headerH + 12;
      const top = Math.max(0, target.getBoundingClientRect().top + window.scrollY - offset);
      // El CSS global usa scroll-behavior:smooth: lo desactivamos un instante para caer directo.
      const root = document.documentElement;
      const prev = root.style.scrollBehavior;
      root.style.scrollBehavior = "auto";
      window.scrollTo(0, top);
      root.style.scrollBehavior = prev;
      if (focusFirst) {
        const first = document.getElementById("f-name") as HTMLInputElement | null;
        first?.focus({ preventScroll: true });
      }
    };

    const desktop = window.matchMedia("(min-width: 761px)").matches;
    land(desktop);
    const t1 = window.setTimeout(() => land(false), 80);
    const t2 = window.setTimeout(() => land(desktop), 380);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  return null;
}
