import { GameIcon } from "@/presentation/components/icons/GameIcon";
import { useMemo, useRef, useState } from "react";
import { useInView } from "motion/react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { MobileLayout } from "@/presentation/components/layout/MobileLayout";
import { ChevronRight, MessageCircle, ShoppingBag, Users } from "lucide-react";
import { ResourceBar } from "@/presentation/components/layout/ResourceBar";
import { useUserStore } from "@/presentation/hooks/useUserStore";
import { useWellbeing } from "@/presentation/hooks/useWellbeing";
import { MiniAvatar3D } from "@/presentation/components/layout/MiniAvatar3D";
import { PageSkeleton } from "@/presentation/components/layout/PageSkeleton";
import { ErrorState } from "@/presentation/components/common/QueryStatus";
import { TodayCard } from "@/presentation/components/layout/TodayCard";
import { useDailyGreeting } from "@/presentation/hooks/useDailyGreeting";
import { ArchetypeCrest } from "@/presentation/components/avatars/ArchetypeCrest";
import { Reveal } from "@/presentation/components/motion/Reveal";
import { AuraHalo } from "@/presentation/components/avatars/AuraHalo";
import { CATEGORY_LABEL, getArchetypeStyle } from "@/domain/identity/archetype";
import { ActivityCard } from "@/presentation/components/wellbeing/ActivityCard";
import { SupportBanner } from "@/presentation/components/wellbeing/SupportSheet";
import { supportReasons } from "@/domain/wellbeing/support";
import { IntegratedStatus } from "@/presentation/components/wellbeing/IntegratedStatus";
import { SEASON_COPY } from "@/domain/world/world";
import { WorldDiorama } from "@/presentation/components/world/WorldDiorama";
import { CompanionChat } from "@/presentation/components/companion/CompanionChat";
import type { CompanionContext, CompanionMood } from "@/domain/companion/dialogue";

