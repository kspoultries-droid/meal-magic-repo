-- Live definitions (2026-12-15) of the functions the food wallet cash migration patches; loaded only by tools/test_order_wallet_postgres.py.
CREATE OR REPLACE FUNCTION public.post_ledger_txn(_txn_kind text, _order_kind text, _order_id uuid, _lines jsonb, _description text DEFAULT NULL::text, _currency character DEFAULT 'PKR'::bpchar)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _txn uuid; _dr numeric(14,2) := 0; _cr numeric(14,2) := 0; _l jsonb;
BEGIN
  IF _lines IS NULL OR jsonb_array_length(_lines) = 0 THEN RETURN NULL; END IF;
  FOR _l IN SELECT * FROM jsonb_array_elements(_lines) LOOP
    IF (_l->>'direction') = 'debit'
      THEN _dr := _dr + ROUND(COALESCE((_l->>'amount')::numeric,0), 2);
      ELSE _cr := _cr + ROUND(COALESCE((_l->>'amount')::numeric,0), 2);
    END IF;
  END LOOP;
  IF _dr <> _cr THEN
    RAISE EXCEPTION 'Unbalanced ledger transaction: debits % <> credits %', _dr, _cr;
  END IF;
  IF _dr = 0 THEN RETURN NULL; END IF;

  INSERT INTO public.ledger_transactions (txn_kind, order_kind, order_id, currency, description, created_by)
  VALUES (_txn_kind, _order_kind, _order_id, _currency, _description, auth.uid())
  ON CONFLICT DO NOTHING
  RETURNING id INTO _txn;
  IF _txn IS NULL THEN RETURN NULL; END IF;  -- already posted (idempotent)

  INSERT INTO public.ledger_entries (txn_id, account_code, party_id, direction, amount, currency, memo)
  SELECT _txn, l->>'account', NULLIF(l->>'party','')::uuid, l->>'direction',
         ROUND((l->>'amount')::numeric, 2), _currency, l->>'memo'
  FROM jsonb_array_elements(_lines) l
  WHERE ROUND(COALESCE((l->>'amount')::numeric,0),2) > 0;

  RETURN _txn;
END; $function$;
CREATE OR REPLACE FUNCTION public.settle_order_on_delivery()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.status = 'delivered' AND OLD.status IS DISTINCT FROM 'delivered' THEN
    IF NEW.rider_id IS NOT NULL THEN
      IF COALESCE(NEW.payment_method,'cod') = 'cod' THEN
        PERFORM set_config('app.bypass_rider_guard','on', true);
        UPDATE public.riders SET wallet_balance = COALESCE(wallet_balance,0) + COALESCE(NEW.total_amount,0), updated_at = now()
          WHERE id = NEW.rider_id;
        PERFORM set_config('app.bypass_rider_guard','off', true);
      END IF;
      PERFORM public.record_rider_earning('food', NEW.id, NEW.rider_id);
    END IF;
    IF COALESCE(NEW.payment_method, 'cod') = 'cod' THEN
      NEW.payment_status := 'paid';
    END IF;
  END IF;
  RETURN NEW;
END; $function$;
CREATE OR REPLACE FUNCTION public.zz_post_order_financials()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _kind text; _total numeric(14,2); _orig numeric(14,2); _fee numeric(14,2); _comm numeric(14,2) := 0;
  _vendor uuid; _rider_pay numeric(14,2) := 0; _method text; _lines jsonb; _pay uuid;
