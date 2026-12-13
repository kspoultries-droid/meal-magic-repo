CREATE OR REPLACE FUNCTION public.set_service_checklist(_category_id uuid, _items jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.staff_enabled(auth.uid()) OR NOT (public.has_role(auth.uid(),'admin') OR (public.has_role(auth.uid(),'service_manager') AND public.manages_category(auth.uid(),_category_id))) THEN RAISE EXCEPTION 'Active category supervisor required'; END IF;
 IF _items IS NULL OR jsonb_typeof(_items)<>'array' THEN RAISE EXCEPTION 'Checklist must be an array'; END IF;
 IF jsonb_array_length(_items)>30 THEN RAISE EXCEPTION 'Checklist must have at most 30 items'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(_items) i WHERE trim(coalesce(i->>'id',''))='' OR length(trim(coalesce(i->>'en','')))<3 OR length(trim(coalesce(i->>'ur','')))<3) OR (SELECT count(*) FROM jsonb_array_elements(_items))<>(SELECT count(DISTINCT i->>'id') FROM jsonb_array_elements(_items) i) THEN RAISE EXCEPTION 'Unique IDs and bilingual labels required'; END IF;
 UPDATE public.service_categories SET work_checklist=_items WHERE id=_category_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Category unavailable'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.set_service_checklist(uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.set_service_checklist(uuid,jsonb) TO authenticated;