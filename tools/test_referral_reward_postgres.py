"""Disposable PostgreSQL regression for the referral reward; never connects to Cloud or credits a real wallet.
Run with `nix shell nixpkgs#postgresql -c python3 tools/test_referral_reward_postgres.py`."""
import os
from pathlib import Path
import pwd
import shutil
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
MIGRATION = Path(os.environ.get('REFERRAL_SQL') or next((ROOT / 'drizzle/migrations').glob('0137_*.sql')))
REF, NEW, RIDER = ('00000000-0000-0000-0000-00000000000' + n for n in '123')


class ReferralRewardPostgres(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.root = Path(tempfile.mkdtemp(prefix='referral-pg-', dir='/tmp'))
        cls.user = 'nobody' if os.getuid() == 0 else pwd.getpwuid(os.getuid()).pw_name
        cls.prefix = ['runuser', '-u', cls.user, '--'] if os.getuid() == 0 else []
        if os.getuid() == 0:
            account = pwd.getpwnam(cls.user)
            os.chown(cls.root, account.pw_uid, account.pw_gid)
        cls.data = cls.root / 'data'
        cls.started = False
        cls.addClassCleanup(cls.cleanup)
        subprocess.run(cls.prefix + ['initdb', '-D', str(cls.data), '-A', 'trust', '-U', cls.user], check=True, stdout=subprocess.DEVNULL)
        subprocess.run(cls.prefix + ['pg_ctl', '-D', str(cls.data), '-l', str(cls.root / 'server.log'), '-o', f"-k {cls.root} -p 55447 -c listen_addresses=''", '-w', 'start'], check=True, stdout=subprocess.DEVNULL)
        cls.started = True
        cls.sql("""
          CREATE ROLE anon; CREATE ROLE authenticated;
          CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true),'')::uuid $$;
          CREATE TABLE profiles(id uuid PRIMARY KEY, full_name text, phone text, referred_by uuid, created_at timestamptz DEFAULT now());
          CREATE TABLE orders(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer_id uuid, rider_id uuid, status text DEFAULT 'pending', total_amount numeric, delivery_fee numeric DEFAULT 80, discount_amount numeric DEFAULT 0, platform_delivery_subsidy numeric DEFAULT 0, receiver_phone text);
          CREATE TABLE referral_rewards(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), referrer_id uuid NOT NULL, referee_id uuid NOT NULL UNIQUE, order_id uuid NOT NULL, phone_norm text NOT NULL UNIQUE, created_at timestamptz NOT NULL DEFAULT now());
          CREATE TABLE credits(user_id uuid, amount numeric);
          CREATE FUNCTION credit_wallet(_user uuid, _amount numeric, _note text, _ref uuid) RETURNS void LANGUAGE sql AS $$ INSERT INTO credits VALUES (_user, _amount) $$;
          CREATE FUNCTION notify_user(uuid, text, text, text, text) RETURNS void LANGUAGE sql AS $$ SELECT 1 $$;
        """)
        cls.sql(MIGRATION.read_text())
        cls.sql("CREATE TRIGGER trg_reward_referral AFTER UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION reward_referral();")

    @classmethod
    def cleanup(cls):
        if cls.started:
            subprocess.run(cls.prefix + ['pg_ctl', '-D', str(cls.data), '-m', 'immediate', '-w', 'stop'], check=True, stdout=subprocess.DEVNULL)
        shutil.rmtree(cls.root)

    @classmethod
    def sql(cls, query):
        env = {key: value for key, value in os.environ.items() if not key.startswith('PG')}
        return subprocess.run(['psql', '-X', '-h', str(cls.root), '-p', '55447', '-U', cls.user, '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-At', '-c', query], env=env, capture_output=True, text=True, check=True).stdout.strip()

    def setUp(self):
        self.sql(f"""TRUNCATE orders, profiles, referral_rewards, credits;
          INSERT INTO profiles(id, full_name, phone) VALUES ('{REF}', 'Cash g', '03028679895');
          INSERT INTO profiles(id, full_name, phone, referred_by) VALUES ('{NEW}', 'Hareem Alia', '03053199063', '{REF}');""")

    def deliver(self, total, subsidy=0, rider=RIDER, phone='NULL'):
        return self.sql(f"""INSERT INTO orders(customer_id, rider_id, total_amount, platform_delivery_subsidy, receiver_phone) VALUES ('{NEW}', {f"'{rider}'" if rider else 'NULL'}, {total}, {subsidy}, {phone});
          UPDATE orders SET status = 'delivered' WHERE status = 'pending';
          SELECT coalesce(sum(amount),0) FROM credits WHERE user_id = '{REF}';""").splitlines()[-1]

    def test_ordinary_order_without_receiver_phone_pays_rs_100(self):
        self.assertEqual(self.deliver(600), '100')
        self.assertEqual(self.sql('SELECT phone_norm FROM referral_rewards'), '3053199063')

    def test_free_delivery_order_counts_its_full_food_value(self):
        self.assertEqual(self.deliver(500, subsidy=80), '100')

    def test_food_below_rs_500_pays_nothing(self):
        self.assertEqual(self.deliver(579), '0')

    def test_only_the_first_delivered_order_pays_once(self):
        self.deliver(600)
        self.assertEqual(self.deliver(900), '100')

    def test_no_rider_or_no_phone_or_own_phone_pays_nothing(self):
        self.assertEqual(self.deliver(600, rider=None), '0')
        self.sql(f"TRUNCATE orders; UPDATE profiles SET phone = NULL WHERE id = '{NEW}';")
        self.assertEqual(self.deliver(600), '0')
        self.sql(f"TRUNCATE orders; UPDATE profiles SET phone = '+923028679895' WHERE id = '{NEW}';")
        self.assertEqual(self.deliver(600), '0')

    def test_summary_shows_only_the_inviters_own_friends(self):
        self.deliver(600)
        mine = self.sql(f"SET test.uid = '{REF}'; SELECT my_referral_summary()::text;")
        self.assertIn('"joined": 1', mine)
        self.assertIn('"earned": 100', mine)
        self.assertIn('"name": "Hareem"', mine)
        self.assertNotIn('3053199063', mine)
        other = self.sql(f"SET test.uid = '{RIDER}'; SELECT my_referral_summary()::text;")
        self.assertIn('"joined": 0', other)


if __name__ == '__main__':
    unittest.main()
