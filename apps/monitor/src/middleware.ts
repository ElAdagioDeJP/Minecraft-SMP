import { NextResponse, type NextRequest } from "next/server";

/**
 * Gate solo-Staff (primera capa, Edge): exige cookie de sesión con forma válida
 * (v1.<exp>.<hmac64> no caducada). La firma se verifica en Node (layout + API routes)
 * con src/lib/server/auth.ts. Públicos: /login, /api/auth/login, /api/health y estáticos.
 * Sin sesión: páginas -> redirect /login (con ?next=), APIs -> 401 JSON.
 */

const SESSION_COOKIE_NAME = "vc_staff_session";

function hasSessionShape(req: NextRequest): boolean {
  const value = req.cookies.get(SESSION_COOKIE_NAME)?.value ?? "";
  const match = /^v1\.(\d+)\.([0-9a-f]{64})$/.exec(value.trim());
  if (!match) return false;
  const exp = Number(match[1]);
  return Number.isFinite(exp) && exp > Math.floor(Date.now() / 1000);
}

function isPublic(pathname: string): boolean {
  return (
    pathname === "/login" ||
    pathname.startsWith("/login/") ||
    pathname === "/api/auth/login" ||
    pathname === "/api/health"
  );
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const res = NextResponse.next();
  res.headers.set("x-pathname", pathname);

  if (isPublic(pathname)) return res;

  if (hasSessionShape(req)) return res;

  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { error: "unauthorized" },
      {
        status: 401,
        headers: {
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
          "Referrer-Policy": "same-origin",
          "X-Frame-Options": "DENY",
        },
      },
    );
  }

  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  if (pathname !== "/") url.searchParams.set("next", pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|images/|textures/).*)"],
};
