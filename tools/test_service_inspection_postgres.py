"""Disposable PostgreSQL regression; never connects to Cloud or writes real orders."""
import os
from pathlib import Path
import pwd
import shutil
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]


class ServiceInspectionPostgres(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.root = Path(tempfile.mkdtemp(prefix='service-fee-pg-', dir='/tmp'))
        cls.user = 'nobody' if os.getuid() == 0 else pwd.getpwuid(os.getuid()).pw_name
        cls.prefix = ['runuser', '-u', cls.user, '--'] if os.getuid() == 0 else []
        if os.getuid() == 0:
            account = pwd.getpwnam(cls.user)
            os.chown(cls.root, account.pw_uid, account.pw_gid)
        cls.data = cls.root / 'data'
        cls.started = False
        cls.addClassCleanup(cls.cleanup)
        subprocess.run(cls.prefix + ['initdb', '-D', str(cls.data), '-A', 'trust', '-U', cls.user], check=True, stdout=subprocess.DEVNULL)
        subprocess.run(cls.prefix + ['pg_ctl', '-D', str(cls.data), '-l', str(cls.root / 'server.log'), '-o', f"-k {cls.root} -p 55441 -c listen_addresses=''", '-w', 'start'], check=True, stdout=subprocess.DEVNULL)
        cls.started = True
        cls.sql(FIXTURE)
        cls.sql((ROOT / 'drizzle/migrations/0125_service_supervisor_scope_and_quote_payment.sql').read_text())
        cls.sql((ROOT / 'drizzle/migrations/0127_service_checklist_active_supervisor_guard.sql').read_text())
        migration = next(iter(sorted((ROOT / 'drizzle/migrations').glob('*_service_inspection_wallet.sql'))))
        cls.sql(migration.read_text())
        cls.sql((ROOT / "drizzle/migrations/0129_service_pricing_modes.sql").read_text())
        cls.sql((ROOT / "drizzle/migrations/0130_service_fixed_scope_consent.sql").read_text())
        cls.sql((ROOT / "tools/sql/service_post_departure_refund_review.sql").read_text())
    @classmethod
    def cleanup(cls):
        if cls.started:
            subprocess.run(cls.prefix + ['pg_ctl', '-D', str(cls.data), '-m', 'immediate', '-w', 'stop'], check=True, stdout=subprocess.DEVNULL)
        shutil.rmtree(cls.root)

    @classmethod
    def sql(cls, query, check=True):
        env = {key: value for key, value in os.environ.items() if not key.startswith('PG')}
        query="SET app.test_uid='00000000-0000-0000-0000-000000000001'; SET app.test_role='admin'; "+query
        result = subprocess.run(['psql', '-q', '-X', '-h', str(cls.root), '-p', '55441', '-U', cls.user, '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-At', '-c', query], env=env, capture_output=True, text=True, check=False)
        if check and result.returncode: raise AssertionError(result.stderr)
        return result

    def setUp(self):
        self.sql("TRUNCATE service_bookings,services,service_categories,wallets,wallet_transactions,payments,service_job_events,service_quotations,ledger_transactions; INSERT INTO service_categories VALUES('00000000-0000-0000-0000-000000000010','[]'); INSERT INTO services(id,category_id,inspection_fee,price) VALUES('00000000-0000-0000-0000-000000000020','00000000-0000-0000-0000-000000000010',300,1500); INSERT INTO wallets(user_id,balance) VALUES('00000000-0000-0000-0000-000000000001',1000);")

    def as_user(self, sql, check=True, suspended=False, city=True, role='customer', uid='00000000-0000-0000-0000-000000000001'):
        return self.sql(f"SET app.test_uid='{uid}'; SET app.test_role='{role}'; SET app.test_suspended='{str(suspended).lower()}'; SET app.test_city='{str(city).lower()}'; "+sql,check)

    def book(self, fee=300, check=True):
        return self.as_user(f"SELECT create_service_booking('00000000-0000-0000-0000-000000000020','Test address','2099-01-01','09:00','test',{fee});",check)

    def test_collection_and_balanced_held_ledger(self):
        self.book()
        self.assertEqual(self.sql('SELECT balance FROM wallets').stdout.strip(),'700.00')
        self.assertEqual(self.sql('SELECT inspection_fee_amount||\'|\'||inspection_bill_credit FROM service_bookings').stdout.strip(),'300.00|300.00')
        self.assertEqual(self.sql('SELECT amount FROM payments').stdout.strip(),'1200.00')
        self.assertEqual(self.sql('SELECT count(*) FROM ledger_transactions').stdout.strip(),'1')

    def test_insufficient_balance_rolls_back_booking_and_payment(self):
        self.sql('UPDATE wallets SET balance=299')
        result=self.book(check=False)
        self.assertIn('Insufficient confirmed wallet balance',result.stderr)
        self.assertEqual(self.sql('SELECT count(*) FROM service_bookings').stdout.strip(),'0')
        self.assertEqual(self.sql('SELECT count(*) FROM payments').stdout.strip(),'0')
        self.assertEqual(self.sql('SELECT balance FROM wallets').stdout.strip(),'299')

    def test_changed_fee_requires_review(self):
        self.assertIn('fee changed',self.book(200,False).stderr)
        self.assertEqual(self.sql('SELECT count(*) FROM service_bookings').stdout.strip(),'0')

    def test_zero_fee_needs_no_wallet(self):
        self.sql('UPDATE services SET inspection_fee=0; DELETE FROM wallets;')
        self.book(0)
        self.assertEqual(self.sql('SELECT count(*) FROM wallet_transactions').stdout.strip(),'0')
        self.assertEqual(self.sql('SELECT amount FROM payments').stdout.strip(),'1500')

    def cancel(self):
        return self.as_user("SELECT service_job_action((SELECT id FROM service_bookings),'cancel','Test cancellation');")

    def test_full_refund_before_departure_exactly_once(self):
        self.book(); self.cancel()
        self.assertEqual(self.sql('SELECT balance FROM wallets').stdout.strip(),'1000.00')
        self.assertEqual(self.sql("SELECT count(*) FROM wallet_transactions WHERE type='refund'").stdout.strip(),'1')
        result=self.as_user("SELECT service_job_action((SELECT id FROM service_bookings),'cancel','Test cancellation');",False)
        self.assertNotEqual(result.returncode,0)
        self.assertEqual(self.sql('SELECT balance FROM wallets').stdout.strip(),'1000.00')
        self.assertEqual(self.sql('SELECT status FROM payments').stdout.strip(),'cancelled')

    def test_departure_ends_automatic_refund(self):
        self.book(); self.sql("UPDATE service_bookings SET status='confirmed',work_stage='accepted'")
        self.as_user("SELECT service_job_action((SELECT id FROM service_bookings),'en_route');",role='admin')
        self.cancel()
        self.assertEqual(self.sql('SELECT balance FROM wallets').stdout.strip(),'700.00')
        self.assertEqual(self.sql("SELECT count(*) FROM wallet_transactions WHERE type='refund'").stdout.strip(),'0')

    def test_inspection_cannot_bypass_departure_boundary(self):
        self.book(); self.sql("UPDATE service_bookings SET status='confirmed',work_stage='accepted'")
        self.as_user("SELECT service_job_action((SELECT id FROM service_bookings),'inspect');",role='admin')
        self.assertEqual(self.sql('SELECT inspection_departed_at IS NOT NULL FROM service_bookings').stdout.strip(),'t')

    def test_unpaid_inspection_blocks_every_work_path(self):
        self.book(); self.sql("SET app.inspection_internal='on'; UPDATE service_bookings SET inspection_collected_at=NULL;")
        for action in ['en_route','inspect','start']:
            self.sql("UPDATE service_bookings SET status='confirmed',work_stage='accepted'")
            result=self.as_user(f"SELECT service_job_action((SELECT id FROM service_bookings),'{action}');",False,role='admin')
            self.assertIn('Verified inspection fee payment required',result.stderr)

    def test_snapshot_survives_service_fee_edit(self):
        self.book(); self.sql('UPDATE services SET inspection_fee=500')
        self.assertEqual(self.sql('SELECT inspection_fee_amount FROM service_bookings').stdout.strip(),'300.00')

    def test_direct_financial_edits_are_denied(self):
        self.book()
        result=self.as_user('UPDATE service_bookings SET inspection_fee_amount=1',False)
        self.assertIn('server managed',result.stderr)

    def quote(self, total=2000, captured=False):
        self.book(); self.sql("UPDATE service_bookings SET status='confirmed',work_stage='accepted'; INSERT INTO service_quotations(id,booking_id,customer_id,status,total_amount) SELECT '00000000-0000-0000-0000-000000000030',id,customer_id,'proposed',"+str(total)+" FROM service_bookings")
        if captured: self.sql("UPDATE payments SET captured_at=now(),status='captured',amount=1500")
        self.as_user("SELECT decide_service_quote('00000000-0000-0000-0000-000000000030',true)")

    def test_quote_credit_not_double_subtracted(self):
        self.quote()
        self.assertEqual(self.sql('SELECT amount FROM payments').stdout.strip(),'1700.00')
        self.assertEqual(self.sql("SELECT metadata->>'previous_amount' FROM payments").stdout.strip(),'1200.00')
        self.assertEqual(self.sql('SELECT balance FROM wallets').stdout.strip(),'700.00')

    def test_lower_quote_never_has_negative_balance(self):
        self.quote(200)
        self.assertEqual(self.sql('SELECT amount FROM payments').stdout.strip(),'0.00')
        self.assertEqual(self.sql('SELECT inspection_bill_credit FROM service_bookings').stdout.strip(),'200.00')

    def test_captured_payment_not_overwritten(self):
        self.quote(captured=True)
        self.assertEqual(self.sql('SELECT amount FROM payments').stdout.strip(),'1500')

    def test_suspended_and_wrong_city_actions_denied(self):
        self.book()
        for suspended,city in [(True,True),(False,False)]:
            r=self.as_user("SELECT service_job_action((SELECT id FROM service_bookings),'inspect');",False,suspended=suspended,city=city,role='service_manager')
            self.assertIn('Not authorized',r.stderr)

    def test_concurrent_bookings_cannot_overdraw_wallet(self):
        from concurrent.futures import ThreadPoolExecutor
        self.sql('UPDATE wallets SET balance=500')
        with ThreadPoolExecutor(max_workers=2) as pool:
            results=list(pool.map(lambda _: self.book(check=False),range(2)))
        self.assertEqual(sum(r.returncode==0 for r in results),1)
        self.assertEqual(self.sql('SELECT balance FROM wallets').stdout.strip(),'200.00')
        self.assertEqual(self.sql('SELECT count(*) FROM service_bookings').stdout.strip(),'1')
        self.assertEqual(self.sql('SELECT count(*) FROM wallet_transactions').stdout.strip(),'1')

    def test_cancel_departure_race_preserves_money(self):
        from concurrent.futures import ThreadPoolExecutor
        self.book(); self.sql("UPDATE service_bookings SET status='confirmed',work_stage='accepted'")
        def run(action):
            return self.as_user(f"SELECT service_job_action((SELECT id FROM service_bookings),'{action}','Race cancellation');",False,role='admin')
        with ThreadPoolExecutor(max_workers=2) as pool:
            list(pool.map(run,['cancel','en_route']))
        state=self.sql("SELECT inspection_departed_at IS NOT NULL FROM service_bookings").stdout.strip()
        self.assertEqual(self.sql('SELECT balance FROM wallets').stdout.strip(),'700.00' if state=='t' else '1000.00')
        self.assertEqual(self.sql('SELECT status FROM service_bookings').stdout.strip(),'cancelled')
        self.assertEqual(self.sql("SELECT count(*) FROM wallet_transactions WHERE type='refund'").stdout.strip(),'0' if state=='t' else '1')

    def departed_cancel(self):
        self.book()
        self.sql("UPDATE service_bookings SET status='confirmed',work_stage='accepted'")
        self.as_user("SELECT service_job_action((SELECT id FROM service_bookings),'en_route');",role='admin')
        self.cancel()

    def review(self, worker=True, expense=0, path=None, check=True, suspended=False, role='admin'):
        path_sql=f"'{path}'" if path else 'NULL'
        return self.as_user(f"SELECT review_service_inspection_refund((SELECT id FROM service_bookings),{str(worker).lower()},{expense},'Verified review evidence',{path_sql});",check,suspended=suspended,role=role,uid='00000000-0000-0000-0000-000000000002')

    def evidence(self, booking='(SELECT id FROM service_bookings)'):
        self.sql(f"INSERT INTO storage.objects VALUES('service-evidence','00000000-0000-0000-0000-000000000002/'||{booking}||'/receipt.jpg')")

    def test_worker_fault_refunds_full_fee_exactly_once(self):
        self.departed_cancel(); self.review()
        self.assertEqual(self.sql('SELECT balance FROM wallets').stdout.strip(),'1000.00')
        self.assertEqual(self.sql("SELECT inspection_refund_amount||'|'||inspection_expense_amount||'|'||(inspection_reviewed_by='00000000-0000-0000-0000-000000000002') FROM service_bookings").stdout.strip(),'300.00|0.00|true')
        self.assertEqual(self.sql("SELECT count(*) FROM wallet_transactions WHERE type='refund'").stdout.strip(),'1')
        self.assertIn('Pending post-departure',self.review(check=False).stderr)
        self.assertEqual(self.sql('SELECT balance FROM wallets').stdout.strip(),'1000.00')

    def test_customer_cancellation_partial_refund_keeps_expense_held(self):
        self.departed_cancel(); self.evidence()
        self.assertIn('Private expense evidence',self.review(worker=False,expense=100,path='PLACEHOLDER',check=False).stderr)
        booking=self.sql('SELECT id FROM service_bookings').stdout.strip()
        self.review(worker=False,expense=100,path=f'00000000-0000-0000-0000-000000000002/{booking}/receipt.jpg')
        self.assertEqual(self.sql("SELECT balance||'|'||total_spent FROM wallets").stdout.strip(),'900.00|100.00')
        self.assertEqual(self.sql("SELECT inspection_refund_amount||'|'||inspection_expense_amount FROM service_bookings").stdout.strip(),'200.00|100.00')
        self.assertEqual(self.sql("SELECT count(*) FROM wallet_transactions WHERE type='refund'").stdout.strip(),'1')
        self.assertEqual(self.sql('SELECT count(*) FROM ledger_transactions').stdout.strip(),'2')

    def test_positive_expense_requires_matching_private_evidence(self):
        self.departed_cancel()
        result=self.review(worker=False,expense=100,check=False)
        self.assertIn('Private expense evidence',result.stderr)
        self.assertEqual(self.sql('SELECT balance FROM wallets').stdout.strip(),'700.00')
        self.assertEqual(self.sql('SELECT inspection_reviewed_at IS NULL FROM service_bookings').stdout.strip(),'t')

    def test_zero_expense_customer_cancellation_refunds_full_fee(self):
        self.departed_cancel(); self.review(worker=False,expense=0)
        self.assertEqual(self.sql('SELECT balance FROM wallets').stdout.strip(),'1000.00')
        self.assertEqual(self.sql('SELECT inspection_expense_amount FROM service_bookings').stdout.strip(),'0.00')

    def test_zero_refund_review_moves_no_wallet_or_revenue(self):
        self.departed_cancel(); self.evidence()
        booking=self.sql('SELECT id FROM service_bookings').stdout.strip()
        self.review(worker=False,expense=300,path=f'00000000-0000-0000-0000-000000000002/{booking}/receipt.jpg')
        self.assertEqual(self.sql('SELECT balance FROM wallets').stdout.strip(),'700.00')
        self.assertEqual(self.sql('SELECT inspection_refunded_at IS NULL FROM service_bookings').stdout.strip(),'t')
        self.assertEqual(self.sql('SELECT inspection_reviewed_at IS NOT NULL FROM service_bookings').stdout.strip(),'t')
        self.assertEqual(self.sql("SELECT count(*) FROM wallet_transactions WHERE type='refund'").stdout.strip(),'0')
        self.assertEqual(self.sql('SELECT count(*) FROM ledger_transactions').stdout.strip(),'1')

    def test_invalid_or_worker_fault_expense_is_rejected_atomically(self):
        self.departed_cancel()
        for worker,expense in [(True,100),(False,-1),(False,301),(False,'NaN')]:
            self.assertNotEqual(self.review(worker=worker,expense=expense,check=False).returncode,0)
        self.assertEqual(self.sql('SELECT balance FROM wallets').stdout.strip(),'700.00')
        self.assertEqual(self.sql('SELECT inspection_reviewed_at IS NULL FROM service_bookings').stdout.strip(),'t')

    def test_only_active_admin_reviews_post_departure_refund(self):
        self.departed_cancel()
        self.assertIn('Active admin',self.review(check=False,role='customer').stderr)
        self.assertIn('Active admin',self.review(check=False,suspended=True).stderr)
        self.assertEqual(self.sql('SELECT balance FROM wallets').stdout.strip(),'700.00')

    def test_review_requires_actual_departure_cancellation_and_collection(self):
        self.book(); self.cancel()
        self.assertIn('Pending post-departure',self.review(check=False).stderr)
        self.assertEqual(self.sql('SELECT balance FROM wallets').stdout.strip(),'1000.00')

    def test_new_review_fields_are_server_managed(self):
        self.departed_cancel()
        self.assertIn('server managed',self.as_user('UPDATE service_bookings SET inspection_expense_amount=100',False).stderr)
        self.assertIn('server managed',self.as_user("UPDATE service_bookings SET inspection_reviewed_at=now()",False,role='admin').stderr)

    def test_concurrent_reviews_refund_once(self):
        from concurrent.futures import ThreadPoolExecutor
        self.departed_cancel()
        with ThreadPoolExecutor(max_workers=2) as pool:
            results=list(pool.map(lambda _:self.review(check=False),range(2)))
        self.assertEqual(sum(r.returncode==0 for r in results),1)
        self.assertEqual(self.sql('SELECT balance FROM wallets').stdout.strip(),'1000.00')
        self.assertEqual(self.sql("SELECT count(*) FROM wallet_transactions WHERE type='refund'").stdout.strip(),'1')

    def fixed(self):
        self.sql("SELECT set_service_pricing('00000000-0000-0000-0000-000000000020','fixed','Install one fan; materials excluded',0)")

    def mode_book(self, mode='fixed', price=1500, fee=0, check=True):
        return self.as_user(f"SELECT create_service_booking('00000000-0000-0000-0000-000000000020','Test address','2099-01-01','09:00','test',{fee},'{mode}',{price},'Install one fan; materials excluded');",check)

    def test_fixed_requires_scope_and_zero_inspection(self):
        self.assertIn('Fixed service requires',self.sql("SELECT set_service_pricing('00000000-0000-0000-0000-000000000020','fixed','short',0)",False).stderr)
        self.assertIn('Fixed service requires',self.sql("SELECT set_service_pricing('00000000-0000-0000-0000-000000000020','fixed','Install one fan',300)",False).stderr)

    def test_only_active_admin_sets_modes(self):
        q="SELECT set_service_pricing('00000000-0000-0000-0000-000000000020','quotation','',100)"
        self.assertIn('Active admin',self.as_user(q,False).stderr)
        self.assertIn('Active admin',self.as_user(q,False,role='admin',suspended=True).stderr)

    def test_fixed_booking_has_no_inspection_debit_and_starts_without_quote(self):
        self.fixed(); self.mode_book()
        self.assertEqual(self.sql('SELECT balance FROM wallets').stdout.strip(),'1000')
        self.assertEqual(self.sql('SELECT pricing_mode_snapshot FROM service_bookings').stdout.strip(),'fixed')
        self.sql("UPDATE service_bookings SET status='confirmed',work_stage='accepted'")
        self.as_user("SELECT service_job_action((SELECT id FROM service_bookings),'start')",role='admin')
        self.assertEqual(self.sql('SELECT status FROM service_bookings').stdout.strip(),'in_progress')

    def test_stale_price_or_mode_is_rejected(self):
        self.fixed()
        for mode,price in [('quotation',1500),('fixed',1400)]:
            self.assertIn('Service pricing changed',self.mode_book(mode,price,check=False).stderr)
        self.assertEqual(self.sql('SELECT count(*) FROM service_bookings').stdout.strip(),'0')

    def test_fixed_scope_change_requires_new_consent(self):
        self.fixed()
        self.sql("SELECT set_service_pricing('00000000-0000-0000-0000-000000000020','fixed','Install two fans; materials excluded',0)")
        self.assertIn('Included work changed',self.mode_book(check=False).stderr)
        self.assertEqual(self.sql('SELECT count(*) FROM service_bookings').stdout.strip(),'0')

    def test_fixed_legacy_booking_call_cannot_skip_consent(self):
        self.fixed()
        self.assertIn('Review fixed service',self.book(0,False).stderr)

    def test_mode_and_price_snapshots_survive_catalog_edit(self):
        self.fixed(); self.mode_book()
        self.sql("SELECT set_service_pricing('00000000-0000-0000-0000-000000000020','quotation','',300); UPDATE services SET price=1700")
        self.assertEqual(self.sql("SELECT pricing_mode_snapshot||'|'||service_price_snapshot FROM service_bookings").stdout.strip(),'fixed|1500')
        self.assertIn('immutable',self.sql("UPDATE service_bookings SET pricing_mode_snapshot='quotation'",False).stderr)
        self.assertIn('approved quotation',self.sql('UPDATE service_bookings SET total_amount=2000',False).stderr)

    def test_quotation_work_requires_customer_approval(self):
        self.mode_book('quotation',1500,300)
        self.sql("UPDATE service_bookings SET status='confirmed',work_stage='accepted'")
        self.assertIn('approved quotation',self.as_user("SELECT service_job_action((SELECT id FROM service_bookings),'start')",False,role='admin').stderr)
        self.sql("INSERT INTO service_quotations(id,booking_id,customer_id,status,total_amount) SELECT '00000000-0000-0000-0000-000000000030',id,customer_id,'proposed',2000 FROM service_bookings")
        self.as_user("SELECT decide_service_quote('00000000-0000-0000-0000-000000000030',true)")
        self.as_user("SELECT service_job_action((SELECT id FROM service_bookings),'start')",role='admin')

    def test_checklist_suspension_and_restoration(self):
        q="SELECT set_service_checklist('00000000-0000-0000-0000-000000000010','[]')"
        self.assertIn('Active category supervisor',self.as_user(q,False,suspended=True,role='service_manager').stderr)
        self.as_user(q,role='service_manager')
        self.assertIn('must be an array',self.as_user(q.replace("'[]'","NULL"),False,role='service_manager').stderr)

FIXTURE = """
CREATE ROLE anon; CREATE ROLE authenticated;
CREATE SCHEMA auth; CREATE SCHEMA storage;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('app.test_uid',true),'')::uuid $$;
CREATE FUNCTION has_role(u uuid,r text) RETURNS boolean LANGUAGE sql AS $$ SELECT coalesce(current_setting('app.test_role',true),'')=r $$;
CREATE FUNCTION staff_enabled(u uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT coalesce(current_setting('app.test_suspended',true),'false')<>'true' $$;
CREATE FUNCTION staff_city_allowed(c uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT coalesce(current_setting('app.test_city',true),'true')='true' $$;
CREATE FUNCTION manages_category(u uuid,c uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
CREATE FUNCTION mechanic_can_access_booking(u uuid,b uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
CREATE TABLE storage.objects(bucket_id text,name text);
CREATE TABLE service_categories(id uuid PRIMARY KEY,work_checklist jsonb);
CREATE TABLE services(id uuid PRIMARY KEY,category_id uuid,price numeric);
CREATE TABLE service_providers(id uuid,user_id uuid,is_active boolean,is_available boolean);
CREATE TABLE service_bookings(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),service_id uuid,customer_id uuid,city_id uuid,provider_id uuid,status text DEFAULT 'pending',work_stage text DEFAULT 'pending',total_amount numeric,final_bill_path text,completion_notes text,completed_at timestamptz);
CREATE TABLE service_quotations(id uuid PRIMARY KEY,booking_id uuid,customer_id uuid,status text,total_amount numeric);
CREATE TABLE service_job_events(booking_id uuid,actor_id uuid,action text,note text);
CREATE TABLE wallets(id uuid DEFAULT gen_random_uuid(),user_id uuid,balance numeric,total_spent numeric DEFAULT 0,updated_at timestamptz);
CREATE TABLE wallet_transactions(wallet_id uuid,user_id uuid,type text,amount numeric,balance_after numeric,description text,reference_id uuid,reference_type text,payment_method text,status text);
CREATE TABLE payments(order_kind text,order_id uuid,amount numeric,status text DEFAULT 'pending',captured_at timestamptz,metadata jsonb,updated_at timestamptz);
CREATE TABLE ledger_accounts(code text PRIMARY KEY,name text,account_type text,party_type text);
CREATE TABLE ledger_transactions(id uuid DEFAULT gen_random_uuid(),kind text,booking uuid,lines jsonb);
CREATE FUNCTION post_ledger_txn(k text,o text,b uuid,l jsonb,d text) RETURNS uuid LANGUAGE plpgsql AS $$ DECLARE result uuid; balance numeric; BEGIN
 SELECT sum(CASE WHEN i->>'direction'='debit' THEN (i->>'amount')::numeric ELSE -(i->>'amount')::numeric END) INTO balance FROM jsonb_array_elements(l) i;
 IF balance<>0 THEN RAISE EXCEPTION 'Unbalanced ledger'; END IF;
 INSERT INTO ledger_transactions(kind,booking,lines) VALUES(k,b,l) RETURNING id INTO result; RETURN result; END $$;
CREATE FUNCTION create_service_booking(_service_id uuid,_address text,_scheduled_date date,_scheduled_time time,_notes text) RETURNS uuid LANGUAGE plpgsql AS $$ DECLARE result uuid; BEGIN
 INSERT INTO service_bookings(service_id,customer_id,total_amount) SELECT id,auth.uid(),price FROM services WHERE id=_service_id RETURNING id INTO result; RETURN result; END $$;
CREATE FUNCTION fixture_payment() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN INSERT INTO payments(order_kind,order_id,amount) VALUES('service',NEW.id,NEW.total_amount); RETURN NEW; END $$;
CREATE TRIGGER trg_payment_on_service_booking AFTER INSERT ON service_bookings FOR EACH ROW EXECUTE FUNCTION fixture_payment();
"""

if __name__ == '__main__':
    unittest.main(verbosity=2)
