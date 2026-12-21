"""Tests for the bid suggester, rules version: tools/bid_cards.py (batch C3; design/bidly/BID-SUGGESTER-DESIGN.md).

    SERVICE_DIR=<unpacked service> python3 -m unittest discover -s tools -p "test_*.py"

Synthetic award rows test each rule (classing, shape, the ladder, the statistics, the tiers, the verdict, the wording);
tools/test_data/bid-cards-real-slice.json (real tenders and award rows from the repo's state of 20 Dec 2026) and, when the
repository's state/ is present (as in the deploy workflow), the whole real state check the three tenders Shane saw.
Every test passes its own "today".
"""
import datetime as dt
import importlib.util
import json
import math
import os
import re
import shutil
import statistics
import subprocess
import sys
import tempfile
import unittest

TOOLS = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(TOOLS)
SERVICE = os.environ.get("SERVICE_DIR") or os.path.join(ROOT, "service")


def module(name):
    spec = importlib.util.spec_from_file_location(name, os.path.join(TOOLS, name + ".py"))
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


B = module("bid_cards")
X = module("export_data")
ABROAD = X.abroad_rule(os.path.join(ROOT, "app", "js", "core.js"))
sys.path.insert(0, SERVICE)
from bidscaffold.trades import TRADES  # noqa: E402

TAX = B.taxonomy(TRADES)
TODAY = "2026-12-20"
UHI = "fts:tender:ocds-h6vhtk-07b602"
HHP = "fts:tender:ocds-h6vhtk-07d3e5"
SBA = "fts:tender:ocds-h6vhtk-07ca9d"


def ago(n, today=TODAY):
    return (dt.date.fromisoformat(today) - dt.timedelta(days=n)).isoformat()


def aw(i, value, est=None, **kw):
    """A synthetic exported award row: a roofing job in Scotland."""
    a = {"id": f"fts:ocds-x-{i:05d}:1", "title": f"Roof repairs {i}", "buyer": f"Buyer {i % 4}", "regions": ["Scotland"], "trades": ["roofing"],
         "value": value, "counted": True, "framework": False, "date": ago(30 + i), "url": f"https://www.find-tender.service.gov.uk/Notice/{i:06d}-2026",
         "source": "cf", "cpv": "45261910", "suppliers": [f"Roofer {i % 5} Ltd"], "description": ""}
    if est:
        a["estimate"] = est
    a.update(kw)
    return a


def tender(**kw):
    t = {"id": "t:1", "title": "Roof repairs at the depot", "buyer": "Buyer 1", "regions": ["Scotland"], "trades": ["roofing"], "value": 100000,
         "deadline": "2027-01-20T12:00:00Z", "cpv": "45261910", "description": "Roof repairs.", "lots": 0}
    t.update(kw)
    return t


def ratios_pool(n=30, spread=0.15, **kw):
    """n roofing awards whose own estimates are independent: award / estimate from about 0.85 to 1.15."""
    return [aw(i, round(100000 * (1 - spread + 2 * spread * i / max(n - 1, 1))), est=100000, **kw) for i in range(n)]


def card(t, awards, today=TODAY):
    _pool, _left, pools = B.pool_of(awards, today, ABROAD, TAX)
    return B.card_for(t, pools, today, ABROAD, TAX, {"n": 10, "hit": 0.8})


def lines(c):
    s = c["say"]
    return [s["price"]] + s["reasons"] + s["proves"] + s["suggests"] + s["cannot"] + s["check"] + s["change"]


