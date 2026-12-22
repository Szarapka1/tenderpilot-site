"""Batch G (20 Dec 2026): tools/export_data.py.

    SERVICE_DIR=<unpacked service code> python3 -m unittest discover -s tools -p "test_*.py"

Item 2: an award value under GBP 1,000 is not a contract total. The rows are real (tools/test_data/
awards-small-values-2026-12-20.json, as stored in state/notices on 20 Dec 2026): three lots of Dalmuir Park Housing
Association's framework (Find a Tender 048326-2026) published at GBP 62.50, GBP 38.85 and GBP 34; three lots of a
Contracts Finder award (GBP 8,976, GBP 850 and GBP 900); East Renfrewshire's GBP 10m term contract.
Item 4: the awards are published as app/data/awards/ (index, list files by year, text files), not one awards.json; the
files read back exactly as awards.json had the rows. The whole real state is checked in test_bid_cards.RealState.
"""
import importlib.util
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

TOOLS = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(TOOLS)
SERVICE = os.environ.get("SERVICE_DIR") or os.path.join(ROOT, "service")
REAL = os.path.join(SERVICE, "tests", "real")


def module(name):
    spec = importlib.util.spec_from_file_location(name, os.path.join(TOOLS, name + ".py"))
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


X = module("export_data")
DALMUIR = {"fts:ocds-h6vhtk-05edb7:048326-2026-2": 62.5, "fts:ocds-h6vhtk-05edb7:048326-2026-15": 38.85, "fts:ocds-h6vhtk-05edb7:048326-2026-6": 34.0}
KINGSTOWN = "cf:ocds-b5fd17-05f08679-6152-4a88-ba2f-175d202e0c6c:ocds-b5fd17-05f08679-6152-4a88-ba2f-175d202e0c6c-"


@unittest.skipUnless(os.path.isdir(REAL), "set SERVICE_DIR to the unpacked service code")
class SmallValues(unittest.TestCase):
    """The daily export on the real rows (state/notices as the service stores them)."""

    @classmethod
    def setUpClass(cls):
        sys.path.insert(0, SERVICE)
        with open(os.path.join(TOOLS, "test_data", "awards-small-values-2026-12-20.json"), encoding="utf-8") as fh:
            rows = json.load(fh)["rows"]
        cls.tmp = tempfile.mkdtemp(prefix="bidly-g-")
        os.makedirs(os.path.join(cls.tmp, "state", "notices"))
        os.makedirs(os.path.join(cls.tmp, "app", "js"))
        os.makedirs(os.path.join(cls.tmp, "app", "data"))
        os.makedirs(os.path.join(cls.tmp, "tools"))
        with open(os.path.join(cls.tmp, "app", "data", "awards.json"), "w") as fh:
            fh.write("[]")   # what an older run left: the export removes it
        for f in ("export_data.py", "bid_cards.py", "analysis.py", "places.py"):
            shutil.copy(os.path.join(TOOLS, f), os.path.join(cls.tmp, "tools"))
        shutil.copy(os.path.join(ROOT, "app", "js", "core.js"), os.path.join(cls.tmp, "app", "js"))
        from bidscaffold.state import State
        State(os.path.join(cls.tmp, "state")).save_notices({r["key"]: r for r in rows})
        import gzip
        for n in ("tenders", "planning"):
            with gzip.open(os.path.join(cls.tmp, "state", "notices", n + ".json.gz"), "wt") as fh:
                json.dump({"v": 1, "notices": []}, fh)
        with open(os.path.join(cls.tmp, "state", "status.json"), "w") as fh:
            json.dump({"run_at": "2026-12-20T14:56:31Z"}, fh)
        r = subprocess.run([sys.executable, "-I", os.path.join(cls.tmp, "tools", "export_data.py")], capture_output=True, text=True,
                           env=dict(os.environ, SERVICE_DIR=SERVICE))
        assert r.returncode == 0, r.stderr + r.stdout
        cls.out = os.path.join(cls.tmp, "app", "data")
        cls.awards = {a["id"]: a for a in X.read_awards(cls.out)}
        with open(os.path.join(cls.out, "buyers.json"), encoding="utf-8") as fh:
            cls.buyers = {b["name"]: b for b in json.load(fh)}
        with open(os.path.join(cls.out, "suppliers.json"), encoding="utf-8") as fh:
            cls.suppliers = {s["name"]: s for s in json.load(fh)}

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def test_values_under_1000_are_not_contract_totals(self):
        for aid, raw in DALMUIR.items():
            a = self.awards[aid]
            self.assertEqual((a["value"], a["counted"], a["value_published"]), (None, False, raw), aid)
        for n, raw in ((2, 850.0), (3, 900.0)):
            a = self.awards[KINGSTOWN + str(n)]
            self.assertEqual((a["value"], a["counted"], a["value_published"]), (None, False, raw))
        self.assertEqual((self.awards[KINGSTOWN + "1"]["value"], self.awards[KINGSTOWN + "1"]["counted"]), (8976.0, True))
        self.assertNotIn("value_published", self.awards[KINGSTOWN + "1"])
        self.assertEqual(self.awards["fts:075320-2025"]["value"], 10000000.0)
        self.assertEqual(X.MIN_CONTRACT_VALUE, 1000)

    def test_no_total_includes_them(self):
        """Caledonian Maintenance won two of the Dalmuir lots here (GBP 62.50 and GBP 38.85): the card's "in all" showed GBP 133."""
        self.assertEqual(self.buyers["Dalmuir Park Housing Association"]["total"], 0)
        self.assertEqual(self.suppliers["Caledonian Maintenance Services Ltd"]["total"], 0)
        with open(os.path.join(self.out, "awards-summary.json"), encoding="utf-8") as fh:
            s = json.load(fh)
        self.assertFalse([r for r in s["rows"] if r[1] is not None and r[1] < 1000])

    def test_the_published_award_files(self):
        self.assertFalse(os.path.exists(os.path.join(self.out, "awards.json")))
        with open(os.path.join(self.out, "awards", "index.json"), encoding="utf-8") as fh:
            ix = json.load(fh)
        self.assertEqual(ix["n"], len(self.awards))
        self.assertEqual([f["name"] for f in ix["files"]], ["2026", "2025"])
        self.assertEqual(ix["text_files"], 64)
        self.assertEqual(sorted(os.listdir(os.path.join(self.out, "awards", "text"))), ["%02d.json" % i for i in range(64)])
        lists = X.read_awards(self.out, text=False)
        self.assertTrue(all("description" not in a and "method" not in a for a in lists))
        dal = self.awards["fts:ocds-h6vhtk-05edb7:048326-2026-2"]
        with open(os.path.join(self.out, "awards", "text", X.text_file(dal["id"]) + ".json"), encoding="utf-8") as fh:
            t = json.load(fh)
        self.assertEqual(t["rows"][dal["id"]][t["keys"].index("method")], "Open procedure")


