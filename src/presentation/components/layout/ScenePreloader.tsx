// Precarga en segundo plano los modelos 3D: el personaje del usuario al iniciar sesión y el kit
// del Mundo al entrar a Misiones o Mundo, cuando el navegador está libre.
import { useEffect } from "react";
import { useRouterState } from "@tanstack/react-router";
import { useUserStore } from "@/presentation/hooks/useUserStore";

const whenIdle = (task: () => void) => {
  // Con ahorro de datos no se precarga: cada modelo baja solo al abrir la pantalla que lo usa.
  if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
  if (w.requestIdleCallback) w.requestIdleCallback(task, { timeout: 4000 });
  else setTimeout(task, 1500);
};
// Baja el código de la escena y los modelos; la precarga vive aparte para que la escena solo exporte el componente.
const loadScene = () => Promise.all([import("@/presentation/components/avatars/ArchetypeScene"), import("@/presentation/components/avatars/models")]).then(([, m]) => m);

export function ScenePreloader() {
  const { user } = useUserStore();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    if (user.archetype === null) return;
    whenIdle(() => { void loadScene().then((m) => m.preloadArchetype(user.archetype)); });
  }, [user.archetype]);

  useEffect(() => {
    if (pathname !== "/missions" && pathname !== "/world") return;
    whenIdle(() => { void loadScene().then((m) => m.preloadWorldKit()); });
  }, [pathname]);

  return null;
}
