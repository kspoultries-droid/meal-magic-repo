-- Delivery system sync (2026-12-20)
-- 1. Auto rider search for grocery/Bazar cart orders and ration lists now measures riders from the shop's
--    pickup pin (it was NULL, so any rider in the city could be offered) and skips riders whose recorded
--    capacity is below the order's billable weight; such orders stay 'stuck' for manual staff assignment.
--    Food dispatch is unchanged.
-- 2. Other-city quotes: a vehicle route applies only when linked to the destination city and only for loads
--    the courier rate card does not cover; unlinked routes no longer match every city.
-- 3. A courier parcel no rate card covers needs a staff quote instead of the destination city's local flat fee.
COMMENT ON COLUMN public.cities.delivery_fee IS 'Backup local fee: used only when no active rider/loader rate card matches. Never used for courier parcels.';
COMMENT ON COLUMN public.intercity_routes.to_city_id IS 'Destination city. NULL = reference fare only; such a route is never applied at checkout.';

CREATE OR REPLACE FUNCTION public.dispatch_next_rider(_kind text, _order_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE o record; city uuid; plat double precision; plng double precision; rd record; offer uuid; tries int; maxkm numeric; wt numeric;
BEGIN
 IF NOT public.delivery_dispatch_ready(_kind,_order_id) THEN RETURN NULL; END IF;
 IF _kind='food' THEN SELECT ord.*,r.name pickup,r.pickup_lat plat,r.pickup_lng plng INTO o FROM orders ord LEFT JOIN restaurants r ON r.id=ord.restaurant_id WHERE ord.id=_order_id FOR UPDATE OF ord;
 ELSIF _kind='grocery_cart' THEN SELECT ord.*,s.name pickup,s.pickup_lat plat,s.pickup_lng plng INTO o FROM grocery_cart_orders ord JOIN grocery_stores s ON s.id=ord.store_id WHERE ord.id=_order_id FOR UPDATE OF ord; IF FOUND THEN wt:=o.billable_weight_kg; END IF;
 ELSIF _kind='grocery_list' THEN SELECT ord.*,s.name pickup,s.city_id,s.pickup_lat plat,s.pickup_lng plng INTO o FROM grocery_list_orders ord JOIN grocery_stores s ON s.id=ord.store_id WHERE ord.id=_order_id FOR UPDATE OF ord; IF FOUND THEN wt:=o.delivery_weight_kg; END IF;
 ELSE RETURN NULL; END IF;
 IF o.rider_id IS NOT NULL THEN RETURN NULL; END IF;
 city:=o.city_id; plat:=o.plat; plng:=o.plng;
 SELECT max_dispatch_km INTO maxkm FROM cities WHERE id=city AND auto_dispatch;
 IF NOT FOUND THEN RETURN NULL; END IF;
 IF EXISTS(SELECT 1 FROM delivery_offers WHERE order_kind=_kind AND order_id=_order_id AND status='offered' AND expires_at>now()) THEN RETURN NULL; END IF;
 UPDATE delivery_offers SET status='expired',responded_at=COALESCE(responded_at,now()) WHERE order_kind=_kind AND order_id=_order_id AND status='offered' AND expires_at<=now();
 SELECT count(DISTINCT rider_id) INTO tries FROM delivery_offers WHERE order_kind=_kind AND order_id=_order_id;
 IF tries<3 THEN
 FOR rd IN SELECT r.id FROM riders r WHERE r.city_id=city AND public.rider_dispatch_idle(r.id) AND NOT EXISTS(SELECT 1 FROM delivery_offers d WHERE d.rider_id=r.id AND d.order_kind=_kind AND d.order_id=_order_id) AND (plat IS NULL OR haversine_km(r.current_lat,r.current_lng,plat,plng)<=COALESCE(maxkm,15)) AND (wt IS NULL OR COALESCE(r.capacity_kg,15)>=wt) ORDER BY CASE WHEN plat IS NULL THEN 0 ELSE haversine_km(r.current_lat,r.current_lng,plat,plng) END,r.last_seen_at DESC FOR UPDATE SKIP LOCKED LOOP
 BEGIN
 INSERT INTO delivery_offers(order_id,order_kind,rider_id,distance_km,pickup_name,dropoff_address,total_amount,delivery_fee,expires_at) SELECT _order_id,_kind,rd.id,CASE WHEN plat IS NULL THEN NULL ELSE haversine_km(r.current_lat,r.current_lng,plat,plng) END,o.pickup,o.delivery_address,o.total_amount,COALESCE(o.delivery_fee,0),now()+interval '45 seconds' FROM riders r WHERE r.id=rd.id RETURNING id INTO offer;
 EXCEPTION WHEN OTHERS THEN offer:=NULL; END;
 EXIT WHEN offer IS NOT NULL;
 END LOOP; END IF;
 IF _kind='food' THEN UPDATE orders SET dispatch_state=CASE WHEN offer IS NOT NULL THEN 'offered' ELSE 'stuck' END WHERE id=_order_id;
 ELSIF _kind='grocery_cart' THEN UPDATE grocery_cart_orders SET dispatch_state=CASE WHEN offer IS NOT NULL THEN 'offered' ELSE 'stuck' END WHERE id=_order_id;
 ELSE UPDATE grocery_list_orders SET dispatch_state=CASE WHEN offer IS NOT NULL THEN 'offered' ELSE 'stuck' END WHERE id=_order_id; END IF;
 RETURN offer;
END $function$;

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
  v_bazar_limit numeric;
  v_bazar_far boolean := false;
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
  IF _store_kind = 'wholesale' AND _city_id IS NOT DISTINCT FROM v_store_city
     AND v_lat IS NOT NULL AND v_lng IS NOT NULL AND _lat IS NOT NULL AND _lng IS NOT NULL THEN
    SELECT bazar_max_km INTO v_bazar_limit FROM public.cities WHERE id = v_store_city;
    v_bazar_limit := COALESCE(v_bazar_limit, 25);
    IF v_km > v_bazar_limit THEN
      IF NOT COALESCE(v_nationwide, false) THEN
        RAISE EXCEPTION 'This shop does not deliver this far (% km, limit % km)', round(v_km,1), v_bazar_limit;
      END IF;
      v_bazar_far := true;
    END IF;
  END IF;
  -- Decide the mode
  IF v_bazar_far THEN
    v_mode := 'courier';
  ELSIF _city_id IS NOT NULL AND v_store_city IS NOT NULL AND _city_id <> v_store_city THEN
    -- Another city: a parcel the courier rate card covers goes by courier. A heavier load uses a
    -- vehicle route only when that route is linked to this exact destination city and its vehicle
    -- can carry the weight; a route without a linked city is a reference fare and never matches.
    v_mode := CASE
      WHEN EXISTS (
        SELECT 1 FROM public.delivery_rate_cards c
        WHERE c.is_active AND c.mode = 'courier'
          AND (c.city_id = _city_id OR c.city_id IS NULL)
          AND (c.max_weight_kg IS NULL OR v_weight <= c.max_weight_kg)
      ) THEN 'courier'
      WHEN EXISTS (
        SELECT 1 FROM public.intercity_routes r
        LEFT JOIN public.vehicle_types vt ON vt.id = r.vehicle_type_id
        WHERE r.from_city_id = v_store_city AND r.is_active AND r.to_city_id = _city_id
          AND (vt.id IS NULL OR vt.capacity_kg >= v_weight)
      ) THEN 'intercity'
      ELSE 'courier' END;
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
    WHERE r.from_city_id = v_store_city AND r.is_active AND r.to_city_id = _city_id
      AND (vt.id IS NULL OR vt.capacity_kg >= v_weight)
    ORDER BY r.flat_fee + r.per_kg_fee * v_weight, r.distance_km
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

    IF v_card.id IS NULL AND v_mode = 'courier' THEN
      -- No courier rate covers this weight: staff must price it; never charge a city's local flat fee for a parcel.
      v_fee := 0;
      v_needs_quote := true;
    ELSIF v_card.id IS NULL THEN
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
