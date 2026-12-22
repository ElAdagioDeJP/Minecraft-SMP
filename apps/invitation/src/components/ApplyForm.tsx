"use client";

import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { Check, ExternalLink, Flame, Loader2, Shield } from "lucide-react";
import gsap from "gsap";
import { FlameRow, LEVEL_SIGILS } from "./PranksTabs";
import type { PrankLevel } from "./types";
import { showToast } from "./Chrome";

const ANSWER_LIMITS: Record<string, { required: boolean; min: number; max: number }> = {
  about: { required: true, min: 10, max: 1500 },
  play: { required: true, min: 10, max: 1200 },
  build: { required: true, min: 10, max: 1500 },
  ideas: { required: true, min: 10, max: 1500 },
  prank_why: { required: false, min: 0, max: 1000 },
  how_found: { required: false, min: 0, max: 300 },
  anything: { required: false, min: 0, max: 1000 },
};
const ANSWER_KEYS = Object.keys(ANSWER_LIMITS);
const NICK_RE = /^[A-Za-z0-9_]{3,16}$/;
const ORDER = [
  "name", "mc_nick", "discord", "age", "country", "prank_level",
  "about", "play", "build", "ideas", "prank_why", "how_found", "anything",
  "phone", "accept_rules", "accept_contact",
];
const INPUT_ID: Record<string, string> = {
  name: "f-name", mc_nick: "f-nick", discord: "f-discord", age: "f-age", country: "f-country",
  about: "f-about", play: "f-play", build: "f-build", ideas: "f-ideas",
  prank_why: "f-prank_why", how_found: "f-how_found", anything: "f-anything",
  phone: "f-phone-number",
  accept_rules: "f-rules", accept_contact: "f-contact",
};
const PHONE_PREFIXES = [
  { value: "0412", label: "0412 · Digitel" },
  { value: "0422", label: "0422 · Digitel" },
  { value: "0414", label: "0414 · Movistar" },
  { value: "0424", label: "0424 · Movistar" },
  { value: "0416", label: "0416 · Movilnet" },
  { value: "0426", label: "0426 · Movilnet" },
] as const;

const TEXT_FIELDS = [
  { key: "mc_nick", id: "f-nick", label: "1. Nickname exacto de Minecraft", required: true, maxLength: 16, autoComplete: "off", placeholder: "Ej. TuNick_123" },
  { key: "name", id: "f-name", label: "2. Tu nombre", required: true, maxLength: 80, autoComplete: "name", placeholder: "¿Cómo te llamas?" },
] as const;

const QUESTIONS = [
  { key: "about", label: "Cuéntanos de ti y de tu estilo de juego", required: true, maxLength: 1500, placeholder: "Edad, gustos, cómo te gusta jugar (tranquilo, técnico, constructor, explorador...), si sueles jugar en grupo..." },
  { key: "play", label: "¿Qué te gusta hacer en Minecraft?", required: true, maxLength: 1200, placeholder: "Construir, redstone, granjas, explorar, coleccionar, hacer bromas..." },
  { key: "build", label: "¿Qué planeas construir o aportar al servidor?", required: true, maxLength: 1500, placeholder: "Tu base, proyectos comunitarios, ayuda a otros jugadores, buen ambiente..." },
  { key: "ideas", label: "¿Qué ideas o proyectos traes?", required: true, maxLength: 1500, placeholder: "Eventos, zonas comunes, historias, retos, colaboraciones..." },
  { key: "prank_why", label: "¿Por qué elegiste ese nivel de prank?", required: false, maxLength: 1000, placeholder: "Opcional, pero nos ayuda a conocerte mejor." },
  { key: "how_found", label: "¿Cómo nos conociste?", required: false, maxLength: 300, placeholder: "Opcional: un amigo, una comunidad, una publicación..." },
  { key: "anything", label: "¿Algo más que quieras contarnos?", required: false, maxLength: 1000, placeholder: "Opcional: lo que quieras que el admin sepa." },
] as const;

