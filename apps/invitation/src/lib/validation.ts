/* -------------------------------------------------------------------------- */
/*  Normalización y validación server-side de la solicitud                    */
/* -------------------------------------------------------------------------- */

export const HOURS_OPTIONS = [
  "Menos de 2 h",
  "2 a 5 h",
  "5 a 10 h",
  "10 a 20 h",
  "Más de 20 h",
  "No estoy seguro/a",
] as const;

const QUESTION_SPECS = [
  { key: "about", required: true, min: 10, max: 1500 },
  { key: "play", required: true, min: 10, max: 1200 },
  { key: "build", required: true, min: 10, max: 1500 },
  { key: "ideas", required: true, min: 10, max: 1500 },
  { key: "prank_why", required: false, min: 0, max: 1000 },
  { key: "how_found", required: false, min: 0, max: 300 },
  { key: "anything", required: false, min: 0, max: 1000 },
] as const;

export type QuestionKey = (typeof QUESTION_SPECS)[number]["key"];
export type ApplicationAnswers = Record<QuestionKey, string>;

export const PHONE_PREFIXES = ["0412", "0422", "0414", "0424", "0416", "0426"] as const;

export type ValidatedApplication = {
  name: string;
  mc_nick: string;
  phone: string;
  discord: string;
  age: string | null;
  country: string | null;
  prank_level: number;
  answers: ApplicationAnswers;
  hours_week: string | null;
};

export type ValidationResult =
  | { ok: true; data: ValidatedApplication }
  | { ok: false; fields: Record<string, string> };

/* -------------------------------------------------------------------------- */
/*  Normalización de texto                                                    */
/* -------------------------------------------------------------------------- */

// Controles C0/C1 (en multilínea se conservan \t y \n) + zero-width comunes.
const CONTROL_SINGLE = /[\u0000-\u001F\u007F-\u009F\u200B-\u200D\u2060]/g;
const CONTROL_MULTI = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200D\u2060]/g;

