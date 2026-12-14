// Precarga de modelos 3D (ScenePreloader, elección de arquetipo): se bajan antes de abrir la pantalla que los usa.
import { useGLTF } from "@react-three/drei";
import { archetypeModelKey } from "@/domain/identity/avatarMotion";
import { WORLD_KIT_URL } from "@/presentation/components/world/worldKit";

export const MODEL_URL = (key: ReturnType<typeof archetypeModelKey>) => `/models/${key}.glb`;

export function preloadArchetype(archetype: number | null) {
  useGLTF.preload(MODEL_URL(archetypeModelKey(archetype)));
}
export function preloadWorldKit() {
  useGLTF.preload(WORLD_KIT_URL);
}
