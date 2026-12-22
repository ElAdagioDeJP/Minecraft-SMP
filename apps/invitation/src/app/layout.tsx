import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import "./navbar.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" });

const TITLE = "Venecoland Remaster — Invitación abierta";
const DESCRIPTION =
  "SMP vanilla 26.4 chill con amigos, inspirado en EliteCraft 4. Sin mínimo de horas. Elige tu nivel de prank (Escala de Perfil 1-5) y envía tu solicitud: el admin la revisa a mano y, si eres aceptado, te avisa por el teléfono que facilites.";

export const metadata: Metadata = {
  metadataBase: new URL("https://invitacion.delfostrading.com"),
  title: TITLE,
  description: DESCRIPTION,
  keywords: ["Venecoland Remaster", "Minecraft", "SMP vanilla", "invitación", "EliteCraft", "pranks"],
  authors: [{ name: "Venecoland Remaster" }],
  openGraph: {
    type: "website",
    locale: "es_ES",
    siteName: "Venecoland Remaster",
    title: TITLE,
    description: DESCRIPTION,
    url: "https://invitacion.delfostrading.com/",
    images: [{ url: "/images/og-image.jpg", width: 1200, height: 630, alt: "Venecoland Remaster — Invitación abierta. SMP vanilla 26.4 chill con amigos." }],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: ["/images/og-image.jpg"],
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#09090b",
  colorScheme: "dark",
};

/**
 * CSS crítico de la intro: garantiza que el overlay de tierra (renderizado en SSR)
 * cubra el viewport opaco desde el primer paint aunque el CSS externo tarde.
 * Con prefers-reduced-motion se oculta la intro y se muestra la web directamente.
 */
const INTRO_CRITICAL_CSS = [
  "#intro-overlay{position:fixed;inset:0;z-index:250;display:flex;align-items:center;justify-content:center;overflow:hidden;background:#79553a}",
  "#intro-overlay .intro-dirt-full{position:absolute;inset:0;width:100%;height:100%;z-index:1;border:0;padding:0;margin:0;background-color:#79553a;cursor:pointer;overflow:hidden}",
  '#intro-overlay .intro-dirt-bg{position:absolute;inset:-10px;background-color:#79553a;background-image:url("/textures/dirt-block.webp");background-repeat:repeat;background-size:96px 96px;background-position:10px 10px;image-rendering:pixelated;pointer-events:none}',
  "#intro-overlay .intro-tiles{position:absolute;inset:0;z-index:4;pointer-events:none;display:grid;opacity:0}",
  "#intro-overlay .intro-dirt-full.is-broken .intro-tiles{opacity:1}",
  "#intro-overlay .intro-caption{position:absolute;left:0;right:0;bottom:7%;z-index:8;padding:0 1.1rem;text-align:center;pointer-events:none;color:#fff}",
  "#intro-overlay .intro-skip{position:absolute;top:.85rem;right:.85rem;z-index:10}",
  "body.intro-playing{overflow:hidden}",
  "body.intro-playing .hero-center-card{opacity:0;transform:translateY(56px)}",
  "@media (max-width:680px){#intro-overlay .intro-dirt-bg{background-size:64px 64px}#intro-overlay .intro-skip{top:.7rem;right:.7rem}}",
  "@media (prefers-reduced-motion:reduce){#intro-overlay{display:none!important}body.intro-playing{overflow:auto!important}body.intro-playing .hero-center-card{opacity:1!important;transform:none!important}}",
].join("");

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${geist.variable} ${geistMono.variable}`}>
      <head>
        <link rel="preload" href="/sounds/breaking-stone.mp3" as="audio" type="audio/mpeg" />
        <style dangerouslySetInnerHTML={{ __html: INTRO_CRITICAL_CSS }} />
      </head>
      <body className="intro-playing">{children}</body>
    </html>
  );
}
