ALTER TABLE public.service_bookings
 ADD COLUMN inspection_refund_amount numeric(12,2) NOT NULL DEFAULT 0,
 ADD COLUMN inspection_expense_amount numeric(12,2) NOT NULL DEFAULT 0,
 ADD COLUMN inspection_reviewed_at timestamptz,
 ADD COLUMN inspection_reviewed_by uuid,
 ADD COLUMN inspection_review_note text,
 ADD COLUMN inspection_review_evidence_path text;

UPDATE public.service_bookings
SET inspection_refund_amount=inspection_fee_amount
WHERE inspection_refunded_at IS NOT NULL AND inspection_refund_amount=0;

ALTER TABLE public.service_bookings
 ADD CONSTRAINT service_bookings_inspection_refund_amount_check CHECK(inspection_refund_amount>=0),
 ADD CONSTRAINT service_bookings_inspection_expense_amount_check CHECK(inspection_expense_amount>=0),
 ADD CONSTRAINT service_bookings_inspection_review_total_check CHECK(inspection_refund_amount+inspection_expense_amount<=inspection_fee_amount);

COMMENT ON COLUMN public.service_bookings.inspection_refund_amount IS 'Actual wallet refund; partial and zero-refund reviewed cases remain distinguishable.';
COMMENT ON COLUMN public.service_bookings.inspection_expense_amount IS 'Admin-reviewed documented customer-cancellation expense; remains held and is not provider/platform revenue.';
COMMENT ON COLUMN public.service_bookings.inspection_review_evidence_path IS 'Private service-evidence object uploaded by the reviewing active admin for this cancelled booking.';

CREATE OR REPLACE FUNCTION public.service_inspection_before() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE fee numeric; w wallets; remaining numeric;
BEGIN
 IF TG_OP='INSERT' THEN
  SELECT inspection_fee INTO fee FROM services WHERE id=NEW.service_id FOR SHARE;
  fee:=coalesce(fee,0);
  IF fee>0 AND (NULLIF(current_setting('app.inspection_expected_fee',true),'') IS NULL OR NULLIF(current_setting('app.inspection_expected_fee',true),'')::numeric IS DISTINCT FROM fee) THEN RAISE EXCEPTION 'Inspection fee changed; reopen booking and review the fee'; END IF;
  NEW.inspection_fee_amount:=fee; NEW.inspection_collected_at:=NULL; NEW.inspection_refunded_at:=NULL; NEW.inspection_departed_at:=NULL; NEW.inspection_bill_credit:=0;
  NEW.inspection_refund_amount:=0; NEW.inspection_expense_amount:=0; NEW.inspection_reviewed_at:=NULL; NEW.inspection_reviewed_by:=NULL; NEW.inspection_review_note:=NULL; NEW.inspection_review_evidence_path:=NULL;
  RETURN NEW;
 END IF;
 IF NEW.inspection_fee_amount IS DISTINCT FROM OLD.inspection_fee_amount OR NEW.inspection_collected_at IS DISTINCT FROM OLD.inspection_collected_at OR NEW.inspection_refunded_at IS DISTINCT FROM OLD.inspection_refunded_at OR NEW.inspection_departed_at IS DISTINCT FROM OLD.inspection_departed_at OR NEW.inspection_bill_credit IS DISTINCT FROM OLD.inspection_bill_credit OR NEW.inspection_refund_amount IS DISTINCT FROM OLD.inspection_refund_amount OR NEW.inspection_expense_amount IS DISTINCT FROM OLD.inspection_expense_amount OR NEW.inspection_reviewed_at IS DISTINCT FROM OLD.inspection_reviewed_at OR NEW.inspection_reviewed_by IS DISTINCT FROM OLD.inspection_reviewed_by OR NEW.inspection_review_note IS DISTINCT FROM OLD.inspection_review_note OR NEW.inspection_review_evidence_path IS DISTINCT FROM OLD.inspection_review_evidence_path THEN
  IF coalesce(current_setting('app.inspection_internal',true),'')<>'on' THEN RAISE EXCEPTION 'Inspection financial fields are server managed'; END IF;
 END IF;
 IF NEW.status='cancelled' AND OLD.status<>'cancelled' AND OLD.inspection_collected_at IS NOT NULL AND OLD.inspection_refunded_at IS NULL AND OLD.inspection_departed_at IS NULL THEN
  SELECT * INTO w FROM wallets WHERE user_id=OLD.customer_id FOR UPDATE;
  IF w.id IS NULL THEN RAISE EXCEPTION 'Refund wallet unavailable'; END IF;
  UPDATE wallets SET balance=balance+OLD.inspection_fee_amount,total_spent=greatest(0,total_spent-OLD.inspection_fee_amount),updated_at=now() WHERE id=w.id RETURNING balance INTO remaining;
  INSERT INTO wallet_transactions(wallet_id,user_id,type,amount,balance_after,description,reference_id,reference_type,payment_method,status)
   VALUES(w.id,OLD.customer_id,'refund',OLD.inspection_fee_amount,remaining,'Inspection fee refund before departure',OLD.id,'service_inspection','wallet','completed');
  PERFORM post_ledger_txn('inspection_refund','service',OLD.id,jsonb_build_array(jsonb_build_object('account','service_inspection_held','party',OLD.customer_id,'direction','debit','amount',OLD.inspection_fee_amount),jsonb_build_object('account','customer_wallet_payable','party',OLD.customer_id,'direction','credit','amount',OLD.inspection_fee_amount)),'Full inspection refund before departure');
  NEW.inspection_refunded_at:=now(); NEW.inspection_refund_amount:=OLD.inspection_fee_amount; NEW.inspection_expense_amount:=0; NEW.inspection_bill_credit:=0;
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

