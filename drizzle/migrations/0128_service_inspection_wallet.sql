ALTER TABLE public.services ADD COLUMN inspection_fee numeric(12,2) NOT NULL DEFAULT 0 CHECK(inspection_fee>=0);
COMMENT ON COLUMN public.services.inspection_fee IS 'Active per-service wallet inspection fee; draft fees are not automatically promoted.';
ALTER TABLE public.service_bookings
 ADD COLUMN inspection_fee_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK(inspection_fee_amount>=0),
 ADD COLUMN inspection_collected_at timestamptz,
 ADD COLUMN inspection_refunded_at timestamptz,
 ADD COLUMN inspection_departed_at timestamptz,
 ADD COLUMN inspection_bill_credit numeric(12,2) NOT NULL DEFAULT 0 CHECK(inspection_bill_credit>=0);
INSERT INTO public.ledger_accounts(code,name,account_type,party_type) VALUES ('service_inspection_held','Service inspection funds held','liability','customer') ON CONFLICT(code) DO NOTHING;
CREATE OR REPLACE FUNCTION public.set_service_inspection_fee(_service_id uuid,_amount numeric) RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF auth.uid() IS NULL OR NOT has_role(auth.uid(),'admin') OR NOT staff_enabled(auth.uid()) THEN RAISE EXCEPTION 'Active admin required'; END IF;
 IF _amount IS NULL OR _amount<0 OR _amount::text IN ('NaN','Infinity','-Infinity') OR _amount>9999999999.99 OR _amount<>round(_amount,2) THEN RAISE EXCEPTION 'Invalid inspection fee'; END IF;
 UPDATE services SET inspection_fee=_amount WHERE id=_service_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Service unavailable'; END IF; RETURN _amount;
END $$;
CREATE OR REPLACE FUNCTION public.guard_active_inspection_fee() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF (TG_OP='INSERT' AND NEW.inspection_fee<>0) OR (TG_OP='UPDATE' AND NEW.inspection_fee IS DISTINCT FROM OLD.inspection_fee) THEN
 IF auth.uid() IS NULL OR NOT has_role(auth.uid(),'admin') OR NOT staff_enabled(auth.uid()) THEN RAISE EXCEPTION 'Active admin required'; END IF; END IF; RETURN NEW;
