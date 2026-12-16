-- Deleting an order row must not leave payment, rider-offer or staff-case rows pointing at a missing order.
-- Orders that already carry money records (captured payment or ledger transaction) cannot be hard-deleted; cancel them instead.
CREATE OR REPLACE FUNCTION public.order_row_kind(_table text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE _table WHEN 'orders' THEN 'food' WHEN 'grocery_cart_orders' THEN 'grocery_cart' WHEN 'grocery_list_orders' THEN 'grocery_list' WHEN 'service_bookings' THEN 'service' END
$$;

CREATE OR REPLACE FUNCTION public.guard_order_delete() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE k text := public.order_row_kind(TG_TABLE_NAME);
BEGIN
  IF EXISTS (SELECT 1 FROM public.payments WHERE order_kind = k AND order_id = OLD.id AND captured_at IS NOT NULL)
     OR EXISTS (SELECT 1 FROM public.ledger_transactions WHERE order_kind = k AND order_id = OLD.id) THEN
    RAISE EXCEPTION 'اس آرڈر کی رقم کا ریکارڈ موجود ہے؛ اسے حذف نہیں کیا جا سکتا، منسوخ کریں (order has money records; cancel instead of deleting)';
  END IF;
  RETURN OLD;
END $$;

CREATE OR REPLACE FUNCTION public.cleanup_deleted_order() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE k text := public.order_row_kind(TG_TABLE_NAME);
BEGIN
  DELETE FROM public.delivery_offers WHERE order_kind = k AND order_id = OLD.id;
  DELETE FROM public.payments WHERE order_kind = k AND order_id = OLD.id AND captured_at IS NULL;
  UPDATE public.staff_cases c SET status = 'resolved', resolution = 'اصل ریکارڈ حذف ہو گیا', resolved_at = now(), updated_at = now()
   WHERE c.source_kind = TG_TABLE_NAME AND c.source_id = OLD.id::text AND c.status <> 'resolved'
     AND EXISTS (SELECT 1 FROM public.staff_quality_reviews q WHERE q.case_id = c.id);
  DELETE FROM public.staff_cases c WHERE c.source_kind = TG_TABLE_NAME AND c.source_id = OLD.id::text
     AND NOT EXISTS (SELECT 1 FROM public.staff_quality_reviews q WHERE q.case_id = c.id);
  RETURN OLD;
END $$;

REVOKE ALL ON FUNCTION public.order_row_kind(text), public.guard_order_delete(), public.cleanup_deleted_order() FROM PUBLIC, anon, authenticated;

CREATE INDEX IF NOT EXISTS ledger_transactions_order_lookup ON public.ledger_transactions (order_kind, order_id);

DROP TRIGGER IF EXISTS guard_order_delete ON public.orders;
DROP TRIGGER IF EXISTS guard_order_delete ON public.grocery_cart_orders;
DROP TRIGGER IF EXISTS guard_order_delete ON public.grocery_list_orders;
DROP TRIGGER IF EXISTS guard_order_delete ON public.service_bookings;
DROP TRIGGER IF EXISTS cleanup_deleted_order ON public.orders;
DROP TRIGGER IF EXISTS cleanup_deleted_order ON public.grocery_cart_orders;
DROP TRIGGER IF EXISTS cleanup_deleted_order ON public.grocery_list_orders;
DROP TRIGGER IF EXISTS cleanup_deleted_order ON public.service_bookings;
CREATE TRIGGER guard_order_delete BEFORE DELETE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.guard_order_delete();
CREATE TRIGGER guard_order_delete BEFORE DELETE ON public.grocery_cart_orders FOR EACH ROW EXECUTE FUNCTION public.guard_order_delete();
CREATE TRIGGER guard_order_delete BEFORE DELETE ON public.grocery_list_orders FOR EACH ROW EXECUTE FUNCTION public.guard_order_delete();
CREATE TRIGGER guard_order_delete BEFORE DELETE ON public.service_bookings FOR EACH ROW EXECUTE FUNCTION public.guard_order_delete();
CREATE TRIGGER cleanup_deleted_order AFTER DELETE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.cleanup_deleted_order();
CREATE TRIGGER cleanup_deleted_order AFTER DELETE ON public.grocery_cart_orders FOR EACH ROW EXECUTE FUNCTION public.cleanup_deleted_order();
CREATE TRIGGER cleanup_deleted_order AFTER DELETE ON public.grocery_list_orders FOR EACH ROW EXECUTE FUNCTION public.cleanup_deleted_order();
CREATE TRIGGER cleanup_deleted_order AFTER DELETE ON public.service_bookings FOR EACH ROW EXECUTE FUNCTION public.cleanup_deleted_order();