export const Route = createFileRoute("/dashboard")({
  head: () => ({
    meta: [
      { title: "Tu progreso diario | SoulSync" },
      {
        name: "description",
        content:
          "Tu campamento en SoulSync: tu héroe, tu siguiente misión, tu racha y tu brújula de bienestar.",
      },
      { property: "og:title", content: "Tu progreso diario | SoulSync" },
      {
        property: "og:description",
        content: "Tu héroe, tu siguiente misión y tu brújula de bienestar en SoulSync.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DashboardPage,
});


function DashboardPage() {
  const { user, isLoading, loadError, retry, retrying } = useUserStore();
  const { data: wb, isLoading: wbLoading } = useWellbeing();
  const greeting = useDailyGreeting();
  const archStyle = getArchetypeStyle(user.archetype);

  const world = wb?.world ?? null;
  const today = new Date().toDateString();
  const todayHistory = useMemo(() => user.missionHistory.filter((m) => m.date === today), [user.missionHistory, today]);
  const completedToday = useMemo(() => new Set(todayHistory.map((m) => m.id)), [todayHistory]);
  const activeZone = world?.zones.filter((z) => z.unlocked).sort((a, b) => b.progress - a.progress)[0] ?? null;
  // Conversación guiada con el héroe: se abre bajo el avatar y lo hace celebrar en los turnos alegres.
  const [chatOpen, setChatOpen] = useState(false);
  // La miniatura 3D de tu zona se monta al acercarse a la vista (no descarga nada si no se baja hasta ahí).
  const worldRef = useRef<HTMLAnchorElement>(null);
  const worldInView = useInView(worldRef, { once: true, margin: "200px" });
  const [chatMood, setChatMood] = useState<CompanionMood>("calma");
  const showSupport = supportReasons({ riskLevel: wb?.prediction?.riskLevel, safetyFlags: wb?.prediction?.safetyFlags, lastScale: wb?.lastScale }).length > 0;
  const companionContext = useMemo<Omit<CompanionContext, "recommendation">>(() => ({
    name: user.name || "héroe",
    archetypeName: archStyle.name,
    hour: new Date().getHours(),
    riskLevel: wb?.prediction?.riskLevel ?? null,
    topFactor: wb?.prediction?.explanation.find((f) => f.direction === "riesgo" && f.contribution > 0)?.key ?? null,
    forecastSky: wb?.forecast?.sky ?? null,
    checkinToday: !!wb?.todayCheckin,
    supportSuggested: showSupport,
  }), [user.name, archStyle.name, wb?.prediction, wb?.forecast, wb?.todayCheckin, showSupport]);

  if (isLoading) return <MobileLayout><PageSkeleton variant="dashboard" /></MobileLayout>;
  if (loadError) return <MobileLayout><div className="px-4 pt-6"><ErrorState onRetry={retry} retrying={retrying} /></div></MobileLayout>;

  return (
    <MobileLayout>
      <div className="px-4 pt-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-muted-foreground">Tu aventura continúa</p>
            <h1 className="text-xl font-cinzel font-bold text-foreground">
              {user.name} <GameIcon name={archStyle.icon} className="h-5 w-5 align-[-3px]" style={{ color: archStyle.accent }} />
            </h1>
          </div>
          <ArchetypeCrest archetype={user.archetype} level={user.level} xp={user.xp} />
        </div>

        <ResourceBar streak={user.streak} coins={user.coins} gems={user.gems} className="mt-4" />

        {/* Protocolo de apoyo: visible en el campamento cuando la brújula o el pergamino lo sugieren */}
        {showSupport && (
          <div className="mt-4"><SupportBanner /></div>
        )}

        {/* El héroe primero; justo debajo, lo de hoy (check-in, siguiente misión y meta diaria). */}
        <Reveal index={0} className="ornate-corners mt-4 flex flex-col items-center rounded-2xl border border-soul-gold/25 bg-card p-4">
          <AuraHalo aura={wb?.aura} color={archStyle.glow} showLabel={false}>
            <MiniAvatar3D archetype={user.archetype} size={176} glowColor={archStyle.glow} exposure={archStyle.exposure} celebrating={greeting || (chatOpen && chatMood === "celebra")} gestures />
          </AuraHalo>
          <p className="mt-2 font-cinzel font-semibold">{archStyle.name}</p>
          {archStyle.trait && <p className="text-xs text-muted-foreground">{archStyle.trait}</p>}
          {archStyle.affinity.length > 0 && (
            <p className="mt-2 rounded-full bg-soul-gold/10 px-3 py-1 text-center text-xs text-soul-gold">
              Misiones afines: {archStyle.affinity.map((c) => CATEGORY_LABEL[c]).join(" y ")}
            </p>
          )}
          {wb?.aura && (
            <p className="mt-2 text-center text-xs text-muted-foreground">
              <span className="font-semibold text-foreground">Aura {wb.aura.name}</span> · {wb.aura.message}
            </p>
          )}
          {chatOpen ? (
            <CompanionChat context={companionContext} accent={archStyle.accent} onMood={setChatMood} onClose={() => setChatOpen(false)} />
          ) : (
            <button
              onClick={() => setChatOpen(true)}
              className="mt-3 flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-transform active:scale-[0.97]"
              style={{ borderColor: archStyle.accent, color: archStyle.accent }}
            >
              <MessageCircle className="h-4 w-4" aria-hidden /> Hablar con tu {archStyle.name}
            </button>
          )}
        </Reveal>

        <Reveal index={1} className="mt-4">
          <TodayCard completedToday={completedToday} todayCount={todayHistory.length} dailyGoal={user.settings.dailyGoal} level={user.level} archetype={user.archetype} />
        </Reveal>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <Link to="/store" className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-sm font-semibold text-foreground transition-transform active:scale-95">
            <ShoppingBag className="h-4 w-4 text-soul-gold" aria-hidden /> Tienda
          </Link>
          <Link to="/community" className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-sm font-semibold text-foreground transition-transform active:scale-95">
            <Users className="h-4 w-4 text-soul-teal" aria-hidden /> Comunidad
          </Link>
        </div>

        <Reveal index={2} className="mt-4">
          <ActivityCard />
        </Reveal>

        <Reveal index={3}>
        <Link ref={worldRef} to="/world" className="mt-4 block rounded-2xl border border-border bg-card p-3">
          <div className="flex items-center gap-3">
            {/* Tu zona más avanzada, con la luz y el clima de la estación actual. */}
            {world && activeZone && worldInView ? (
              <WorldDiorama zone={activeZone.key} icon={activeZone.icon} progress={activeZone.progress} unlocked season={world.season} className="h-24 w-28 shrink-0 rounded-xl bg-secondary/40" />
            ) : (
              <span className="flex h-24 w-28 shrink-0 items-center justify-center rounded-xl bg-secondary/40 text-muted-foreground" aria-hidden><GameIcon name={activeZone?.icon ?? "world"} className="h-8 w-8" /></span>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs text-muted-foreground">Tu Mundo</p>
              <p className="font-cinzel font-semibold">
                {world ? SEASON_COPY[world.season].label : "Tierras por despertar"}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {activeZone
                  ? `${activeZone.name} · ${activeZone.progress}%`
                  : "Completa una misión para activar tus zonas"}
              </p>
            </div>
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </div>
        </Link>
        </Reveal>

        <Reveal index={4} className="mt-6">
          <h2 className="ornament-title font-cinzel font-semibold">Estado de tu héroe</h2>
          <div className="mt-3">
            <IntegratedStatus
              missionHistory={user.missionHistory}
              checkins={wb?.checkins ?? []}
              streak={user.streak}
              dailyGoal={user.settings.dailyGoal}
              isLoading={wbLoading}
              consentAccepted={wb?.consent.accepted ?? false}
              prediction={wb?.prediction ?? null}
            />
          </div>
        </Reveal>
      </div>
    </MobileLayout>
  );
}
