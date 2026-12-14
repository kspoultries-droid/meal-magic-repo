ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS platform_delivery_subsidy numeric NOT NULL DEFAULT 0;
COMMENT ON COLUMN public.orders.platform_delivery_subsidy IS 'Delivery fee portion funded by EasyLife (first food order promotion); total_amount already excludes it.';

CREATE OR REPLACE FUNCTION public.food_first_order_subsidy(_customer uuid, _subtotal numeric, _fee numeric, _exclude uuid DEFAULT NULL)
RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN _customer IS NULL OR COALESCE(_subtotal,0) < 500 OR COALESCE(_fee,0) <= 0 THEN 0
    WHEN EXISTS (SELECT 1 FROM public.orders o WHERE o.customer_id = _customer AND o.status <> 'cancelled' AND (_exclude IS NULL OR o.id <> _exclude)) THEN 0
    ELSE LEAST(_fee, 150) END
$$;
REVOKE EXECUTE ON FUNCTION public.food_first_order_subsidy(uuid, numeric, numeric, uuid) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.my_food_first_order_subsidy(_subtotal numeric, _fee numeric)
RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.food_first_order_subsidy(auth.uid(), _subtotal, _fee, NULL)
$$;
REVOKE EXECUTE ON FUNCTION public.my_food_first_order_subsidy(numeric, numeric) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_food_first_order_subsidy(numeric, numeric) TO authenticated;

CREATE OR REPLACE FUNCTION public.claim_signup_referral(_code text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); p record; ref uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF _code IS NULL OR trim(_code) !~ '^[A-Za-z0-9]{4,12}$' THEN RAISE EXCEPTION 'Invalid referral code'; END IF;
  SELECT referred_by, created_at INTO p FROM public.profiles WHERE id = uid FOR UPDATE;
  IF p.referred_by IS NOT NULL THEN RETURN false; END IF;
  IF p.created_at < now() - interval '1 day' OR EXISTS (SELECT 1 FROM public.orders WHERE customer_id = uid) THEN
    RAISE EXCEPTION 'Referral code can only be added to a new account';
  END IF;
  SELECT id INTO ref FROM public.profiles WHERE referral_code = upper(trim(_code));
  IF ref IS NULL THEN RAISE EXCEPTION 'Invalid referral code'; END IF;
  IF ref = uid THEN RAISE EXCEPTION 'You cannot use your own code'; END IF;
  UPDATE public.profiles SET referred_by = ref WHERE id = uid;
  RETURN true;
