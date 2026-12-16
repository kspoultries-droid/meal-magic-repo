-- Grocery and Bazar cart orders delivered by an EasyLife rider: pay part or all of the bill from the customer's confirmed wallet balance.
-- Courier parcels stay cash only, because the courier company collects that cash.
ALTER TABLE public.grocery_cart_orders ADD COLUMN IF NOT EXISTS wallet_paid numeric(14,2) NOT NULL DEFAULT 0;
COMMENT ON COLUMN public.grocery_cart_orders.wallet_paid IS 'Part of the bill already paid from the customer wallet; the rider collects COALESCE(final_amount,total_amount) - wallet_paid in cash, never below zero.';
ALTER TABLE public.grocery_cart_orders ADD CONSTRAINT grocery_cart_orders_wallet_paid_nonnegative CHECK (wallet_paid >= 0);

CREATE OR REPLACE FUNCTION public.guard_shop_order_wallet_paid() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF COALESCE(current_setting('app.order_wallet_internal', true), '') = 'on' THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN NEW.wallet_paid := 0; RETURN NEW; END IF;
  IF NEW.wallet_paid IS DISTINCT FROM OLD.wallet_paid THEN RAISE EXCEPTION 'Wallet payment on an order is server managed'; END IF;
  -- Picking can lower the bill below the wallet part; on delivery only the final bill is kept and the rest goes back.
  IF NEW.status IN ('delivered','completed') AND COALESCE(OLD.status,'') NOT IN ('delivered','completed') THEN
    NEW.wallet_paid := LEAST(OLD.wallet_paid, GREATEST(0, ROUND(COALESCE(NEW.final_amount, NEW.total_amount, 0), 2)));
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER zz_guard_shop_order_wallet_paid BEFORE INSERT OR UPDATE ON public.grocery_cart_orders FOR EACH ROW EXECUTE FUNCTION public.guard_shop_order_wallet_paid();

CREATE OR REPLACE FUNCTION public.apply_wallet_to_shop_order(_order_id uuid) RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); o public.grocery_cart_orders%ROWTYPE; w public.wallets%ROWTYPE; amt numeric(14,2); remaining numeric;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT * INTO o FROM public.grocery_cart_orders WHERE id = _order_id AND customer_id = uid FOR UPDATE;
  IF o.id IS NULL THEN RAISE EXCEPTION 'Order not found'; END IF;
  IF o.wallet_paid > 0 THEN RETURN o.wallet_paid; END IF;
  IF o.status <> 'pending' OR lower(COALESCE(o.payment_method, 'cod')) <> 'cod' OR COALESCE(o.delivery_method, 'local_rider') <> 'local_rider' THEN RETURN 0; END IF;
  INSERT INTO public.wallets(user_id) VALUES (uid) ON CONFLICT (user_id) DO NOTHING;
  SELECT * INTO w FROM public.wallets WHERE user_id = uid FOR UPDATE;
  -- whole rupees only, so the cash left for the rider never gains paisa from the wallet
  amt := LEAST(floor(COALESCE(w.balance, 0)), ROUND(GREATEST(0, COALESCE(o.final_amount, o.total_amount, 0)), 2));
  IF amt IS NULL OR amt <= 0 THEN RETURN 0; END IF;
  UPDATE public.wallets SET balance = balance - amt, total_spent = total_spent + amt, updated_at = now() WHERE id = w.id RETURNING balance INTO remaining;
  INSERT INTO public.wallet_transactions(wallet_id, user_id, type, amount, balance_after, description, reference_id, reference_type, payment_method, status)
  VALUES (w.id, uid, 'payment', amt, remaining, 'دکان کے آرڈر کی ادائیگی / Shop order payment', o.id, 'shop_order', 'wallet', 'completed');
  PERFORM set_config('app.order_wallet_internal', 'on', true);
  UPDATE public.grocery_cart_orders SET wallet_paid = amt WHERE id = o.id;
  PERFORM set_config('app.order_wallet_internal', 'off', true);
  PERFORM public.post_ledger_txn('order_wallet_hold', 'grocery_cart', o.id, jsonb_build_array(
    jsonb_build_object('account', 'customer_wallet_payable', 'party', uid, 'direction', 'debit', 'amount', amt),
    jsonb_build_object('account', 'order_wallet_held', 'party', uid, 'direction', 'credit', 'amount', amt)), 'Wallet balance held for shop order');
  UPDATE public.payments SET metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('wallet_paid', amt) WHERE order_id = o.id AND order_kind IN ('grocery_cart', 'grocery', 'wholesale');
  RETURN amt;
