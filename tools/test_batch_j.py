"""Batch J (20 Dec 2026): two plans, Free and Pro. Shane (8:29 PM): Pro is CAD 12.99 a month, no trial (Free is the trial).

    SERVICE_DIR=<unpacked service code> python3 -m unittest discover -s tools -p "test_*.py"

The app's side is checked in app/tests/unit.test.js ("batch J"). Here: the plan settings live in app/config.json only
(payments off, the one Pro price, Free's limits); the Stripe price and product ids are not in the app (they belong to the
billing functions' own setting, never the browser); and the daily service, which reads the same config.json, still reads
it as before (the new keys change nothing it sends; sending stays off).
"""
import json
import os
import re
import sys
import unittest

TOOLS = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(TOOLS)
APP = os.path.join(ROOT, "app")
CONFIG = os.path.join(APP, "config.json")
SERVICE = os.environ.get("SERVICE_DIR") or os.path.join(ROOT, "service")
HAS_SERVICE = os.path.isfile(os.path.join(SERVICE, "bidscaffold", "settings.py"))


def app_config():
    with open(CONFIG, encoding="utf-8") as fh:
        return json.load(fh)


def app_files():
    for d, dirs, files in os.walk(APP):
        rel = os.path.relpath(d, APP)
        if rel.split(os.sep)[0] in ("tests", "data"):
            continue
        for f in files:
            yield os.path.join(d, f)


class ThePlanSettings(unittest.TestCase):
    def test_settings(self):
        c = app_config()
        self.assertEqual(c["payments"], "off", "payments stay off until Shane says so")
        self.assertEqual(c["pro_price"], {"amount": 12.99, "currency": "CAD", "interval": "month"})
        self.assertEqual(c["free_limits"], {"award_history_months": 12, "bid_suggestions_per_month": 3})
        self.assertIs(c["ai_enabled"], False)

    def test_price_written_once(self):
        hits = [os.path.relpath(p, ROOT) for p in app_files()
                if re.search(rb"12\.99", open(p, "rb").read())]
        self.assertEqual(hits, [os.path.join("app", "config.json")], "the Pro price is written only in app/config.json")

    def test_no_stripe_ids_or_keys_in_the_app(self):
        bad = re.compile(rb"price_1|prod_[A-Za-z0-9]{6}|[sr]k_(test|live)_|whsec_|pk_(test|live)_")
        hits = [os.path.relpath(p, ROOT) for p in app_files() if bad.search(open(p, "rb").read())]
        self.assertEqual(hits, [], "Stripe ids and keys never go in the browser app")


@unittest.skipUnless(HAS_SERVICE, "set SERVICE_DIR to the unpacked service code")
class TheServiceStillReadsIt(unittest.TestCase):
    def test_service_reads_config_as_before(self):
        if SERVICE not in sys.path:
            sys.path.insert(0, SERVICE)
        from bidscaffold.settings import load
        s = load({"BIDLY_APP_CONFIG": CONFIG, "SITE_URL": "https://bidly.guru",
                  "RELAY_PUBLIC_URL": "https://script.google.com/macros/s/EXAMPLE/exec"})
        self.assertEqual(s.email_operator_line(), "early" "burd Corp, Vancouver, BC V6B 1C5, Canada")
        self.assertFalse(s.send_enabled, "alert emails stay off")


if __name__ == "__main__":
    unittest.main()
