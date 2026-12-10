"""Disposable PostgreSQL regression; never connects to Cloud or writes real orders."""
import os
from pathlib import Path
import pwd
import shutil
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]


class FoodMinimumPostgres(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.root = Path(tempfile.mkdtemp(prefix='food-minimum-pg-', dir='/tmp'))
        cls.user = 'nobody' if os.getuid() == 0 else pwd.getpwuid(os.getuid()).pw_name
        cls.prefix = ['runuser', '-u', cls.user, '--'] if os.getuid() == 0 else []
        if os.getuid() == 0:
            account = pwd.getpwnam(cls.user)
            os.chown(cls.root, account.pw_uid, account.pw_gid)
        cls.data = cls.root / 'data'
        cls.started = False
        cls.addClassCleanup(cls.cleanup)
        subprocess.run(cls.prefix + ['initdb', '-D', str(cls.data), '-A', 'trust', '-U', cls.user], check=True, stdout=subprocess.DEVNULL)
        subprocess.run(cls.prefix + ['pg_ctl', '-D', str(cls.data), '-l', str(cls.root / 'server.log'), '-o', f"-k {cls.root} -p 55440 -c listen_addresses=''", '-w', 'start'], check=True, stdout=subprocess.DEVNULL)
        cls.started = True
        cls.sql("""
          CREATE ROLE anon; CREATE ROLE authenticated;
          CREATE TABLE restaurants(id uuid PRIMARY KEY, pays_delivery_fee boolean DEFAULT false);
          CREATE TABLE orders(id uuid PRIMARY KEY, restaurant_id uuid, total_amount numeric, delivery_fee numeric, delivery_fee_payer text DEFAULT 'customer');
        """)
        cls.sql((ROOT / 'drizzle/migrations/0120_food_minimum_order.sql').read_text())
        cls.sql((ROOT / 'drizzle/migrations/0121_food_free_delivery_threshold.sql').read_text())
        cls.sql("CREATE TRIGGER a_apply_delivery_fee_payer BEFORE INSERT OR UPDATE OF total_amount, delivery_fee ON orders FOR EACH ROW EXECUTE FUNCTION apply_delivery_fee_payer();")

    @classmethod
    def cleanup(cls):
        if cls.started:
            subprocess.run(cls.prefix + ['pg_ctl', '-D', str(cls.data), '-m', 'immediate', '-w', 'stop'], check=True, stdout=subprocess.DEVNULL)
        shutil.rmtree(cls.root)

    @classmethod
    def sql(cls, query, check=True):
        env = {key: value for key, value in os.environ.items() if not key.startswith('PG')}
        return subprocess.run(['psql', '-X', '-h', str(cls.root), '-p', '55440', '-U', cls.user, '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-At', '-c', query], env=env, capture_output=True, text=True, check=check)

    def setUp(self):
        self.sql('TRUNCATE orders, restaurants;')
        self.sql((ROOT / 'drizzle/migrations/0123_fix_food_minimum_vendor_delivery.sql').read_text())

    def order(self, food, fee=100, vendor=False, threshold=None, minimum=200):
        self.sql(f"INSERT INTO restaurants(id,pays_delivery_fee,minimum_order,free_delivery_above) VALUES ('00000000-0000-0000-0000-000000000001',{str(vendor).lower()},{minimum},{threshold if threshold is not None else 'NULL'});")
        # Same zero-total INSERT then priced UPDATE as canonical create_order.
        return self.sql(f"""BEGIN;
          INSERT INTO orders(id,restaurant_id,total_amount,delivery_fee) VALUES ('00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001',0,0);
          UPDATE orders SET total_amount={food}+{fee},delivery_fee={fee};
          COMMIT;
          SELECT total_amount || '|' || delivery_fee || '|' || delivery_fee_payer FROM orders;
        """, check=False)

    def test_vendor_paid_250_food_is_accepted(self):
        result = self.order(250, vendor=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('250|100|vendor', result.stdout)

    def test_free_threshold_260_food_is_accepted(self):
        result = self.order(260, threshold=250)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('260|100|vendor', result.stdout)

    def test_exact_minimum_vendor_paid_is_accepted(self):
        result = self.order(200, vendor=True)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_customer_paid_fee_does_not_count_toward_minimum(self):
        result = self.order(150)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('MINIMUM_ORDER', result.stderr)
        self.assertEqual(self.sql('SELECT count(*) FROM orders').stdout.strip(), '0')

    def test_vendor_paid_below_minimum_is_rejected(self):
        result = self.order(199, vendor=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('MINIMUM_ORDER', result.stderr)

    def test_customer_paid_exact_minimum_keeps_fee(self):
        result = self.order(200)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('300|100|customer', result.stdout)

    def test_zero_fee_exact_minimum_is_accepted(self):
        result = self.order(200, fee=0)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_original_trigger_reproduces_report(self):
        original = (ROOT / 'drizzle/migrations/0120_food_minimum_order.sql').read_text()
        self.sql(original[original.index('CREATE OR REPLACE FUNCTION'):original.index('DROP TRIGGER')])
        result = self.order(250, vendor=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('MINIMUM_ORDER', result.stderr)


if __name__ == '__main__':
    unittest.main(verbosity=2)
