-- Minimal tables plus live snapshots of quote_delivery and shop_delivery_quote (taken 2026-12-17) for the disposable distance-guard regression.
CREATE TABLE cities(id uuid PRIMARY KEY, name text, grocery_max_km numeric DEFAULT 6, delivery_fee numeric DEFAULT 100);
CREATE TABLE grocery_stores(id uuid PRIMARY KEY, store_type text, ships_nationwide boolean DEFAULT false, city_id uuid, pickup_lat double precision, pickup_lng double precision, is_active boolean DEFAULT true, pays_delivery_fee boolean DEFAULT false, free_delivery_above numeric);
CREATE TABLE restaurants(id uuid PRIMARY KEY, city_id uuid, pickup_lat double precision, pickup_lng double precision);
CREATE TABLE vehicle_types(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text, name text, name_ur text, capacity_kg numeric, is_active boolean DEFAULT true);
CREATE TABLE intercity_routes(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), from_city_id uuid, to_city_id uuid, flat_fee numeric, per_kg_fee numeric, distance_km numeric, vehicle_type_id uuid, is_active boolean DEFAULT true);
CREATE TABLE delivery_rate_cards(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), city_id uuid, mode text, vehicle_type_id uuid, label text, base_fee numeric, per_km numeric, free_km numeric, min_fee numeric, max_fee numeric, free_above_amount numeric, max_weight_kg numeric, is_active boolean DEFAULT true, sort_order integer);
CREATE TABLE delivery_weight_slabs(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), rate_card_id uuid, min_kg numeric, max_kg numeric, extra_fee numeric, per_kg_fee numeric);
CREATE FUNCTION food_delivery_block_reason(uuid, uuid, double precision, double precision) RETURNS text LANGUAGE sql AS $$ SELECT NULL::text $$;
INSERT INTO delivery_rate_cards(mode, label, base_fee, per_km, free_km, min_fee, max_fee, max_weight_kg, sort_order) VALUES
 ('rider', 'bike', 80, 15, 2, 80, 400, 15, 1), ('loader', 'loader', 350, 35, 2, 350, 3000, 300, 2), ('courier', 'courier', 250, 0, 0, 250, NULL, 30, 4);