class Classing(unittest.TestCase):
    def test_works_land_consultancy_supplies_services(self):
        cases = [("Acquisition of New Affordable Housing (Almond Valley, Perth)", "45211300", "land"),
                 ("Acquisition of land for affordable housing \u2013 Hillside, Aberdour", "45211300", "land"),
                 ("HBBC Disposal of Land for Crematorium Development", "45100000", "land"),
                 ("Multi Storey Development Single Building Assessments", "71315300", "consultancy"),
                 ("Structural Surveys and Ongoing Monitoring", "45000000", "consultancy"),
                 ("Mould Surveys, Cleans and Remedial Works - Lot 5", "45453000", "works"),
                 ("Asbestos Works (Removal, Survey and Testing)", "45262660", "works"),
                 ("Roofing Repairs, Maintenance and Associated Scaffolding Services Panel", "44112500", "works"),
                 ("Supply of kitchens", "39141000", "supplies"),
                 ("Grounds Maintenance (Grass Cutting, Pruning, Weed Control)", "77314000", "services"),
                 ("Provision of Roofing Services", "45261910", "works"),
                 ("Framework Agreement for Facilities Management Repair and Maintenance", "71313410", "works")]
        for title, cpv, want in cases:
            self.assertEqual(B.work_class(title, "", [cpv]), want, title)

    def test_notice_facts_read_the_call_off_wording(self):
        f = B.notice_facts("Provision of Roofing Services", "small works projects up to a maximum individual value of GBP15,000. Works will be instructed on an "
                           "as-required basis. Annual spend for the whole contract is anticipated to be GBP70K - 80K, however, there is no specific guarantee of work.")
        self.assertEqual((f["framework"], f["job_cap"], f["annual_low"], f["annual_high"], f.get("no_guarantee")), (True, 15000, 70000, 80000, True))
        self.assertFalse(B.notice_facts("Roof repairs at the depot", "Replace the roof covering of one building.")["framework"])
        self.assertTrue(B.notice_facts("Cyclical Painterwork Contract", "")["term"])
        self.assertTrue(B.notice_facts("Gas Servicing 2027-2030", "")["term"])
        self.assertFalse(B.notice_facts("School roof 2026/27", "")["term"])
        w = B.notice_facts("x", "Tenders will be scored 60% quality and 40% price.")["weights"]
        self.assertEqual((w["quality"], w["price"]), (60, 40))


class Rows(unittest.TestCase):
    def test_duplicates_are_one_row_and_counted(self):
        a = aw(1, 120000, est=130000)
        b = dict(a, id="fts:111-2026", url="https://www.find-tender.service.gov.uk/Notice/111-2026")   # the same award, older row style
        c = dict(a, id="fts:ocds-x-00001:1")                                                          # the same ocid and value
        pool, left = B.prepare([a, b, c, aw(2, 90000)], TODAY, ABROAD, TAX)
        self.assertEqual(len(pool), 2)
        self.assertEqual(left["duplicates merged"], 2)

    def test_an_estimate_that_repeats_the_award_is_not_an_estimate(self):
        pool, _ = B.prepare([aw(1, 100000, est=100000), aw(2, 90000, est=100000), aw(3, 90000, est=1)], TODAY, ABROAD, TAX)
        est = {r["id"][-7:]: r["est"] for r in pool}
        self.assertEqual(est, {"00001:1": None, "00002:1": 100000, "00003:1": None})

    def test_window_currency_abroad_future(self):
        rows = [aw(1, 9e4), aw(2, 9e4, date=ago(1200)), aw(3, 9e4, currency="EUR"), aw(4, 9e4, title="Roof repairs in Cyprus"), aw(5, 9e4, date="2027-03-01")]
        pool, left = B.prepare(rows, TODAY, ABROAD, TAX)
        self.assertEqual([r["id"] for r in pool], [rows[0]["id"]])
        self.assertEqual((left["outside the 36 months"], left["another currency"], left["work outside the UK"]), (2, 1, 1))

    def test_shapes_term_framework_lots(self):
        rows = [aw(1, 9e4, framework=True, counted=False), aw(2, 9e4, contract_start="2025-01-01", contract_end="2028-01-01"),
                aw(3, 9e4, title="Roofing Term Contract"), aw(4, 9e4, id="fts:000004-2026", _lots=3), aw(5, 9e4)]
        pool, _ = B.prepare(rows, TODAY, ABROAD, TAX)
        self.assertEqual(sorted(r["shape"] for r in pool), ["framework", "job", "lots", "term", "term"])


