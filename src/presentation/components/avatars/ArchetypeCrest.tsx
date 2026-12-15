// Escudo heráldico del arquetipo con el nivel y un anillo dorado de XP hacia el siguiente: acceso al Perfil desde los encabezados.
import { GameIcon } from "@/presentation/components/icons/GameIcon";
import { Link } from "@tanstack/react-router";
import { Shield } from "lucide-react";
import { getArchetypeStyle, withAlpha } from "@/domain/identity/archetype";
import { XP_PER_LEVEL } from "@/domain/gamification/progression";

export function ArchetypeCrest({ archetype, level, xp, size = 48 }: { archetype: number | null; level: number; xp: number; size?: number }) {
  const style = getArchetypeStyle(archetype);
  const pct = Math.min(100, Math.max(0, (xp / XP_PER_LEVEL) * 100));
  return (
    <Link
      to="/profile"
      aria-label={`Ver perfil: ${style.name}, nivel ${level}, ${xp} de ${XP_PER_LEVEL} XP para el siguiente`}
      className="relative flex shrink-0 items-center justify-center rounded-lg transition-transform hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      style={{ width: size, height: size, filter: `drop-shadow(0 0 8px ${withAlpha(style.glow, 0.45)})` }}
    >
      {/* Al ganar XP el anillo se llena con una transición (la calma el ajuste de reducir movimiento). */}
      <svg aria-hidden viewBox="0 0 36 36" className="absolute -inset-1.5">
        <circle cx="18" cy="18" r="17" fill="none" strokeWidth="1.5" stroke={withAlpha(style.accent, 0.2)} />
        <circle cx="18" cy="18" r="17" fill="none" strokeWidth="1.5" stroke="var(--soul-gold)" pathLength={100} strokeDasharray="100 100" strokeDashoffset={100 - pct} transform="rotate(-90 18 18)" className="transition-[stroke-dashoffset] duration-700 ease-out" />
      </svg>
      <Shield aria-hidden className="absolute inset-0" width={size} height={size} strokeWidth={1.75} style={{ color: style.accent, fill: withAlpha(style.accent, 0.15) }} />
      <GameIcon name={style.icon} className="relative -mt-1" style={{ width: size * 0.42, height: size * 0.42, color: style.accent }} />
      <span aria-hidden className="absolute -bottom-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-xs font-bold text-primary-foreground ring-2 ring-background">
        {level}
      </span>
    </Link>
  );
}
