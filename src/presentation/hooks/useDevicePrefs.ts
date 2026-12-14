// Hook de las preferencias del dispositivo (movimiento, sonido, vibración) con el valor efectivo
// de "reducir movimiento", que sigue al sistema mientras el usuario no elija.
import { useSyncExternalStore } from "react";
import { DEFAULT_PREFS, effectiveReduceMotion, getPrefs, setPrefs, subscribePrefs, systemPrefersReducedMotion } from "@/shared/devicePrefs";

// La preferencia del sistema cambia si el estudiante la ajusta con la app abierta.
function subscribeSystemMotion(onChange: () => void) {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export function useDevicePrefs() {
  const prefs = useSyncExternalStore(subscribePrefs, getPrefs, () => DEFAULT_PREFS);
  const systemReduced = useSyncExternalStore(subscribeSystemMotion, systemPrefersReducedMotion, () => false);
  return { prefs, setPrefs, reduceMotion: effectiveReduceMotion(prefs, systemReduced), systemReduced };
}