class Statistics(unittest.TestCase):
    def test_log_median_and_mad(self):
        med, s = B.log_stats([1, 10, 100])
        self.assertAlmostEqual(med, math.log(10))
        self.assertAlmostEqual(s, 1.4826 * math.log(10))
        self.assertEqual([B.quantile(list(range(1, 10)), q) for q in (0, .25, .5, .75, 1)], [1, 3, 5, 7, 9])
        self.assertEqual(B.quantile([10, 20, 30, 40], .5), statistics.median([10, 20, 30, 40]))

    def test_shrinkage_weight_and_the_80_percent_range(self):
        narrow, wide = [1.0] * 8, [2.0] * 100
        r = B.estimate_range(narrow, wide, k=8, cal=1.0)
        self.assertAlmostEqual(r["w"], 0.5)
        self.assertAlmostEqual(r["mid"], math.exp(0.5 * math.log(2)))           # half way, in logs
        r0 = B.estimate_range(narrow, wide, k=0, cal=1.0)
        self.assertAlmostEqual(r0["mid"], 1.0)                                   # k = 0: no shrinkage
        xs = [0.8, 0.9, 0.95, 1.0, 1.0, 1.05, 1.1, 1.2, 1.3, 0.85]
        r = B.estimate_range(xs, xs, k=0, cal=1.0)
        s = B.log_stats(xs)[1] * math.sqrt(1 + 1 / 10)
        self.assertAlmostEqual(math.log(r["hi"] / r["mid"]), 1.2816 * s, places=6)
        self.assertAlmostEqual(math.log(r["q3"] / r["q1"]), 2 * 0.6745 * s, places=6)

    def test_k_and_cal_are_the_backtest_choice(self):
        self.assertEqual((B.SHRINK_K, B.CAL, B.MIN_N, B.MAX_SPREAD), (32, 1.3, 8, 3.0))


class Ladder(unittest.TestCase):
    def test_first_rung_with_eight_is_used_and_recorded(self):
        rows = ratios_pool(12, regions=["Scotland"])
        c = card(tender(), rows)
        self.assertEqual((c["tier"], c["rung"], c["method"], c["n"]), ("range", "2", "ratio", 12))
        self.assertIn({"id": "rung", "v": "2", "unit": "text", "label": "ladder rung used: the same work, region and size"}, c["ledger"])

    def test_same_buyer_rung_then_country_then_uk(self):
        rows = ratios_pool(9, buyer="Buyer 1") + ratios_pool(3, regions=["Wales"])
        for i, r in enumerate(rows):
            r["id"] = f"fts:ocds-y-{i:05d}:1"
        self.assertEqual(card(tender(), rows)["rung"], "1")
        london = [dict(r, regions=["North West"]) for r in ratios_pool(10)]
        self.assertEqual(card(tender(regions=["London"]), london)["rung"], "3a")         # England, not London
        self.assertEqual(card(tender(regions=["Wales"]), ratios_pool(10))["rung"], "3b")  # all of the UK

    def test_a_long_trade_tag_list_is_not_the_same_work(self):
        """A 9-trade framework tag says roofing, but neither its code nor its title does: not roofing work."""
        rows = [aw(i, 100000, est=110000, title=f"Water treatment works {i}", cpv="45252100", trades=["roofing", "civils", "building"]) for i in range(20)]
        c = card(tender(), rows)
        self.assertNotIn(c["tier"], ("range", "median"))
        self.assertEqual(c["evidence"]["used"], [])

    def test_size_band_from_the_estimate(self):
        rows = ratios_pool(10) + [dict(r, id=r["id"] + "b", value=r["value"] * 50, estimate=5_000_000) for r in ratios_pool(10)]
        c = card(tender(value=100000), rows)
        self.assertEqual(c["n"], 10)
        self.assertTrue(all(r[5] == 100000 for r in c["evidence"]["used"]))

    def test_other_classes_are_left_out_by_tag_never_used(self):
        rows = ratios_pool(10) + [aw(100 + i, 80000, title=f"Roof condition survey {i}", trades=["roofing", "design-surveying"]) for i in range(4)] + \
            [aw(200, 2_000_000, title="Acquisition of homes with roof works")]
        c = card(tender(), rows)
        self.assertEqual(c["left_out"], {"consultancy or survey awards": 4, "land or property purchases": 1})
        self.assertTrue(all("survey" not in r[1].lower() for r in c["evidence"]["used"]))

    def test_frameworks_and_term_contracts_are_set_apart(self):
        rows = ratios_pool(10) + [aw(300, 4_000_000, framework=True, counted=False, title="Roofing framework"), aw(301, 900000, title="Roofing Term Contract", estimate=None)]
        c = card(tender(), rows)
        self.assertEqual(c["evidence"]["apart_n"], 2)
        self.assertEqual(sorted(r[8] for r in c["evidence"]["apart"]), ["framework ceiling", "term contract"])
        self.assertEqual(c["n"], 10)


