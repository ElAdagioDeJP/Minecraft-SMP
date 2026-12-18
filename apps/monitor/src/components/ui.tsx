"use client";

import { Check, Copy, Sparkles, Star, TriangleAlert, X } from "lucide-react";
import {
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

/* ---------- Skeleton ---------- */

export function Skeleton({ className = "", style }: { className?: string; style?: React.CSSProperties }) {
  return <div data-testid="skeleton" aria-hidden="true" className={`skeleton ${className}`} style={style} />;
}

/* ---------- Alert ---------- */

export function AlertBox({
  title,
  children,
  variant = "error",
  testId,
}: {
  title?: string;
  children?: ReactNode;
  variant?: "error" | "info";
  testId?: string;
}) {
  return (
    <div
      role="alert"
      data-testid={testId}
      className={`border border-black p-4 shadow-sm ${
        variant === "error" ? "bg-[#3a1712] text-[#ffd9d2]" : "bg-[#27272a] text-[#fafafa]"
      }`}
    >
      <div className="flex items-start gap-3">
        <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
        <div className="min-w-0">
          {title ? <p className="font-bold text-white">{title}</p> : null}
          {children ? <div className="mt-1 text-sm leading-6">{children}</div> : null}
        </div>
      </div>
    </div>
  );
}

/* ---------- Badge ---------- */

export function Badge({
  children,
  variant = "default",
  className = "",
}: {
  children: ReactNode;
  variant?: "default" | "green" | "gold" | "red" | "stone" | "dark";
  className?: string;
}) {
  const suffix =
    variant === "green" ? " badge-mc-green" : variant === "gold" ? " badge-mc-gold" : variant === "red" ? " badge-mc-red" : variant === "stone" ? " badge-mc-stone" : variant === "dark" ? " badge-mc-dark" : "";
  return <span className={`badge-mc ${suffix} ${className}`}>{children}</span>;
}

/* ---------- Avatar de iniciales ---------- */

export function avatarInitials(name: string): string {
  const clean = name.trim();
  if (!clean) return "VC";
  const parts = clean.split(/[\s_-]+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}

export function AvatarInitials({ name, size = 48 }: { name: string; size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="font-silk inline-flex shrink-0 items-center justify-center rounded-full border border-black bg-[#d4d4d8] font-bold text-[#27272a] shadow-sm"
      style={{ width: size, height: size, fontSize: Math.max(12, Math.round(size * 0.34)) }}
    >
      {avatarInitials(name)}
    </span>
  );
}

/* ---------- Clipboard ---------- */

export async function copyText(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* sigue con el método de respaldo */
  }
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function CopyIpButton({
  ip,
  fetchIp,
  label = "Copiar IP",
  className = "btn-mc-secondary",
  testId,
  onMessage,
  icon,
  responsiveLabel = true,
}: {
  ip?: string | null;
  fetchIp?: () => Promise<string | null>;
  label?: string;
  className?: string;
  testId?: string;
  onMessage?: (message: string) => void;
  icon?: ReactNode;
  responsiveLabel?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  const handleCopy = useCallback(async () => {
    let address = ip ?? null;
    if (!address && fetchIp) {
      try {
        address = await fetchIp();
      } catch {
        address = null;
      }
    }
    if (!address) {
      onMessage?.("No se pudo obtener la IP del servidor todavía.");
      return;
    }
    const ok = await copyText(address);
    if (ok) {
      setCopied(true);
      onMessage?.(`IP copiada: ${address}`);
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 2000);
    } else {
      onMessage?.("No se pudo copiar la IP automáticamente.");
    }
  }, [ip, fetchIp, onMessage]);

  return (
    <>
      <button type="button" data-testid={testId} className={className} onClick={() => void handleCopy()} aria-label={label} aria-live="polite">
        {copied ? <Check className="h-5 w-5 shrink-0" aria-hidden /> : icon ?? <Copy className="h-5 w-5 shrink-0" aria-hidden />}
        <span className={copied || !responsiveLabel ? "" : "hidden min-[480px]:inline"}>{copied ? "¡Copiada!" : label}</span>
      </button>
    </>
  );
}

/* ---------- Toast ---------- */

export function Toast({ message, onClose }: { message: string | null; onClose: () => void }) {
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(onClose, 3200);
    return () => window.clearTimeout(timer);
  }, [message, onClose]);

  if (!message) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="toast-in fixed bottom-5 left-1/2 z-[90] flex w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 items-center gap-3 border border-black bg-[#18181b] p-3 text-white shadow-sm"
    >
      <Check className="h-5 w-5 shrink-0 text-[#e4e4e7]" aria-hidden />
      <p className="min-w-0 flex-1 text-sm font-semibold">{message}</p>
      <button type="button" onClick={onClose} aria-label="Cerrar aviso" className="inline-flex min-h-10 min-w-10 items-center justify-center border border-black bg-[#27272a] text-white hover:bg-[#27272a]">
        <X className="h-5 w-5" aria-hidden />
      </button>
    </div>
  );
}

