-- Live ready-only dispatch snapshot; test fixtures only.
CREATE OR REPLACE FUNCTION public.delivery_dispatch_ready(_kind text, _id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
SELECT CASE _kind
 WHEN 'food' THEN EXISTS(SELECT 1 FROM orders o WHERE o.id=_id AND public.food_delivery_block_reason(o.restaurant_id,o.city_id,o.delivery_lat,o.delivery_lng) IS NULL AND o.status IN ('confirmed','preparing','delivering') AND COALESCE(o.delivery_mode_calc,'rider') NOT IN ('courier','intercity') AND (o.status='delivering' OR COALESCE(o.ready_at,COALESCE(o.accepted_at,o.created_at)+make_interval(mins=>COALESCE(o.prep_minutes,15)))<=now()+interval '8 minutes' OR EXISTS(SELECT 1 FROM delivery_offers d WHERE d.order_id=o.id AND d.order_kind='food' AND d.manual AND d.status IN ('offered','accepted'))))
 WHEN 'grocery_cart' THEN EXISTS(SELECT 1 FROM grocery_cart_orders o WHERE o.id=_id AND o.status IN ('ready_for_pickup','ready') AND COALESCE(o.delivery_method,'local_rider')<>'courier' AND COALESCE(o.delivery_mode_calc,'rider') NOT IN ('courier','intercity') AND NOT EXISTS(SELECT 1 FROM grocery_order_items i WHERE i.order_id=o.id AND i.approval_status='pending_customer'))
 WHEN 'grocery_list' THEN EXISTS(SELECT 1 FROM grocery_list_orders o WHERE o.id=_id AND o.status IN ('ready_for_pickup','ready') AND o.total_amount IS NOT NULL AND o.total_amount>0)
 ELSE false END;
$function$
;