BEGIN
  _kind := CASE TG_TABLE_NAME WHEN 'orders' THEN 'food' ELSE 'grocery_cart' END;
  _method := lower(COALESCE(NEW.payment_method,'cod'));
  _orig := ROUND(COALESCE(NEW.total_amount,0),2);
  IF TG_TABLE_NAME = 'grocery_cart_orders' THEN
    _total := ROUND(COALESCE((to_jsonb(NEW)->>'final_amount')::numeric, NEW.total_amount, 0),2);
  ELSE
    _total := _orig;
  END IF;
  _fee := ROUND(COALESCE(NEW.delivery_fee,0),2);

  IF NEW.status IN ('delivered','completed') AND COALESCE(OLD.status,'') NOT IN ('delivered','completed') THEN
    SELECT commission, vendor_id INTO _comm, _vendor
      FROM public.platform_commissions WHERE order_id = NEW.id AND (order_kind = _kind OR (_kind='grocery_cart' AND order_kind IN ('grocery','wholesale')));
    _comm := ROUND(COALESCE(_comm,0),2);
    SELECT ROUND(COALESCE(amount,0),2) INTO _rider_pay
      FROM public.rider_earnings WHERE order_id = NEW.id AND (order_kind = _kind OR (_kind='grocery_cart' AND order_kind IN ('grocery','wholesale')));
    _rider_pay := COALESCE(_rider_pay,0);

    _lines := jsonb_build_array(
      jsonb_build_object('account', CASE WHEN _method='cod' THEN 'rider_cash_in_hand' ELSE 'bank_cash' END,
                         'party', COALESCE(NEW.rider_id::text,''), 'direction','debit','amount', _total, 'memo','order collection'),
      jsonb_build_object('account','vendor_payable','party', COALESCE(_vendor::text,''), 'direction','credit',
                         'amount', GREATEST(0, _total + COALESCE((to_jsonb(NEW)->>'platform_delivery_subsidy')::numeric,0) - _fee - _comm), 'memo','vendor payable'),
      jsonb_build_object('account','commission_revenue','direction','credit','amount', _comm, 'memo','platform commission'),
      jsonb_build_object('account','delivery_revenue','direction','credit','amount', _fee, 'memo','delivery fee')
    );
    IF COALESCE((to_jsonb(NEW)->>'platform_delivery_subsidy')::numeric,0) > 0 THEN
      _lines := _lines || jsonb_build_array(jsonb_build_object('account','discount_expense','direction','debit','amount', ROUND((to_jsonb(NEW)->>'platform_delivery_subsidy')::numeric,2), 'memo','first order delivery promotion'));
    END IF;
    PERFORM public.post_ledger_txn('order_settlement', _kind, NEW.id, _lines, 'Order settled on delivery');

    IF _rider_pay > 0 THEN
      PERFORM public.post_ledger_txn('rider_earning', _kind, NEW.id, jsonb_build_array(
        jsonb_build_object('account','rider_pay_expense','party', COALESCE(NEW.rider_id::text,''), 'direction','debit','amount', _rider_pay),
        jsonb_build_object('account','rider_payable','party', COALESCE(NEW.rider_id::text,''), 'direction','credit','amount', _rider_pay)
      ), 'Rider earning accrued');
    END IF;

    IF _method = 'cod' AND NEW.rider_id IS NOT NULL AND _total > 0 THEN
      INSERT INTO public.rider_cash_journal (rider_id, entry_type, order_kind, order_id, amount, note)
      VALUES (NEW.rider_id, 'collected', _kind, NEW.id, _total, 'COD collected on delivery')
      ON CONFLICT DO NOTHING;
    END IF;

    UPDATE public.payments
      SET status = 'captured', captured_at = COALESCE(captured_at, now()), amount = _total
      WHERE order_kind = _kind AND order_id = NEW.id AND status <> 'captured';

    IF _method <> 'cod' AND _total < _orig THEN
      SELECT id INTO _pay FROM public.payments WHERE order_id = NEW.id AND (order_kind = _kind OR (_kind='grocery_cart' AND order_kind IN ('grocery','wholesale')));
      INSERT INTO public.refunds (payment_id, order_kind, order_id, customer_id, amount, refund_type, reason, status, initiated_by)
      SELECT _pay, _kind, NEW.id, NEW.customer_id, ROUND(_orig - _total,2), 'partial', 'Fulfilment adjustment', 'completed', NULL
      WHERE NOT EXISTS (
        SELECT 1 FROM public.refunds r
        WHERE r.order_kind = _kind AND r.order_id = NEW.id AND r.reason = 'Fulfilment adjustment');
    END IF;
  END IF;

  IF NEW.status = 'cancelled' AND COALESCE(OLD.status,'') <> 'cancelled' THEN
    UPDATE public.payments
      SET status = CASE WHEN status = 'captured' THEN 'refunded' ELSE 'cancelled' END
      WHERE order_id = NEW.id AND (order_kind = _kind OR (_kind='grocery_cart' AND order_kind IN ('grocery','wholesale')));
  END IF;

  RETURN NEW;
END; $function$;
CREATE OR REPLACE FUNCTION public.rider_cash_due(_rider uuid)
 RETURNS numeric
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE amt numeric;
BEGIN
 IF auth.uid() IS NOT NULL AND auth.uid() IS DISTINCT FROM _rider AND NOT (has_role(auth.uid(),'admin') OR has_role(auth.uid(),'support')) THEN RAISE EXCEPTION 'not authorized'; END IF;
 SELECT GREATEST(0,COALESCE(sum(cash),0)-(SELECT COALESCE(sum(amount),0) FROM rider_remittances WHERE rider_id=_rider AND status IN ('approved','pending'))) INTO amt FROM (
 SELECT COALESCE(cash_received,CASE WHEN payment_method='cod' THEN total_amount ELSE 0 END) cash FROM orders WHERE rider_id=_rider AND status IN ('delivered','completed') UNION ALL
 SELECT COALESCE(cash_received,CASE WHEN payment_method='cod' THEN COALESCE(final_amount,total_amount) ELSE 0 END) FROM grocery_cart_orders WHERE rider_id=_rider AND status IN ('delivered','completed') UNION ALL
 SELECT COALESCE(cash_received,CASE WHEN payment_method='cod' THEN total_amount ELSE 0 END) FROM grocery_list_orders WHERE rider_id=_rider AND status IN ('delivered','completed')) q;
 RETURN amt;
