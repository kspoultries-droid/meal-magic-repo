CREATE OR REPLACE FUNCTION public.guard_business_identity()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(),'admin') THEN RETURN NEW; END IF;
  IF NEW.name IS DISTINCT FROM OLD.name THEN RAISE EXCEPTION 'Only admin can change the business name'; END IF;
  IF TG_TABLE_NAME = 'grocery_stores' THEN
    IF to_jsonb(NEW)->'category' IS DISTINCT FROM to_jsonb(OLD)->'category'
       OR to_jsonb(NEW)->'shop_category' IS DISTINCT FROM to_jsonb(OLD)->'shop_category' THEN
      RAISE EXCEPTION 'Only admin can change the shop category';
    END IF;
  END IF;
  RETURN NEW;
END $function$;

DROP POLICY IF EXISTS "Customers create orders" ON public.orders;
DROP POLICY IF EXISTS "Customers create order items" ON public.order_items;
DROP POLICY IF EXISTS "Customers create grocery cart orders" ON public.grocery_cart_orders;