/** Texto de una línea: NFC, quita controles, colapsa espacios y trim. */
export function normalizeLine(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .normalize("NFC")
    .replace(CONTROL_SINGLE, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Texto multilínea: \r\n → \n, quita controles, strip por línea, colapsa
 * 3+ saltos de línea a 2 y trim final.
 */
export function normalizeMultiline(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(CONTROL_MULTI, "")
    .split("\n")
    .map((line) => line.replace(/[^\S\n]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Flags tipo checkbox: true, 1, "true", "on", "1". */
export function isTruthyFlag(value: unknown): boolean {
  if (value === true || value === 1) return true;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    return normalized === "true" || normalized === "on" || normalized === "1";
  }
  return false;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/* -------------------------------------------------------------------------- */
/*  Campos individuales                                                       */
/* -------------------------------------------------------------------------- */

function parseAge(raw: unknown): { ok: true; value: string | null } | { ok: false } {
  if (raw === undefined || raw === null) return { ok: true, value: null };
  if (typeof raw === "boolean") return { ok: false };
  if (typeof raw === "number") {
    if (!Number.isInteger(raw) || raw < 5 || raw > 99) return { ok: false };
    return { ok: true, value: String(raw) };
  }
  if (typeof raw === "string") {
    const normalized = normalizeLine(raw);
    if (normalized === "") return { ok: true, value: null };
    if (!/^\d{1,3}$/.test(normalized)) return { ok: false };
    const parsed = Number(normalized);
    if (!Number.isInteger(parsed) || parsed < 5 || parsed > 99) return { ok: false };
    return { ok: true, value: String(parsed) };
  }
  return { ok: false };
}

function parsePrankLevel(raw: unknown): number | null {
  if (typeof raw === "number") {
    return Number.isInteger(raw) && raw >= 1 && raw <= 5 ? raw : null;
  }
  if (typeof raw === "string") {
    const normalized = raw.trim();
    if (!/^[1-5]$/.test(normalized)) return null;
    return Number(normalized);
  }
  // boolean, null, undefined, objetos, arrays… → inválido
  return null;
}

/** Teléfono VE obligatorio: prefijo válido + 7 dígitos → normalizado `0412-1234567`. */
function parsePhone(raw: unknown): { ok: true; value: string } | { ok: false } {
  if (typeof raw !== "string") return { ok: false };
  const compact = normalizeLine(raw).replace(/[\s]/g, "");
  const match = /^(0412|0422|0414|0424|0416|0426)-?(\d{7})$/.exec(compact);
  if (!match) return { ok: false };
  return { ok: true, value: `${match[1]}-${match[2]}` };
}

function parseHoursWeek(raw: unknown): { ok: true; value: string | null } | { ok: false } {
  if (raw === undefined || raw === null) return { ok: true, value: null };
  if (typeof raw !== "string") return { ok: false };
  const normalized = normalizeLine(raw);
  if (normalized === "") return { ok: true, value: null };
  return (HOURS_OPTIONS as readonly string[]).includes(normalized)
    ? { ok: true, value: normalized }
    : { ok: false };
}

/* -------------------------------------------------------------------------- */
/*  Validación completa                                                       */
/* -------------------------------------------------------------------------- */

export function validateApplication(body: Record<string, unknown>): ValidationResult {
  const fields: Record<string, string> = {};

  // name: req, 2..80
  const name = normalizeLine(body.name);
  if (name.length < 2) {
    fields.name = "Escribe tu nombre (mínimo 2 caracteres).";
  } else if (name.length > 80) {
    fields.name = "Máximo 80 caracteres.";
  }

  // mc_nick: req, /^[A-Za-z0-9_]{3,16}$/
  const mcNick = normalizeLine(body.mc_nick);
  if (mcNick.length === 0) {
    fields.mc_nick = "Escribe tu usuario de Minecraft.";
  } else if (!/^[A-Za-z0-9_]{3,16}$/.test(mcNick)) {
    fields.mc_nick = "Debe tener 3–16 caracteres: letras, números o guion bajo (_), sin espacios.";
  }

  // phone: obligatorio, prefijo VE + 7 dígitos (normalizado 0412-1234567)
  const phone = parsePhone(body.phone);
  if (!phone.ok) {
    fields.phone = "Escribe un teléfono venezolano válido: prefijo 0412, 0422, 0414, 0424, 0416 o 0426 y 7 dígitos.";
  }

  // discord: opcional, 0..64 (puede ir "")
  const discord = normalizeLine(body.discord);
  if (discord.length > 64) {
    fields.discord = "Máximo 64 caracteres.";
  }

  // age: opcional, dígitos 1-3, entero 5..99
  const age = parseAge(body.age);
  if (!age.ok) {
    fields.age = "Edad inválida (o déjala vacía).";
  }

  // country: opcional, ≤60
  const country = normalizeLine(body.country);
  if (country.length > 60) {
    fields.country = "Máximo 60 caracteres.";
  }

  // prank_level: req, entero 1..5
  const prankLevel = parsePrankLevel(body.prank_level);
  if (prankLevel === null) {
    fields.prank_level = "Elige tu nivel de prank.";
  }

  // answers: objeto con 7 preguntas
  const answersRaw: Record<string, unknown> = isPlainObject(body.answers) ? body.answers : {};
  const answers: ApplicationAnswers = {
    about: "",
    play: "",
    build: "",
    ideas: "",
    prank_why: "",
    how_found: "",
    anything: "",
  };
  for (const spec of QUESTION_SPECS) {
    const value = normalizeMultiline(answersRaw[spec.key]);
    answers[spec.key] = value;
    if (spec.required && value.length === 0) {
      fields[spec.key] = "Responde esta pregunta.";
    } else if (spec.required && value.length < spec.min) {
      fields[spec.key] = "Cuéntanos un poco más (mínimo 10 caracteres).";
    } else if (value.length > spec.max) {
      fields[spec.key] = `Máximo ${spec.max} caracteres.`;
    }
  }

  // hours_week: opcional, en lista blanca
  const hoursWeek = parseHoursWeek(body.hours_week);
  if (!hoursWeek.ok) {
    fields.hours_week = "Opción de disponibilidad inválida.";
  }

  // accept_rules / accept_contact: obligatorios (truthy)
  if (!isTruthyFlag(body.accept_rules)) {
    fields.accept_rules = "Debes aceptar las reglas para enviar tu solicitud.";
  }
  if (!isTruthyFlag(body.accept_contact)) {
    fields.accept_contact = "Debes aceptar que el admin revise tu solicitud y te contacte por el teléfono que facilites.";
  }

  if (Object.keys(fields).length > 0) {
    return { ok: false, fields };
  }

  return {
    ok: true,
    data: {
      name,
      mc_nick: mcNick,
      phone: phone.ok ? phone.value : "",
      discord,
      age: age.ok ? age.value : null,
      country: country === "" ? null : country,
      prank_level: prankLevel as number,
      answers,
      hours_week: hoursWeek.ok ? hoursWeek.value : null,
    },
  };
}
