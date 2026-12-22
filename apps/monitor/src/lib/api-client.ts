import type {
  ActivityResponse,
  HealthResponse,
  Overview,
  PlayerResponse,
  PlayersResponse,
  RequestStatus,
  RequestUpdateResponse,
  RequestsListResponse,
  RequestsStatusResponse,
  RulesData,
  LogsMetaResponse,
  LedgerSearchResponse,
  ConsoleSearchResponse,
  ActivityLogsResponse,
} from "./types";

/* Cliente HTTP de la UI contra las API routes del propio Next. */

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

const ERROR_MESSAGES_ES: Record<string, string> = {
  unauthorized: "Clave no válida o sin permiso.",
  requests_disabled: "Las solicitudes no están disponibles en este momento.",
  db_unavailable: "La base de datos no está disponible en este momento.",
  not_found: "No se encontró el recurso solicitado.",
  bad_status: "El estado enviado no es válido.",
  bad_notes: "Las notas enviadas no son válidas.",
  bad_id: "El identificador no es válido.",
  invalid_json: "La solicitud enviada no es válida.",
  internal_error: "Error interno del servidor.",
  player_not_found: "No se encontró a ese jugador.",
  bad_range: "El rango de fechas u horas no es válido: revisa «Desde» y «Hasta».",
  bad_file: "El archivo de log seleccionado ya no existe.",
  unavailable: "Los registros no están disponibles en este momento.",
  bad_length: "La solicitud enviada no es válida.",
  bad_size: "La solicitud enviada no es válida.",
  bad_json: "La solicitud enviada no es válida.",
};

async function parseError(res: Response): Promise<string> {
  try {
    const data = (await res.clone().json()) as { error?: unknown; message?: unknown };
    const raw = typeof data?.error === "string" ? data.error.trim() : typeof data?.message === "string" ? data.message.trim() : "";
    if (raw) {
      const mapped = ERROR_MESSAGES_ES[raw.toLowerCase().replace(/[\s-]+/g, "_")];
      if (mapped) return mapped;
      /* Códigos internos tipo snake_case: mensaje genérico en español. */
      if (/^[a-z0-9_]+$/i.test(raw)) return "El servidor devolvió un error. Inténtalo de nuevo en unos segundos.";
      return raw;
    }
  } catch {
    /* cuerpo no-JSON: se usa el texto genérico */
  }
  return `Error ${res.status} al contactar el servidor`;
}

export async function apiGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { signal, cache: "no-store", credentials: "include", headers: { Accept: "application/json" } });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiError("No se pudo contactar el servidor. Revisa tu conexión e inténtalo de nuevo.", 0);
  }
  if (!res.ok) throw new ApiError(await parseError(res), res.status);
  return (await res.json()) as T;
}

