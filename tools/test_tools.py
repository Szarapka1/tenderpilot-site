"""Tests for tools/export_data.py and tools/fetch_labour.py (batch B, 19 Dec 2026).

    SERVICE_DIR=<unpacked service code> python3 -m unittest discover -s tools -p "test_*.py"

The award rows are real: the service's tests/real/ fixtures (rows as stored in state/notices on 19 Dec 2026, and the
Find a Tender notices 119005-2026 and its compiled release). The ONS file is tools/test_data/ons-ashe14-2026-12-19.json.
"""
import gzip
import importlib.util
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
SERVICE = os.environ.get("SERVICE_DIR") or os.path.join(ROOT, "service")
REAL = os.path.join(SERVICE, "tests", "real")


def module(name):
    spec = importlib.util.spec_from_file_location(name, os.path.join(TOOLS, name + ".py"))
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def real(name):
    with open(os.path.join(REAL, name), encoding="utf-8") as fh:
        return json.load(fh)


@unittest.skipUnless(os.path.isdir(REAL), "set SERVICE_DIR to the unpacked service code")
class Export(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        sys.path.insert(0, SERVICE)
        from bidscaffold import ingest, normalize
        rows = real("store-award-rows-2026-12-19.json")
        store = {}
        for r in rows["cross_source"] + rows["future_dated"] + rows["old_format"]:
            store[r["key"]] = r
        ingest.write(store, normalize.normalize(real("fts-119005-2026-uk7.json")["releases"][0]), "2026-12-17T05:30:00Z")
        compiled = ingest.rows(normalize.normalize(real("fts-compiled-ocds-h6vhtk-06fa05.json")), "2026-12-19T05:30:00Z")[0]
        ingest.upsert(store, dict(compiled, via="ocp", ocp_retrieved="2026-12-19"))
        cls.tmp = tempfile.mkdtemp(prefix="bidly-export-")
        os.makedirs(os.path.join(cls.tmp, "state", "notices"))
        os.makedirs(os.path.join(cls.tmp, "app", "js"))
        os.makedirs(os.path.join(cls.tmp, "tools"))
        for f in ("export_data.py", "bid_cards.py", "analysis.py"):
            shutil.copy(os.path.join(TOOLS, f), os.path.join(cls.tmp, "tools"))
        shutil.copy(os.path.join(ROOT, "app", "js", "core.js"), os.path.join(cls.tmp, "app", "js"))
        from bidscaffold.state import State
        State(os.path.join(cls.tmp, "state")).save_notices(store)
        with open(os.path.join(cls.tmp, "state", "status.json"), "w") as fh:
            json.dump({"run_at": "2026-12-19T21:59:36Z"}, fh)
        for n in ("tenders", "planning"):
            with gzip.open(os.path.join(cls.tmp, "state", "notices", n + ".json.gz"), "wt") as fh:
                json.dump({"v": 1, "notices": []}, fh)
        r = subprocess.run([sys.executable, "-I", os.path.join(cls.tmp, "tools", "export_data.py")], capture_output=True, text=True,
                           env=dict(os.environ, SERVICE_DIR=SERVICE))
        assert r.returncode == 0, r.stderr
        cls.data = {}
        for n in ("buyers", "suppliers", "meta", "awards-summary", "bid-cards", "tenders"):
            with open(os.path.join(cls.tmp, "app", "data", n + ".json"), encoding="utf-8") as fh:
                cls.data[n] = json.load(fh)
        # batch G: the awards are published as app/data/awards/ (no awards.json); read back as awards.json had them
        cls.data["awards"] = module("export_data").read_awards(os.path.join(cls.tmp, "app", "data"))

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def test_future_dated_awards_are_in_no_total(self):
        aw, meta = self.data["awards"], self.data["meta"]
        future = [a for a in aw if a["date"] > "2026-12-19"]
        self.assertEqual(sorted(a["date"] for a in future), ["2026-12-26", "2027-12-08"])
        self.assertEqual((meta["counts"]["awards"], meta["counts"]["awards_after_today"]), (len(aw) - 2, 2))
        names = {s for a in future for s in a["suppliers"]}
        self.assertFalse(names & {s["name"] for s in self.data["suppliers"]})
        for b in self.data["buyers"]:
            fb = [a for a in future if a["buyer"] == b["name"]]
            self.assertEqual(b["awards"], sum(1 for a in aw if a["buyer"] == b["name"]) - len(fb))
        self.assertFalse([r for r in self.data["awards-summary"]["rows"] if r[0] > "2026-12-19"])

    def test_same_award_on_two_services_is_exported_once(self):
        ids = {a["id"] for a in self.data["awards"]}
        self.assertIn("fts:117350-2026", ids)
        self.assertNotIn("cf:15942d31-25d5-4e30-8847-1b3d61df4cf9", ids)
        erith = next(a for a in self.data["awards"] if a["id"] == "fts:117350-2026")
        self.assertEqual(erith["also_url"], "https://www.contractsfinder.service.gov.uk/Notice/15942d31-25d5-4e30-8847-1b3d61df4cf9")

    def test_per_award_facts_are_exported_when_published(self):
        a = next(a for a in self.data["awards"] if a["id"] == "fts:ocds-h6vhtk-06fa05:1")
        self.assertEqual((a["value"], a["value_gross"], a["estimate"], a["estimate_gross"], a["currency"]), (120374.72, 144449.67, 150000.0, 180000.0, "GBP"))
        self.assertEqual((a["price_weight"], a["criteria"], a["notice_type"]), (60.0, [["quality", 40.0], ["price", 60.0]], "UK7"))
        self.assertEqual((a["contract_start"], a["contract_end"], a["method_type"], a["above_threshold"]), ("2026-12-15", "2027-03-31", "open", False))
        old = next(a for a in self.data["awards"] if a["id"] == "fts:119371-2026")   # stored before batch B: nothing added
        for k in ("bids", "price_weight", "estimate", "contract_start", "criteria"):
            self.assertNotIn(k, old)

    def test_bulk_rows_bring_the_registry_attribution(self):
        meta = self.data["meta"]
        self.assertIn(["Open Contracting Partnership Data Registry", "https://data.open-contracting.org/"], meta["sources"])
        self.assertTrue(meta["licence"].startswith("Contains public sector information licensed under the Open Government Licence v3.0."))
        self.assertIn("Open Contracting Partnership", meta["licence"])

    def test_summary_is_small_and_in_awards_order(self):
        s = self.data["awards-summary"]
        self.assertEqual(s["today"], "2026-12-19")
        dates = [r[0] for r in s["rows"]]
        self.assertEqual(dates, sorted(dates, reverse=True))
        self.assertTrue(all(len(r) in (6, 12) for r in s["rows"]))


    def test_bid_cards_are_written_for_every_tender_from_the_same_awards(self):
        """batch C3: the daily export writes bid-cards.json and one card per tender; every award a card uses is an exported,
        counted award dated on or before today; no range under the minimum; the backtest ran on the same rows."""
        idx, aw = self.data["bid-cards"], self.data["awards"]
        self.assertEqual(idx["today"], "2026-12-19")
        self.assertEqual(set(idx["cards"]), {t["id"] for t in self.data["tenders"]})
        by = {a["id"]: a for a in aw}
        for tid, c in idx["cards"].items():
            with open(os.path.join(self.tmp, "app", "data", "bid-cards", c["f"] + ".json"), encoding="utf-8") as fh:
                card = json.load(fh)
            self.assertEqual(card["id"], tid)
            for row in card["evidence"]["used"]:
                self.assertIn(row[0], by)
                self.assertLessEqual(by[row[0]]["date"], "2026-12-19")
            if card["range"]:
                self.assertGreaterEqual(card["n"], idx["rules"]["min_n"])
        self.assertTrue(all(re.fullmatch(r"\d{8}", a["cpv"]) for a in aw if "cpv" in a) and any("cpv" in a for a in aw))
        self.assertEqual(set(idx["coverage"]), {"fts", "cf", "pcs", "s2w"})
        # batch D: every tender and award names its service, and meta says when PCS and Sell2Wales last answered
        names = {"Find a Tender", "Contracts Finder", "Public Contracts Scotland", "Sell2Wales"}
        self.assertTrue(all(r["source_name"] in names for r in self.data["tenders"] + aw))
        self.assertEqual(set(self.data["meta"]["source_status"]), {"pcs", "s2w"})
        self.assertIn("n", idx["backtest"])
        self.assertTrue(idx["rules"]["taxonomy"])


class Labour(unittest.TestCase):
    def test_release_date_is_the_true_release(self):
        fl = module("fetch_labour")
        with open(os.path.join(TOOLS, "test_data", "ons-ashe14-2026-12-19.json"), encoding="utf-8") as fh:
            d = json.load(fh)
        self.assertEqual(fl.release_date(d["landing"], d["edition"]), "2026-10-22")
        self.assertEqual(fl.release_date({}, d["edition"]), "")      # the edition's own date (a year early) is refused
        self.assertEqual(fl.uk_day("2026-06-30T23:00:00Z"), "2026-07-01")


if __name__ == "__main__":
    unittest.main()
