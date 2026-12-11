CREATE OR REPLACE FUNCTION public.guard_shop_advance_percent() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF coalesce(NEW.advance_percent,0) > 0 THEN
    RAISE EXCEPTION 'Advance payment is unavailable until online payment is live';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_shop_advance_percent ON public.grocery_stores;
CREATE TRIGGER guard_shop_advance_percent BEFORE INSERT OR UPDATE OF advance_percent ON public.grocery_stores
FOR EACH ROW EXECUTE FUNCTION public.guard_shop_advance_percent();