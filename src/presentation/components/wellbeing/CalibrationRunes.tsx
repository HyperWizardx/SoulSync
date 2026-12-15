// Calibración de la brújula como tres runas: cada check-in de los últimos 14 días enciende una,
// y con las tres encendidas la brújula empieza a orientar (MIN_CHECKINS).
import { MIN_CHECKINS } from "@/domain/wellbeing/baselineLogistic";

// Trazos sencillos de tres runas (Fehu, Raidho, Othala) en un lienzo de 24 × 24.
const RUNES = ["M9 4v16M9 9l6-3M9 14l6-3", "M9 4v16M9 4l5 4-5 4 6 8", "M12 4l5 6-5 6-5-6zM7 20l5-4 5 4"];

export function CalibrationRunes({ count }: { count: number }) {
  const lit = Math.min(count, MIN_CHECKINS);
  const left = MIN_CHECKINS - lit;
  return (
    <div className="flex items-center gap-3">
      <div className="flex gap-1.5" role="img" aria-label={`${lit} de ${MIN_CHECKINS} runas encendidas`}>
        {RUNES.slice(0, MIN_CHECKINS).map((d, i) => (
          <svg
            key={d}
            viewBox="0 0 24 24"
            aria-hidden
            className={`h-9 w-9 rounded-full border p-1.5 transition-all duration-700 ${i < lit ? "border-soul-gold/60 bg-soul-gold/15 text-soul-gold drop-shadow-[0_0_6px_var(--soul-gold)]" : "border-border bg-secondary/40 text-muted-foreground/50"}`}
          >
            <path d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        {left === 0 ? "¡Runas encendidas! Tu brújula ya puede orientarte." : `Cada check-in enciende una runa: ${left === 1 ? "te falta 1" : `te faltan ${left}`} para despertar tu brújula.`}
      </p>
    </div>
  );
}
