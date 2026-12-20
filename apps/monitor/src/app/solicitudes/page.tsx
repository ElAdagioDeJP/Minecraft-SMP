"use client";

import {
  Check,
  Clock,
  Inbox,
  KeyRound,
  LogOut,
  RefreshCw,
  RotateCcw,
  TriangleAlert,
  UserCheck,
  UserX,
  X,
} from "lucide-react";
import { type FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { ArepaEmblem } from "@/components/ArepaEmblem";
import { FlameEffect } from "@/components/FlameEffect";
import { AlertBox, AvatarInitials, Badge, ConfirmDialog, EmptyState, Skeleton, TabsList } from "@/components/ui";
import {
  ApiError,
  clearStoredRequestsToken,
  getRequestsStatus,
  getRules,
  getStoredRequestsToken,
  listRequests,
  logoutStaff,
  storeRequestsToken,
  updateRequest,
} from "@/lib/api-client";
import { fmtDate, fmtNum } from "@/lib/format";
import { getPrankLevel, isExtreme } from "@/lib/prank";
import type { Application, RequestStatus, RequestsListResponse, RulesData } from "@/lib/types";

/* ---------- Respuestas de la solicitud ---------- */

const ANSWER_LABELS: [string, string][] = [
  ["about", "Cuéntanos sobre ti"],
  ["play", "Cómo juegas y tu estilo"],
  ["build", "Qué te gusta construir"],
  ["ideas", "Ideas para el servidor"],
  ["prank_why", "Por qué elegiste este nivel de bromas"],
  ["how_found", "Cómo nos conociste"],
  ["anything", "Algo más que quieras decir"],
];

function answerValueText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(value);
  if (typeof value === "boolean") return value ? "Sí" : "No";
  if (Array.isArray(value)) return value.map(answerValueText).filter(Boolean).join(", ");
  if (typeof value === "object") {
    return Object.entries(value as Record<string, unknown>)
      .map(([key, entry]) => `${key.replace(/_/g, " ")}: ${answerValueText(entry)}`)
      .filter((line) => !line.endsWith(": "))
      .join(" · ");
  }
  return String(value);
}

function humanizeKey(key: string): string {
  const clean = key.replace(/_/g, " ").trim();
  return clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : key;
}

interface AnswerRow {
  key: string;
  label: string;
  value: string;
}

function collectAnswers(app: Application): AnswerRow[] {
  const answers = app.answers;
  if (typeof answers === "string") {
    return answers.trim() ? [{ key: "__texto", label: "Respuestas", value: answers.trim() }] : [];
  }
  if (Array.isArray(answers)) {
    return answers
      .map((item, index) => {
        if (item && typeof item === "object") {
          const record = item as Record<string, unknown>;
          const value = answerValueText(record.value ?? record.answer ?? record.text ?? item);
          const label = answerValueText(record.label ?? record.key ?? record.question) || `Respuesta ${index + 1}`;
          return { key: `arr-${index}`, label, value };
        }
        return { key: `arr-${index}`, label: `Respuesta ${index + 1}`, value: answerValueText(item) };
      })
      .filter((row) => row.value);
  }
  if (answers && typeof answers === "object") {
    const record = answers as Record<string, unknown>;
    const extreme = isExtreme(app.prank_level);
    const rows: AnswerRow[] = [];
    const used = new Set<string>();
    for (const [key, label] of ANSWER_LABELS) {
      if (key in record) {
        used.add(key);
        const value = answerValueText(record[key]);
        if (value) rows.push({ key, label, value });
      }
    }
    for (const [key, value] of Object.entries(record)) {
      if (used.has(key)) continue;
      if (extreme && /waiver|ec4/i.test(key)) continue;
      const text = answerValueText(value);
      if (text) rows.push({ key, label: humanizeKey(key), value: text });
    }
    return rows;
  }
  return [];
}

function isAcceptedValue(value: unknown): boolean {
  if (value === true || value === 1) return true;
  if (typeof value === "string") {
    const clean = value.trim().toLowerCase();
    return clean !== "" && !["no", "false", "0", "no acepto", "rechazo"].includes(clean);
  }
  return false;
}

