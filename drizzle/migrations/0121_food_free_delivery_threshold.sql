ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS free_delivery_above numeric;
ALTER TABLE public.restaurants ADD CONSTRAINT restaurants_free_delivery_above_range CHECK (free_delivery_above IS NULL OR (free_delivery_above >= 0 AND free_delivery_above <= 100000)) NOT VALID;
ALTER TABLE public.restaurants ADD CONSTRAINT restaurants_minimum_order_range CHECK (minimum_order IS NULL OR (minimum_order >= 0 AND minimum_order <= 5000)) NOT VALID;
CREATE OR REPLACE FUNCTION public.apply_delivery_fee_payer()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
DECLARE v_vendor_pays boolean := false; v_above numeric;
BEGIN
  IF TG_TABLE_NAME = 'grocery_cart_orders' THEN
    IF NEW.delivery_policy_snapshot IS NOT NULL THEN RETURN NEW; END IF;
  END IF;
  IF TG_OP = 'UPDATE' AND (OLD.delivery_fee_payer = 'vendor'
     OR (NEW.total_amount IS NOT DISTINCT FROM OLD.total_amount AND NEW.delivery_fee IS NOT DISTINCT FROM OLD.delivery_fee)) THEN
    RETURN NEW;
  END IF;
  IF TG_TABLE_NAME = 'orders' THEN
    SELECT COALESCE(pays_delivery_fee,false), free_delivery_above INTO v_vendor_pays, v_above FROM public.restaurants WHERE id = NEW.restaurant_id;
    IF NOT v_vendor_pays AND COALESCE(v_above,0) > 0
       AND COALESCE(NEW.total_amount,0) - COALESCE(NEW.delivery_fee,0) >= v_above THEN
      v_vendor_pays := true;
    END IF;
  ELSE
    SELECT COALESCE(pays_delivery_fee,false) INTO v_vendor_pays FROM public.grocery_stores WHERE id = NEW.store_id;
  END IF;
  IF v_vendor_pays AND COALESCE(NEW.delivery_fee,0) > 0 THEN
    NEW.delivery_fee_payer := 'vendor';
    NEW.total_amount := GREATEST(0, COALESCE(NEW.total_amount,0) - COALESCE(NEW.delivery_fee,0));
  END IF;
  RETURN NEW;
END; $function$;