export async function apiPost<T>(
  path: string,
  body?: unknown,
  token?: string | null,
  signal?: AbortSignal,
): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers["X-Requests-Token"] = token;
  let res: Response;
  try {
    res = await fetch(path, {
      method: "POST",
      signal,
      cache: "no-store",
      credentials: "include",
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiError("No se pudo contactar el servidor. Revisa tu conexión e inténtalo de nuevo.", 0);
  }
  if (!res.ok) throw new ApiError(await parseError(res), res.status);
  return (await res.json()) as T;
}

export function formatServerAddress(ip: string | null | undefined, port?: number | null): string {
  const clean = (ip ?? "").trim();
  if (!clean) return "";
  if (clean.includes(":") || !port || port === 25565) return clean;
  return `${clean}:${port}`;
}

export async function fetchServerAddress(): Promise<string | null> {
  const overview = await getOverview();
  const address = formatServerAddress(overview.server?.ip, overview.server?.port);
  return address || null;
}

/* ---------- Endpoints ---------- */

export function getHealth(signal?: AbortSignal) {
  return apiGet<HealthResponse>("/api/health", signal);
}

export function getOverview(signal?: AbortSignal) {
  return apiGet<Overview>("/api/overview", signal);
}

export function getPlayers(signal?: AbortSignal) {
  return apiGet<PlayersResponse>("/api/players", signal);
}

export function getPlayer(name: string, signal?: AbortSignal) {
  return apiGet<PlayerResponse>(`/api/player/${encodeURIComponent(name)}`, signal);
}

export function getActivity(signal?: AbortSignal) {
  return apiGet<ActivityResponse>("/api/activity", signal);
}

export function getRules(signal?: AbortSignal) {
  return apiGet<RulesData>("/api/rules", signal);
}

/** El End puede venir directo, envuelto en { end } o en { status }. */
export async function getEndRaw(signal?: AbortSignal): Promise<unknown> {
  return apiGet<unknown>("/api/end", signal);
}

export function getRequestsStatus(signal?: AbortSignal) {
  return apiGet<RequestsStatusResponse>("/api/requests/status", signal);
}

export function listRequests(token?: string | null, signal?: AbortSignal) {
  return apiPost<RequestsListResponse>("/api/requests/list", {}, token ?? null, signal);
}

export function updateRequest(
  id: number,
  token: string | null,
  payload: { status: RequestStatus; admin_notes?: string | null },
  signal?: AbortSignal,
) {
  return apiPost<RequestUpdateResponse>(`/api/requests/${id}`, payload, token, signal);
}

/* ---------- Registros del servidor (Staff) ---------- */

export function getLogsMeta(signal?: AbortSignal) {
  return apiGet<LogsMetaResponse>("/api/logs/meta", signal);
}

export interface LedgerSearchPayload {
  from?: string | null;
  to?: string | null;
  player?: string | null;
  actions?: string[];
  object?: string | null;
  world?: string | null;
  order?: "desc" | "asc";
  limit?: number;
  offset?: number;
}

export function searchLedgerLogs(payload: LedgerSearchPayload, signal?: AbortSignal) {
  return apiPost<LedgerSearchResponse>("/api/logs/ledger", payload, null, signal);
}

export interface ConsoleLogsPayload {
  file?: string | null;
  q?: string | null;
  limit?: number;
  offset?: number;
}

export function fetchConsoleLogs(payload: ConsoleLogsPayload, signal?: AbortSignal) {
  return apiPost<ConsoleSearchResponse>("/api/logs/console", payload, null, signal);
}

export interface ActivityLogsPayload {
  kind?: string;
  player?: string | null;
  q?: string | null;
  from?: string | null;
  to?: string | null;
  limit?: number;
  offset?: number;
}

export function fetchActivityLogs(payload: ActivityLogsPayload, signal?: AbortSignal) {
  return apiPost<ActivityLogsResponse>("/api/logs/activity", payload, null, signal);
}

export async function logoutStaff(signal?: AbortSignal): Promise<void> {
  try {
    await fetch("/api/auth/logout", {
      method: "POST",
      signal,
      cache: "no-store",
      credentials: "include",
      headers: { Accept: "application/json" },
    });
  } catch {
    /* la cookie se limpia igualmente en el cliente al redirigir */
  }
}

/* ---------- Token Staff (sessionStorage) ---------- */

export const REQUESTS_TOKEN_KEY = "vc_requests_token";

export function getStoredRequestsToken(): string | null {
  try {
    return window.sessionStorage.getItem(REQUESTS_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function storeRequestsToken(token: string): void {
  try {
    window.sessionStorage.setItem(REQUESTS_TOKEN_KEY, token.trim());
  } catch {
    /* sessionStorage no disponible: la sesión vivirá solo en memoria */
  }
}

export function clearStoredRequestsToken(): void {
  try {
    window.sessionStorage.removeItem(REQUESTS_TOKEN_KEY);
  } catch {
    /* sin sessionStorage no hay nada que limpiar */
  }
}