END $$;
CREATE TRIGGER guard_active_inspection_fee BEFORE INSERT OR UPDATE ON public.services FOR EACH ROW EXECUTE FUNCTION public.guard_active_inspection_fee();
CREATE OR REPLACE FUNCTION public.service_inspection_before() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE fee numeric; w wallets; remaining numeric;
BEGIN
 IF TG_OP='INSERT' THEN
  SELECT inspection_fee INTO fee FROM services WHERE id=NEW.service_id FOR SHARE;
  fee:=coalesce(fee,0);
  IF fee>0 AND (NULLIF(current_setting('app.inspection_expected_fee',true),'') IS NULL OR NULLIF(current_setting('app.inspection_expected_fee',true),'')::numeric IS DISTINCT FROM fee) THEN RAISE EXCEPTION 'Inspection fee changed; reopen booking and review the fee'; END IF;
  NEW.inspection_fee_amount:=fee; NEW.inspection_collected_at:=NULL; NEW.inspection_refunded_at:=NULL; NEW.inspection_departed_at:=NULL; NEW.inspection_bill_credit:=0;
  RETURN NEW;
 END IF;
 IF NEW.inspection_fee_amount IS DISTINCT FROM OLD.inspection_fee_amount OR NEW.inspection_collected_at IS DISTINCT FROM OLD.inspection_collected_at OR NEW.inspection_refunded_at IS DISTINCT FROM OLD.inspection_refunded_at OR NEW.inspection_departed_at IS DISTINCT FROM OLD.inspection_departed_at OR NEW.inspection_bill_credit IS DISTINCT FROM OLD.inspection_bill_credit THEN
  IF coalesce(current_setting('app.inspection_internal',true),'')<>'on' THEN RAISE EXCEPTION 'Inspection financial fields are server managed'; END IF;
 END IF;
 IF NEW.status='cancelled' AND OLD.status<>'cancelled' AND OLD.inspection_collected_at IS NOT NULL AND OLD.inspection_refunded_at IS NULL AND OLD.inspection_departed_at IS NULL THEN
  SELECT * INTO w FROM wallets WHERE user_id=OLD.customer_id FOR UPDATE;
  IF w.id IS NULL THEN RAISE EXCEPTION 'Refund wallet unavailable'; END IF;
  UPDATE wallets SET balance=balance+OLD.inspection_fee_amount,total_spent=greatest(0,total_spent-OLD.inspection_fee_amount),updated_at=now() WHERE id=w.id RETURNING balance INTO remaining;
  INSERT INTO wallet_transactions(wallet_id,user_id,type,amount,balance_after,description,reference_id,reference_type,payment_method,status)
   VALUES(w.id,OLD.customer_id,'refund',OLD.inspection_fee_amount,remaining,'Inspection fee refund before departure',OLD.id,'service_inspection','wallet','completed');
  PERFORM post_ledger_txn('inspection_refund','service',OLD.id,jsonb_build_array(jsonb_build_object('account','service_inspection_held','party',OLD.customer_id,'direction','debit','amount',OLD.inspection_fee_amount),jsonb_build_object('account','customer_wallet_payable','party',OLD.customer_id,'direction','credit','amount',OLD.inspection_fee_amount)),'Full inspection refund before departure');
  NEW.inspection_refunded_at:=now(); NEW.inspection_bill_credit:=0;
 END IF;
 IF NEW.status<>'cancelled' AND (NEW.work_stage IN ('en_route','inspecting','awaiting_quote','quote_approved','working','completed') OR NEW.status IN ('in_progress','completed')) THEN
  IF NEW.inspection_fee_amount>0 AND (NEW.inspection_collected_at IS NULL OR NEW.inspection_refunded_at IS NOT NULL) THEN RAISE EXCEPTION 'Verified inspection fee payment required before departure'; END IF;
  IF OLD.inspection_departed_at IS NULL AND (NEW.work_stage IN ('en_route','inspecting','working','completed') OR NEW.status IN ('in_progress','completed')) THEN NEW.inspection_departed_at:=now(); END IF;
 END IF;
 IF NEW.inspection_collected_at IS NOT NULL AND NEW.inspection_refunded_at IS NULL AND NEW.status<>'cancelled' THEN
  NEW.inspection_bill_credit:=least(NEW.inspection_fee_amount,greatest(coalesce(NEW.total_amount,0),0));
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER z_service_inspection_before BEFORE INSERT OR UPDATE ON public.service_bookings FOR EACH ROW EXECUTE FUNCTION public.service_inspection_before();
CREATE OR REPLACE FUNCTION public.service_inspection_collect() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE w wallets; remaining numeric;
BEGIN
 IF NEW.inspection_fee_amount<=0 THEN RETURN NEW; END IF;
 SELECT * INTO w FROM wallets WHERE user_id=NEW.customer_id FOR UPDATE;
 IF w.id IS NULL OR w.balance<NEW.inspection_fee_amount THEN RAISE EXCEPTION 'Insufficient confirmed wallet balance for inspection fee'; END IF;
 UPDATE wallets SET balance=balance-NEW.inspection_fee_amount,total_spent=total_spent+NEW.inspection_fee_amount,updated_at=now() WHERE id=w.id RETURNING balance INTO remaining;
 INSERT INTO wallet_transactions(wallet_id,user_id,type,amount,balance_after,description,reference_id,reference_type,payment_method,status)
 VALUES(w.id,NEW.customer_id,'payment',NEW.inspection_fee_amount,remaining,'Service inspection fee paid to EasyLife',NEW.id,'service_inspection','wallet','completed');
 PERFORM post_ledger_txn('inspection_collection','service',NEW.id,jsonb_build_array(jsonb_build_object('account','customer_wallet_payable','party',NEW.customer_id,'direction','debit','amount',NEW.inspection_fee_amount),jsonb_build_object('account','service_inspection_held','party',NEW.customer_id,'direction','credit','amount',NEW.inspection_fee_amount)),'Inspection fee from confirmed wallet balance');
 PERFORM set_config('app.inspection_internal','on',true);
 UPDATE service_bookings SET inspection_collected_at=now() WHERE id=NEW.id;
 PERFORM set_config('app.inspection_internal','off',true);
 RETURN NEW;