CREATE OR REPLACE FUNCTION public.can_upload_service_evidence(_path text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT split_part(_path,'/',1)=auth.uid()::text AND (
  EXISTS(SELECT 1 FROM service_bookings b JOIN service_providers p ON p.id=b.provider_id WHERE b.id::text=split_part(_path,'/',2) AND p.user_id=auth.uid() AND b.status='in_progress')
  OR (staff_enabled(auth.uid()) AND has_role(auth.uid(),'admin') AND EXISTS(SELECT 1 FROM service_bookings b WHERE b.id::text=split_part(_path,'/',2) AND b.status='cancelled' AND b.inspection_departed_at IS NOT NULL AND b.inspection_reviewed_at IS NULL))
 ) $$;

CREATE OR REPLACE FUNCTION public.review_service_inspection_refund(_booking_id uuid,_worker_fault boolean,_verified_expense numeric,_review_note text,_evidence_path text DEFAULT NULL)
RETURNS TABLE(refund_amount numeric,approved_expense numeric) LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b service_bookings; w wallets; remaining numeric; refund numeric;
BEGIN
 IF auth.uid() IS NULL OR NOT staff_enabled(auth.uid()) OR NOT has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Active admin finance review required'; END IF;
 IF _worker_fault IS NULL OR length(trim(coalesce(_review_note,'')))<5 THEN RAISE EXCEPTION 'Decision and review evidence note required'; END IF;
 SELECT * INTO b FROM service_bookings WHERE id=_booking_id FOR UPDATE;
 IF b.id IS NULL OR b.status<>'cancelled' OR b.inspection_collected_at IS NULL OR b.inspection_departed_at IS NULL OR b.inspection_fee_amount<=0 OR b.inspection_reviewed_at IS NOT NULL OR b.inspection_refunded_at IS NOT NULL OR b.inspection_refund_amount<>0 THEN RAISE EXCEPTION 'Pending post-departure inspection review required'; END IF;
 IF _verified_expense IS NULL OR _verified_expense::text IN ('NaN','Infinity','-Infinity') OR _verified_expense<0 OR _verified_expense>b.inspection_fee_amount OR _verified_expense<>round(_verified_expense,2) THEN RAISE EXCEPTION 'Verified expense must be between zero and the collected fee'; END IF;
 IF _worker_fault AND _verified_expense<>0 THEN RAISE EXCEPTION 'Worker fault requires a full refund'; END IF;
 IF NOT _worker_fault AND _verified_expense>0 AND (_evidence_path IS NULL OR NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='service-evidence' AND name=_evidence_path AND split_part(name,'/',1)=auth.uid()::text AND split_part(name,'/',2)=b.id::text)) THEN RAISE EXCEPTION 'Private expense evidence upload required'; END IF;
 refund:=round(b.inspection_fee_amount-_verified_expense,2);
 IF refund>0 THEN
  SELECT * INTO w FROM wallets WHERE user_id=b.customer_id FOR UPDATE;
  IF w.id IS NULL THEN RAISE EXCEPTION 'Refund wallet unavailable'; END IF;
  UPDATE wallets SET balance=balance+refund,total_spent=greatest(0,total_spent-refund),updated_at=now() WHERE id=w.id RETURNING balance INTO remaining;
  INSERT INTO wallet_transactions(wallet_id,user_id,type,amount,balance_after,description,reference_id,reference_type,payment_method,status)
   VALUES(w.id,b.customer_id,'refund',refund,remaining,CASE WHEN _worker_fault THEN 'Full inspection refund after verified worker fault' ELSE 'Inspection balance refund after verified cancellation expense review' END,b.id,'service_inspection','wallet','completed');
  PERFORM post_ledger_txn('inspection_refund_review','service',b.id,jsonb_build_array(jsonb_build_object('account','service_inspection_held','party',b.customer_id,'direction','debit','amount',refund),jsonb_build_object('account','customer_wallet_payable','party',b.customer_id,'direction','credit','amount',refund)),'Reviewed inspection refund; retained expense remains held pending separate allocation');
 END IF;
 PERFORM set_config('app.inspection_internal','on',true);
 UPDATE service_bookings SET inspection_refund_amount=refund,inspection_expense_amount=_verified_expense,inspection_refunded_at=CASE WHEN refund>0 THEN now() ELSE NULL END,inspection_bill_credit=0,inspection_reviewed_at=now(),inspection_reviewed_by=auth.uid(),inspection_review_note=left(trim(_review_note),2000),inspection_review_evidence_path=CASE WHEN _verified_expense>0 THEN _evidence_path ELSE NULL END WHERE id=b.id;
 PERFORM set_config('app.inspection_internal','off',true);
 INSERT INTO service_job_events(booking_id,actor_id,action,note) VALUES(b.id,auth.uid(),'inspection_refund_review',left(trim(_review_note)||' | refund='||refund::text||'; documented_expense='||_verified_expense::text,2000));
 RETURN QUERY SELECT refund,_verified_expense;
END $$;

REVOKE ALL ON FUNCTION public.review_service_inspection_refund(uuid,boolean,numeric,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.review_service_inspection_refund(uuid,boolean,numeric,text,text) TO authenticated;
COMMENT ON FUNCTION public.review_service_inspection_refund(uuid,boolean,numeric,text,text) IS 'Active-admin exact-once post-departure review: worker fault refunds fully; customer cancellation requires evidence for approved expense. Retained expense stays held, never automatic revenue or payout.';
