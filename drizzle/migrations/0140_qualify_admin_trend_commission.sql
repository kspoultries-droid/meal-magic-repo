DO $$
DECLARE def text;
BEGIN
 SELECT pg_get_functiondef('public.admin_daily_trend(integer)'::regprocedure) INTO def;
 IF position('SELECT created_at::date d, COALESCE(sum(commission),0) c FROM public.platform_commissions GROUP BY 1' in def) = 0 THEN RAISE EXCEPTION 'Expected admin_daily_trend commission expression not found'; END IF;
 def := replace(def, 'SELECT created_at::date d, COALESCE(sum(commission),0) c FROM public.platform_commissions GROUP BY 1', 'SELECT pc.created_at::date d, COALESCE(sum(pc.commission),0) c FROM public.platform_commissions pc GROUP BY 1');
 EXECUTE def;
END $$;