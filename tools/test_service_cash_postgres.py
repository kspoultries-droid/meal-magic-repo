"""Cash custody regression in disposable PostgreSQL; no live funds or bookings."""
import unittest
import test_service_inspection_postgres as inspection
ROOT=inspection.ROOT

class ServiceCashPostgres(unittest.TestCase):
    sql=inspection.ServiceInspectionPostgres.__dict__["sql"]
    cleanup=inspection.ServiceInspectionPostgres.__dict__["cleanup"]
    book=inspection.ServiceInspectionPostgres.book
    as_user=inspection.ServiceInspectionPostgres.as_user
    @classmethod
    def setUpClass(cls):
        inspection.ServiceInspectionPostgres.setUpClass.__func__(cls)
        cls.sql('CREATE ROLE service_role; ALTER TABLE service_providers ADD PRIMARY KEY(id);')
        cls.sql((ROOT/'tools/sql/service_provider_cash_control.sql').read_text())
        cls.sql((ROOT/'drizzle/migrations/0134_service_cash_expected_provider_and_read_policy.sql').read_text())

    def setUp(self):
        self.sql('TRUNCATE service_cash_journal; UPDATE service_cash_policy SET cash_limit=NULL,revision=0;')
        self.sql("TRUNCATE service_cash_journal,service_bookings,services,service_categories,wallets,wallet_transactions,payments,service_job_events,service_quotations,ledger_transactions; INSERT INTO service_categories VALUES('00000000-0000-0000-0000-000000000010','[]'); INSERT INTO services(id,category_id,inspection_fee,price) VALUES('00000000-0000-0000-0000-000000000020','00000000-0000-0000-0000-000000000010',300,1500); INSERT INTO wallets(user_id,balance) VALUES('00000000-0000-0000-0000-000000000001',1000);")
        self.sql("DELETE FROM service_providers; INSERT INTO service_providers VALUES('00000000-0000-0000-0000-000000000040','00000000-0000-0000-0000-000000000002',true,true);")

    def finish(self):
        self.book()
        self.sql("UPDATE service_bookings SET provider_id='00000000-0000-0000-0000-000000000040',status='completed';")
    def collect(self, amount=1200, ref='customer-confirmed', note='Verified customer cash custody', check=True):
        return self.sql(f"SELECT record_service_cash_collection((SELECT id FROM service_bookings LIMIT 1),'00000000-0000-0000-0000-000000000040',{amount},'{ref}','{note}');",check)
    def remit(self, amount=500, ref='receipt-001', check=True):
        return self.sql(f"SELECT record_service_cash_remittance('00000000-0000-0000-0000-000000000040',{amount},'{ref}','Cash physically received by EasyLife');",check)
    def limit(self, amount=1000, revision=0, check=True):
        return self.sql(f"SELECT set_service_cash_limit({amount},{revision},'Approved launch cash limit');",check)
    def pending(self):
        self.sql("UPDATE services SET inspection_fee=0; INSERT INTO service_bookings(service_id,customer_id,total_amount,provider_id) VALUES('00000000-0000-0000-0000-000000000020','00000000-0000-0000-0000-000000000001',500,'00000000-0000-0000-0000-000000000040');")
    def test_cash_exact_once_and_separate_from_payment(self):
        self.finish();self.collect();self.collect()
        self.assertEqual(self.sql('SELECT count(*) FROM service_cash_journal').stdout.strip(),'1')
        self.assertEqual(self.sql('SELECT status FROM payments').stdout.strip(),'pending')
        self.assertIn('already recorded',self.collect(ref='different',check=False).stderr)
    def test_cash_excludes_inspection_credit(self):
        self.finish();self.assertIn('Exact remaining cash',self.collect(1500,check=False).stderr);self.collect()
        self.assertEqual(self.sql('SELECT amount FROM service_cash_journal').stdout.strip(),'1200.00')
    def test_received_remittance_exact_once_and_no_overpayment(self):
        self.finish();self.collect();self.remit();self.remit()
        self.assertEqual(self.sql("SELECT service_cash_position('00000000-0000-0000-0000-000000000040')->>'outstanding'").stdout.strip(),'700.00')
        self.assertIn('exceeds',self.remit(701,'receipt-002',False).stderr)
        self.assertIn('already used',self.remit(600,check=False).stderr)
    def test_cash_limit_defaults_unactivated(self):
        self.assertEqual(self.sql('SELECT cash_limit IS NULL FROM service_cash_policy').stdout.strip(),'t');self.pending()
    def test_stale_policy_and_invalid_limits(self):
        self.limit();self.assertIn('changed',self.limit(2000,check=False).stderr)
        for v in [0,-1,'NULL',"'NaN'", "'Infinity'"]:
            self.assertNotEqual(self.limit(v,1,False).returncode,0)
    def test_new_assignment_blocks_outstanding_and_reservations(self):
        self.limit();self.pending()
        self.sql("UPDATE service_bookings SET status='confirmed'")
        self.pending()
        result=self.sql("UPDATE services SET inspection_fee=0; INSERT INTO service_bookings(service_id,customer_id,total_amount,provider_id) VALUES('00000000-0000-0000-0000-000000000020','00000000-0000-0000-0000-000000000001',1,'00000000-0000-0000-0000-000000000040')",False)
        self.assertIn('cash capacity reached',result.stderr)
    def test_remittance_restores_capacity_not_worker_claim(self):
        self.finish();self.collect();self.limit()
        result=self.sql("UPDATE services SET inspection_fee=0; INSERT INTO service_bookings(service_id,customer_id,total_amount,provider_id) VALUES('00000000-0000-0000-0000-000000000020','00000000-0000-0000-0000-000000000001',500,'00000000-0000-0000-0000-000000000040')",False)
        self.assertIn('cash capacity',result.stderr);self.remit(1200);self.pending()
    def test_acceptance_cannot_bypass_capacity(self):
        self.finish();self.collect()
        self.sql("UPDATE services SET inspection_fee=0; INSERT INTO service_bookings(service_id,customer_id,total_amount,provider_id) VALUES('00000000-0000-0000-0000-000000000020','00000000-0000-0000-0000-000000000001',500,'00000000-0000-0000-0000-000000000040')")
        self.limit();result=self.sql("UPDATE service_bookings SET status='confirmed' WHERE status='pending'",False)
        self.assertIn('cash capacity',result.stderr)
        self.sql("UPDATE service_bookings SET status='cancelled' WHERE status='pending'")
    def test_non_admin_and_suspended_cannot_change_money(self):
        for role,suspended in [('mechanic',False),('support',False),('admin',True)]:
            r=self.as_user("SELECT set_service_cash_limit(1000,0,'Valid reason')",False,role=role,suspended=suspended)
            self.assertIn('Active admin',r.stderr)
    def test_private_summary_and_anon_denied(self):
        self.assertIn('denied',self.as_user("SELECT get_service_cash_summary('00000000-0000-0000-0000-000000000040')",False).stderr)
        self.assertEqual(self.as_user("SELECT get_service_cash_summary('00000000-0000-0000-0000-000000000040')->>'outstanding'",role='mechanic',uid='00000000-0000-0000-0000-000000000002').stdout.strip(),'0')
        self.assertEqual(self.sql("SELECT has_function_privilege('anon','get_service_cash_summary(uuid)','execute')").stdout.strip(),'f')
        self.assertEqual(self.sql("SELECT has_table_privilege('authenticated','service_cash_journal','INSERT')").stdout.strip(),'f')
    def test_unconfirmed_completed_bill_still_reserves_capacity(self):
        self.finish();self.limit()
        self.assertEqual(self.sql("SELECT service_cash_position('00000000-0000-0000-0000-000000000040')->>'reserved'").stdout.strip(),'1200.00')
        self.assertNotEqual(self.sql("UPDATE services SET inspection_fee=0; INSERT INTO service_bookings(service_id,customer_id,total_amount,provider_id) VALUES('00000000-0000-0000-0000-000000000020','00000000-0000-0000-0000-000000000001',1,'00000000-0000-0000-0000-000000000040')",False).returncode,0)
    def test_selected_provider_must_match_booking(self):
        self.finish()
        result=self.sql("SELECT record_service_cash_collection((SELECT id FROM service_bookings),'00000000-0000-0000-0000-000000000041',1200,'reference','Verified cash')",False)
        self.assertIn('selected provider',result.stderr)
    def test_concurrent_remittances_cannot_clear_extra_cash(self):
        from concurrent.futures import ThreadPoolExecutor
        self.finish();self.collect()
        with ThreadPoolExecutor(max_workers=2) as executor:
            results=list(executor.map(lambda ref:self.remit(800,ref,False),['receipt-A','receipt-B']))
        self.assertEqual(sum(r.returncode==0 for r in results),1)
        self.assertEqual(self.sql("SELECT service_cash_position('00000000-0000-0000-0000-000000000040')->>'outstanding'").stdout.strip(),'400.00')
    def test_concurrent_assignments_respect_reserved_capacity(self):
        from concurrent.futures import ThreadPoolExecutor
        self.limit();self.sql('UPDATE services SET inspection_fee=0')
        query="INSERT INTO service_bookings(service_id,customer_id,total_amount,provider_id) VALUES('00000000-0000-0000-0000-000000000020','00000000-0000-0000-0000-000000000001',600,'00000000-0000-0000-0000-000000000040')"
        with ThreadPoolExecutor(max_workers=2) as executor:
            results=list(executor.map(lambda _:self.sql(query,False),range(2)))
        self.assertEqual(sum(r.returncode==0 for r in results),1)
        self.assertEqual(self.sql('SELECT count(*) FROM service_bookings').stdout.strip(),'1')
    def test_owner_approved_5000_limit_persists(self):
        self.limit(5000)
        self.assertEqual(self.sql('SELECT cash_limit FROM service_cash_policy').stdout.strip(),'5000')
        self.sql('UPDATE services SET inspection_fee=0')
        result=self.sql("INSERT INTO service_bookings(service_id,customer_id,total_amount,provider_id) VALUES('00000000-0000-0000-0000-000000000020','00000000-0000-0000-0000-000000000001',5001,'00000000-0000-0000-0000-000000000040')",False)
        self.assertIn('cash capacity reached',result.stderr)
    def test_captured_payment_not_recorded_as_cash(self):
        self.finish();self.sql("UPDATE payments SET status='captured',captured_at=now()")
        self.assertIn('finance reconciliation required',self.collect(check=False).stderr)

if __name__=='__main__': unittest.main(verbosity=2)
