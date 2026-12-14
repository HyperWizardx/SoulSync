import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import { CONSENT_VERSION } from "@/domain/wellbeing/types";
import type {
  CheckinRecord,
  PredictionInput,
  TaskCategory,
  TaskEventRecord,
  TaskStatus,
  WellbeingPrediction,
} from "@/domain/wellbeing/types";
import { extractFeatures, serializeFeatures } from "@/domain/wellbeing/features";
import { isExamPeriod } from "@/domain/wellbeing/inference";
import { forecastMood, type MoodForecast } from "@/domain/wellbeing/forecast";
import { loadActiveCompassParams, loadActiveModel } from "./modelRegistry";
import { gameWriter } from "./gameWriter";
import { isUsableParams, type TrainedParams } from "@/domain/wellbeing/trainedLogistic";
import type { RiskLevel } from "@/domain/wellbeing/types";
import { deriveWorldState } from "@/domain/world/world";
import { WHO5_CODE } from "@/domain/wellbeing/who5";
import { RISK_COPY } from "@/domain/wellbeing/copy";
import { TREND_COPY } from "@/domain/wellbeing/trend";
import type { WorldState } from "@/domain/world/world";
import { computeAura, type AuraState } from "@/domain/gamification/aura";
import { dayOf, effectiveStreak, isoDay } from "@/domain/gamification/progression";
import { SELFCARE_CATEGORIES, daysBetween } from "@/domain/wellbeing/features";

export type ConsentState = {
  accepted: boolean;
  consentVersion: string | null;
  acceptedAt: string | null;
  wearablesOptIn: boolean;
  /** Autorizó que psicología lea lo que escribe en sus misiones. */
  shareWriting: boolean;
  currentVersion: string;
};

export type TimelineEntry = {
  id: string;
  kind: "checkin" | "task_completed" | "task_skipped" | "prediction_change" | "milestone" | "world_change";
  title: string;
  detail: string | null;
  occurredAt: string;
};

export type WellbeingPayload = {
  consent: ConsentState;
  todayCheckin: CheckinRecord | null;
  checkins: CheckinRecord[];
  prediction: WellbeingPrediction | null;
  world: WorldState | null;
  timeline: TimelineEntry[];
  /** Aura del avatar según el autocuidado de los últimos 7 días. */
  aura: AuraState;
  /** Última WHO-5 respondida (pergamino del bienestar), o null. */
  lastScale: { code: string; raw: number; max: number; answeredAt: string } | null;
  /** Última señal de un día anterior, para mostrar "qué cambió". */
  previous?: { riskLevel: RiskLevel; score: number | null; generatedAt: string } | null;
  /** Pronóstico de ánimo de los próximos registros (con al menos 7 check-ins en 3 semanas). */
  forecast?: MoodForecast | null;
  /** Pesos de la brújula entrenada activa (null = criterio experto): el "¿Y si…?" usa el mismo modelo. */
  compassParams?: TrainedParams | null;
};

/** Hoy en Colombia (ver isoDay). */
export const todayISO = () => isoDay(Date.now());

type Db = SupabaseClient<Database>;

/**
 * Comprueba el consentimiento sin lanzar: para rutas donde la telemetría
 * es un efecto secundario opcional (p. ej. completar/omitir una misión) y
 * no debe romper el flujo principal si el usuario no ha consentido.
 */
