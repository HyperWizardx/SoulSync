import { CheckCircle2 } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Brain, ChevronRight, Heart, Shield, Zap } from "lucide-react";
import type { CheckinRecord, WellbeingPrediction } from "@/domain/wellbeing/types";
import { COMPASS_MOTTO, RISK_COPY } from "@/domain/wellbeing/copy";
import { TREND_COPY } from "@/domain/wellbeing/trend";
import { getMissionById, primaryStatOf } from "@/domain/gamification/missionsData";
import { deriveUserMetrics, type MetricKey } from "@/domain/wellbeing/metrics";
import { checkinsLast14 } from "@/domain/wellbeing/features";
import { MIN_CHECKINS } from "@/domain/wellbeing/baselineLogistic";
import { localToday } from "@/presentation/hooks/useActivity";
import { CalibrationRunes } from "@/presentation/components/wellbeing/CalibrationRunes";

// Fecha amable para la bitácora: "Hoy", "Ayer" o "lun 3 nov".
function friendlyDate(dateString: string) {
  const d = new Date(dateString);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86_400_000);
  if (d.toDateString() === today.toDateString()) return "Hoy";
  if (d.toDateString() === yesterday.toDateString()) return "Ayer";
  return d.toLocaleDateString("es-CO", { weekday: "short", day: "numeric", month: "short" });
}

const STATS: { key: MetricKey; label: string; icon: typeof Heart }[] = [
  { key: "bienestar", label: "Bienestar", icon: Heart },
  { key: "resiliencia", label: "Resiliencia", icon: Shield },
  { key: "energia", label: "Energía", icon: Zap },
  { key: "claridad", label: "Claridad", icon: Brain },
];

interface Props {
  missionHistory: { id: string; title: string; date: string; xp: number }[];
  checkins: CheckinRecord[];
  streak: number;
  dailyGoal: number;
  isLoading: boolean;
  consentAccepted: boolean;
  prediction: WellbeingPrediction | null;
}

export function IntegratedStatus({
  missionHistory,
  checkins,
  streak,
  dailyGoal,
  isLoading,
  consentAccepted,
  prediction,
}: Props) {
  if (isLoading)
    return (
      <div className="space-y-3" aria-busy="true">
        <div className="h-20 animate-pulse rounded-2xl bg-card" />
        <div className="h-40 animate-pulse rounded-2xl bg-card" />
      </div>
    );

  const level = prediction?.riskLevel ?? "insuficiente";
  const copy = RISK_COPY[level];
  const metrics = deriveUserMetrics({ missionHistory, checkins, streak, dailyGoal });
  const calibration = checkinsLast14(checkins, localToday());

  return (
    <div className="space-y-3">
      {!consentAccepted ? (
        <Link to="/ai" className="flex items-center gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-4">
          <Brain className="h-5 w-5 text-primary" aria-hidden="true" />
          <div className="flex-1">
            <p className="text-sm font-semibold">Activa tu brújula de bienestar</p>
            <p className="text-xs text-muted-foreground">Te orienta en tu viaje y hace crecer tu mundo</p>
          </div>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      ) : (
        <Link to="/ai" className="block rounded-2xl border border-primary/30 bg-primary/5 p-4">
          <div className="flex items-center gap-2">
            <Brain className="h-4 w-4 text-primary" aria-hidden="true" />
            <span className="font-semibold">{copy.title}</span>
            <ChevronRight className="ml-auto h-4 w-4" aria-hidden="true" />
          </div>
          {level === "insuficiente" && calibration < MIN_CHECKINS ? (
            <div className="mt-3"><CalibrationRunes count={calibration} /></div>
          ) : prediction && <p className="mt-2 text-xs text-muted-foreground">{TREND_COPY[prediction.trend].label}</p>}
          <p className="mt-2 text-xs italic text-muted-foreground">{COMPASS_MOTTO}</p>
        </Link>
      )}

      <div className="grid grid-cols-2 gap-3">
        {STATS.map(({ key, label, icon: Icon }) => {
          const m = metrics[key];
          return (
            <div key={key} className="rounded-xl border border-border bg-card p-3">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Icon className="h-4 w-4 text-primary" aria-hidden="true" />
                {label}
              </div>
              {m.value === null ? (
                <>
                  <p className="mt-1 text-sm font-semibold text-muted-foreground">Por descubrir</p>
                  <Link to="/missions" className="mt-2 inline-block text-xs font-semibold text-primary">
                    Completa una misión →
                  </Link>
                </>
              ) : (
                <>
                  <p className="mt-1 text-2xl font-bold">{m.value}%</p>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-secondary">
                    <div className="h-full rounded-full bg-primary transition-all duration-700" style={{ width: `${m.value}%` }} />
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{m.source}</p>
                </>
              )}
            </div>
          );
        })}
      </div>

      <div>
        <div className="flex items-center justify-between">
          <h2 className="ornament-title flex-1 pr-3 font-cinzel font-semibold">Bitácora reciente</h2>
          <Link to="/missions" className="text-xs text-primary">
            Ir a misiones →
          </Link>
        </div>
        <div className="mt-3 space-y-2">
          {missionHistory.length === 0 ? (
            <p className="rounded-xl border border-border bg-card p-3 text-xs text-muted-foreground">
              Tu bitácora está en blanco. Completa tu primera misión y empieza a escribir tu historia.
            </p>
          ) : (
            missionHistory.slice(0, 3).map((h, i) => {
              const stat = primaryStatOf(getMissionById(h.id));
              return (
                <div key={`${h.id}-${i}`} className="flex items-center gap-3 rounded-xl border border-border bg-card p-3">
                  <CheckCircle2 aria-hidden="true" className="h-4 w-4 text-soul-teal" />
                  <div className="flex-1">
                    <p className="text-sm font-medium">{h.title}</p>
                    <p className="text-xs text-muted-foreground">{friendlyDate(h.date)}</p>
                  </div>
                  {stat && <span className="text-xs text-muted-foreground">{STATS.find((x) => x.key === stat)?.label ?? stat}</span>}
                  <span className="text-xs font-bold text-soul-gold">+{h.xp} XP</span>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
