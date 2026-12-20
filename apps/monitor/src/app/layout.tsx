import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AppShell } from "@/components/AppShell";
import { IntroOverlay } from "@/components/IntroOverlay";
import { SESSION_COOKIE_NAME, isValidSessionCookieValue } from "@/lib/server/auth";
import "./globals.css";

const geistSans = Geist({
  subsets: ["latin"],
  variable: "--font-geist-sans",
  display: "swap",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://monitor.delfostrading.com"),
  icons: {
    icon: "/images/logo-shield-128.png",
    shortcut: "/images/logo-shield-128.png",
  },
  title: "Venecoland Remaster — Monitor del servidor",
  description:
    "Monitor de Venecoland Remaster: jugadores en línea, actividad, rankings, reglas y Escala de Perfil. SMP vanilla, sin premium y con AFK libre.",
  openGraph: {
    title: "Venecoland Remaster",
    description: "SMP vanilla de comunidad: consulta jugadores, actividad, rankings y reglas del servidor.",
    type: "website",
    images: [
      {
        url: "/images/og-image.jpg",
        width: 1200,
        height: 630,
        alt: "Venecoland Remaster",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Venecoland Remaster",
    description: "Monitor del servidor: jugadores, actividad, rankings y reglas.",
    images: ["/images/og-image.jpg"],
  },
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const pathname = (await headers()).get("x-pathname") ?? "/";
  const isLogin = pathname === "/login" || pathname.startsWith("/login/");

  if (!isLogin) {
    const session = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
    if (!isValidSessionCookieValue(session)) {
      redirect(pathname === "/" ? "/login" : `/login?next=${encodeURIComponent(pathname)}`);
    }
  }

  return (
    <html lang="es" data-scroll-behavior="smooth" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body className="font-sans bg-background text-foreground antialiased">
        {isLogin ? (
          children
        ) : (
          <>
            <IntroOverlay />
            <AppShell>{children}</AppShell>
          </>
        )}
      </body>
    </html>
  );
}
