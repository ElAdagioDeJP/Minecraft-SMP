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

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${geist.variable} ${geistMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