END $$;
REVOKE ALL ON FUNCTION public.apply_wallet_to_shop_order(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_wallet_to_shop_order(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.refund_shop_order_wallet() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE w public.wallets%ROWTYPE; remaining numeric; amt numeric(14,2) := 0; closed boolean := false;
BEGIN
  IF NEW.status IN ('cancelled','returned_to_store') AND COALESCE(OLD.status,'') NOT IN ('cancelled','returned_to_store','delivered','completed') THEN
    amt := COALESCE(NEW.wallet_paid, 0); closed := true;
  ELSIF NEW.status IN ('delivered','completed') AND COALESCE(OLD.status,'') NOT IN ('delivered','completed') THEN
    amt := GREATEST(0, COALESCE(OLD.wallet_paid, 0) - COALESCE(NEW.wallet_paid, 0));
  END IF;
  IF amt <= 0 THEN RETURN NEW; END IF;
  SELECT * INTO w FROM public.wallets WHERE user_id = NEW.customer_id FOR UPDATE;
  IF w.id IS NULL THEN RAISE EXCEPTION 'Refund wallet unavailable'; END IF;
  IF EXISTS (SELECT 1 FROM public.wallet_transactions WHERE reference_id = NEW.id AND reference_type = 'shop_order' AND type = 'refund') THEN RETURN NEW; END IF;
  UPDATE public.wallets SET balance = balance + amt, total_spent = GREATEST(0, total_spent - amt), updated_at = now() WHERE id = w.id RETURNING balance INTO remaining;
  INSERT INTO public.wallet_transactions(wallet_id, user_id, type, amount, balance_after, description, reference_id, reference_type, payment_method, status)
  VALUES (w.id, NEW.customer_id, 'refund', amt, remaining, CASE WHEN closed THEN 'منسوخ آرڈر کی رقم واپس / Cancelled order refund' ELSE 'بل کم ہونے پر زائد رقم واپس / Lower final bill refund' END, NEW.id, 'shop_order', 'wallet', 'completed');
  PERFORM public.post_ledger_txn('order_wallet_refund', 'grocery_cart', NEW.id, jsonb_build_array(
    jsonb_build_object('account', 'order_wallet_held', 'party', NEW.customer_id, 'direction', 'debit', 'amount', amt),
    jsonb_build_object('account', 'customer_wallet_payable', 'party', NEW.customer_id, 'direction', 'credit', 'amount', amt)), 'Wallet part returned for shop order');
  PERFORM public.notify_user(NEW.customer_id, 'wallet', 'رقم واپس آ گئی', CASE WHEN closed THEN 'منسوخ آرڈر کے Rs ' ELSE 'بل کم ہونے پر Rs ' END || trim(to_char(amt, 'FM999999990.##'), '.') || ' آپ کے والیٹ میں واپس آ گئے', '/wallet');
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.refund_shop_order_wallet() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER zy_refund_shop_order_wallet AFTER UPDATE ON public.grocery_cart_orders FOR EACH ROW EXECUTE FUNCTION public.refund_shop_order_wallet();
CREATE INDEX IF NOT EXISTS wallet_transactions_shop_order_reference ON public.wallet_transactions(reference_id) WHERE reference_type = 'shop_order';

-- Cash the rider collects, carries and owes for a shop order excludes the part already paid from the wallet.
DO $mig$
DECLARE d text; a text; b text;
BEGIN
  SELECT pg_get_functiondef('public.settle_grocery_order_on_delivery()'::regprocedure) INTO d;
  a := $q$amt:=COALESCE((to_jsonb(NEW)->>'final_amount')::numeric,NEW.total_amount,0);$q$;
  IF position(a in d) = 0 THEN RAISE EXCEPTION 'settle_grocery_order_on_delivery anchor missing'; END IF;
  EXECUTE replace(d, a, $q$amt:=GREATEST(0,COALESCE((to_jsonb(NEW)->>'final_amount')::numeric,NEW.total_amount,0)-COALESCE((to_jsonb(NEW)->>'wallet_paid')::numeric,0));$q$);

  SELECT pg_get_functiondef('public.rider_cash_due(uuid)'::regprocedure) INTO d;
  a := $q$THEN COALESCE(final_amount,total_amount) ELSE 0 END) FROM grocery_cart_orders$q$;
  IF position(a in d) = 0 THEN RAISE EXCEPTION 'rider_cash_due anchor missing'; END IF;
  EXECUTE replace(d, a, $q$THEN GREATEST(0,COALESCE(final_amount,total_amount)-COALESCE(wallet_paid,0)) ELSE 0 END) FROM grocery_cart_orders$q$);

  SELECT pg_get_functiondef('public.get_rider_summary()'::regprocedure) INTO d;
  a := $q$THEN COALESCE(final_amount,total_amount) ELSE 0 END),COALESCE(delivered_at,updated_at) FROM grocery_cart_orders$q$;
  IF position(a in d) = 0 THEN RAISE EXCEPTION 'get_rider_summary anchor missing'; END IF;
  EXECUTE replace(d, a, $q$THEN GREATEST(0,COALESCE(final_amount,total_amount)-COALESCE(wallet_paid,0)) ELSE 0 END),COALESCE(delivered_at,updated_at) FROM grocery_cart_orders$q$);

  SELECT pg_get_functiondef('public.rider_operations_report(integer)'::regprocedure) INTO d;
  a := $q$cash_received,COALESCE(final_amount,total_amount,0),payment_method FROM grocery_cart_orders$q$;
  IF position(a in d) = 0 THEN RAISE EXCEPTION 'rider_operations_report anchor missing'; END IF;
  EXECUTE replace(d, a, $q$cash_received,GREATEST(0,COALESCE(final_amount,total_amount,0)-COALESCE(wallet_paid,0)),payment_method FROM grocery_cart_orders$q$);

  SELECT pg_get_functiondef('public.guard_safe_rider_assignment()'::regprocedure) INTO d;
  a := $q$payment_method,COALESCE(final_amount,total_amount) INTO c,w,pm,amount FROM grocery_cart_orders WHERE id=oid$q$;
  IF position(a in d) = 0 THEN RAISE EXCEPTION 'guard_safe_rider_assignment anchor missing'; END IF;
  EXECUTE replace(d, a, $q$payment_method,GREATEST(0,COALESCE(final_amount,total_amount)-COALESCE(wallet_paid,0)) INTO c,w,pm,amount FROM grocery_cart_orders WHERE id=oid$q$);

  a := $q$SELECT *,COALESCE((to_jsonb(t)->>'final_amount')::numeric,total_amount,0) payable INTO o FROM public.grocery_cart_orders t$q$;
  b := $q$SELECT *,GREATEST(0,COALESCE((to_jsonb(t)->>'final_amount')::numeric,total_amount,0)-COALESCE(wallet_paid,0)) payable INTO o FROM public.grocery_cart_orders t$q$;
  SELECT pg_get_functiondef('public.rider_delivery_action(text,uuid,text,double precision,double precision,numeric,text)'::regprocedure) INTO d;
  IF position(a in d) = 0 THEN RAISE EXCEPTION 'rider_delivery_action anchor missing'; END IF;
  EXECUTE replace(d, a, b);
  SELECT pg_get_functiondef('public.staff_force_deliver(text,uuid,text)'::regprocedure) INTO d;
  IF position(a in d) = 0 THEN RAISE EXCEPTION 'staff_force_deliver anchor missing'; END IF;
  EXECUTE replace(d, a, b);

  SELECT pg_get_functiondef('public.snapshot_rider_offer_pay()'::regprocedure) INTO d;
  a := $q$SELECT distance_km,payment_method,COALESCE(final_amount,total_amount) INTO dist,pm,total FROM grocery_cart_orders$q$;
  IF position(a in d) = 0 THEN RAISE EXCEPTION 'snapshot_rider_offer_pay anchor missing'; END IF;
  EXECUTE replace(d, a, $q$SELECT distance_km,payment_method,GREATEST(0,COALESCE(final_amount,total_amount)-COALESCE(wallet_paid,0)) INTO dist,pm,total FROM grocery_cart_orders$q$);
END $mig$;
