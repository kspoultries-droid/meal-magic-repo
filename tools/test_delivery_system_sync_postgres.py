"""Disposable PostgreSQL regression for shop-pin rider search, rider capacity and other-city quotes; never connects to Cloud.
Run with `nix shell nixpkgs#postgresql -c python3 tools/test_delivery_system_sync_postgres.py`."""
import json
import os
from pathlib import Path
import pwd
import shutil
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
MIGRATIONS = ROOT / 'drizzle/migrations'
SQL = Path(os.environ.get('DELIVERY_SYNC_SQL') or next(MIGRATIONS.glob('*delivery_system_sync.sql')))
RYK, KHI = ('00000000-0000-0000-0000-00000000000' + n for n in '12')
LOCAL, NATION, NOPIN = ('00000000-0000-0000-0000-0000000000a' + n for n in '123')
RESTAURANT = '00000000-0000-0000-0000-0000000000b1'
NEAR_RIDER, FAR_RIDER, TRUCK = ('00000000-0000-0000-0000-0000000000c' + n for n in '123')
PICKUP = '00000000-0000-0000-0000-0000000000d1'
SHOP = (28.4215239, 70.3043831)
ONE_KM = (SHOP[0] + 0.009, SHOP[1])
TWELVE_KM = (SHOP[0] + 0.108, SHOP[1])
PORT = '55461'