/* ---------- Tabs (patrón ARIA con flechas) ---------- */

export interface TabItem {
  value: string;
  label: ReactNode;
  testId?: string;
}

export function TabsList({
  items,
  value,
  onChange,
  ariaLabel,
  idBase,
}: {
  items: TabItem[];
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  idBase: string;
}) {
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    const index = tabs.findIndex((tab) => tab.dataset.value === value);
    let nextIndex = index;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
    if (event.key === "ArrowLeft") nextIndex = (index - 1 + tabs.length) % tabs.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = tabs.length - 1;
    const next = tabs[nextIndex];
    if (next?.dataset.value) {
      onChange(next.dataset.value);
      next.focus();
    }
  };

  return (
    <div role="tablist" aria-label={ariaLabel} className="tabs-mc" onKeyDown={onKeyDown}>
      {items.map((item) => (
        <button
          key={item.value}
          type="button"
          role="tab"
          id={`${idBase}-${item.value}-tab`}
          aria-selected={item.value === value}
          aria-controls={`${idBase}-${item.value}-panel`}
          tabIndex={item.value === value ? 0 : -1}
          data-value={item.value}
          data-testid={item.testId}
          onClick={() => onChange(item.value)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

export function TabPanel({
  idBase,
  value,
  activeValue,
  children,
}: {
  idBase: string;
  value: string;
  activeValue: string;
  children: ReactNode;
}) {
  return (
    <div
      role="tabpanel"
      id={`${idBase}-${value}-panel`}
      aria-labelledby={`${idBase}-${value}-tab`}
      hidden={value !== activeValue}
    >
      {children}
    </div>
  );
}

/* ---------- Dialog genérico ---------- */

function useDialogLock(open: boolean, onClose: () => void) {
  const previousFocus = useRef<Element | null>(null);

  useEffect(() => {
    if (!open) return;
    previousFocus.current = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey);
      const target = previousFocus.current as HTMLElement | null;
      if (target && typeof target.focus === "function" && document.contains(target)) target.focus();
    };
  }, [open, onClose]);
}

export function Dialog({
  open,
  onClose,
  title,
  description,
  testId,
  closeTestId,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  testId?: string;
  closeTestId?: string;
  children: ReactNode;
}) {
  const titleId = useId();
  const descId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialogLock(open, onClose);

  useEffect(() => {
    if (open) closeRef.current?.focus();
  }, [open]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-4" data-testid={testId}>
      <button type="button" aria-label="Cerrar diálogo" className="absolute inset-0 bg-black/75" onClick={onClose} tabIndex={-1} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        className="relative flex max-h-[92vh] w-full max-w-3xl flex-col border border-black bg-[#18181b] shadow-sm sm:max-h-[88vh]"
      >
        <div className="tex-planks texture-band shrink-0" aria-hidden />
        <div className="flex items-start justify-between gap-3 border-b-4 border-black bg-[#27272a] px-4 py-3">
          <div className="min-w-0">
            <h2 id={titleId} className="font-silk text-lg font-bold text-white sm:text-xl">
              {title}
            </h2>
            {description ? (
              <p id={descId} className="mt-1 text-sm text-[#d4d4d8]">
                {description}
              </p>
            ) : null}
          </div>
          <button
            ref={closeRef}
            type="button"
            data-testid={closeTestId}
            onClick={onClose}
            aria-label="Cerrar"
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center border border-black bg-[#27272a] text-white shadow-sm hover:bg-[#fafafa]"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">{children}</div>
      </div>
    </div>
  );
}

/* ---------- AlertDialog de confirmación ---------- */

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirmar",
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const titleId = useId();
  const descId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  useDialogLock(open, onCancel);

  useEffect(() => {
    if (open) cancelRef.current?.focus();
  }, [open]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[85] flex items-center justify-center p-4" data-testid="alert-dialog">
      <button type="button" aria-label="Cancelar" className="absolute inset-0 bg-black/80" onClick={onCancel} tabIndex={-1} />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        className="relative w-full max-w-md border border-black bg-[#18181b] p-5 shadow-sm"
      >
        <h2 id={titleId} className="font-silk text-lg font-bold text-white">
          {title}
        </h2>
        {description ? (
          <div id={descId} className="mt-2 text-sm leading-6 text-[#d4d4d8]">
            {description}
          </div>
        ) : null}
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:justify-end">
          <button ref={cancelRef} type="button" data-testid="alert-cancel" className="btn-mc-secondary" onClick={onCancel} disabled={busy}>
            Cancelar
          </button>
          <button type="button" data-testid="alert-confirm" className="btn-mc-danger" onClick={onConfirm} disabled={busy}>
            {busy ? "Guardando…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------- Estado vacío ---------- */

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="border border-dashed border-[#27272a] bg-[#18181b] p-6 text-center">
      <img src="/images/grass-block.svg" alt="" aria-hidden className="mx-auto h-11 w-11 [image-rendering:pixelated]" />
      <p className="font-silk mt-3 text-base font-bold text-white">{title}</p>
      {children ? <div className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#d4d4d8]">{children}</div> : null}
    </div>
  );
}

/* ---------- Estrellas pixel + sparkles sobre el banner ---------- */

const BANNER_STARS = [
  { top: "10%", left: "5%", size: 18, delay: "0s" },
  { top: "18%", left: "16%", size: 13, delay: "0.4s" },
  { top: "8%", left: "34%", size: 15, delay: "0.8s" },
  { top: "22%", left: "47%", size: 12, delay: "0.2s" },
  { top: "12%", left: "61%", size: 17, delay: "0.6s" },
  { top: "20%", left: "74%", size: 13, delay: "1s" },
  { top: "9%", left: "85%", size: 16, delay: "0.3s" },
  { top: "28%", left: "92%", size: 12, delay: "0.9s" },
];

const BANNER_SPARKLES = [
  { top: "30%", left: "12%", size: 16, delay: "0.2s" },
  { top: "26%", left: "55%", size: 14, delay: "0.7s" },
  { top: "34%", left: "82%", size: 15, delay: "0.5s" },
];

export function BannerStars() {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {BANNER_STARS.map((star, index) => (
        <span
          key={`star-${index}`}
          className="sparkle-float pixel-star absolute text-[#fbbf24]"
          style={{ top: star.top, left: star.left, animationDelay: star.delay }}
        >
          <Star style={{ width: star.size, height: star.size }} fill="currentColor" strokeWidth={0} aria-hidden />
        </span>
      ))}
      {BANNER_SPARKLES.map((sparkle, index) => (
        <span
          key={`sparkle-${index}`}
          className="sparkle-float absolute text-white"
          style={{ top: sparkle.top, left: sparkle.left, animationDelay: sparkle.delay }}
        >
          <Sparkles style={{ width: sparkle.size, height: sparkle.size }} fill="currentColor" strokeWidth={0} aria-hidden />
        </span>
      ))}
    </span>
  );
}
