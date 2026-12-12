CREATE OR REPLACE FUNCTION public.service_job_action(_booking_id uuid, _action text, _note text DEFAULT NULL::text, _bill_path text DEFAULT NULL::text)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE b service_bookings; p service_providers; staff boolean; next_status text; next_stage text;
BEGIN
 SELECT * INTO b FROM service_bookings WHERE id=_booking_id FOR UPDATE;
 IF b.id IS NULL OR auth.uid() IS NULL THEN RAISE EXCEPTION 'Booking unavailable'; END IF;
 SELECT * INTO p FROM service_providers WHERE user_id=auth.uid() LIMIT 1;
 staff:=staff_enabled(auth.uid()) AND (has_role(auth.uid(),'admin') OR (staff_city_allowed(b.city_id) AND (has_role(auth.uid(),'support') OR (has_role(auth.uid(),'service_manager') AND manages_category(auth.uid(),(SELECT category_id FROM services WHERE id=b.service_id))))));
 IF NOT staff AND NOT (has_role(auth.uid(),'mechanic') AND mechanic_can_access_booking(auth.uid(),b.id)) AND NOT (b.customer_id=auth.uid() AND _action='cancel' AND b.status IN ('pending','confirmed')) THEN RAISE EXCEPTION 'Not authorized'; END IF;
 IF b.status IN ('completed','cancelled') THEN RAISE EXCEPTION 'Booking is closed'; END IF;
 next_status:=b.status; next_stage:=b.work_stage;
 CASE _action
 WHEN 'accept' THEN
  IF b.status<>'pending' OR p.id IS NULL OR NOT p.is_active OR NOT p.is_available OR NOT mechanic_can_access_booking(auth.uid(),b.id) THEN RAISE EXCEPTION 'Cannot accept this booking'; END IF;
  UPDATE service_bookings SET provider_id=p.id WHERE id=b.id;
  next_status:='confirmed'; next_stage:='accepted';
 WHEN 'en_route' THEN IF b.status<>'confirmed' OR b.work_stage NOT IN ('accepted','pending') THEN RAISE EXCEPTION 'Accept booking first'; END IF; next_stage:='en_route';
 WHEN 'inspect' THEN IF b.status<>'confirmed' THEN RAISE EXCEPTION 'Accept booking first'; END IF; next_stage:='inspecting';
 WHEN 'start' THEN
  IF b.status<>'confirmed' OR EXISTS(SELECT 1 FROM service_quotations WHERE booking_id=b.id AND status='proposed') THEN RAISE EXCEPTION 'Customer must answer the pending quotation first'; END IF;
  next_status:='in_progress'; next_stage:='working';
 WHEN 'complete' THEN
  IF b.status<>'in_progress' OR length(trim(coalesce(_note,'')))<5 THEN RAISE EXCEPTION 'Completion notes required'; END IF;
  IF _bill_path IS NOT NULL AND NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='service-evidence' AND name=_bill_path AND split_part(name,'/',2)=b.id::text) THEN RAISE EXCEPTION 'Bill upload not found'; END IF;
  next_status:='completed'; next_stage:='completed';
 WHEN 'reject' THEN IF b.status<>'pending' OR (NOT staff AND (SELECT provider_id FROM services WHERE id=b.service_id) IS DISTINCT FROM p.id) THEN RAISE EXCEPTION 'Only the booked provider can reject; contact support for pooled bookings'; END IF; IF length(trim(coalesce(_note,'')))<5 THEN RAISE EXCEPTION 'Reason required'; END IF; next_status:='cancelled'; next_stage:='cancelled';
 WHEN 'cancel' THEN IF length(trim(coalesce(_note,'')))<5 THEN RAISE EXCEPTION 'Cancellation reason required'; END IF; next_status:='cancelled'; next_stage:='cancelled';
 ELSE RAISE EXCEPTION 'Invalid action'; END CASE;
 UPDATE service_bookings SET status=next_status,work_stage=next_stage,final_bill_path=CASE WHEN _action='complete' THEN _bill_path ELSE final_bill_path END,completion_notes=CASE WHEN _action='complete' THEN _note ELSE completion_notes END,completed_at=CASE WHEN _action='complete' THEN now() ELSE completed_at END WHERE id=b.id;
 INSERT INTO service_job_events(booking_id,actor_id,action,note) VALUES(b.id,auth.uid(),_action,nullif(trim(_note),''));
END $function$;

CREATE OR REPLACE FUNCTION public.decide_service_quote(_quotation_id uuid, _approve boolean)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE q service_quotations; b service_bookings;
BEGIN
 SELECT * INTO q FROM service_quotations WHERE id=_quotation_id;
 SELECT * INTO b FROM service_bookings WHERE id=q.booking_id FOR UPDATE;
 SELECT * INTO q FROM service_quotations WHERE id=_quotation_id FOR UPDATE;
 IF q.id IS NULL OR q.customer_id IS DISTINCT FROM auth.uid() OR q.status<>'proposed' OR b.status<>'confirmed' THEN RAISE EXCEPTION 'Pending quotation for your booking required'; END IF;
 UPDATE service_quotations SET status=CASE WHEN _approve THEN 'approved' ELSE 'rejected' END WHERE id=q.id;
 UPDATE service_bookings SET total_amount=CASE WHEN _approve THEN q.total_amount ELSE total_amount END,work_stage=CASE WHEN _approve THEN 'quote_approved' ELSE 'inspecting' END WHERE id=b.id;
 IF _approve THEN
  UPDATE payments SET amount=ROUND(COALESCE(q.total_amount,0),2), updated_at=now(),
    metadata=COALESCE(metadata,'{}'::jsonb)||jsonb_build_object('reconciled_quotation_id',q.id,'previous_amount',amount)
  WHERE order_kind='service' AND order_id=b.id AND status='pending' AND captured_at IS NULL;
 END IF;
 INSERT INTO service_job_events(booking_id,actor_id,action) VALUES(b.id,auth.uid(),CASE WHEN _approve THEN 'quote_approved' ELSE 'quote_rejected' END);
END $function$;