END $$;
CREATE TRIGGER zz_service_inspection_collect AFTER INSERT ON public.service_bookings FOR EACH ROW EXECUTE FUNCTION public.service_inspection_collect();
CREATE OR REPLACE FUNCTION public.service_inspection_payment_balance() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 UPDATE payments SET amount=greatest(coalesce(NEW.total_amount,0)-NEW.inspection_bill_credit,0),status=CASE WHEN NEW.status='cancelled' THEN 'cancelled' ELSE status END,metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('inspection_bill_credit',NEW.inspection_bill_credit),updated_at=now()
 WHERE order_kind='service' AND order_id=NEW.id AND status='pending' AND captured_at IS NULL;
 RETURN NEW; END $$;
CREATE TRIGGER zz_service_inspection_payment_balance AFTER UPDATE ON public.service_bookings FOR EACH ROW EXECUTE FUNCTION public.service_inspection_payment_balance();
CREATE OR REPLACE FUNCTION public.create_service_booking(_service_id uuid,_address text,_scheduled_date date,_scheduled_time time,_notes text,_expected_fee numeric) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE result uuid; BEGIN
 IF _expected_fee IS NULL OR _expected_fee<0 OR _expected_fee::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Review inspection fee'; END IF;
 PERFORM set_config('app.inspection_expected_fee',_expected_fee::text,true);
 result:=public.create_service_booking(_service_id,_address,_scheduled_date,_scheduled_time,_notes);
 PERFORM set_config('app.inspection_expected_fee','',true);
 RETURN result;
END $$;
-- Keep pending quotation reconciliation on the balance after the inspection credit.
DO $$ DECLARE definition text; BEGIN
 definition:=pg_get_functiondef('public.decide_service_quote(uuid,boolean)'::regprocedure);
 IF position('amount=ROUND(COALESCE(q.total_amount,0),2)' in definition)=0 THEN RAISE EXCEPTION 'Unexpected quotation function; review required'; END IF;
 definition:=replace(definition,'amount=ROUND(COALESCE(q.total_amount,0),2)','amount=greatest(ROUND(COALESCE(q.total_amount,0),2)-(SELECT inspection_bill_credit FROM service_bookings WHERE id=b.id),0)');
 definition:=replace(definition,'DECLARE q service_quotations; b service_bookings;','DECLARE q service_quotations; b service_bookings; previous_payment_amount numeric;');
 definition:=replace(definition,'UPDATE service_quotations SET status=', 'SELECT amount INTO previous_payment_amount FROM payments WHERE order_kind=''service'' AND order_id=b.id; UPDATE service_quotations SET status=');
 definition:=replace(definition,'''previous_amount'',amount','''previous_amount'',previous_payment_amount');
 EXECUTE definition;
END $$;
REVOKE INSERT,UPDATE ON public.service_bookings FROM authenticated,anon;
REVOKE ALL ON FUNCTION public.set_service_inspection_fee(uuid,numeric), public.create_service_booking(uuid,text,date,time,text,numeric) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.set_service_inspection_fee(uuid,numeric), public.create_service_booking(uuid,text,date,time,text,numeric) TO authenticated;
REVOKE ALL ON FUNCTION public.service_inspection_before(), public.service_inspection_collect(), public.service_inspection_payment_balance(), public.guard_active_inspection_fee() FROM PUBLIC,anon,authenticated;
