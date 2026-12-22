"use client";

import {
  Activity,
  ChevronRight,
  ExternalLink,
  Home,
  Inbox,
  Lock,
  LogOut,
  Menu,
  Scale,
  ScrollText,
  Server,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { fetchServerAddress, getHealth, logoutStaff } from "@/lib/api-client";
import { CopyIpButton, Toast } from "./ui";

export const INVITE_URL = "https://invitacion.delfostrading.com";

const NAV_ITEMS = [
  { href: "/", label: "Inicio", testId: "sidebar-link-inicio", icon: Home },
  { href: "/jugadores", label: "Jugadores", testId: "sidebar-link-jugadores", icon: Users },
  { href: "/actividad", label: "Actividad", testId: "sidebar-link-actividad", icon: Activity },
  { href: "/reglas", label: "Reglas y rangos", testId: "sidebar-link-reglas", icon: Scale },
  { href: "/end", label: "El End", testId: "sidebar-link-end", icon: Lock },
  { href: "/solicitudes", label: "Solicitudes", testId: "sidebar-link-solicitudes", icon: Inbox },
  { href: "/registros", label: "Registros", testId: "sidebar-link-registros", icon: ScrollText },
] as const;

function breadcrumbLabel(pathname: string): string {
  const found = NAV_ITEMS.find((item) => item.href === pathname);
  return found?.label ?? "Venecoland";
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/";
  const [menuOpen, setMenuOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [serverOnline, setServerOnline] = useState<boolean | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  /* Detectar viewport móvil para aplicar inert a la sidebar cerrada. */
  useEffect(() => {
    const query = window.matchMedia("(max-width: 1023px)");
    const update = () => setIsMobile(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  /* Cerrar el menú móvil al cambiar de ruta. */
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  /* Escape cierra la sidebar móvil. */
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  /* Estado del servidor (health cada 30 s). */
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const health = await getHealth();
        if (!cancelled) setServerOnline(Boolean(health.ok));
      } catch {
        if (!cancelled) setServerOnline(false);
      }
    };
    void load();
    const timer = window.setInterval(() => void load(), 30000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  const handleToast = useCallback((message: string) => setToast(message), []);
  const closeToast = useCallback(() => setToast(null), []);
  const currentLabel = breadcrumbLabel(pathname);
  const sidebarInert = isMobile && !menuOpen;

  return (
    <div className="min-h-dvh bg-[#09090b] text-white">
      <a href="#contenido" className="skip-link">
        Saltar al contenido
      </a>

      {/* Overlay del menú móvil */}
      {menuOpen ? (
        <button
          type="button"
          aria-label="Cerrar menú"
          onClick={() => setMenuOpen(false)}
          className="fixed inset-0 z-[60] bg-black/75 lg:hidden"
        />
      ) : null}

      {/* Sidebar (Sheet en móvil: solo se renderiza abierta; en desktop siempre visible) */}
      {(!isMobile || menuOpen) && (
      <aside
        id="sidebar-panel"
        data-testid="sidebar"
        aria-hidden={sidebarInert || undefined}
        inert={sidebarInert}
        className={`fixed inset-y-0 left-0 z-[70] flex h-dvh w-72 max-w-[85vw] flex-col border-r border-zinc-800 bg-zinc-950 shadow-xl transition-transform duration-200 ease-out lg:translate-x-0 ${
          menuOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center gap-3 border-b border-zinc-800 px-4 py-4">
          <img src="/images/logo-shield-128.png" alt="" className="h-9 w-9 rounded-md border border-zinc-800 object-cover" />
          <div className="min-w-0">
            <p className="font-press truncate text-[13px] leading-5 text-white">VENECOLAND</p>
            <p className="font-silk text-sm font-bold tracking-[0.14em] text-[#e4e4e7]">REMASTER</p>
          </div>
          <button
            type="button"
            onClick={() => setMenuOpen(false)}
            aria-label="Cerrar menú"
            className="ml-auto inline-flex min-h-11 min-w-11 items-center justify-center border border-black bg-[#27272a] text-white hover:bg-[#27272a] lg:hidden"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        <div className="tex-grass texture-band shrink-0" aria-hidden />

        <nav id="sidebar-nav" aria-label="Navegación principal" className="flex-1 overflow-y-auto px-3 py-4">
          <ul className="grid gap-2">
            {NAV_ITEMS.map((item) => {
              const active = item.href === "/" ? pathname === "/" : pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  {/* <a> plano (no next/link): navegación completa garantizada incluso antes de la hidratación. */}
                  <a
                    href={item.href}
                    data-testid={item.testId}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setMenuOpen(false)}
                    className={`flex h-9 items-center gap-3 rounded-md border border-transparent px-3 text-sm font-medium transition-colors ${
                      active
                        ? "bg-zinc-800 text-white"
                        : "text-zinc-400 hover:bg-zinc-800/70 hover:text-white"
                    }`}
                  >
                    <Icon className="h-5 w-5 shrink-0" aria-hidden />
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    {item.testId === "sidebar-link-solicitudes" || item.testId === "sidebar-link-registros" ? <span className="badge-mc badge-mc-gold shrink-0">Staff</span> : null}
                  </a>
                </li>
              );
            })}
          </ul>

          <a
            href={INVITE_URL}
            target="_blank"
            rel="noopener"
            className="mt-5 flex min-h-11 items-center gap-3 border border-[#27272a] px-3 py-2 text-[15px] font-bold text-[#e4e4e7] hover:bg-[#27272a]"
          >
            <ExternalLink className="h-5 w-5 shrink-0" aria-hidden />
            <span className="flex-1">Web de invitación</span>
          </a>
        </nav>

        <div className="border-t-4 border-black bg-[#09090b] px-4 py-4">
          <p className="flex items-center gap-2 text-sm font-bold text-white">
            <span
              aria-hidden
              className={`inline-block h-3 w-3 shrink-0 rounded-full border border-black ${serverOnline ? "bg-[#fafafa]" : serverOnline === false ? "bg-[#f87171]" : "bg-[#a1a1aa]"}`}
            />
            <Server className="h-4 w-4 text-[#e4e4e7]" aria-hidden />
            {serverOnline === null ? "Comprobando servidor…" : serverOnline ? "Servidor en línea" : "Servidor sin conexión"}
          </p>
          <p className="mt-1 text-xs leading-5 text-[#a1a1aa]">Java · Sin premium · AFK libre</p>
          <button
            type="button"
            data-testid="logout-button"
            className="btn-mc-outline mt-3 h-9 w-full text-sm"
            onClick={() => {
              void logoutStaff().finally(() => {
                window.location.href = "/login";
              });
            }}
          >
            <LogOut className="h-4 w-4" aria-hidden /> Cerrar sesión
          </button>
        </div>
      </aside>
      )}

      <div className="min-w-0 lg:pl-72">
        {/* Header */}
        <header data-testid="header" className="sticky top-0 z-40 border-b-4 border-black bg-[#18181b]">
          <div className="flex min-h-16 items-center gap-2 px-3 py-2 sm:gap-3 sm:px-5">
            <button
              ref={menuButtonRef}
              type="button"
              data-testid="menu-button"
              aria-label="Abrir menú"
              aria-expanded={menuOpen}
              aria-controls="sidebar-panel"
              onClick={() => setMenuOpen(true)}
              className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center border border-black bg-[#27272a] text-white shadow-sm hover:bg-[#27272a] lg:hidden"
            >
              <Menu className="h-6 w-6" aria-hidden />
            </button>

            <nav data-testid="breadcrumb" aria-label="Miga de pan" className="min-w-0 flex-1">
              <ol className="flex flex-wrap items-center gap-1 text-sm">
                {pathname !== "/" ? (
                  <>
                    <li>
                      <Link href="/" className="font-bold text-[#e4e4e7] hover:text-[#a0e081] hover:underline">
                        Inicio
                      </Link>
                    </li>
                    <li aria-hidden className="text-[#a1a1aa]">
                      <ChevronRight className="h-4 w-4" />
                    </li>
                  </>
                ) : null}
                <li aria-current="page" className="font-silk truncate font-bold text-white">
                  {currentLabel}
                </li>
              </ol>
            </nav>

            <div className="flex shrink-0 items-center gap-2">
              <CopyIpButton testId="copy-ip" className="btn-mc-secondary px-3 sm:px-4" fetchIp={fetchServerAddress} onMessage={handleToast} />
              <a href={INVITE_URL} data-testid="cta-invite" target="_blank" rel="noopener" aria-label="Solicitar invitación" className="btn-mc px-3 min-[480px]:px-4">
                <span className="hidden min-[520px]:inline">Solicitar invitación</span>
                <span className="min-[520px]:hidden">Invitación</span>
                <ExternalLink className="h-4 w-4 shrink-0" aria-hidden />
              </a>
            </div>
          </div>
          <div className="tex-grass texture-band" aria-hidden />
        </header>

        <main id="contenido" tabIndex={-1} className="mx-auto w-full max-w-[1200px] px-4 py-6 outline-none sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>

        <footer data-testid="footer" className="mt-4 border-t-4 border-black bg-[#09090b]">
          <div className="tex-dirt texture-band" aria-hidden />
          <div className="mx-auto grid w-full max-w-[1200px] gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[1.4fr_1fr_1fr] lg:px-8">
            <div>
              <p className="flex items-center gap-3">
                <img src="/images/logo-shield-128.png" alt="" className="h-10 w-10 rounded-md border border-zinc-800 object-cover" />
                <span className="font-press text-sm text-white">VENECOLAND REMASTER</span>
              </p>
              <p className="mt-3 max-w-md text-sm leading-6 text-[#a1a1aa]">
                SMP vanilla de comunidad, humor sano y reglas claras. Acceso libre, sin premium y con AFK libre: la idea es disfrutar, no cumplir horarios.
              </p>
              <p className="mt-4 flex flex-wrap gap-2">
                <span className="badge-mc badge-mc-dark">Sin premium</span>
                <span className="badge-mc badge-mc-dark">AFK libre</span>
                <span className="badge-mc badge-mc-dark">Java</span>
              </p>
            </div>
            <nav aria-label="Pie de página: secciones">
              <p className="font-silk text-sm font-bold uppercase tracking-wide text-white">Explorar</p>
              <ul className="mt-3 grid gap-2 text-sm">
                {NAV_ITEMS.slice(0, 5).map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} className="font-semibold text-[#a0e081] hover:underline">
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            <nav aria-label="Pie de página: comunidad">
              <p className="font-silk text-sm font-bold uppercase tracking-wide text-white">Comunidad</p>
              <ul className="mt-3 grid gap-2 text-sm">
                <li>
                  <a href={INVITE_URL} target="_blank" rel="noopener" className="font-semibold text-[#a0e081] hover:underline">
                    Solicitar invitación
                  </a>
                </li>
                <li>
                  <Link href="/solicitudes" className="font-semibold text-[#a0e081] hover:underline">
                    Solicitudes del Staff
                  </Link>
                </li>
                <li>
                  <Link href="/reglas" className="font-semibold text-[#a0e081] hover:underline">
                    Escala de Perfil
                  </Link>
                </li>
              </ul>
            </nav>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 border-t-4 border-black px-4 py-4 text-center text-xs text-[#a1a1aa] sm:px-6">
            <img src="/images/creeper-face.svg" alt="" aria-hidden className="h-6 w-6 [image-rendering:pixelated]" />
            <span>Venecoland Remaster · Servidor de comunidad sin afiliación oficial con Mojang ni Microsoft.</span>
          </div>
        </footer>
      </div>

      <Toast message={toast} onClose={closeToast} />
    </div>
  );
}