END $$;
REVOKE EXECUTE ON FUNCTION public.claim_signup_referral(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.claim_signup_referral(text) TO authenticated;

DO $mig$
DECLARE d text; a text;
BEGIN
  -- create_order: apply subsidy after the normal fee/payer update
  SELECT pg_get_functiondef('public.create_order(uuid,uuid,text,text,text,jsonb,text,text,boolean,double precision,double precision)'::regprocedure) INTO d;
  a := E'  WHERE id = _order_id;\n\n  RETURN _order_id;';
  IF position(a in d) = 0 THEN RAISE EXCEPTION 'create_order anchor missing'; END IF;
  d := replace(d, a, E'  WHERE id = _order_id;\n\n  PERFORM pg_advisory_xact_lock(hashtextextended(''first-food-order:''||auth.uid()::text,0));\n  UPDATE orders SET platform_delivery_subsidy = public.food_first_order_subsidy(auth.uid(), _total, _delivery_fee, _order_id),\n    total_amount = total_amount - public.food_first_order_subsidy(auth.uid(), _total, _delivery_fee, _order_id)\n  WHERE id = _order_id AND COALESCE(delivery_fee_payer,''customer'') <> ''vendor''\n    AND public.food_first_order_subsidy(auth.uid(), _total, _delivery_fee, _order_id) > 0;\n\n  RETURN _order_id;');
  EXECUTE d;

  -- minimum order measures food value, so add the platform-paid part back
  SELECT pg_get_functiondef('public.enforce_food_minimum_order()'::regprocedure) INTO d;
  a := 'COALESCE(_total,0) - (CASE';
  IF position(a in d) = 0 THEN RAISE EXCEPTION 'minimum anchor missing'; END IF;
  d := replace(d, 'SELECT total_amount, delivery_fee, delivery_fee_payer INTO _total, _fee, _payer', 'SELECT total_amount + COALESCE(platform_delivery_subsidy,0), delivery_fee, delivery_fee_payer INTO _total, _fee, _payer');
  IF position('platform_delivery_subsidy' in d) = 0 THEN RAISE EXCEPTION 'minimum select anchor missing'; END IF;
  EXECUTE d;

  -- vendor commission/payout on full food value
  SELECT pg_get_functiondef('public.commission_on_food_order()'::regprocedure) INTO d;
  a := E'NEW.total_amount, COALESCE(NEW.delivery_fee,0)';
  IF position(a in d) = 0 THEN RAISE EXCEPTION 'commission anchor missing'; END IF;
  d := replace(d, a, E'NEW.total_amount + COALESCE(NEW.platform_delivery_subsidy,0), COALESCE(NEW.delivery_fee,0)');
  EXECUTE d;

  -- balanced ledger: platform promotion is a discount expense, vendor keeps full value
  SELECT pg_get_functiondef('public.zz_post_order_financials()'::regprocedure) INTO d;
  a := E'''amount'', GREATEST(0, _total - _fee - _comm)';
  IF position(a in d) = 0 THEN RAISE EXCEPTION 'ledger vendor anchor missing'; END IF;
  d := replace(d, a, E'''amount'', GREATEST(0, _total + COALESCE((to_jsonb(NEW)->>''platform_delivery_subsidy'')::numeric,0) - _fee - _comm)');
  a := E'    PERFORM public.post_ledger_txn(''order_settlement''';
  IF position(a in d) = 0 THEN RAISE EXCEPTION 'ledger post anchor missing'; END IF;
  d := replace(d, a, E'    IF COALESCE((to_jsonb(NEW)->>''platform_delivery_subsidy'')::numeric,0) > 0 THEN\n      _lines := _lines || jsonb_build_array(jsonb_build_object(''account'',''discount_expense'',''direction'',''debit'',''amount'', ROUND((to_jsonb(NEW)->>''platform_delivery_subsidy'')::numeric,2), ''memo'',''first order delivery promotion''));\n    END IF;\n' || a);
  EXECUTE d;

  -- customers and owners cannot edit the subsidy
  SELECT pg_get_functiondef('public.protect_food_order_financials()'::regprocedure) INTO d;
  a := E'  NEW.discount_amount  := OLD.discount_amount;';
  IF position(a in d) = 0 THEN RAISE EXCEPTION 'protect anchor missing'; END IF;
  d := replace(d, a, a || E'\n  NEW.platform_delivery_subsidy := OLD.platform_delivery_subsidy;');
  EXECUTE d;

  -- referral: referrer gets Rs 100 + notification; new customer gets free delivery instead of Rs 50
  SELECT pg_get_functiondef('public.reward_referral()'::regprocedure) INTO d;
  a := E'coalesce(new.discount_amount,0);';
  IF position(a in d) = 0 THEN RAISE EXCEPTION 'referral food anchor missing'; END IF;
  d := replace(d, a, E'coalesce(new.discount_amount,0) + coalesce(new.platform_delivery_subsidy,0);');
  a := E'    perform public.credit_wallet(new.customer_id, 50, ''ریفرل ویلکم انعام / Referral welcome bonus'', new.id);';
  IF position(a in d) = 0 THEN RAISE EXCEPTION 'referral bonus anchor missing'; END IF;
  d := replace(d, a, E'    perform public.notify_user(referrer, ''wallet'', ''🎉 ریفرل انعام'', ''آپ کے دوست کا پہلا آرڈر مکمل ہوا — Rs 100 آپ کے والیٹ میں آ گئے'', ''/wallet'');');
  EXECUTE d;
END $mig$;