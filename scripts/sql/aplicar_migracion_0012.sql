-- SoulSync · Migración 0012 (auditoría: un cobro por misión y día, bienestar escrito solo por el servidor,
-- datos de estudiantes legibles solo por psicología).
-- Uso: Lovable → Cloud → Database → SQL editor: pega todo y pulsa Run. Idempotente, en una transacción.
-- Aplícala DESPUÉS de publicar la versión de la app que trae este archivo (Publish → Update).
-- Requiere que el servidor tenga SUPABASE_SERVICE_ROLE_KEY (igual que la 0011): si tras aplicarla no se
-- guardan los check-ins o el panel de investigación sale vacío, falta esa clave en el servidor.
BEGIN;

-- Revisión de la auditoría (diciembre 2026). Idempotente: se puede ejecutar de nuevo sin error.
-- 1. Una misión paga una vez por día (día de Colombia): índice único para que dos peticiones a la
--    vez no cobren dos veces. Solo cubre filas nuevas: las anteriores no se tocan ni se borran.
-- 2. Check-ins, escalas (WHO-5), predicciones, tareas, historia y actividad física los escribe solo
--    el servidor: antes un estudiante podía crearlos con fechas pasadas desde su sesión y ganar
--    logros o alterar los datos del estudio. Puede seguir LEYENDO y BORRANDO lo suyo (revocar el
--    consentimiento borra sus datos).
-- 3. Los datos de estudiantes solo los lee directamente el rol de psicología. El panel de
--    investigación los recibe del servidor, filtrados por consentimiento vigente y sin nombres.

-- 1. Un cobro por misión y día desde que se aplica esta migración.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'mission_completions_once_per_day'
  ) THEN
    EXECUTE format(
      'CREATE UNIQUE INDEX mission_completions_once_per_day ON public.mission_completions (user_id, mission_id, completed_date) WHERE completed_at > %L::timestamptz',
      now()
    );
  END IF;
END $$;

-- 2. Sin escritura del navegador en las tablas de bienestar (lectura y borrado propios se mantienen).
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT tablename, policyname FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('wellbeing_checkins', 'wellbeing_scales', 'wellbeing_predictions',
                        'task_events', 'timeline_events', 'activity_logs')
      AND cmd IN ('INSERT', 'UPDATE')
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', r.policyname, r.tablename);
  END LOOP;
END $$;

REVOKE INSERT, UPDATE, TRUNCATE ON
  public.wellbeing_checkins, public.wellbeing_scales, public.wellbeing_predictions,
  public.task_events, public.timeline_events, public.activity_logs
  FROM anon, authenticated;
GRANT SELECT, DELETE ON
  public.wellbeing_checkins, public.wellbeing_scales, public.wellbeing_predictions,
  public.task_events, public.timeline_events, public.activity_logs
  TO authenticated;
GRANT ALL ON
  public.wellbeing_checkins, public.wellbeing_scales, public.wellbeing_predictions,
  public.task_events, public.timeline_events, public.activity_logs
  TO service_role;

-- 3. Lectura de todos los estudiantes: solo psicología (antes cualquier rol del equipo).
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'profiles', 'wellbeing_checkins', 'wellbeing_predictions', 'wellbeing_scales',
    'task_events', 'mission_completions', 'timeline_events', 'research_consent',
    'world_state', 'user_stats', 'user_attributes', 'activity_logs', 'recommendation_log'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "admins read all %1$s" ON public.%1$I', t);
    EXECUTE format('DROP POLICY IF EXISTS "psychologists read all %1$s" ON public.%1$I', t);
    EXECUTE format(
      'CREATE POLICY "psychologists read all %1$s" ON public.%1$I FOR SELECT TO authenticated USING ((SELECT public.has_role((SELECT auth.uid()), ''psicologo'')))',
      t
    );
  END LOOP;
END $$;

COMMIT;
