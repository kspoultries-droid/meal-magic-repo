"""Execute the applied approval migration on disposable PostgreSQL, never Cloud."""
import importlib.util
import sys
from pathlib import Path
import unittest
sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location('selected_rules', Path(__file__).with_name('securitySelectedAccess.test.py'))
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)
USER, OTHER, CITY, OTHER_CITY = base.USER, base.OTHER, base.CITY, base.OTHER_CITY

class ShopApproval(unittest.TestCase):
    cleanup = classmethod(base.SelectedAccess.cleanup.__func__)
    sql = classmethod(base.SelectedAccess.sql.__func__)
    as_user = base.SelectedAccess.as_user

    @classmethod
    def setUpClass(cls):
        base.SelectedAccess.setUpClass.__func__(cls)
        cls.sql("""
          CREATE TYPE partner_type AS ENUM('grocery','wholesale');
          ALTER TABLE grocery_stores ADD name text, ADD store_type text DEFAULT 'retail';
          CREATE TABLE partner_applications(user_id uuid,status text,applicant_type partner_type,business_name text,city_id uuid);
          CREATE TABLE staff_audit_log(actor_id uuid,action text,entity_type text,entity_id text,city_id uuid,details jsonb);
          CREATE TABLE grocery_products(id uuid,store_id uuid,is_available boolean);
          ALTER TABLE grocery_cart_orders ADD store_id uuid;
          CREATE TABLE grocery_list_orders(id uuid,store_id uuid);
          GRANT ALL ON grocery_list_orders TO authenticated;
          ALTER TABLE grocery_stores ENABLE ROW LEVEL SECURITY;
          ALTER TABLE grocery_products ENABLE ROW LEVEL SECURITY;
          CREATE POLICY "Anyone can view all grocery stores" ON grocery_stores FOR SELECT USING(true);
          CREATE POLICY "Owners manage own grocery stores" ON grocery_stores FOR ALL TO authenticated USING(auth.uid()=owner_id) WITH CHECK(auth.uid()=owner_id);
          CREATE POLICY "Admins manage all grocery stores" ON grocery_stores FOR ALL TO authenticated USING(has_role(auth.uid(),'admin')) WITH CHECK(has_role(auth.uid(),'admin'));
          CREATE POLICY "Anyone can view available grocery products" ON grocery_products FOR SELECT USING(is_available);
          GRANT SELECT ON grocery_products TO anon,authenticated;
          CREATE FUNCTION create_shop_order(_store_id uuid,_city_id uuid,_delivery_address text,_notes text,_items jsonb,_delivery_lat double precision,_delivery_lng double precision,_receiver_name text,_receiver_phone text,_is_gift boolean,_voucher_code text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
          DECLARE s grocery_stores%ROWTYPE; BEGIN
          SELECT * INTO s FROM public.grocery_stores WHERE grocery_stores.id=_store_id AND is_active;
          IF s.id IS NULL THEN RAISE EXCEPTION 'Shop is closed'; END IF;
          INSERT INTO grocery_cart_orders(id,store_id) VALUES(_store_id,_store_id); RETURN _store_id; END $$;
        """)
        cls.sql((Path(__file__).resolve().parents[2]/'drizzle/migrations/0117_separate_shop_approval_from_daily_availability.sql').read_text())
        cls.sql("""
          ALTER TABLE grocery_stores ADD opening_time text, ADD closing_time text;
          CREATE FUNCTION get_top_selling_grocery_products(_limit integer) RETURNS SETOF uuid LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$
          SELECT p.id FROM grocery_products p JOIN grocery_stores st ON st.id=p.store_id
          WHERE p.is_available IS DISTINCT FROM false LIMIT _limit $$;
          CREATE FUNCTION sync_shop_open_state() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
          BEGIN UPDATE grocery_stores SET is_active=true WHERE id IN (SELECT id
          FROM public.grocery_stores
     WHERE opening_time IS NOT NULL AND closing_time IS NOT NULL); RETURN 1; END $$;
        """)
        cls.sql((Path(__file__).resolve().parents[2]/'drizzle/migrations/0118_apply_shop_approval_to_public_bestsellers_and_hours.sql').read_text())

    def setUp(self):
        self.sql(f"""TRUNCATE grocery_stores,grocery_products,grocery_cart_orders,grocery_list_orders,staff_audit_log,user_roles,staff_scopes;
        INSERT INTO user_roles VALUES('{OTHER}','admin');
        INSERT INTO grocery_stores(id,owner_id,city_id,is_active) VALUES('{USER}','{USER}','{CITY}',true),('{OTHER}','{OTHER}','{OTHER_CITY}',true);
        INSERT INTO grocery_products VALUES('{USER}','{USER}',true);
        """)

    def test_owner_daily_open_close_preserved(self):
        self.as_user(f"UPDATE grocery_stores SET is_active=false WHERE id='{USER}'")
        self.as_user(f"UPDATE grocery_stores SET is_active=true WHERE id='{USER}'")
        self.assertEqual(self.sql(f"SELECT is_active FROM grocery_stores WHERE id='{USER}'").stdout.strip(),'t')

    def test_owner_cannot_self_approve_or_register(self):
        self.sql(f"UPDATE grocery_stores SET is_approved=false WHERE id='{USER}'")
        for stmt in (f"UPDATE grocery_stores SET is_approved=true,is_active=true WHERE id='{USER}'",f"INSERT INTO grocery_stores(id,owner_id,is_active) VALUES('{CITY}','{USER}',true)"):
            self.assertNotEqual(self.as_user(stmt,check=False).returncode,0)

    def test_unapproved_owner_cannot_open_but_can_edit_and_read(self):
        self.sql(f"UPDATE grocery_stores SET is_approved=false WHERE id='{USER}'")
        self.assertNotEqual(self.as_user(f"UPDATE grocery_stores SET is_active=true WHERE id='{USER}'",check=False).returncode,0)
        self.as_user(f"UPDATE grocery_stores SET delivery_time='30 min' WHERE id='{USER}'")
        self.assertIn('30 min',self.as_user(f"SELECT delivery_time FROM grocery_stores WHERE id='{USER}'").stdout)

    def test_unapproved_store_and_products_hidden_publicly(self):
        self.sql(f"UPDATE grocery_stores SET is_approved=false WHERE id='{USER}'")
        for role in ('anon','authenticated'):
            self.assertIn('\n0\n',self.as_user(f"SELECT count(*) FROM grocery_stores WHERE id='{USER}'",uid=OTHER_CITY,role=role).stdout)
            self.assertIn('\n0\n',self.as_user('SELECT count(*) FROM grocery_products',uid=OTHER_CITY,role=role).stdout)

    def test_closed_approved_shop_remains_visible(self):
        self.sql(f"UPDATE grocery_stores SET is_active=false WHERE id='{USER}'")
        self.assertIn('\n1\n',self.as_user(f"SELECT count(*) FROM grocery_stores WHERE id='{USER}'",role='anon').stdout)

    def test_bestsellers_and_hours_cannot_republish_unapproved_shop(self):
        self.sql(f"UPDATE grocery_stores SET is_approved=false,opening_time='00:00',closing_time='23:59' WHERE id='{USER}'")
        self.assertIn('\n0\n',self.as_user('SELECT count(*) FROM get_top_selling_grocery_products(12)',role='anon').stdout)
        self.as_user('SELECT sync_shop_open_state()')
        self.assertEqual(self.sql(f"SELECT is_active FROM grocery_stores WHERE id='{USER}'").stdout.strip(),'f')

    def test_both_order_paths_reject_unapproved_closed_and_subscription_paused(self):
        for change in ('is_approved=false','is_active=false',"subscription_status='paused'"):
            self.sql(f"UPDATE grocery_stores SET is_approved=true,is_active=true,subscription_status='active' WHERE id='{USER}'; UPDATE grocery_stores SET {change} WHERE id='{USER}'")
            for table in ('grocery_cart_orders','grocery_list_orders'):
                result=self.sql(f"INSERT INTO {table}(id,store_id) VALUES('{USER}','{USER}')",check=False)
                self.assertNotEqual(result.returncode,0)
                self.assertIn('not approved for new orders',result.stderr)
            result=self.as_user(f"SELECT create_shop_order('{USER}',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,false,NULL)",check=False)
            self.assertNotEqual(result.returncode,0)
        self.assertEqual(self.sql('SELECT count(*) FROM grocery_cart_orders').stdout.strip(),'0')

    def test_reasoned_approval_audited_and_does_not_reopen(self):
        self.as_user(f"SELECT set_shop_approval('{USER}',false,'verification needed')",uid=OTHER)
        self.as_user(f"SELECT set_shop_approval('{USER}',true,'documents reviewed')",uid=OTHER)
        self.assertEqual(self.sql(f"SELECT is_approved||':'||is_active FROM grocery_stores WHERE id='{USER}'").stdout.strip(),'true:false')
        self.assertEqual(self.sql('SELECT count(*) FROM staff_audit_log').stdout.strip(),'2')

    def test_decision_requires_permission_scope_and_reason(self):
        self.assertNotEqual(self.as_user(f"SELECT set_shop_approval('{USER}',true,'fake approval')",check=False).returncode,0)
        self.assertNotEqual(self.as_user(f"SELECT set_shop_approval('{USER}',false,'x')",uid=OTHER,check=False).returncode,0)
        self.sql(f"INSERT INTO user_roles VALUES('{USER}','partner_manager'); INSERT INTO staff_scopes VALUES('{USER}','{CITY}')")
        self.as_user(f"SELECT set_shop_approval('{USER}',false,'documents missing')")
        self.assertNotEqual(self.as_user(f"SELECT set_shop_approval('{OTHER}',false,'outside my city')",check=False).returncode,0)

    def test_approved_checkout_and_list_insert_work(self):
        self.as_user(f"SELECT create_shop_order('{USER}',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,false,NULL)")
        self.as_user(f"INSERT INTO grocery_list_orders(id,store_id) VALUES('{USER}','{USER}')")
        self.assertEqual(self.sql('SELECT count(*) FROM grocery_cart_orders').stdout.strip(),'1')
        self.assertEqual(self.sql('SELECT count(*) FROM grocery_list_orders').stdout.strip(),'1')

if __name__=='__main__': unittest.main(verbosity=2)
