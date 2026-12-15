-- Food orders: pay part or all of the bill from the customer's confirmed EasyLife wallet balance.
INSERT INTO public.ledger_accounts(code,name,account_type,party_type) VALUES ('order_wallet_held','Customer wallet balance held for open orders','liability','customer') ON CONFLICT(code) DO NOTHING;

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS wallet_paid numeric(14,2) NOT NULL DEFAULT 0;
COMMENT ON COLUMN public.orders.wallet_paid IS 'Part of total_amount already paid from the customer wallet; the rider collects total_amount - wallet_paid in cash.';
ALTER TABLE public.orders ADD CONSTRAINT orders_wallet_paid_range CHECK (wallet_paid >= 0 AND wallet_paid <= total_amount);

CREATE OR REPLACE FUNCTION public.guard_order_wallet_paid() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF COALESCE(current_setting('app.order_wallet_internal', true), '') = 'on' THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.wallet_paid := 0;
  ELSIF NEW.wallet_paid IS DISTINCT FROM OLD.wallet_paid THEN
    RAISE EXCEPTION 'Wallet payment on an order is server managed';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER a_guard_order_wallet_paid BEFORE INSERT OR UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.guard_order_wallet_paid();

CREATE OR REPLACE FUNCTION public.apply_wallet_to_order(_order_id uuid) RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); o public.orders%ROWTYPE; w public.wallets%ROWTYPE; amt numeric(14,2); remaining numeric;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT * INTO o FROM public.orders WHERE id = _order_id AND customer_id = uid FOR UPDATE;
  IF o.id IS NULL THEN RAISE EXCEPTION 'Order not found'; END IF;
  IF o.wallet_paid > 0 THEN RETURN o.wallet_paid; END IF;
  IF o.status <> 'pending' OR lower(COALESCE(o.payment_method, 'cod')) <> 'cod' THEN RETURN 0; END IF;
  INSERT INTO public.wallets(user_id) VALUES (uid) ON CONFLICT (user_id) DO NOTHING;
  SELECT * INTO w FROM public.wallets WHERE user_id = uid FOR UPDATE;
  -- whole rupees only, so the cash left for the rider never carries paisa
  amt := LEAST(floor(COALESCE(w.balance, 0)), ROUND(COALESCE(o.total_amount, 0), 2));
  IF amt IS NULL OR amt <= 0 THEN RETURN 0; END IF;
  UPDATE public.wallets SET balance = balance - amt, total_spent = total_spent + amt, updated_at = now() WHERE id = w.id RETURNING balance INTO remaining;
  INSERT INTO public.wallet_transactions(wallet_id, user_id, type, amount, balance_after, description, reference_id, reference_type, payment_method, status)
  VALUES (w.id, uid, 'payment', amt, remaining, 'فوڈ آرڈر کی ادائیگی / Food order payment', o.id, 'order', 'wallet', 'completed');
  PERFORM set_config('app.order_wallet_internal', 'on', true);
  UPDATE public.orders SET wallet_paid = amt WHERE id = o.id;
  PERFORM set_config('app.order_wallet_internal', 'off', true);
  PERFORM public.post_ledger_txn('order_wallet_hold', 'food', o.id, jsonb_build_array(
    jsonb_build_object('account', 'customer_wallet_payable', 'party', uid, 'direction', 'debit', 'amount', amt),
    jsonb_build_object('account', 'order_wallet_held', 'party', uid, 'direction', 'credit', 'amount', amt)), 'Wallet balance held for food order');
  UPDATE public.payments SET metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('wallet_paid', amt) WHERE order_kind = 'food' AND order_id = o.id;
  RETURN amt;
END $$;
REVOKE ALL ON FUNCTION public.apply_wallet_to_order(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_wallet_to_order(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.refund_order_wallet() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE w public.wallets%ROWTYPE; remaining numeric;
BEGIN
  IF NEW.status = 'cancelled' AND OLD.status IS DISTINCT FROM 'cancelled' AND COALESCE(NEW.wallet_paid, 0) > 0 THEN
    SELECT * INTO w FROM public.wallets WHERE user_id = NEW.customer_id FOR UPDATE;
    IF w.id IS NULL THEN RAISE EXCEPTION 'Refund wallet unavailable'; END IF;
    IF EXISTS (SELECT 1 FROM public.wallet_transactions WHERE reference_id = NEW.id AND reference_type = 'order' AND type = 'refund') THEN RETURN NEW; END IF;
    UPDATE public.wallets SET balance = balance + NEW.wallet_paid, total_spent = GREATEST(0, total_spent - NEW.wallet_paid), updated_at = now() WHERE id = w.id RETURNING balance INTO remaining;
    INSERT INTO public.wallet_transactions(wallet_id, user_id, type, amount, balance_after, description, reference_id, reference_type, payment_method, status)
    VALUES (w.id, NEW.customer_id, 'refund', NEW.wallet_paid, remaining, 'منسوخ آرڈر کی رقم واپس / Cancelled order refund', NEW.id, 'order', 'wallet', 'completed');
    PERFORM public.post_ledger_txn('order_wallet_refund', 'food', NEW.id, jsonb_build_array(
      jsonb_build_object('account', 'order_wallet_held', 'party', NEW.customer_id, 'direction', 'debit', 'amount', NEW.wallet_paid),
      jsonb_build_object('account', 'customer_wallet_payable', 'party', NEW.customer_id, 'direction', 'credit', 'amount', NEW.wallet_paid)), 'Wallet part returned for cancelled food order');
    PERFORM public.notify_user(NEW.customer_id, 'wallet', 'رقم واپس آ گئی', 'منسوخ آرڈر کے Rs ' || trim(to_char(NEW.wallet_paid, 'FM999999990.##'), '.') || ' آپ کے والیٹ میں واپس آ گئے', '/wallet');
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.refund_order_wallet() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER zy_refund_order_wallet AFTER UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.refund_order_wallet();
CREATE INDEX IF NOT EXISTS wallet_transactions_order_reference ON public.wallet_transactions(reference_id) WHERE reference_type = 'order';
