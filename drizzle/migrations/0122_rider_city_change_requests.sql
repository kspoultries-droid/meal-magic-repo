CREATE TABLE public.rider_city_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rider_id uuid NOT NULL REFERENCES public.riders(id) ON DELETE CASCADE,
  from_city_id uuid REFERENCES public.cities(id),
  to_city_id uuid NOT NULL REFERENCES public.cities(id),
  reason text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  decided_by uuid,
  decided_at timestamptz,
  decision_note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX rider_city_requests_one_pending ON public.rider_city_requests(rider_id) WHERE status='pending';
ALTER TABLE public.rider_city_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "rider or staff read city requests" ON public.rider_city_requests FOR SELECT TO authenticated
  USING (rider_id = auth.uid() OR public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'rider_supervisor'));

CREATE OR REPLACE FUNCTION public.rider_active_delivery_count(_rider uuid) RETURNS int
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT ((SELECT count(*) FROM orders WHERE rider_id=_rider AND status NOT IN ('delivered','completed','cancelled'))
   + (SELECT count(*) FROM grocery_cart_orders WHERE rider_id=_rider AND status NOT IN ('delivered','completed','cancelled'))
   + (SELECT count(*) FROM grocery_list_orders WHERE rider_id=_rider AND status NOT IN ('delivered','completed','cancelled')))::int
$$;
REVOKE EXECUTE ON FUNCTION public.rider_active_delivery_count(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.request_rider_city_change(_to_city uuid, _reason text DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _from uuid; _due numeric; _id uuid;
BEGIN
  SELECT city_id INTO _from FROM riders WHERE id=auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_RIDER'; END IF;
  IF _to_city IS NULL OR NOT EXISTS (SELECT 1 FROM cities WHERE id=_to_city) THEN RAISE EXCEPTION 'INVALID_CITY'; END IF;
  IF _to_city = _from THEN RAISE EXCEPTION 'SAME_CITY'; END IF;
  SELECT cash_due INTO _due FROM get_rider_summary();
  IF COALESCE(_due,0) > 0 THEN RAISE EXCEPTION 'CASH_DUE'; END IF;
  IF rider_active_delivery_count(auth.uid()) > 0 THEN RAISE EXCEPTION 'ACTIVE_ORDER'; END IF;
  INSERT INTO rider_city_requests(rider_id, from_city_id, to_city_id, reason)
  VALUES (auth.uid(), _from, _to_city, left(nullif(trim(_reason),''),300)) RETURNING id INTO _id;
  RETURN _id;
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'PENDING_EXISTS';
END $$;
REVOKE EXECUTE ON FUNCTION public.request_rider_city_change(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_rider_city_change(uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.decide_rider_city_change(_request uuid, _approve boolean, _note text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r rider_city_requests%ROWTYPE;
BEGIN
  IF NOT (has_role(auth.uid(),'admin') OR has_role(auth.uid(),'rider_supervisor')) THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  SELECT * INTO r FROM rider_city_requests WHERE id=_request FOR UPDATE;
  IF NOT FOUND OR r.status <> 'pending' THEN RAISE EXCEPTION 'NOT_PENDING'; END IF;
  IF _approve THEN
    IF rider_active_delivery_count(r.rider_id) > 0 THEN RAISE EXCEPTION 'ACTIVE_ORDER'; END IF;
    PERFORM set_config('app.rider_city_change','on',true);
    UPDATE riders SET city_id=r.to_city_id, is_available=false WHERE id=r.rider_id;
    PERFORM set_config('app.rider_city_change','off',true);
  END IF;
  UPDATE rider_city_requests SET status=CASE WHEN _approve THEN 'approved' ELSE 'rejected' END,
    decided_by=auth.uid(), decided_at=now(), decision_note=left(nullif(trim(_note),''),300) WHERE id=_request;
END $$;
REVOKE EXECUTE ON FUNCTION public.decide_rider_city_change(uuid,boolean,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decide_rider_city_change(uuid,boolean,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.guard_rider_city() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF OLD.city_id IS NOT NULL AND NEW.city_id IS DISTINCT FROM OLD.city_id
     AND auth.uid() IS NOT NULL AND auth.uid() = OLD.id
     AND COALESCE(current_setting('app.rider_city_change', true),'') <> 'on'
     AND NOT has_role(auth.uid(),'admin') THEN
    NEW.city_id := OLD.city_id;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER b_guard_rider_city BEFORE UPDATE OF city_id ON public.riders FOR EACH ROW EXECUTE FUNCTION public.guard_rider_city();