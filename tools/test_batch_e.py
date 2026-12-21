"""Batch E (20 Dec 2026): the app and the service read the SAME setting for the contact address and the operator's
place (app/config.json "contact" and "address"). Run from the repository root with SERVICE_DIR set to the unpacked
service, like the other tools tests."""
import json
import os
import re
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SERVICE_DIR = os.environ.get("SERVICE_DIR", "")
CFG = os.path.join(ROOT, "app", "config.json")


@unittest.skipUnless(SERVICE_DIR and os.path.isdir(os.path.join(SERVICE_DIR, "bidscaffold")), "SERVICE_DIR not set")
class SameSetting(unittest.TestCase):
    def service_says(self, cwd, env=None):
        code = ("import json; from bidscaffold.settings import load; s = load(); "
                "print(json.dumps([s.email_operator_line(), s.contact_email, s.send_enabled]))")
        e = {k: v for k, v in os.environ.items() if k not in ("OPERATOR_PLACE", "CONTACT_EMAIL", "BIDSCAFFOLD_CONTACT_EMAIL", "SEND_ENABLED", "BIDLY_APP_CONFIG")}
        e.update(PYTHONPATH=SERVICE_DIR, **(env or {}))
        r = subprocess.run([sys.executable, "-c", code], cwd=cwd, env=e, capture_output=True, text=True, check=True)
        return json.loads(r.stdout)

    def test_the_daily_run_reads_the_apps_config(self):
        cfg = json.load(open(CFG, encoding="utf-8"))
        line, contact, sending = self.service_says(ROOT)   # the service runs in the repository root (service.yml)
        self.assertEqual(line, "earlyburd Corp, " + cfg["address"])
        self.assertEqual(contact, cfg["contact"])
        self.assertEqual(cfg["contact"], "info.earlyburd@gmail.com")
        self.assertFalse(sending)

    def test_the_apps_fallback_and_the_services_default_agree(self):
        core = open(os.path.join(ROOT, "app", "js", "core.js"), encoding="utf-8").read()
        app_default = re.search(r"BS\.DEFAULT_PLACE = '([^']+)'", core).group(1)
        line, _c, _s = self.service_says("/", {"BIDLY_APP_CONFIG": "/nonexistent.json"})
        self.assertEqual(line, "earlyburd Corp, " + app_default)
        # batch I: the shipped setting is the same place with the postal code Shane gave (the fallbacks, used only when
        # config.json cannot be read, stay the town, province and country)
        self.assertEqual(json.load(open(CFG, encoding="utf-8"))["address"], app_default.replace(", BC,", ", BC V6B 1C5,"))
        self.assertEqual(app_default, "Vancouver, BC, Canada")


if __name__ == "__main__":
    unittest.main()