class Tiers(unittest.TestCase):
    def test_never_a_range_under_eight(self):
        c = card(tender(), ratios_pool(7))
        self.assertIsNone(c["range"])
        self.assertIn(c["tier"], ("few", "none"))
        self.assertEqual(c["confidence"], "low")

    def test_no_range_without_an_estimate_or_from_values_alone(self):
        rows = [aw(i, 100000 + 1000 * i) for i in range(20)]     # tight values, but no independent estimates
        for t in (tender(value=None), tender()):
            c = card(t, rows)
            self.assertEqual((c["tier"], c["range"], c["confidence"]), ("median", None, "low"))
            self.assertTrue(c["mid"])

    def test_loose_ratios_are_low_confidence(self):
        rows = [aw(i, 100000 * (0.2 if i % 2 else 4), est=100000) for i in range(20)]
        c = card(tender(), rows)
        self.assertEqual((c["tier"], c["range"], c["confidence"]), ("median", None, "low"))

    def test_framework_is_never_worth_a_bid(self):
        t = tender(value=240000, title="Provision of Roofing Services", lots=4,
                   description="Small works projects up to a maximum individual value of GBP15,000. There is no specific guarantee of work.")
        c = card(t, ratios_pool(30))
        self.assertEqual((c["tier"], c["verdict"], c["range"]), ("framework", "maybe", None))
        self.assertIn("{stat:job_cap}", c["say"]["reasons"][0])
        whole = card(tender(title="Building Framework 2027-2032", value=50_000_000), ratios_pool(30))
        self.assertNotEqual(whole["verdict"], "go")

    def test_consultancy_tender_is_compared_with_consultancy_only(self):
        rows = ratios_pool(20) + [aw(400 + i, 30000 + i * 100, est=32000, title=f"Building condition survey {i}", cpv="71315300", trades=["design-surveying"]) for i in range(12)]
        c = card(tender(title="Single Building Assessments", cpv="71315300", trades=["roofing", "design-surveying"], value=30000), rows)
        self.assertEqual(c["class"], "consultancy")
        self.assertTrue(c["evidence"]["used"] and all("survey" in r[1] for r in c["evidence"]["used"]))
        self.assertNotEqual(c["verdict"], "go")

    def test_verdict_reasons_closed_abroad_tight_budget(self):
        self.assertEqual(card(tender(deadline="2026-12-01T12:00:00Z"), ratios_pool(12))["verdict"], "no-go")
        self.assertEqual(card(tender(title="Roof repairs in Cyprus"), ratios_pool(12))["tier"], "abroad")
        ok = card(tender(), ratios_pool(12))
        self.assertEqual((ok["verdict"], ok["tier"]), ("go", "range"))
        self.assertTrue(ok["say"]["reasons"])

    def test_scotland_cards_say_pcs_is_not_loaded(self):
        self.assertTrue(any("Public Contracts Scotland" in x for x in card(tender(), ratios_pool(12))["say"]["cannot"]))
        self.assertFalse(any("Public Contracts Scotland" in x for x in card(tender(regions=["Wales"]), ratios_pool(12))["say"]["cannot"]))


