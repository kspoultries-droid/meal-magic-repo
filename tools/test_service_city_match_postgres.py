"""Disposable PostgreSQL regression for which provider may take a service booking by city; never connects to Cloud.
Run with `nix shell nixpkgs#postgresql -c python3 tools/test_service_city_match_postgres.py`."""
import os
from pathlib import Path
import pwd
import shutil
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
SQL = Path(os.environ.get('SERVICE_CITY_SQL') or next((ROOT / 'drizzle/migrations').glob('*service_booking_open_city.sql')))
RYK, KHI, CAT = ('00000000-0000-0000-0000-00000000000' + n for n in '123')
U_RYK, U_KHI = ('00000000-0000-0000-0000-0000000000a' + n for n in '12')


class ServiceCityMatch(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.root = Path(tempfile.mkdtemp(prefix='service-city-pg-', dir='/tmp'))
        cls.user = 'nobody' if os.getuid() == 0 else pwd.getpwuid(os.getuid()).pw_name
        cls.prefix = ['runuser', '-u', cls.user, '--'] if os.getuid() == 0 else []
        if os.getuid() == 0:
            account = pwd.getpwnam(cls.user)
            os.chown(cls.root, account.pw_uid, account.pw_gid)
        cls.data = cls.root / 'data'
        cls.started = False
        cls.addClassCleanup(cls.cleanup)
        subprocess.run(cls.prefix + ['initdb', '-D', str(cls.data), '-A', 'trust', '-U', cls.user], check=True, stdout=subprocess.DEVNULL)
        subprocess.run(cls.prefix + ['pg_ctl', '-D', str(cls.data), '-l', str(cls.root / 'server.log'), '-o', f"-k {cls.root} -p 55451 -c listen_addresses=''", '-w', 'start'], check=True, stdout=subprocess.DEVNULL)
        cls.started = True
        cls.sql(f"""
          CREATE TABLE services(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), category_id uuid, provider_id uuid, is_active boolean DEFAULT true);
          CREATE TABLE service_providers(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, name text, rating numeric, city_id uuid, category_id uuid, is_active boolean DEFAULT true, is_available boolean DEFAULT true);
          CREATE TABLE service_bookings(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), service_id uuid, provider_id uuid, city_id uuid, status text DEFAULT 'pending');
          CREATE FUNCTION can_supervise_service(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
          CREATE FUNCTION service_provider_is_approved(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
          INSERT INTO service_providers(user_id, name, city_id, category_id) VALUES ('{U_RYK}', 'ryk', '{RYK}', '{CAT}'), ('{U_KHI}', 'khi', '{KHI}', '{CAT}');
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
        result = subprocess.run(['psql', '-X', '-h', str(cls.root), '-p', '55451', '-U', cls.user, '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-At', '-c', query], env=env, capture_output=True, text=True)
        if result.returncode:
            raise AssertionError(result.stderr)
        return result.stdout.strip()

    def booking(self, city):
        self.sql('TRUNCATE service_bookings, services;')
        service = self.sql(f"INSERT INTO services(category_id) VALUES ('{CAT}') RETURNING id;").splitlines()[0]
        return self.sql(f"INSERT INTO service_bookings(service_id, city_id) VALUES ('{service}', {city}) RETURNING id;").splitlines()[0]

    def can(self, user, booking):
        return self.sql(f"SELECT mechanic_can_access_booking('{user}', '{booking}');")

    def test_booking_without_a_city_is_open_to_the_category_providers(self):
        booking = self.booking('NULL')
        self.assertEqual(self.can(U_RYK, booking), 't')
        self.assertEqual(self.sql(f"SELECT string_agg(name, ',' ORDER BY name) FROM service_assignment_candidates('{booking}');"), 'khi,ryk')

    def test_booking_with_a_city_needs_a_provider_of_that_city(self):
        booking = self.booking(f"'{RYK}'")
        self.assertEqual(self.can(U_RYK, booking), 't')
        self.assertEqual(self.can(U_KHI, booking), 'f')
        self.assertEqual(self.sql(f"SELECT string_agg(name, ',') FROM service_assignment_candidates('{booking}');"), 'ryk')

    def test_another_category_or_an_unavailable_provider_is_refused(self):
        booking = self.booking('NULL')
        self.sql(f"UPDATE services SET category_id = '{KHI}';")
        self.assertEqual(self.can(U_RYK, booking), 'f')
        self.sql(f"UPDATE services SET category_id = '{CAT}'; UPDATE service_providers SET is_available = false WHERE user_id = '{U_RYK}';")
        self.assertEqual(self.can(U_RYK, booking), 'f')
        self.sql(f"UPDATE service_providers SET is_available = true WHERE user_id = '{U_RYK}';")


if __name__ == '__main__':
    unittest.main()
