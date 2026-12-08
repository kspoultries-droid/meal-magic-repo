DO $$ DECLARE def text; needle text; BEGIN
 SELECT pg_get_functiondef('public.get_top_selling_grocery_products(integer)'::regprocedure) INTO def;
 needle:='WHERE p.is_available IS DISTINCT FROM false';
 IF strpos(def,needle)=0 THEN RAISE EXCEPTION 'Expected bestseller filter not found'; END IF;
 EXECUTE replace(def,needle,'WHERE st.is_approved AND p.is_available IS DISTINCT FROM false');
 SELECT pg_get_functiondef('public.sync_shop_open_state()'::regprocedure) INTO def;
 needle:='FROM public.grocery_stores
     WHERE opening_time IS NOT NULL AND closing_time IS NOT NULL';
 IF strpos(def,needle)=0 THEN RAISE EXCEPTION 'Expected grocery schedule filter not found'; END IF;
 EXECUTE replace(def,needle,'FROM public.grocery_stores
     WHERE is_approved AND opening_time IS NOT NULL AND closing_time IS NOT NULL');
END $$;