class LotsWithoutValue(unittest.TestCase):
    """The roofing card's "similar awards" went from 38 to 25 once the Dalmuir lots had no value: the suggester takes rows
    with the same ocid and the same value for one award. The published small value (value_published) still tells them apart,
    so the card compares with the same awards as before; rows with no value at all merge as before."""

    def test_lots_of_one_notice_are_separate_awards(self):
        B = module("bid_cards")
        rows = [{"id": "fts:ocds-h6vhtk-05edb7:048326-2026-" + str(n), "title": t, "buyer": "Dalmuir Park Housing Association", "regions": ["Scotland"],
                 "trades": ["roofing"], "value": None, "value_published": v, "counted": False, "framework": True, "date": "2026-05-21", "suppliers": [w],
                 "url": "https://www.find-tender.service.gov.uk/Notice/048326-2026", "source": "fts", "cpv": "50000000"}
                for n, t, w, v in ((2, "Out of Hours", "Caledonian Maintenance Services Ltd", 62.5), (15, "Stonework", "Caledonian Maintenance Services Ltd", 38.85),
                                   (6, "Joinerwork", "Allsorts Recycling Limited", 34.0), (8, "Roofing", "MCB Roofing Glasgow Ltd", 30.0))]
        twice = dict(rows[0], id="fts:048326-2026")   # the same award again (an older row style): still one
        pool, left = B.prepare(rows + [twice], "2026-12-20", X.abroad_rule(os.path.join(ROOT, "app", "js", "core.js")), {})
        self.assertEqual(sorted(r["title"] for r in pool), ["Joinerwork", "Out of Hours", "Roofing", "Stonework"])
        self.assertEqual(left["duplicates merged"], 1)
        self.assertTrue(all(r["value"] is None and not r["counted"] for r in pool))
        bare = [dict(r, value_published=None) for r in rows]   # no figure at all: one award per ocid, as before batch G
        self.assertEqual(len(B.prepare(bare, "2026-12-20", X.abroad_rule(os.path.join(ROOT, "app", "js", "core.js")), {})[0]), 1)


class RoundTrip(unittest.TestCase):
    """The list and text files read back exactly as awards.json had the rows (real exported rows, the C3 slice)."""

    def test_read_awards_gives_the_rows_back(self):
        with open(os.path.join(TOOLS, "test_data", "bid-cards-real-slice.json"), encoding="utf-8") as fh:
            rows = json.load(fh)["awards"]
        rows = sorted(rows, key=lambda a: a["date"], reverse=True)
        for a in rows:   # what the export always writes (the slice rows were saved without them)
            for k in ("method", "description", "source", "source_name"):
                a.setdefault(k, "")
            a.setdefault("buyer_id", X.slug(a["buyer"]))
            a.setdefault("supplier_ids", [X.slug(s) for s in a["suppliers"]])
        rows[0] = dict(rows[0], date="2019-05-01", value_published=41.25)   # an older year and a small value
        rows.sort(key=lambda a: a["date"], reverse=True)
        tmp = tempfile.mkdtemp(prefix="bidly-g-rt-")
        try:
            ix = X.publish_awards(rows, tmp, X.abroad_rule(os.path.join(ROOT, "app", "js", "core.js")))
            self.assertEqual(ix["files"][-1]["name"], "older")
            back = X.read_awards(tmp)
            self.assertEqual(len(back), len(rows))
            for a, b in zip(rows, back):
                self.assertEqual({k: v for k, v in a.items() if not k.startswith("_")}, b)
        finally:
            shutil.rmtree(tmp, ignore_errors=True)

    def test_text_file_is_fnv1a_of_the_id(self):
        # fixed values, the same as BS.textFile in app/js/data.js (app/tests/unit.test.js checks the app against these)
        self.assertEqual([X.text_file(i) for i in ("fts:075320-2025", "fts:ocds-h6vhtk-05edb7:048326-2026-2", "pcs:ocds-r6ebe6-0000769690:CHG06/24-02-1", "x\u00e9\u20ac\U0001F600")],
                         ["60", "43", "42", "42"])
        h = 0x811C9DC5
        for c in "ab":
            h = ((h ^ ord(c)) * 0x01000193) & 0xFFFFFFFF
        self.assertEqual(X.text_file("ab"), "%02d" % ((h * 64) >> 32))


if __name__ == "__main__":
    unittest.main()
