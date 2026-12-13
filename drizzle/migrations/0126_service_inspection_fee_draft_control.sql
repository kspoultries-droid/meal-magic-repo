ALTER TABLE public.services ADD COLUMN inspection_fee_draft numeric(12,2) NOT NULL DEFAULT 0 CHECK (inspection_fee_draft >= 0);
COMMENT ON COLUMN public.services.inspection_fee_draft IS 'Draft inspection fee only; not charged until booking/collection policy is implemented.';
CREATE OR REPLACE FUNCTION public.guard_inspection_fee_draft() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
IF (TG_OP='INSERT' AND NEW.inspection_fee_draft<>0) OR (TG_OP='UPDATE' AND NEW.inspection_fee_draft IS DISTINCT FROM OLD.inspection_fee_draft) THEN
 IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'admin') OR NOT public.staff_enabled(auth.uid()) THEN RAISE EXCEPTION 'Only active admin may change inspection fee draft'; END IF;
END IF; RETURN NEW; END $$;
CREATE TRIGGER guard_inspection_fee_draft BEFORE INSERT OR UPDATE ON public.services FOR EACH ROW EXECUTE FUNCTION public.guard_inspection_fee_draft();
CREATE OR REPLACE FUNCTION public.set_service_inspection_fee_draft(_service_id uuid,_amount numeric) RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'admin') OR NOT public.staff_enabled(auth.uid()) THEN RAISE EXCEPTION 'Only active admin may change inspection fee draft'; END IF;
 IF _amount IS NULL OR _amount < 0 OR _amount::text IN ('NaN','Infinity','-Infinity') OR _amount>9999999999.99 OR _amount<>round(_amount,2) THEN RAISE EXCEPTION 'Invalid inspection fee'; END IF;
 UPDATE public.services SET inspection_fee_draft=_amount WHERE id=_service_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Service not found'; END IF;
 RETURN _amount;
END $$;
REVOKE ALL ON FUNCTION public.set_service_inspection_fee_draft(uuid,numeric),public.guard_inspection_fee_draft() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.set_service_inspection_fee_draft(uuid,numeric) TO authenticated;