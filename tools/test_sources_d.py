"""Batch D: the bid suggester stops saying Public Contracts Scotland is missing once its awards are in the rows.

The real slice (tools/test_data/bid-cards-real-slice.json) through export_data.py --cards twice: as it is (no PCS
award), and with one Public Contracts Scotland award added (service pcs.py stores them with source "pcs").
"""
import gzip
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

TOOLS = os.path.dirname(os.path.abspath(__file__))
SERVICE = os.environ.get("SERVICE_DIR", "")
SENTENCE = "Public Contracts Scotland awards are not in Bidly yet"


def cards(awards, tenders, today, coverage):
    tmp = tempfile.mkdtemp(prefix="bidly-d-")
    try:
        for name, data in (("awards", awards), ("tenders", tenders), ("meta", {"coverage": coverage, "updated": today + "T00:00:00Z"})):
            with open(os.path.join(tmp, name + ".json"), "w", encoding="utf-8") as fh:
                json.dump(data, fh)
        r = subprocess.run([sys.executable, "-I", os.path.join(TOOLS, "export_data.py"), "--cards", tmp, "--today", today],
                           capture_output=True, text=True, env=dict(os.environ, SERVICE_DIR=SERVICE))
        assert r.returncode == 0, r.stderr
        with open(os.path.join(tmp, "bid-cards.json"), encoding="utf-8") as fh:
            idx = json.load(fh)
        out = {}
        for tid, c in idx["cards"].items():
            with open(os.path.join(tmp, "bid-cards", c["f"] + ".json"), encoding="utf-8") as fh:
                out[tid] = json.load(fh)
        return out
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


class PcsSentence(unittest.TestCase):
    def test_scottish_cards_say_pcs_is_missing_only_while_it_is(self):
        with open(os.path.join(TOOLS, "test_data", "bid-cards-real-slice.json"), encoding="utf-8") as fh:
            sl = json.load(fh)
        scot = [t["id"] for t in sl["tenders"] if "Scotland" in (t.get("regions") or [])]
        self.assertTrue(scot)
        before = cards(sl["awards"], sl["tenders"], sl["today"], sl["coverage"])
        self.assertTrue(all(any(SENTENCE in s for s in before[t]["say"]["cannot"]) for t in scot))
        pcs_row = dict(sl["awards"][0], id="pcs:ocds-r6ebe6-0000840001:1", source="pcs", source_name="Public Contracts Scotland",
                       url="https://www.publiccontractsscotland.gov.uk/search/show/search_view.aspx?ID=OCT498765")
        after = cards(sl["awards"] + [pcs_row], sl["tenders"], sl["today"], sl["coverage"])
        self.assertFalse(any(SENTENCE in s for t in scot for s in after[t]["say"]["cannot"]))



class SourceOnEveryNotice(unittest.TestCase):
    def test_a_pcs_tender_is_exported_with_its_source_name_link_and_licence(self):
        sys.path.insert(0, SERVICE)
        from bidscaffold import ingest, normalize
        from bidscaffold.state import State
        with open(os.path.join(SERVICE, "tests", "portal", "pcs-type2-2026-11.json"), encoding="utf-8") as fh:
            rel = json.load(fh)["releases"][0]
        store = {}
        ingest.write(store, normalize.normalize(dict(rel, x_portal_type=2), "pcs"), "2026-12-19T05:00:00Z")
        tmp = tempfile.mkdtemp(prefix="bidly-d-export-")
        try:
            for d in ("state/notices", "app/js", "tools"):
                os.makedirs(os.path.join(tmp, d))
            for f in ("export_data.py", "bid_cards.py", "analysis.py", "places.py"):
                shutil.copy(os.path.join(TOOLS, f), os.path.join(tmp, "tools"))
            shutil.copy(os.path.join(os.path.dirname(TOOLS), "app", "js", "core.js"), os.path.join(tmp, "app", "js"))
            State(os.path.join(tmp, "state")).save_notices(store)
            for n in ("planning",):
                with gzip.open(os.path.join(tmp, "state", "notices", n + ".json.gz"), "wt") as fh:
                    json.dump({"v": 1, "notices": []}, fh)
            with open(os.path.join(tmp, "state", "status.json"), "w") as fh:
                json.dump({"run_at": "2026-12-19T06:00:00Z"}, fh)
            with open(os.path.join(tmp, "state", "ingest.json"), "w") as fh:
                json.dump({"pcs:notices": {"last_ok": "2026-12-19T05:00:00Z"}}, fh)
            r = subprocess.run([sys.executable, "-I", os.path.join(tmp, "tools", "export_data.py")], capture_output=True, text=True,
                               env=dict(os.environ, SERVICE_DIR=SERVICE))
            self.assertEqual(r.returncode, 0, r.stderr)
            with open(os.path.join(tmp, "app", "data", "tenders.json"), encoding="utf-8") as fh:
                [t] = json.load(fh)
            with open(os.path.join(tmp, "app", "data", "meta.json"), encoding="utf-8") as fh:
                meta = json.load(fh)
        finally:
            shutil.rmtree(tmp, ignore_errors=True)
        self.assertEqual((t["source"], t["source_name"]), ("pcs", "Public Contracts Scotland"))
        self.assertEqual(t["url"], "https://www.publiccontractsscotland.gov.uk/search/show/search_view.aspx?ID=NOV512345")
        self.assertIn(["Public Contracts Scotland", "https://www.publiccontractsscotland.gov.uk/"], meta["sources"])
        self.assertEqual(meta["licence"], "Contains public sector information licensed under the Open Government Licence v3.0.")
        self.assertEqual(meta["source_status"]["pcs"]["last_refreshed"], "2026-12-19T05:00:00Z")


if __name__ == "__main__":
    unittest.main()