class DeliverySystemSync(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.root = Path(tempfile.mkdtemp(prefix='delivery-sync-pg-', dir='/tmp'))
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
        cls.sql(next(MIGRATIONS.glob('*shop_local_distance_guard.sql')).read_text())
        cls.sql(f"""
          ALTER TABLE cities ADD auto_dispatch boolean DEFAULT true, ADD max_dispatch_km numeric DEFAULT 5;
          ALTER TABLE grocery_stores ADD name text DEFAULT 'shop';
          ALTER TABLE restaurants ADD name text DEFAULT 'restaurant';
          CREATE TABLE riders(id uuid PRIMARY KEY, city_id uuid, current_lat double precision, current_lng double precision, capacity_kg numeric, last_seen_at timestamptz DEFAULT now());
          CREATE TABLE orders(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), restaurant_id uuid, city_id uuid, rider_id uuid, delivery_address text, total_amount numeric DEFAULT 500, delivery_fee numeric DEFAULT 80, dispatch_state text);
          CREATE TABLE grocery_cart_orders(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), store_id uuid, city_id uuid, rider_id uuid, delivery_address text, total_amount numeric DEFAULT 500, delivery_fee numeric DEFAULT 80, billable_weight_kg numeric, dispatch_state text);
          CREATE TABLE grocery_list_orders(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), store_id uuid, rider_id uuid, delivery_address text, total_amount numeric DEFAULT 500, delivery_fee numeric DEFAULT 80, delivery_weight_kg numeric, dispatch_state text);
          CREATE TABLE delivery_offers(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid, order_kind text, rider_id uuid, status text DEFAULT 'offered', distance_km numeric, pickup_name text, dropoff_address text, total_amount numeric, delivery_fee numeric, expires_at timestamptz, responded_at timestamptz);
          CREATE FUNCTION delivery_dispatch_ready(text, uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
          CREATE FUNCTION rider_dispatch_idle(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
          INSERT INTO cities(id, name, delivery_fee) VALUES ('{RYK}', 'RYK', 100), ('{KHI}', 'KHI', 100);
          INSERT INTO vehicle_types(id, code, name, capacity_kg) VALUES ('{PICKUP}', 'pickup', 'Pickup', 800);
          INSERT INTO grocery_stores(id, store_type, ships_nationwide, city_id, pickup_lat, pickup_lng) VALUES
            ('{LOCAL}', 'wholesale', false, '{RYK}', {SHOP[0]}, {SHOP[1]}),
            ('{NATION}', 'wholesale', true, '{RYK}', {SHOP[0]}, {SHOP[1]}),
            ('{NOPIN}', 'wholesale', false, '{RYK}', NULL, NULL);
          INSERT INTO restaurants(id, city_id, pickup_lat, pickup_lng) VALUES ('{RESTAURANT}', '{RYK}', {SHOP[0]}, {SHOP[1]});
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

    def setUp(self):
        self.sql("DELETE FROM delivery_offers; DELETE FROM riders; DELETE FROM grocery_cart_orders; DELETE FROM grocery_list_orders; DELETE FROM orders; DELETE FROM intercity_routes; UPDATE delivery_rate_cards SET is_active = true;")

    def rider(self, rider, pin, capacity=20):
        self.sql(f"INSERT INTO riders(id, city_id, current_lat, current_lng, capacity_kg) VALUES ('{rider}', '{RYK}', {pin[0]}, {pin[1]}, {capacity});")

    def cart(self, store=LOCAL, weight=2):
        return self.sql(f"INSERT INTO grocery_cart_orders(store_id, city_id, billable_weight_kg) VALUES ('{store}', '{RYK}', {weight}) RETURNING id;").splitlines()[0]

    def dispatch(self, kind, order):
        self.sql(f"SELECT dispatch_next_rider('{kind}', '{order}');")
        table = {'food': 'orders', 'grocery_cart': 'grocery_cart_orders', 'grocery_list': 'grocery_list_orders'}[kind]
        state = self.sql(f"SELECT dispatch_state FROM {table} WHERE id = '{order}';")
        offers = self.sql(f"SELECT rider_id || ' ' || coalesce(round(distance_km, 1)::text, 'none') FROM delivery_offers WHERE order_id = '{order}';")
        return state, offers

    def quote(self, store, city=KHI, weight=1):
        return json.loads(self.sql(f"SELECT shop_delivery_quote('{store}', '{city}', 24.86, 67.0, {weight}, 5000);"))

    def route(self, to_city='NULL', vehicle=PICKUP, flat=1200, per_kg=1.5):
        self.sql(f"INSERT INTO intercity_routes(from_city_id, to_city_id, flat_fee, per_kg_fee, distance_km, vehicle_type_id) VALUES ('{RYK}', {to_city}, {flat}, {per_kg}, 12, '{vehicle}');")

    # --- rider search from the shop ---
    def test_shop_order_is_offered_to_the_rider_near_the_shop_not_the_far_one(self):
        self.rider(FAR_RIDER, TWELVE_KM)
        self.rider(NEAR_RIDER, ONE_KM)
        self.assertEqual(self.dispatch('grocery_cart', self.cart()), ('offered', f'{NEAR_RIDER} 1.0'))

    def test_rider_beyond_the_city_dispatch_distance_from_the_shop_gets_no_offer(self):
        self.rider(FAR_RIDER, TWELVE_KM)
        self.assertEqual(self.dispatch('grocery_cart', self.cart()), ('stuck', ''))

    def test_ration_list_uses_the_shop_pin_too(self):
        self.rider(FAR_RIDER, TWELVE_KM)
        order = self.sql(f"INSERT INTO grocery_list_orders(store_id, delivery_weight_kg) VALUES ('{LOCAL}', 5) RETURNING id;").splitlines()[0]
        self.assertEqual(self.dispatch('grocery_list', order), ('stuck', ''))
        self.rider(NEAR_RIDER, ONE_KM)
        self.assertEqual(self.dispatch('grocery_list', order), ('offered', f'{NEAR_RIDER} 1.0'))

    def test_shop_without_a_pin_keeps_the_city_wide_search(self):
        self.rider(FAR_RIDER, TWELVE_KM)
        self.assertEqual(self.dispatch('grocery_cart', self.cart(store=NOPIN)), ('offered', f'{FAR_RIDER} none'))

    # --- rider capacity ---
    def test_one_tonne_order_is_never_offered_to_a_20_kg_bike_rider(self):
        self.rider(NEAR_RIDER, ONE_KM, capacity=20)
        self.assertEqual(self.dispatch('grocery_cart', self.cart(weight=1000)), ('stuck', ''))

    def test_heavy_order_goes_to_a_rider_whose_vehicle_can_carry_it(self):
        self.rider(NEAR_RIDER, ONE_KM, capacity=20)
        self.rider(TRUCK, ONE_KM, capacity=1200)
        self.assertEqual(self.dispatch('grocery_cart', self.cart(weight=1000)), ('offered', f'{TRUCK} 1.0'))

    def test_light_order_still_reaches_the_bike_rider(self):
        self.rider(NEAR_RIDER, ONE_KM, capacity=20)
        self.assertEqual(self.dispatch('grocery_cart', self.cart(weight=20)), ('offered', f'{NEAR_RIDER} 1.0'))

    def test_food_dispatch_is_unchanged(self):
        self.rider(NEAR_RIDER, ONE_KM, capacity=1)
        order = self.sql(f"INSERT INTO orders(restaurant_id, city_id) VALUES ('{RESTAURANT}', '{RYK}') RETURNING id;").splitlines()[0]
        self.assertEqual(self.dispatch('food', order), ('offered', f'{NEAR_RIDER} 1.0'))

    # --- other-city quotes ---
    def test_route_without_a_linked_city_no_longer_prices_every_other_city(self):
        self.route()
        q = self.quote(NATION)
        self.assertEqual((q['mode'], q['fee']), ('courier', 250))

    def test_small_parcel_goes_by_courier_even_when_a_vehicle_route_is_linked(self):
        self.route(to_city=f"'{KHI}'")
        q = self.quote(NATION, weight=5)
        self.assertEqual((q['mode'], q['fee']), ('courier', 250))

    def test_heavy_load_uses_the_route_linked_to_the_destination_city(self):
        self.route(to_city=f"'{KHI}'")
        q = self.quote(NATION, weight=200)
        self.assertEqual((q['mode'], q['fee'], q['vehicle_code'], q['needs_quote']), ('intercity', 1200 + 200 * 1.5, 'pickup', False))

    def test_heavy_parcel_without_a_route_needs_a_staff_quote_not_the_city_flat_fee(self):
        self.route()
        q = self.quote(NATION, weight=40)
        self.assertEqual((q['mode'], q['fee'], q['needs_quote']), ('courier', 0, True))

    def test_route_vehicle_too_small_for_the_load_needs_a_staff_quote(self):
        self.route(to_city=f"'{KHI}'")
        q = self.quote(NATION, weight=900)
        self.assertEqual((q['mode'], q['needs_quote']), ('courier', True))

    def test_local_backup_fee_still_applies_when_no_local_rate_card_exists(self):
        self.sql("UPDATE delivery_rate_cards SET is_active = false WHERE mode = 'rider';")
        q = json.loads(self.sql(f"SELECT shop_delivery_quote('{LOCAL}', '{RYK}', {ONE_KM[0]}, {ONE_KM[1]}, 1, 5000);"))
        self.assertEqual((q['mode'], q['fee']), ('rider', 100))


if __name__ == '__main__':
    unittest.main()
