import { SESSION_COOKIE_NAME, hasValidSession } from "@/lib/server/auth";
import { appendAuthLog, clientIp } from "@/lib/server/auth-log";
import { jsonResponse } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    if (hasValidSession(req)) {
      appendAuthLog("logout", "ok", clientIp(req));
    }
    const res = jsonResponse({ ok: true });
    res.cookies.set(SESSION_COOKIE_NAME, "", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
      secure: process.env.NODE_ENV === "production",
    });
    return res;
  } catch {
    const res = jsonResponse({ ok: true });
    res.cookies.set(SESSION_COOKIE_NAME, "", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
      secure: process.env.NODE_ENV === "production",
    });
    return res;
  }
}
