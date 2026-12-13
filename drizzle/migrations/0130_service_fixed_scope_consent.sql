DO $$ DECLARE definition text; BEGIN
 definition:=pg_get_functiondef('public.service_pricing_snapshot_guard()'::regprocedure);
 IF position('NEW.pricing_mode_snapshot:=s.pricing_mode;' in definition)=0 THEN RAISE EXCEPTION 'Unexpected pricing guard; review required'; END IF;
 definition:=replace(definition,'NEW.pricing_mode_snapshot:=s.pricing_mode;', 'IF s.pricing_mode=''fixed'' AND coalesce(current_setting(''app.service_expected_scope'',true),'''') IS DISTINCT FROM s.fixed_scope THEN RAISE EXCEPTION ''Included work changed; reopen booking and review''; END IF; NEW.pricing_mode_snapshot:=s.pricing_mode;');
 EXECUTE definition;
END $$;
CREATE OR REPLACE FUNCTION public.create_service_booking(_service_id uuid,_address text,_scheduled_date date,_scheduled_time time,_notes text,_expected_fee numeric,_expected_mode text,_expected_price numeric,_expected_scope text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE result uuid; BEGIN
 PERFORM set_config('app.service_expected_scope',coalesce(_expected_scope,''),true);
 result:=public.create_service_booking(_service_id,_address,_scheduled_date,_scheduled_time,_notes,_expected_fee,_expected_mode,_expected_price);
 PERFORM set_config('app.service_expected_scope','',true); RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.create_service_booking(uuid,text,date,time,text,numeric,text,numeric,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_service_booking(uuid,text,date,time,text,numeric,text,numeric,text) TO authenticated;
