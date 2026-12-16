-- Wallet payments take whole rupees only: floor the bill cap as well as the balance, so a bill with paisa leaves the paisa in cash.
DO $mig$
DECLARE d text; a text;
BEGIN
  SELECT pg_get_functiondef('public.apply_wallet_to_shop_order(uuid)'::regprocedure) INTO d;
  a := $q$ROUND(GREATEST(0, COALESCE(o.final_amount, o.total_amount, 0)), 2)$q$;
  IF position(a in d) = 0 THEN RAISE EXCEPTION 'apply_wallet_to_shop_order anchor missing'; END IF;
  EXECUTE replace(d, a, $q$floor(GREATEST(0, COALESCE(o.final_amount, o.total_amount, 0)))$q$);
  SELECT pg_get_functiondef('public.apply_wallet_to_order(uuid)'::regprocedure) INTO d;
  a := $q$ROUND(COALESCE(o.total_amount, 0), 2)$q$;
  IF position(a in d) = 0 THEN RAISE EXCEPTION 'apply_wallet_to_order anchor missing'; END IF;
  EXECUTE replace(d, a, $q$floor(GREATEST(0, COALESCE(o.total_amount, 0)))$q$);
END $mig$;
