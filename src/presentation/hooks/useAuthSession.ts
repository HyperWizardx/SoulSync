// Estado de sesión compartido por toda la app (lo provee <AuthSessionProvider>).
import { createContext, useContext } from "react";
import type { Session } from "@supabase/supabase-js";

export interface AuthSessionState {
  session: Session | null;
  hasSession: boolean;
  /** true únicamente hasta que se resuelve el primer getSession(). */
  isCheckingSession: boolean;
}

export const AuthSessionContext = createContext<AuthSessionState | null>(null);

export function useAuthSession() {
  const ctx = useContext(AuthSessionContext);
  if (!ctx) {
    throw new Error("useAuthSession() debe usarse dentro de <AuthSessionProvider>");
  }
  return ctx;
}
