// Precarga de modelos 3D (ScenePreloader, elección de arquetipo): se bajan antes de abrir la pantalla que los usa.
import { useGLTF } from "@react-three/drei";
import { archetypeModelKey } from "@/domain/identity/avatarMotion";
import { WORLD_KIT_URL } from "@/presentation/components/world/worldKit";
// Con ?url Vite los publica en /assets/ con hash: el navegador los guarda un año y no los vuelve a bajar.
import warrior from "@/assets/models/warrior.glb?url";
import barbarian from "@/assets/models/barbarian.glb?url";
import explorer from "@/assets/models/explorer.glb?url";
import sage from "@/assets/models/sage.glb?url";

const MODEL_URLS: Record<ReturnType<typeof archetypeModelKey>, string> = { warrior, barbarian, explorer, sage };
export const MODEL_URL = (key: ReturnType<typeof archetypeModelKey>) => MODEL_URLS[key];

export function preloadArchetype(archetype: number | null) {
  useGLTF.preload(MODEL_URL(archetypeModelKey(archetype)));
}
export function preloadWorldKit() {
  useGLTF.preload(WORLD_KIT_URL);
}
