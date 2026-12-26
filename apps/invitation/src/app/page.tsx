import {
  ArrowRight,
  CalendarDays,
  Check,
  ClipboardList,
  Coins,
  Compass,
  Gamepad2,
  Gift,
  Globe,
  Leaf,
  Lock,
  Map,
  MapPin,
  MessageCircle,
  Phone,
  Scale,
  ScrollText,
  ShieldCheck,
  Smile,
  Sparkles,
  Star,
  Swords,
  Terminal,
  User,
  Users,
} from "lucide-react";
import rawContent from "@/content/content.json";
import { RevealObserver, SiteHeader } from "@/components/Chrome";
import { Intro } from "@/components/Intro";
import { DirectFormMode } from "@/components/DirectFormMode";
import { PixelGrove } from "@/components/PixelGrove";
import { PixelSafari } from "@/components/PixelSafari";
import { PranksTabs } from "@/components/PranksTabs";
import { ApplyForm } from "@/components/ApplyForm";
import type { CalendarItem, FaqItem, PrankLevel, RuleSectionData } from "@/components/types";

interface Content {
  site: { title: string };
  hero: { chips: string[] };
  philosophy: { intro: string; pillars: Array<{ title: string; text: string }> };
  steps: Array<{ title: string; text: string }>;
  pranks: { intro: string; general_rules: string[]; levels: PrankLevel[] };
  calendar: CalendarItem[];
  rules: RuleSectionData[];
  ranks: { note: string; items: Array<{ name: string; tag: string; perks: string[] }> };
  faq: FaqItem[];
  form: { hours_options: string[] };
}

const content = rawContent as unknown as Content;

const PILLAR_ICONS = [Leaf, Smile, ScrollText, ShieldCheck];
const CALENDAR_ICONS = [Compass, Gift, Coins, Star, Lock];
const RULE_ICONS: Record<string, typeof Users> = {
  convivencia: Users,
  mundo: Map,
  juego: Swords,
  actividad: Gamepad2,
  end: Compass,
  sanciones: Scale,
};

const SPARKS = [
  { left: "8%", top: "22%", color: "#fde68a", delay: "0s" },
  { left: "18%", top: "62%", color: "#7dd3fc", delay: "1.2s" },
  { left: "86%", top: "26%", color: "#fca5a5", delay: "0.6s" },
  { left: "92%", top: "58%", color: "#fde68a", delay: "1.8s" },
  { left: "68%", top: "14%", color: "#c4b5fd", delay: "2.3s" },
  { left: "30%", top: "84%", color: "#7dd3fc", delay: "0.9s" },
  { left: "55%", top: "8%", color: "#fde68a", delay: "1.5s" },
  { left: "44%", top: "88%", color: "#fca5a5", delay: "2.7s" },
];

const KEY_RULES = [
  { icon: MapPin, title: "350 bloques del spawn", sub: "Reclama tu base a más de 350 bloques del spawn para que nadie construya encima de ti desde el primer día.", val: "350" },
  { icon: Users, title: "200 bloques entre bases", sub: "Mantén al menos 200 bloques entre bases: espacio para crecer sin pisarle el patio al vecino.", val: "200" },
  { icon: Globe, title: "8.000 bloques", sub: "El Overworld llega hasta 8.000 bloques del centro (0,0). El Nether es libre, pero al volver respeta el límite.", val: "8k" },
  { icon: Lock, title: "End sellado", sub: "El portal del End no se abre por tu cuenta y permanece sellado: es una sorpresa. El Nether, en cambio, sí está abierto desde el día 1.", val: "Sellado" },
  { icon: Leaf, title: "Sin mínimo de horas", sub: "Sin obligación de horas semanales ni de AFK vigilado: entras cuando quieras y juegas a tu ritmo; solo se pide avisar si vas a estar mucho tiempo fuera.", val: "Libre" },
];

