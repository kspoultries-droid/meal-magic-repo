-- Explicit metric mass only: a bag/piece is not a weight unit.
CREATE OR REPLACE FUNCTION public.parse_weight_kg(_txt text)
RETURNS numeric LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
DECLARE m text[]; v numeric; u text;
BEGIN
 IF _txt IS NULL THEN RETURN NULL; END IF;
 m:=regexp_match(lower(_txt),'(\d+(?:\.\d+)?)\s*(tonnes?|tons?|ٹن|maunds?|من|kgs?|kilo|کلو|gms?|grams?|g|گرام|ml|ltr|litre|liter|l|لیٹر)(?![a-z])');
 IF m IS NULL THEN RETURN NULL; END IF;
 v:=m[1]::numeric; u:=m[2];
 IF u IN ('gm','gms','gram','grams','g','گرام','ml') THEN v:=v/1000; END IF;
 IF u IN ('ton','tons','tonne','tonnes','ٹن') THEN v:=v*1000; END IF;
 IF u IN ('maund','maunds','من') THEN v:=v*40; END IF;
 IF v<=0 THEN RETURN NULL; END IF;
 RETURN round(v,3);
END $$;
-- Repair only inferred/default weights. Keep explicitly entered weights and historical orders unchanged.
UPDATE public.grocery_products SET weight_kg=coalesce(public.parse_weight_kg(unit),public.parse_weight_kg(weight),public.parse_weight_kg(name))
WHERE (weight_kg IS NULL OR weight_kg=0.5) AND coalesce(public.parse_weight_kg(unit),public.parse_weight_kg(weight),public.parse_weight_kg(name)) IS NOT NULL;

-- Daily physical opening is not marketplace order-intake permission.
CREATE OR REPLACE FUNCTION public.shop_processing_snapshot(_active boolean,_opens time,_closes time)
RETURNS jsonb LANGUAGE sql STABLE SET search_path=public AS $$
 WITH clock AS (SELECT now() AT TIME ZONE 'Asia/Karachi' AS local_now), state AS (
 SELECT local_now, public.shop_order_is_open(_opens,_closes) AS scheduled_open FROM clock)
 SELECT jsonb_build_object('open_now',coalesce(_active,false) AND scheduled_open,'opens_at',_opens,'closes_at',_closes,
 'next_open_at',CASE WHEN NOT scheduled_open AND _opens IS NOT NULL AND _closes IS NOT NULL THEN
 (local_now::date + _opens + CASE WHEN local_now::time>=_opens THEN interval '1 day' ELSE interval '0 day' END) AT TIME ZONE 'Asia/Karachi' ELSE NULL END) FROM state;
$$;
REVOKE ALL ON FUNCTION public.shop_processing_snapshot(boolean,time,time) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.shop_processing_snapshot(boolean,time,time) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.guard_new_shop_order_approval()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.grocery_stores%ROWTYPE;
BEGIN
 SELECT * INTO s FROM public.grocery_stores WHERE id=NEW.store_id FOR SHARE;
 IF s.id IS NULL OR NOT coalesce(s.is_approved,false) OR s.subscription_status='paused' THEN RAISE EXCEPTION 'Shop is not approved for new orders' USING ERRCODE='42501'; END IF;
 -- Only Bazar cart checkout changes; grocery and ration-list requirements are preserved.
 IF NOT (TG_TABLE_NAME='grocery_cart_orders' AND s.store_type='wholesale') AND NOT coalesce(s.is_active,false) THEN RAISE EXCEPTION 'Shop is closed' USING ERRCODE='42501'; END IF;
 RETURN NEW;
END $$;

DO $$ DECLARE def text; old text; BEGIN
 SELECT pg_get_functiondef('public.create_shop_order(uuid,uuid,text,text,jsonb,double precision,double precision,text,text,boolean,text)'::regprocedure) INTO def;
 old:='WHERE grocery_stores.id=_store_id AND is_approved AND is_active AND subscription_status IS DISTINCT FROM ''paused'' FOR SHARE;';
 IF strpos(def,old)=0 THEN RAISE EXCEPTION 'Expected checkout availability gate missing'; END IF;
 def:=replace(def,old,'WHERE grocery_stores.id=_store_id AND is_approved AND (store_type=''wholesale'' OR is_active) AND subscription_status IS DISTINCT FROM ''paused'' FOR SHARE;');
 old:='IF s.id IS NULL OR NOT public.shop_order_is_open(s.opening_time::time,s.closing_time::time) THEN RAISE EXCEPTION ''Shop is closed''; END IF;';
 IF strpos(def,old)=0 THEN RAISE EXCEPTION 'Expected checkout hours gate missing'; END IF;
 def:=replace(def,old,'IF s.id IS NULL THEN RAISE EXCEPTION ''Shop is not approved for new orders''; END IF; IF s.store_type<>''wholesale'' AND NOT public.shop_order_is_open(s.opening_time::time,s.closing_time::time) THEN RAISE EXCEPTION ''Shop is closed''; END IF;');
 old:='weight:=weight+greatest(coalesce(p.weight_kg,0.5),0.1)*qty;';
 IF strpos(def,old)=0 THEN RAISE EXCEPTION 'Expected checkout weight calculation missing'; END IF;
 def:=replace(def,old,'weight:=weight+greatest(coalesce(CASE WHEN p.weight_kg IS NULL OR p.weight_kg=0.5 THEN coalesce(public.parse_weight_kg(p.unit),public.parse_weight_kg(p.weight),public.parse_weight_kg(p.name),p.weight_kg) ELSE p.weight_kg END,0.5),0.1)*qty;');
 EXECUTE def;
 SELECT pg_get_functiondef('public.shop_delivery_quote(uuid,uuid,double precision,double precision,numeric,numeric)'::regprocedure) INTO def;
 old:='IF s.id IS NULL OR NOT s.is_active THEN RAISE EXCEPTION ''Shop is not accepting orders''; END IF;';
 IF strpos(def,old)=0 THEN RAISE EXCEPTION 'Expected quote availability gate missing'; END IF;
 def:=replace(def,old,'IF s.id IS NULL OR NOT coalesce(s.is_approved,false) OR s.subscription_status=''paused'' THEN RAISE EXCEPTION ''Shop is not approved for new orders''; END IF; IF s.store_type<>''wholesale'' AND (NOT coalesce(s.is_active,false) OR NOT public.shop_order_is_open(s.opening_time::time,s.closing_time::time)) THEN RAISE EXCEPTION ''Shop is closed''; END IF;');
 old:='RETURN q||jsonb_build_object(''shipping_cost'',fee';
 IF strpos(def,old)=0 THEN RAISE EXCEPTION 'Expected quote result missing'; END IF;
 def:=replace(def,old,'RETURN q||jsonb_build_object(''shop_name'',s.name,''processing'',public.shop_processing_snapshot(s.is_active,s.opening_time::time,s.closing_time::time),''shipping_cost'',fee');
 EXECUTE def;
END $$;
