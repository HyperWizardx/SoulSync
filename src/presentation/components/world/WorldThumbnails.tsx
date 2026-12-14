// Carga (solo en el navegador) el lienzo compartido que dibuja los dioramas de las tarjetas del Mundo.
import { lazy, Suspense } from "react";
import { SceneBoundary } from "@/presentation/components/common/SceneBoundary";
import { useIsClient } from "@/presentation/hooks/useIsClient";
import type { ThumbnailItem } from "@/presentation/components/world/WorldDioramaScene";
import type { WorldSeason } from "@/domain/world/world";

const WorldThumbnailsCanvas = lazy(() => import("@/presentation/components/world/WorldDioramaScene").then((m) => ({ default: m.WorldThumbnailsCanvas })));


export function WorldThumbnails({ items, season, onReady }: { items: ThumbnailItem[]; season: WorldSeason; onReady?: () => void }) {
  if (!useIsClient()) return null;
  return (
    <SceneBoundary>
      <Suspense fallback={null}><WorldThumbnailsCanvas items={items} season={season} onReady={onReady} /></Suspense>
    </SceneBoundary>
  );
}
