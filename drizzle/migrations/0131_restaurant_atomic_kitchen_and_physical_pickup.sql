CREATE OR REPLACE FUNCTION public.restaurant_order_action(_order_id uuid, _action text, _expected_status text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.orders%ROWTYPE; mode text; target text; newly_accepted boolean:=false;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 SELECT * INTO o FROM public.orders WHERE id=_order_id FOR UPDATE;
 IF o.id IS NULL THEN RAISE EXCEPTION 'Order unavailable'; END IF;
 IF NOT public.staff_enabled(auth.uid()) OR NOT (public.owns_restaurant(auth.uid(),o.restaurant_id) OR public.has_role(auth.uid(),'admin')) THEN RAISE EXCEPTION 'Restaurant access required'; END IF;
 IF _action IS NULL OR _action NOT IN ('accept','ready','complete','cancel') OR _expected_status IS NULL THEN RAISE EXCEPTION 'Invalid restaurant action'; END IF;
 SELECT delivery_mode INTO mode FROM public.restaurants WHERE id=o.restaurant_id;
 target:=CASE _action WHEN 'accept' THEN 'preparing' WHEN 'ready' THEN 'delivering' WHEN 'complete' THEN 'delivered' ELSE 'cancelled' END;
 IF NOT ((_action='accept' AND _expected_status IN ('pending','confirmed')) OR (_action='ready' AND _expected_status IN ('confirmed','preparing')) OR (_action='complete' AND _expected_status='delivering') OR (_action='cancel' AND _expected_status IN ('pending','confirmed','preparing'))) THEN RAISE EXCEPTION 'Invalid restaurant transition'; END IF;
 IF _action='complete' AND (o.rider_id IS NOT NULL OR coalesce(mode,'platform') NOT IN ('self','both')) THEN RAISE EXCEPTION 'Assigned rider or platform delivery cannot be completed by restaurant'; END IF;
 -- An exact duplicate is harmless; obsolete actions never undo later progress.
 IF o.status=target THEN RETURN jsonb_build_object('id',o.id,'status',o.status,'newly_accepted',false); END IF;
 IF o.status IS DISTINCT FROM _expected_status THEN RAISE EXCEPTION 'Order changed; refresh and retry'; END IF;
 IF o.picked_up_at IS NOT NULL OR coalesce(o.delivery_stage,'assigned') IN ('picked_up','arrived_customer','delivered','return_pending','returned_to_store') THEN RAISE EXCEPTION 'Order is in rider custody'; END IF;
 IF _action='accept' AND o.status='pending' THEN
   UPDATE public.orders SET status='confirmed' WHERE id=o.id;
   newly_accepted:=true;
 END IF;
 IF _action='ready' AND o.status='confirmed' THEN UPDATE public.orders SET status='preparing' WHERE id=o.id; END IF;
 UPDATE public.orders SET status=target WHERE id=o.id;
 RETURN jsonb_build_object('id',o.id,'status',target,'newly_accepted',newly_accepted);
END $$;
REVOKE ALL ON FUNCTION public.restaurant_order_action(uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.restaurant_order_action(uuid,text,text) TO authenticated;

-- Physical handover is an assigned rider's attestation, not an elapsed-time readiness guess.
DO $patch$
DECLARE d text; old_check text := $find$IF o.delivery_stage<>'arrived_pickup' OR NOT ((_kind='food' AND o.status='delivering') OR (_kind<>'food' AND delivery_dispatch_ready(_kind,_order_id))) THEN RAISE EXCEPTION 'دکان پر پہنچنا اور سامان تیار ہونا ضروری ہے'; END IF;$find$;
BEGIN
 d:=pg_get_functiondef('public.rider_delivery_action(text,uuid,text,double precision,double precision,numeric,text)'::regprocedure);
 IF position(old_check in d)=0 THEN RAISE EXCEPTION 'Unexpected pickup contract'; END IF;
 d:=replace(d,old_check,$replace$IF o.delivery_stage<>'arrived_pickup' OR NOT ((_kind='food' AND o.status IN ('confirmed','preparing','delivering')) OR (_kind<>'food' AND delivery_dispatch_ready(_kind,_order_id))) THEN RAISE EXCEPTION 'دکان پر پہنچنا اور سامان تیار ہونا ضروری ہے'; END IF;
 IF _kind='food' AND o.status IN ('confirmed','preparing') THEN
   IF o.status='confirmed' THEN UPDATE public.orders SET status='preparing' WHERE id=_order_id; END IF;
   UPDATE public.orders SET status='delivering' WHERE id=_order_id;
   INSERT INTO public.order_events(order_id,order_type,event_type,from_value,to_value,actor_id,source,note)
   VALUES(_order_id,'food','status',o.status,'delivering',auth.uid(),'rider','Physical food handover confirmed by assigned rider');
 END IF;$replace$);
 EXECUTE d;
END $patch$;
