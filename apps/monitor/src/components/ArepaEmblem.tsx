import { prankLevelIcon } from "@/lib/prank";

/* Insignia de nivel (shadcn limpio): icono lucide en círculo con el color del nivel como dot/fondo suave.
   Se conserva el nombre del componente y el prop testId por compatibilidad con las páginas. */
export function ArepaEmblem({
  level,
  color = "#a1a1aa",
  size = 44,
  testId,
  withFlames: _withFlames = false,
}: {
  level: number;
  color?: string;
  size?: number;
  testId?: string;
  withFlames?: boolean;
}) {
  const clamped = Math.min(5, Math.max(1, Math.round(level) || 1));
  const Icon = prankLevelIcon(clamped);
  return (
    <span
      data-testid={testId}
      aria-hidden="true"
      className="relative inline-flex shrink-0 items-center justify-center rounded-full border"
      style={{
        width: size,
        height: size,
        backgroundColor: `${color}26`,
        borderColor: `${color}66`,
        color,
      }}
    >
      <Icon style={{ width: Math.round(size * 0.52), height: Math.round(size * 0.52) }} strokeWidth={2} />
    </span>
  );
}