class BatchM(unittest.TestCase):
    """Batch M (Shane's live test, 21 Dec 2026): the reason code behind every verdict, other named work and size outliers
    are not similar, a framework's comparables are real jobs, the likely incumbent, the age claim as measured."""

    def test_reason_codes_in_the_card_and_the_short_card(self):
        fw = card(tender(value=240000, title="Provision of Roofing Services", description="Jobs up to a maximum individual value of GBP15,000. There is no specific guarantee of work."), ratios_pool(30))
        cases = [(card(tender(), ratios_pool(12)), "go", "clear-price"), (fw, "maybe", "framework"),
                 (card(tender(deadline="2026-12-01T12:00:00Z"), ratios_pool(12)), "no-go", "closed"),
                 (card(tender(title="Roof repairs in Cyprus"), ratios_pool(12)), "no-go", "abroad"),
                 (card(tender(), ratios_pool(7)), "maybe", "few-awards"),
                 (card(tender(value=None), [aw(i, 100000 + 1000 * i) for i in range(20)]), "maybe", "no-ratio"),
                 (card(tender(), [aw(i, 100000 * (0.2 if i % 2 else 4), est=100000) for i in range(20)]), "maybe", "spread"),
                 (card(tender(value=40000), [aw(i, 100000, est=60000) for i in range(12)]), "maybe", "tight-budget")]
        for c, v, why in cases:
            self.assertEqual((c["verdict"], c["why"]), (v, why), c["say"]["reasons"])
            self.assertIn(c["why"], B.REASONS)
            short = B.summary(c)
            self.assertEqual((short["verdict"], short["why"]), (v, why))
        self.assertEqual((fw["cap"], fw["ng"], B.summary(fw)["cap"], B.summary(fw)["ng"]), (15000.0, True, 15000.0, True))
        self.assertEqual((cases[0][0]["cap"], cases[0][0]["ng"]), (None, False))
        sba = card(tender(title="Single Building Assessments", cpv="71315300", trades=["roofing", "design-surveying"], value=30000),
                   ratios_pool(20) + [aw(400 + i, 30000 + i * 100, est=32000, title=f"Building condition survey {i}", cpv="71315300", trades=["design-surveying"]) for i in range(12)])
        self.assertEqual((sba["verdict"], sba["why"]), ("maybe", "not-works"))
        # the first step down names the reason: a consultancy tender with too few awards is "not-works", not "few-awards"
        thin = card(tender(title="Roof condition survey", cpv="71315300", trades=["design-surveying"], value=30000), [aw(400 + i, 30000, est=32000, title=f"Condition survey {i}", cpv="71315300", trades=["design-surveying"]) for i in range(3)])
        self.assertEqual((thin["verdict"], thin["why"], thin["tier"]), ("maybe", "not-works", "few"))

    def test_other_named_work_is_never_similar(self):
        """Solar PV and demolition share roofing's and drainage's CPV codes (45261215, 45111): their awards were 'similar'."""
        other = [aw(600 + i, 100000, est=80000, title=t, cpv="45261215", date=ago(10 + i)) for i, t in enumerate(
            ["Solar PV installation at the depot", "Photovoltaic panels on the school roof", "Demolition of the old roof store", "Hard FM services contract", "Facilities Management Provision", "EV charging points and roof works"])]
        c = card(tender(), ratios_pool(12) + other)
        titles = [r[1] for r in c["evidence"]["used"] + c["evidence"]["apart"]]
        self.assertFalse([t for t in titles if re.search(r"solar|photovoltaic|demoli|FM|facilities|EV", t, re.I)], titles)
        self.assertEqual(c["left_out"].get("awards naming other work"), 6)
        self.assertTrue(any("{stat:x_other}" in x for x in c["say"]["proves"]))
        solar = card(tender(title="Solar PV installation on the library roof", description="Supply and install solar PV."), ratios_pool(12) + other)
        self.assertTrue(any(re.search(r"solar|photovoltaic", r[1], re.I) for r in solar["evidence"]["used"]))
        self.assertEqual(B.other_work("Roof replacement and Solar PV"), frozenset({"solar PV"}))
        self.assertEqual(B.other_work("Re-roofing of the library"), frozenset())

    def test_size_outliers_are_not_similar(self):
        rows = [aw(i, 90000 + 1000 * i) for i in range(12)] + [aw(700, 325_000_000, title="Roofing works programme"), aw(701, 190_000_000, title="Roof works package")]
        c = card(tender(value=None), rows)
        self.assertEqual(c["tier"], "median")
        self.assertFalse([r for r in c["evidence"]["used"] if r[4] and r[4] > 20_000_000])
        self.assertLess(c["mid"], 200000)
        self.assertEqual(B.no_outliers([{"value": v} for v in (100, 110, 120, 5000)]), [{"value": 100}, {"value": 110}, {"value": 120}])
        self.assertEqual(len(B.no_outliers([{"value": 100}, {"value": 9e9}])), 2)   # too few to judge: kept

    def test_a_frameworks_comparables_are_real_jobs_and_ceilings_are_apart(self):
        rows = [aw(i, 50000 + 1000 * i, title=f"Re-roofing job {i}") for i in range(10)] + [
            aw(800, 40_000_000, framework=True, counted=False, title="Roofing framework (ceiling)", suppliers=["Big Frame Ltd"], date=ago(40)),
            aw(801, 9_000_000, title="Roofing term contract", contract_start="2025-01-01", contract_end="2029-01-01", suppliers=["Term Co"], date=ago(41))]
        c = card(tender(title="Roofing framework 2027", value=2_000_000, description="Framework agreement. Call-offs up to £50k each."), rows)
        self.assertEqual(c["tier"], "framework")
        used = c["evidence"]["used"]
        self.assertEqual(len(used), 10)
        self.assertTrue(all(r[8] == "single job" and r[4] < 1_000_000 for r in used), used)
        self.assertEqual(sorted(r[8] for r in c["evidence"]["apart"]), ["framework ceiling", "term contract"])
        self.assertFalse(any(r[3] in ("Big Frame Ltd", "Term Co") for r in used))

    def test_the_likely_incumbent(self):
        rows = ratios_pool(12) + [aw(1, 120000, est=100000, buyer="Buyer 1", suppliers=["Incumbent Roofing Ltd"], date=ago(5), id="fts:ocds-x-inc:1", url="https://www.find-tender.service.gov.uk/Notice/999999-2026")]
        c = card(tender(buyer="Buyer 1"), rows)
        self.assertEqual(c["incumbent"]["winner"], "Incumbent Roofing Ltd")
        self.assertEqual(c["incumbent"]["date"], ago(5))
        self.assertTrue(any("{stat:incumbent}" in x for x in c["say"]["proves"]))
        self.assertNotIn("incumbent", card(tender(buyer="Nobody Before"), ratios_pool(12)))

    def test_the_age_claim_is_what_it_measures(self):
        """'Half the similar awards are more than 18 months old' is said only when the median award is more than 18 calendar
        months old (548 days on 20 Dec 2026, not the 540 batch M first used: 6 real cards said it at a median of 542 to 546 days)."""
        CLAIM = "half the similar awards are more than 18 months old"
        self.assertEqual(B.age_old_days("2026-12-20"), 548)
        self.assertEqual(B.age_old_days("2026-12-21"), 548)
        self.assertEqual(B.AGE_OLD_DAYS, 548)
        self.assertEqual(B.age_old_days("2027-07-01"), 546)    # 1 Jan 2026
        self.assertEqual(B.age_old_days("2028-09-01"), 550)    # 1 Mar 2027, over a leap February
        self.assertEqual(B.age_old_days("2027-08-31"), 549)    # 28 Feb 2026 (no 31 Feb)

        def months18(today):
            t = dt.date.fromisoformat(today)
            y, m = divmod(t.year * 12 + t.month - 1 - 18, 12)
            for d in range(t.day, 0, -1):
                try:
                    return dt.date(y, m + 1, d)
                except ValueError:
                    pass

        for today in (TODAY, "2026-12-21", "2027-07-01", "2027-08-31", "2028-09-01"):   # awards before 2025 are never compared
            for mid in (500, 540, 542, 546, 547, 548, 549, 550, 551, 560, 600):
                rows = [aw(i, round(100000 * (0.95 + 0.01 * i)), est=100000, date=ago(mid - 5 + i, today)) for i in range(11)]
                c = card(tender(), rows, today)
                ages = sorted((dt.date.fromisoformat(today) - dt.date.fromisoformat(r[6])).days for r in c["evidence"]["used"])
                med = statistics.median(ages)
                older = dt.date.fromisoformat(today) - dt.timedelta(days=med) < months18(today)
                self.assertGreaterEqual(len(ages), 8, (today, mid))
                self.assertEqual(CLAIM in c["confidence_why"], older, (today, mid, med, c["confidence_why"]))
        fresh = card(tender(), ratios_pool(12))
        self.assertNotIn(CLAIM, fresh["confidence_why"])
        self.assertFalse(any("year and a half" in x for x in fresh["confidence_why"]))


