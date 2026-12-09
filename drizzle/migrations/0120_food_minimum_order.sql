ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS minimum_order numeric NOT NULL DEFAULT 200 CHECK (minimum_order >= 0 AND minimum_order <= 100000);

CREATE OR REPLACE FUNCTION public.enforce_food_minimum_order()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _min numeric; _total numeric; _fee numeric;
BEGIN
  IF NEW.restaurant_id IS NULL THEN RETURN NULL; END IF;
  SELECT minimum_order INTO _min FROM restaurants WHERE id = NEW.restaurant_id;
  SELECT total_amount, delivery_fee INTO _total, _fee FROM orders WHERE id = NEW.id;
  IF COALESCE(_min,0) > 0 AND COALESCE(_total,0) - COALESCE(_fee,0) < _min THEN
    RAISE EXCEPTION 'MINIMUM_ORDER: Minimum food order is Rs %', _min USING ERRCODE = 'P0001';
  END IF;
  RETURN NULL;
END $$;
REVOKE EXECUTE ON FUNCTION public.enforce_food_minimum_order() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS food_minimum_order_check ON public.orders;
CREATE CONSTRAINT TRIGGER food_minimum_order_check AFTER INSERT ON public.orders
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.enforce_food_minimum_order();