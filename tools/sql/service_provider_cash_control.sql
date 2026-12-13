-- Cash custody only: no automatic payment capture, commission, wallet debit or payout.
CREATE TABLE public.service_cash_policy(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),cash_limit numeric CHECK(cash_limit::text NOT IN ('NaN','Infinity','-Infinity') AND cash_limit>0 AND cash_limit=round(cash_limit,2)),revision integer NOT NULL DEFAULT 0,changed_by uuid,reason text);
INSERT INTO public.service_cash_policy(singleton) VALUES(true);
GRANT SELECT ON public.service_cash_policy TO authenticated;
GRANT ALL ON public.service_cash_policy TO service_role;
ALTER TABLE public.service_cash_policy ENABLE ROW LEVEL SECURITY;
CREATE POLICY "signed in cash policy read" ON public.service_cash_policy FOR SELECT TO authenticated USING(true);
CREATE TABLE public.service_cash_journal(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),provider_id uuid NOT NULL REFERENCES public.service_providers(id),booking_id uuid REFERENCES public.service_bookings(id),kind text NOT NULL CHECK(kind IN('collection','remittance')),amount numeric NOT NULL CHECK(amount::text NOT IN ('NaN','Infinity','-Infinity') AND amount>0 AND amount=round(amount,2)),reference text NOT NULL,note text NOT NULL,actor_id uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),CHECK((kind='collection')=(booking_id IS NOT NULL)));
CREATE UNIQUE INDEX service_cash_collection_once ON public.service_cash_journal(booking_id) WHERE kind='collection';
CREATE UNIQUE INDEX service_cash_remittance_reference ON public.service_cash_journal(lower(reference)) WHERE kind='remittance';
CREATE INDEX service_cash_provider_created ON public.service_cash_journal(provider_id,created_at DESC);
GRANT SELECT ON public.service_cash_journal TO authenticated;
GRANT ALL ON public.service_cash_journal TO service_role;
ALTER TABLE public.service_cash_journal ENABLE ROW LEVEL SECURITY;
CREATE POLICY "cash custody participants read" ON public.service_cash_journal FOR SELECT TO authenticated USING((public.staff_enabled(auth.uid()) AND public.has_role(auth.uid(),'admin')) OR EXISTS(SELECT 1 FROM public.service_providers p WHERE p.id=provider_id AND p.user_id=auth.uid()));
CREATE FUNCTION public.service_cash_position(_provider uuid,_exclude uuid DEFAULT NULL) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT jsonb_build_object('outstanding',greatest(coalesce((SELECT sum(CASE WHEN kind='collection' THEN amount ELSE -amount END) FROM service_cash_journal WHERE provider_id=_provider),0),0),'reserved',coalesce((SELECT sum(greatest(coalesce(b.total_amount,0)-coalesce(b.inspection_bill_credit,0),0)) FROM service_bookings b WHERE b.provider_id=_provider AND b.id IS DISTINCT FROM _exclude AND b.status IN('pending','confirmed','in_progress','completed') AND NOT EXISTS(SELECT 1 FROM payments pay WHERE pay.order_kind='service' AND pay.order_id=b.id AND pay.captured_at IS NOT NULL) AND NOT EXISTS(SELECT 1 FROM service_cash_journal j WHERE j.booking_id=b.id AND j.kind='collection')),0));
$$;
REVOKE ALL ON FUNCTION public.service_cash_position(uuid,uuid) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.get_service_cash_summary(_provider_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE p service_providers; policy service_cash_policy; position jsonb;
BEGIN
 SELECT * INTO p FROM service_providers WHERE id=_provider_id;
 IF auth.uid() IS NULL OR p.id IS NULL OR NOT ((staff_enabled(auth.uid()) AND has_role(auth.uid(),'admin')) OR p.user_id=auth.uid()) THEN RAISE EXCEPTION 'Cash record access denied'; END IF;
 SELECT * INTO policy FROM service_cash_policy WHERE singleton;
 position:=service_cash_position(p.id);
 RETURN position||jsonb_build_object('cash_limit',policy.cash_limit,'revision',policy.revision,'enabled',policy.cash_limit IS NOT NULL);
END $$;
CREATE FUNCTION public.set_service_cash_limit(_limit numeric,_expected_revision integer,_reason text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p service_cash_policy;
BEGIN
 IF auth.uid() IS NULL OR NOT staff_enabled(auth.uid()) OR NOT has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Active admin required'; END IF;
 IF _limit IS NULL OR _limit<=0 OR _limit<>round(_limit,2) OR length(trim(coalesce(_reason,'')))<5 THEN RAISE EXCEPTION 'Positive cash limit and reason required'; END IF;
 SELECT * INTO p FROM service_cash_policy WHERE singleton FOR UPDATE;
 IF p.revision IS DISTINCT FROM _expected_revision THEN RAISE EXCEPTION 'Cash policy changed; refresh and review'; END IF;
 UPDATE service_cash_policy SET cash_limit=_limit,revision=revision+1,changed_by=auth.uid(),reason=trim(_reason) WHERE singleton RETURNING * INTO p;
 RETURN to_jsonb(p);
END $$;
CREATE FUNCTION public.record_service_cash_collection(_booking_id uuid,_expected_amount numeric,_reference text,_note text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b service_bookings; amount numeric; j service_cash_journal;
BEGIN
 IF auth.uid() IS NULL OR NOT staff_enabled(auth.uid()) OR NOT has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Active admin required'; END IF;
 SELECT * INTO b FROM service_bookings WHERE id=_booking_id FOR UPDATE;
 IF b.id IS NULL OR b.provider_id IS NULL OR b.status<>'completed' THEN RAISE EXCEPTION 'Completed assigned booking required'; END IF;
 PERFORM 1 FROM service_providers WHERE id=b.provider_id FOR UPDATE;
 amount:=greatest(coalesce(b.total_amount,0)-coalesce(b.inspection_bill_credit,0),0);
 IF amount<=0 OR amount IS DISTINCT FROM _expected_amount OR length(trim(coalesce(_reference,'')))<3 OR length(trim(coalesce(_note,'')))<5 THEN RAISE EXCEPTION 'Exact remaining cash, confirmation reference and note required'; END IF;
 IF NOT EXISTS(SELECT 1 FROM payments pay WHERE pay.order_kind='service' AND pay.order_id=b.id AND pay.status='pending' AND pay.amount=greatest(coalesce(b.total_amount,0)-coalesce(b.inspection_bill_credit,0),0)) THEN RAISE EXCEPTION 'Pending payment mismatch; finance reconciliation required'; END IF;
 IF EXISTS(SELECT 1 FROM payments WHERE order_kind='service' AND order_id=b.id AND (captured_at IS NOT NULL OR status<>'pending')) THEN RAISE EXCEPTION 'Payment already handled; finance reconciliation required'; END IF;
 SELECT * INTO j FROM service_cash_journal WHERE booking_id=b.id AND kind='collection';
 IF j.id IS NOT NULL THEN
  IF j.amount=amount AND j.reference=trim(_reference) AND j.note=trim(_note) THEN RETURN to_jsonb(j); END IF;
  RAISE EXCEPTION 'Cash collection already recorded';
 END IF;
 INSERT INTO service_cash_journal(provider_id,booking_id,kind,amount,reference,note,actor_id) VALUES(b.provider_id,b.id,'collection',amount,trim(_reference),trim(_note),auth.uid()) RETURNING * INTO j;
 RETURN to_jsonb(j);
END $$;
CREATE FUNCTION public.record_service_cash_remittance(_provider_id uuid,_amount numeric,_reference text,_note text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE j service_cash_journal; position jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT staff_enabled(auth.uid()) OR NOT has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Active admin required'; END IF;
 PERFORM 1 FROM service_providers WHERE id=_provider_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Provider unavailable'; END IF;
 IF _amount IS NULL OR _amount<=0 OR _amount<>round(_amount,2) OR length(trim(coalesce(_reference,'')))<3 OR length(trim(coalesce(_note,'')))<5 THEN RAISE EXCEPTION 'Exact received amount, receipt reference and note required'; END IF;
 SELECT * INTO j FROM service_cash_journal WHERE kind='remittance' AND lower(reference)=lower(trim(_reference));
 IF j.id IS NOT NULL THEN
  IF j.provider_id=_provider_id AND j.amount=_amount AND j.note=trim(_note) THEN RETURN to_jsonb(j); END IF;
  RAISE EXCEPTION 'Receipt reference already used';
 END IF;
 position:=service_cash_position(_provider_id);
 IF _amount>(position->>'outstanding')::numeric THEN RAISE EXCEPTION 'Remittance exceeds outstanding custody'; END IF;
 INSERT INTO service_cash_journal(provider_id,kind,amount,reference,note,actor_id) VALUES(_provider_id,'remittance',_amount,trim(_reference),trim(_note),auth.uid()) RETURNING * INTO j;
 RETURN to_jsonb(j);
END $$;
CREATE FUNCTION public.guard_service_cash_capacity() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE lim numeric; position jsonb; exposure numeric;
BEGIN
 IF NEW.provider_id IS NULL OR NEW.status IN('completed','cancelled') THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' THEN
  IF NEW.provider_id IS NOT DISTINCT FROM OLD.provider_id AND NOT (OLD.status='pending' AND NEW.status='confirmed') THEN RETURN NEW; END IF;
 END IF;
 PERFORM 1 FROM service_providers WHERE id=NEW.provider_id FOR UPDATE;
 SELECT cash_limit INTO lim FROM service_cash_policy WHERE singleton;
 IF lim IS NULL THEN RETURN NEW; END IF;
 position:=service_cash_position(NEW.provider_id,NEW.id);
 exposure:=(position->>'outstanding')::numeric+(position->>'reserved')::numeric;
 IF exposure>=lim OR exposure+greatest(coalesce(NEW.total_amount,0)-coalesce(NEW.inspection_bill_credit,0),0)>lim THEN RAISE EXCEPTION 'Provider cash capacity reached; confirm remittance to EasyLife before new work'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER zzzz_service_cash_capacity BEFORE INSERT OR UPDATE ON public.service_bookings FOR EACH ROW EXECUTE FUNCTION public.guard_service_cash_capacity();
REVOKE ALL ON FUNCTION public.guard_service_cash_capacity() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.get_service_cash_summary(uuid),public.set_service_cash_limit(numeric,integer,text),public.record_service_cash_collection(uuid,numeric,text,text),public.record_service_cash_remittance(uuid,numeric,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_service_cash_summary(uuid),public.set_service_cash_limit(numeric,integer,text),public.record_service_cash_collection(uuid,numeric,text,text),public.record_service_cash_remittance(uuid,numeric,text,text) TO authenticated;
