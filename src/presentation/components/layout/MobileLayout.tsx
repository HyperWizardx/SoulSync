import { useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { BottomNav } from "@/presentation/components/layout/BottomNav";
import { PageTransition } from "@/presentation/components/motion/PageTransition";
import { useAuthSession } from "@/presentation/hooks/useAuthSession";
import { ReminderNudge } from "@/presentation/components/layout/ReminderNudge";
import { AdventureBackdrop } from "@/presentation/components/layout/AdventureBackdrop";

export function MobileLayout({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const { hasSession, isCheckingSession } = useAuthSession();

  useEffect(() => {
    if (isCheckingSession) return;
    if (!hasSession) {
      navigate({ to: "/auth", search: { mode: "login" } });
    }
  }, [isCheckingSession, hasSession, navigate]);

  if (isCheckingSession || !hasSession) {
    return (
      <div className="mx-auto flex min-h-screen max-w-[430px] items-center justify-center bg-background">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <>
    {/* En pantallas anchas la columna del juego queda enmarcada sobre el cielo nocturno de la portada. */}
    <div className="pointer-events-none fixed inset-0 hidden md:block" aria-hidden>
      <AdventureBackdrop />
      <div className="absolute left-[14%] top-1/4 h-80 w-80 -translate-x-1/2 rounded-full bg-primary/15 blur-[120px]" />
      <div className="absolute right-[14%] top-1/2 h-72 w-72 translate-x-1/2 rounded-full bg-soul-gold/10 blur-[110px]" />
    </div>
    <div className="relative mx-auto min-h-screen max-w-[430px] bg-background pb-20 md:border-x md:border-soul-gold/20 md:shadow-[0_0_80px_rgb(0_0_0/0.6)]">
      {/* Región principal para lectores de pantalla (la navegación inferior queda fuera). */}
      <main><PageTransition>{children}</PageTransition></main>
      <ReminderNudge />
      <BottomNav />
    </div>
    </>
  );
}
