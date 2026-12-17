"""Disposable PostgreSQL regression for how far a Bazar shop is served by local rider; never connects to Cloud.
Run with `nix shell nixpkgs#postgresql -c python3 tools/test_shop_distance_guard_postgres.py`."""
import json
import os
from pathlib import Path
import pwd
import shutil
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
SQL = Path(os.environ.get('SHOP_DISTANCE_SQL') or next((ROOT / 'drizzle/migrations').glob('*shop_local_distance_guard.sql')))
RYK, KHI = ('00000000-0000-0000-0000-00000000000' + n for n in '12')
LOCAL, NATION, RETAIL = ('00000000-0000-0000-0000-0000000000a' + n for n in '123')
SHOP = (28.4215239, 70.3043831)   # Rahim Yar Khan
THEHRI = (27.5971, 68.7843)       # about 175 km away, Sindh
NEAR = (28.6015, 70.3043831)      # about 20 km north of the shop
PORT = '55452'


class ShopDistanceGuard(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.root = Path(tempfile.mkdtemp(prefix='shop-distance-pg-', dir='/tmp'))
        cls.user = 'nobody' if os.getuid() == 0 else pwd.getpwuid(os.getuid()).pw_name
        cls.prefix = ['runuser', '-u', cls.user, '--'] if os.getuid() == 0 else []
        if os.getuid() == 0:
            account = pwd.getpwnam(cls.user)
            os.chown(cls.root, account.pw_uid, account.pw_gid)
        cls.data = cls.root / 'data'
        cls.started = False
        cls.addClassCleanup(cls.cleanup)
        subprocess.run(cls.prefix + ['initdb', '-D', str(cls.data), '-A', 'trust', '-U', cls.user], check=True, stdout=subprocess.DEVNULL)
        subprocess.run(cls.prefix + ['pg_ctl', '-D', str(cls.data), '-l', str(cls.root / 'server.log'), '-o', f"-k {cls.root} -p {PORT} -c listen_addresses=''", '-w', 'start'], check=True, stdout=subprocess.DEVNULL)
        cls.started = True
        cls.sql((ROOT / 'tools/sql/shop_delivery_distance_baseline.sql').read_text())
        cls.sql(f"""
          INSERT INTO cities(id, name) VALUES ('{RYK}', 'RYK'), ('{KHI}', 'KHI');
          INSERT INTO grocery_stores(id, store_type, ships_nationwide, city_id, pickup_lat, pickup_lng) VALUES
            ('{LOCAL}', 'wholesale', false, '{RYK}', {SHOP[0]}, {SHOP[1]}),
            ('{NATION}', 'wholesale', true, '{RYK}', {SHOP[0]}, {SHOP[1]}),
            ('{RETAIL}', 'retail', false, '{RYK}', {SHOP[0]}, {SHOP[1]});
        """)
        cls.sql(SQL.read_text())

    @classmethod
    def cleanup(cls):
        if cls.started:
            subprocess.run(cls.prefix + ['pg_ctl', '-D', str(cls.data), '-m', 'immediate', '-w', 'stop'], check=True, stdout=subprocess.DEVNULL)
        shutil.rmtree(cls.root)

    @classmethod
    def sql(cls, query):
        env = {key: value for key, value in os.environ.items() if not key.startswith('PG')}
        result = subprocess.run(['psql', '-X', '-h', str(cls.root), '-p', PORT, '-U', cls.user, '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-At', '-c', query], env=env, capture_output=True, text=True)
        if result.returncode:
            raise AssertionError(result.stderr)
        return result.stdout.strip()

    def quote(self, store, pin, city=RYK, weight=1):
        return json.loads(self.sql(f"SELECT shop_delivery_quote('{store}', '{city}', {pin[0]}, {pin[1]}, {weight}, 5000);"))

    def setUp(self):
        self.sql(f"UPDATE cities SET bazar_max_km = 25;")

    def test_local_only_bazar_shop_refuses_a_pin_175_km_away(self):
        with self.assertRaisesRegex(AssertionError, r'does not deliver this far \(175\.\d km, limit 25 km\)'):
            self.quote(LOCAL, THEHRI)

    def test_heavy_order_does_not_send_a_loader_175_km_either(self):
        with self.assertRaisesRegex(AssertionError, 'does not deliver this far'):
            self.quote(LOCAL, THEHRI, weight=40)

    def test_nearby_town_inside_25_km_still_gets_a_rider(self):
        q = self.quote(LOCAL, NEAR)
        self.assertEqual(q['mode'], 'rider')
        self.assertAlmostEqual(q['distance_km'], 20, delta=0.2)
        self.assertEqual(q['fee'], round(80 + (q['distance_km'] - 2) * 15))

    def test_nationwide_shop_sends_a_far_pin_by_courier_not_rider(self):
        q = self.quote(NATION, THEHRI)
        self.assertEqual((q['mode'], q['fee'], q['fee_payer']), ('courier', 250, 'customer'))
        self.assertEqual(self.quote(NATION, NEAR)['mode'], 'rider')

    def test_city_limit_is_adjustable(self):
        self.sql(f"UPDATE cities SET bazar_max_km = 15 WHERE id = '{RYK}';")
        with self.assertRaisesRegex(AssertionError, r'limit 15 km'):
            self.quote(LOCAL, NEAR)

    def test_grocery_and_other_city_rules_are_unchanged(self):
        with self.assertRaisesRegex(AssertionError, 'grocery shop does not deliver to your area'):
            self.quote(RETAIL, NEAR)
        self.assertEqual(self.quote(RETAIL, (SHOP[0] + 0.02, SHOP[1]))['mode'], 'rider')
        with self.assertRaisesRegex(AssertionError, 'Shop does not deliver to this city'):
            self.quote(LOCAL, THEHRI, city=KHI)
        self.assertEqual(self.quote(NATION, THEHRI, city=KHI)['mode'], 'courier')


if __name__ == '__main__':
    unittest.main()
