"""Selected security rules on disposable PostgreSQL; never connects to Cloud."""
import os
from pathlib import Path
import pwd
import shutil
import subprocess
import tempfile
import unittest

MIGRATION = Path(__file__).resolve().parents[2] / 'drizzle/migrations/0116_secure_selected_wallet_rider_and_shop_subscription_access.sql'
USER = '11111111-1111-4111-8111-111111111111'
OTHER = '22222222-2222-4222-8222-222222222222'
CITY = '33333333-3333-4333-8333-333333333333'
OTHER_CITY = '44444444-4444-4444-8444-444444444444'


class SelectedAccess(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.root = Path(tempfile.mkdtemp(prefix='selected-security-pg-', dir='/tmp'))
        cls.started = False
        cls.prefix = ['runuser', '-u', 'nobody', '--'] if os.getuid() == 0 else []
        if os.getuid() == 0:
            account = pwd.getpwnam('nobody')
            os.chown(cls.root, account.pw_uid, account.pw_gid)
        cls.addClassCleanup(cls.cleanup)
        cls.pg_ctl = shutil.which('pg_ctl')
        subprocess.run(cls.prefix + [shutil.which('initdb'), '-D', str(cls.root / 'data'), '-A', 'trust', '-U', 'postgres'], check=True, stdout=subprocess.DEVNULL)
        subprocess.run(cls.prefix + [cls.pg_ctl, '-D', str(cls.root / 'data'), '-l', str(cls.root / 'server.log'), '-o', f"-k {cls.root} -p 55441 -c listen_addresses=''", '-w', 'start'], check=True, stdout=subprocess.DEVNULL)
        cls.started = True
        cls.sql("""
          CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
          CREATE SCHEMA auth;
          CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
          $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
          CREATE TABLE user_roles (user_id uuid, role text);
          CREATE TABLE staff_scopes (user_id uuid, city_id uuid);
          CREATE FUNCTION has_role(u uuid,r text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS
          $$ SELECT EXISTS(SELECT 1 FROM user_roles WHERE user_id=u AND role=r) $$;
          CREATE FUNCTION has_permission(u uuid,p text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS
          $$ SELECT p='partners' AND EXISTS(SELECT 1 FROM user_roles WHERE user_id=u AND role='partner_manager') $$;
          CREATE FUNCTION staff_city_allowed(c uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS
          $$ SELECT EXISTS(SELECT 1 FROM staff_scopes WHERE user_id=auth.uid() AND city_id=c) $$;
          CREATE TABLE grocery_stores(id uuid PRIMARY KEY,owner_id uuid,city_id uuid,is_active boolean DEFAULT true,subscription_status text DEFAULT 'active',monthly_fee numeric DEFAULT 0,fee_paid_until date,warning_message text,delivery_time text);
          CREATE TABLE grocery_cart_orders(id uuid,customer_id uuid,total_amount numeric);
          CREATE TABLE rider_cash_journal(rider_id uuid,amount numeric);
          CREATE TABLE wallets(user_id uuid PRIMARY KEY,balance numeric);
          CREATE FUNCTION credit_wallet(_user uuid,_amount numeric,_note text,_ref uuid DEFAULT NULL) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=public AS
          $$ INSERT INTO wallets VALUES(_user,_amount) ON CONFLICT(user_id) DO UPDATE SET balance=wallets.balance+_amount $$;
          CREATE FUNCTION rider_cash_outstanding(_rider uuid) RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS
          $$ SELECT greatest(0,coalesce((SELECT sum(amount) FROM rider_cash_journal WHERE rider_id=_rider),0)) $$;
          CREATE FUNCTION test_internal_cash(_rider uuid) RETURNS numeric LANGUAGE sql SECURITY DEFINER SET search_path=public AS
          $$ SELECT rider_cash_outstanding(_rider) $$;
          CREATE FUNCTION test_internal_reward() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=public AS
          $$ SELECT credit_wallet(auth.uid(),50,'fixed server reward',NULL) $$;
          GRANT USAGE ON SCHEMA public,auth TO anon,authenticated,service_role;
          GRANT ALL ON grocery_stores,grocery_cart_orders TO anon,authenticated,service_role;
          GRANT SELECT ON wallets TO authenticated;
        """)
        cls.sql(MIGRATION.read_text())

    @classmethod
    def cleanup(cls):
        if cls.started:
            subprocess.run(cls.prefix + [cls.pg_ctl, '-D', str(cls.root / 'data'), '-m', 'immediate', '-w', 'stop'], check=True, stdout=subprocess.DEVNULL)
        shutil.rmtree(cls.root)

    @classmethod
    def sql(cls, query, check=True):
        env = {k: v for k, v in os.environ.items() if not k.startswith('PG')}
        return subprocess.run([shutil.which('psql'), '-X', '-h', str(cls.root), '-p', '55441', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-At', '-c', query], env=env, capture_output=True, text=True, check=check)

    def setUp(self):
        self.sql(f"""
          TRUNCATE grocery_stores,grocery_cart_orders,wallets,rider_cash_journal,user_roles,staff_scopes;
          INSERT INTO grocery_stores(id,owner_id,city_id,subscription_status,monthly_fee) VALUES('{USER}','{USER}','{CITY}','paused',200),('{OTHER}','{OTHER}','{OTHER_CITY}','paused',300);
          INSERT INTO rider_cash_journal VALUES('{OTHER}',120);
          INSERT INTO user_roles VALUES('{OTHER}','admin');
        """)

    def as_user(self, statement, uid=USER, role='authenticated', check=True):
        return self.sql(f"BEGIN; SET LOCAL ROLE {role}; SET LOCAL test.uid='{uid}'; {statement}; COMMIT;", check=check)

    def test_direct_wallet_credit_denied_to_anonymous_and_signed_in(self):
        for role in ('anon','authenticated'):
            result = self.as_user(f"SELECT credit_wallet('{OTHER}',100000,'forged',NULL)", role=role, check=False)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn('permission denied for function credit_wallet', result.stderr)
        self.assertEqual(self.sql('SELECT count(*) FROM wallets').stdout.strip(), '0')
        self.as_user('SELECT test_internal_reward()')
        self.assertEqual(self.sql(f"SELECT balance FROM wallets WHERE user_id='{USER}'").stdout.strip(), '50')

    def test_rider_cash_private_but_internal_capacity_check_works(self):
        for role in ('anon','authenticated'):
            result = self.as_user(f"SELECT rider_cash_outstanding('{OTHER}')", role=role, check=False)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn('permission denied for function rider_cash_outstanding', result.stderr)
        self.assertEqual(self.as_user(f"SELECT test_internal_cash('{OTHER}')").stdout.strip().splitlines()[-2], '120')

    def test_direct_underpriced_order_insert_denied(self):
        for role in ('anon','authenticated'):
            result = self.as_user(f"INSERT INTO grocery_cart_orders VALUES('{USER}','{USER}',1)", role=role, check=False)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn('permission denied for table grocery_cart_orders', result.stderr)
        self.assertEqual(self.sql('SELECT count(*) FROM grocery_cart_orders').stdout.strip(), '0')
        self.as_user(f"INSERT INTO grocery_cart_orders VALUES('{USER}','{USER}',100)", role='service_role')

    def test_owner_cannot_change_subscription_or_payment_evidence(self):
        for field in ("subscription_status='active'", "monthly_fee=0", "fee_paid_until='2099-01-01'", "warning_message='forged'"):
            result = self.as_user(f"UPDATE grocery_stores SET {field} WHERE id='{USER}'", check=False)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn('Only authorized staff can change shop subscription fields', result.stderr)
        self.assertEqual(self.sql(f"SELECT subscription_status||':'||monthly_fee FROM grocery_stores WHERE id='{USER}'").stdout.strip(), 'paused:200')

    def test_owner_daily_open_close_and_ordinary_edits_remain(self):
        self.as_user(f"UPDATE grocery_stores SET is_active=false,delivery_time='25-35 min' WHERE id='{USER}'")
        self.as_user(f"UPDATE grocery_stores SET is_active=true WHERE id='{USER}'")
        self.assertEqual(self.sql(f"SELECT is_active||':'||delivery_time FROM grocery_stores WHERE id='{USER}'").stdout.strip(), 'true:25-35 min')

    def test_admin_and_city_scoped_partner_staff_can_manage_subscription(self):
        self.as_user(f"UPDATE grocery_stores SET subscription_status='active',fee_paid_until='2026-12-31' WHERE id='{USER}'", uid=OTHER)
        self.sql(f"INSERT INTO user_roles VALUES('{USER}','partner_manager'); INSERT INTO staff_scopes VALUES('{USER}','{CITY}')")
        self.as_user(f"UPDATE grocery_stores SET monthly_fee=220 WHERE id='{USER}'")
        result = self.as_user(f"UPDATE grocery_stores SET monthly_fee=0 WHERE id='{OTHER}'", check=False)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('Only authorized staff can change shop subscription fields', result.stderr)

    def test_untrusted_insert_cannot_supply_paid_subscription_fields(self):
        result = self.as_user(f"INSERT INTO grocery_stores(id,owner_id,fee_paid_until) VALUES('{CITY}','{USER}','2099-01-01')", check=False)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('Only authorized staff can set shop subscription fields', result.stderr)
        self.as_user(f"INSERT INTO grocery_stores(id,owner_id) VALUES('{CITY}','{USER}')")


if __name__ == '__main__':
    unittest.main(verbosity=2)