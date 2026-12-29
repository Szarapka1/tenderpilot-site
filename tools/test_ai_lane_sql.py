"""supabase/004_ai_lane.sql on a throwaway Postgres (28 Dec 2026): the lane key comes in as a request header with a one-time
ticket, only service_role reads it back, and the sign of life writes one row. Vault is a stand-in with the same two functions
and view. Skipped where there is no Postgres server to start."""
import glob
import json
import os
import shutil
import subprocess
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BIN = (sorted(glob.glob("/usr/lib/postgresql/*/bin")) or [""])[-1]
KEY = "sentinel-lane-key-7f3a9c"
SETUP = """
create role anon nologin; create role authenticated nologin; create role service_role nologin;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
create schema vault;
create table vault.secrets (id uuid primary key default gen_random_uuid(), name text unique, secret text);
create view vault.decrypted_secrets as select id, name, secret as decrypted_secret from vault.secrets;
create function vault.create_secret(new_secret text, new_name text default null, new_description text default '', new_key_id uuid default null) returns uuid
  language sql as $$ insert into vault.secrets (name, secret) values (new_name, new_secret) returning id $$;
create function vault.update_secret(secret_id uuid, new_secret text default null, new_name text default null, new_description text default null, new_key_id uuid default null) returns void
  language sql as $$ update vault.secrets set secret = coalesce(new_secret, secret) where id = secret_id $$;
"""


@unittest.skipUnless(BIN and shutil.which("runuser") and hasattr(os, "geteuid") and os.geteuid() == 0, "no Postgres server to start here")
class LaneSql(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.d = tempfile.mkdtemp(prefix="bidly-pg-")
        shutil.chown(cls.d, "postgres")
        cls.pg("initdb", "-D", cls.d + "/data", "-A", "trust", "-U", "postgres")
        cls.pg("pg_ctl", "-D", cls.d + "/data", "-w", "-l", cls.d + "/log", "-o", "-c listen_addresses='' -k " + cls.d, "start")
        cls.sql(SETUP)
        with open(os.path.join(ROOT, "supabase", "004_ai_lane.sql"), encoding="utf-8") as fh:
            text = fh.read()
        cls.sql(text)
        cls.sql(text)                                          # safe to run again

    @classmethod
    def tearDownClass(cls):
        cls.pg("pg_ctl", "-D", cls.d + "/data", "-m", "immediate", "stop")
        shutil.rmtree(cls.d, ignore_errors=True)

    @classmethod
    def pg(cls, tool, *args):
        subprocess.run(["runuser", "-u", "postgres", "--", os.path.join(BIN, tool), *args], check=True, capture_output=True, cwd="/")

    @classmethod
    def sql(cls, text, role=None, headers=None, ok=True):
        head = "".join(["set role %s;\n" % role if role else "",
                        "set request.headers = $h$%s$h$;\n" % json.dumps(headers) if headers is not None else ""])
        p = subprocess.run([os.path.join(BIN, "psql"), "-h", cls.d, "-U", "postgres", "-qAtX", "-v", "ON_ERROR_STOP=1"], input=head + text, capture_output=True, text=True)
        if ok and p.returncode:
            raise AssertionError(p.stderr)
        return p.stdout.strip() if ok else (p.returncode, p.stdout + p.stderr)

    def store(self, headers, role="anon", ok=True):
        return self.sql("select public.bidly_store_lane();", role, headers, ok)

    def test_kept_with_a_ticket_and_read_by_service_role_only(self):
        t = self.sql("select public.bidly_lane_ticket();")
        self.assertRegex(t, r"^[0-9a-f]{64}$")
        out = self.store({"x-setup-ticket": t, "x-lane-key": KEY, "x-lane-account": "Owner@Example.test", "x-lane-accounts": "owner@example.test, tester@example.test"})
        self.assertEqual(json.loads(out), {"ok": True, "kept": ["bidly_lane_key", "bidly_lane_account", "bidly_lane_accounts"]})
        got = json.loads(self.sql("select public.bidly_lane_get();", "service_role"))
        self.assertEqual(got, {"key": KEY, "account": "owner@example.test", "accounts": "owner@example.test, tester@example.test"})
        for role in ("anon", "authenticated"):
            rc, err = self.sql("select public.bidly_lane_get();", role, ok=False)
            self.assertTrue(rc and "permission denied" in err, err)
        rc, err = self.store({"x-setup-ticket": t, "x-lane-key": "another-key-altogether"}, ok=False)
        self.assertTrue(rc and "no valid ticket" in err, "a ticket works once")
        t = self.sql("select public.bidly_lane_ticket();")      # a new key later: only what is sent changes
        self.store({"x-setup-ticket": t, "x-lane-key": KEY + "-new"})
        got = json.loads(self.sql("select public.bidly_lane_get();", "service_role"))
        self.assertEqual((got["key"], got["account"]), (KEY + "-new", "owner@example.test"))
        self.assertEqual(self.sql("select count(*) from vault.secrets;"), "3")

    def test_no_ticket_old_ticket_or_odd_value_keeps_nothing_and_never_says_the_value(self):
        for h in ({}, {"x-lane-key": KEY}, {"x-setup-ticket": "", "x-lane-key": KEY}, {"x-setup-ticket": "0" * 64, "x-lane-key": KEY}, None):
            rc, err = self.store(h, ok=False)
            self.assertTrue(rc and "no valid ticket" in err, err)
        t = self.sql("select public.bidly_lane_ticket();")
        self.sql("update private.lane_ticket set expires = now() - interval '1 second';")
        self.assertTrue(self.store({"x-setup-ticket": t, "x-lane-key": KEY}, ok=False)[0])
        t = self.sql("select public.bidly_lane_ticket();")
        for h in ({"x-lane-key": "short"}, {"x-lane-account": "a@b.c, d@e.f"}, {"x-lane-accounts": "not an address"}, {}):
            rc, err = self.store(dict(h, **{"x-setup-ticket": t}), ok=False)
            self.assertTrue(rc)
            self.assertFalse([v for v in h.values() if v in err], err)

    def test_only_the_owner_makes_a_ticket_and_the_tables_are_closed(self):
        for role in ("anon", "authenticated", "service_role"):
            self.assertIn("permission denied", self.sql("select public.bidly_lane_ticket();", role, ok=False)[1])
        for role in ("anon", "authenticated"):
            self.assertIn("permission denied", self.sql("select * from private.lane_ticket;", role, ok=False)[1])
        self.assertIn("permission denied", self.store({}, role="authenticated", ok=False)[1])

    def test_the_sign_of_life_is_one_row_written_at_most_every_half_hour(self):
        a = self.sql("select public.bidly_alive();", "anon")
        self.assertEqual(self.sql("select public.bidly_alive();", "anon"), a)
        self.sql("update private.heartbeat set at = now() - interval '1 hour';")
        self.sql("select public.bidly_alive();", "anon")
        self.assertEqual(self.sql("select count(*), bool_and(at > now() - interval '1 minute') from private.heartbeat;"), "1|t")


if __name__ == "__main__":
    unittest.main()
