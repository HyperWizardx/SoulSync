// Visor compartido por Inicio, Perfil y misiones; el 3D se carga solo en el navegador.
import { GameIcon } from "@/presentation/components/icons/GameIcon";
import { lazy, Suspense, useEffect, useState } from "react";
import { SceneBoundary } from "@/presentation/components/common/SceneBoundary";
import { useIsClient } from "@/presentation/hooks/useIsClient";
import { getArchetypeStyle, withAlpha } from "@/domain/identity/archetype";
import type { ZoneKey } from "@/domain/world/dioramas";
const ArchetypeScene = lazy(() => import("@/presentation/components/avatars/ArchetypeScene"));


interface Props {
  size?: number;
  rotate?: boolean;
  glowColor?: string;
  className?: string;
  scale?: number;
  exposure?: number;
  archetype?: number | null;
  interactive?: boolean;
  walking?: boolean;
  celebrating?: boolean;
  facing?: number;
  zone?: ZoneKey | null;
  gestures?: boolean;
}

export function MiniAvatar3D({
  size = 180,
  rotate = true,
  glowColor,
  className = "",
  scale = 1,
  exposure = 1.1,
  archetype,
  interactive = true,
  walking = false,
  celebrating = false,
  facing = 0,
  zone = null,
  gestures = false,
}: Props) {
  const mounted = useIsClient();
  const [ready, setReady] = useState(false);
  const [slow, setSlow] = useState(false);
  useEffect(() => { const t = setTimeout(() => setSlow(true), 12000); return () => clearTimeout(t); }, []);
  const style = getArchetypeStyle(archetype);
  const fallback = <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center text-xs text-muted-foreground"><GameIcon name={style.icon} className="h-8 w-8" style={{ color: style.accent }} /><span>Tu héroe descansa por ahora</span></div>;

  return (
    <div
      data-avatar-archetype={style.name}
      data-scene-ready={ready ? "true" : undefined}
      className={`relative transition-transform duration-300 ease-out ${className}`}
      style={{ width: size, height: size, transform: `scale(${scale})`, maxWidth: "100%" }}
    >
      {/* Sombra suave bajo los pies sobre un leve resplandor del arquetipo (con isla de zona ya hay suelo). */}
      {!zone && (
        <div
          aria-hidden
          className="absolute inset-x-[18%]"
          style={{
            bottom: size * 0.08,
            height: size * 0.16,
            background: `radial-gradient(closest-side, rgb(0 0 0 / 0.55), rgb(0 0 0 / 0.2) 60%, transparent) center / 62% 55% no-repeat, radial-gradient(closest-side, ${withAlpha(glowColor ?? style.glow, 0.45)}, transparent) center / 100% 100% no-repeat`,
          }}
        />
      )}
      {!ready && <div className="absolute inset-0 flex items-center justify-center text-xs text-muted-foreground" role="status">{slow ? "Tu héroe viene en camino…" : "Invocando a tu héroe…"}</div>}
      {mounted && <SceneBoundary key={archetype} fallback={fallback}><Suspense fallback={null}><ArchetypeScene archetype={archetype} rotate={rotate} interactive={interactive} walking={walking} celebrating={celebrating} facing={facing} zone={zone} gestures={gestures} exposure={exposure} onReady={() => setReady(true)} /></Suspense></SceneBoundary>}
    </div>
  );
}
