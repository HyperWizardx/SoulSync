/** Adaptador de lectura del panel: consultas autenticadas y traducción de datos persistidos. */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { DATASET_COLUMNS, type AdminRepository } from '@/domain/research/ports';
import type { CheckinRecord } from '@/domain/wellbeing/types';
import { activateCompassVersion, fetchAll, loadActiveCompassParams, saveCompassVersion } from './modelRegistry';
import { canPsychologyReadResponse, toResponseRecords } from '@/domain/gamification/missionResponses';
import { responseConsent } from './missionResponseRepository';
import { withoutStaff } from '@/domain/research/staff';

// El cliente privilegiado se suministra desde el handler y solo se solicita tras comprobar el rol.
// `reader` lee los datos de estudiantes de listas, métricas, entrenamiento y exportación: la sesión del
// usuario (RLS) para psicología, o el cliente del servidor para investigación (ver admin.functions).
export function buildAdminDeps(supabase: SupabaseClient<Database>, getIdentityClient: () => Promise<SupabaseClient<Database>>, reader: SupabaseClient<Database> = supabase) {
  // Cuentas con rol (psicología o investigación): no son estudiantes ni participantes del estudio.
  // Se leen con el cliente del servidor porque cada sesión solo ve sus propios roles.
  const staffIds = async () => {
    const { data, error } = await (await getIdentityClient()).from('user_roles').select('user_id');
    if (error) throw new Error('No se pudo consultar el equipo.');
    return new Set((data ?? []).map((r) => r.user_id));
  };
  const repository: AdminRepository = {
    async readAccess(userId) {
      const [p, i] = await Promise.all([
        supabase.rpc('has_role', { _user_id: userId, _role: 'psicologo' }),
        supabase.rpc('has_role', { _user_id: userId, _role: 'investigador' }),
      ]);
      if (p.error || i.error) throw new Error('No se pudieron verificar los permisos de administración.');
      const psicologo = Boolean(p.data);
      const investigador = Boolean(i.data);
      return { psicologo, investigador, isAdmin: psicologo || investigador };
    },
    async loadDecisionContext(since) {
      const [cal, preds, fups] = await Promise.all([
        supabase.from('academic_calendar').select('id, label, start_date, end_date, kind').order('start_date', { ascending: false }),
        reader.from('wellbeing_predictions').select('user_id, risk_level, generated_at').gte('generated_at', `${since}T00:00:00Z`),
        reader.from('follow_ups').select('student_id, created_at'),
      ]);
      return {
        calendar: (cal.data ?? []).map((c) => ({ id: c.id, label: c.label, start: String(c.start_date), end: String(c.end_date), kind: c.kind })),
        predictions: (preds.data ?? []).map((p) => ({ user_id: p.user_id, risk_level: String(p.risk_level), generated_at: String(p.generated_at) })),
        followUps: fups.data ?? [],
      };
    },
    async loadFollowUps(studentId) {
      const { data } = await supabase.from('follow_ups').select('id, student_id, note, created_at').eq('student_id', studentId).order('created_at', { ascending: false }).limit(20);
      return (data ?? []).map((f) => ({ id: f.id, studentId: f.student_id, note: f.note, createdAt: f.created_at }));
    },
    async addFollowUp(psychologistId, studentId, note) {
      const { error } = await supabase.from('follow_ups').insert({ psychologist_id: psychologistId, student_id: studentId, note });
      if (error) throw new Error('No se pudo registrar el seguimiento.');
    },
    async addCalendarPeriod(userId, period) {
      const { error } = await supabase.from('academic_calendar').insert({ created_by: userId, label: period.label, start_date: period.start, end_date: period.end, kind: period.kind });
      if (error) throw new Error('No se pudo guardar el periodo académico.');
    },
    async removeCalendarPeriod(id) {
      const { error } = await supabase.from('academic_calendar').delete().eq('id', id);
      if (error) throw new Error('No se pudo eliminar el periodo.');
    },
    async loadStudents(withEmails, since, missionsSince, scalesSince) {
  const [staff, profiles, consents, checkins, missions, tasks, scales] = await Promise.all([
    staffIds(),
    fetchAll((a, b) => reader.from("profiles").select("user_id, name, level, streak, archetype, daily_goal, last_mission_date").order("user_id").range(a, b)),
    fetchAll((a, b) => reader.from("research_consent").select("user_id, consent_version, revoked_at, accepted_at").order("accepted_at", { ascending: false }).range(a, b)),
    fetchAll((a, b) => reader.from("wellbeing_checkins").select("user_id, checkin_date, mood, stress, energy, social, sleep_hours, checkin_local_hour, response_seconds").gte("checkin_date", since).order("checkin_date").order("user_id").range(a, b)),
    fetchAll((a, b) => reader.from("mission_completions").select("user_id, completed_date, completed_at").gte("completed_date", missionsSince).order("completed_at").range(a, b)),
    fetchAll((a, b) => reader.from("task_events").select("user_id, occurred_date, mission_id, status, category, duration_seconds").gte("occurred_date", since).order("occurred_date").order("user_id").range(a, b)),
    fetchAll((a, b) => reader.from("wellbeing_scales").select("user_id, scale_code, raw_score, max_score, answered_at").gte("answered_at", `${scalesSince}T00:00:00Z`).order("answered_at", { ascending: false }).range(a, b)),
  ]);

  const emails = new Map<string, string>();
  if (withEmails) {
    const supabaseAdmin = await getIdentityClient();
    const { data } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    for (const u of data?.users ?? []) if (u.email) emails.set(u.id, u.email);
  }


      return withoutStaff({ profiles, consents, checkins, missions, tasks, scales: scales.map((s) => ({ ...s, raw_score: Number(s.raw_score), max_score: Number(s.max_score), answered_at: String(s.answered_at) })), emails }, staff);
    },
    async loadDetail(uid, since30) {
    // Defensa adicional a RLS: el permiso actual, no el de la fecha de la misión.
    const consent = await responseConsent(supabase, uid);
    const [checkinRes, predRes, missionRes, taskRes, timelineRes, scaleRes, worldRes, statRes, attrRes, responseRes] =
      await Promise.all([
        supabase.from("wellbeing_checkins").select("checkin_date, mood, stress, energy, social, sleep_hours, checkin_local_hour, response_seconds").eq("user_id", uid).gte("checkin_date", since30).order("checkin_date", { ascending: true }),
        supabase.from("wellbeing_predictions").select("generated_at, risk_level, trend, score, coverage").eq("user_id", uid).order("generated_at", { ascending: false }).limit(30),
        supabase.from("mission_completions").select("title, completed_at, xp_earned, is_ar, category").eq("user_id", uid).order("completed_at", { ascending: false }).limit(40),
        supabase.from("task_events").select("status, category").eq("user_id", uid).gte("occurred_date", since30),
        supabase.from("timeline_events").select("id, kind, title, detail, occurred_at").eq("user_id", uid).order("occurred_at", { ascending: false }).limit(40),
        supabase.from("wellbeing_scales").select("scale_code, raw_score, max_score, answered_at").eq("user_id", uid).order("answered_at", { ascending: false }).limit(10),
        supabase.from("world_state").select("vitality, harmony, zones_unlocked, season").eq("user_id", uid).maybeSingle(),
        supabase.from("user_stats").select("bienestar, resiliencia, energia, claridad").eq("user_id", uid).maybeSingle(),
        supabase.from("user_attributes").select("*").eq("user_id", uid).maybeSingle(),
        // RLS: solo el rol de psicología (o el propio estudiante) puede leerlas.
        supabase.from("mission_responses").select("id, mission_id, mission_title, category, created_at, shared_writing, payload").eq("user_id", uid).order("created_at", { ascending: false }).limit(60),
      ]);

    const checkins: CheckinRecord[] = (checkinRes.data ?? []).map((c) => ({
      date: c.checkin_date,
      mood: c.mood,
      stress: c.stress,
      energy: c.energy,
      social: c.social,
      sleepHours: c.sleep_hours === null ? null : Number(c.sleep_hours),
      localHour: c.checkin_local_hour ?? null,
      responseSeconds: c.response_seconds ?? null,
    }));

    const { user_id: _omit, updated_at: _omit2, ...attrs } = (attrRes.data ?? {}) as Record<string, unknown>;

    return {
      checkins,
      predictions: (predRes.data ?? []).map((p) => ({
        generatedAt: p.generated_at,
        riskLevel: p.risk_level,
        trend: p.trend,
        score: p.score === null ? null : Number(p.score),
        coverage: Number(p.coverage ?? 0),
      })),
      missions: (missionRes.data ?? []).map((m) => ({
        title: m.title,
        completedAt: m.completed_at,
        xp: m.xp_earned,
        isAr: m.is_ar,
        category: m.category,
      })),
      tasks: taskRes.data ?? [],
      timeline: (timelineRes.data ?? []).map((t) => ({
        id: t.id,
        kind: t.kind,
        title: t.title,
        detail: t.detail,
        occurredAt: t.occurred_at,
      })),
      scales: (scaleRes.data ?? []).map((s) => ({
        code: s.scale_code,
        raw: Number(s.raw_score),
        max: Number(s.max_score),
        answeredAt: s.answered_at,
      })),
      world: worldRes.data
        ? {
            vitality: worldRes.data.vitality,
            harmony: worldRes.data.harmony,
            zonesUnlocked: worldRes.data.zones_unlocked,
            season: worldRes.data.season,
          }
        : null,
      stats: statRes.data ?? null,
      attributes: Object.keys(attrs).length ? (attrs as Record<string, number>) : null,
      responses: toResponseRecords((responseRes.data ?? []).filter((r) => {
        const kind = r.payload && typeof r.payload === 'object' && !Array.isArray(r.payload) ? r.payload['kind'] : null;
        return canPsychologyReadResponse(kind, r.shared_writing, consent);
      })),
    };
  },

    async loadConsents() {
      const [staff, { data, error }] = await Promise.all([staffIds(), reader.from('research_consent').select('user_id, consent_version, revoked_at, accepted_at').order('accepted_at', { ascending: false })]);
      if (error) throw new Error('No se pudo consultar el consentimiento.');
      return (data ?? []).filter((c) => !staff.has(c.user_id));
    },
    async loadDataset(dataset, ids) {
      const tables = { checkins: 'wellbeing_checkins', task_events: 'task_events', missions: 'mission_completions', predictions: 'wellbeing_predictions', scales: 'wellbeing_scales' } as const;
      const rows = await fetchAll((a, b) => reader.from(tables[dataset]).select(DATASET_COLUMNS[dataset]).in('user_id', ids).order('id').range(a, b) as unknown as PromiseLike<{ data: Record<string, unknown>[] | null; error: unknown }>);
      return rows;
    },
    loadActiveCompass: () => loadActiveCompassParams(supabase),
    async loadTrainingSnapshot(since) {
      const [staff, profiles, consents, checkins, missions, tasks, scales, participants] = await Promise.all([
        staffIds(),
        fetchAll((a, b) => reader.from('profiles').select('user_id, archetype, daily_goal').order('user_id').range(a, b)),
        fetchAll((a, b) => reader.from('research_consent').select('user_id, consent_version, revoked_at, accepted_at').order('accepted_at', { ascending: false }).range(a, b)),
        fetchAll((a, b) => reader.from('wellbeing_checkins').select('user_id, checkin_date, mood, stress, energy, social, sleep_hours, checkin_local_hour, response_seconds').gte('checkin_date', since).order('checkin_date').order('user_id').range(a, b)),
        fetchAll((a, b) => reader.from('mission_completions').select('user_id, completed_date').gte('completed_date', since).order('completed_date').order('user_id').range(a, b)),
        fetchAll((a, b) => reader.from('task_events').select('user_id, occurred_date, mission_id, status, category, duration_seconds').gte('occurred_date', since).order('occurred_date').order('user_id').range(a, b)),
        fetchAll((a, b) => reader.from('wellbeing_scales').select('user_id, scale_code, raw_score, max_score, answered_at').gte('answered_at', `${since}T00:00:00Z`).order('answered_at').range(a, b)),
        // Solo la usan casos de uso del rol de investigación (psicología nunca la ve).
        fetchAll((a, b) => reader.from('participant_profile').select('user_id, age_band, gender, semester_band').order('user_id').range(a, b)),
      ]);
      return withoutStaff({
        profiles, consents, checkins, missions, tasks, participants,
        scales: scales.map((s) => ({ ...s, raw_score: Number(s.raw_score), max_score: Number(s.max_score), answered_at: String(s.answered_at) })),
      }, staff);
    },
    async loadCompassVersions() {
      const { data } = await supabase.from('model_versions').select('version, description, active, created_at, metrics, params').eq('kind', 'brujula').order('created_at', { ascending: false }).limit(20);
      return (data ?? []).map((m) => ({ version: m.version, description: m.description, active: m.active, createdAt: m.created_at, metrics: m.metrics, params: m.params }));
    },
    saveCompass: (v) => saveCompassVersion(supabase, v),
    activateCompass: (version) => activateCompassVersion(supabase, version),
  };
  return { repository, now: () => new Date() };
}
