"""Batch C2 (service v10): every link on the published service pages opens something on bidly.guru.

    SERVICE_DIR=<unpacked service code> python3 -m unittest discover -s tools -p "test_*.py"

The site as the daily job publishes it (test_brand.publish: the service's dry run, then tools/assemble.py with this
app). /confirm/ and /unsubscribe/ are the only service pages kept; each of their links (menu, footer, text) and each
link their script (assets/links.js) adds must be a file in the published site, or one of the app's own screens: a
#/ address whose route is registered in app/js (BS.route or the text pages' page(...)). Before v10 their menu went to
tenders/, this-week/ and awards/, which are not published (the app's 404 page sent them to Home).
"""
import os
import re
import shutil
import tempfile
import unittest
from urllib.parse import urljoin, urlsplit

from test_brand import REAL, ROOT, publish


def app_routes():
    js = ""
    for d, _s, fs in os.walk(os.path.join(ROOT, "app", "js")):
        for f in fs:
            if f.endswith(".js"):
                with open(os.path.join(d, f), encoding="utf-8") as fh:
                    js += fh.read()
    pats = re.findall(r"BS\.route\('([^']+)'", js) + re.findall(r"\bpage\('(/[^']*)'", js)
    return [re.compile("^" + re.sub(r":[a-z]+", "[^/]+", p) + "$") for p in pats]


@unittest.skipUnless(os.path.isdir(REAL), "set SERVICE_DIR to the unpacked service code")
class PublishedLinks(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.d = tempfile.mkdtemp()
        _r, cls.out = publish(cls.d)
        cls.routes = app_routes()

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.d, ignore_errors=True)

    def opens(self, page, href):
        """'' when href opens something on the published site, else why not."""
        if re.match(r"^(mailto:|https?://(?!bidly\.guru))", href):
            return ""
        u = urlsplit(urljoin("https://bidly.guru/" + page, href.replace("&amp;", "&")))
        if u.fragment.startswith("/"):
            if u.path not in ("", "/"):
                return "an app screen under a sub-folder"
            route = u.fragment.split("?")[0]
            return "" if any(r.match(route) for r in self.routes) else "no app route " + route
        path = u.path.lstrip("/")
        target = os.path.join(self.out, path, "index.html") if path.endswith("/") or not path else os.path.join(self.out, path)
        return "" if os.path.isfile(target) else "not published: " + path

    def test_every_link_on_confirm_and_unsubscribe_opens_something(self):
        self.assertGreater(len(self.routes), 30)
        bad, seen = [], set()
        for page in ("confirm/", "unsubscribe/"):
            with open(os.path.join(self.out, page, "index.html"), encoding="utf-8") as fh:
                html = fh.read()
            for href in re.findall(r'\s(?:href|src)="([^"]+)"', html):
                seen.add(href)
                why = self.opens(page, href)
                if why:
                    bad.append(f"{page} {href}: {why}")
        self.assertEqual(bad, [])
        for app in ("../#/find", "../#/awards", "../#/signup", "../#/privacy", "../#/terms", "../#/"):
            self.assertIn(app, seen)
        for gone in ("../tenders/", "../this-week/", "../awards/"):
            self.assertNotIn(gone, seen)

    def test_the_links_the_answer_box_adds_open_app_screens(self):
        with open(os.path.join(self.out, "assets", "links.js"), encoding="utf-8") as fh:
            js = fh.read()
        added = re.findall(r"site \+ '([^']+)'", js)
        self.assertEqual(sorted(added), ["#/find", "#/signup"])
        for h in added:
            self.assertEqual(self.opens("confirm/", "../" + h), "")


if __name__ == "__main__":
    unittest.main()
