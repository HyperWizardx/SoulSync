import { useEffect, useRef, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { m } from "motion/react";
import type { CheckinRecord } from "@/domain/wellbeing/types";

const SCALES = [
  { key: "mood" as const, label: "¿Cómo está tu ánimo hoy?", low: "Muy bajo", high: "Muy bien" },
  { key: "stress" as const, label: "¿Cuánto estrés sientes?", low: "Nada", high: "Muchísimo" },
  { key: "energy" as const, label: "¿Cuánta energía tienes?", low: "Ninguna", high: "Mucha" },
  { key: "social" as const, label: "¿Cuánta conexión sientes con otras personas?", low: "Ninguna", high: "Mucha" },
];

interface Props {
  today: CheckinRecord | null;
  pending: boolean;
  onSubmit: (v: { mood: number; stress: number; energy: number; social: number; sleepHours: number | null; localHour: number; responseSeconds: number }) => void;
}

export function CheckinCard({ today, pending, onSubmit }: Props) {
  const [values, setValues] = useState({
    mood: today?.mood ?? 3,
    stress: today?.stress ?? 3,
    energy: today?.energy ?? 3,
    social: today?.social ?? 3,
  });
  const [sleep, setSleep] = useState<string>(today?.sleepHours != null ? String(today.sleepHours) : "");
  const [open, setOpen] = useState(!today);
  const [step, setStep] = useState(0);
  // Variable pasiva: momento en que se abre el formulario para medir la latencia.
  const openedAt = useRef<number>(0);
  useEffect(() => {
    if (open) openedAt.current = Date.now();
  }, [open]);

  if (today && !open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="flex w-full min-h-11 items-center gap-3 rounded-2xl border border-soul-teal/30 bg-soul-teal/5 p-4 text-left transition-all active:scale-[0.98]"
      >
        <CheckCircle2 className="h-5 w-5 text-soul-teal" aria-hidden="true" />
        <div className="flex-1">
          <p className="text-sm font-semibold text-foreground">¡Check-in de hoy listo!</p>
          <p className="text-xs text-muted-foreground">Toca si quieres ajustarlo</p>
        </div>
      </button>
    );
  }

  // Una pregunta por pantalla: al elegir una respuesta se pasa a la siguiente; la última pide el sueño (opcional).
  const scale = SCALES[step];
  const total = SCALES.length + 1;
  const answer = (n: number) => {
    setValues((v) => ({ ...v, [scale.key]: n }));
    setStep((s) => s + 1);
  };

  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-cinzel font-semibold text-foreground">Check-in de hoy</h2>
        {/* Puntos de avance: hechos, actual y pendientes. */}
        <div className="flex gap-1.5" role="img" aria-label={`Pregunta ${step + 1} de ${total}`}>
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className={`h-2 rounded-full transition-all duration-300 ${i === step ? "w-5 bg-primary" : i < step ? "w-2 bg-primary/60" : "w-2 bg-secondary"}`} />
          ))}
        </div>
      </div>

      {scale ? (
        <div className="mt-4">
          <m.p key={step} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.18 }} aria-live="polite" className="text-base font-semibold text-foreground">
            {scale.label}
          </m.p>
          <div className="mt-3 flex gap-2" role="group" aria-label={scale.label}>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                aria-label={`${scale.label} — ${n} de 5`}
                aria-pressed={values[scale.key] === n}
                onClick={() => answer(n)}
                className={`h-14 flex-1 rounded-xl border text-lg font-bold transition-all active:scale-95 ${
                  values[scale.key] === n
                    ? "border-primary bg-primary/15 text-primary"
                    : "border-border bg-secondary/40 text-muted-foreground hover:border-primary/50"
                }`}
              >
                {n}
              </button>
            ))}
          </div>
          <div className="mt-1.5 flex justify-between text-xs text-muted-foreground">
            <span>{scale.low}</span>
            <span>{scale.high}</span>
          </div>
        </div>
      ) : (
        <div className="mt-4">
          <m.label initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.18 }} htmlFor="sleep-hours" className="block text-base font-semibold text-foreground">
            ¿Cuántas horas dormiste anoche? <span className="text-xs font-normal text-muted-foreground">(opcional)</span>
          </m.label>
          <input
            id="sleep-hours"
            type="number"
            inputMode="decimal"
            min={0}
            max={24}
            step={0.5}
            value={sleep}
            onChange={(e) => setSleep(e.target.value)}
            placeholder="Ej. 7"
            className="mt-3 h-12 w-full rounded-xl border border-border bg-secondary/40 px-3 text-base text-foreground outline-none focus:border-primary"
          />
        </div>
      )}

      <div className="mt-4 flex gap-2">
        {step > 0 && (
          <button onClick={() => setStep((s) => s - 1)} className="min-h-11 rounded-xl border border-border px-4 text-sm font-semibold text-muted-foreground transition-transform active:scale-95">
            Atrás
          </button>
        )}
        {scale ? (
          // Para conservar la respuesta marcada (por defecto 3, o la de hoy al ajustarlo).
          <button onClick={() => setStep((s) => s + 1)} className="min-h-11 flex-1 rounded-xl border border-primary/40 text-sm font-semibold text-primary transition-transform active:scale-95">
            Siguiente
          </button>
        ) : (
          <button
            disabled={pending}
            onClick={() => {
              const parsed = sleep.trim() === "" ? null : Number(sleep);
              const sleepHours = parsed !== null && Number.isFinite(parsed) && parsed >= 0 && parsed <= 24 ? parsed : null;
              const responseSeconds = Math.min(3600, Math.max(0, Math.round((Date.now() - openedAt.current) / 1000)));
              onSubmit({ ...values, sleepHours, localHour: new Date().getHours(), responseSeconds });
              setOpen(false);
              setStep(0);
            }}
            className="min-h-11 flex-1 rounded-xl bg-primary text-sm font-semibold text-primary-foreground transition-transform active:scale-95 disabled:opacity-50"
          >
            {pending ? "Guardando…" : "Guardar mi check-in"}
          </button>
        )}
      </div>
    </div>
  );
}
