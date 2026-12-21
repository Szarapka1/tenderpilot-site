"""Batch H (20 Dec 2026): the alert email has the Bidly app's colours, set in one place.

    SERVICE_DIR=<unpacked service code> python3 -m unittest discover -s tools -p "test_*.py"

The app's colours are the tokens in app/css/tokens.css (checked by app/tests/unit.test.js). The alert email is built by
the service (bidscaffold/alerts.py and briefs.py) and takes every colour from bidscaffold/theme.py PALETTE. These tests
check that the email code holds no colour of its own, that its palette is the app's navy and amber, and that a real
built email (the service's own test tenders) uses only those colours.
"""
import os
import re
import sys
import unittest

TOOLS = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(TOOLS)
SERVICE = os.environ.get("SERVICE_DIR") or os.path.join(ROOT, "service")
HAS_SERVICE = os.path.isfile(os.path.join(SERVICE, "bidscaffold", "alerts.py"))
HEX = re.compile(r"#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?![\w-])")
OLD = ("#f5b820", "#0b4f8a", "#0d1013", "#14110a", "#fbf6e6", "#e3d9b4")   # the email's colours before batch H


def app_tokens():
    css = open(os.path.join(ROOT, "app", "css", "tokens.css"), encoding="utf-8").read()
    block = lambda sel: re.search(re.escape(sel) + r"\s*\{([^}]*)\}", css).group(1)
    pairs = lambda b: dict(re.findall(r"(--[\w-]+)\s*:\s*([^;]+);", re.sub(r"/\*.*?\*/", "", b, flags=re.S)))
    root = pairs(block(":root"))
    lt = dict(root, **pairs(block(".lt")))
    def val(d, k):
        v = d[k].strip()
        m = re.fullmatch(r"var\((--[\w-]+)\)", v)
        return val(d, m.group(1)) if m else v.lower()
    return lambda k, light=False: val(lt if light else root, k)


@unittest.skipUnless(HAS_SERVICE, "set SERVICE_DIR to the unpacked service code")
class EmailColours(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if SERVICE not in sys.path:
            sys.path.insert(0, SERVICE)
        from bidscaffold.theme import PALETTE
        cls.P = {k: v.lower() for k, v in PALETTE.items()}
        cls.tok = staticmethod(app_tokens())

    def test_email_code_holds_no_colour(self):
        for name in ("alerts.py", "briefs.py"):
            src = open(os.path.join(SERVICE, "bidscaffold", name), encoding="utf-8").read()
            self.assertEqual(HEX.findall(src), [], name + ": a colour written in the email code (set it in theme.PALETTE)")
            self.assertIsNone(re.search(r"\brgba?\(|\bhsla?\(", src), name)
            self.assertIsNone(re.search(r"(?:color|background)\s*:\s*(?:white|black|red|blue|green|yellow|orange|navy|teal|gr[ae]y)\b", src), name)

    def test_email_palette_is_the_apps_navy_and_amber(self):
        t = self.tok
        self.assertEqual(self.P["mail_accent"], t("--accent"))              # the main button, each tender's edge, the brand
        self.assertEqual(self.P["mail_ink"], t("--accent-ink"))             # text on the amber
        self.assertEqual(self.P["mail_head"], t("--bg"))                    # the head bar
        self.assertEqual(self.P["mail_link"], t("--accent-text", True))     # links: the app's dark amber on light surfaces
        self.assertEqual(self.P["brief_bg"], t("--accent-paper"))           # the Bid brief block: the app's pale amber card
        for old in OLD:
            self.assertNotIn(old, [self.P[k] for k in self.P if k.startswith(("mail_", "brief_"))], old)

    def test_a_built_email_uses_only_the_palette_and_shows_the_accent(self):
        from bidscaffold import alerts
        from bidscaffold.signups import Subscriber
        from tests.test_site_rules import NOW, build
        import tempfile
        with tempfile.TemporaryDirectory() as tmp:
            site = build(os.path.join(tmp, "site"))
            prefs = {"trades": ["roofing"], "regions": ["Scotland"], "size": "any", "frequency": "weekly"}
            sub = Subscriber("a@example.com", "0" * 32, prefs, NOW, source="form", unsub_code="ab" * 16)
            hits = alerts.matches(site.tenders, prefs, NOW)
            self.assertTrue(hits)
            d = alerts.build_digest(sub, hits, [], ["Roofing in Scotland: 5 awards."], site.s, NOW, first=False, weekly=True, book=site.book)
        used = {c.lower() for c in HEX.findall(d.html)}
        allowed = set(self.P.values())
        self.assertEqual(used - allowed, set(), "colours in the email that are not in theme.PALETTE")
        for k in ("mail_accent", "mail_ink", "mail_head", "mail_link", "brief_bg"):
            self.assertIn(self.P[k], used, k + " is not in the built email")
        self.assertIn(f"background:{self.P['mail_head']};color:{self.P['mail_accent']}", d.html)   # Bidly in amber on the navy head bar
        self.assertIn(f"border-top:5px solid {self.P['mail_accent']}", d.html)                     # each tender's amber top edge
        for old in OLD:
            self.assertNotIn(old, d.html.lower(), old)


if __name__ == "__main__":
    unittest.main()
