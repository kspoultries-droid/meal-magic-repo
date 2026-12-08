CREATE OR REPLACE FUNCTION public.guard_commission_rules_owner()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF auth.role() = 'service_role' OR auth.uid() IS NULL THEN RETURN COALESCE(NEW, OLD); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.app_owner WHERE user_id = auth.uid()) THEN
    RAISE EXCEPTION 'Only the platform owner can change commission rules';
  END IF;
  RETURN COALESCE(NEW, OLD);
END $$;
DROP TRIGGER IF EXISTS guard_commission_rules_owner ON public.commission_rules;
CREATE TRIGGER guard_commission_rules_owner BEFORE INSERT OR UPDATE OR DELETE ON public.commission_rules
FOR EACH ROW EXECUTE FUNCTION public.guard_commission_rules_owner();

DROP POLICY IF EXISTS "Order participants view items" ON public.order_items;
CREATE POLICY "Order participants view items" ON public.order_items FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.orders WHERE orders.id = order_items.order_id AND (
  orders.customer_id = auth.uid()
  OR (orders.rider_id = auth.uid() AND public.has_role(auth.uid(), 'rider'::app_role))
  OR public.owns_restaurant(auth.uid(), orders.restaurant_id))));

REVOKE EXECUTE ON FUNCTION public.rider_assign_block_reason(uuid,text,uuid,boolean) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rider_assign_block_reason(uuid,text,uuid,boolean) TO service_role;

CREATE OR REPLACE FUNCTION public.rider_level_info(_rider uuid DEFAULT NULL::uuid)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE r uuid := COALESCE(_rider, auth.uid()); rt numeric; acc numeric; total int; wk int; lvl int; score numeric;
BEGIN
  IF auth.uid() IS NOT NULL AND r <> auth.uid() AND NOT (public.is_staff(auth.uid()) AND public.staff_enabled(auth.uid())) THEN RAISE EXCEPTION 'not allowed'; END IF;
  SELECT COALESCE(rating,0), COALESCE(acceptance_rate,0) INTO rt, acc FROM riders WHERE id = r;
  SELECT count(*) INTO total FROM rider_earnings WHERE rider_id = r AND order_kind <> 'weekly_bonus';
  SELECT count(*) INTO wk FROM rider_earnings WHERE rider_id = r AND order_kind <> 'weekly_bonus' AND created_at >= date_trunc('week', now());
  score := COALESCE(rt,0)*10 + LEAST(COALESCE(acc,0),100)*0.3 + LEAST(total,500)*0.04;
  lvl := CASE WHEN score >= 85 THEN 5 WHEN score >= 70 THEN 4 WHEN score >= 50 THEN 3 WHEN score >= 30 THEN 2 ELSE 1 END;
  RETURN jsonb_build_object('level', lvl, 'score', round(score), 'rating', rt, 'acceptance', acc,
    'total_deliveries', total, 'week_deliveries', wk,
    'book_days_ahead', CASE WHEN lvl >= 4 THEN 7 WHEN lvl = 3 THEN 4 ELSE 2 END,
    'bonus_tiers', jsonb_build_array(jsonb_build_object('target',25,'amount',500), jsonb_build_object('target',50,'amount',1200), jsonb_build_object('target',80,'amount',2200)));
END $function$;

DROP POLICY IF EXISTS "Riders create own verification" ON public.rider_verifications;
CREATE OR REPLACE FUNCTION public.guard_rider_verification_fields()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF auth.role() = 'service_role' OR auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin'::app_role) THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN RAISE EXCEPTION 'Verification is created by the ID check only'; END IF;
  IF (to_jsonb(NEW) - 'application_id' - 'updated_at') IS DISTINCT FROM (to_jsonb(OLD) - 'application_id' - 'updated_at') THEN
    RAISE EXCEPTION 'Verification results cannot be edited';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_rider_verification_fields ON public.rider_verifications;
CREATE TRIGGER guard_rider_verification_fields BEFORE INSERT OR UPDATE ON public.rider_verifications
FOR EACH ROW EXECUTE FUNCTION public.guard_rider_verification_fields();

DROP POLICY IF EXISTS "Anyone can view active ads" ON public.promotional_ads;
CREATE POLICY "Anyone can view active ads" ON public.promotional_ads FOR SELECT
USING (is_active = true AND CURRENT_DATE BETWEEN start_date AND end_date AND payment_status = 'paid');