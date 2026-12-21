"""Batch M3 (21 Dec 2026, data trust): tools/export_data.py export_awards, tidy_awards and suppliers_from.

    SERVICE_DIR=<unpacked service code, v16> python3 -m unittest discover -s tools -p "test_*.py"

The rows are real (tools/test_data/awards-m3-real-slice.json, stored rows of 21 Dec 2026; see its "about"):
- duplicates: West Lothian Council's lots published in three notices each; Thames Water's Control and Automation lot
  with 43 winners in 43 rows; Birmingham's LOT-0001..4 titles with no buyer;
- companies: WSP UK Ltd / Limited, Bell Group Ltd / Limited, Aecom Ltd / Limited are one company each, and a
  company's total is the sum of the rows its profile counts (the app's BS.shareKind and BS.companySums, run in node);
- trades: the electrician lot is Electrical only; the highways lot is not Electrical; the GBP 2.5bn repairs
  framework is Electrical;
- frameworks: a ceiling is never counted, and is never an "own" value in a company's total;
- dates: '0024-07-17' is not a date (the published date is used); awards dated after the day are not published.
After the review of 21 Dec 2026 (FAIL): awards dated the run day are kept and the next day's left out; company_key keeps
different company numbers and non-Latin names apart; placeholder names do not swallow real companies ("Multiple
Solutions Ltd"); design codes and solar/LED words reach the exported trades; a row ingest tagged with the same rule keeps
its trades; and the award text files are as many as their size needs, none over TEXT_FILE_MOST (the app finds them).
"""
import copy
import importlib.util
import json
import os
import re
import subprocess
import sys
import unittest

TOOLS = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(TOOLS)
SERVICE = os.environ.get("SERVICE_DIR") or os.path.join(ROOT, "service")
SLICE = os.path.join(TOOLS, "test_data", "awards-m3-real-slice.json")


def module(name):
    spec = importlib.util.spec_from_file_location(name, os.path.join(TOOLS, name + ".py"))
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


X = module("export_data")


def v16():
    try:
        with open(os.path.join(SERVICE, "VERSION.txt"), encoding="utf-8") as fh:
            m = re.match(r"Bidly service v(\d+)", fh.read(40))   # v16 or later (batch M2's v17 keeps the v16 award rule)
            return bool(m) and int(m.group(1)) >= 16
    except OSError:
        return False


