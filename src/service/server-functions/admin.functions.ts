/** Servicio del panel: autentica, valida entradas y compone los casos de uso. */
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { buildAdminDeps } from '@/infrastructure/persistence/supabase/adminRepository';
import { gameWriter } from '@/infrastructure/persistence/supabase/gameWriter';
import { getAdminAccessUseCase, listStudentsUseCase, getPopulationMetricsUseCase, getStudentDetailUseCase, exportDatasetUseCase, getPsychologistDashboardUseCase, addFollowUpUseCase, addCalendarPeriodUseCase, removeCalendarPeriodUseCase } from '@/application/research/useCases';
import { DATASETS } from '@/domain/research/ports';
import { isoDay } from '@/domain/gamification/progression';
import { summarizeRecommendations } from '@/domain/wellbeing/recommender';
import { activateCompassUseCase, getModelLabUseCase, trainCompassUseCase } from '@/application/research/modelLab';
export type { CompassReport, ModelLab } from '@/application/research/modelLab';
export type { ProfilesReport, GroupProfile } from '@/domain/research/clustering';
export type { ForecastBacktest } from '@/domain/wellbeing/forecast';
export { DATASETS } from '@/domain/research/ports';
export type { AdminAccess, StudentDetail, DatasetKey } from '@/domain/research/ports';
export type { StudentRow, PopulationMetrics } from '@/domain/research/aggregate';
export type { StudentAlert, AlertPriority } from '@/domain/research/alerts';
export type { DashboardSeries } from '@/domain/research/dashboard';

type Db = Parameters<typeof buildAdminDeps>[0];

/**
 * Dependencias del panel. Con `research`, los datos de estudiantes se leen con el cliente del servidor:
 * la base solo deja leerlos a psicología (migración 0012) y el caso de uso ya exige el rol de
 * investigación, filtra el consentimiento vigente y quita nombres y correos.
 */
const adminDeps = async (supabase: Db, research = false) => buildAdminDeps(
  supabase,
  async () => {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    return supabaseAdmin;
  },
  research ? await gameWriter(supabase) : supabase,
);

export const getAdminAccess = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => getAdminAccessUseCase(await adminDeps(context.supabase), context.userId));

export const listStudents = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => listStudentsUseCase(await adminDeps(context.supabase), context.userId));

export const getPopulationMetrics = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => getPopulationMetricsUseCase(await adminDeps(context.supabase, true), context.userId));

export const getStudentDetail = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => getStudentDetailUseCase(await adminDeps(context.supabase), context.userId, data.userId));

export const exportDataset = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ dataset: z.enum(DATASETS) }).parse(d))
  .handler(async ({ context, data }) => exportDatasetUseCase(await adminDeps(context.supabase, true), context.userId, data.dataset));

export const getPsychologistDashboard = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => getPsychologistDashboardUseCase(await adminDeps(context.supabase), context.userId));

export const addFollowUp = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ studentId: z.string().uuid(), note: z.string().max(1000) }).parse(d))
  .handler(async ({ context, data }) => { await addFollowUpUseCase(await adminDeps(context.supabase), context.userId, data.studentId, data.note); return { ok: true }; });

export const addCalendarPeriod = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ label: z.string().trim().min(1).max(80), start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(d))
  .handler(async ({ context, data }) => { await addCalendarPeriodUseCase(await adminDeps(context.supabase), context.userId, data); return { ok: true }; });

export const removeCalendarPeriod = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => { await removeCalendarPeriodUseCase(await adminDeps(context.supabase), context.userId, data.id); return { ok: true }; });

/** Modelos de IA: versiones registradas y aceptación del recomendador (30 días). Solo equipo. */
export const getModelsReport = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const access = await getAdminAccessUseCase(await adminDeps(context.supabase), context.userId);
    if (!access.isAdmin) throw new Error('Acceso restringido al equipo de investigación.');
    const reader = await gameWriter(context.supabase); // el registro de recomendaciones solo lo lee psicología en la base
    const since = isoDay(Date.now(), -29);
    const [models, recs] = await Promise.all([
      context.supabase.from('model_versions').select('version, kind, description, active, created_at').order('created_at', { ascending: false }),
      reader.from('recommendation_log').select('category, taken_at').gte('rec_date', since).limit(20000),
    ]);
    return {
      models: (models.data ?? []).map((m) => ({ version: m.version, kind: m.kind, description: m.description, active: m.active })),
      recommender: summarizeRecommendations((recs.data ?? []).map((r) => ({ category: r.category, taken: r.taken_at !== null }))),
    };
  });

/** Laboratorio de modelos (investigación): brújulas entrenadas, pronóstico y perfiles. */
export const getModelLab = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => getModelLabUseCase(await adminDeps(context.supabase, true), context.userId));

/** Entrena una nueva brújula con los datos actuales y la registra inactiva. */
export const trainCompass = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => trainCompassUseCase(await adminDeps(context.supabase, true), context.userId));

/** Activa una brújula que superó la compuerta, o vuelve al criterio experto (decision-v4). */
export const activateCompass = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ version: z.string().regex(/^(decision-v4|brujula-map-\d{8}-\d{4})$/) }).parse(d))
  .handler(async ({ context, data }) => { await activateCompassUseCase(await adminDeps(context.supabase, true), context.userId, data.version); return { ok: true }; });
