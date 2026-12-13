ALTER POLICY "cash custody participants read" ON public.service_cash_journal USING(((SELECT public.staff_enabled((SELECT auth.uid()))) AND (SELECT public.has_role((SELECT auth.uid()),'admin'))) OR provider_id IN(SELECT p.id FROM public.service_providers p WHERE p.user_id=(SELECT auth.uid())));
CREATE FUNCTION public.record_service_cash_collection(_booking_id uuid,_provider_id uuid,_expected_amount numeric,_reference text,_note text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT staff_enabled(auth.uid()) OR NOT has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Active admin required'; END IF;
 PERFORM 1 FROM service_bookings WHERE id=_booking_id AND provider_id=_provider_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Booking does not belong to selected provider'; END IF;
 RETURN record_service_cash_collection(_booking_id,_expected_amount,_reference,_note);
END $$;
REVOKE ALL ON FUNCTION public.record_service_cash_collection(uuid,numeric,text,text) FROM authenticated;
REVOKE ALL ON FUNCTION public.record_service_cash_collection(uuid,uuid,numeric,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.record_service_cash_collection(uuid,uuid,numeric,text,text) TO authenticated;