class Wording(unittest.TestCase):
    def test_no_literal_number_and_every_placeholder_in_the_ledger(self):
        rows = ratios_pool(25) + [aw(500, 4e6, framework=True, counted=False, bids=5, price_weight=40)]
        for t in (tender(), tender(value=None), tender(title="Roofing framework", description="as-required basis, no guarantee of work, jobs up to £10k"),
                  tender(lots=3, description="Scored 70% quality and 30% price."), tender(deadline="2026-01-01T00:00:00Z")):
            c = card(t, rows)
            ids = {x["id"] for x in c["ledger"]}
            for line in lines(c):
                self.assertFalse(re.search(r"\d", re.sub(r"\{stat:[a-z0-9_]+\}", "", line)), line)
                self.assertTrue(set(re.findall(r"\{stat:([a-z0-9_]+)\}", line)) <= ids, line)
                B.fill(line, c["ledger"])

    def test_fill_formats_as_the_app(self):
        L = [{"id": "a", "v": 86181.4, "unit": "gbp"}, {"id": "b", "v": 1_400_000, "unit": "gbp"}, {"id": "c", "v": 92.4, "unit": "pct"}, {"id": "d", "v": "2025-09-14", "unit": "date"},
             {"id": "e", "v": 6.5, "unit": "count"}, {"id": "f", "v": 4.0, "unit": "count"}, {"id": "g", "v": 7500, "unit": "gbp"}]
        self.assertEqual(B.fill("{stat:a} {stat:b} {stat:c} {stat:d} {stat:e} {stat:f} {stat:g}", L), "£86k £1.4m 92% 14 Sep 2025 6.5 4 £7,500")