END $function$;
CREATE OR REPLACE FUNCTION public.get_rider_summary()
 RETURNS TABLE(today_deliveries integer, today_earnings numeric, total_deliveries integer, total_earnings numeric, cash_collected numeric, remitted numeric, pending_remit numeric, cash_due numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
WITH o AS (
 SELECT COALESCE(cash_received,CASE WHEN payment_method='cod' THEN total_amount ELSE 0 END) cash,COALESCE(delivered_at,updated_at) at FROM orders WHERE rider_id=auth.uid() AND status IN ('delivered','completed')
 UNION ALL SELECT COALESCE(cash_received,CASE WHEN payment_method='cod' THEN COALESCE(final_amount,total_amount) ELSE 0 END),COALESCE(delivered_at,updated_at) FROM grocery_cart_orders WHERE rider_id=auth.uid() AND status IN ('delivered','completed')
 UNION ALL SELECT COALESCE(cash_received,CASE WHEN payment_method='cod' THEN total_amount ELSE 0 END),COALESCE(delivered_at,updated_at) FROM grocery_list_orders WHERE rider_id=auth.uid() AND status IN ('delivered','completed')
),e AS(SELECT amount,created_at FROM rider_earnings WHERE rider_id=auth.uid() AND status NOT IN ('cancelled','needs_review')),r AS(SELECT COALESCE(sum(amount) FILTER(WHERE status='approved'),0) remitted,COALESCE(sum(amount) FILTER(WHERE status='pending'),0) pending FROM rider_remittances WHERE rider_id=auth.uid())
SELECT (SELECT count(*) FROM o WHERE (at AT TIME ZONE 'Asia/Karachi')::date=(now() AT TIME ZONE 'Asia/Karachi')::date)::int,(SELECT COALESCE(sum(amount),0) FROM e WHERE (created_at AT TIME ZONE 'Asia/Karachi')::date=(now() AT TIME ZONE 'Asia/Karachi')::date),(SELECT count(*) FROM o)::int,(SELECT COALESCE(sum(amount),0) FROM e),(SELECT COALESCE(sum(cash),0) FROM o),r.remitted,r.pending,GREATEST(0,(SELECT COALESCE(sum(cash),0) FROM o)-r.remitted-r.pending) FROM r;
$function$;
CREATE OR REPLACE FUNCTION public.rider_operations_report(_days integer DEFAULT 7)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE result jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT (has_permission(auth.uid(),'dispatch') OR has_permission(auth.uid(),'dispatch') OR has_permission(auth.uid(),'finance')) THEN RAISE EXCEPTION 'نگرانی کی اجازت ضروری ہے'; END IF;
 WITH o AS (
 SELECT 'food' kind,id,status,rider_id,delivery_stage,delivery_failure_reason,return_requested_at,created_at,ready_at,rider_arrived_at,picked_up_at,arrived_customer_at,delivered_at,cash_received,COALESCE(total_amount,0) total,payment_method FROM orders WHERE public.staff_city_allowed(city_id) AND created_at>=now()-make_interval(days=>LEAST(GREATEST(_days,1),30))
 UNION ALL SELECT 'grocery_cart',id,status,rider_id,delivery_stage,delivery_failure_reason,return_requested_at,created_at,ready_at,rider_arrived_at,picked_up_at,arrived_customer_at,delivered_at,cash_received,COALESCE(final_amount,total_amount,0),payment_method FROM grocery_cart_orders WHERE public.staff_city_allowed(city_id) AND created_at>=now()-make_interval(days=>LEAST(GREATEST(_days,1),30))
 UNION ALL SELECT 'grocery_list',id,status,rider_id,delivery_stage,delivery_failure_reason,return_requested_at,created_at,ready_at,rider_arrived_at,picked_up_at,arrived_customer_at,delivered_at,cash_received,COALESCE(total_amount,0),payment_method FROM grocery_list_orders WHERE public.staff_order_allowed('orders','grocery_list',id) AND created_at>=now()-make_interval(days=>LEAST(GREATEST(_days,1),30))
 ), f AS (SELECT status,count(*) n FROM delivery_offers WHERE public.staff_city_allowed(public.staff_order_city(order_kind,order_id)) AND created_at>=now()-make_interval(days=>LEAST(GREATEST(_days,1),30)) GROUP BY status),r AS(SELECT order_kind,order_id,id,rider_id,status,distance_km FROM rider_earnings WHERE public.staff_rider_allowed('finance',rider_id) AND status='needs_review')
 SELECT jsonb_build_object('mode','supervised_single','period_days',LEAST(GREATEST(_days,1),30),'offers',COALESCE((SELECT jsonb_object_agg(status,n) FROM f),'{}'::jsonb),'pickup_wait_minutes',(SELECT round(avg(extract(epoch FROM picked_up_at-rider_arrived_at)/60)::numeric,1) FROM o WHERE picked_up_at>=rider_arrived_at),'ready_wait_minutes',(SELECT round(avg(extract(epoch FROM picked_up_at-ready_at)/60)::numeric,1) FROM o WHERE picked_up_at>=ready_at),'delivery_minutes',(SELECT round(avg(extract(epoch FROM delivered_at-picked_up_at)/60)::numeric,1) FROM o WHERE delivered_at>=picked_up_at),'cash_mismatches',(SELECT count(*) FROM o WHERE cash_received IS NOT NULL AND round(cash_received,2)<>round(CASE WHEN payment_method='cod' THEN total ELSE 0 END,2)),'accounting_reviews',(SELECT count(*) FROM r),'returns',COALESCE((SELECT jsonb_agg(to_jsonb(x)) FROM (SELECT kind,id,rider_id,delivery_failure_reason,return_requested_at FROM o WHERE delivery_stage='return_pending' ORDER BY return_requested_at LIMIT 50) x),'[]'::jsonb),'review_rows',COALESCE((SELECT jsonb_agg(to_jsonb(x)) FROM (SELECT * FROM r LIMIT 50) x),'[]'::jsonb),'services',COALESCE((SELECT jsonb_agg(to_jsonb(x)) FROM (SELECT kind,count(*) orders,count(*) FILTER(WHERE status='cancelled') cancelled,count(*) FILTER(WHERE delivered_at IS NOT NULL) delivered,count(*) FILTER(WHERE status NOT IN ('delivered','completed','cancelled','returned_to_store') AND ready_at<now()-interval '10 minutes' AND picked_up_at IS NULL) waiting_over_10min FROM o GROUP BY kind) x),'[]'::jsonb)) INTO result;
 RETURN result;
END $function$;
CREATE OR REPLACE FUNCTION public.guard_safe_rider_assignment()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE k text; oid uuid; c uuid; w numeric; pm text; amount numeric; r public.riders%ROWTYPE; staff boolean; reason text;
BEGIN
 IF TG_TABLE_NAME='delivery_offers' THEN
 k:=NEW.order_kind; oid:=NEW.order_id;
 IF TG_OP='UPDATE' OR NEW.status NOT IN ('offered','accepted') THEN RETURN NEW; END IF;
 ELSE
 k:=CASE TG_TABLE_NAME WHEN 'orders' THEN 'food' WHEN 'grocery_cart_orders' THEN 'grocery_cart' ELSE 'grocery_list' END; oid:=NEW.id;
 IF NEW.rider_id IS NULL THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' THEN IF NEW.rider_id IS NOT DISTINCT FROM OLD.rider_id THEN RETURN NEW; END IF; END IF;
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('rider-capacity:'||NEW.rider_id::text,0));
 staff := auth.uid() IS NOT NULL AND auth.uid() IS DISTINCT FROM NEW.rider_id AND public.is_staff(auth.uid());
 reason := public.rider_assign_block_reason(NEW.rider_id,k,oid,staff);
 IF reason IS NOT NULL THEN RAISE EXCEPTION '%', reason; END IF;
 IF TG_TABLE_NAME='delivery_offers' AND k='food' AND auth.uid() IS NOT NULL AND public.is_staff(auth.uid()) AND EXISTS(SELECT 1 FROM orders WHERE id=oid AND status IN ('confirmed','preparing','delivering')) THEN NEW.manual:=true;
 ELSIF NOT (staff AND k='food') AND NOT public.delivery_dispatch_ready(k,oid) THEN RAISE EXCEPTION 'آرڈر ابھی پک اَپ کے لیے تیار نہیں'; END IF;
 IF k='food' THEN SELECT city_id,COALESCE(billable_weight_kg,0),payment_method,total_amount INTO c,w,pm,amount FROM orders WHERE id=oid;
 ELSIF k='grocery_cart' THEN SELECT city_id,COALESCE(billable_weight_kg,0),payment_method,COALESCE(final_amount,total_amount) INTO c,w,pm,amount FROM grocery_cart_orders WHERE id=oid;
 ELSE SELECT s.city_id,0,o.payment_method,o.total_amount INTO c,w,pm,amount FROM grocery_list_orders o JOIN grocery_stores s ON s.id=o.store_id WHERE o.id=oid; END IF;
 SELECT * INTO r FROM riders WHERE id=NEW.rider_id;
 IF c IS NOT NULL AND r.city_id IS NULL THEN
   UPDATE riders SET city_id=c WHERE id=r.id; r.city_id:=c;
 END IF;
 IF c IS NOT NULL AND r.city_id IS DISTINCT FROM c THEN RAISE EXCEPTION 'رائیڈر اسی شہر کا ہونا ضروری ہے'; END IF;
 IF COALESCE(r.capacity_kg,(SELECT capacity_kg FROM vehicle_types WHERE id=r.vehicle_type_id),15)<w THEN RAISE EXCEPTION 'رائیڈر کی وزن گنجائش ناکافی ہے'; END IF;
 IF lower(COALESCE(pm,'cod'))='cod' AND public.rider_cash_outstanding(r.id)+COALESCE(amount,0)>public.rider_cash_limit() THEN RAISE EXCEPTION 'رائیڈر کی نقد حد پوری ہو چکی ہے'; END IF;
 IF TG_TABLE_NAME='delivery_offers' THEN NEW.is_batch:=false; END IF;
 RETURN NEW;
