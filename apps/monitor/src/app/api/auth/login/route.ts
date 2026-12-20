import {
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  createSessionCookieValue,
  isLoginRateLimited,
  recordLoginAttempt,
  verifyStaffKey,
} from "@/lib/server/auth";
import { appendAuthLog, clientIp } from "@/lib/server/auth-log";
import { errorResponse, jsonResponse, readLimitedJson } from "@/lib/server/http";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function safeNext(raw: string | null | undefined): string {
  const value = (raw ?? "").trim();
  return value.startsWith("/") && !value.startsWith("//") && value !== "/login" ? value : "/";
}

function setSessionCookie(res: NextResponse): void {
  res.cookies.set(SESSION_COOKIE_NAME, createSessionCookieValue(), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
    secure: process.env.NODE_ENV === "production",
  });
}

export async function POST(req: Request) {
  const ip = clientIp(req);
  const contentType = req.headers.get("content-type") ?? "";
  const isForm = contentType.includes("application/x-www-form-urlencoded");

  const fail = (status: number, error: string, next: string) => {
    if (isForm) {
      const url = new URL("/login", req.url);
      url.searchParams.set("error", status === 429 ? "rate" : "1");
      if (next !== "/") url.searchParams.set("next", next);
      return NextResponse.redirect(url, 303);
    }
    return errorResponse(error, status);
  };

  try {
    if (isLoginRateLimited(ip)) {
      appendAuthLog("login", "rate_limited", ip);
      return fail(429, "too_many_attempts", "/");
    }
    recordLoginAttempt(ip);

    let key = "";
    let next = "/";
    if (isForm) {
      const form = await req.formData();
      const rawKey = form.get("key");
      key = typeof rawKey === "string" ? rawKey : "";
      const rawNext = form.get("next");
      next = safeNext(typeof rawNext === "string" ? rawNext : null);
    } else {
      const body = await readLimitedJson(req, 16384);
      if (!body.ok) {
        appendAuthLog("login", "fail", ip);
        return fail(400, body.error, "/");
      }
      const obj =
        body.value !== null && typeof body.value === "object" && !Array.isArray(body.value)
          ? (body.value as Record<string, unknown>)
          : {};
      const keyRaw = obj.key ?? obj.token ?? obj.password;
      key = typeof keyRaw === "string" ? keyRaw : "";
      next = safeNext(typeof obj.next === "string" ? obj.next : null);
    }

    if (!verifyStaffKey(key)) {
      appendAuthLog("login", "fail", ip);
      return fail(401, "unauthorized", next);
    }

    appendAuthLog("login", "ok", ip);
    if (isForm) {
      const res = NextResponse.redirect(new URL(next, req.url), 303);
      setSessionCookie(res);
      return res;
    }
    const res = jsonResponse({ ok: true });
    setSessionCookie(res);
    return res;
  } catch {
    return errorResponse("internal error", 500);
  }
}
