"""Disposable regression of Bazar weight, night intake and ready-only dispatch; no Cloud writes."""
import json
import unittest
from pathlib import Path
from test_shop_distance_guard_postgres import ShopDistanceGuard, LOCAL, NATION, RETAIL, RYK, SHOP
ROOT = Path(__file__).resolve().parents[1]
PRODUCT = '00000000-0000-0000-0000-0000000000b1'
class BazarNightOrders(ShopDistanceGuard):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.sql("""
        CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
        CREATE SCHEMA auth;
        CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '00000000-0000-0000-0000-0000000000c1'::uuid $$;
        CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql AS $$ SELECT '{"email":"qa@example.test"}'::jsonb $$;
        CREATE TABLE auth.users(id uuid,email_confirmed_at timestamptz);
        INSERT INTO auth.users VALUES (auth.uid(),now());
        ALTER TABLE grocery_stores ADD name text DEFAULT 'Test shop', ADD is_approved boolean DEFAULT true, ADD subscription_status text DEFAULT 'active', ADD opening_time text DEFAULT '09:00', ADD closing_time text DEFAULT '21:00', ADD advance_percent numeric DEFAULT 0, ADD minimum_order numeric DEFAULT 0;
        CREATE TABLE grocery_products(id uuid PRIMARY KEY,store_id uuid,name text,unit text,weight text,weight_kg numeric DEFAULT 0.5,is_available boolean DEFAULT true,min_order_qty integer DEFAULT 1,wholesale_price numeric,discount_price numeric,price numeric DEFAULT 100,variants jsonb DEFAULT '[]',stock_qty integer DEFAULT 10,is_weight_based boolean DEFAULT false);
        CREATE TABLE vouchers(id uuid,code text,scope text,is_active boolean,valid_from timestamptz,valid_until timestamptz,usage_limit integer,used_count integer,min_order numeric,discount_type text,discount_value numeric,max_discount numeric);
        CREATE TABLE grocery_cart_orders(id uuid DEFAULT gen_random_uuid(),store_id uuid,customer_id uuid,items jsonb,total_amount numeric,delivery_address text,delivery_lat double precision,delivery_lng double precision,notes text,payment_method text,status text,is_gift boolean,receiver_name text,receiver_phone text,city_id uuid,delivery_method text,delivery_fee numeric,shipping_cost numeric,customer_delivery_fee numeric,delivery_fee_payer text,delivery_policy_snapshot jsonb,delivery_mode_calc text,vehicle_type_id uuid,billable_weight_kg numeric,distance_km numeric,fee_breakdown jsonb,discount_amount numeric,voucher_code text,inventory_managed boolean,accepted_at timestamptz);
        CREATE FUNCTION shop_order_is_open(_opens time,_closes time) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT CASE WHEN _opens IS NULL OR _closes IS NULL OR _opens=_closes THEN true WHEN _opens<_closes THEN (now() AT TIME ZONE 'Asia/Karachi')::time>=_opens AND (now() AT TIME ZONE 'Asia/Karachi')::time<_closes ELSE (now() AT TIME ZONE 'Asia/Karachi')::time>=_opens OR (now() AT TIME ZONE 'Asia/Karachi')::time<_closes END $$;
        INSERT INTO delivery_rate_cards(mode,label,base_fee,per_km,free_km,min_fee,max_weight_kg,sort_order) VALUES ('loader','truck',3000,90,0,3000,2000,3);
        """)
        cls.sql("INSERT INTO vehicle_types(code,name,capacity_kg) VALUES ('truck','Truck',2000),('bike','Bike',15);")
        cls.sql((ROOT/'tools/sql/bazar_checkout_baseline.sql').read_text())
        cls.sql(f"INSERT INTO grocery_products(id,store_id,name,unit) VALUES ('{PRODUCT}','{LOCAL}','Sarya Grade 60 (1 Ton)','ton');")
        cls.sql((ROOT/'docs/pending-sql/bazar_weight_and_night_orders.sql').read_text())
        cls.sql("""
        ALTER TABLE grocery_cart_orders ADD delivery_stage text;
        CREATE TABLE orders(id uuid,restaurant_id uuid,city_id uuid,delivery_lat double precision,delivery_lng double precision,status text,delivery_mode_calc text,ready_at timestamptz,accepted_at timestamptz,created_at timestamptz,prep_minutes integer);
        CREATE TABLE delivery_offers(order_id uuid,order_kind text,manual boolean,status text);
        CREATE TABLE grocery_order_items(order_id uuid,approval_status text);
        CREATE TABLE grocery_list_orders(id uuid,store_id uuid,status text,total_amount numeric);
        CREATE TRIGGER list_approval BEFORE INSERT ON grocery_list_orders FOR EACH ROW EXECUTE FUNCTION guard_new_shop_order_approval();
        """)
        cls.sql((ROOT/'tools/sql/bazar_dispatch_baseline.sql').read_text())
        cls.backfilled = cls.sql(f"SELECT weight_kg FROM grocery_products WHERE id='{PRODUCT}';")
        cls.sql('CREATE TRIGGER approval BEFORE INSERT ON grocery_cart_orders FOR EACH ROW EXECUTE FUNCTION guard_new_shop_order_approval();')
    def setUp(self):
        super().setUp()
        self.sql(f"UPDATE grocery_products SET weight_kg=1000 WHERE id='{PRODUCT}';")
        self.sql("UPDATE grocery_stores SET is_active=true,is_approved=true,subscription_status='active',opening_time='00:00',closing_time='00:00'; DELETE FROM grocery_cart_orders;")
    def checkout(self, store=LOCAL):
        return self.sql(f"SELECT create_shop_order('{store}','{RYK}','Test destination',NULL,'[{{\"id\":\"{PRODUCT}\",\"quantity\":1}}]',{SHOP[0]+0.02},{SHOP[1]});")
    def test_explicit_mass_units_and_unknown_bags(self):
        for text, weight in [('1 Ton',1000),('3 tonnes',3000),('30 maund',1200),('2 من',80),('1 ٹن',1000),('50kg bag',50)]:
            self.assertEqual(float(self.sql(f"SELECT parse_weight_kg('{text}');")),weight)
        self.assertEqual(self.sql("SELECT parse_weight_kg('1 bag') IS NULL AND parse_weight_kg('1 بوری') IS NULL;"),'t')
    def test_default_product_weight_backfilled_to_a_tonne(self):
        self.assertEqual(float(self.backfilled),1000)
    def test_closed_bazar_can_quote_and_create_pending_heavy_order(self):
        self.sql(f"UPDATE grocery_stores SET is_active=false WHERE id='{LOCAL}';")
        self.assertEqual(self.quote(LOCAL,(SHOP[0]+0.02,SHOP[1]),weight=1000)['mode'],'loader')
        self.checkout()
        self.assertEqual(self.sql("SELECT status||':'||billable_weight_kg||':'||delivery_mode_calc FROM grocery_cart_orders;"),'pending:1000:loader')
        self.assertEqual(self.sql("SELECT fee_breakdown->'processing'->>'open_now' FROM grocery_cart_orders;"),'false')
    def test_creation_rechecks_default_weight_server_side(self):
        self.sql(f"UPDATE grocery_products SET weight_kg=0.5 WHERE id='{PRODUCT}';")
        self.checkout()
        self.assertEqual(float(self.sql('SELECT billable_weight_kg FROM grocery_cart_orders;')),1000)
        self.sql(f"UPDATE grocery_products SET weight_kg=1000 WHERE id='{PRODUCT}';")
    def test_unapproved_or_paused_bazar_is_still_refused(self):
        for field in ('is_approved=false',"subscription_status='paused'"):
            self.sql(f"UPDATE grocery_stores SET {field} WHERE id='{LOCAL}';")
            with self.assertRaisesRegex(AssertionError,'not approved'): self.checkout()
            with self.assertRaisesRegex(AssertionError,'not approved'): self.quote(LOCAL,(SHOP[0]+0.02,SHOP[1]))
            self.sql(f"UPDATE grocery_stores SET is_approved=true,subscription_status='active' WHERE id='{LOCAL}';")
    def test_closed_grocery_quote_remains_blocked(self):
        self.sql(f"UPDATE grocery_stores SET is_active=false WHERE id='{RETAIL}';")
        with self.assertRaisesRegex(AssertionError,'Shop is closed'): self.quote(RETAIL,SHOP)
    def test_closed_nationwide_shop_still_returns_courier_quote(self):
        self.sql(f"UPDATE grocery_stores SET is_active=false WHERE id='{NATION}';")
        from test_shop_distance_guard_postgres import THEHRI
        self.assertEqual(self.quote(NATION,THEHRI)['mode'],'courier')
    def test_pending_accepted_packing_never_dispatch_but_ready_does(self):
        self.checkout()
        for status in ['pending','confirmed','picking','packed','ready_for_pickup']:
            self.sql(f"UPDATE grocery_cart_orders SET status='{status}';")
            self.assertEqual(self.sql("SELECT delivery_dispatch_ready('grocery_cart',id) FROM grocery_cart_orders;"), 't' if status=='ready_for_pickup' else 'f')
        self.sql("UPDATE grocery_cart_orders SET delivery_method='courier';")
        self.assertEqual(self.sql("SELECT delivery_dispatch_ready('grocery_cart',id) FROM grocery_cart_orders;"),'f')
    def test_ration_list_does_not_inherit_24h_cart_exemption(self):
        self.sql(f"UPDATE grocery_stores SET is_active=false WHERE id='{LOCAL}';")
        with self.assertRaisesRegex(AssertionError,'Shop is closed'):
            self.sql(f"INSERT INTO grocery_list_orders(id,store_id,status,total_amount) VALUES(gen_random_uuid(),'{LOCAL}','pending',NULL);")
    def test_snapshot_handles_overnight_and_missing_hours(self):
        self.assertEqual(self.sql("SELECT shop_processing_snapshot(false,NULL,NULL)->>'open_now';"),'false')
        self.assertEqual(self.sql("SELECT shop_processing_snapshot(true,'00:00','00:00')->>'open_now';"),'true')
        self.assertEqual(self.sql("SELECT shop_processing_snapshot(false,'00:00','00:00')->>'next_open_at' IS NULL;"),'t')
if __name__=='__main__': unittest.main()