function hasWaiverAck(app: Application): boolean {
  const extra = app as unknown as Record<string, unknown>;
  for (const key of Object.keys(extra)) {
    if (/waiver|ec4/i.test(key) && isAcceptedValue(extra[key])) return true;
  }
  const answers = app.answers;
  if (answers && typeof answers === "object" && !Array.isArray(answers)) {
    for (const [key, value] of Object.entries(answers as Record<string, unknown>)) {
      if (/waiver|ec4/i.test(key) && isAcceptedValue(value)) return true;
    }
  }
  return false;
}

function statusBadge(status: RequestStatus) {
  if (status === "accepted") return <Badge variant="green"><Check className="h-4 w-4" aria-hidden /> Aceptada</Badge>;
  if (status === "rejected") return <Badge variant="red"><X className="h-4 w-4" aria-hidden /> Rechazada</Badge>;
  return <Badge variant="gold"><Clock className="h-4 w-4" aria-hidden /> Pendiente</Badge>;
}

type Filter = "all" | RequestStatus;

export default function RequestsPage() {
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusTick, setStatusTick] = useState(0);

  const [token, setToken] = useState<string | null>(null);
  const [authed, setAuthed] = useState(false);
  const [tokenInput, setTokenInput] = useState("");
  const [loginSubmitting, setLoginSubmitting] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [data, setData] = useState<RequestsListResponse | null>(null);
  const [loadingList, setLoadingList] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const [filter, setFilter] = useState<Filter>("all");
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [busyId, setBusyId] = useState<number | null>(null);
  const [pendingReject, setPendingReject] = useState<Application | null>(null);
  const [rules, setRules] = useState<RulesData | null>(null);

  const initNotes = useCallback((applications: Application[]) => {
    setNotes((previous) => {
      const next = { ...previous };
      for (const app of applications) {
        if (!(app.id in next)) next[app.id] = app.admin_notes ?? "";
      }
      return next;
    });
  }, []);

  const handleAuthExpired = useCallback(() => {
    clearStoredRequestsToken();
    setToken(null);
    setAuthed(false);
    setTokenInput("");
    setData(null);
    setPendingReject(null);
    setLoginError("Tu sesión del Staff expiró o la clave ya no es válida. Vuelve a iniciar sesión.");
  }, []);

  const loadList = useCallback(
    async (activeToken: string | null, silent = false) => {
      if (silent) setRefreshing(true);
      else setLoadingList(true);
      try {
        const response = await listRequests(activeToken);
        setAuthed(true);
        setData(response);
        initNotes(response.applications ?? []);
        setListError(null);
        setLoginError(null);
        return true;
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          handleAuthExpired();
          return false;
        }
        setListError(err instanceof Error ? err.message : "No se pudieron cargar las solicitudes.");
        return false;
      } finally {
        setLoadingList(false);
        setRefreshing(false);
      }
    },
    [handleAuthExpired, initNotes],
  );

  /* Estado del módulo + token guardado */
  useEffect(() => {
    let cancelled = false;
    setCheckingStatus(true);
    setStatusError(null);
    (async () => {
      try {
        const status = await getRequestsStatus();
        if (cancelled) return;
        if (!status.enabled) {
          setUnavailable(true);
          return;
        }
        setUnavailable(false);
        /* Primero la cookie de sesión del sitio; si falla, el token legacy guardado. */
        const okCookie = await loadList(null);
        if (!okCookie && !cancelled) {
          const stored = getStoredRequestsToken();
          if (stored) {
            setToken(stored);
            void loadList(stored);
          }
        }
      } catch (err) {
        if (cancelled) return;
        setStatusError(err instanceof Error ? err.message : "No se pudo comprobar el estado de las solicitudes.");
      } finally {
        if (!cancelled) setCheckingStatus(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadList, statusTick]);

  /* Nombres/colores de nivel (con respaldo local si falla) */
  useEffect(() => {
    let cancelled = false;
    getRules()
      .then((data) => {
        if (!cancelled) setRules(data);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const activeToken = tokenInput.trim();
    if (!activeToken || loginSubmitting) return;
    setLoginSubmitting(true);
    setLoginError(null);
    try {
      const response = await listRequests(activeToken);
      storeRequestsToken(activeToken);
      setToken(activeToken);
      setAuthed(true);
      setData(response);
      initNotes(response.applications ?? []);
      setListError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setLoginError("Clave incorrecta o sin permiso. Revisa la clave del Staff e inténtalo de nuevo.");
      } else {
        setLoginError(err instanceof Error ? err.message : "No se pudo iniciar sesión.");
      }
    } finally {
      setLoginSubmitting(false);
    }
  };

  const handleLogout = () => {
    clearStoredRequestsToken();
    setToken(null);
    setAuthed(false);
    setTokenInput("");
    setData(null);
    setPendingReject(null);
    setListError(null);
    setLoginError(null);
    void logoutStaff().finally(() => {
      window.location.href = "/login";
    });
  };

  const performAction = async (app: Application, status: RequestStatus) => {
    if (!authed && !token) return;
    if (busyId !== null) return;
    const noteText = notes[app.id] ?? app.admin_notes ?? "";
    setBusyId(app.id);
    setListError(null);
    try {
      const response = await updateRequest(app.id, token ?? null, { status, admin_notes: noteText });
      const updated: Application = response.application ?? { ...app, status, admin_notes: noteText };
      setData((previous) =>
        previous
          ? { ...previous, applications: previous.applications.map((entry) => (entry.id === app.id ? updated : entry)) }
          : previous,
      );
      setNotes((previous) => ({ ...previous, [app.id]: updated.admin_notes ?? noteText }));
      setPendingReject(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleAuthExpired();
        return;
      }
      setListError(err instanceof Error ? err.message : "No se pudo guardar el cambio.");
    } finally {
      setBusyId(null);
    }
  };

  const counts = useMemo(() => {
    if (data?.counts) {
      return {
        total: data.counts.total ?? data.applications.length,
        pending: data.counts.pending ?? 0,
        accepted: data.counts.accepted ?? 0,
        rejected: data.counts.rejected ?? 0,
      };
    }
    const applications = data?.applications ?? [];
    return {
      total: applications.length,
      pending: applications.filter((app) => app.status === "pending").length,
      accepted: applications.filter((app) => app.status === "accepted").length,
      rejected: applications.filter((app) => app.status === "rejected").length,
    };
  }, [data]);

  const filtered = useMemo(
    () => (data?.applications ?? []).filter((app) => filter === "all" || app.status === filter),
    [data, filter],
  );

  if (checkingStatus) {
    return (
      <div className="grid gap-6" aria-busy="true">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-72 w-full" />
        <p className="sr-only">Comprobando las solicitudes…</p>
      </div>
    );
  }

  if (statusError && !authed && !data) {
    return (
      <div className="grid gap-5">
        <h1 className="font-silk flex items-center gap-2 text-2xl font-bold text-white sm:text-3xl">
          <Inbox className="h-8 w-8 text-[#e4e4e7]" aria-hidden /> Solicitudes
        </h1>
        <AlertBox title="No se pudo comprobar el estado de las solicitudes">
          <p>{statusError}</p>
          <button type="button" className="btn-mc mt-4" onClick={() => setStatusTick((tick) => tick + 1)}>
            <RefreshCw className="h-4 w-4" aria-hidden /> Reintentar
          </button>
        </AlertBox>
      </div>
    );
  }

  if (unavailable) {
    return (
      <div className="grid gap-5">
        <h1 className="font-silk flex items-center gap-2 text-2xl font-bold text-white sm:text-3xl">
          <Inbox className="h-8 w-8 text-[#e4e4e7]" aria-hidden /> Solicitudes
        </h1>
        <div data-testid="requests-unavailable">
          <EmptyState title="Solicitudes no disponibles">
            <p>El módulo de solicitudes no está disponible en este momento. Vuelve a intentarlo más tarde.</p>
          </EmptyState>
        </div>
      </div>
    );
  }

  /* Login legacy del Staff (respaldo si la cookie del sitio no autorizó) */
  if (!authed) {
    return (
      <div className="mx-auto grid w-full max-w-xl gap-6 py-4 sm:py-10">
        <div className="text-center">
          <span className="mx-auto inline-flex h-16 w-16 items-center justify-center border border-black bg-[#27272a] text-white shadow-sm">
            <KeyRound className="h-8 w-8" aria-hidden />
          </span>
          <h1 className="font-silk mt-4 text-2xl font-bold text-white sm:text-3xl">Solicitudes del Staff</h1>
          <p className="mx-auto mt-2 max-w-md text-base leading-7 text-[#d4d4d8]">
            Introduce la clave del Staff para revisar las solicitudes de invitación. Esta zona es privada.
          </p>
        </div>
        <form data-testid="requests-login" onSubmit={handleLogin} className="card-mc grid gap-4 p-5 sm:p-6" noValidate={false}>
          <div>
            <label htmlFor="requests-token" className="font-silk text-sm font-bold text-white">
              Clave del Staff
            </label>
            <input
              id="requests-token"
              data-testid="requests-token-input"
              type="password"
              value={tokenInput}
              onChange={(event) => {
                const v = event.currentTarget.value;
                setTokenInput(v);
              }}
              className="input-mc mt-2"
              autoComplete="current-password"
              required
            />
          </div>
          {loginError ? (
            <AlertBox testId="requests-error" title="No se pudo iniciar sesión">
              {loginError}
            </AlertBox>
          ) : null}
          <button type="submit" data-testid="requests-login-submit" className="btn-mc w-full" disabled={!tokenInput.trim() || loginSubmitting}>
            <KeyRound className="h-5 w-5" aria-hidden />
            {loginSubmitting ? "Comprobando…" : "Entrar"}
          </button>
        </form>
      </div>
    );
  }

  /* Cargando lista con sesión iniciada */
  if (loadingList && !data) {
    return (
      <div className="grid gap-6" aria-busy="true">
        <Skeleton className="h-16 w-full" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-24 w-full" />
          ))}
        </div>
        <Skeleton className="h-72 w-full" />
        <Skeleton className="h-72 w-full" />
        <p className="sr-only">Cargando solicitudes…</p>
      </div>
    );
  }

  const stats = [
    { icon: Inbox, label: "Total", value: counts.total },
    { icon: Clock, label: "Pendientes", value: counts.pending },
    { icon: UserCheck, label: "Aceptadas", value: counts.accepted },
    { icon: UserX, label: "Rechazadas", value: counts.rejected },
  ];

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-silk flex items-center gap-2 text-2xl font-bold text-white sm:text-3xl">
            <Inbox className="h-8 w-8 text-[#e4e4e7]" aria-hidden /> Solicitudes
          </h1>
          <p className="mt-2 text-base leading-7 text-[#d4d4d8]">Revisa, acepta o rechaza las solicitudes de invitación.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            data-testid="requests-refresh"
            className="btn-mc-secondary"
            disabled={refreshing}
            onClick={() => void loadList(token, true)}
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} aria-hidden />
            {refreshing ? "Actualizando…" : "Actualizar"}
          </button>
          <button type="button" data-testid="requests-logout" className="btn-mc-outline" onClick={handleLogout}>
            <LogOut className="h-4 w-4" aria-hidden /> Cerrar sesión
          </button>
        </div>
      </div>

      {listError ? (
        <AlertBox testId="requests-error" title="Algo salió mal">
          <p>
            {listError}{" "}
            <button type="button" className="font-bold text-white underline" onClick={() => void loadList(token, true)}>
              Reintentar
            </button>
          </p>
        </AlertBox>
      ) : null}

      <section data-testid="requests-stats" aria-label="Contadores de solicitudes" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <article key={stat.label} className="card-mc flex items-center gap-3 p-4">
              <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center border border-black bg-[#27272a] text-[#e4e4e7]">
                <Icon className="h-6 w-6" aria-hidden />
              </span>
              <span>
                <span className="font-silk block text-xs font-bold uppercase tracking-wide text-[#a1a1aa]">{stat.label}</span>
                <span className="font-pixel block text-2xl font-bold text-white">{fmtNum(stat.value)}</span>
              </span>
            </article>
          );
        })}
      </section>

      <TabsList
        idBase="requests"
        ariaLabel="Filtrar solicitudes por estado"
        items={[
          { value: "all", label: `Todas (${fmtNum(counts.total)})`, testId: "request-filter-all" },
          { value: "pending", label: `Pendientes (${fmtNum(counts.pending)})`, testId: "request-filter-pending" },
          { value: "accepted", label: `Aceptadas (${fmtNum(counts.accepted)})`, testId: "request-filter-accepted" },
          { value: "rejected", label: `Rechazadas (${fmtNum(counts.rejected)})`, testId: "request-filter-rejected" },
        ]}
        value={filter}
        onChange={(value) => setFilter(value as Filter)}
      />

      <div data-testid="requests-list" className="grid items-start gap-5">
        {filtered.length ? (
          filtered.map((app) => {
            const levelInfo = getPrankLevel(app.prank_level, rules);
            const levelName = levelInfo?.name ?? `Nivel ${app.prank_level}`;
            const levelColor = levelInfo?.color ?? "#d4d4d8";
            const levelEmblem = levelInfo?.emblem ?? "Arepa";
            const extreme = isExtreme(app.prank_level);
            const rows = collectAnswers(app);
            const waiver = hasWaiverAck(app);
            const busy = busyId === app.id;
            const notesId = `notas-${app.id}`;
            const acceptRulesRaw: unknown = app.accept_rules;
            const acceptRulesKnown = acceptRulesRaw !== undefined && acceptRulesRaw !== null;
            const acceptRulesOk = acceptRulesRaw === true || acceptRulesRaw === 1 || acceptRulesRaw === "1";

            return (
              <article key={app.id} data-testid="request-card" data-req={app.id} aria-busy={busy} className="card-mc p-5 sm:p-6">
                <div className="flex flex-wrap items-start gap-4">
                  <AvatarInitials name={app.name || app.mc_nick || "?"} size={56} />
                  <div className="min-w-0 flex-1">
                    <h2 className="font-pixel truncate text-xl font-bold text-white">{app.name || "Sin nombre"}</h2>
                    <p className="mt-1 text-sm text-[#a1a1aa]">Recibida el {fmtDate(app.created_ts)}</p>
                  </div>
                  {statusBadge(app.status)}
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-4 border border-black bg-[#09090b] p-4">
                  <span className="relative inline-flex">
                    <ArepaEmblem level={app.prank_level} color={levelColor} size={64} />
                    <span className="absolute -right-3 -top-5">
                      <FlameEffect level={app.prank_level} size={app.prank_level >= 4 ? 44 : 32} />
                    </span>
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white">
                      Nivel {app.prank_level} · <span style={{ color: levelColor }}>{levelName}</span>
                    </p>
                    <p className="mt-1 text-sm text-[#d4d4d8]">
                      {levelEmblem}
                      {extreme ? " · Juramento EC4 requerido" : ""}
                    </p>
                  </div>
                </div>

                <dl className="mt-5 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <dt className="font-silk text-xs font-bold uppercase tracking-wide text-[#a1a1aa]">Nick de Minecraft</dt>
                    <dd className="mt-1 font-semibold text-white">{app.mc_nick || "—"}</dd>
                  </div>
                  <div>
                    <dt className="font-silk text-xs font-bold uppercase tracking-wide text-[#a1a1aa]">Discord</dt>
                    <dd className="mt-1 font-semibold text-white">{app.discord || "—"}</dd>
                  </div>
                  <div>
                    <dt className="font-silk text-xs font-bold uppercase tracking-wide text-[#a1a1aa]">Teléfono</dt>
                    <dd className="mt-1 font-semibold text-white">{app.phone || "—"}</dd>
                  </div>
                  <div>
                    <dt className="font-silk text-xs font-bold uppercase tracking-wide text-[#a1a1aa]">Edad</dt>
                    <dd className="mt-1 font-semibold text-white">{app.age ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="font-silk text-xs font-bold uppercase tracking-wide text-[#a1a1aa]">País</dt>
                    <dd className="mt-1 font-semibold text-white">{app.country || "—"}</dd>
                  </div>
                  <div>
                    <dt className="font-silk text-xs font-bold uppercase tracking-wide text-[#a1a1aa]">Horas por semana</dt>
                    <dd className="mt-1 font-semibold text-white">{app.hours_week ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="font-silk text-xs font-bold uppercase tracking-wide text-[#a1a1aa]">Nivel elegido</dt>
                    <dd className="mt-1 font-semibold text-white">Nivel {app.prank_level}</dd>
                  </div>
                </dl>

                <ul className="mt-4 flex flex-wrap gap-2" aria-label="Comprobaciones de contacto">
                  <li>
                    <Badge variant={app.discord ? "dark" : "default"}>
                      {app.discord ? <Check className="h-4 w-4" aria-hidden /> : <X className="h-4 w-4" aria-hidden />}
                      {app.discord ? "Discord registrado" : "Sin Discord"}
                    </Badge>
                  </li>
                  <li>
                    <Badge variant={app.mc_nick ? "dark" : "default"}>
                      {app.mc_nick ? <Check className="h-4 w-4" aria-hidden /> : <X className="h-4 w-4" aria-hidden />}
                      {app.mc_nick ? "Nick registrado" : "Sin nick"}
                    </Badge>
                  </li>
                  {acceptRulesKnown ? (
                    <li>
                      <Badge variant={acceptRulesOk ? "dark" : "red"}>
                        {acceptRulesOk ? <Check className="h-4 w-4" aria-hidden /> : <X className="h-4 w-4" aria-hidden />}
                        {acceptRulesOk ? "Reglas aceptadas" : "Reglas no aceptadas"}
                      </Badge>
                    </li>
                  ) : null}
                  {extreme ? (
                    <li>
                      <Badge variant={waiver ? "gold" : "red"}>
                        <TriangleAlert className="h-4 w-4" aria-hidden />
                        Waiver EC4: {waiver ? "aceptado" : "sin registrar"}
                      </Badge>
                    </li>
                  ) : null}
                </ul>

                <div className="mt-5 grid gap-4">
                  <h3 className="font-silk text-base font-bold text-white">Respuestas de la solicitud</h3>
                  {rows.length ? (
                    <dl className="grid gap-3">
                      {rows.map((row) => (
                        <div key={row.key} className="border border-black bg-[#27272a] p-3">
                          <dt className="font-silk text-xs font-bold uppercase tracking-wide text-[#e4e4e7]">{row.label}</dt>
                          <dd className="mt-1 whitespace-pre-wrap text-sm leading-6 text-[#fafafa]">{row.value}</dd>
                        </div>
                      ))}
                    </dl>
                  ) : (
                    <p className="text-sm text-[#d4d4d8]">Sin respuestas registradas.</p>
                  )}
                </div>

                <div className="mt-5">
                  <label htmlFor={notesId} className="font-silk text-sm font-bold text-white">
                    Notas del Staff
                  </label>
                  <textarea
                    id={notesId}
                    data-req-notes={app.id}
                    value={notes[app.id] ?? app.admin_notes ?? ""}
                    onChange={(event) => {
                      const v = event.currentTarget.value;
                      setNotes((previous) => ({ ...previous, [app.id]: v }));
                    }}
                    placeholder="Escribe notas privadas para el equipo…"
                    className="textarea-mc mt-2"
                    disabled={busy}
                  />
                  <p className="mt-1 text-xs text-[#a1a1aa]">Las notas se guardan al aceptar, rechazar o reabrir la solicitud.</p>
                </div>

                <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                  {app.status !== "accepted" ? (
                    <button
                      type="button"
                      data-req-action="accepted"
                      data-req-id={app.id}
                      className="btn-mc"
                      disabled={busy}
                      onClick={() => void performAction(app, "accepted")}
                    >
                      <UserCheck className="h-5 w-5" aria-hidden />
                      {busy ? "Guardando…" : "Aceptar"}
                    </button>
                  ) : null}
                  {app.status !== "rejected" ? (
                    <button
                      type="button"
                      data-req-action="rejected"
                      data-req-id={app.id}
                      className="btn-mc-danger"
                      disabled={busy}
                      onClick={() => setPendingReject(app)}
                    >
                      <UserX className="h-5 w-5" aria-hidden />
                      Rechazar
                    </button>
                  ) : null}
                  {app.status !== "pending" ? (
                    <button
                      type="button"
                      data-req-action="pending"
                      data-req-id={app.id}
                      className="btn-mc-secondary"
                      disabled={busy}
                      onClick={() => void performAction(app, "pending")}
                    >
                      <RotateCcw className="h-5 w-5" aria-hidden />
                      Reabrir
                    </button>
                  ) : null}
                </div>
              </article>
            );
          })
        ) : (
          <EmptyState title="Sin solicitudes en este filtro">
            <p>No hay solicitudes con este estado. Prueba con otro filtro o actualiza la lista.</p>
          </EmptyState>
        )}
      </div>

      <ConfirmDialog
        open={pendingReject !== null}
        title="¿Rechazar esta solicitud?"
        description={
          pendingReject ? (
            <>
              Vas a rechazar la solicitud de <strong className="text-white">{pendingReject.name || pendingReject.mc_nick}</strong>. Podrás
              reabrirla más tarde si hace falta.
            </>
          ) : null
        }
        confirmLabel="Sí, rechazar"
        busy={busyId !== null}
        onCancel={() => setPendingReject(null)}
        onConfirm={() => {
          if (pendingReject) void performAction(pendingReject, "rejected");
        }}
      />
    </div>
  );
}
