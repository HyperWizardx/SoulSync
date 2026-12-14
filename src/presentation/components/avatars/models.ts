// Modelos 3D: URLs, carga y precarga (ScenePreloader, elección de arquetipo).
import { useLoader } from "@react-three/fiber";
import type { LoadingManager } from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { archetypeModelKey } from "@/domain/identity/avatarMotion";
import { WORLD_KIT_URL } from "@/presentation/components/world/worldKit";
// Con ?url Vite los publica en /assets/ con hash: el navegador los guarda un año y no los vuelve a bajar.
import warrior from "@/assets/models/warrior.glb.gz?url";
import barbarian from "@/assets/models/barbarian.glb.gz?url";
import explorer from "@/assets/models/explorer.glb.gz?url";
import sage from "@/assets/models/sage.glb.gz?url";

const MODEL_URLS: Record<ReturnType<typeof archetypeModelKey>, string> = { warrior, barbarian, explorer, sage };
export const MODEL_URL = (key: ReturnType<typeof archetypeModelKey>) => MODEL_URLS[key];

/** Descomprime un .glb.gz; si el servidor ya lo envió descomprimido (Content-Encoding), lo deja igual. */
export async function gunzipModel(data: ArrayBuffer): Promise<ArrayBuffer> {
  const head = new Uint8Array(data, 0, 2);
  if (head[0] !== 0x1f || head[1] !== 0x8b) return data;
  return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}

// Los .glb van con gzip propio: Cloudflare no comprime model/gltf-binary y así pesan entre 37 y 53 % menos, sin perder calidad.
class GzipGLTFLoader extends GLTFLoader {
  constructor(manager?: LoadingManager) {
    super(manager);
    this.setMeshoptDecoder(MeshoptDecoder);
  }
  override load(url: string, onLoad: (gltf: GLTF) => void, _onProgress?: (event: ProgressEvent) => void, onError?: (err: unknown) => void) {
    fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`No se pudo cargar ${url}: ${res.status}`);
        return res.arrayBuffer();
      })
      .then(gunzipModel)
      .then((data) => this.parse(data, "", onLoad, onError))
      .catch((err) => onError?.(err));
  }
}

/** Carga un modelo (suspende hasta tenerlo; la misma URL se comparte en caché entre escenas). */
export const useModel = (url: string) => useLoader(GzipGLTFLoader, url);

export function preloadArchetype(archetype: number | null) {
  useLoader.preload(GzipGLTFLoader, MODEL_URL(archetypeModelKey(archetype)));
}
export function preloadWorldKit() {
  useLoader.preload(GzipGLTFLoader, WORLD_KIT_URL);
}
