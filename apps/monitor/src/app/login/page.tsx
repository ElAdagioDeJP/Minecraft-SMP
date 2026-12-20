"use client";

import { KeyRound } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, type FormEvent, useState } from "react";
import { AlertBox } from "@/components/ui";

function safeNext(raw: string | null): string {
  if (raw && raw.startsWith("/") && !raw.startsWith("//") && raw !== "/login") return raw;
  return "/";
}

function LoginForm() {
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [key, setKey] = useState("");
  const [error, setError] = useState<string | null>(() => {
    const e = params.get("error");
    if (e === "rate") return "Demasiados intentos seguidos. Espera un minuto e inténtalo de nuevo.";
    if (e === "1") return "Clave incorrecta o sin permiso. Revisa la clave del Staff e inténtalo de nuevo.";
    return null;
  });
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = key.trim();
    if (!value || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ key: value }),
      });
      if (res.ok) {
        /* Navegación completa: garantiza que el gate (layout) vea la cookie recién puesta. */
        window.location.href = next;
        return;
      }
      if (res.status === 401) {
        setError("Clave incorrecta o sin permiso. Revisa la clave del Staff e inténtalo de nuevo.");
      } else if (res.status === 429) {
        setError("Demasiados intentos seguidos. Espera un minuto e inténtalo de nuevo.");
      } else {
        setError("No se pudo iniciar sesión. Inténtalo de nuevo en unos segundos.");
      }
    } catch {
      setError("No se pudo contactar el servidor. Revisa tu conexión e inténtalo de nuevo.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="grid min-h-dvh place-items-center bg-background p-4">
      <div className="w-full max-w-sm">
        <div className="card-mc grid gap-5 p-6">
          <div className="grid justify-items-center gap-3 text-center">
            <img src="/images/logo-shield-128.png" alt="" className="h-16 w-16 rounded-xl border border-border object-cover" />
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-foreground">Acceso Staff</h1>
              <p className="mt-1.5 text-sm leading-6 text-muted-foreground">
                Introduce la clave del Staff para entrar al monitor privado.
              </p>
            </div>
          </div>

          <form data-testid="login-form" action="/api/auth/login" method="post" onSubmit={handleSubmit} className="grid gap-4" noValidate={false}>
            <input type="hidden" name="next" value={next} />
            <div>
              <label htmlFor="login-key" className="text-sm font-medium text-foreground">
                Clave del Staff
              </label>
              <input
                id="login-key"
                name="key"
                data-testid="login-key-input"
                type="password"
                value={key}
                onChange={(event) => {
                  const v = event.currentTarget.value;
                  setKey(v);
                }}
                className="input-mc mt-2"
                autoComplete="current-password"
                required
              />
            </div>
            {error ? (
              <AlertBox testId="login-error" title="No se pudo iniciar sesión">
                {error}
              </AlertBox>
            ) : null}
            <button type="submit" data-testid="login-submit" className="btn-mc w-full" disabled={!key.trim() || submitting}>
              <KeyRound className="h-4 w-4" aria-hidden />
              {submitting ? "Comprobando…" : "Entrar"}
            </button>
          </form>
        </div>
        <p className="mt-4 text-center text-xs text-muted-foreground">Venecoland Remaster · Monitor privado del Staff</p>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
