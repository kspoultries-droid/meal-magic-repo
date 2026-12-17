-- Bazar shops reach a customer by local rider or loader only inside the shop city's bazar_max_km (25 km by default).
-- Beyond it a shop that ships nationwide is quoted as a courier parcel; a local-only shop refuses the order.
-- Both cart checkout and ration lists read shop_delivery_quote -> quote_delivery, so one rule covers them; food and grocery rules are unchanged.
ALTER TABLE public.cities ADD COLUMN IF NOT EXISTS bazar_max_km numeric NOT NULL DEFAULT 25 CHECK (bazar_max_km > 0);
COMMENT ON COLUMN public.cities.bazar_max_km IS 'Farthest straight-line km a Bazar shop of this city is served by local rider or loader';

DO $patch$ DECLARE def text; BEGIN
 SELECT pg_get_functiondef(p.oid) INTO def FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='quote_delivery';
 IF position('v_needs_quote boolean := false;' in def)=0 OR position('  -- Decide the mode
  IF _city_id IS NOT NULL AND v_store_city IS NOT NULL AND _city_id <> v_store_city THEN' in def)=0 OR position('v_bazar_far' in def)>0 THEN RAISE EXCEPTION 'quote_delivery anchor missing'; END IF;
 def:=replace(def,'v_needs_quote boolean := false;','v_needs_quote boolean := false;
  v_bazar_limit numeric;
  v_bazar_far boolean := false;');
 def:=replace(def,'  -- Decide the mode
  IF _city_id IS NOT NULL AND v_store_city IS NOT NULL AND _city_id <> v_store_city THEN','  IF _store_kind = ''wholesale'' AND _city_id IS NOT DISTINCT FROM v_store_city
     AND v_lat IS NOT NULL AND v_lng IS NOT NULL AND _lat IS NOT NULL AND _lng IS NOT NULL THEN
    SELECT bazar_max_km INTO v_bazar_limit FROM public.cities WHERE id = v_store_city;
    v_bazar_limit := COALESCE(v_bazar_limit, 25);
    IF v_km > v_bazar_limit THEN
      IF NOT COALESCE(v_nationwide, false) THEN
        RAISE EXCEPTION ''This shop does not deliver this far (% km, limit % km)'', round(v_km,1), v_bazar_limit;
      END IF;
      v_bazar_far := true;
    END IF;
  END IF;
  -- Decide the mode
  IF v_bazar_far THEN
    v_mode := ''courier'';
  ELSIF _city_id IS NOT NULL AND v_store_city IS NOT NULL AND _city_id <> v_store_city THEN');
 EXECUTE def;
END $patch$;