END $function$;
CREATE OR REPLACE FUNCTION public.rider_delivery_action(_kind text, _order_id uuid, _action text, _lat double precision DEFAULT NULL::double precision, _lng double precision DEFAULT NULL::double precision, _cash numeric DEFAULT NULL::numeric, _reason text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE tbl text; o record; destlat double precision; destlng double precision; expected numeric; newstatus text; newstage text;
BEGIN
 IF auth.uid() IS NULL OR NOT has_role(auth.uid(),'rider') THEN RAISE EXCEPTION 'رائیڈر کی اجازت ضروری ہے'; END IF;
 tbl:=CASE _kind WHEN 'food' THEN 'orders' WHEN 'grocery_cart' THEN 'grocery_cart_orders' WHEN 'grocery_list' THEN 'grocery_list_orders' END;
 IF tbl IS NULL THEN RAISE EXCEPTION 'غلط آرڈر قسم'; END IF;
 IF _kind='food' THEN SELECT *,COALESCE((to_jsonb(t)->>'final_amount')::numeric,total_amount,0) payable INTO o FROM public.orders t WHERE id=(_order_id) FOR UPDATE; ELSIF _kind='grocery_cart' THEN SELECT *,COALESCE((to_jsonb(t)->>'final_amount')::numeric,total_amount,0) payable INTO o FROM public.grocery_cart_orders t WHERE id=(_order_id) FOR UPDATE; ELSIF _kind='grocery_list' THEN SELECT *,COALESCE((to_jsonb(t)->>'final_amount')::numeric,total_amount,0) payable INTO o FROM public.grocery_list_orders t WHERE id=(_order_id) FOR UPDATE; END IF;
 IF o.id IS NULL OR o.rider_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'یہ آرڈر آپ کا نہیں'; END IF;
 IF o.status IN ('delivered','completed','cancelled','returned_to_store') THEN IF _action='deliver' AND o.delivery_stage='delivered' THEN RETURN; END IF; RAISE EXCEPTION 'آرڈر بند ہو چکا ہے'; END IF;
 PERFORM set_config('app.rider_lifecycle','on',true); PERFORM set_config('app.bypass_order_guard','on',true);
 IF _action IN ('arrived_pickup','arrived_customer') THEN
 IF _action='arrived_customer' AND o.delivery_stage NOT IN ('picked_up','arrived_customer') THEN RAISE EXCEPTION 'پہلے سامان اٹھانا درج کریں'; END IF;
 IF _action='arrived_pickup' AND o.delivery_stage NOT IN ('assigned','arrived_pickup') THEN RAISE EXCEPTION 'یہ مرحلہ گزر چکا ہے'; END IF;
 IF _action='arrived_customer' THEN destlat:=o.delivery_lat; destlng:=o.delivery_lng;
 ELSIF _kind='food' THEN SELECT pickup_lat,pickup_lng INTO destlat,destlng FROM restaurants WHERE id=o.restaurant_id; ELSE SELECT pickup_lat,pickup_lng INTO destlat,destlng FROM grocery_stores WHERE id=o.store_id; END IF;
 IF destlat IS NOT NULL AND destlng IS NOT NULL THEN
 IF _lat IS NULL OR _lng IS NULL OR _lat NOT BETWEEN -90 AND 90 OR _lng NOT BETWEEN -180 AND 180 THEN RAISE EXCEPTION 'تازہ GPS ضروری ہے'; END IF;
 IF haversine_km(_lat,_lng,destlat,destlng)>0.15 THEN
 IF haversine_km(_lat,_lng,destlat,destlng)>0.5 THEN RAISE EXCEPTION 'آپ مقام سے 500 میٹر سے زیادہ دور ہیں، قریب جا کر دبائیں'; END IF;
 IF length(trim(COALESCE(_reason,'')))>=3 THEN
 INSERT INTO order_events(order_id,order_type,event_type,from_value,to_value,actor_id,source,note) VALUES(_order_id,_kind,'status',o.delivery_stage,_action,auth.uid(),'rider',left('GPS override '||round(haversine_km(_lat,_lng,destlat,destlng)::numeric,2)||' km: '||_reason,500));
 ELSE RAISE EXCEPTION 'مقام سے 150 میٹر کے اندر پہنچ کر دبائیں'; END IF; END IF; END IF;
 IF _action='arrived_pickup' THEN IF _kind='food' THEN UPDATE public.orders SET delivery_stage=_action,rider_arrived_at=COALESCE(rider_arrived_at,now()) WHERE id=_order_id; ELSIF _kind='grocery_cart' THEN UPDATE public.grocery_cart_orders SET delivery_stage=_action,rider_arrived_at=COALESCE(rider_arrived_at,now()) WHERE id=_order_id; ELSIF _kind='grocery_list' THEN UPDATE public.grocery_list_orders SET delivery_stage=_action,rider_arrived_at=COALESCE(rider_arrived_at,now()) WHERE id=_order_id; END IF; ELSE IF _kind='food' THEN UPDATE public.orders SET delivery_stage=_action,arrived_customer_at=COALESCE(arrived_customer_at,now()) WHERE id=_order_id; ELSIF _kind='grocery_cart' THEN UPDATE public.grocery_cart_orders SET delivery_stage=_action,arrived_customer_at=COALESCE(arrived_customer_at,now()) WHERE id=_order_id; ELSIF _kind='grocery_list' THEN UPDATE public.grocery_list_orders SET delivery_stage=_action,arrived_customer_at=COALESCE(arrived_customer_at,now()) WHERE id=_order_id; END IF; END IF;
 ELSIF _action='pickup' THEN
 IF o.delivery_stage='picked_up' THEN RETURN; END IF;
 IF o.delivery_stage<>'arrived_pickup' OR NOT ((_kind='food' AND o.status IN ('confirmed','preparing','delivering')) OR (_kind<>'food' AND delivery_dispatch_ready(_kind,_order_id))) THEN RAISE EXCEPTION 'دکان پر پہنچنا اور سامان تیار ہونا ضروری ہے'; END IF;
 IF _kind='food' AND o.status IN ('confirmed','preparing') THEN
   IF o.status='confirmed' THEN UPDATE public.orders SET status='preparing' WHERE id=_order_id; END IF;
   UPDATE public.orders SET status='delivering' WHERE id=_order_id;
   INSERT INTO public.order_events(order_id,order_type,event_type,from_value,to_value,actor_id,source,note)
   VALUES(_order_id,'food','status',o.status,'delivering',auth.uid(),'rider','Physical food handover confirmed by assigned rider');
 END IF;
 IF _kind='food' THEN UPDATE public.orders SET delivery_stage='picked_up',picked_up_at=now(),status='delivering' WHERE id=(_order_id); ELSIF _kind='grocery_cart' THEN UPDATE public.grocery_cart_orders SET delivery_stage='picked_up',picked_up_at=now(),status='delivering' WHERE id=(_order_id); ELSIF _kind='grocery_list' THEN UPDATE public.grocery_list_orders SET delivery_stage='picked_up',picked_up_at=now(),status='delivering' WHERE id=(_order_id); END IF;
 ELSIF _action='deliver' THEN
 IF o.delivery_stage<>'arrived_customer' OR o.picked_up_at IS NULL THEN RAISE EXCEPTION 'پہلے پک اَپ اور کسٹمر تک پہنچنا درج کریں'; END IF;
 expected:=CASE WHEN lower(COALESCE(o.payment_method,'cod'))='cod' THEN o.payable ELSE 0 END;
 IF _cash IS NULL OR round(_cash,2)<>round(expected,2) OR _cash<0 THEN RAISE EXCEPTION 'وصولی Rs % ہونی چاہیے؛ فرق ہو تو مسئلہ درج کریں',expected; END IF;
 IF _kind='food' THEN UPDATE public.orders SET delivery_stage='delivered',cash_received=(_cash),cash_received_at=now(),status='delivered',delivered_at=now() WHERE id=(_order_id); ELSIF _kind='grocery_cart' THEN UPDATE public.grocery_cart_orders SET delivery_stage='delivered',cash_received=(_cash),cash_received_at=now(),status='delivered',delivered_at=now() WHERE id=(_order_id); ELSIF _kind='grocery_list' THEN UPDATE public.grocery_list_orders SET delivery_stage='delivered',cash_received=(_cash),cash_received_at=now(),status='delivered',delivered_at=now() WHERE id=(_order_id); END IF;
 ELSIF _action='fail' THEN
 IF length(trim(COALESCE(_reason,'')))<3 THEN RAISE EXCEPTION 'ناکامی کی وجہ درج کریں'; END IF;
 IF o.picked_up_at IS NULL THEN RAISE EXCEPTION 'پک اَپ سے پہلے مدد کے لیے سپورٹ سے رابطہ کریں'; END IF;
 IF o.delivery_stage='return_pending' THEN RETURN; END IF;
 IF _kind='food' THEN UPDATE public.orders SET delivery_stage='return_pending',return_requested_at=now(),delivery_failure_reason=(left(_reason,500)) WHERE id=(_order_id); ELSIF _kind='grocery_cart' THEN UPDATE public.grocery_cart_orders SET delivery_stage='return_pending',return_requested_at=now(),delivery_failure_reason=(left(_reason,500)) WHERE id=(_order_id); ELSIF _kind='grocery_list' THEN UPDATE public.grocery_list_orders SET delivery_stage='return_pending',return_requested_at=now(),delivery_failure_reason=(left(_reason,500)) WHERE id=(_order_id); END IF;
 INSERT INTO order_events(order_id,order_type,event_type,from_value,to_value,actor_id,source,note) VALUES(_order_id,_kind,'status',o.delivery_stage,'return_pending',auth.uid(),'rider',left(_reason,500));
 PERFORM notify_user(o.customer_id,'delivery','ڈیلیوری میں مسئلہ','سپورٹ آپ کی ڈیلیوری کی نگرانی کر رہی ہے','/order-tracking/'||_order_id||CASE WHEN _kind='food' THEN '' WHEN _kind='grocery_list' THEN '?type=grocery_list' ELSE '?type=grocery' END);
 ELSE RAISE EXCEPTION 'غلط کارروائی'; END IF;
 PERFORM set_config('app.rider_lifecycle','off',true); PERFORM set_config('app.bypass_order_guard','off',true);
END $function$;
CREATE OR REPLACE FUNCTION public.staff_force_deliver(_kind text, _order_id uuid, _note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE tbl text; o record; expected numeric;
BEGIN
 IF NOT public.staff_order_allowed('dispatch',_kind,_order_id) THEN RAISE EXCEPTION 'ڈسپیچ کی اجازت یا شہر کی رسائی نہیں'; END IF;
 IF length(trim(coalesce(_note,'')))<3 THEN RAISE EXCEPTION 'تصدیق کا نوٹ ضروری ہے'; END IF;
 tbl:=CASE _kind WHEN 'food' THEN 'orders' WHEN 'grocery_cart' THEN 'grocery_cart_orders' WHEN 'grocery_list' THEN 'grocery_list_orders' END;
 IF tbl IS NULL THEN RAISE EXCEPTION 'غلط آرڈر قسم'; END IF;
 IF _kind='food' THEN SELECT *,COALESCE((to_jsonb(t)->>'final_amount')::numeric,total_amount,0) payable INTO o FROM public.orders t WHERE id=(_order_id) FOR UPDATE; ELSIF _kind='grocery_cart' THEN SELECT *,COALESCE((to_jsonb(t)->>'final_amount')::numeric,total_amount,0) payable INTO o FROM public.grocery_cart_orders t WHERE id=(_order_id) FOR UPDATE; ELSIF _kind='grocery_list' THEN SELECT *,COALESCE((to_jsonb(t)->>'final_amount')::numeric,total_amount,0) payable INTO o FROM public.grocery_list_orders t WHERE id=(_order_id) FOR UPDATE; END IF;
 IF o.id IS NULL OR o.status IN ('delivered','completed','cancelled','returned_to_store') THEN RAISE EXCEPTION 'آرڈر پہلے ہی بند ہے'; END IF;
 IF o.rider_id IS NULL OR o.picked_up_at IS NULL THEN RAISE EXCEPTION 'رائیڈر نے سامان نہیں اٹھایا؛ منسوخ کریں'; END IF;
 IF o.delivery_stage='return_pending' THEN RAISE EXCEPTION 'واپسی زیرِنگرانی ہے؛ پہلے واپسی حل کریں'; END IF;
 expected:=CASE WHEN lower(COALESCE(o.payment_method,'cod'))='cod' THEN o.payable ELSE 0 END;
 PERFORM set_config('app.rider_lifecycle','on',true); PERFORM set_config('app.bypass_order_guard','on',true);
 IF _kind='food' THEN UPDATE public.orders SET delivery_stage='delivered',arrived_customer_at=COALESCE(arrived_customer_at,now()),cash_received=expected,cash_received_at=now(),status='delivered',delivered_at=now() WHERE id=(_order_id); ELSIF _kind='grocery_cart' THEN UPDATE public.grocery_cart_orders SET delivery_stage='delivered',arrived_customer_at=COALESCE(arrived_customer_at,now()),cash_received=expected,cash_received_at=now(),status='delivered',delivered_at=now() WHERE id=(_order_id); ELSIF _kind='grocery_list' THEN UPDATE public.grocery_list_orders SET delivery_stage='delivered',arrived_customer_at=COALESCE(arrived_customer_at,now()),cash_received=expected,cash_received_at=now(),status='delivered',delivered_at=now() WHERE id=(_order_id); END IF;
 PERFORM set_config('app.rider_lifecycle','off',true); PERFORM set_config('app.bypass_order_guard','off',true);
 INSERT INTO order_events(order_id,order_type,event_type,from_value,to_value,actor_id,source,note) VALUES(_order_id,_kind,'status',o.status,'delivered',auth.uid(),'dispatch',left('Staff confirmed delivery: '||trim(_note),500));
 INSERT INTO public.staff_audit_log(actor_id,action,entity_type,entity_id,details) VALUES(auth.uid(),'force_deliver',tbl,_order_id::text,jsonb_build_object('note',trim(_note),'cash',expected));
END $function$;
CREATE OR REPLACE FUNCTION public.snapshot_rider_offer_pay()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE p rider_pay_plans%ROWTYPE; city uuid; dist numeric; pm text; total numeric;
BEGIN
 SELECT city_id INTO city FROM riders WHERE id=NEW.rider_id;
 SELECT * INTO p FROM rider_pay_plans WHERE is_active AND (rider_id=NEW.rider_id OR (rider_id IS NULL AND (city_id=city OR city_id IS NULL))) ORDER BY (rider_id IS NOT NULL) DESC,(city_id IS NOT NULL) DESC,created_at DESC LIMIT 1;
 IF NEW.order_kind='food' THEN SELECT COALESCE(o.distance_km,CASE WHEN r.pickup_lat IS NOT NULL AND r.pickup_lng IS NOT NULL AND o.delivery_lat IS NOT NULL AND o.delivery_lng IS NOT NULL THEN haversine_km(r.pickup_lat,r.pickup_lng,o.delivery_lat,o.delivery_lng) END),o.payment_method,o.total_amount INTO dist,pm,total FROM orders o LEFT JOIN restaurants r ON r.id=o.restaurant_id WHERE o.id=NEW.order_id;
 ELSIF NEW.order_kind='grocery_cart' THEN SELECT distance_km,payment_method,COALESCE(final_amount,total_amount) INTO dist,pm,total FROM grocery_cart_orders WHERE id=NEW.order_id;
 ELSE SELECT payment_method,total_amount INTO pm,total FROM grocery_list_orders WHERE id=NEW.order_id; END IF;
 NEW.earning_distance_km:=dist;
 NEW.cash_to_collect:=CASE WHEN lower(COALESCE(pm,'cod'))='cod' THEN COALESCE(total,0) ELSE 0 END;
 NEW.estimated_earning:=CASE WHEN p.id IS NULL OR (COALESCE(p.per_km_fee,0)>0 AND dist IS NULL) THEN NULL WHEN p.pay_type='salaried' THEN ROUND(COALESCE(p.per_km_fee,0)*COALESCE(dist,0)) ELSE GREATEST(COALESCE(p.per_order_fee,0)+ROUND(COALESCE(p.per_km_fee,0)*COALESCE(dist,0)),COALESCE(p.min_order_pay,0)) END;
 RETURN NEW;
END $function$
;

CREATE OR REPLACE FUNCTION public.settle_grocery_order_on_delivery()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE amt numeric; k text;
BEGIN
 IF NEW.status IN ('delivered','completed') AND OLD.status NOT IN ('delivered','completed') AND NEW.rider_id IS NOT NULL THEN
 amt:=COALESCE((to_jsonb(NEW)->>'final_amount')::numeric,NEW.total_amount,0);
 k:=CASE TG_TABLE_NAME WHEN 'grocery_cart_orders' THEN 'grocery_cart' ELSE 'grocery_list' END;
 IF lower(COALESCE(NEW.payment_method,'cod'))='cod' THEN
 PERFORM set_config('app.bypass_rider_guard','on',true);
 UPDATE riders SET wallet_balance=COALESCE(wallet_balance,0)+amt WHERE id=NEW.rider_id;
 PERFORM set_config('app.bypass_rider_guard','off',true);
 END IF;
 PERFORM record_rider_earning(k,NEW.id,NEW.rider_id);
 IF k='grocery_list' AND lower(COALESCE(NEW.payment_method,'cod'))='cod' AND amt>0 THEN INSERT INTO rider_cash_journal(rider_id,entry_type,order_kind,order_id,amount,note) VALUES(NEW.rider_id,'collected',k,NEW.id,amt,'Confirmed list delivery cash') ON CONFLICT DO NOTHING; END IF;
 END IF; RETURN NEW;
END $function$

;
