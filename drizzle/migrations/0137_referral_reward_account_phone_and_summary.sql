-- Referral reward: ordinary orders carry no receiver_phone (only gift orders do), so the one-phone-one-reward
-- check must use the new customer's own account phone; the gift receiver phone is only a fallback.
CREATE OR REPLACE FUNCTION public.reward_referral()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $function$
declare referrer uuid; prior int; ph text; ref_ph text; monthly int; food numeric;
begin
  if new.status = 'delivered' and (old.status is distinct from 'delivered') then
    select p.referred_by into referrer from public.profiles p where p.id = new.customer_id;
    if referrer is null or referrer = new.customer_id then return new; end if;
    -- real delivery by a rider, meaningful food value
    food := coalesce(new.total_amount,0) - coalesce(new.delivery_fee,0) - coalesce(new.discount_amount,0) + coalesce(new.platform_delivery_subsidy,0);
    if new.rider_id is null or food < 500 then return new; end if;
    select count(*) into prior from public.orders
      where customer_id = new.customer_id and status = 'delivered' and id <> new.id;
    if prior > 0 then return new; end if;
    -- one phone = one reward, and not the referrer's own phone
    select right(regexp_replace(coalesce(nullif(trim(p.phone),''), new.receiver_phone, ''), '\D', '', 'g'), 10)
      into ph from public.profiles p where p.id = new.customer_id;
    if ph is null or length(ph) < 10 then return new; end if;
    select right(regexp_replace(coalesce(phone,''), '\D', '', 'g'), 10) into ref_ph from public.profiles where id = referrer;
    if ref_ph = ph then return new; end if;
    if exists (select 1 from public.referral_rewards where phone_norm = ph or referee_id = new.customer_id) then return new; end if;
    if exists (select 1 from public.orders o where o.customer_id = referrer
               and right(regexp_replace(coalesce(o.receiver_phone,''), '\D', '', 'g'), 10) = ph) then return new; end if;
    -- monthly cap per referrer
    select count(*) into monthly from public.referral_rewards
      where referrer_id = referrer and created_at > now() - interval '30 days';
    if monthly >= 10 then return new; end if;
    insert into public.referral_rewards (referrer_id, referee_id, order_id, phone_norm)
      values (referrer, new.customer_id, new.id, ph);
    perform public.credit_wallet(referrer, 100, 'ریفرل انعام — نیا گاہک / Referral reward', new.id);
    perform public.notify_user(referrer, 'wallet', '🎉 ریفرل انعام', 'آپ کے دوست کا پہلا آرڈر مکمل ہوا — Rs 100 آپ کے والیٹ میں آ گئے', '/wallet');
  end if;
  return new;
end $function$;

-- Inviter's own tracker: counts plus first names only, never phones or addresses.
CREATE OR REPLACE FUNCTION public.my_referral_summary()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $function$
  WITH friends AS (
    SELECT p.id, p.created_at, split_part(trim(coalesce(p.full_name,'')), ' ', 1) AS name,
      CASE WHEN EXISTS (SELECT 1 FROM public.referral_rewards r WHERE r.referee_id = p.id AND r.referrer_id = auth.uid()) THEN 'rewarded'
           WHEN EXISTS (SELECT 1 FROM public.orders o WHERE o.customer_id = p.id AND o.status <> 'cancelled') THEN 'ordered'
           ELSE 'joined' END AS status
    FROM public.profiles p WHERE auth.uid() IS NOT NULL AND p.referred_by = auth.uid()
  )
  SELECT jsonb_build_object(
    'joined', (SELECT count(*) FROM friends),
    'rewarded', (SELECT count(*) FROM friends WHERE status = 'rewarded'),
    'earned', (SELECT count(*) FROM friends WHERE status = 'rewarded') * 100,
    'friends', coalesce((SELECT jsonb_agg(jsonb_build_object('name', f.name, 'status', f.status, 'joined_at', f.created_at) ORDER BY f.created_at DESC)
                         FROM (SELECT * FROM friends ORDER BY created_at DESC LIMIT 30) f), '[]'::jsonb))
$function$;
REVOKE EXECUTE ON FUNCTION public.my_referral_summary() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_referral_summary() TO authenticated;
