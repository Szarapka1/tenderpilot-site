"""Batch I (20 Dec 2026): the postal address. Shane gave the postal code V6B 1C5. The one setting, app/config.json
"address", is now "Vancouver, BC V6B 1C5, Canada", so the postal address reads "earlyburd Corp, Vancouver, BC V6B 1C5,
Canada" everywhere it is shown (no street: none was given and none is made up).

    SERVICE_DIR=<unpacked service code> python3 -m unittest discover -s tools -p "test_*.py"

The app's pages are checked in app/tests/unit.test.js ("batch I"). Here: the service, reading this repository's
app/config.json as the daily run does, puts the same line in the alert email's footer, its own confirmation email, and
the relay's confirmation email (relay/code.txt, run in node with stand-in Google services: nothing is sent). Sending is
not touched: alert emails stay off.
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

TOOLS = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(TOOLS)
CONFIG = os.path.join(ROOT, "app", "config.json")
SERVICE = os.environ.get("SERVICE_DIR") or os.path.join(ROOT, "service")
HAS_SERVICE = os.path.isfile(os.path.join(SERVICE, "bidscaffold", "alerts.py"))
PLACE = "Vancouver, BC V6B 1C5, Canada"
LINE = "earlyburd Corp, " + PLACE
POSTAL = re.compile(r"\b[A-Z]\d[A-Z] ?\d[A-Z]\d\b")   # a Canadian postal code as written (capitals; colours like #f3f5f7 are not)
STREET = re.compile(r"\d+\s+\w+\s+(?:street|st|avenue|ave|road|rd|way|drive|dr|blvd|boulevard|lane|ln|place|pl)\b|suite|unit\s*\d|#\s*\d|p\.?o\.? box", re.I)
KEYS = {"site", "signup_url", "contact", "address", "supabase_url", "supabase_key", "ai_enabled", "ai_gateway_url",
        "ai_advisor_url",   # no list of accounts here (28 Dec 2026): this file is public; the ask function holds it
        "payments", "pro_price", "free_limits",   # batch J added the plan settings (tools/test_batch_j.py)
        "analysis_enabled", "analysis_per_run", "analysis_lane_share", "analysis_newest", "analysis_url", "alerts_enabled"}   # batch L: the shared analysis job (tools/test_analysis.py)


def app_config():
    with open(CONFIG, encoding="utf-8") as fh:
        return json.load(fh)


class TheSetting(unittest.TestCase):
    def test_config_address_is_the_postal_address(self):
        c = app_config()
        self.assertEqual(c["address"], PLACE)
        self.assertEqual(POSTAL.findall(c["address"]), ["V6B 1C5"])
        self.assertIsNone(STREET.search(c["address"]), "a street was added; none was given")
        self.assertEqual(set(c), KEYS, "only the address changes in config.json")
        self.assertIs(c["ai_enabled"], False)
        self.assertEqual(c["contact"], "info.earlyburd@gmail.com")


@unittest.skipUnless(HAS_SERVICE, "set SERVICE_DIR to the unpacked service code")
class TheEmails(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if SERVICE not in sys.path:
            sys.path.insert(0, SERVICE)
        from bidscaffold.settings import load
        # as the daily run: the repository's app/config.json; OPERATOR_PLACE is not set (it would win)
        cls.s = load({"BIDLY_APP_CONFIG": CONFIG, "SITE_URL": "https://bidly.guru",
                      "RELAY_PUBLIC_URL": "https://script.google.com/macros/s/EXAMPLE/exec"})

    def test_the_service_reads_the_one_setting(self):
        self.assertEqual(self.s.operator_place, PLACE)
        self.assertEqual(self.s.email_operator_line(), LINE)
        self.assertFalse(self.s.send_enabled)   # nothing here switches sending on

    def test_alert_email_footer(self):
        from bidscaffold import alerts
        from bidscaffold.signups import Subscriber
        from tests.test_site_rules import NOW, build
        with tempfile.TemporaryDirectory() as tmp:
            site = build(os.path.join(tmp, "site"))
            prefs = {"trades": ["roofing"], "regions": ["Scotland"], "size": "any", "frequency": "weekly"}
            sub = Subscriber("a@example.com", "0" * 32, prefs, NOW, source="form", unsub_code="ab" * 16)
            hits = alerts.matches(site.tenders, prefs, NOW)
            self.assertTrue(hits)
            d = alerts.build_digest(sub, hits, [], ["Roofing in Scotland: 5 awards."], self.s, NOW, first=False, weekly=True, book=site.book)
        self.assertIn("Sent by " + LINE + " (Bidly). Contact: info.earlyburd@gmail.com", d.text)
        self.assertIn("Sent by " + LINE + " (Bidly). Contact: info.earlyburd@gmail.com", d.html)
        foot = d.text[d.text.rindex("Sent by"):]
        self.assertIsNone(STREET.search(foot), foot)
        self.assertIn(LINE, d.html)
        self.assertEqual(sorted(set(POSTAL.findall(d.html + d.text))), ["V6B 1C5"])
        out = os.environ.get("BATCH_I_EMAIL_OUT")   # for the screenshot only
        if out:
            with open(out, "w", encoding="utf-8") as fh:
                fh.write(d.html)

    def test_the_services_own_confirmation_email(self):
        from bidscaffold import alerts
        from bidscaffold.signups import Subscriber
        sub = Subscriber("a@example.org", "p" * 32, {"trades": ["roofing"], "regions": ["Scotland"], "size": "any", "frequency": "weekly"},
                         "2026-12-20T05:00:00Z", unsub_code="c" * 32)
        self.assertIn("Sent by " + LINE + ". Contact: info.earlyburd@gmail.com", alerts.build_confirmation(sub, self.s).text)

    def test_the_relays_confirmation_email(self):
        from bidscaffold import relaycode
        node = shutil.which("node")
        if not node:
            self.skipTest("node is not installed")
        code = relaycode.code_txt(self.s)
        self.assertIn('"place": "' + PLACE + '"', code)
        with tempfile.TemporaryDirectory() as tmp:
            with open(os.path.join(tmp, "relay.js"), "w", encoding="utf-8") as fh:
                fh.write(code)
            prog = r"""
