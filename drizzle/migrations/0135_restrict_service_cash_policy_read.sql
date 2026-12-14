DROP POLICY IF EXISTS "signed in cash policy read" ON public.service_cash_policy;
CREATE POLICY "staff cash policy read" ON public.service_cash_policy FOR SELECT TO authenticated
USING ((select public.has_role((select auth.uid()), 'admin')) OR (select public.has_role((select auth.uid()), 'finance')) OR (select public.has_role((select auth.uid()), 'service_manager')));