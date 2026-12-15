// Tarjeta de la brújula: nivel, índice orientativo y el "¿Por qué?" interactivo de cada factor.
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, ChevronDown, HelpCircle, LifeBuoy, Sparkles } from "lucide-react";
import type { FactorExplanation, WellbeingPrediction } from "@/domain/wellbeing/types";
import { COMPASS_MOTTO, RECOMMENDATIONS, RISK_COPY, SAFETY_MESSAGE } from "@/domain/wellbeing/copy";
import { FACTOR_MISSION } from "@/domain/wellbeing/factorActions";
import { getMissionById } from "@/domain/gamification/missionsData";
import { SupportSheet } from "@/presentation/components/wellbeing/SupportSheet";
import { CalibrationRunes } from "@/presentation/components/wellbeing/CalibrationRunes";
import { MIN_CHECKINS } from "@/domain/wellbeing/baselineLogistic";

const TONE: Record<string, { border: string; bg: string; text: string }> = {
  teal: { border: "border-soul-teal/40", bg: "bg-soul-teal/5", text: "text-soul-teal" },
  gold: { border: "border-soul-gold/40", bg: "bg-soul-gold/5", text: "text-soul-gold" },
  destructive: { border: "border-destructive/40", bg: "bg-destructive/5", text: "text-destructive" },
  muted: { border: "border-border", bg: "bg-card", text: "text-muted-foreground" },
};

// calibration: check-ins de los últimos 14 días; mientras falten, la calibración se muestra como runas.
export function RiskCard({ prediction, calibration }: { prediction: WellbeingPrediction; calibration: number }) {
  const copy = RISK_COPY[prediction.riskLevel];
  const tone = TONE[copy.tone] ?? TONE.muted;
  const topFactors = prediction.explanation.filter((f) => f.value > 0).slice(0, 4);
  const showRunes = prediction.riskLevel === "insuficiente" && calibration < MIN_CHECKINS;

  return (
    <div className="space-y-3">
      <div className={`rounded-2xl border ${tone.border} ${tone.bg} p-4`}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className={`font-cinzel font-bold ${tone.text}`}>{copy.title}</p>
            {/* Con runas, ellas ya dicen qué falta. */}
            {!showRunes && <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{copy.body}</p>}
          </div>
          {prediction.score !== null && (
            <div className="shrink-0 text-right">
              <p className={`text-2xl font-bold ${tone.text}`}>{Math.round(prediction.score * 100)}%</p>
              <p className="text-xs text-muted-foreground">índice orientativo</p>
            </div>
          )}
        </div>

        {showRunes ? (
          <div className="mt-3"><CalibrationRunes count={calibration} /></div>
        ) : prediction.insufficientReason && (
          <p className="mt-2 text-xs text-muted-foreground">{prediction.insufficientReason}</p>
        )}

        {prediction.score !== null && (
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
            <div
              className={`h-full rounded-full transition-all duration-700 ${
                prediction.riskLevel === "alto"
                  ? "bg-destructive"
                  : prediction.riskLevel === "moderado"
                    ? "bg-soul-gold"
                    : "bg-soul-teal"
              }`}
              style={{ width: `${Math.round(prediction.score * 100)}%` }}
            />
          </div>
        )}

        <p className="mt-3 text-xs italic text-muted-foreground">{COMPASS_MOTTO}</p>
      </div>

      {prediction.riskLevel === "alto" && (
        <div className="rounded-2xl border border-destructive/50 bg-destructive/10 p-4">
          <div className="flex items-start gap-2">
            <LifeBuoy className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-foreground">Pide acompañamiento</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{SAFETY_MESSAGE}</p>
            </div>
          </div>
        </div>
      )}

      {topFactors.length > 0 && <WhyPanel factors={topFactors} />}

      <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Brújula actualizada el {new Date(prediction.generatedAt).toLocaleString("es-CO", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
      </p>
    </div>
  );
}

/**
 * "¿Por qué?": cada factor que mueve la brújula se puede tocar para ver qué significa,
 * qué puedes hacer y una misión concreta para empezar hoy (o a quién acudir).
 */
function WhyPanel({ factors }: { factors: FactorExplanation[] }) {
  const [open, setOpen] = useState<string | null>(factors[0]?.key ?? null);
  const [support, setSupport] = useState(false);
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-center gap-2">
        <HelpCircle className="h-4 w-4 text-primary" aria-hidden="true" />
        <h3 className="font-cinzel font-semibold text-foreground">¿Por qué está así tu brújula?</h3>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">Toca cada factor para ver qué significa y qué puedes hacer hoy.</p>
      <ul className="mt-3 space-y-2">
        {factors.map((f) => {
          const expanded = open === f.key;
          const missionId = FACTOR_MISSION[f.key];
          const mission = missionId ? getMissionById(missionId) : undefined;
          return (
            <li key={f.key} className={`rounded-xl border transition-colors ${expanded ? "border-primary/40 bg-primary/5" : "border-border"}`}>
              <button
                onClick={() => setOpen(expanded ? null : f.key)}
                aria-expanded={expanded}
                className="flex min-h-11 w-full flex-col gap-1 px-3 py-2 text-left"
              >
                <span className="flex w-full items-center justify-between gap-2">
                  <span className="text-xs font-medium text-foreground">{f.label}</span>
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    {Math.round(f.contribution * 100)}%
                    <ChevronDown className={`h-3.5 w-3.5 transition-transform ${expanded ? "rotate-180" : ""}`} aria-hidden="true" />
                  </span>
                </span>
                <span className="block h-1.5 w-full overflow-hidden rounded-full bg-secondary" aria-hidden="true">
                  <span
                    className={`block h-full rounded-full ${f.direction === "riesgo" ? "bg-soul-gold" : "bg-soul-teal"}`}
                    style={{ width: `${Math.round(f.contribution * 100)}%` }}
                  />
                </span>
              </button>
              {expanded && (
                <div className="space-y-2 px-3 pb-3">
                  <p className="text-xs leading-relaxed text-muted-foreground">{f.description}</p>
                  <p className="flex gap-2 text-xs leading-relaxed text-foreground">
                    <Sparkles className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    <span>{RECOMMENDATIONS[f.key]}</span>
                  </p>
                  {mission ? (
                    <Link
                      to="/missions"
                      search={{ mission: mission.id }}
                      className="flex min-h-11 items-center justify-center rounded-xl border border-primary/40 bg-card text-xs font-semibold text-primary transition-transform active:scale-[0.98]"
                    >
                      Empezar: {mission.title} →
                    </Link>
                  ) : (
                    <button
                      onClick={() => setSupport(true)}
                      className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-destructive/40 text-xs font-semibold text-destructive"
                    >
                      <LifeBuoy className="h-4 w-4" aria-hidden="true" /> Ver a quién acudir
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">Ideas de autocuidado a partir de tus registros (no son indicaciones clínicas).</p>
      <SupportSheet open={support} onOpenChange={setSupport} />
    </div>
  );
}
