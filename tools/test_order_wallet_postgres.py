"""Disposable PostgreSQL regression for paying food, grocery and Bazar orders from the wallet; never connects to Cloud or moves real money.
Run with `nix shell nixpkgs#postgresql -c python3 tools/test_order_wallet_postgres.py`."""
import os
from pathlib import Path
import pwd
import shutil
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
MIGRATIONS = ROOT / 'drizzle/migrations'
PAYMENT = Path(os.environ.get('ORDER_WALLET_SQL') or next(MIGRATIONS.glob('*food_order_wallet_payment.sql')))
CASH = Path(os.environ.get('ORDER_WALLET_CASH_SQL') or next(MIGRATIONS.glob('*food_order_wallet_rider_cash.sql')))
SHOP = Path(os.environ.get('SHOP_WALLET_SQL') or next(MIGRATIONS.glob('*shop_order_wallet_payment.sql')))
WHOLE = Path(os.environ.get('WALLET_WHOLE_SQL') or next(MIGRATIONS.glob('*wallet_whole_rupee_bill_cap.sql')))
BASELINE = ROOT / 'tools/sql/order_wallet_baseline.sql'
CUSTOMER, OTHER, RIDER = ('00000000-0000-0000-0000-00000000000' + n for n in '123')


class OrderWalletPostgres(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.root = Path(tempfile.mkdtemp(prefix='order-wallet-pg-', dir='/tmp'))
        cls.user = 'nobody' if os.getuid() == 0 else pwd.getpwuid(os.getuid()).pw_name
        cls.prefix = ['runuser', '-u', cls.user, '--'] if os.getuid() == 0 else []
        if os.getuid() == 0:
            account = pwd.getpwnam(cls.user)
            os.chown(cls.root, account.pw_uid, account.pw_gid)
        cls.data = cls.root / 'data'
        cls.started = False
        cls.addClassCleanup(cls.cleanup)
        subprocess.run(cls.prefix + ['initdb', '-D', str(cls.data), '-A', 'trust', '-U', cls.user], check=True, stdout=subprocess.DEVNULL)
        subprocess.run(cls.prefix + ['pg_ctl', '-D', str(cls.data), '-l', str(cls.root / 'server.log'), '-o', f"-k {cls.root} -p 55448 -c listen_addresses=''", '-w', 'start'], check=True, stdout=subprocess.DEVNULL)
        cls.started = True
        cls.sql("""
          CREATE ROLE anon; CREATE ROLE authenticated;
          CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true),'')::uuid $$;
          CREATE TABLE ledger_accounts(code text PRIMARY KEY, name text, account_type text, party_type text);
          CREATE TABLE ledger_transactions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), txn_kind text, order_kind text, order_id uuid, currency char(3), description text, created_by uuid);
          CREATE UNIQUE INDEX ON ledger_transactions(txn_kind, order_kind, order_id) WHERE order_id IS NOT NULL;
          CREATE TABLE ledger_entries(txn_id uuid, account_code text, party_id uuid, direction text, amount numeric, currency char(3), memo text);
          CREATE TABLE orders(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer_id uuid, rider_id uuid, status text DEFAULT 'pending', total_amount numeric NOT NULL DEFAULT 0, delivery_fee numeric DEFAULT 0, payment_method text DEFAULT 'cod', payment_status text DEFAULT 'pending', platform_delivery_subsidy numeric DEFAULT 0, cash_received numeric, delivered_at timestamptz, updated_at timestamptz DEFAULT now());
          CREATE TABLE grocery_cart_orders(rider_id uuid, status text, cash_received numeric, payment_method text, final_amount numeric, total_amount numeric);
          CREATE TABLE grocery_list_orders(rider_id uuid, status text, cash_received numeric, payment_method text, total_amount numeric);
          CREATE TABLE wallets(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid UNIQUE, balance numeric NOT NULL DEFAULT 0, total_earned numeric NOT NULL DEFAULT 0, total_spent numeric NOT NULL DEFAULT 0, updated_at timestamptz);
          CREATE TABLE wallet_transactions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), wallet_id uuid, user_id uuid, type text, amount numeric, balance_after numeric, description text, reference_id uuid, reference_type text, payment_method text, status text);
          CREATE TABLE payments(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_kind text, order_id uuid, status text DEFAULT 'pending', amount numeric, captured_at timestamptz, metadata jsonb, UNIQUE(order_kind, order_id));
          CREATE TABLE refunds(payment_id uuid, order_kind text, order_id uuid, customer_id uuid, amount numeric, refund_type text, reason text, status text, initiated_by uuid);
          CREATE TABLE riders(id uuid PRIMARY KEY, wallet_balance numeric DEFAULT 0, updated_at timestamptz);
          CREATE TABLE platform_commissions(order_id uuid, order_kind text, commission numeric, vendor_id uuid);
          CREATE TABLE rider_earnings(order_id uuid, order_kind text, amount numeric);
          CREATE TABLE rider_cash_journal(rider_id uuid, entry_type text, order_kind text, order_id uuid, amount numeric, note text);
          CREATE TABLE rider_remittances(rider_id uuid, amount numeric, status text);
          CREATE TABLE notices(user_id uuid, body text);
          CREATE FUNCTION notify_user(_user uuid, text, text, _body text, text) RETURNS void LANGUAGE sql AS $$ INSERT INTO notices VALUES (_user, _body) $$;
          CREATE FUNCTION record_rider_earning(text, uuid, uuid) RETURNS void LANGUAGE sql AS $$ SELECT 1 $$;
          CREATE FUNCTION has_role(uuid, text) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
          INSERT INTO ledger_accounts(code) VALUES ('customer_wallet_payable'), ('rider_cash_in_hand'), ('bank_cash'), ('vendor_payable'), ('commission_revenue'), ('delivery_revenue');
        """)
        cls.sql('SET check_function_bodies = off;\n' + BASELINE.read_text())
        cls.sql("""CREATE TRIGGER settle_order_on_delivery_trigger BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION settle_order_on_delivery();
          CREATE TRIGGER zz_post_food_order_financials AFTER UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION zz_post_order_financials();""")
        cls.sql(PAYMENT.read_text())
        cls.sql('SET check_function_bodies = off;\n' + CASH.read_text())
        cls.sql("""ALTER TABLE grocery_cart_orders ADD COLUMN id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ADD COLUMN customer_id uuid, ADD COLUMN delivery_fee numeric DEFAULT 0, ADD COLUMN delivery_method text DEFAULT 'local_rider', ADD COLUMN updated_at timestamptz;
          ALTER TABLE grocery_cart_orders ALTER COLUMN status SET DEFAULT 'pending', ALTER COLUMN payment_method SET DEFAULT 'cod';
          CREATE TRIGGER trg_settle_grocery_cart_order AFTER UPDATE ON grocery_cart_orders FOR EACH ROW EXECUTE FUNCTION settle_grocery_order_on_delivery();
          CREATE TRIGGER zz_post_grocery_order_financials AFTER UPDATE ON grocery_cart_orders FOR EACH ROW EXECUTE FUNCTION zz_post_order_financials();""")
        cls.sql('SET check_function_bodies = off;\n' + SHOP.read_text())
        cls.sql('SET check_function_bodies = off;\n' + WHOLE.read_text())

    @classmethod
    def cleanup(cls):
        if cls.started:
            subprocess.run(cls.prefix + ['pg_ctl', '-D', str(cls.data), '-m', 'immediate', '-w', 'stop'], check=True, stdout=subprocess.DEVNULL)
        shutil.rmtree(cls.root)

    @classmethod
    def run_sql(cls, query):
        env = {key: value for key, value in os.environ.items() if not key.startswith('PG')}
        return subprocess.run(['psql', '-X', '-h', str(cls.root), '-p', '55448', '-U', cls.user, '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-At', '-c', query], env=env, capture_output=True, text=True)

    @classmethod
    def sql(cls, query):
        result = cls.run_sql(query)
        if result.returncode:
            raise AssertionError(result.stderr)
        return result.stdout.strip()

    def setUp(self):
        self.sql(f"""TRUNCATE orders, grocery_cart_orders, wallets, wallet_transactions, payments, riders, rider_cash_journal, ledger_transactions, ledger_entries, notices, refunds;
          INSERT INTO riders(id) VALUES ('{RIDER}');""")

    def order(self, total, balance, customer=CUSTOMER):
        self.sql(f"INSERT INTO wallets(user_id, balance) VALUES ('{customer}', {balance}) ON CONFLICT (user_id) DO UPDATE SET balance = {balance};")
        order = self.sql(f"INSERT INTO orders(customer_id, total_amount) VALUES ('{customer}', {total}) RETURNING id;").splitlines()[0]
        self.sql(f"INSERT INTO payments(order_kind, order_id, amount) VALUES ('food', '{order}', {total});")
        return order

    def pay(self, order, uid=CUSTOMER):
        return self.sql(f"SET test.uid = '{uid}'; SELECT apply_wallet_to_order('{order}');").splitlines()[-1]

    def deliver(self, order):
        self.sql(f"UPDATE orders SET rider_id = '{RIDER}' WHERE id = '{order}'; UPDATE orders SET status = 'delivered' WHERE id = '{order}';")

    def balance(self, user=CUSTOMER):
        return self.sql(f"SELECT balance::float FROM wallets WHERE user_id = '{user}';")

    def test_rs_100_wallet_on_rs_1900_bill_leaves_rs_1800_cash(self):
        order = self.order(1900, 100)
        self.assertEqual(self.pay(order), '100.00')
        self.assertEqual(self.balance(), '0')
        self.deliver(order)
        self.assertEqual(self.sql(f"SELECT wallet_balance::float FROM riders WHERE id = '{RIDER}';"), '1800')
        self.assertEqual(self.sql("SELECT amount::float FROM rider_cash_journal;"), '1800')
        self.assertEqual(self.sql(f"SELECT rider_cash_due('{RIDER}')::float;"), '1800')
        self.assertEqual(self.sql("SELECT account_code || ' ' || amount::float FROM ledger_entries e JOIN ledger_transactions t ON t.id = e.txn_id WHERE t.txn_kind = 'order_settlement' AND direction = 'debit' ORDER BY 1;"), 'order_wallet_held 100\nrider_cash_in_hand 1800')
        self.assertEqual(self.sql("SELECT status || ' ' || amount::float FROM payments;"), 'captured 1900')

    def test_wallet_covering_the_whole_bill_leaves_no_cash(self):
        order = self.order(1900, 5000)
        self.assertEqual(self.pay(order), '1900.00')
        self.assertEqual(self.balance(), '3100')
        self.deliver(order)
        self.assertEqual(self.sql(f"SELECT wallet_balance::float FROM riders WHERE id = '{RIDER}';"), '0')
        self.assertEqual(self.sql("SELECT count(*) FROM rider_cash_journal;"), '0')

    def test_only_whole_rupees_are_taken(self):
        order = self.order(1900, 100.75)
        self.assertEqual(self.pay(order), '100.00')
        self.assertEqual(self.balance(), '0.75')

    def test_order_without_wallet_still_collects_the_full_bill(self):
        order = self.order(1900, 0)
        self.assertEqual(self.pay(order), '0')
        self.deliver(order)
        self.assertEqual(self.sql(f"SELECT wallet_balance::float FROM riders WHERE id = '{RIDER}';"), '1900')

    def test_paying_twice_debits_once(self):
        order = self.order(1900, 300)
        self.pay(order)
        self.sql(f"UPDATE wallets SET balance = 500 WHERE user_id = '{CUSTOMER}';")
        self.assertEqual(self.pay(order), '300.00')
        self.assertEqual(self.balance(), '500')
        self.assertEqual(self.sql("SELECT count(*) FROM wallet_transactions WHERE type = 'payment';"), '1')

    def test_cancelled_order_returns_the_wallet_part_once(self):
        order = self.order(1900, 100)
        self.pay(order)
        self.sql(f"UPDATE orders SET status = 'cancelled' WHERE id = '{order}'; UPDATE orders SET updated_at = now() WHERE id = '{order}';")
        self.assertEqual(self.balance(), '100')
        self.assertEqual(self.sql("SELECT count(*) || ' ' || sum(amount)::float FROM wallet_transactions WHERE type = 'refund';"), '1 100')
        self.assertEqual(self.sql("SELECT coalesce(sum(CASE direction WHEN 'credit' THEN amount ELSE -amount END), 0)::float FROM ledger_entries WHERE account_code = 'order_wallet_held';"), '0')
        self.assertEqual(self.sql("SELECT count(*) FROM notices;"), '1')

    def test_another_customers_order_and_accepted_orders_are_refused(self):
        order = self.order(1900, 100)
        self.sql(f"INSERT INTO wallets(user_id, balance) VALUES ('{OTHER}', 900);")
        self.assertIn('Order not found', self.run_sql(f"SET test.uid = '{OTHER}'; SELECT apply_wallet_to_order('{order}');").stderr)
        self.sql(f"UPDATE orders SET status = 'confirmed' WHERE id = '{order}';")
        self.assertEqual(self.pay(order), '0')
        self.assertEqual(self.balance(), '100')

    def test_wallet_part_cannot_be_written_directly_or_exceed_the_bill(self):
        order = self.order(1900, 100)
        self.assertIn('server managed', self.run_sql(f"UPDATE orders SET wallet_paid = 500 WHERE id = '{order}';").stderr)
        self.assertEqual(self.sql(f"INSERT INTO orders(customer_id, total_amount, wallet_paid) VALUES ('{CUSTOMER}', 900, 900) RETURNING wallet_paid::float;").splitlines()[0], '0')
        self.pay(order)
        self.assertIn('orders_wallet_paid_range', self.run_sql(f"UPDATE orders SET total_amount = 50 WHERE id = '{order}';").stderr)


    def shop_order(self, total, balance, method='local_rider'):
        self.sql(f"INSERT INTO wallets(user_id, balance) VALUES ('{CUSTOMER}', {balance}) ON CONFLICT (user_id) DO UPDATE SET balance = {balance};")
        order = self.sql(f"INSERT INTO grocery_cart_orders(customer_id, total_amount, delivery_method) VALUES ('{CUSTOMER}', {total}, '{method}') RETURNING id;").splitlines()[0]
        self.sql(f"INSERT INTO payments(order_kind, order_id, amount) VALUES ('grocery_cart', '{order}', {total});")
        return order

    def shop_pay(self, order, uid=CUSTOMER):
        return self.sql(f"SET test.uid = '{uid}'; SELECT apply_wallet_to_shop_order('{order}');").splitlines()[-1]

    def shop_deliver(self, order):
        self.sql(f"UPDATE grocery_cart_orders SET rider_id = '{RIDER}' WHERE id = '{order}'; UPDATE grocery_cart_orders SET status = 'delivered' WHERE id = '{order}';")

    def held(self):
        return self.sql("SELECT coalesce(sum(CASE direction WHEN 'credit' THEN amount ELSE -amount END), 0)::float FROM ledger_entries WHERE account_code = 'order_wallet_held';")

    def test_shop_rs_100_wallet_on_rs_2830_bill_leaves_rs_2730_cash(self):
        order = self.shop_order(2830, 100)
        self.assertEqual(self.shop_pay(order), '100.00')
        self.assertEqual(self.balance(), '0')
        self.shop_deliver(order)
        self.assertEqual(self.sql(f"SELECT wallet_balance::float FROM riders WHERE id = '{RIDER}';"), '2730')
        self.assertEqual(self.sql("SELECT amount::float FROM rider_cash_journal;"), '2730')
        self.assertEqual(self.sql(f"SELECT rider_cash_due('{RIDER}')::float;"), '2730')
        self.assertEqual(self.sql("SELECT account_code || ' ' || amount::float FROM ledger_entries e JOIN ledger_transactions t ON t.id = e.txn_id WHERE t.txn_kind = 'order_settlement' AND direction = 'debit' ORDER BY 1;"), 'order_wallet_held 100\nrider_cash_in_hand 2730')
        self.assertEqual(self.held(), '0')
        self.assertEqual(self.sql("SELECT status || ' ' || amount::float FROM payments;"), 'captured 2830')

    def test_shop_wallet_covering_the_whole_bill_leaves_no_cash(self):
        order = self.shop_order(2830, 5000)
        self.assertEqual(self.shop_pay(order), '2830.00')
        self.assertEqual(self.balance(), '2170')
        self.shop_deliver(order)
        self.assertEqual(self.sql(f"SELECT wallet_balance::float FROM riders WHERE id = '{RIDER}';"), '0')
        self.assertEqual(self.sql("SELECT count(*) FROM rider_cash_journal;"), '0')

    def test_shop_bill_lowered_below_the_wallet_part_returns_the_rest_on_delivery(self):
        order = self.shop_order(1000, 5000)
        self.assertEqual(self.shop_pay(order), '1000.00')
        self.sql(f"UPDATE grocery_cart_orders SET final_amount = 600 WHERE id = '{order}';")
        self.assertEqual(self.balance(), '4000')
        self.shop_deliver(order)
        self.assertEqual(self.sql(f"SELECT wallet_paid::float FROM grocery_cart_orders WHERE id = '{order}';"), '600')
        self.assertEqual(self.balance(), '4400')
        self.assertEqual(self.sql("SELECT count(*) || ' ' || sum(amount)::float FROM wallet_transactions WHERE type = 'refund';"), '1 400')
        self.assertEqual(self.sql(f"SELECT wallet_balance::float FROM riders WHERE id = '{RIDER}';"), '0')
        self.assertEqual(self.held(), '0')

    def test_shop_bill_raised_after_payment_leaves_the_difference_in_cash(self):
        order = self.shop_order(1000, 300)
        self.shop_pay(order)
        self.sql(f"UPDATE grocery_cart_orders SET final_amount = 1150 WHERE id = '{order}';")
        self.shop_deliver(order)
        self.assertEqual(self.sql(f"SELECT wallet_balance::float FROM riders WHERE id = '{RIDER}';"), '850')
        self.assertEqual(self.sql("SELECT count(*) FROM wallet_transactions WHERE type = 'refund';"), '0')

    def test_shop_cancelled_or_returned_order_returns_the_wallet_part_once(self):
        for closing in ('cancelled', 'returned_to_store'):
            self.setUp()
            order = self.shop_order(2830, 100)
            self.shop_pay(order)
            self.sql(f"UPDATE grocery_cart_orders SET status = '{closing}' WHERE id = '{order}'; UPDATE grocery_cart_orders SET updated_at = now() WHERE id = '{order}';")
            self.assertEqual(self.balance(), '100')
            self.assertEqual(self.sql("SELECT count(*) || ' ' || sum(amount)::float FROM wallet_transactions WHERE type = 'refund';"), '1 100')
            self.assertEqual(self.held(), '0')
            self.assertEqual(self.sql("SELECT count(*) FROM notices;"), '1')

    def test_shop_delivered_order_later_cancelled_is_not_refunded_twice(self):
        order = self.shop_order(2830, 100)
        self.shop_pay(order)
        self.shop_deliver(order)
        self.sql(f"UPDATE grocery_cart_orders SET status = 'cancelled' WHERE id = '{order}';")
        self.assertEqual(self.balance(), '0')
        self.assertEqual(self.held(), '0')

    def test_shop_paying_twice_debits_once(self):
        order = self.shop_order(2830, 300)
        self.shop_pay(order)
        self.sql(f"UPDATE wallets SET balance = 500 WHERE user_id = '{CUSTOMER}';")
        self.assertEqual(self.shop_pay(order), '300.00')
        self.assertEqual(self.balance(), '500')
        self.assertEqual(self.sql("SELECT count(*) FROM wallet_transactions WHERE type = 'payment';"), '1')

    def test_shop_courier_parcels_other_customers_and_accepted_orders_are_refused(self):
        courier = self.shop_order(2830, 100, 'courier')
        self.assertEqual(self.shop_pay(courier), '0')
        order = self.shop_order(2830, 100)
        self.sql(f"INSERT INTO wallets(user_id, balance) VALUES ('{OTHER}', 900);")
        self.assertIn('Order not found', self.run_sql(f"SET test.uid = '{OTHER}'; SELECT apply_wallet_to_shop_order('{order}');").stderr)
        self.sql(f"UPDATE grocery_cart_orders SET status = 'confirmed' WHERE id = '{order}';")
        self.assertEqual(self.shop_pay(order), '0')
        self.assertEqual(self.balance(), '100')

    def test_shop_wallet_part_cannot_be_written_directly(self):
        order = self.shop_order(2830, 100)
        self.assertIn('server managed', self.run_sql(f"UPDATE grocery_cart_orders SET wallet_paid = 500 WHERE id = '{order}';").stderr)
        self.assertEqual(self.sql(f"INSERT INTO grocery_cart_orders(customer_id, total_amount, wallet_paid) VALUES ('{CUSTOMER}', 900, 900) RETURNING wallet_paid::float;").splitlines()[0], '0')

    def test_bill_with_paisa_takes_whole_rupees_and_leaves_the_paisa_in_cash(self):
        shop = self.shop_order(100.50, 500)
        self.assertEqual(self.shop_pay(shop), '100.00')
        self.assertEqual(self.balance(), '400')
        self.shop_deliver(shop)
        self.assertEqual(self.sql(f"SELECT wallet_balance::float FROM riders WHERE id = '{RIDER}';"), '0.5')
        food = self.order(250.75, 400)
        self.assertEqual(self.pay(food), '250.00')
        self.assertEqual(self.balance(), '150')


if __name__ == '__main__':
    unittest.main()
