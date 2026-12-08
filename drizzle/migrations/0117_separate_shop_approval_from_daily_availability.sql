ALTER TABLE public.grocery_stores ADD COLUMN is_approved boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.grocery_stores.is_approved IS 'Platform clearance, independent of owner daily is_active. Only authorized partner staff may change it.';
UPDATE public.grocery_stores s SET is_approved=true WHERE EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=s.owner_id AND r.role='admin') OR EXISTS(SELECT 1 FROM public.partner_applications a WHERE a.user_id=s.owner_id AND a.status='approved' AND a.applicant_type=CASE WHEN s.store_type='wholesale' THEN 'wholesale'::public.partner_type ELSE 'grocery'::public.partner_type END AND a.business_name=s.name AND a.city_id IS NOT DISTINCT FROM s.city_id);
UPDATE public.grocery_stores SET is_active=false WHERE NOT is_approved;
CREATE OR REPLACE FUNCTION public.guard_shop_approval() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE trusted boolean;
BEGIN
 trusted:=current_user IN ('postgres','service_role') OR coalesce(public.has_role(auth.uid(),'admin'),false) OR (coalesce(public.has_permission(auth.uid(),'partners'),false) AND coalesce(public.staff_city_allowed(NEW.city_id),false) AND (TG_OP='INSERT' OR coalesce(public.staff_city_allowed(OLD.city_id),false)));
 IF TG_OP='INSERT' THEN
  IF NOT trusted THEN RAISE EXCEPTION 'Shop registration requires authorized partner approval' USING ERRCODE='42501'; END IF;
  NEW.is_approved:=true;
 ELSIF NEW.is_approved IS DISTINCT FROM OLD.is_approved AND NOT trusted THEN
  RAISE EXCEPTION 'Only authorized partner staff can change shop approval' USING ERRCODE='42501';
 END IF;
 IF NOT NEW.is_approved THEN
  IF NOT trusted AND NEW.is_active IS TRUE THEN RAISE EXCEPTION 'Shop requires platform approval before opening' USING ERRCODE='42501'; END IF;
  NEW.is_active:=false;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER a_guard_shop_approval BEFORE INSERT OR UPDATE ON public.grocery_stores FOR EACH ROW EXECUTE FUNCTION public.guard_shop_approval();
DROP POLICY "Anyone can view all grocery stores" ON public.grocery_stores;
CREATE POLICY "Anyone can view approved grocery stores" ON public.grocery_stores FOR SELECT TO anon,authenticated USING (is_approved);
DROP POLICY "Anyone can view available grocery products" ON public.grocery_products;
CREATE POLICY "Anyone can view approved shop products" ON public.grocery_products FOR SELECT TO anon,authenticated USING (is_available AND EXISTS(SELECT 1 FROM public.grocery_stores s WHERE s.id=store_id AND s.is_approved));
CREATE OR REPLACE FUNCTION public.set_shop_approval(_store_id uuid,_approved boolean,_reason text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.grocery_stores%ROWTYPE;
BEGIN
 SELECT * INTO s FROM public.grocery_stores WHERE id=_store_id FOR UPDATE;
 IF auth.uid() IS NULL OR s.id IS NULL OR NOT (coalesce(public.has_role(auth.uid(),'admin'),false) OR (coalesce(public.has_permission(auth.uid(),'partners'),false) AND coalesce(public.staff_city_allowed(s.city_id),false))) THEN RAISE EXCEPTION 'Shop approval permission or city denied' USING ERRCODE='42501'; END IF;
 IF _approved IS NULL OR length(trim(coalesce(_reason,''))) NOT BETWEEN 5 AND 500 THEN RAISE EXCEPTION 'Approval decision requires a reason of 5 to 500 characters'; END IF;
 UPDATE public.grocery_stores SET is_approved=_approved,is_active=CASE WHEN _approved THEN is_active ELSE false END WHERE id=_store_id;
 INSERT INTO public.staff_audit_log(actor_id,action,entity_type,entity_id,city_id,details) VALUES(auth.uid(),'shop_approval_changed','grocery_stores',s.id::text,s.city_id,jsonb_build_object('before',s.is_approved,'approved',_approved,'reason',trim(_reason)));
END $$;
REVOKE ALL ON FUNCTION public.set_shop_approval(uuid,boolean,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.set_shop_approval(uuid,boolean,text) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.guard_new_shop_order_approval() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.grocery_stores%ROWTYPE;
BEGIN
 SELECT * INTO s FROM public.grocery_stores WHERE id=NEW.store_id FOR SHARE;
 IF s.id IS NULL OR NOT s.is_approved OR NOT coalesce(s.is_active,false) OR s.subscription_status='paused' THEN RAISE EXCEPTION 'Shop is closed or not approved for new orders' USING ERRCODE='42501'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER a_guard_new_shop_order_approval BEFORE INSERT ON public.grocery_cart_orders FOR EACH ROW EXECUTE FUNCTION public.guard_new_shop_order_approval();
CREATE TRIGGER a_guard_new_shop_list_approval BEFORE INSERT ON public.grocery_list_orders FOR EACH ROW EXECUTE FUNCTION public.guard_new_shop_order_approval();
DO $$ DECLARE def text; old_clause text:='WHERE grocery_stores.id=_store_id AND is_active;'; BEGIN
 SELECT pg_get_functiondef('public.create_shop_order(uuid,uuid,text,text,jsonb,double precision,double precision,text,text,boolean,text)'::regprocedure) INTO def;
 IF strpos(def,old_clause)=0 THEN RAISE EXCEPTION 'Expected shop checkout gate not found'; END IF;
 EXECUTE replace(def,old_clause,'WHERE grocery_stores.id=_store_id AND is_approved AND is_active AND subscription_status IS DISTINCT FROM ''paused'' FOR SHARE;');
END $$;