class Backtest(unittest.TestCase):
    def test_backtest_holds_out_each_award_and_reports_out_of_sample(self):
        rows = ratios_pool(60, spread=0.2)
        r = B.backtest(rows, TODAY, ABROAD, TAX, ks=(0, 32), cals=(1.0, 1.3))
        self.assertEqual(r["cases"], 60)
        self.assertGreater(r["all"]["n"], 40)
        self.assertGreaterEqual(r["all"]["hit"], 0.7)
        self.assertIn(r["chosen"]["k"], (0, 32))
        self.assertIn("chosen_held_out_half", r)


class RealSlice(unittest.TestCase):
    """tools/test_data/bid-cards-real-slice.json through export_data.py --cards, as the app's test data is made."""

    @classmethod
    def setUpClass(cls):
        with open(os.path.join(TOOLS, "test_data", "bid-cards-real-slice.json"), encoding="utf-8") as fh:
            sl = json.load(fh)
        cls.tmp = tempfile.mkdtemp(prefix="bidly-cards-")
        for name, data in (("awards", sl["awards"]), ("tenders", sl["tenders"]), ("meta", {"coverage": sl["coverage"], "updated": sl["today"] + "T00:27:18Z"})):
            with open(os.path.join(cls.tmp, name + ".json"), "w", encoding="utf-8") as fh:
                json.dump(data, fh)
        r = subprocess.run([sys.executable, "-I", os.path.join(TOOLS, "export_data.py"), "--cards", cls.tmp, "--today", sl["today"]],
                           capture_output=True, text=True, env=dict(os.environ, SERVICE_DIR=SERVICE))
        assert r.returncode == 0, r.stderr
        with open(os.path.join(cls.tmp, "bid-cards.json"), encoding="utf-8") as fh:
            cls.idx = json.load(fh)

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def get(self, tid):
        with open(os.path.join(self.tmp, "bid-cards", self.idx["cards"][tid]["f"] + ".json"), encoding="utf-8") as fh:
            return json.load(fh)

    def test_the_three_cases(self):
        uhi, hhp, sba = self.get(UHI), self.get(HHP), self.get(SBA)
        self.assertEqual((uhi["tier"], uhi["verdict"], uhi["range"]), ("framework", "maybe", None))
        self.assertTrue(B.fill(uhi["say"]["reasons"][0], uhi["ledger"]).startswith(
                         "A framework or call-off arrangement: jobs are up to £15k each, no work is guaranteed, the buyer expects to spend £70k to £80k a year. Work co"))
        self.assertEqual((hhp["tier"], hhp["verdict"], hhp["range"]), ("framework", "maybe", None))
        self.assertEqual((sba["class"], sba["range"]), ("consultancy", None))
        self.assertNotEqual(sba["verdict"], "go")

    def test_who_won_rows_are_the_cards_own_and_link_to_notices(self):
        for tid in self.idx["cards"]:
            c = self.get(tid)
            for r in c["evidence"]["used"] + c["evidence"]["apart"]:
                self.assertRegex(r[7], r"^https://www\.(find-tender|contractsfinder)\.service\.gov\.uk/")

    def test_index_is_small_and_has_the_rules(self):
        self.assertEqual(self.idx["rules"]["min_n"], 8)
        self.assertTrue(self.idx["rules"]["taxonomy"])
        self.assertLess(os.path.getsize(os.path.join(self.tmp, "bid-cards.json")), 200 * 1024)


@unittest.skipUnless(os.path.isdir(os.path.join(ROOT, "state", "notices")), "the repository's state/ is not here")
def load_export():
    spec = importlib.util.spec_from_file_location("export_data", os.path.join(TOOLS, "export_data.py"))
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


