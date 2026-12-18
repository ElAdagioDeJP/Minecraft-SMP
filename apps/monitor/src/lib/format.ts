/* Formato de fechas, duraciones y números (español, hora de Venezuela). */

export function fmtNum(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("es-VE", { maximumFractionDigits: 0 }).format(value);
}

export function fmtHoursFromSeconds(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || Number.isNaN(seconds)) return "—";
  const hours = seconds / 3600;
  const formatted = new Intl.NumberFormat("es-VE", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  }).format(hours);
  return `${formatted} h`;
}

export function fmtHours(hours: number | null | undefined): string {
  if (hours === null || hours === undefined || Number.isNaN(hours)) return "—";
  const formatted = new Intl.NumberFormat("es-VE", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  }).format(hours);
  return `${formatted} h`;
}

/** Duración en segundos -> "45 seg" / "12 min" / "3 h 20 min". */
export function fmtDur(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || Number.isNaN(seconds)) return "—";
  const total = Math.max(0, Math.floor(seconds));
  if (total < 60) return `${total} seg`;
  const minutes = Math.floor(total / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const restMinutes = minutes % 60;
  if (restMinutes === 0) return `${hours} h`;
  return `${hours} h ${restMinutes} min`;
}

/** Timestamp en segundos -> fecha/hora en America/Caracas. */
export function fmtDate(tsSeconds: number | null | undefined, withTime = true): string {
  if (tsSeconds === null || tsSeconds === undefined || tsSeconds === 0 || Number.isNaN(tsSeconds)) {
    return "—";
  }
  const ms = tsSeconds > 1e12 ? tsSeconds : tsSeconds * 1000;
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return "—";
  const formatter = new Intl.DateTimeFormat("es-VE", {
    timeZone: "America/Caracas",
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit" as const, minute: "2-digit" as const } : {}),
  });
  return formatter.format(date);
}

export function fmtDateOnly(tsSeconds: number | null | undefined): string {
  return fmtDate(tsSeconds, false);
}
