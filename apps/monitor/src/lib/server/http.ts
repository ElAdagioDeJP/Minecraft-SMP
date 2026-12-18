import { NextResponse } from "next/server";

/**
 * Helpers HTTP compartidos por las API routes (solo servidor).
 * Replica las cabeceras JSON del backend original.
 */

const JSON_HEADERS: Record<string, string> = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin",
  "X-Frame-Options": "DENY",
};

export function jsonResponse(data: unknown, status = 200): NextResponse {
  return NextResponse.json(data, { status, headers: JSON_HEADERS });
}

export function errorResponse(error: string, status: number): NextResponse {
  return jsonResponse({ error }, status);
}

export type LimitedJsonResult =
  | { ok: true; value: unknown }
  | { ok: false; error: "bad_length" | "bad_size" | "bad_json" };

/**
 * Lee y parsea el body JSON con límite de tamaño (16 KB por defecto),
 * igual que el _read_json del backend original:
 *  - Content-Length inválido -> bad_length
 *  - vacío o mayor que el límite -> bad_size
 *  - JSON inválido -> bad_json
 */
export async function readLimitedJson(
  req: Request,
  maxBytes = 16384,
): Promise<LimitedJsonResult> {
  const lengthHeader = req.headers.get("content-length");
  if (lengthHeader !== null) {
    const n = Number(lengthHeader);
    if (!Number.isFinite(n)) {
      return { ok: false, error: "bad_length" };
    }
    if (n <= 0 || n > maxBytes) {
      return { ok: false, error: "bad_size" };
    }
  }

  let text: string;
  try {
    text = await req.text();
  } catch {
    return { ok: false, error: "bad_json" };
  }

  if (Buffer.byteLength(text, "utf-8") > maxBytes) {
    return { ok: false, error: "bad_size" };
  }
  if (text.trim() === "") {
    return { ok: false, error: "bad_size" };
  }

  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, error: "bad_json" };
  }
}
