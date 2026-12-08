REVOKE INSERT ON TABLE public.grocery_cart_orders FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.credit_wallet(uuid, numeric, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.credit_wallet(uuid, numeric, text, uuid) TO service_role;
REVOKE EXECUTE ON FUNCTION public.rider_cash_outstanding(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rider_cash_outstanding(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.guard_shop_subscription_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $function$
DECLARE trusted boolean;
BEGIN
  trusted := current_user IN ('postgres','service_role')
    OR COALESCE(public.has_role(auth.uid(),'admin'),false)
    OR (COALESCE(public.has_permission(auth.uid(),'partners'),false)
        AND COALESCE(public.staff_city_allowed(NEW.city_id),false)
        AND (TG_OP='INSERT' OR COALESCE(public.staff_city_allowed(OLD.city_id),false)));
  IF trusted THEN RETURN NEW; END IF;
  IF TG_OP='INSERT' THEN
    IF NEW.subscription_status IS DISTINCT FROM 'active'
      OR COALESCE(NEW.monthly_fee,0) <> 0
      OR NEW.fee_paid_until IS NOT NULL
      OR NEW.warning_message IS NOT NULL THEN
      RAISE EXCEPTION 'Only authorized staff can set shop subscription fields' USING ERRCODE='42501';
    END IF;
  ELSIF NEW.subscription_status IS DISTINCT FROM OLD.subscription_status
    OR NEW.monthly_fee IS DISTINCT FROM OLD.monthly_fee
    OR NEW.fee_paid_until IS DISTINCT FROM OLD.fee_paid_until
    OR NEW.warning_message IS DISTINCT FROM OLD.warning_message THEN
    RAISE EXCEPTION 'Only authorized staff can change shop subscription fields' USING ERRCODE='42501';
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.guard_shop_subscription_fields() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.guard_shop_subscription_fields() TO service_role;
CREATE TRIGGER a_guard_shop_subscription_fields
BEFORE INSERT OR UPDATE ON public.grocery_stores
FOR EACH ROW EXECUTE FUNCTION public.guard_shop_subscription_fields();