export async function hasActiveConsent(supabase: Db, userId: string): Promise<boolean> {
  const { data } = await supabase
    .from("research_consent")
    .select("consent_version, revoked_at")
    .eq("user_id", userId)
    .order("accepted_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return Boolean(data && !data.revoked_at && data.consent_version === CONSENT_VERSION);
}

/** Registro en la historia unificada. No almacena texto libre del usuario. */
export async function addTimelineEvent(
  supabase: Db,
  userId: string,
  entry: {
    kind: TimelineEntry["kind"];
    title: string;
    detail?: string | null;
    payload?: Record<string, unknown>;
  },
) {
  // Solo el servidor escribe la historia (migración 0012).
  await (await gameWriter(supabase)).from("timeline_events").insert({
    user_id: userId,
    kind: entry.kind,
    title: entry.title,
    detail: entry.detail ?? null,
    payload: (entry.payload ?? {}) as unknown as NonNullable<Json>,
  });
}

/**
 * Carga el estado del módulo de bienestar y ejecuta la inferencia.
 * Solo se llama desde server functions autenticadas.
 */
export async function loadWellbeing(supabase: Db, userId: string): Promise<WellbeingPayload> {
  const today = todayISO();
  const since = isoDay(Date.now(), -13);

  const [consentRes, checkinRes, profileRes, missionRes, scaleRes, taskRes, timelineRes] =
    await Promise.all([
      supabase
        .from("research_consent")
        .select("consent_version, accepted_at, revoked_at, wearables_opt_in, share_writing")
        .eq("user_id", userId)
        .order("accepted_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("wellbeing_checkins")
        .select("checkin_date, mood, stress, energy, social, sleep_hours, checkin_local_hour, response_seconds")
        .eq("user_id", userId)
        // 28 días: los 14 recientes alimentan las features y el resto la línea base personal.
        .gte("checkin_date", isoDay(Date.now(), -27))
        .order("checkin_date", { ascending: false }),
      supabase
        .from("profiles")
        .select("daily_goal, last_mission_date, streak, level")
        .eq("user_id", userId)
        .maybeSingle(),
      supabase
        .from("mission_completions")
        .select("completed_date, category")
        .eq("user_id", userId)
        .gte("completed_date", since),
      supabase
        .from("wellbeing_scales")
        .select("scale_code, raw_score, max_score, answered_at")
        .eq("user_id", userId)
        .order("answered_at", { ascending: false })
        .limit(5),
      supabase
        .from("task_events")
        .select("occurred_date, mission_id, status, category, duration_seconds")
        .eq("user_id", userId)
        .gte("occurred_date", since),
      supabase
        .from("timeline_events")
        .select("id, kind, title, detail, occurred_at")
        .eq("user_id", userId)
        .order("occurred_at", { ascending: false })
        .limit(40),
    ]);

  const consentRow = consentRes.data;
  const consent: ConsentState = {
    accepted: Boolean(consentRow && !consentRow.revoked_at && consentRow.consent_version === CONSENT_VERSION),
    consentVersion: consentRow?.consent_version ?? null,
    acceptedAt: consentRow?.accepted_at ?? null,
    wearablesOptIn: Boolean(consentRow?.wearables_opt_in),
    shareWriting: Boolean(consentRow?.share_writing),
    currentVersion: CONSENT_VERSION,
  };

  const checkins: CheckinRecord[] = (checkinRes.data ?? []).map((c) => ({
    date: c.checkin_date as string,
    mood: c.mood as number,
    stress: c.stress as number,
    energy: c.energy as number,
    social: c.social as number,
    sleepHours: c.sleep_hours === null ? null : Number(c.sleep_hours),
    localHour: c.checkin_local_hour ?? null,
    responseSeconds: c.response_seconds ?? null,
  }));

  const todayCheckin = checkins.find((c) => c.date === today) ?? null;

  const timeline: TimelineEntry[] = (timelineRes.data ?? []).map((t) => ({
    id: t.id as string,
    kind: t.kind as TimelineEntry["kind"],
    title: t.title as string,
    detail: (t.detail as string | null) ?? null,
    occurredAt: t.occurred_at as string,
  }));

  // Aura: días con check-in y días con misiones de autocuidado (últimos 7 días).
  const in7 = (d: string) => {
    const diff = daysBetween(d, today);
    return diff >= 0 && diff < 7;
  };
  const checkinDays = new Set(checkins.filter((c) => in7(c.date)).map((c) => c.date));
  const selfcareDays = new Set(
    (missionRes.data ?? [])
      .filter((m) => in7(m.completed_date as string) && SELFCARE_CATEGORIES.has(String(m.category ?? "")))
      .map((m) => m.completed_date as string),
  );
  const streak = effectiveStreak(profileRes.data?.streak ?? 0, profileRes.data?.last_mission_date ?? null, Date.now());
  const aura = computeAura(
    { checkinDays: checkinDays.size, selfcareDays: selfcareDays.size, streak },
    new Set([...checkinDays, ...selfcareDays]).size,
  );

  const who5Row = (scaleRes.data ?? []).find((s) => s.scale_code === WHO5_CODE);
  const lastScale = who5Row
    ? { code: WHO5_CODE, raw: Number(who5Row.raw_score), max: Number(who5Row.max_score), answeredAt: dayOf(String(who5Row.answered_at)) }
    : null;

  if (!consent.accepted) {
    return { consent, todayCheckin, checkins, prediction: null, world: null, timeline, aura, lastScale };
  }

  const missionsByDate: Record<string, number> = {};
  for (const m of missionRes.data ?? []) {
    const d = m.completed_date as string;
    missionsByDate[d] = (missionsByDate[d] ?? 0) + 1;
  }

  const taskEvents: TaskEventRecord[] = (taskRes.data ?? []).map((t) => ({
    date: t.occurred_date as string,
    missionId: t.mission_id as string,
    status: t.status as TaskStatus,
    category: t.category as TaskCategory,
    durationSeconds: Number(t.duration_seconds ?? 0),
  }));

  const dailyGoal = profileRes.data?.daily_goal ?? 3;

  const input: PredictionInput = {
    today,
    checkins,
    telemetry: {
      missionsByDate,
      dailyGoal,
      lastMissionDate: profileRes.data?.last_mission_date ?? null,
    },
    scales: (scaleRes.data ?? []).map((s) => ({
      code: s.scale_code as string,
      raw: Number(s.raw_score),
      max: Number(s.max_score),
      answeredAt: dayOf(String(s.answered_at)),
    })),
    taskEvents,
  };

  const featureSet = extractFeatures(input);
  // Una sola tanda de consultas (cada viaje a la base cuenta en el móvil): contexto de decisión
  // (niveles previos para la histéresis, calendario académico, brújula activa), bonus de objetos y último hito de aura.
  const [{ data: prevPreds }, { data: calendar }, model, { data: effectRows }, { data: lastAura }] = await Promise.all([
    supabase.from("wellbeing_predictions").select("risk_level, score, trend, generated_at").eq("user_id", userId)
      .order("generated_at", { ascending: false }).limit(5),
    // Solo el servidor consulta las fechas para la inferencia; no expone autores ni etiquetas.
    (await gameWriter(supabase)).from("academic_calendar").select("start_date, end_date"),
    // Brújula activa: la entrenada si el equipo de investigación activó una; si no, la experta.
    loadActiveModel(supabase),
    // Bonus activos de objetos de la tienda (afectan el Mundo de forma real).
    supabase.from("item_effects").select("effect, magnitude, uses_left, expires_at").eq("user_id", userId),
    aura.level > 0
      ? supabase.from("timeline_events").select("payload").eq("user_id", userId).eq("kind", "milestone")
        .like("title", "Aura%").order("occurred_at", { ascending: false }).limit(1).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  // Hito en la historia cuando el aura sube de nivel respecto al último registrado.
  const prevAuraLevel = Number((lastAura?.payload as { auraLevel?: number } | null)?.auraLevel ?? 0);
  if (aura.level > 0 && aura.level > prevAuraLevel) {
    const title = `Aura ${aura.name}`;
    await addTimelineEvent(supabase, userId, {
      kind: "milestone",
      title,
      detail: aura.message,
      payload: { auraLevel: aura.level },
    });
    timeline.unshift({ id: `local-aura-${aura.level}`, kind: "milestone", title, detail: aura.message, occurredAt: new Date().toISOString() });
  }
  const previousPreds = (prevPreds ?? []).filter((p) => dayOf(String(p.generated_at)) !== today);
  const prediction = model.predict(featureSet, {
    previousLevels: previousPreds.map((p) => p.risk_level as RiskLevel),
    examPeriod: isExamPeriod(today, (calendar ?? []).map((c) => ({ start: String(c.start_date), end: String(c.end_date) }))),
    checkins,
    today,
  });
  const previous = previousPreds[0]
    ? { riskLevel: previousPreds[0].risk_level as RiskLevel, score: previousPreds[0].score === null ? null : Number(previousPreds[0].score), generatedAt: String(previousPreds[0].generated_at) }
    : null;

  const tasksToday = missionsByDate[today] ?? 0;
  const tasksLast7 = Object.entries(missionsByDate).reduce((sum, [date, count]) => {
    const diff = daysBetween(date, today);
    return diff >= 0 && diff < 7 ? sum + count : sum;
  }, 0);

  let vitalityBonus = 0;
  let harmonyBonus = 0;
  for (const r of effectRows ?? []) {
    const expired = r.expires_at !== null && Date.parse(String(r.expires_at)) < Date.now();
    const spent = r.uses_left !== null && Number(r.uses_left) <= 0;
    if (expired || spent) continue;
    if (r.effect === "world_vitality") vitalityBonus += Number(r.magnitude);
    if (r.effect === "world_harmony") harmonyBonus += Number(r.magnitude);
  }

  const baseWorld = deriveWorldState({
    tasksToday,
    dailyGoal,
    tasksLast7,
    streak,
    level: profileRes.data?.level ?? 1,
    checkinToday: Boolean(todayCheckin),
    wellbeingIndex7: featureSet.wellbeingIndex7,
    trend: prediction.trend,
    riskLevel: prediction.riskLevel,
  });

  const world: WorldState = {
    ...baseWorld,
    vitality: Math.min(100, baseWorld.vitality + vitalityBonus),
    harmony: Math.min(100, baseWorld.harmony + harmonyBonus),
  };


  // El Mundo da logros (zonas abiertas): lo guarda solo el servidor.
  // Se guarda en paralelo con la predicción del día (no dependen entre sí); se espera antes de responder.
  const writer = await gameWriter(supabase);
  const worldSaved = Promise.resolve(writer.from("world_state").upsert(
    {
      user_id: userId,
      vitality: world.vitality,
      harmony: world.harmony,
      zones_unlocked: world.zonesUnlocked,
      tasks_today: world.tasksToday,
      season: world.season,
      recomputed_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  ));

  // Trazabilidad: se persiste como máximo una predicción por día y se registra
  // en la historia unificada cuando la señal o la tendencia cambian.
  if (prediction.riskLevel !== "insuficiente") {
    // La más reciente ya vino en prevPreds (mismo orden): sin otra consulta.
    const last = prevPreds?.[0] ?? null;
    const lastDay = last?.generated_at ? dayOf(String(last.generated_at)) : null;
    if (lastDay !== today) {
      await writer.from("wellbeing_predictions").insert({
        user_id: userId,
        model_version: prediction.modelVersion,
        feature_version: prediction.featureVersion,
        score: prediction.score,
        risk_level: prediction.riskLevel,
        coverage: prediction.coverage,
        trend: prediction.trend,
        trend_delta: prediction.trendDelta,
        features: serializeFeatures(featureSet) as unknown as NonNullable<Json>,
        explanation: prediction.explanation as unknown as NonNullable<Json>,
        consent_version: CONSENT_VERSION,
        generated_at: prediction.generatedAt,
      });

      const changed = last && (last.risk_level !== prediction.riskLevel || last.trend !== prediction.trend);
      if (changed) {
        const top = prediction.explanation.slice(0, 2).map((f) => f.label).join(" · ");
        await addTimelineEvent(supabase, userId, {
          kind: "prediction_change",
          title: `${RISK_COPY[prediction.riskLevel].title} · ${TREND_COPY[prediction.trend].label}`,
          detail: top ? `Lo que más influyó: ${top}` : null,
          payload: {
            riskLevel: prediction.riskLevel,
            previousRiskLevel: last?.risk_level ?? null,
            trend: prediction.trend,
            score: prediction.score,
            modelVersion: prediction.modelVersion,
            featureVersion: prediction.featureVersion,
          },
        });
        timeline.unshift({
          id: `local-${prediction.generatedAt}`,
          kind: "prediction_change",
          title: `${RISK_COPY[prediction.riskLevel].title} · ${TREND_COPY[prediction.trend].label}`,
          detail: top ? `Lo que más influyó: ${top}` : null,
          occurredAt: prediction.generatedAt,
        });
      }
    }
  }

  await worldSaved;

  // Caché de 60 s en modelRegistry: no añade una consulta por carga.
  const params = await loadActiveCompassParams(supabase);
  const compassParams = isUsableParams(params) ? params : null;
  return { consent, todayCheckin, checkins, prediction, world, timeline, aura, previous, lastScale, forecast: forecastMood(checkins, today), compassParams };
}
