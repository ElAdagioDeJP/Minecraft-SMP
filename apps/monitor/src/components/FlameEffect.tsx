import { Flame } from "lucide-react";

/* Fuego de estatus sutil: fila de iconos Flame (1 a 5 según nivel), sin llamas grandes. */
const LEVEL_COLORS: Record<number, string> = {
  1: "#facc15",
  2: "#fb923c",
  3: "#fb923c",
  4: "#f87171",
  5: "#f87171",
};

export function FlameEffect({ level, size = 14 }: { level: number; size?: number }) {
  const clamped = Math.min(5, Math.max(1, Math.round(level) || 1));
  const color = LEVEL_COLORS[clamped] ?? "#fb923c";
  return (
    <span aria-hidden="true" className="flame items-center gap-0.5" data-level={clamped} style={{ color }}>
      {Array.from({ length: clamped }).map((_, index) => (
        <Flame
          key={index}
          className="flame-flicker"
          style={{ animationDelay: `${index * 140}ms`, width: size, height: size }}
          aria-hidden
        />
      ))}
    </span>
  );
}
