// true en el navegador (tras hidratar) y false en el servidor: para montar escenas 3D solo en el cliente.
import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
export const useIsClient = () => useSyncExternalStore(subscribe, () => true, () => false);