CREATE OR REPLACE FUNCTION public.haversine_km(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
 RETURNS double precision
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  SELECT 6371 * 2 * asin(sqrt(
    power(sin(radians(lat2-lat1)/2),2) +
    cos(radians(lat1))*cos(radians(lat2))*power(sin(radians(lng2-lng1)/2),2)
  ));
$function$;

CREATE OR REPLACE FUNCTION public.quote_delivery(_store_kind text, _store_id uuid, _city_id uuid, _lat double precision, _lng double precision, _weight_kg numeric, _subtotal numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_lat double precision;
  v_lng double precision;
  v_store_city uuid;
  v_nationwide boolean := false;
  v_km numeric := 0;
  v_mode text;
  v_card public.delivery_rate_cards%ROWTYPE;
  v_slab_fee numeric := 0;
  v_vehicle_id uuid;
  v_vehicle_code text;
  v_vehicle_name text;
  v_fee numeric := 0;
  v_distance_fee numeric := 0;
  v_weight numeric := GREATEST(COALESCE(_weight_kg, 0), 0);
  v_needs_quote boolean := false;
BEGIN
  IF _store_kind = 'food' THEN
    DECLARE reason text; BEGIN
      reason := public.food_delivery_block_reason(_store_id,_city_id,_lat,_lng);
      IF reason IS NOT NULL THEN RAISE EXCEPTION '%',reason; END IF;
    END;
  END IF;
  IF _store_kind = 'food' THEN
    SELECT pickup_lat, pickup_lng, city_id INTO v_lat, v_lng, v_store_city
    FROM public.restaurants WHERE id = _store_id;
  ELSE
    SELECT pickup_lat, pickup_lng, city_id, ships_nationwide
    INTO v_lat, v_lng, v_store_city, v_nationwide
    FROM public.grocery_stores WHERE id = _store_id;
  END IF;

  IF v_lat IS NOT NULL AND v_lng IS NOT NULL AND _lat IS NOT NULL AND _lng IS NOT NULL THEN
    v_km := ROUND(public.haversine_km(v_lat, v_lng, _lat, _lng)::numeric, 2);
  END IF;

  IF _store_kind = 'retail' THEN
    DECLARE lim numeric;
    BEGIN
      SELECT grocery_max_km INTO lim FROM public.cities WHERE id = COALESCE(v_store_city, _city_id);
      IF _city_id IS DISTINCT FROM v_store_city THEN RAISE EXCEPTION 'This grocery shop does not deliver to your area'; END IF;
      IF lim IS NOT NULL AND v_km > lim THEN RAISE EXCEPTION 'This grocery shop does not deliver to your area (% km, limit % km)', round(v_km,1), lim; END IF;
    END;
  END IF;
  -- Decide the mode
  IF _city_id IS NOT NULL AND v_store_city IS NOT NULL AND _city_id <> v_store_city THEN
    v_mode := CASE WHEN EXISTS (
      SELECT 1 FROM public.intercity_routes r
      WHERE r.from_city_id = v_store_city AND r.is_active
        AND (r.to_city_id = _city_id OR r.to_city_id IS NULL)
    ) THEN 'intercity' ELSE 'courier' END;
  ELSIF _store_kind = 'food' THEN
    v_mode := 'rider';
  ELSIF v_weight > 15 THEN
    v_mode := 'loader';
  ELSE
    v_mode := 'rider';
  END IF;

  IF v_mode = 'intercity' THEN
    SELECT r.flat_fee + r.per_kg_fee * v_weight, vt.id, vt.code, COALESCE(vt.name_ur, vt.name)
    INTO v_fee, v_vehicle_id, v_vehicle_code, v_vehicle_name
    FROM public.intercity_routes r
    LEFT JOIN public.vehicle_types vt ON vt.id = r.vehicle_type_id
    WHERE r.from_city_id = v_store_city AND r.is_active
      AND (r.to_city_id = _city_id OR r.to_city_id IS NULL)
    ORDER BY (r.to_city_id = _city_id) DESC, r.distance_km
    LIMIT 1;
    v_fee := COALESCE(v_fee, 0);
  ELSE
    SELECT * INTO v_card
    FROM public.delivery_rate_cards c
    WHERE c.is_active AND c.mode = v_mode
      AND (c.city_id = COALESCE(_city_id, v_store_city) OR c.city_id IS NULL)
      AND (c.max_weight_kg IS NULL OR v_weight <= c.max_weight_kg)
    ORDER BY (c.city_id IS NOT NULL) DESC, c.sort_order, c.max_weight_kg NULLS LAST
    LIMIT 1;

    IF v_card.id IS NULL THEN
      -- fall back to the city's legacy flat fee
      SELECT COALESCE(delivery_fee, 0) INTO v_fee FROM public.cities WHERE id = COALESCE(_city_id, v_store_city);
      v_fee := COALESCE(v_fee, 0);
      v_needs_quote := v_weight > 50;
    ELSE
      SELECT COALESCE(SUM(s.extra_fee + s.per_kg_fee * GREATEST(v_weight - s.min_kg, 0)), 0)
      INTO v_slab_fee
      FROM public.delivery_weight_slabs s
      WHERE s.rate_card_id = v_card.id
        AND v_weight >= s.min_kg AND (s.max_kg IS NULL OR v_weight <= s.max_kg);

      v_distance_fee := v_card.per_km * GREATEST(v_km - v_card.free_km, 0);
      v_fee := v_card.base_fee + v_distance_fee + CASE WHEN v_mode = 'loader' THEN 0 ELSE COALESCE(v_slab_fee, 0) END;
      IF v_fee < v_card.min_fee THEN v_fee := v_card.min_fee; END IF;
      IF v_card.max_fee IS NOT NULL AND v_fee > v_card.max_fee THEN v_fee := v_card.max_fee; END IF;
      IF v_card.free_above_amount IS NOT NULL AND COALESCE(_subtotal, 0) >= v_card.free_above_amount THEN v_fee := 0; END IF;
      IF v_card.vehicle_type_id IS NOT NULL THEN
        SELECT id, code, COALESCE(name_ur, name) INTO v_vehicle_id, v_vehicle_code, v_vehicle_name
        FROM public.vehicle_types WHERE id = v_card.vehicle_type_id;
      END IF;
    END IF;
  END IF;

  IF v_vehicle_id IS NULL THEN
    SELECT id, code, COALESCE(name_ur, name) INTO v_vehicle_id, v_vehicle_code, v_vehicle_name
    FROM public.vehicle_types
    WHERE is_active AND capacity_kg >= v_weight ORDER BY capacity_kg LIMIT 1;
  END IF;

  IF v_vehicle_id IS NULL AND v_weight > 0 THEN v_needs_quote := true; END IF;

  RETURN jsonb_build_object(
    'mode', v_mode,
    'distance_km', v_km,
    'weight_kg', v_weight,
    'vehicle_code', v_vehicle_code,
    'vehicle_name', v_vehicle_name,
    'vehicle_type_id', v_vehicle_id,
    'fee', ROUND(COALESCE(v_fee, 0), 0),
    'needs_quote', v_needs_quote,
    'breakdown', jsonb_build_object(
      'base', COALESCE(v_card.base_fee, 0),
      'per_km', COALESCE(v_card.per_km, 0),
      'distance_fee', ROUND(COALESCE(v_distance_fee, 0), 0),
      'weight_fee', ROUND(COALESCE(v_slab_fee, 0), 0),
      'rate_card', v_card.label
    )
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.shop_delivery_quote(_store_id uuid, _city_id uuid, _lat double precision, _lng double precision, _weight_kg numeric, _subtotal numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE s public.grocery_stores%ROWTYPE; q jsonb; fee numeric; vendor boolean;
BEGIN
 SELECT * INTO s FROM public.grocery_stores WHERE id=_store_id;
 IF s.id IS NULL OR NOT s.is_active THEN RAISE EXCEPTION 'Shop is not accepting orders'; END IF;
 IF _subtotal<0 OR _weight_kg<=0 OR _lat NOT BETWEEN -90 AND 90 OR _lng NOT BETWEEN -180 AND 180 THEN RAISE EXCEPTION 'Invalid delivery request'; END IF;
 q:=public.quote_delivery(s.store_type,s.id,_city_id,_lat,_lng,_weight_kg,_subtotal);
 IF _city_id IS DISTINCT FROM s.city_id AND NOT (s.store_type='wholesale' AND s.ships_nationwide) THEN RAISE EXCEPTION 'Shop does not deliver to this city'; END IF;
 IF q->>'mode' IN ('rider','loader') AND (s.pickup_lat IS NULL OR s.pickup_lng IS NULL OR _lat IS NULL OR _lng IS NULL) THEN RAISE EXCEPTION 'Shop and delivery location pins are required'; END IF;
 IF q->>'mode'='courier' AND NOT s.ships_nationwide THEN RAISE EXCEPTION 'Courier unavailable'; END IF;
 fee:=coalesce((q->>'fee')::numeric,0);
 vendor:=q->>'mode'='rider' AND (s.pays_delivery_fee OR s.free_delivery_above IS NOT NULL AND _subtotal>=s.free_delivery_above);
 RETURN q||jsonb_build_object('shipping_cost',fee,'customer_fee',CASE WHEN vendor THEN 0 ELSE fee END,'fee_payer',CASE WHEN vendor THEN 'vendor' ELSE 'customer' END,'policy',jsonb_build_object('pays_delivery_fee',s.pays_delivery_fee,'free_delivery_above',s.free_delivery_above,'mode',q->>'mode','eligible_subtotal',_subtotal));
END $function$;
