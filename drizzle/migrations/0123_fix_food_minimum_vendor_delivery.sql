CREATE OR REPLACE FUNCTION public.enforce_food_minimum_order()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _min numeric; _total numeric; _fee numeric; _payer text;
BEGIN
  IF NEW.restaurant_id IS NULL THEN RETURN NULL; END IF;
  SELECT minimum_order INTO _min FROM public.restaurants WHERE id = NEW.restaurant_id;
  SELECT total_amount, delivery_fee, delivery_fee_payer INTO _total, _fee, _payer
    FROM public.orders WHERE id = NEW.id;
  IF COALESCE(_min,0) > 0 AND
     COALESCE(_total,0) - (CASE WHEN _payer = 'vendor' THEN 0 ELSE COALESCE(_fee,0) END) < _min THEN
    RAISE EXCEPTION 'MINIMUM_ORDER: Minimum food order is Rs %', _min USING ERRCODE = 'P0001';
  END IF;
  RETURN NULL;
END $$;
REVOKE EXECUTE ON FUNCTION public.enforce_food_minimum_order() FROM public, anon, authenticated;