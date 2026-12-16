"""Disposable PostgreSQL regression for order deletion cleanup; never connects to Cloud or deletes a real order.
Run with `nix shell nixpkgs#postgresql -c python3 tools/test_order_delete_cleanup_postgres.py`."""
import os
from pathlib import Path
import pwd
import shutil
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
MIGRATION = Path(os.environ.get('ORDER_DELETE_SQL') or next((ROOT / 'drizzle/migrations').glob('*order_delete_cleanup.sql')))
TABLES = {'orders': 'food', 'grocery_cart_orders': 'grocery_cart', 'grocery_list_orders': 'grocery_list', 'service_bookings': 'service'}
RIDER = '00000000-0000-0000-0000-000000000009'


class OrderDeleteCleanupPostgres(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.root = Path(tempfile.mkdtemp(prefix='order-delete-pg-', dir='/tmp'))
        cls.user = 'nobody' if os.getuid() == 0 else pwd.getpwuid(os.getuid()).pw_name
        cls.prefix = ['runuser', '-u', cls.user, '--'] if os.getuid() == 0 else []
        if os.getuid() == 0:
            account = pwd.getpwnam(cls.user)
            os.chown(cls.root, account.pw_uid, account.pw_gid)
        cls.data = cls.root / 'data'
        cls.started = False
        cls.addClassCleanup(cls.cleanup)
        subprocess.run(cls.prefix + ['initdb', '-D', str(cls.data), '-A', 'trust', '-U', cls.user], check=True, stdout=subprocess.DEVNULL)
        subprocess.run(cls.prefix + ['pg_ctl', '-D', str(cls.data), '-l', str(cls.root / 'server.log'), '-o', f"-k {cls.root} -p 55449 -c listen_addresses=''", '-w', 'start'], check=True, stdout=subprocess.DEVNULL)
        cls.started = True
        cls.sql("""
          CREATE ROLE anon; CREATE ROLE authenticated;
          CREATE TABLE orders(id uuid PRIMARY KEY DEFAULT gen_random_uuid());
          CREATE TABLE grocery_cart_orders(id uuid PRIMARY KEY DEFAULT gen_random_uuid());
          CREATE TABLE grocery_list_orders(id uuid PRIMARY KEY DEFAULT gen_random_uuid());
          CREATE TABLE service_bookings(id uuid PRIMARY KEY DEFAULT gen_random_uuid());
          CREATE TABLE payments(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_kind text, order_id uuid, status text DEFAULT 'pending', captured_at timestamptz, UNIQUE(order_kind, order_id));
          CREATE TABLE refunds(payment_id uuid REFERENCES payments(id) ON DELETE SET NULL);
          CREATE TABLE delivery_offers(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_kind text, order_id uuid, rider_id uuid, status text DEFAULT 'offered');
          CREATE TABLE ledger_transactions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), txn_kind text, order_kind text, order_id uuid);
          CREATE TABLE staff_cases(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), source_kind text NOT NULL, source_id text NOT NULL, status text NOT NULL DEFAULT 'open', resolution text, resolved_at timestamptz, updated_at timestamptz, UNIQUE(source_kind, source_id));
          CREATE TABLE staff_case_events(case_id uuid NOT NULL REFERENCES staff_cases(id) ON DELETE CASCADE);
          CREATE TABLE staff_quality_reviews(case_id uuid NOT NULL REFERENCES staff_cases(id));
        """)
        cls.sql(MIGRATION.read_text())

    @classmethod
    def cleanup(cls):
        if cls.started:
            subprocess.run(cls.prefix + ['pg_ctl', '-D', str(cls.data), '-m', 'immediate', 'stop'], check=False, stdout=subprocess.DEVNULL)
        shutil.rmtree(cls.root, ignore_errors=True)

    @classmethod
    def sql(cls, statement, check=True):
        return subprocess.run(cls.prefix + ['psql', '-X', '-q', '-v', 'ON_ERROR_STOP=1', '-h', str(cls.root), '-p', '55449', '-U', cls.user, '-d', 'postgres', '-Atc', statement], check=check, capture_output=True, text=True)

    def value(self, statement):
        return self.sql(statement).stdout.strip()

    def seed(self, table, captured=False, ledger=False):
        kind = TABLES[table]
        order = self.value(f"INSERT INTO {table} DEFAULT VALUES RETURNING id")
        self.sql(f"""
          INSERT INTO payments(order_kind, order_id, status, captured_at) VALUES ('{kind}', '{order}', '{'captured' if captured else 'pending'}', {'now()' if captured else 'NULL'});
          INSERT INTO delivery_offers(order_kind, order_id, rider_id) VALUES ('{kind}', '{order}', '{RIDER}'), ('{kind}', '{order}', '{RIDER}');
          INSERT INTO staff_cases(source_kind, source_id) VALUES ('{table}', '{order}');
          INSERT INTO staff_case_events(case_id) SELECT id FROM staff_cases WHERE source_id = '{order}';
        """)
        if ledger:
            self.sql(f"INSERT INTO ledger_transactions(txn_kind, order_kind, order_id) VALUES ('order_wallet_payment', '{kind}', '{order}')")
        return kind, order

    def leftovers(self, kind, order):
        return self.value(f"""SELECT (SELECT count(*) FROM payments WHERE order_kind='{kind}' AND order_id='{order}') || ',' ||
          (SELECT count(*) FROM delivery_offers WHERE order_kind='{kind}' AND order_id='{order}') || ',' ||
          (SELECT count(*) FROM staff_cases WHERE source_id='{order}')""")

    def test_deleting_unpaid_order_removes_payment_offers_and_case(self):
        for table in TABLES:
            with self.subTest(table=table):
                kind, order = self.seed(table)
                self.assertEqual(self.leftovers(kind, order), '1,2,1')
                self.sql(f"DELETE FROM {table} WHERE id = '{order}'")
                self.assertEqual(self.leftovers(kind, order), '0,0,0')

    def test_other_orders_and_same_id_of_another_kind_are_untouched(self):
        kind, keep = self.seed('orders')
        _, gone = self.seed('orders')
        self.sql(f"INSERT INTO payments(order_kind, order_id) VALUES ('grocery_cart', '{gone}'); INSERT INTO staff_cases(source_kind, source_id) VALUES ('support_tickets', '{gone}')")
        self.sql(f"DELETE FROM orders WHERE id = '{gone}'")
        self.assertEqual(self.leftovers(kind, keep), '1,2,1')
        self.assertEqual(self.value(f"SELECT count(*) FROM payments WHERE order_kind='grocery_cart' AND order_id='{gone}'"), '1')
        self.assertEqual(self.value(f"SELECT count(*) FROM staff_cases WHERE source_kind='support_tickets' AND source_id='{gone}'"), '1')

    def test_order_with_captured_payment_cannot_be_deleted(self):
        for table in TABLES:
            with self.subTest(table=table):
                kind, order = self.seed(table, captured=True)
                result = self.sql(f"DELETE FROM {table} WHERE id = '{order}'", check=False)
                self.assertNotEqual(result.returncode, 0)
                self.assertIn('money records', result.stderr)
                self.assertEqual(self.value(f"SELECT count(*) FROM {table} WHERE id='{order}'"), '1')
                self.assertEqual(self.leftovers(kind, order), '1,2,1')

    def test_order_with_ledger_transaction_cannot_be_deleted(self):
        kind, order = self.seed('orders', ledger=True)
        result = self.sql(f"DELETE FROM orders WHERE id = '{order}'", check=False)
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(self.leftovers(kind, order), '1,2,1')

    def test_reviewed_case_is_resolved_and_kept(self):
        kind, order = self.seed('orders')
        self.sql(f"INSERT INTO staff_quality_reviews(case_id) SELECT id FROM staff_cases WHERE source_id = '{order}'")
        self.sql(f"DELETE FROM orders WHERE id = '{order}'")
        self.assertEqual(self.value(f"SELECT status FROM staff_cases WHERE source_id='{order}'"), 'resolved')
        self.assertEqual(self.leftovers(kind, order), '0,0,1')

    def test_customers_cannot_call_the_helpers(self):
        self.assertEqual(self.value("SELECT has_function_privilege('authenticated', 'cleanup_deleted_order()', 'execute') OR has_function_privilege('anon', 'guard_order_delete()', 'execute')"), 'f')


if __name__ == '__main__':
    unittest.main()
