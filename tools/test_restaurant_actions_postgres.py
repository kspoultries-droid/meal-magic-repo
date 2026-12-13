"""Applied kitchen/pickup SQL in disposable PostgreSQL; never uses Cloud credentials."""
import os
from pathlib import Path
import pwd
import shutil
import subprocess
import tempfile
import unittest
ROOT=Path(__file__).resolve().parents[1]
OWNER='00000000-0000-0000-0000-000000000001'
RIDER='00000000-0000-0000-0000-000000000002'
OID='00000000-0000-0000-0000-000000000003'
REST='00000000-0000-0000-0000-000000000004'

def function_sql(path,name,end='$$;'):
    text=(ROOT/path).read_text()
    start=text.index('CREATE OR REPLACE FUNCTION public.'+name+'(')
    stop=text.index(end,start)+len(end)
    return text[start:stop]

class RestaurantActions(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.root=Path(tempfile.mkdtemp(prefix='kitchen-pg-',dir='/tmp'))
  cls.user='nobody' if os.getuid()==0 else pwd.getpwuid(os.getuid()).pw_name
  cls.prefix=['runuser','-u',cls.user,'--'] if os.getuid()==0 else []
  if os.getuid()==0:
   a=pwd.getpwnam(cls.user);os.chown(cls.root,a.pw_uid,a.pw_gid)
  cls.data=cls.root/'data';cls.started=False;cls.addClassCleanup(cls.cleanup)
  subprocess.run(cls.prefix+['initdb','-D',str(cls.data),'-A','trust','-U',cls.user],check=True,stdout=subprocess.DEVNULL)
  subprocess.run(cls.prefix+['pg_ctl','-D',str(cls.data),'-l',str(cls.root/'server.log'),'-o',f"-k {cls.root} -p 55442 -c listen_addresses=''",'-w','start'],check=True,stdout=subprocess.DEVNULL);cls.started=True
  cls.sql(FIXTURE)
  cls.sql(function_sql('supabase/migrations/20260725091542_c9a4c172-addc-4f4c-b5e4-cf3f7a7e28af.sql','prevent_order_status_regression'))
  cls.sql(function_sql('drizzle/migrations/0020_rider_delivery_steps_and_cash_accounting.sql','guard_rider_delivery_lifecycle'))
  cls.sql(function_sql('drizzle/migrations/0025_rider_timing_and_pay_ledger_consistency.sql','stamp_order_lifecycle'))
  cls.sql(function_sql('drizzle/migrations/0115_custody_cancel_and_pickup_gps_override.sql','rider_delivery_action','$function$;'))
  cls.sql((ROOT/'drizzle/migrations/0131_restaurant_atomic_kitchen_and_physical_pickup.sql').read_text())
  cls.sql('''CREATE TRIGGER a_regression BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION prevent_order_status_regression();
    CREATE TRIGGER b_stamp BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION stamp_order_lifecycle();
    CREATE TRIGGER c_custody BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION guard_rider_delivery_lifecycle();
    CREATE FUNCTION test_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.status='preparing' AND current_setting('app.test_fail',true)='on' THEN RAISE EXCEPTION 'Injected second-stage failure'; END IF; RETURN NEW; END $$;
    CREATE TRIGGER d_failure BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION test_failure();''')
 @classmethod
 def cleanup(cls):
  if cls.started:subprocess.run(cls.prefix+['pg_ctl','-D',str(cls.data),'-m','immediate','-w','stop'],check=True,stdout=subprocess.DEVNULL)
  shutil.rmtree(cls.root)
 @classmethod
 def sql(cls,q,check=True):
  env={k:v for k,v in os.environ.items() if not k.startswith('PG')}
  r=subprocess.run(['psql','-q','-X','-h',str(cls.root),'-p','55442','-U',cls.user,'-d','postgres','-v','ON_ERROR_STOP=1','-At','-c',q],env=env,capture_output=True,text=True)
  if check and r.returncode:raise AssertionError(r.stderr)
  return r
 def setUp(self):
  self.sql(f"TRUNCATE orders,restaurants,order_events,grocery_cart_orders,grocery_list_orders; INSERT INTO restaurants VALUES('{REST}','{OWNER}','platform',28.42,70.3); INSERT INTO orders(id,restaurant_id,status,total_amount,delivery_fee,payment_method) VALUES('{OID}','{REST}','pending',350,80,'cod');")
 def owner(self,action='accept',expected='pending',uid=OWNER,extra='',check=True):
  return self.sql(f"SET app.test_uid='{uid}'; {extra} SELECT restaurant_order_action('{OID}','{action}','{expected}');",check)
 def rider(self,action='pickup',extra='',check=True):
  return self.sql(f"SET app.test_uid='{RIDER}'; SET app.test_role='rider'; {extra} SELECT rider_delivery_action('food','{OID}','{action}');",check)
 def setup_pickup(self,status='preparing',stage='arrived_pickup'):
  self.sql(f"ALTER TABLE orders DISABLE TRIGGER USER; UPDATE orders SET status='{status}',rider_id='{RIDER}',delivery_stage='{stage}'; ALTER TABLE orders ENABLE TRIGGER USER;")
 def test_accept_atomic_and_amounts_unchanged(self):
  self.owner();self.assertEqual(self.sql('SELECT status||\'|\'||total_amount||\'|\'||delivery_fee||\'|\'||payment_method FROM orders').stdout.strip(),'preparing|350|80|cod')
  self.assertEqual(self.sql('SELECT accepted_at IS NOT NULL FROM orders').stdout.strip(),'t')
 def test_second_stage_failure_rolls_back(self):
  r=self.owner(extra="SET app.test_fail='on';",check=False);self.assertIn('Injected second-stage failure',r.stderr)
  self.assertEqual(self.sql('SELECT status FROM orders').stdout.strip(),'pending')
 def test_duplicate_accept_is_idempotent(self):
  self.owner();r=self.owner();self.assertIn('"newly_accepted": false',r.stdout)
 def test_stale_action_never_reopens(self):
  self.owner();self.owner('ready','preparing');r=self.owner(check=False);self.assertIn('Order changed',r.stderr)
 def test_unauthorized_owner_denied(self):
  self.assertIn('Restaurant access required',self.owner(uid=RIDER,check=False).stderr)
 def test_suspended_owner_denied(self):
  self.assertIn('Restaurant access required',self.owner(extra="SET app.test_suspended='true';",check=False).stderr)
 def test_anonymous_rpc_denied(self):
  self.assertEqual(self.sql("SELECT has_function_privilege('anon','restaurant_order_action(uuid,text,text)','execute')").stdout.strip(),'f')
 def test_ready_stamps_without_assignment(self):
  self.owner();self.owner('ready','preparing');self.assertEqual(self.sql('SELECT status||\'|\'||(ready_at IS NOT NULL) FROM orders').stdout.strip(),'delivering|true')
 def test_platform_completion_denied(self):
  self.owner();self.owner('ready','preparing');self.assertIn('platform delivery',self.owner('complete','delivering',check=False).stderr)
 def test_self_completion_allowed(self):
  self.sql("UPDATE restaurants SET delivery_mode='self'");self.owner();self.owner('ready','preparing');self.owner('complete','delivering')
  self.assertEqual(self.sql('SELECT status FROM orders').stdout.strip(),'delivered')
 def test_assigned_completion_denied(self):
  self.sql("UPDATE restaurants SET delivery_mode='self'");self.setup_pickup('delivering');self.assertIn('Assigned rider',self.owner('complete','delivering',check=False).stderr)
 def test_cancel_before_custody(self):
  self.owner('cancel','pending');self.assertEqual(self.sql('SELECT status FROM orders').stdout.strip(),'cancelled')
 def test_cancel_custody_denied(self):
  self.setup_pickup();self.rider();self.assertIn('Order changed',self.owner('cancel','preparing',check=False).stderr)
 def test_preparing_physical_pickup_no_kitchen_tap(self):
  self.setup_pickup();self.rider();self.assertEqual(self.sql('SELECT status||\'|\'||delivery_stage||\'|\'||(picked_up_at IS NOT NULL)||\'|\'||(ready_at IS NOT NULL) FROM orders').stdout.strip(),'delivering|picked_up|true|true')
  self.assertEqual(self.sql('SELECT count(*) FROM order_events').stdout.strip(),'1');self.rider();self.assertEqual(self.sql('SELECT count(*) FROM order_events').stdout.strip(),'1')
 def test_confirmed_physical_pickup_preserves_steps(self):
  self.setup_pickup('confirmed');self.rider();self.assertEqual(self.sql('SELECT status FROM orders').stdout.strip(),'delivering')
 def test_unaccepted_food_pickup_denied(self):
  self.setup_pickup('pending');self.assertIn('ضروری',self.rider(check=False).stderr)
 def test_no_arrival_pickup_denied(self):
  self.setup_pickup(stage='assigned');self.assertIn('ضروری',self.rider(check=False).stderr)
 def test_unassigned_rider_pickup_denied(self):
  self.setup_pickup();self.sql(f"UPDATE orders SET rider_id='{OWNER}'");self.assertIn('آپ کا نہیں',self.rider(check=False).stderr)
 def test_grocery_unready_not_changed(self):
  self.sql(f"INSERT INTO grocery_cart_orders(id,status,rider_id,delivery_stage) VALUES('{OID}','preparing','{RIDER}','arrived_pickup')")
  r=self.sql(f"SET app.test_uid='{RIDER}';SET app.test_role='rider';SELECT rider_delivery_action('grocery_cart','{OID}','pickup');",False);self.assertIn('ضروری',r.stderr)
 def test_incorrect_cash_still_denied(self):
  self.setup_pickup();self.rider();self.sql("ALTER TABLE orders DISABLE TRIGGER USER;UPDATE orders SET delivery_stage='arrived_customer',arrived_customer_at=now();ALTER TABLE orders ENABLE TRIGGER USER;")
  r=self.sql(f"SET app.test_uid='{RIDER}';SET app.test_role='rider';SELECT rider_delivery_action('food','{OID}','deliver',NULL,NULL,349);",False);self.assertIn('350',r.stderr)

FIXTURE=f"""
CREATE ROLE anon;CREATE ROLE authenticated;CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('app.test_uid',true),'')::uuid $$;
CREATE FUNCTION has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT coalesce(current_setting('app.test_role',true),'')=$2 $$;
CREATE TABLE restaurants(id uuid,owner_id uuid,delivery_mode text,pickup_lat float8,pickup_lng float8);
CREATE FUNCTION owns_restaurant(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT EXISTS(SELECT 1 FROM restaurants WHERE id=$2 AND owner_id=$1) $$;
CREATE FUNCTION staff_enabled(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT $1 IS NOT NULL AND coalesce(current_setting('app.test_suspended',true),'false')<>'true' $$;
CREATE TABLE orders(id uuid PRIMARY KEY,restaurant_id uuid,status text,rider_id uuid,customer_id uuid,store_id uuid,total_amount numeric,delivery_fee numeric,payment_method text,delivery_stage text DEFAULT 'assigned',picked_up_at timestamptz,ready_at timestamptz,accepted_at timestamptz,delivered_at timestamptz,cancelled_at timestamptz,rider_arrived_at timestamptz,arrived_customer_at timestamptz,cash_received numeric,cash_received_at timestamptz,returned_at timestamptz,return_requested_at timestamptz,delivery_failure_reason text,delivery_lat float8,delivery_lng float8);
CREATE TABLE grocery_cart_orders(LIKE orders INCLUDING ALL);CREATE TABLE grocery_list_orders(LIKE orders INCLUDING ALL);
CREATE TABLE grocery_stores(id uuid,pickup_lat float8,pickup_lng float8);
CREATE TABLE order_events(order_id uuid,order_type text,event_type text,from_value text,to_value text,actor_id uuid,source text,note text);
CREATE FUNCTION delivery_dispatch_ready(text,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT EXISTS(SELECT 1 FROM grocery_cart_orders WHERE id=$2 AND status='ready_for_pickup') $$;
CREATE FUNCTION haversine_km(float8,float8,float8,float8) RETURNS float8 LANGUAGE sql AS $$ SELECT 0::float8 $$;
CREATE FUNCTION notify_user(uuid,text,text,text,text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN END $$;
"""
if __name__=='__main__':unittest.main(verbosity=2)