export default async function Page({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { philosophy, steps, pranks, calendar, rules, ranks, faq, form } = content;

  const sp = searchParams ? await searchParams : undefined;
  const directRaw = sp?.directo;
  const direct = (Array.isArray(directRaw) ? directRaw[0] : directRaw) === "formulario";

  return (
    <>
      {direct ? (
        // /formulario (rewrite a /?directo=formulario): sin intro, directo al formulario.
        // El <style> evita el bloqueo de scroll del primer paint (body.intro-playing del layout).
        <style
          dangerouslySetInnerHTML={{
            __html:
              "body.intro-playing{overflow:auto}body.intro-playing .hero-center-card{opacity:1!important;transform:none!important}",
          }}
        />
      ) : null}
      <a className="skip-link" href="#contenido">
        Saltar al contenido
      </a>
      {direct ? <DirectFormMode /> : <Intro />}
      <SiteHeader />

      <main id="contenido">
        {/* ============ HERO (banner de fondo + card central) ============ */}
        <section id="inicio" className="hero hero-banner">
          <div className="hero-bg" aria-hidden="true">
            <img src="/images/banner.webp" srcSet="/images/banner-1200.webp 1200w, /images/banner.webp 1920w" sizes="100vw" alt="" width={1920} height={1080} fetchPriority="high" />
          </div>
          <div className="hero-shade" aria-hidden="true" />
          <div className="hero-sparkles" aria-hidden="true">
            {SPARKS.map((s, i) => (
              <span key={i} className="sparkle-dot" style={{ left: s.left, top: s.top, background: s.color, color: s.color, animationDelay: s.delay }} />
            ))}
          </div>
          <div className="container-x">
            <div className="card hero-center-card">
              <h1 style={{ fontSize: "clamp(2rem, 4.6vw, 3.2rem)" }}>¡Bienvenido a Venecoland Remaster!</h1>
              <p className="hero-sub">
                Survival vanilla · Pranks con lore · Eventos y comunidad <span aria-hidden="true">|</span> Java 26.4
              </p>
              <p className="hero-status">
                <span className="status-dot" aria-hidden="true" /> Invitación abierta · Java 26.4
              </p>
              <div className="hero-cta" style={{ marginTop: "0.4rem", marginBottom: "0.2rem" }}>
                <a className="btn btn-primary btn-lg" href="#invitacion">
                  Quiero mi invitación <ArrowRight className="icon icon-sm" aria-hidden="true" />
                </a>
                <a className="btn btn-outline btn-lg" href="#pranks">
                  Ver niveles de prank
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* ============ FORMAS DE JUGAR + TRIPLE FILA (guia imagen 1) ============ */}
        <section className="section" style={{ paddingTop: "3.5rem" }}>
          <div className="container-x">
            <div className="tricolor" aria-hidden="true">
              <span className="t-yellow" />
              <span className="t-blue" />
              <span className="t-red" />
            </div>
            <div className="section-head section-head--compact" data-reveal>
              <span className="eyebrow">01 · Formas de jugar</span>
              <div className="title-row">
                <Star className="star" aria-hidden="true" />
                <h2>Nuestras formas de jugar</h2>
                <Star className="star" aria-hidden="true" />
              </div>
              <p>Elige cómo quieres vivir el servidor: supervivencia, pranks con lore, exploración o comunidad chill.</p>
              <hr className="section-rule" />
            </div>

            <div className="modes-grid">
              <article className="card mode-card-v mode-card--survival" data-reveal>
                <div className="mode-art">
                  <img src="/images/modes/supervivencia.webp" alt="" width={1344} height={756} loading="lazy" decoding="async" />
                  <span className="mode-shade" aria-hidden="true" />
                  <span className="mode-tag">Mundo</span>
                  <span className="mode-num" aria-hidden="true">01</span>
                </div>
                <div className="mode-body">
                  <h3>Supervivencia vanilla</h3>
                  <p>Un SMP vanilla inspirado en EliteCraft 4, remaster de su primera edición: Fabric 26.4 sin mods obligatorios, bases protegidas (350 del spawn, 200 entre vecinos) y economía que se abre el día 30 para comerciar en comunidad.</p>
                  <hr className="card-hr" />
                  <a className="btn btn-primary btn-block" href="#invitacion">
                    Solicitar invitación
                  </a>
                </div>
              </article>
              <article className="card mode-card-v mode-card--pranks" data-reveal>
                <div className="mode-art">
                  <img src="/images/modes/pranks.webp" alt="" width={1344} height={756} loading="lazy" decoding="async" />
                  <span className="mode-shade" aria-hidden="true" />
                  <span className="mode-tag">Reglas</span>
                  <span className="mode-num" aria-hidden="true">02</span>
                </div>
                <div className="mode-body">
                  <h3>Pranks con lore</h3>
                  <p>Tú eliges tu Escala de Perfil 1–5 y cuánto vacile aguantas. Los niveles altos necesitan aprobación del admin, las bromas buscan lore y diversión para todos, y el día 1 no hay pranks. El detalle completo está en su sección.</p>
                  <hr className="card-hr" />
                  <a className="btn btn-secondary btn-block" href="#pranks">
                    Ver la Escala 1–5
                  </a>
                </div>
              </article>
              <article className="card mode-card-v mode-card--explore" data-reveal>
                <div className="mode-art">
                  <img src="/images/modes/exploracion.webp" alt="" width={1344} height={756} loading="lazy" decoding="async" />
                  <span className="mode-shade" aria-hidden="true" />
                  <span className="mode-tag">Exploración</span>
                  <span className="mode-num" aria-hidden="true">03</span>
                </div>
                <div className="mode-body">
                  <h3>Exploración y Nether</h3>
                  <p>El Overworld llega hasta 8.000 bloques; el Nether está libre desde el día 1 (al volver, respeta el límite). La fortaleza y la trial chamber más cercanas, el templo y los strongholds están protegidos, y el End permanece sellado.</p>
                  <hr className="card-hr" />
                  <a className="btn btn-outline btn-block" href="#reglas">
                    Ver reglas del mundo
                  </a>
                </div>
              </article>
              <article className="card mode-card-v mode-card--community" data-reveal>
                <div className="mode-art">
                  <img src="/images/modes/comunidad.webp" alt="" width={1344} height={756} loading="lazy" decoding="async" />
                  <span className="mode-shade" aria-hidden="true" />
                  <span className="mode-tag">Comunidad</span>
                  <span className="mode-num" aria-hidden="true">04</span>
                </div>
                <div className="mode-body">
                  <h3>Comunidad chill</h3>
                  <p>Sin mínimo de horas ni exigencia de crear contenido: entras cuando quieres y juegas a tu ritmo. Los sábados a las 6 PM VET es el Día de Élite, el momento de coincidir, y el buen ambiente lo hacemos entre todos.</p>
                  <hr className="card-hr" />
                  <a className="btn btn-secondary btn-block" href="#invitacion">
                    Solicitar invitación
                  </a>
                </div>
              </article>
            </div>

            <div className="duo-grid">
              <article className="card duo-card duo-card--calendar" data-reveal-left>
                <div className="card-header">
                  <span className="card-kicker">Agenda</span>
                  <h3 className="card-title">
                    <CalendarDays className="icon" aria-hidden="true" /> Calendario del servidor
                  </h3>
                  <p className="card-desc">Qué pasa el día 1, el día 5 y el día 30, los sábados de Día de Élite y cuándo se abre el End.</p>
                </div>
                <div className="card-content mini-list">
                  {calendar.map((item, i) => {
                    const Icon = CALENDAR_ICONS[i] ?? Compass;
                    return (
                      <div key={item.title} className="mini-row">
                        <span className="icon-box icon-box-sm" aria-hidden="true">
                          <Icon className="icon" />
                        </span>
                        <span className="mini-txt">
                          <strong>{item.title}</strong>
                          <small>{item.text}</small>
                        </span>
                      </div>
                    );
                  })}
                </div>
              </article>

              <article className="card duo-card duo-card--rules" data-reveal-right>
                <div className="card-header">
                  <span className="card-kicker">Lo esencial</span>
                  <h3 className="card-title">
                    <ScrollText className="icon" aria-hidden="true" /> Reglas clave
                  </h3>
                  <p className="card-desc">Lo esencial para jugar tranquilo, explicado en frases completas.</p>
                </div>
                <div className="card-content mini-list">
                  {KEY_RULES.map((rule) => {
                    const Icon = rule.icon;
                    return (
                      <div key={rule.title} className="mini-row">
                        <span className="icon-box icon-box-sm" aria-hidden="true">
                          <Icon className="icon" />
                        </span>
                        <span className="mini-txt">
                          <strong>{rule.title}</strong>
                          <small>{rule.sub}</small>
                        </span>
                        <span className="mini-val">{rule.val}</span>
                      </div>
                    );
                  })}
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* ============ DIVISOR PIXEL-ART: monos en la copa ============ */}
        <PixelSafari />

        {/* ============ FILOSOFÍA ============ */}
        <section id="filosofia" className="section section-muted section-has-safari">
          <div className="container-x">
            <div className="section-head" data-reveal>
              <span className="eyebrow">02 · Filosofía</span>
              <h2>
                Chill con amigos, <span className="grad-text">no una obligación</span>
              </h2>
              <p>{philosophy.intro}</p>
              <hr className="section-rule" />
            </div>
            <div className="grid-4">
              {philosophy.pillars.map((pillar, i) => {
                const Icon = PILLAR_ICONS[i] ?? Leaf;
                return (
                  <article key={pillar.title} className={`card pillar pillar--${i + 1}`} data-reveal>
                    <span className="pillar-num" aria-hidden="true">0{i + 1}</span>
                    <div className="card-header">
                      <span className="icon-box" aria-hidden="true">
                        <Icon className="icon" />
                      </span>
                      <h3 className="card-title">{pillar.title}</h3>
                    </div>
                    <div className="card-content">
                      <p>{pillar.text}</p>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* ============ CÓMO FUNCIONA ============ */}
        <section id="como" className="section">
          <div className="container-x">
            <div className="section-head" data-reveal>
              <span className="eyebrow">03 · Cómo funciona</span>
              <h2>
                Cómo funciona <span className="grad-text">la invitación</span>
              </h2>
              <p>Tres pasos sencillos: rellenas la entrevista, el admin la lee con calma y, si eres aceptado, te avisamos para darte la bienvenida.</p>
              <hr className="section-rule" />
            </div>
            <div className="como-grid">
              <ol className="steps-list">
                {steps.map((step, i) => (
                  <li key={step.title} className="card step" data-reveal>
                    <div className="card-header">
                      <span className="badge badge-secondary">Paso 0{i + 1}</span>
                      <h3 className="card-title">{step.title}</h3>
                    </div>
                    <div className="card-content">
                      <p>{step.text}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <aside className="card como-side" data-reveal>
                <div className="card-header">
                  <span className="card-kicker">Después de enviar</span>
                  <h3 className="card-title">
                    <Phone className="icon" aria-hidden="true" /> Al ser aceptado
                  </h3>
                  <p className="card-desc">Qué sigue después de que el admin lo revise.</p>
                </div>
                <div className="card-content">
                  <ul className="check-list como-checks">
                    <li>
                      <Check className="icon icon-sm" aria-hidden="true" />
                      <span>El admin revisa tu entrevista y te damos la respuesta sin prisa, una por una.</span>
                    </li>
                    <li>
                      <Check className="icon icon-sm" aria-hidden="true" />
                      <span>Si eres aceptado, te damos la bienvenida, el rango <strong>Miembro</strong> y el acceso al servidor.</span>
                    </li>
                    <li>
                      <Check className="icon icon-sm" aria-hidden="true" />
                      <span>Entras al mundo confirmando tu nivel de prank de la Escala 1–5, con el Nether abierto desde el día 1 y las bases protegidas (350/200).</span>
                    </li>
                  </ul>

                </div>
              </aside>
            </div>
          </div>
        </section>

        {/* ============ DIVISOR PIXEL-ART: diorama Minecraft con capibaras ============ */}
        <PixelGrove />

        {/* ============ PRANKS ============ */}
        <section id="pranks" className="section section-muted">
          <div className="container-x">
            <div className="section-head" data-reveal>
              <span className="eyebrow">04 · Escala de perfil</span>
              <h2>
                Escala de Perfil: <span className="grad-text">5 niveles de prank</span>
              </h2>
              <p>{pranks.intro}</p>
              <hr className="section-rule" />
            </div>

            <div data-reveal>
              <PranksTabs levels={pranks.levels} />
            </div>

            <div className="card prank-rules" data-reveal>
              <div className="card-header">
                <h3 className="card-title">
                  <span className="icon-box icon-box-sm" aria-hidden="true">
                    <ShieldCheck className="icon" />
                  </span>
                  Reglas generales de las pranks
                </h3>
                <p className="card-desc">Aplican a todos los niveles, sin excepción.</p>
              </div>
              <div className="card-content">
                <ul className="check-list two-col">
                  {pranks.general_rules.map((rule) => (
                    <li key={rule}>
                      <Check className="icon icon-sm" aria-hidden="true" />
                      <span>{rule}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* ============ REGLAS ============ */}
        <section id="reglas" className="section">
          <div className="container-x">
            <div className="section-head" data-reveal>
              <span className="eyebrow">05 · Reglas del mundo</span>
              <h2>
                Reglas del mundo, <span className="grad-text">claras y justas</span>
              </h2>
              <p>Este es el resumen que necesitas para jugar tranquilo. Todo lo esencial está aquí, en esta misma página: calendario, territorio, juego limpio y sanciones, con el nivel de detalle de la sección de reglas de abajo.</p>
              <hr className="section-rule" />
            </div>

            <div className="card table-card" data-reveal>
              <div className="card-header">
                <h3 className="card-title">
                  <span className="icon-box icon-box-sm" aria-hidden="true">
                    <Compass className="icon" />
                  </span>
                  Calendario del servidor
                </h3>
                <p className="card-desc">Los hitos del mundo, en orden.</p>
              </div>
              <div className="card-content table-content">
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th scope="col">Momento</th>
                        <th scope="col">Qué pasa</th>
                      </tr>
                    </thead>
                    <tbody>
                      {calendar.map((item, i) => {
                        const Icon = CALENDAR_ICONS[i] ?? Compass;
                        return (
                          <tr key={item.title}>
                            <td>
                              <span className="table-key">
                                <Icon className="icon icon-sm" aria-hidden="true" />
                                {item.title}
                              </span>
                            </td>
                            <td>{item.text}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="rules-grid">
              {rules.map((section) => {
                const Icon = RULE_ICONS[section.id] ?? ScrollText;
                return (
                  <article key={section.id} className="card rule-card" data-reveal>
                    <div className="card-header">
                      <h3 className="card-title">
                        <span className="icon-box icon-box-sm" aria-hidden="true">
                          <Icon className="icon" />
                        </span>
                        {section.title}
                      </h3>
                    </div>
                    <div className="card-content">
                      <ul className="dot-list">
                        {section.rules.map((rule) => (
                          <li key={rule}>{rule}</li>
                        ))}
                      </ul>
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="card ranks" data-reveal>
              <div className="ranks-copy">
                <span className="card-kicker">Jerarquía</span>
                <h3 className="card-title">
                  <span className="icon-box icon-box-sm" aria-hidden="true">
                    <Users className="icon" />
                  </span>
                  Rangos: Miembro, Moderador y Admin
                </h3>
                <p>{ranks.note}</p>
              </div>
              <div className="rank-grid">
                {ranks.items.map((rank) => (
                  <div key={rank.name} className="rank-item">
                    <div className="rank-head">
                      <strong>{rank.name}</strong>
                      <span className="badge badge-secondary">{rank.tag}</span>
                    </div>
                    <p>{rank.perks.join(" · ")}</p>
                  </div>
                ))}
              </div>
            </div>

          </div>
        </section>

        {/* ============ FORMULARIO (guia imagen 2) ============ */}
        <section id="invitacion" className="section section-muted form-section">
          <div className="container-x">
            <div className="section-head" data-reveal>
              <span className="eyebrow">06 · Invitación</span>
              <h2>
                Formulario de ingreso · <span className="grad-text">Invitación y registro</span>
              </h2>
              <p>Completa tus datos para pedir tu invitación y jugar en el servidor.</p>
              <div style={{ marginTop: 14 }}>
                <span className="badge badge-outline">
                  <span className="status-dot" aria-hidden="true" /> Invitación abierta · Revisión personal por el admin
                </span>
              </div>
              <hr className="section-rule" />
            </div>

            <img
              src="/images/modes/comunidad.webp"
              alt="Jugadores reunidos alrededor de una fogata en una isla de Venecoland al atardecer"
              width={1344}
              height={756}
              loading="lazy"
              style={{ display: "block", width: "100%", height: "clamp(160px, 26vw, 260px)", objectFit: "cover", borderRadius: "16px", border: "1px solid var(--border)", marginBottom: "1.5rem" }}
            />

            <div className="form-layout">
              <div className="card form-card" id="formCard" data-reveal>
                <ApplyForm levels={pranks.levels} hoursOptions={form.hours_options} />
              </div>

              <aside className="form-sidebar" data-reveal>
                <div className="card">
                  <div className="card-header">
                    <h3 className="card-title">
                      <ClipboardList className="icon" aria-hidden="true" /> Requisitos de ingreso
                    </h3>
                  </div>
                  <div className="card-content">
                    <ul className="req-list">
                      <li>
                        <Check className="icon icon-sm" aria-hidden="true" />
                        <span>Tener Minecraft Java 26.4 (premium o no premium)</span>
                      </li>
                      <li>
                        <Check className="icon icon-sm" aria-hidden="true" />
                        <span>Facilitar un teléfono venezolano válido para que el admin pueda avisarte</span>
                      </li>
                      <li>
                        <Check className="icon icon-sm" aria-hidden="true" />
                        <span>Cumplir las reglas de convivencia</span>
                      </li>
                      <li>
                        <Check className="icon icon-sm" aria-hidden="true" />
                        <span>Sin hacks, X-ray, dupes ni clientes no permitidos</span>
                      </li>
                    </ul>
                  </div>
                </div>

                <div className="alert" role="note" style={{ marginTop: 0 }}>
                  <Gift className="icon" aria-hidden="true" />
                  <div>
                    <h3 className="alert-title">Al ser aceptado</h3>
                    <p className="alert-desc">Te avisamos con la respuesta. Recibes el rango Miembro, confirmas tu nivel de prank y entras desde el día 1 con el Nether abierto.</p>
                  </div>
                </div>

                <div className="card">
                  <div className="card-header">
                    <h3 className="card-title">
                      <span className="icon-box icon-box-sm" aria-hidden="true">
                        <Terminal className="icon" />
                      </span>
                      Datos del servidor
                    </h3>
                  </div>
                  <div className="card-content">
                    <dl className="kv">
                      <div>
                        <dt>Versión</dt>
                        <dd>Java 26.4 · premium y no premium</dd>
                      </div>
                      <div>
                        <dt>Mods</dt>
                        <dd>Opcionales (Sodium, Iris...)</dd>
                      </div>
                    </dl>
                  </div>
                </div>

                <div className="card">
                  <div className="card-content" style={{ display: "flex", gap: "0.7rem", alignItems: "flex-start" }}>
                    <MessageCircle className="icon" aria-hidden="true" style={{ color: "var(--muted-foreground)", marginTop: 2 }} />
                    <p style={{ margin: 0, color: "var(--muted-foreground)", fontSize: "0.9rem", lineHeight: 1.55 }}>
                      Sin mínimo de horas · Revisión personal · Si eres aceptado, te avisamos con la respuesta.
                    </p>
                  </div>
                </div>
              </aside>
            </div>
          </div>
        </section>

        {/* ============ FAQ ============ */}
        <section id="faq" className="section">
          <div className="container-x container-narrow">
            <div className="section-head" data-reveal>
              <span className="eyebrow">07 · Preguntas frecuentes</span>
              <h2>Preguntas frecuentes</h2>
              <p>Lo que casi todos preguntan antes de enviar su solicitud.</p>
              <hr className="section-rule" />
            </div>
            <div className="accordion" data-reveal>
              {faq.map((item) => (
                <details key={item.q} className="accordion-item faq-item">
                  <summary className="accordion-trigger">
                    {item.q}
                    <ChevronDownIcon />
                  </summary>
                  <div className="accordion-content">
                    <p>{item.a}</p>
                  </div>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container-x footer-grid">
          <div className="foot-brand">
            <a className="brand" href="#inicio" aria-label="Venecoland Remaster — Inicio">
              <span className="brand-logo" aria-hidden="true">
                <img src="/images/logo-shield.webp" alt="" width={40} height={40} />
              </span>
              <span className="brand-name">
                Venecoland <span className="brand-muted">Remaster</span>
              </span>
            </a>
            <p>Un SMP vanilla 26.4 chill con amigos, inspirado en EliteCraft 4. Sin mínimo de horas, con humor sano y reglas claras.</p>
          </div>
          <nav className="foot-nav" aria-label="Enlaces del pie">
            <h4>Explora</h4>
            <a href="#filosofia">Filosofía</a>
            <a href="#como">Cómo funciona</a>
            <a href="#pranks">Niveles de prank</a>
            <a href="#reglas">Reglas</a>
            <a href="#invitacion">Quiero mi invitación</a>
            <a href="#faq">Preguntas frecuentes</a>
          </nav>
          <div className="foot-info">
            <h4>Servidor</h4>
            <p>Java 26.4 · premium y no premium</p>
            <p>Nether libre desde el día 1 · End sellado (sorpresa)</p>
            <p className="foot-small">Si eres aceptado, te avisamos con la respuesta y entras a la comunidad.</p>
          </div>
        </div>
        <div className="container-x footer-bottom">
          <span>© 2026 Venecoland Remaster</span>
          <span>SMP vanilla 26.4 · Inspirado en EliteCraft 4 · Hecho con maíz y buena onda</span>
        </div>
      </footer>

      <div className="toast" id="toast" role="status" aria-live="polite" />
      <RevealObserver />
    </>
  );
}

function ChevronDownIcon() {
  return (
    <svg className="icon accordion-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}
