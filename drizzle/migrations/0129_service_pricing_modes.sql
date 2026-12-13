ALTER TABLE public.services ADD COLUMN pricing_mode text NOT NULL DEFAULT 'quotation' CHECK (pricing_mode IN ('fixed','quotation'));
ALTER TABLE public.services ADD COLUMN fixed_scope text NOT NULL DEFAULT '';
ALTER TABLE public.service_bookings ADD COLUMN pricing_mode_snapshot text CHECK (pricing_mode_snapshot IN ('fixed','quotation'));
ALTER TABLE public.service_bookings ADD COLUMN service_price_snapshot numeric;
ALTER TABLE public.service_bookings ADD COLUMN fixed_scope_snapshot text;
COMMENT ON COLUMN public.service_bookings.pricing_mode_snapshot IS 'NULL preserves legacy bookings; new bookings snapshot the approved service pricing mode.';
CREATE OR REPLACE FUNCTION public.guard_service_pricing_mode() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF (TG_OP='INSERT' AND (NEW.pricing_mode<>'quotation' OR NEW.fixed_scope<>'')) OR (TG_OP='UPDATE' AND (NEW.pricing_mode IS DISTINCT FROM OLD.pricing_mode OR NEW.fixed_scope IS DISTINCT FROM OLD.fixed_scope)) THEN
  IF auth.uid() IS NULL OR NOT has_role(auth.uid(),'admin') OR NOT staff_enabled(auth.uid()) THEN RAISE EXCEPTION 'Active admin required'; END IF;
 END IF;
 IF NEW.pricing_mode='fixed' AND (NEW.inspection_fee<>0 OR length(trim(NEW.fixed_scope))<10 OR length(NEW.fixed_scope)>2000 OR NEW.price IS NULL OR NEW.price<=0 OR NEW.price::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Fixed service requires a positive price, clear included scope and zero inspection fee'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_service_pricing_mode BEFORE INSERT OR UPDATE ON public.services FOR EACH ROW EXECUTE FUNCTION public.guard_service_pricing_mode();
CREATE OR REPLACE FUNCTION public.set_service_pricing(_service_id uuid,_mode text,_scope text,_inspection_fee numeric) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF auth.uid() IS NULL OR NOT has_role(auth.uid(),'admin') OR NOT staff_enabled(auth.uid()) THEN RAISE EXCEPTION 'Active admin required'; END IF;
 IF _mode IS NULL OR _mode NOT IN ('fixed','quotation') OR _inspection_fee IS NULL OR _inspection_fee<0 OR _inspection_fee>9999999999.99 OR _inspection_fee::text IN ('NaN','Infinity','-Infinity') OR _inspection_fee<>round(_inspection_fee,2) THEN RAISE EXCEPTION 'Invalid service pricing'; END IF;
 UPDATE services SET pricing_mode=_mode,fixed_scope=trim(coalesce(_scope,'')),inspection_fee=_inspection_fee WHERE id=_service_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Service unavailable'; END IF;
 RETURN _service_id;
END $$;
CREATE OR REPLACE FUNCTION public.service_pricing_snapshot_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE s services; expected_mode text; expected_price numeric; BEGIN
 IF TG_OP='INSERT' THEN
  SELECT * INTO s FROM services WHERE id=NEW.service_id FOR SHARE;
  expected_mode:=nullif(current_setting('app.service_expected_mode',true),'');
  expected_price:=nullif(current_setting('app.service_expected_price',true),'')::numeric;
  IF expected_mode IS NOT NULL AND (expected_mode IS DISTINCT FROM s.pricing_mode OR expected_price IS DISTINCT FROM s.price) THEN RAISE EXCEPTION 'Service pricing changed; reopen booking and review'; END IF;
  IF s.pricing_mode='fixed' AND expected_mode IS NULL THEN RAISE EXCEPTION 'Review fixed service pricing before booking'; END IF;
  NEW.pricing_mode_snapshot:=s.pricing_mode; NEW.service_price_snapshot:=s.price; NEW.fixed_scope_snapshot:=s.fixed_scope;
  RETURN NEW;
 END IF;
 IF NEW.pricing_mode_snapshot IS DISTINCT FROM OLD.pricing_mode_snapshot OR NEW.service_price_snapshot IS DISTINCT FROM OLD.service_price_snapshot OR NEW.fixed_scope_snapshot IS DISTINCT FROM OLD.fixed_scope_snapshot THEN RAISE EXCEPTION 'Service pricing snapshots are immutable'; END IF;
 IF OLD.pricing_mode_snapshot IS NOT NULL AND NEW.total_amount IS DISTINCT FROM OLD.total_amount AND NOT EXISTS(SELECT 1 FROM service_quotations WHERE booking_id=OLD.id AND status='approved' AND total_amount=NEW.total_amount) THEN RAISE EXCEPTION 'Customer approved quotation required to change bill'; END IF;
 IF OLD.pricing_mode_snapshot='quotation' AND NEW.status='in_progress' AND OLD.status<>'in_progress' AND NOT EXISTS(SELECT 1 FROM service_quotations WHERE booking_id=OLD.id AND status='approved' AND total_amount=NEW.total_amount) THEN RAISE EXCEPTION 'Customer approved quotation required before work'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER zzz_service_pricing_snapshot_guard BEFORE INSERT OR UPDATE ON public.service_bookings FOR EACH ROW EXECUTE FUNCTION public.service_pricing_snapshot_guard();
CREATE OR REPLACE FUNCTION public.create_service_booking(_service_id uuid,_address text,_scheduled_date date,_scheduled_time time,_notes text,_expected_fee numeric,_expected_mode text,_expected_price numeric) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE result uuid; BEGIN
 IF _expected_mode IS NULL OR _expected_mode NOT IN ('fixed','quotation') OR _expected_price IS NULL OR _expected_price<0 OR _expected_price::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Review service pricing'; END IF;
 PERFORM set_config('app.service_expected_mode',_expected_mode,true); PERFORM set_config('app.service_expected_price',_expected_price::text,true);
 result:=public.create_service_booking(_service_id,_address,_scheduled_date,_scheduled_time,_notes,_expected_fee);
 PERFORM set_config('app.service_expected_mode','',true); PERFORM set_config('app.service_expected_price','',true);
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.set_service_pricing(uuid,text,text,numeric), public.create_service_booking(uuid,text,date,time,text,numeric,text,numeric) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.set_service_pricing(uuid,text,text,numeric), public.create_service_booking(uuid,text,date,time,text,numeric,text,numeric) TO authenticated;
REVOKE ALL ON FUNCTION public.guard_service_pricing_mode(), public.service_pricing_snapshot_guard() FROM PUBLIC,anon,authenticated;
