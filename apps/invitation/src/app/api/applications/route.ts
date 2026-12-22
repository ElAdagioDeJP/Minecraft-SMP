import { insertApplication, json } from "@/lib/db";
import { checkRateLimit, getClientIpHash, recordSubmission } from "@/lib/rate-limit";
import { validateApplication } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 32768;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Honeypot: campo `website` visible para bots; si viene con algo, se descarta. */
function isHoneypotTripped(body: Record<string, unknown>): boolean {
  const value = body.website;
  if (typeof value === "string") return value.trim().length > 0;
  return Boolean(value);
}

export async function POST(req: Request): Promise<Response> {
  try {
    // 1) Límite de tamaño (cabecera y cuerpo real)
    const contentLength = req.headers.get("content-length");
    if (contentLength !== null && Number(contentLength) > MAX_BODY_BYTES) {
      return json({ ok: false, error: "La solicitud es demasiado grande." }, { status: 413 });
    }

    let raw: string;
    try {
      raw = await req.text();
    } catch {
      return json({ ok: false, error: "JSON inválido." }, { status: 400 });
    }
    if (Buffer.byteLength(raw, "utf8") > MAX_BODY_BYTES) {
      return json({ ok: false, error: "La solicitud es demasiado grande." }, { status: 413 });
    }
    if (raw.trim() === "") {
      return json({ ok: false, error: "La solicitud está vacía." }, { status: 400 });
    }

    // 2) Parseo JSON
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return json({ ok: false, error: "JSON inválido." }, { status: 400 });
    }
    if (!isPlainObject(parsed)) {
      return json({ ok: false, error: "JSON inválido." }, { status: 400 });
    }

    // 3) Honeypot (se responde como fallo genérico, sin guardar ni registrar rate limit)
    if (isHoneypotTripped(parsed)) {
      return json({ ok: false, error: "No se pudo procesar la solicitud." }, { status: 400 });
    }

    // 4) Rate limit por hash de IP
    let ipHash: string;
    try {
      ipHash = getClientIpHash(req);
    } catch (err) {
      console.error("[api/applications] ip hash failed:", err instanceof Error ? err.message : "unknown");
      return json({ ok: false, error: "Error interno." }, { status: 500 });
    }
    const limit = checkRateLimit(ipHash);
    if (!limit.allowed) {
      return json(
        { ok: false, error: limit.error },
        { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
      );
    }

    // 5) Validación server-side
    const validation = validateApplication(parsed);
    if (!validation.ok) {
      return json(
        { ok: false, error: "Revisa los campos marcados.", fields: validation.fields },
        { status: 400 },
      );
    }
    const data = validation.data;

    // 6) Inserción
    const answersJson = JSON.stringify({
      about: data.answers.about,
      play: data.answers.play,
      build: data.answers.build,
      ideas: data.answers.ideas,
      prank_why: data.answers.prank_why,
      how_found: data.answers.how_found,
      anything: data.answers.anything,
      accept_contact: true,
      waiver_ack: data.prank_level === 5,
    });

    let id: number;
    try {
      id = insertApplication({
        name: data.name,
        mc_nick: data.mc_nick,
        phone: data.phone,
        discord: data.discord,
        age: data.age,
        country: data.country,
        prank_level: data.prank_level,
        answers_json: answersJson,
        hours_week: data.hours_week,
        ip_hash: ipHash,
      });
    } catch (err) {
      console.error("[api/applications] insert failed:", err instanceof Error ? err.message : "unknown");
      return json({ ok: false, error: "Error interno." }, { status: 500 });
    }

    // 7) Solo los envíos guardados cuentan para el rate limit
    recordSubmission(ipHash);

    return json(
      {
        ok: true,
        id,
        code: `#${String(id).padStart(6, "0")}`,
        message: "Solicitud enviada",
        // Los enlaces de la comunidad (Discord y WhatsApp) solo se entregan a quien ya envio su formulario.
        discord_url: "https://discord.gg/QDxqnyvqMj",
        whatsapp_url: "https://chat.whatsapp.com/BVvbye2o0ds2dSKwIpdZPd",
      },
      { status: 201 },
    );
  } catch (err) {
    console.error("[api/applications] unexpected error:", err instanceof Error ? err.message : "unknown");
    return json({ ok: false, error: "Error interno." }, { status: 500 });
  }
}
