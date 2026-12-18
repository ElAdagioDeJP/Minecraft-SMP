import { Bomb, PartyPopper, Shield, Skull, Wrench, type LucideIcon } from "lucide-react";
import type { PrankLevel, RulesData } from "./types";

/* Iconos lucide por nivel de la Escala de Perfil (shadcn limpio, sin arepas). */
export const PRANK_LEVEL_ICONS: Record<number, LucideIcon> = {
  1: Shield,
  2: PartyPopper,
  3: Wrench,
  4: Bomb,
  5: Skull,
};

export function prankLevelIcon(level: number): LucideIcon {
  return PRANK_LEVEL_ICONS[Math.min(5, Math.max(1, Math.round(level) || 1))] ?? Shield;
}

/* Escala de Perfil v2.2 — respaldo local por si /api/rules aún no responde. */
export const FALLBACK_PRANK_LEVELS: PrankLevel[] = [
  {
    id: 1,
    name: "El Pacifista",
    emblem: "Arepa Lisa",
    tag: "Cero drama",
    color: "#E9D8A6",
    limit: "Bromas visuales · se arreglan en segundos",
    desc: "Cero drama. Solo bromas visuales, carteles o detalles que se arreglan en segundos.",
    allowed: [
      "Carteles, atriles o detalles visuales graciosos",
      "Pequeños cambios que se arreglan en segundos",
      "Dejarte un cofre con objetos como regalo",
    ],
    not_allowed: [
      "Cualquier broma que cause daño o moleste de verdad",
      "Tocar la base, cofres o construcciones de otros",
      "Destruir, robar o dejar trabajos que cueste limpiar",
    ],
  },
  {
    id: 2,
    name: "El Bromista",
    emblem: "Arepa de Queso",
    tag: "Aguanta el vacile",
    color: "#F6C445",
    limit: "Sustos rápidos · pequeños obstáculos",
    desc: "Aguanta el vacile. Sustos rápidos, animales sueltos o pequeños obstáculos.",
    allowed: [
      "Sustos rápidos y bromas simples",
      "Animales sueltos o pequeños obstáculos fáciles de quitar",
      "Bromas visuales y reversibles",
    ],
    not_allowed: [
      "Destruir construcciones o ítems de valor",
      "Obsidiana o bloques duros",
      "Bromas que impidan jugar o afecten el rendimiento del servidor",
    ],
  },
  {
    id: 3,
    name: "El Saboteador",
    emblem: "Reina Pepiada",
    tag: "Ya molesta de verdad",
    color: "#6FCF6A",
    limit: "Redstone y sabotaje sin destruir",
    desc: "Ya molesta de verdad. Trampas de redstone, esconder cofres o arruinar rutinas sin destruir construcciones.",
    allowed: [
      "Trampas de redstone no letales",
      "Esconder cofres o arruinar rutinas sin destruir construcciones",
      "Sabotajes creativos y reversibles con lore",
    ],
    not_allowed: [
      "Destruir construcciones o ítems",
      "Trampas letales o daño permanente",
      "Obsidiana o bloques duros sin aprobación del Staff",
    ],
  },
  {
    id: 4,
    name: "El Anarquista",
    emblem: "Arepa Pabellón",
    tag: "Aprobación admin",
    color: "#E14B3B",
    limit: "Aprobación del Staff · caos pesado",
    desc: "Caos pesado. Trampas letales, sabotaje complejo y cero respeto por tu paz mental.",
    allowed: [
      "Trampas letales y sabotaje complejo aprobados por el Staff",
      "Bromas con lore y planificación",
      "Caos controlado dentro de los límites acordados con la Administración",
    ],
    not_allowed: [
      "Hacerla sin aprobación previa de la Administración",
      "Incumplir la compensación o reparación pedida por la víctima",
      "Afectar el rendimiento del servidor o acosar de verdad",
    ],
  },
  {
    id: 5,
    name: "El Extremista",
    emblem: "La Quemá",
    tag: "Aprobación admin + waiver EC4",
    color: "#A855F7",
    limit: "Aprobación del Staff + juramento EC4",
    desc: "Guerra total. TNT, Withers, destrucción de base y consecuencias reales.",
    warning:
      "Acepto bromas destructivas, nocivas y hostiles. Al elegir este nivel, renuncio a responsabilizar a la Administración por los daños causados por terceros durante una prank. Debo disponer de una compensación inmediata equivalente en importancia a la broma, por si la víctima la considera necesaria. También mantengo la obligación de reparar los daños causados si la víctima lo solicita. Cuidado.",
    allowed: [
      "TNT, Withers y destrucción de base aprobados por el Staff",
      "Sabotaje extremo con consecuencias reales",
      "Compensación inmediata equivalente si la víctima la considera necesaria",
      "Reparación obligatoria de los daños si la víctima lo pide",
    ],
    not_allowed: [
      "Hacerla sin aprobación de la Administración y waiver EC4",
      "Incumplir la compensación o la reparación pedida por la víctima",
      "Usarla para acosar de verdad o fuera del juego",
    ],
  },
];

export function isExtreme(level: number): boolean {
  return level === 5;
}

/** Niveles 1..5 desde RulesData, rellenando huecos con el respaldo local. */
export function prankLevelsFromRules(rules?: RulesData | null): PrankLevel[] {
  const fromRules = rules?.pranks?.levels ?? [];
  return FALLBACK_PRANK_LEVELS.map((fallback) => {
    const found = fromRules.find((level) => level.id === fallback.id);
    if (!found) return fallback;
    return {
      ...fallback,
      ...found,
      allowed: found.allowed?.length ? found.allowed : fallback.allowed,
      not_allowed: found.not_allowed?.length ? found.not_allowed : fallback.not_allowed,
    };
  });
}

export function getPrankLevel(level: number, rules?: RulesData | null): PrankLevel | undefined {
  return prankLevelsFromRules(rules).find((entry) => entry.id === level);
}

export function prankName(level: number, rules?: RulesData | null): string {
  return getPrankLevel(level, rules)?.name ?? `Nivel ${level}`;
}

export function prankColor(level: number, rules?: RulesData | null): string {
  return getPrankLevel(level, rules)?.color ?? "#D0C5C0";
}

export function prankEmblem(level: number, rules?: RulesData | null): string {
  return getPrankLevel(level, rules)?.emblem ?? "Arepa";
}