function LevelIcon({ level }: { level: PrankLevel }) {
  const Sigil = LEVEL_SIGILS[level.sigil ?? "shield"] ?? Shield;
  return (
    <span className="icon-box icon-box-sm" aria-hidden="true">
      <Sigil className="icon" />
    </span>
  );
}

export function ApplyForm({ levels, hoursOptions }: { levels: PrankLevel[]; hoursOptions: string[] }) {
  const formRef = useRef<HTMLFormElement>(null);
  const successRef = useRef<HTMLDivElement>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [alert, setAlert] = useState<{ msg: string; ok: boolean } | null>(null);
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [code, setCode] = useState("#000000");
  const [discordUrl, setDiscordUrl] = useState("");
  const [whatsappUrl, setWhatsappUrl] = useState("");
  const [selectedLevel, setSelectedLevel] = useState<number | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [step, setStep] = useState(1);

  // GSAP: pulso suave de la barra tricolor del paso actual.
  useEffect(() => {
    const tw = gsap.to(".fp-seg.is-active", {
      filter: "brightness(1.3)",
      duration: 0.8,
      yoyo: true,
      repeat: -1,
      ease: "sine.inOut",
    });
    return () => {
      tw.kill();
      gsap.set(".fp-seg.is-active", { clearProps: "filter" });
    };
  }, [step]);

  const STEP_KEYS: Record<number, string[]> = {
    1: ["name", "mc_nick", "discord", "age", "country"],
    2: ["prank_level"],
    3: [...ANSWER_KEYS, "hours_week", "phone", "accept_rules", "accept_contact"],
  };

  const getValue = (id: string) =>
    String((document.getElementById(id) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null)?.value ?? "").trim();

  const validateCurrentStep = (): Record<string, string> => {
    const errs: Record<string, string> = {};
    if (step === 1) {
      const name = getValue("f-name");
      const nick = getValue("f-nick");
      const discord = getValue("f-discord");
      const age = getValue("f-age");
      const country = getValue("f-country");
      if (name.length < 2) errs.name = "Escribe tu nombre (mínimo 2 caracteres).";
      else if (name.length > 80) errs.name = "Máximo 80 caracteres.";
      if (!nick) errs.mc_nick = "Escribe tu usuario de Minecraft.";
      else if (!NICK_RE.test(nick)) errs.mc_nick = "Debe tener 3–16 caracteres: letras, números o guion bajo (_), sin espacios.";
      if (discord.length > 64) errs.discord = "Máximo 64 caracteres.";
      if (age && (!/^\d{1,3}$/.test(age) || Number(age) < 5 || Number(age) > 99)) errs.age = "Edad inválida (o déjala vacía).";
      if (country.length > 60) errs.country = "Máximo 60 caracteres.";
    } else if (step === 2) {
      const lvlEl = formRef.current?.querySelector<HTMLInputElement>('input[name="prank_level"]:checked');
      const level = lvlEl ? Number(lvlEl.value) : null;
      if (level === null || Number.isNaN(level) || level < 1 || level > 5) errs.prank_level = "Elige tu nivel de prank.";
    }
    return errs;
  };

  const goNext = () => {
    setAlert(null);
    const errs = validateCurrentStep();
    if (Object.keys(errs).length > 0) {
      setErrors((prev) => ({ ...prev, ...errs }));
      const keys = ORDER.filter((k) => k in errs);
      setAlert({
        msg: keys.length === 1 ? "Revisa el campo marcado antes de continuar." : `Revisa los ${keys.length} campos marcados antes de continuar.`,
        ok: false,
      });
      focusField(keys[0]);
      return;
    }
    setErrors((prev) => {
      const next = { ...prev };
      STEP_KEYS[step].forEach((k) => delete next[k]);
      return next;
    });
    setStep((s) => Math.min(3, s + 1));
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const goBack = () => {
    setAlert(null);
    setStep((s) => Math.max(1, s - 1));
  };

  const clearError = (key: string) =>
    setErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });

  const focusField = (key: string) => {
    const id = INPUT_ID[key];
    const el = (id ? document.getElementById(id) : null) ?? document.querySelector<HTMLInputElement>('input[name="prank_level"]');
    if (!el) return;
    const target =
      (el as HTMLInputElement).type === "radio" ? ((el as HTMLElement).closest(".level-opt") ?? el) : el;
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    try {
      el.focus({ preventScroll: true });
    } catch {
      el.focus();
    }
  };

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (loading || submitted) return;
    const form = formRef.current;
    if (!form) return;
    setAlert(null);

    const get = (id: string) => String((document.getElementById(id) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null)?.value ?? "").trim();
    const name = get("f-name");
    const nick = get("f-nick");
    const discord = get("f-discord");
    const age = get("f-age");
    const country = get("f-country");

    const errs: Record<string, string> = {};
    if (name.length < 2) errs.name = "Escribe tu nombre (mínimo 2 caracteres).";
    else if (name.length > 80) errs.name = "Máximo 80 caracteres.";
    if (!nick) errs.mc_nick = "Escribe tu usuario de Minecraft.";
    else if (!NICK_RE.test(nick)) errs.mc_nick = "Debe tener 3–16 caracteres: letras, números o guion bajo (_), sin espacios.";
    if (discord.length > 64) errs.discord = "Máximo 64 caracteres.";

    const phonePrefix = get("f-phone-prefix");
    const phoneDigits = get("f-phone-number").replace(/[\s-]/g, "");
    const phone = `${phonePrefix}-${phoneDigits}`;
    if (!PHONE_PREFIXES.some((p) => p.value === phonePrefix) || !/^\d{7}$/.test(phoneDigits)) {
      errs.phone = "Escribe un teléfono venezolano válido: prefijo 0412, 0422, 0414, 0424, 0416 o 0426 y 7 dígitos.";
    }
    if (age && (!/^\d{1,3}$/.test(age) || Number(age) < 5 || Number(age) > 99)) errs.age = "Edad inválida (o déjala vacía).";
    if (country.length > 60) errs.country = "Máximo 60 caracteres.";

    const lvlEl = form.querySelector<HTMLInputElement>('input[name="prank_level"]:checked');
    const level = lvlEl ? Number(lvlEl.value) : null;
    if (level === null || Number.isNaN(level) || level < 1 || level > 5 || Math.floor(level) !== level) {
      errs.prank_level = "Elige tu nivel de prank.";
    }

    const answers: Record<string, string> = {};
    for (const key of ANSWER_KEYS) {
      const lim = ANSWER_LIMITS[key];
      const v = get(`f-${key}`);
      answers[key] = v;
      if (lim.required && !v) errs[key] = "Responde esta pregunta.";
      else if (lim.required && v.length < lim.min) errs[key] = `Cuéntanos un poco más (mínimo ${lim.min} caracteres).`;
      else if (v.length > lim.max) errs[key] = `Máximo ${lim.max} caracteres.`;
    }

    const acceptRules = (document.getElementById("f-rules") as HTMLInputElement | null)?.checked ?? false;
    const acceptContact = (document.getElementById("f-contact") as HTMLInputElement | null)?.checked ?? false;
    if (!acceptRules) errs.accept_rules = "Debes aceptar las reglas para enviar tu solicitud.";
    if (!acceptContact) errs.accept_contact = "Debes aceptar que el admin revise tu solicitud y te contacte por el teléfono que facilites.";

    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      const keys = ORDER.filter((k) => k in errs);
      setAlert({
        msg: keys.length === 1 ? "Revisa el campo marcado antes de enviar." : `Revisa los ${keys.length} campos marcados antes de enviar.`,
        ok: false,
      });
      const firstStep = STEP_KEYS[1].some((k) => k in errs) ? 1 : STEP_KEYS[2].some((k) => k in errs) ? 2 : 3;
      if (firstStep !== step) setStep(firstStep);
      focusField(keys[0]);
      return;
    }

    setErrors({});
    setLoading(true);
    try {
      const res = await fetch("/api/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          name,
          mc_nick: nick,
          phone,
          discord,
          age,
          country,
          prank_level: level,
          answers,
          hours_week: get("f-hours"),
          accept_rules: acceptRules,
          accept_contact: acceptContact,
          website: get("f-website"),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        id?: number;
        code?: string;
        discord_url?: string;
        whatsapp_url?: string;
        error?: string;
        fields?: Record<string, string>;
      };
      if (res.status === 201 && data.ok) {
        setCode(data.code ?? `#${String(data.id ?? 0).padStart(6, "0")}`);
        setDiscordUrl(data.discord_url ?? "");
        setWhatsappUrl(data.whatsapp_url ?? "");
        setSubmitted(true);
        showToast("Solicitud enviada ✓");
      } else {
        const msg =
          res.status === 429
            ? data.error || "Demasiados envíos seguidos. Espera unos minutos antes de intentarlo de nuevo."
            : data.error || "No pudimos enviar tu solicitud. Inténtalo de nuevo en unos minutos.";
        if (data.fields && typeof data.fields === "object") {
          setErrors(data.fields);
          const first = ORDER.find((k) => k in data.fields!) ?? Object.keys(data.fields)[0];
          if (first) focusField(first);
        }
        setAlert({ msg, ok: false });
      }
    } catch {
      setAlert({ msg: "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.", ok: false });
    } finally {
      setLoading(false);
    }
  };

  const errProps = (key: string) =>
    errors[key]
      ? { "aria-invalid": true as const, "aria-describedby": `err-${key}` }
      : {};

  const waiver = levels.find((l) => l.id === 5)?.waiver ?? "";

  return (
    <>
      <form ref={formRef} id="applyForm" onSubmit={onSubmit} noValidate autoComplete="on" hidden={submitted}>
        <noscript>
          <p className="noscript">Activa JavaScript en tu navegador para poder enviar la solicitud.</p>
        </noscript>

        <div className="form-progress" role="group" aria-label={`Progreso del formulario: paso ${step} de 3`}>
          {["Paso 1: Sobre ti", "Paso 2: Nivel de prank", "Paso 3: Entrevista y envío"].map((label, i) => {
            const n = i + 1;
            return (
              <button
                key={label}
                type="button"
                aria-label={label}
                aria-current={n === step ? "step" : undefined}
                className={`fp-seg fp-${n}${n === step ? " is-active" : ""}${n < step ? " is-done" : ""}`}
                disabled={n > step}
                onClick={() => {
                  if (n < step) setStep(n);
                }}
              />
            );
          })}
        </div>
        <div className="form-progress-labels" aria-hidden="true">
          {["Sobre ti", "Nivel de prank", "Entrevista y envío"].map((label, i) => (
            <span key={label} className={i + 1 === step ? "is-active" : ""}>
              {i + 1} · {label}
            </span>
          ))}
        </div>

        <div hidden={step !== 1}>
        <fieldset className="fset">
          <legend className="fset-legend">
            <span className="step-badge">1</span> Sobre ti
          </legend>
          <div className="frow">
            {TEXT_FIELDS.map((f) => (
              <div key={f.key} className={`field${errors[f.key] ? " has-error" : ""}`} data-field={f.key}>
                <label className="label" htmlFor={f.id}>
                  {f.label} <span className="req" aria-hidden="true">*</span>
                </label>
                <input
                  className="input"
                  id={f.id}
                  name={f.key}
                  type="text"
                  maxLength={f.maxLength}
                  autoComplete={f.autoComplete}
                  required
                  placeholder={f.placeholder}
                  onInput={() => clearError(f.key)}
                  {...errProps(f.key)}
                />
                <p className="ferr" id={`err-${f.key}`} role="alert" hidden={!errors[f.key]}>
                  {errors[f.key] ?? ""}
                </p>
              </div>
            ))}
          </div>
          <div className="frow frow-discord">
            <div className={`field${errors.discord ? " has-error" : ""}`} data-field="discord">
              <label className="label" htmlFor="f-discord">
                3. Usuario de Discord <span className="opt">(opcional)</span>
              </label>
              <input
                className="input"
                id="f-discord"
                name="discord"
                type="text"
                maxLength={64}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="tu_usuario o usuario#0000"
                onInput={() => clearError("discord")}
                {...errProps("discord")}
              />
              <p className="hint">Opcional: si lo pones, te reconoceremos en el Discord de la comunidad.</p>
              <p className="ferr" id="err-discord" role="alert" hidden={!errors.discord}>
                {errors.discord ?? ""}
              </p>
            </div>
            <div className={`field${errors.age ? " has-error" : ""}`} data-field="age">
              <label className="label" htmlFor="f-age">
                4. Edad <span className="opt">(opcional)</span>
              </label>
              <input
                className="input"
                id="f-age"
                name="age"
                type="text"
                inputMode="numeric"
                maxLength={3}
                autoComplete="off"
                placeholder="Ej. 18"
                onInput={() => clearError("age")}
                {...errProps("age")}
              />
              <p className="ferr" id="err-age" role="alert" hidden={!errors.age}>
                {errors.age ?? ""}
              </p>
            </div>
          </div>
          <div className={`field${errors.country ? " has-error" : ""}`} data-field="country">
            <label className="label" htmlFor="f-country">
              5. País <span className="opt">(opcional)</span>
            </label>
            <input
              className="input"
              id="f-country"
              name="country"
              type="text"
              maxLength={60}
              autoComplete="country-name"
              placeholder="Ej. Venezuela"
              onInput={() => clearError("country")}
              {...errProps("country")}
            />
            <p className="ferr" id="err-country" role="alert" hidden={!errors.country}>
              {errors.country ?? ""}
            </p>
          </div>
        </fieldset>
        </div>

        <div hidden={step !== 2}>
        <fieldset className="fset" id="prank-picker">
          <legend className="fset-legend">
            <span className="step-badge">2</span> Elige tu nivel de prank <span className="req" aria-hidden="true">*</span>
          </legend>
          <p className="leg-hint">Selecciona el nivel que va contigo (Escala de Perfil 1–5). Los niveles 4 y 5 requieren aprobación del admin antes de ejecutarse.</p>
          <div className="radio-group level-picker" role="radiogroup" aria-label="Nivel de prank" aria-describedby="err-prank_level">
            {levels.map((level) => (
              <label
                key={level.id}
                className={`level-opt${selectedLevel === level.id ? " is-checked" : ""}`}
                data-level={level.id}
                style={{ ["--lvl" as string]: level.color, ["--lvl-soft" as string]: `${level.color}22` } as CSSProperties}
              >
                <input
                  type="radio"
                  name="prank_level"
                  value={level.id}
                  required
                  onChange={() => {
                    clearError("prank_level");
                    setSelectedLevel(level.id);
                  }}
                />
                <span className="radio-indicator" aria-hidden="true" />
                <LevelIcon level={level} />
                <span className="lo-txt">
                  <strong>
                    {level.id} · {level.name}
                  </strong>
                  <small>{level.limit ?? level.desc}</small>
                </span>
                <FlameRow level={level.id} />
              </label>
            ))}
          </div>
          <p className="ferr" id="err-prank_level" role="alert" hidden={!errors.prank_level}>
            {errors.prank_level ?? ""}
          </p>
          <div className="waiver" id="waiverBox" hidden={selectedLevel !== 5}>
            <p className="waiver-title">
              <Flame className="icon icon-sm" aria-hidden="true" /> Juramento EC4 que aceptas al elegir el nivel 5
            </p>
            <blockquote>{waiver}</blockquote>
          </div>
        </fieldset>
        </div>

        <div hidden={step !== 3}>
        <fieldset className="fset">
          <legend className="fset-legend">
            <span className="step-badge">3</span> Entrevista
          </legend>
          <p className="leg-hint">Responde con tus palabras, sin prisa. Las 4 primeras preguntas son obligatorias; las demás son opcionales.</p>
          {QUESTIONS.map((q) => {
            const count = counts[q.key] ?? 0;
            return (
              <div key={q.key} className={`field${errors[q.key] ? " has-error" : ""}`} data-field={q.key}>
                <label className="label" htmlFor={`f-${q.key}`}>
                  {q.label}{" "}
                  {q.required ? <span className="req" aria-hidden="true">*</span> : <span className="opt">(opcional)</span>}
                </label>
                <textarea
                  className="textarea"
                  id={`f-${q.key}`}
                  name={q.key}
                  rows={q.required ? 3 : 2}
                  maxLength={q.maxLength}
                  required={q.required}
                  placeholder={q.placeholder}
                  onInput={(e) => {
                    clearError(q.key);
                    const len = e.currentTarget.value.length;
                    setCounts((prev) => ({ ...prev, [q.key]: len }));
                  }}
                  {...errProps(q.key)}
                />
                <div className="fmeta">
                  <p className="ferr" id={`err-${q.key}`} role="alert" hidden={!errors[q.key]}>
                    {errors[q.key] ?? ""}
                  </p>
                  <span className={`count${count >= q.maxLength * 0.9 && count <= q.maxLength ? " near" : ""}${count > q.maxLength ? " over" : ""}`} data-count-for={`f-${q.key}`}>
                    {count} / {q.maxLength}
                  </span>
                </div>
              </div>
            );
          })}
        </fieldset>

        <fieldset className="fset">
          <legend className="fset-legend">
            <span className="step-badge">4</span> Disponibilidad
          </legend>
          <div className="field">
            <label className="label" htmlFor="f-hours">
              ¿Cuántas horas a la semana crees que jugarás? <span className="opt">(opcional)</span>
            </label>
            <select className="select" id="f-hours" name="hours_week" defaultValue="">
              <option value="">Elige una opción…</option>
              {hoursOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
            <p className="hint">Solo es informativo: no hay mínimo de horas.</p>
          </div>
        </fieldset>

        <fieldset className="fset">
          <legend className="fset-legend">
            <span className="step-badge">5</span> Contacto <span className="req" aria-hidden="true">*</span>
          </legend>
          <p className="leg-hint">El teléfono es obligatorio: es el medio por el que el admin te avisará si eres aceptado. Elige el prefijo de tu operadora venezolana y escribe los 7 dígitos restantes.</p>
          <div className={`field${errors.phone ? " has-error" : ""}`} data-field="phone">
            <label className="label" htmlFor="f-phone-number">
              Teléfono de Venezuela <span className="req" aria-hidden="true">*</span>
            </label>
            <div className="phone-row">
              <select
                className="select"
                id="f-phone-prefix"
                name="phone_prefix"
                aria-label="Prefijo telefónico venezolano"
                defaultValue="0412"
                onChange={() => clearError("phone")}
              >
                {PHONE_PREFIXES.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
              <input
                className="input"
                id="f-phone-number"
                name="phone_number"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                maxLength={11}
                placeholder="1234567"
                onInput={() => clearError("phone")}
                {...errProps("phone")}
              />
            </div>
            <p className="hint">Ej.: 0412 + 1234567. Puedes escribirlo con espacios o guiones; los quitamos por ti.</p>
            <p className="ferr" id="err-phone" role="alert" hidden={!errors.phone}>
              {errors.phone ?? ""}
            </p>
          </div>
        </fieldset>

        <fieldset className="fset">
          <legend className="fset-legend">
            <span className="step-badge">6</span> Para enviar
          </legend>
          <div className={`field check-field${errors.accept_rules ? " has-error" : ""}`} data-field="accept_rules">
            <label className="check" htmlFor="f-rules">
              <input id="f-rules" name="accept_rules" type="checkbox" required onChange={() => clearError("accept_rules")} />
              <span>
                He leído y acepto las reglas del servidor. <span className="req" aria-hidden="true">*</span>
              </span>
            </label>
            <p className="ferr" id="err-accept_rules" role="alert" hidden={!errors.accept_rules}>
              {errors.accept_rules ?? ""}
            </p>
          </div>
          <div className={`field check-field${errors.accept_contact ? " has-error" : ""}`} data-field="accept_contact">
            <label className="check" htmlFor="f-contact">
              <input id="f-contact" name="accept_contact" type="checkbox" required onChange={() => clearError("accept_contact")} />
              <span>
                Acepto que el admin revise mi solicitud y me contacte por el teléfono que facilité. <span className="req" aria-hidden="true">*</span>
              </span>
            </label>
            <p className="ferr" id="err-accept_contact" role="alert" hidden={!errors.accept_contact}>
              {errors.accept_contact ?? ""}
            </p>
          </div>
          <div className="hp" aria-hidden="true">
            <label htmlFor="f-website">No rellenes este campo</label>
            <input id="f-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
          </div>
        </fieldset>
        </div>

        {alert ? (
          <div className={`form-alert${alert.ok ? " is-ok" : ""}`} id="formAlert" role="alert">
            {alert.msg}
          </div>
        ) : (
          <div className="form-alert" id="formAlert" role="alert" hidden />
        )}
        <div className="wizard-nav">
          {step > 1 ? (
            <button type="button" className="btn btn-outline" id="wizard-back" onClick={goBack}>
              Atrás
            </button>
          ) : (
            <span className="wizard-step-label">Paso {step} de 3</span>
          )}
          {step > 1 ? <span className="wizard-step-label">Paso {step} de 3</span> : null}
          {step < 3 ? (
            <button type="button" className="btn btn-primary" id="wizard-next" onClick={goNext}>
              Siguiente
            </button>
          ) : (
            <button type="submit" className={`btn btn-primary btn-lg btn-submit wizard-submit${loading ? " is-loading" : ""}`} id="submitBtn" disabled={loading}>
              <span className="btn-label">{loading ? "Enviando…" : "Enviar solicitud"}</span>
              <span className="btn-sub">Te avisaremos por tu teléfono si eres aceptado</span>
              <Loader2 className="spinner icon" aria-hidden="true" />
            </button>
          )}
        </div>
        <p className="form-fine">Tus respuestas solo las ve el admin para revisar tu invitación. No se comparten con terceros ni se usan para spam.</p>
      </form>

      <div className="form-success" id="formSuccess" ref={successRef} hidden={!submitted} tabIndex={-1}>
        <div className="success-art" aria-hidden="true">
          <span className="success-check">
            <Check className="icon" />
          </span>
        </div>
        <h3>Solicitud enviada</h3>
        <p className="success-lead">El admin la revisará con calma y, si eres aceptado, te avisará al teléfono que facilitaste en el formulario.</p>
        <div className="success-code">
          <span>Tu código de solicitud</span>
          <strong id="successCode">{code}</strong>
        </div>
        <p className="success-note">Guarda tu código por si necesitas consultar el estado. No hace falta que envíes otra solicitud.</p>
        {discordUrl || whatsappUrl ? (
          <div className="success-community">
            <p className="success-community-title">Ya puedes entrar a la comunidad</p>
            <div className="success-community-actions">
              {discordUrl ? (
                <a className="btn btn-primary" id="successDiscord" href={discordUrl} target="_blank" rel="noopener noreferrer">
                  Entrar al Discord <ExternalLink className="icon icon-sm" aria-hidden="true" />
                </a>
              ) : null}
              {whatsappUrl ? (
                <a className="btn btn-whatsapp" id="successWhatsapp" href={whatsappUrl} target="_blank" rel="noopener noreferrer">
                  Entrar al grupo de WhatsApp <ExternalLink className="icon icon-sm" aria-hidden="true" />
                </a>
              ) : null}
            </div>
          </div>
        ) : null}
        <a className="btn btn-outline" href="#inicio">
          Volver al inicio
        </a>
      </div>
    </>
  );
}