const fs = require('fs');
const props = {TOKEN: 't', SALT: 's', SIGNUP_MODE: 'open'}, sent = [];
const g = {
  PropertiesService: {getScriptProperties: () => ({getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = v; },
    deleteProperty: k => { delete props[k]; }, getProperties: () => Object.assign({}, props)})},
  LockService: {getScriptLock: () => ({waitLock() {}, releaseLock() {}})},
  UrlFetchApp: {fetch: () => ({getResponseCode: () => 400, getContentText: () => '{}'})},
  MailApp: {getRemainingDailyQuota: () => 100}, GmailApp: {sendEmail() { sent.push([].slice.call(arguments)); }},
  Utilities: {getUuid: () => require('crypto').randomUUID(), computeDigest: () => [1, 2, 3, 4], DigestAlgorithm: {SHA_256: 1}, newBlob: s => s},
  ContentService: {createTextOutput: s => ({s, setMimeType() { return this; }}), MimeType: {JSON: 1}},
  HtmlService: {createHtmlOutput: h => ({html: h, meta: {}, setTitle(t) { this.title = t; return this; }, addMetaTag(k, v) { this.meta[k] = v; return this; }})},
  ScriptApp: {getService: () => ({getUrl: () => 'https://script.google.com/macros/s/X/exec'})},
  console
};
const src = fs.readFileSync(process.argv[1], 'utf8');   // node -e: the first argument is argv[1]
const f = new Function(...Object.keys(g), src.replace(/return \{doGet[^\n]*\n/, '') + '\nreturn {signup_: signup_};');
const r = f(...Object.values(g)).signup_({email: 'builder@example.com', consent: true, trades: ['roofing'], regions: ['Scotland'], size: 'any', frequency: 'weekly', elapsed: 9000});
process.stdout.write(JSON.stringify({r, sent: sent.map(a => ({to: a[0], subject: a[1], text: a[2], html: a[3].htmlBody}))}));
"""
            r = subprocess.run([node, "-e", prog, os.path.join(tmp, "relay.js")], capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])
        got = json.loads(r.stdout)
        self.assertTrue(got["r"]["ok"], got["r"])
        self.assertEqual(len(got["sent"]), 1, "one confirmation email (to a stand-in GmailApp: nothing is sent)")
        m = got["sent"][0]
        self.assertIn("Sent by " + LINE + " (Bidly). Contact: info.earlyburd@gmail.com", m["text"])
        self.assertIn("Sent by " + LINE + " (Bidly)", m["html"])
        self.assertEqual(sorted(set(POSTAL.findall(m["text"] + m["html"]))), ["V6B 1C5"])
        out = os.environ.get("BATCH_I_RELAY_OUT")   # for the screenshot only
        if out:
            with open(out, "w", encoding="utf-8") as fh:
                fh.write(m["html"])


if __name__ == "__main__":
    unittest.main()
