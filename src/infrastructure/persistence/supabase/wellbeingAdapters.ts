/**
 * Adaptadores de Lovable Cloud para los puertos del contexto Bienestar — capa de Infraestructura.
 * Implementan las interfaces del dominio; sustituibles sin tocar casos de uso (principio L).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { CONSENT_VERSION } from "@/domain/wellbeing/types";
import { dayOf } from "@/domain/gamification/progression";
import { gameWriter } from "./gameWriter";
import type { ConsentRepository, WellbeingEventRepository, WellbeingReader } from "@/domain/wellbeing/ports";
import type { WellbeingDeps } from "@/application/wellbeing/useCases";
import { addTimelineEvent, hasActiveConsent, loadWellbeing, todayISO, type WellbeingPayload } from "./wellbeingRepository";

type Db = SupabaseClient<Database>;

/** Consentimiento persistido en `research_consent`. */
export const supabaseConsentRepository = (db: Db): ConsentRepository => ({
  hasActiveConsent: (userId) => hasActiveConsent(db, userId),
  async accept(userId, wearablesOptIn, shareWriting) {
    await db.from("research_consent").insert({ user_id: userId, consent_version: CONSENT_VERSION, wearables_opt_in: wearablesOptIn, share_writing: shareWriting });
  },
  async setShareWriting(userId, share) {
    const { error } = await db.from("research_consent").update({ share_writing: share }).eq("user_id", userId).is("revoked_at", null);
    if (error) throw new Error("No se pudo actualizar tu preferencia.");
  },
  async revokeAndPurge(userId) {
    await db.from("research_consent").update({ revoked_at: new Date().toISOString() }).eq("user_id", userId).is("revoked_at", null);
    // Minimización de datos: se elimina todo lo recogido por el módulo.
    for (const t of ["wellbeing_predictions", "wellbeing_checkins", "wellbeing_scales", "timeline_events", "task_events", "activity_logs", "recommendation_log", "participant_profile", "mission_responses"] as const) {
      await db.from(t).delete().eq("user_id", userId);
    }
  },
});

/**
 * Serie temporal: check-ins, eventos de tarea e historia unificada. Las escribe solo el servidor
 * (gameWriter, migración 0012): el navegador no puede inventar check-ins ni escalas con fechas pasadas.
 */
export const supabaseWellbeingEventRepository = (db: Db): WellbeingEventRepository => ({
  async upsertCheckin(userId, date, i) {
    const { error } = await (await gameWriter(db)).from("wellbeing_checkins").upsert(
      { user_id: userId, checkin_date: date, mood: i.mood, stress: i.stress, energy: i.energy, social: i.social, sleep_hours: i.sleepHours ?? null, checkin_local_hour: i.localHour ?? null, response_seconds: i.responseSeconds ?? null },
      { onConflict: "user_id,checkin_date" },
    );
    if (error) throw new Error("No se pudo guardar tu check-in. Intenta de nuevo.");
  },
  async insertTaskEvent(userId, date, i) {
    const { error } = await (await gameWriter(db)).from("task_events").insert({
      user_id: userId, mission_id: i.missionId, title: i.title, category: i.category,
      status: i.status, duration_seconds: i.durationSeconds, is_ar: i.isAR, occurred_date: date,
    });
    if (error) throw new Error("No se pudo registrar la misión en tu bienestar.");
  },
  addTimeline: (userId, entry) => addTimelineEvent(db, userId, entry),
  async lastScaleAt(userId, code) {
    const { data } = await db.from("wellbeing_scales").select("answered_at").eq("user_id", userId).eq("scale_code", code)
      .order("answered_at", { ascending: false }).limit(1).maybeSingle();
    return data ? dayOf(String(data.answered_at)) : null;
  },
  async insertScale(userId, code, raw, max) {
    const { error } = await (await gameWriter(db)).from("wellbeing_scales").insert({ user_id: userId, scale_code: code, raw_score: raw, max_score: max });
    if (error) throw new Error("No se pudo guardar tu pergamino del bienestar.");
  },
});

/** Lector del estado agregado (ejecuta la inferencia del dominio). */
export const supabaseWellbeingReader = (db: Db): WellbeingReader<WellbeingPayload> => ({
  load: (userId) => loadWellbeing(db, userId),
});

/** Composición de dependencias (composition root) para los casos de uso. */
export const buildWellbeingDeps = (db: Db): WellbeingDeps<WellbeingPayload> => ({
  consent: supabaseConsentRepository(db),
  events: supabaseWellbeingEventRepository(db),
  reader: supabaseWellbeingReader(db),
  today: todayISO,
});
