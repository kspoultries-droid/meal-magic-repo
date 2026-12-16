-- Catalog services have no city, so their bookings carry none; such a booking is open to the category's providers in any city.
-- A booking that does name a city still needs a provider of that same city.
CREATE OR REPLACE FUNCTION public.mechanic_can_access_booking(_user_id uuid, _booking_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
 SELECT EXISTS (SELECT 1 FROM service_bookings b JOIN services s ON s.id=b.service_id JOIN service_providers p ON p.user_id=_user_id WHERE b.id=_booking_id AND (b.provider_id=p.id OR (b.provider_id IS NULL AND b.status='pending' AND p.is_active AND p.is_available AND (b.city_id IS NULL OR p.city_id IS NOT DISTINCT FROM b.city_id) AND (s.provider_id=p.id OR (s.provider_id IS NULL AND p.category_id=s.category_id)))))
$function$;

CREATE OR REPLACE FUNCTION public.service_assignment_candidates(_booking_id uuid)
 RETURNS TABLE(id uuid, name text, rating numeric) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
 IF NOT can_supervise_service(_booking_id) THEN RAISE EXCEPTION 'Category supervisor required'; END IF;
 RETURN QUERY SELECT p.id,p.name,p.rating FROM service_providers p JOIN service_bookings b ON b.id=_booking_id JOIN services s ON s.id=b.service_id WHERE p.is_active AND p.is_available AND p.id IS DISTINCT FROM b.provider_id AND (b.city_id IS NULL OR p.city_id IS NOT DISTINCT FROM b.city_id) AND (p.category_id=s.category_id OR EXISTS(SELECT 1 FROM services x WHERE x.provider_id=p.id AND x.category_id=s.category_id AND x.is_active)) AND service_provider_is_approved(p.id) AND NOT EXISTS(SELECT 1 FROM service_bookings j WHERE j.provider_id=p.id AND j.id<>b.id AND j.status IN ('confirmed','in_progress')) ORDER BY p.rating DESC NULLS LAST LIMIT 50;
END $function$;
