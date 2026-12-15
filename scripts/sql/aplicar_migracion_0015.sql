-- Ejecutar en Lovable Cloud → Database → SQL editor JUSTO DESPUÉS de publicar la app (la migración 0015 no se aplica al sincronizar).
-- Limpieza del esquema tras revisar el respaldo del 15-12-2026. Idempotente.
-- Correr DESPUÉS de publicar la versión de la app que ya no usa avatar, item_name ni wearables_opt_in.

-- 1. Borrar una cuenta borra también todos sus datos (antes quedaban filas sin dueño en estas tablas).
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['achievements', 'activity_logs', 'item_effects', 'recommendation_log', 'research_consent', 'task_events',
                           'timeline_events', 'user_roles', 'wellbeing_checkins', 'wellbeing_predictions', 'wellbeing_scales', 'world_state'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = t || '_user_id_fkey' AND conrelid = ('public.' || t)::regclass) THEN
      EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE NOT VALID', t, t || '_user_id_fkey');
      BEGIN
        EXECUTE format('ALTER TABLE public.%I VALIDATE CONSTRAINT %I', t, t || '_user_id_fkey');
      EXCEPTION WHEN foreign_key_violation THEN
        RAISE NOTICE '% tiene filas de cuentas ya borradas: la regla aplica desde ahora', t;
      END;
    END IF;
  END LOOP;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'follow_ups_student_id_fkey') THEN
    ALTER TABLE public.follow_ups ADD CONSTRAINT follow_ups_student_id_fkey
      FOREIGN KEY (student_id) REFERENCES auth.users(id) ON DELETE CASCADE NOT VALID;
    BEGIN
      ALTER TABLE public.follow_ups VALIDATE CONSTRAINT follow_ups_student_id_fkey;
    EXCEPTION WHEN foreign_key_violation THEN
      RAISE NOTICE 'follow_ups tiene filas de cuentas ya borradas: la regla aplica desde ahora';
    END;
  END IF;
END $$;

-- 2. Índices repetidos: otro índice ya empieza por las mismas columnas.
DROP INDEX IF EXISTS public.achievements_user_idx;            -- achievements_user_id_code_key (user_id, code)
DROP INDEX IF EXISTS public.guild_members_guild_idx;          -- guild_members_pkey (guild_id, user_id)
DROP INDEX IF EXISTS public.wellbeing_checkins_user_date_idx; -- wellbeing_checkins_user_date_key (user_id, checkin_date)

-- 3. El inventario se identifica por la clave del catálogo, no por el nombre visible del objeto.
CREATE UNIQUE INDEX IF NOT EXISTS inventory_user_item_key_key ON public.inventory (user_id, item_key);
ALTER TABLE public.inventory ALTER COLUMN item_key SET NOT NULL;
ALTER TABLE public.inventory DROP COLUMN IF EXISTS item_name;

-- 4. Columnas que la app ya no usa: el avatar numérico (lo reemplazó el arquetipo) y los wearables (no existen).
ALTER TABLE public.profiles DROP COLUMN IF EXISTS avatar;
ALTER TABLE public.research_consent DROP COLUMN IF EXISTS wearables_opt_in;