class RealState(unittest.TestCase):
    """The whole real state (in the repository and in the deploy workflow): the three cases and the backtest."""

    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp(prefix="bidly-real-")
        for d in ("app", "tools", "state"):
            shutil.copytree(os.path.join(ROOT, d), os.path.join(cls.tmp, d), ignore=shutil.ignore_patterns("tests", "__pycache__", "data") if d == "app" else None)
        os.makedirs(os.path.join(cls.tmp, "app", "data"), exist_ok=True)
        env = dict(os.environ, SERVICE_DIR=SERVICE)
        r = subprocess.run([sys.executable, "-I", os.path.join(cls.tmp, "tools", "export_data.py")], capture_output=True, text=True, env=env)
        assert r.returncode == 0, r.stderr
        with open(os.path.join(cls.tmp, "app", "data", "bid-cards.json"), encoding="utf-8") as fh:
            cls.idx = json.load(fh)

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def test_cases_and_rules_on_every_card(self):
        cards = self.idx["cards"]
        if UHI in cards:
            self.assertEqual((cards[UHI]["tier"], cards[UHI]["verdict"]), ("framework", "maybe"))
        if SBA in cards:
            self.assertEqual(cards[SBA]["class"], "consultancy")
        for c in cards.values():
            self.assertFalse(c["range"] and c["n"] < 8)
            self.assertFalse(c["tier"] == "framework" and c["verdict"] == "go")
            self.assertIn(c["why"], B.REASONS)   # batch M: every card says why

    def test_m_no_similar_award_names_other_work_and_frameworks_compare_jobs(self):
        """Batch M on the real state: no award behind any card names other work (solar PV, demolition, FM...) its tender
        does not, and a framework card's awards are single jobs (no ceiling in "who wins")."""
        out = os.path.join(self.tmp, "app", "data")
        with open(os.path.join(out, "tenders.json"), encoding="utf-8") as fh:
            tenders = {t["id"]: t for t in json.load(fh)}
        bad = []
        for tid, short in self.idx["cards"].items():
            with open(os.path.join(out, "bid-cards", short["f"] + ".json"), encoding="utf-8") as fh:
                c = json.load(fh)
            t = tenders.get(tid, {})
            mine = B.other_work((t.get("title") or "") + " . " + (t.get("description") or ""))
            bad += [(tid, r[1]) for r in c["evidence"]["used"] if B.other_work(r[1]) - mine]
            if c["tier"] == "framework":
                bad += [(tid, r[1], r[8]) for r in c["evidence"]["used"] if r[8] != "single job"]
        self.assertFalse(bad, bad[:5])

    def test_g_no_award_value_under_1000_on_the_real_state(self):
        """Batch G item 2: on Provision of Roofing Services (UHI) the winners' totals read "\u00a3133" and "\u00a387" beside
        \u00a340.5m to \u00a3400m: Dalmuir Park Housing Association's lots published at \u00a322 to \u00a362.50 were summed."""
        X = load_export()
        out = os.path.join(self.tmp, "app", "data")
        awards = X.read_awards(out)
        self.assertFalse([a["id"] for a in awards if a["value"] is not None and a["value"] < 1000])
        dal = [a for a in awards if "048326-2026" in a["url"]]
        if dal:
            self.assertTrue(all(a["value"] is None and a["value_published"] < 1000 for a in dal))
        for f in os.listdir(os.path.join(out, "bid-cards")):
            with open(os.path.join(out, "bid-cards", f), encoding="utf-8") as fh:
                c = json.load(fh)
            vi = c["fields"].index("value")
            self.assertFalse([r for r in c["evidence"]["used"] + c["evidence"]["apart"] if r[vi] is not None and r[vi] < 1000], f)

    def test_g_the_published_awards_are_small(self):
        """Batch G item 4: no awards.json; the list files the Awards screen loads are under 40% of what awards.json was."""
        X = load_export()
        out = os.path.join(self.tmp, "app", "data")
        self.assertFalse(os.path.exists(os.path.join(out, "awards.json")))
        full = len(json.dumps(X.read_awards(out), ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
        with open(os.path.join(out, "awards", "index.json"), encoding="utf-8") as fh:
            ix = json.load(fh)
        lists = sum(os.path.getsize(os.path.join(out, "awards", f["name"] + ".json")) for f in ix["files"])
        self.assertLess(lists, 0.4 * full, (lists, full))
        biggest = max(os.path.getsize(os.path.join(out, "awards", "text", f)) for f in os.listdir(os.path.join(out, "awards", "text")))
        self.assertLess(biggest, 400 * 1024)

    def test_backtest_hit_rate_is_near_eighty_percent(self):
        bt = self.idx["backtest"]
        self.assertGreater(bt["n"], 50)
        self.assertGreater(bt["hit"], 0.7)
        self.assertLess(bt["hit"], 0.9)


if __name__ == "__main__":
    unittest.main()
