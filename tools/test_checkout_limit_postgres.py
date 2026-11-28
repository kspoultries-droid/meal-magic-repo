"""Isolated PostgreSQL regression, NOT hosted checkout/rider certification.

Creates a disposable cluster under /tmp, loads minimal table fixtures and the
pending production function verbatim. Never reads cloud credentials or connects
to the hosted database. Requires local postgres/initdb/pg_ctl/psql binaries.
"""
import concurrent.futures
import os
from pathlib import Path
import pwd
import shutil
import subprocess
import tempfile
import unittest

SQL_PATH = Path(__file__).resolve().parents[1] / 'docs/pending-sql/serialize_customer_active_order_limit.sql'
CUSTOMER_A = '00000000-0000-0000-0000-000000000001'
CUSTOMER_B = '00000000-0000-0000-0000-000000000002'
CUSTOMER_C = '00000000-0000-0000-0000-000000000003'
LOCAL_SHOP = '00000000-0000-0000-0000-000000000011'
BAZAR_SHOP = '00000000-0000-0000-0000-000000000012'


class CheckoutLimitPostgres(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.root = Path(tempfile.mkdtemp(prefix='checkout-pg-', dir='/tmp'))
        cls.user = 'nobody' if os.getuid() == 0 else pwd.getpwuid(os.getuid()).pw_name
        cls.prefix = ['runuser', '-u', cls.user, '--'] if os.getuid() == 0 else []
        if os.getuid() == 0:
            account = pwd.getpwnam(cls.user)
            os.chown(cls.root, account.pw_uid, account.pw_gid)
        cls.data = cls.root / 'data'
        cls.port = '55439'
        cls.started = False
        cls.addClassCleanup(cls.teardown_cluster)
        # Empty listen_addresses: no TCP listener, only this disposable socket.
        subprocess.run(cls.prefix + ['initdb', '-D', str(cls.data), '-A', 'trust', '-U', cls.user],
                       check=True, stdout=subprocess.DEVNULL)
        subprocess.run(cls.prefix + ['pg_ctl', '-D', str(cls.data), '-l', str(cls.root / 'server.log'),
                       '-o', f"-k {cls.root} -p {cls.port} -c listen_addresses=''", '-w', 'start'],
                       check=True, stdout=subprocess.DEVNULL)
        cls.started = True
        cls.sql("""
          CREATE SCHEMA auth;
          CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
          $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
          CREATE TABLE profiles (id uuid PRIMARY KEY, phone text);
          CREATE TABLE grocery_stores (id uuid PRIMARY KEY, store_type text);
          CREATE TABLE orders (id bigserial PRIMARY KEY, customer_id uuid, status text);
          CREATE TABLE grocery_cart_orders (id bigserial PRIMARY KEY, customer_id uuid, store_id uuid, status text);
        """)
        cls.sql(SQL_PATH.read_text())
        cls.sql("""
          CREATE TRIGGER order_limit BEFORE INSERT ON orders
          FOR EACH ROW EXECUTE FUNCTION enforce_customer_order_limit();
          CREATE TRIGGER order_limit BEFORE INSERT ON grocery_cart_orders
          FOR EACH ROW EXECUTE FUNCTION enforce_customer_order_limit();
        """)

    @classmethod
    def teardown_cluster(cls):
        if cls.started:
            subprocess.run(cls.prefix + ['pg_ctl', '-D', str(cls.data), '-m', 'immediate', '-w', 'stop'],
                           check=True, stdout=subprocess.DEVNULL)
        shutil.rmtree(cls.root)

    @classmethod
    def sql(cls, query, check=True):
        # Host, port, user and DB are explicit. No inherited cloud credentials.
        env = {key: value for key, value in os.environ.items() if not key.startswith('PG')}
        return subprocess.run(['psql', '-X', '-h', str(cls.root), '-p', cls.port, '-U', cls.user,
                               '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-At', '-c', query],
                              env=env, capture_output=True, text=True, check=check)

    def setUp(self):
        self.sql('TRUNCATE orders, grocery_cart_orders, profiles, grocery_stores;')
        self.sql(SQL_PATH.read_text())
        self.sql(f"""
          INSERT INTO profiles VALUES ('{CUSTOMER_A}','03001234567'),
            ('{CUSTOMER_B}','03001234567'), ('{CUSTOMER_C}','03007654321');
          INSERT INTO grocery_stores VALUES ('{LOCAL_SHOP}','grocery'), ('{BAZAR_SHOP}','wholesale');
        """)

    def batch(self, customers, bazar=False):
        def submit(i):
            customer = customers[i % len(customers)]
            insert = (f"INSERT INTO grocery_cart_orders(customer_id,store_id,status) "
                      f"VALUES ('{customer}','{BAZAR_SHOP}','pending')" if bazar else
                      f"INSERT INTO orders(customer_id,status) VALUES ('{customer}','pending')")
            return self.sql(f"BEGIN; SET LOCAL test.uid='{customer}'; {insert}; "
                            'SELECT pg_sleep(0.1); COMMIT;', check=False)
        with concurrent.futures.ThreadPoolExecutor(max_workers=30) as pool:
            results = list(pool.map(submit, range(30)))
        rejected = [result for result in results if result.returncode]
        for result in rejected:
            self.assertIn('زیادہ سے زیادہ', result.stderr)
        return sum(result.returncode == 0 for result in results)

    def seed_local_slot(self):
        self.sql(f"INSERT INTO grocery_cart_orders(customer_id,store_id,status) "
                 f"VALUES ('{CUSTOMER_A}','{LOCAL_SHOP}','pending')")

    def test_one_remaining_cross_service_slot_accepts_one_of_30(self):
        self.seed_local_slot()
        self.assertEqual(self.batch([CUSTOMER_A]), 1)
        self.assertEqual(self.sql('SELECT (SELECT count(*) FROM orders) + '
                                 '(SELECT count(*) FROM grocery_cart_orders)').stdout.strip(), '2')

    def test_accounts_sharing_phone_share_two_order_limit(self):
        self.seed_local_slot()
        self.assertEqual(self.batch([CUSTOMER_A, CUSTOMER_B]), 1)

    def test_bazar_nine_existing_packages_accepts_only_one(self):
        self.sql(f"INSERT INTO grocery_cart_orders(customer_id,store_id,status) "
                 f"SELECT '{CUSTOMER_A}','{BAZAR_SHOP}','pending' FROM generate_series(1,9)")
        self.assertEqual(self.batch([CUSTOMER_A], bazar=True), 1)
        self.assertEqual(self.sql('SELECT count(*) FROM grocery_cart_orders').stdout.strip(), '10')

    def test_terminal_orders_do_not_consume_local_slots(self):
        self.seed_local_slot()
        for status in ('delivered', 'cancelled', 'rejected', 'completed', 'refunded', 'returned_to_store'):
            self.sql(f"INSERT INTO orders(customer_id,status) VALUES ('{CUSTOMER_A}','{status}')")
        self.assertEqual(self.batch([CUSTOMER_A]), 1)

    def test_distinct_phones_each_keep_two_slots(self):
        self.assertEqual(self.batch([CUSTOMER_A, CUSTOMER_C]), 4)

    def test_original_function_reproduces_excess_successes(self):
        original = '\n'.join(line for line in SQL_PATH.read_text().splitlines()
                             if 'PERFORM pg_advisory_xact_lock' not in line)
        self.sql(original)
        self.seed_local_slot()
        self.assertGreater(self.batch([CUSTOMER_A]), 1)


if __name__ == '__main__':
    unittest.main(verbosity=2)