@unittest.skipUnless(v16(), "set SERVICE_DIR to the unpacked service code (v16)")
class RealSlice(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        sys.path.insert(0, SERVICE)
        with open(SLICE, encoding="utf-8") as fh:
            d = json.load(fh)
        cls.stored = d["rows"]
        cls.today = d["today"]
        cls.rows, cls.inner, cls.rep = X.export_awards(copy.deepcopy(cls.stored), cls.today)

    def by(self, pred):
        return [a for a in self.rows if pred(a)]

    # 1. duplicates
    def test_a_lot_published_in_three_notices_is_one_row(self):
        wlc = self.by(lambda a: a["title"] == "WLC Lot 3 - Electrician")
        self.assertEqual(len(wlc), 1, [a["url"] for a in wlc])
        self.assertEqual(sum(1 for r in self.stored if r["title"] == "WLC Lot 3 - Electrician"), 3)
        self.assertTrue(wlc[0]["url"].endswith("045672-2026"), "the newest notice is kept")

    def test_one_lot_with_43_winners_in_43_rows_is_one_row_with_43_winners(self):
        ca = self.by(lambda a: a["title"] == "Control and Automation")
        self.assertEqual(len(ca), 1)
        self.assertEqual(len(ca[0]["suppliers"]), 43)
        self.assertEqual(len(set(ca[0]["supplier_ids"])), 43)

    def test_bare_lot_titles_are_named_with_their_buyer(self):
        bham = sorted(a["title"] for a in self.rows if a["buyer"] == "Birmingham City Council" and "Lot" in a["title"])
        self.assertEqual(len(bham), 4, bham)
        self.assertTrue(all(t.startswith("Birmingham City Council: Lot ") for t in bham), bham)
        self.assertIn("Birmingham City Council: Lot 1. Works with an estimated value of up to \u00a3200,000", bham)
        self.assertFalse(self.by(lambda a: a["title"].startswith("LOT-")))

    def test_rows_with_different_values_in_one_notice_stay_apart(self):
        rows = [dict(id=str(i), source="fts", _ocid="o", url="u", title="Lot 5", value=v, suppliers=[s], buyer="B", framework=False,
                     counted=True, date="2026-01-01", _published="2026-01-01", _date_how="signed") for i, (v, s) in enumerate(((1.0e6, "A Ltd"), (2.0e6, "B Ltd")))]
        out, rep = X.tidy_awards(rows, "2026-12-21")
        self.assertEqual(len(out), 2)

    # 2. companies
    def test_spelling_variants_are_one_company(self):
        for variants, name_key in ((("WSP UK Ltd", "WSP UK Limited"), "wsp uk"), (("Bell Group Ltd", "BELL GROUP LTD", "Bell Group Limited"), "bell group"),
                                   (("Aecom Ltd", "Aecom Limited"), "aecom")):
            ids = {i for a in self.rows for n, i in zip(a["suppliers"], a["supplier_ids"]) if X.company_key(n) == name_key}
            self.assertEqual(len(ids), 1, (variants, ids))
            self.assertTrue(all(X.company_key(v) == name_key for v in variants))
        self.assertNotEqual(X.company_key("WSP UK Ltd"), X.company_key("WSP Ltd"))
        self.assertNotEqual(X.company_key("Bell Group UK Limited"), X.company_key("Bell Group Ltd"))

    def test_placeholder_winner_names_are_not_companies(self):
        self.assertGreaterEqual(self.rep.get("placeholder_winner_names_dropped", 0), 3)
        self.assertFalse([n for a in self.rows for n in a["suppliers"] if X.PLACEHOLDER_SUPPLIER.search(n)])

    def test_a_company_total_is_the_sum_of_its_own_rows(self):
        current = [a for a in self.rows if a["date"] <= self.today]
        for s in X.suppliers_from(current):
            mine = [a for a in current if s["id"] in a["supplier_ids"]]
            own = [a for a in mine if X.share_kind(a) == "own"]
            self.assertAlmostEqual(s["total"], sum(a["value"] for a in own), places=2)
            self.assertEqual(s["counted"], len(own))
            self.assertEqual(s["awards"], len(mine))
            self.assertEqual(s["counted"] + s["ceilings"] + s["shared"] + s["unpublished"] + sum(1 for a in mine if X.share_kind(a) == "other"), s["awards"])

    def test_the_app_counts_a_company_total_the_same_way(self):
        """BS.shareKind and BS.companySums (app/js/core.js, app/js/screens/companies.js) on these rows give the export's totals."""
        current = [a for a in self.rows if a["date"] <= self.today]
        sup = {s["id"]: s for s in X.suppliers_from(current)}
        js = r"""
global.window = globalThis; global.I = () => ''; global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
require(process.argv[1] + '/app/js/core.js'); window.BS.route = () => {}; window.BS.billing = { awardSince: () => null };
require(process.argv[1] + '/app/js/screens/companies.js');
const rows = JSON.parse(require('fs').readFileSync(0, 'utf8')), BS = window.BS, out = {};
const ids = new Set(); rows.forEach(a => a.supplier_ids.forEach(i => ids.add(i)));
ids.forEach(id => { const s = BS.companySums(rows.filter(a => a.supplier_ids.includes(id))); out[id] = [Math.round(s.total * 100), s.counted, s.ceiling, s.shared]; });
process.stdout.write(JSON.stringify(out));
"""
        got = json.loads(subprocess.run(["node", "-e", js, ROOT], input=json.dumps(current), capture_output=True, text=True, check=True).stdout)
        self.assertEqual(set(got), set(sup))
        for i, (total, counted, ceilings, shared) in got.items():
            self.assertEqual((total, counted, ceilings, shared), (round(sup[i]["total"] * 100), sup[i]["counted"], sup[i]["ceilings"], sup[i]["shared"]), i)

    # 3. trades
    def test_trades(self):
        self.assertEqual(self.by(lambda a: a["title"] == "WLC Lot 3 - Electrician")[0]["trades"], ["electrical"])
        for a in self.by(lambda a: a["title"].startswith("Birmingham City Council: Lot ")):
            self.assertEqual(a["trades"], ["civils"], a["title"])
        rm = self.by(lambda a: a["title"] == "Repairs & Maintenance and Planned Works")
        self.assertEqual(len(rm), 1)
        self.assertIn("electrical", rm[0]["trades"])
        self.assertTrue(all(len(a["trades"]) <= 6 for a in self.rows if a["title"].startswith("WLC Lot")), "a lot names its own trade")

    # 4. frameworks
    def test_a_ceiling_is_never_counted_or_own(self):
        for a in self.rows:
            if a["framework"]:
                self.assertFalse(a["counted"], a["title"])
                self.assertIn(X.share_kind(a), ("ceiling", "unpublished"))
        lcp = [a for a in self.rows if a["framework"] and a["value"]]
        self.assertTrue(lcp)

    # 5. dates
    def test_dates(self):
        slip = [r for r in self.stored if str(r.get("date_signed") or "").startswith("0024")][0]
        got = [a for a in self.rows if a["id"] == slip["key"]]
        self.assertEqual(len(got), 1)
        self.assertEqual(got[0]["date"], slip["published"][:10])
        self.assertTrue(all(a["date"] >= X.EARLIEST_AWARD for a in self.rows if a["date"]))
        self.assertFalse([a for a in self.rows if a["date"] > self.today], "no award dated after the day is published")
        self.assertGreaterEqual(self.rep["future_dated_left_out"], 6)

    # review of 21 Dec 2026
    def stored_like(self, **kw):
        r = copy.deepcopy(self.stored[0])
        r.update(kw)
        r["key"] = r["id"] = kw.get("id", "test:" + kw.get("title", "x"))
        r["suppliers"] = [{"name": "Test Firm Ltd", "scale": None}]
        r.pop("trades_rule", None) if "trades_rule" not in kw else None
        return r

    def test_design_codes_and_new_electrical_words_reach_the_exported_trades(self):
        rows = [self.stored_like(title="QS Services for Cladding Remediation Projects.", cpvs=["71324000"], description="Quantity Surveying services"),
                self.stored_like(title="Roofing Programme Consultant", cpvs=["71315200"], description=""),
                self.stored_like(title="Decarbonisation Works - LED Supply & Install", cpvs=["45310000", "31712341"], description=""),
                self.stored_like(title="Walton Street Offices - Solar Panels", cpvs=["50000000"], description="repair solar panels on roof")]
        out = {a["title"]: a["trades"] for a in X.export_awards(rows, self.today)[0]}
        self.assertEqual(out["QS Services for Cladding Remediation Projects."], ["roofing", "design-surveying"])
        self.assertEqual(out["Roofing Programme Consultant"], ["roofing", "design-surveying"])
        self.assertEqual(out["Decarbonisation Works - LED Supply & Install"], ["electrical", "insulation"])
        self.assertEqual(out["Walton Street Offices - Solar Panels"], ["roofing", "electrical"])

    def test_a_row_ingest_tagged_with_this_rule_keeps_its_trades(self):
        from bidscaffold import trades
        mk = lambda i, **kw: self.stored_like(title="WLC Lot 3 - Electrician", id="t:" + i, ocid="o-" + i, url="https://x/" + i,
                                               trades=["electrical", "design-surveying"], **kw)
        same, old, none = mk("same", trades_rule=trades.AWARD_RULE), mk("old", trades_rule="v0"), mk("none")
        rows, _, rep = X.export_awards([same, old, none], self.today)
        got = {a["id"]: a["trades"] for a in rows}
        self.assertEqual(got["t:same"], ["electrical", "design-surveying"])   # from the whole notice at ingest
        self.assertEqual(got["t:old"], ["electrical"])                          # tagged again from the stored row
        self.assertEqual(got["t:none"], ["electrical"])
        self.assertEqual(rep["retagged"].get("kept_from_ingest"), 1)

    def test_order_newest_first(self):
        keys = [(a["date"], a["id"]) for a in self.rows]
        self.assertEqual(keys, sorted(keys, reverse=True))


class Rules(unittest.TestCase):
    def test_award_date(self):
        self.assertEqual(X.award_date({"date_signed": "0024-07-17T00:00:00Z", "published": "2024-07-20T10:00:00Z"}), ("2024-07-20", "published, signed date 0024-07-17 is not a date"))
        self.assertEqual(X.award_date({"date_signed": "2026-03-01", "published": "2026-03-05"}), ("2026-03-01", "signed"))
        self.assertEqual(X.award_date({"published": "2026-03-05"}), ("2026-03-05", "published"))
        self.assertEqual(X.award_date({"date_signed": "0024-07-17"}), ("", "none"))

    def test_lot_title(self):
        self.assertEqual(X.lot_title("LOT-0002. Works between", "Birmingham City Council"), "Birmingham City Council: Lot 2. Works between")
        self.assertEqual(X.lot_title("Lot 1 Eastern", "Network Rail"), "Network Rail: Lot 1. Eastern")
        self.assertEqual(X.lot_title("Lot 3", "B"), "B: Lot 3")
        self.assertEqual(X.lot_title("WLC Lot 3 - Electrician", "West Lothian Council"), "WLC Lot 3 - Electrician")
        self.assertEqual(X.lot_title("Lottery hall roof", "B"), "Lottery hall roof")

    def test_company_key(self):
        self.assertEqual(X.company_key("WSP UK Limited"), X.company_key("Wsp Uk Ltd."))
        self.assertEqual(X.company_key("The Bell Group Ltd"), "bell group")
        self.assertEqual(X.company_key("A & B Builders LLP"), "a and b builders")
        # every trailing legal form goes, however many (real data, 21 Dec: the e2e found these as two companies)
        self.assertEqual(X.company_key("Independent Testing Company Inc Limited"), X.company_key("Independent testing company"))

    def test_awards_dated_the_run_day_are_kept_and_the_next_day_left_out(self):
        """export_data tidy_awards: 'a["date"] > today' (a mutation to >= would drop today's awards)."""
        mk = lambda i, d: dict(id=i, source="fts", _ocid=i, url="https://x/" + i, title="Roof " + i, value=2.0e5, suppliers=["Firm " + i + " Ltd"],
                               buyer="B", framework=False, counted=True, date=d, _published=d, _date_how="signed")
        out, rep = X.tidy_awards([mk("a", "2026-12-20"), mk("b", "2026-12-21"), mk("c", "2026-12-22"), mk("d", "")], "2026-12-21")
        self.assertEqual(sorted(a["id"] for a in out), ["a", "b", "d"])
        self.assertEqual(rep["future_dated_left_out"], 1)

    def test_company_key_keeps_different_company_numbers_apart(self):
        self.assertNotEqual(X.company_key("Smith Builders Ltd (01234567)"), X.company_key("Smith Builders Ltd (07654321)"))
        self.assertEqual(X.company_key("Smith Builders Ltd (01234567)"), X.company_key("SMITH BUILDERS LTD (01234567)"))
        rows = [dict(suppliers=["Smith Builders Ltd (01234567)"]), dict(suppliers=["Smith Builders Ltd (07654321)"])]
        X.name_companies(rows)
        self.assertNotEqual(rows[0]["supplier_ids"], rows[1]["supplier_ids"])
        self.assertEqual([r["suppliers"][0] for r in rows], ["Smith Builders Ltd (01234567)", "Smith Builders Ltd (07654321)"])

    def test_company_key_of_a_non_latin_name_is_never_empty(self):
        a, b = "\u682a\u5f0f\u4f1a\u793e\u5927\u6797\u7d44", "\u0395\u039b\u039b\u0391\u039a\u03a4\u03a9\u03a1 \u0391.\u0395."
        self.assertTrue(X.company_key(a) and X.company_key(b))
        self.assertNotEqual(X.company_key(a), X.company_key(b))
        self.assertEqual(X.company_key(b), X.company_key("\u03b5\u03bb\u03bb\u03b1\u03ba\u03c4\u03c9\u03c1  \u03b1.\u03b5."))   # case and spaces still fold
        rows = [dict(suppliers=[a]), dict(suppliers=[b]), dict(suppliers=["Kier Ltd"])]
        X.name_companies(rows)
        self.assertEqual(len({r["supplier_ids"][0] for r in rows}), 3)
        self.assertEqual([r["suppliers"][0] for r in rows], [a, b, "Kier Ltd"])

    def test_placeholder_names_do_not_swallow_real_companies(self):
        for n in ("Multiple Solutions Ltd", "NA Construction Ltd", "TBC Construction", "Various Electrical Ltd", "Nationwide Roofing Ltd", "Multiplex Construction Europe Ltd",
                  "\u7855\u8f6f\uff08\u4e0a\u6d77\uff09\u8f6f\u4ef6\u8d38\u6613\u6709\u9650\u516c\u53f8", "3M"):
            self.assertIsNone(X.PLACEHOLDER_SUPPLIER.search(n), n)
        # real placeholder "names" in the store on 21 Dec 2026
        for n in ("Various", "N/A", "n/a", "Multiple", "TBC", "Multiple contractors", "Various Providers", "N/A - project abandoned",
                  "N/A - Did not proceed.", "Various Building and Design Reactive Repairs works", "As per attachment",
                  "A list of successful suppliers can be found in the attachments a", "Refer to CAN 2023-013390",
                  "Full list of successful suppliers is available on Contracts Finder", "See attached spreadsheet for call off data", ".", " - "):
            self.assertIsNotNone(X.PLACEHOLDER_SUPPLIER.search(n), n)

    def test_text_file_count_follows_the_size(self):
        small = {"fts:%d" % i: ["x" * 100] for i in range(100)}
        self.assertEqual(X.text_file_count(small), X.TEXT_FILES)
        big = {"fts:%d" % i: ["x" * 1500] for i in range(30000)}        # about 46 MB of text
        n = X.text_file_count(big)
        self.assertGreater(n, X.TEXT_FILES)
        per = {}
        for k, v in big.items():
            f = X.text_file(k, n)
            per[f] = per.get(f, 0) + X.text_entry_bytes(k, v)
        self.assertLessEqual(max(per.values()), X.TEXT_FILE_MOST)
        self.assertLess(X.TEXT_FILE_MOST, 400 * 1024)                     # the real-state test's limit, with room for growth
        self.assertGreater(X.text_file_count({k: v for k, v in list(big.items())[:20000]}), X.TEXT_FILES)
        self.assertLessEqual(X.text_file_count({k: v for k, v in list(big.items())[:20000]}), n)

    def test_share_kind(self):
        self.assertEqual(X.share_kind({"value": 5, "framework": True, "counted": False, "suppliers": ["a"]}), "ceiling")
        self.assertEqual(X.share_kind({"value": 5, "framework": False, "counted": True, "suppliers": ["a", "b"]}), "shared")
        self.assertEqual(X.share_kind({"value": 5, "framework": False, "counted": True, "suppliers": ["a"]}), "own")
        self.assertEqual(X.share_kind({"value": None, "framework": False, "counted": False, "suppliers": ["a"]}), "unpublished")
        self.assertEqual(X.share_kind({"value": 5, "framework": False, "counted": False, "suppliers": ["a"]}), "other")


class TextFiles(unittest.TestCase):
    """The award text files grow in number with their size; read_awards and the app (BS.textFile, from index.json's
    text_files) find every award's text in them."""
    def test_more_text_files_when_the_text_is_large_and_the_app_finds_them(self):
        import shutil
        import tempfile
        with open(SLICE, encoding="utf-8") as fh:
            d = json.load(fh)
        rows = [{"id": r["key"], "title": r["title"], "buyer": r.get("buyer") or "", "buyer_id": "", "regions": [], "trades": [], "value": None,
                 "counted": False, "framework": False, "date": "2026-01-01", "suppliers": [], "supplier_ids": [], "url": "",
                 "description": (r.get("description") or "x") * 3, "method": "Open", "source": "fts", "source_name": "Find a Tender"} for r in d["rows"]]
        import contextlib
        import io
        tmp = tempfile.mkdtemp()
        old = X.TEXT_FILE_MOST
        try:
            with contextlib.redirect_stdout(io.StringIO()):
                ix64 = X.publish_awards(rows, os.path.join(tmp, "a"), X.abroad_rule())
                X.TEXT_FILE_MOST = 4 * 1024
                ix = X.publish_awards(rows, os.path.join(tmp, "b"), X.abroad_rule())
        finally:
            X.TEXT_FILE_MOST = old
        try:
            self.assertEqual(ix64["text_files"], X.TEXT_FILES)
            n = ix["text_files"]
            self.assertGreater(n, X.TEXT_FILES)
            text = os.path.join(tmp, "b", "awards", "text")
            self.assertEqual(sorted(os.listdir(text)), sorted("%02d.json" % i for i in range(n)))
            self.assertLessEqual(max(os.path.getsize(os.path.join(text, f)) for f in os.listdir(text)), 4 * 1024)
            self.assertLess(n, X.TEXT_FILES_MOST)
            self.assertEqual(X.read_awards(os.path.join(tmp, "b")), X.read_awards(os.path.join(tmp, "a")))
            js = r"""
global.window = globalThis; global.I = () => ''; global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
require(process.argv[1] + '/app/js/core.js'); require(process.argv[1] + '/app/js/data.js');
const q = JSON.parse(require('fs').readFileSync(0, 'utf8')); window.BS.data.awardsIndex = { text_files: q.n };
process.stdout.write(JSON.stringify(q.ids.map(window.BS.textFile)));
"""
            ids = [r["id"] for r in rows]
            got = json.loads(subprocess.run(["node", "-e", js, ROOT], input=json.dumps({"n": n, "ids": ids}), capture_output=True, text=True, check=True).stdout)
            self.assertEqual(got, ["awards/text/" + X.text_file(i, n) for i in ids])
            for i, f in zip(ids, got):
                with open(os.path.join(tmp, "b", "awards", f.split("/", 1)[1] + ".json"), encoding="utf-8") as fh:
                    self.assertIn(i, json.load(fh)["rows"])
        finally:
            shutil.rmtree(tmp)


if __name__ == "__main__":
    unittest.main()
