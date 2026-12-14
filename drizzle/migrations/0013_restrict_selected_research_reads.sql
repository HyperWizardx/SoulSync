-- Restringe únicamente las lecturas señaladas por la revisión.
ALTER POLICY "authenticated read model versions" ON public.model_versions TO authenticated USING (active OR (select public.is_admin((select auth.uid()))));
ALTER POLICY "Usuarios autenticados leen calendario" ON public.academic_calendar TO authenticated USING ((select public.is_admin((select auth.uid()))));
DROP POLICY IF EXISTS "psychologists read mission responses" ON public.mission_responses;
DROP POLICY IF EXISTS "users read own mission responses" ON public.mission_responses;
DROP POLICY IF EXISTS "owners or consented psychology read mission responses" ON public.mission_responses;
CREATE POLICY "owners or consented psychology read mission responses" ON public.mission_responses FOR SELECT TO authenticated USING (
 user_id = (select auth.uid()) OR (
  (select public.has_role((select auth.uid()), 'psicologo')) AND
  EXISTS (
   SELECT 1 FROM public.research_consent c
   WHERE c.user_id = mission_responses.user_id
    AND c.id = (SELECT latest.id FROM public.research_consent latest WHERE latest.user_id = mission_responses.user_id ORDER BY latest.accepted_at DESC, latest.created_at DESC, latest.id DESC LIMIT 1)
    AND c.revoked_at IS NULL
    AND c.consent_version = 'consent-2026-11-v3'
    AND (mission_responses.kind NOT IN ('texto', 'gratitud') OR (mission_responses.shared_writing AND c.share_writing))
  )
 )
);