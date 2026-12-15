// "Tu día" en Inicio: los tres pasos de hoy en una sola tarjeta (check-in, siguiente misión y meta diaria).
// El check-in se abre en una hoja deslizante sin salir de Inicio; la misión sugerida es la de la zona con
// menos progreso (prefiriendo las afines al arquetipo).
import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { CheckCircle2, ChevronRight, Circle } from "lucide-react";
import { GameIcon } from "@/presentation/components/icons/GameIcon";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { CheckinCard } from "@/presentation/components/wellbeing/CheckinCard";
import { useWellbeing } from "@/presentation/hooks/useWellbeing";
import { missionCategory, visibleMissions, type Mission } from "@/domain/gamification/missionsData";
import { AFFINITY_XP_MULT, isAffine } from "@/domain/identity/archetype";
import { nextStepMission } from "@/domain/world/missionZones";
import { zoneInfo } from "@/domain/world/world";

interface Props {
  completedToday: ReadonlySet<string>;
  todayCount: number;
  dailyGoal: number;
  level: number;
  archetype: number | null;
}

const ROW = "flex min-h-14 w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-secondary/40 active:scale-[0.99]";

function Status({ done }: { done: boolean }) {
  return done
    ? <CheckCircle2 role="img" className="h-6 w-6 shrink-0 text-soul-teal" aria-label="Hecho" />
    : <Circle role="img" className="h-6 w-6 shrink-0 text-muted-foreground/60" aria-label="Pendiente" />;
}

function RowText({ title, sub }: { title: string; sub: ReactNode }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block truncate font-semibold text-foreground">{title}</span>
      <span className="block text-xs text-muted-foreground">{sub}</span>
    </span>
  );
}

export function TodayCard({ completedToday, todayCount, dailyGoal, level, archetype }: Props) {
  const { data: wb, checkin } = useWellbeing();
  const [checkinOpen, setCheckinOpen] = useState(false);

  const affine = (m: Mission) => isAffine(archetype, missionCategory(m));
  // Sin pasos de ruta (tienen su propio orden) y solo misiones que este héroe puede ver.
  const pool = visibleMissions(archetype).filter((m) => !m.path);
  const next = wb?.world ? nextStepMission(wb.world.zones, pool, completedToday, level, affine) : null;
  const zone = next ? zoneInfo(next.zone) : null;
  const nextXp = next ? Math.round((next.mission.reward.xp ?? 0) * (affine(next.mission) ? AFFINITY_XP_MULT : 1)) : 0;

  const checkinDone = !!wb?.todayCheckin;
  const missionDone = completedToday.size > 0;
  const goalDone = todayCount >= dailyGoal;
  const doneCount = Number(checkinDone) + Number(missionDone) + Number(goalDone);

  return (
    <section aria-labelledby="today-title" className={`rounded-2xl border p-3 ${doneCount === 3 ? "border-soul-teal/50 bg-soul-teal/5" : "border-soul-gold/30 bg-card"}`}>
      <div className="flex items-center justify-between px-2 pt-1">
        <h2 id="today-title" className="flex items-center gap-2 font-cinzel font-semibold text-foreground">
          <GameIcon name="checklist" className="h-5 w-5 text-soul-gold" /> {doneCount === 3 ? "¡Día completo!" : "Tu día"}
        </h2>
        <span className={`text-sm font-bold ${doneCount === 3 ? "text-soul-teal" : "text-muted-foreground"}`}>{doneCount}/3</span>
      </div>

      <div className="mt-1 divide-y divide-border/60">
        {/* 1. Check-in: sin consentimiento (o sin datos aún) se va a Bienestar a activarlo. */}
        {checkinDone ? (
          <Link to="/ai" className={ROW}>
            <Status done />
            <RowText title="Check-in hecho" sub="Tu brújula ya sabe cómo llegas hoy" />
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        ) : wb?.consent.accepted ? (
          <button onClick={() => setCheckinOpen(true)} className={ROW}>
            <Status done={false} />
            <RowText title="Registra cómo llegas hoy" sub="Check-in · 4 preguntas rápidas" />
            <ChevronRight className="h-4 w-4 shrink-0 text-primary" aria-hidden />
          </button>
        ) : (
          <Link to="/ai" className={ROW}>
            <Status done={false} />
            <RowText title="Activa tu brújula" sub="Así podrás registrar cómo llegas cada día" />
            <ChevronRight className="h-4 w-4 shrink-0 text-primary" aria-hidden />
          </Link>
        )}

        {/* 2. Siguiente misión (queda marcada al cumplir la primera del día, y sigue sugiriendo otra). */}
        {next && zone ? (
          <Link to="/missions" search={{ mission: next.mission.id, from: next.zone }} className={ROW}>
            <Status done={missionDone} />
            <RowText
              title={next.mission.title}
              sub={<><GameIcon name={zone.icon} className="mr-1 h-3.5 w-3.5 align-[-2px]" />{missionDone ? "Otra misión · " : "Tu siguiente paso · "}{zone.name} · +{nextXp} XP</>}
            />
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary" aria-hidden><GameIcon name={next.mission.icon} className="h-6 w-6" /></span>
          </Link>
        ) : (
          <Link to={wb?.world ? "/world" : "/missions"} className={ROW}>
            <Status done={missionDone} />
            <RowText
              title={wb?.world ? "Completaste lo de hoy" : "Elige tu misión de hoy"}
              sub={wb?.world ? "Mira cómo creció tu Mundo" : "Cada misión hace crecer a tu héroe"}
            />
            <ChevronRight className="h-4 w-4 shrink-0 text-primary" aria-hidden />
          </Link>
        )}

        {/* 3. Meta diaria de misiones. */}
        <Link to="/missions" className={ROW}>
          <Status done={goalDone} />
          <span className="min-w-0 flex-1">
            <span className="flex items-center justify-between">
              <span className="font-semibold text-foreground">Meta diaria</span>
              <span className={`text-sm font-bold ${goalDone ? "text-soul-teal" : "text-foreground"}`}>{Math.min(todayCount, dailyGoal)} / {dailyGoal}</span>
            </span>
            <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden>
              <span className={`block h-full rounded-full transition-all duration-700 ${goalDone ? "bg-soul-teal" : "bg-primary"}`} style={{ width: `${Math.min(100, (todayCount / dailyGoal) * 100)}%` }} />
            </span>
            <span className="mt-1 block text-xs text-muted-foreground">
              {goalDone ? "¡Meta cumplida! Mañana vuelve por tu racha." : `${dailyGoal - todayCount} ${dailyGoal - todayCount === 1 ? "misión más" : "misiones más"} para cumplirla`}
            </span>
          </span>
        </Link>
      </div>

      <Sheet open={checkinOpen} onOpenChange={setCheckinOpen}>
        <SheetContent side="bottom" className="max-h-[90vh] overflow-y-auto rounded-t-3xl px-4 pb-6 pt-12">
          <SheetTitle className="sr-only">Check-in de hoy</SheetTitle>
          <SheetDescription className="sr-only">Cuatro preguntas rápidas y tus horas de sueño.</SheetDescription>
          <CheckinCard
            today={null}
            pending={checkin.isPending}
            onSubmit={(v) => { checkin.mutate(v); setCheckinOpen(false); }}
          />
        </SheetContent>
      </Sheet>
    </section>
  );
}
