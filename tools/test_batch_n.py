"""Batch N (21 Dec 2026): the export's side of the verdicts, "Recently won" and the wrong trade tags.

    SERVICE_DIR=<unpacked service code, v18> python3 -m unittest discover -s tools -p "test_*.py"

- bid_cards.py: the short card's "fits" (the trades the title or main code confirm, or all of a short list), and the class of
  laboratory testing, cleaning and grounds maintenance (a service even under a building work code).
- export_data.py: awards_summary puts an award in a region only when its notice names it; tender_trades takes the wrong
  Groundworks tags off stored tenders.
- The real state, when it is there: the notices the live check named are fixed, and no stored tender gains a trade.
"""
import gzip
import importlib.util
import json
import os
import re
import sys
import unittest

TOOLS = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(TOOLS)
SERVICE = os.environ.get("SERVICE_DIR") or os.path.join(ROOT, "service")
STATE = os.path.join(ROOT, "state", "notices", "tenders.json.gz")


def module(name):
    spec = importlib.util.spec_from_file_location(name, os.path.join(TOOLS, name + ".py"))
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


B, X = module("bid_cards"), module("export_data")
sys.path.insert(0, SERVICE)
from bidscaffold.trades import TRADES  # noqa: E402

TAX = B.taxonomy(TRADES)
ABROAD = X.abroad_rule(os.path.join(ROOT, "app", "js", "core.js"))


def feats(title, trades, cpv="45000000", **kw):
    return B.tender_features(dict({"id": "x", "title": title, "trades": trades, "cpv": cpv, "description": "", "regions": ["Wales"], "buyer": "B"}, **kw), TAX)


class Fits(unittest.TestCase):
    def test_one_tag_in_a_long_list_is_not_a_fit(self):
        long = ["building", "civils", "roofing", "electrical", "fit-out"]
        self.assertEqual(feats("Refurbishment of the leisure centre", long, "45210000")["fits"], ["building", "fit-out"])
        self.assertEqual(feats("Roof works at the leisure centre", long, "45210000")["fits"], ["building", "roofing"])

    def test_a_short_list_fits_unless_title_and_code_name_one_trade(self):
        self.assertEqual(feats("Works at the park", ["groundworks", "civils"], _cpvs=["45000000", "45112000", "45233000"])["fits"], ["groundworks", "civils"])
        self.assertEqual(feats("Painting of communal areas", ["roofing", "painting"], "45442100")["fits"], ["painting"])

    def test_review_a_trade_only_the_description_mentions_is_no_fit(self):
        self.assertEqual(feats("Works at the park", ["groundworks", "civils"])["fits"], [])
        self.assertEqual(feats("HVPS Transformer Relocation", ["building", "civils", "roofing"], "45232220")["fits"], [])
        self.assertEqual(feats("RE23090 D - ICT infrastructure Managed Services", ["design-surveying"], "72250000", _cpvs=["72250000", "71300000"])["fits"], [])
        self.assertEqual(feats("Vehicle price data for the new car market", ["design-surveying"], "71356000")["fits"], [])

    def test_review_new_homes_under_a_site_preparation_code_are_general_building(self):
        tags = ["building", "groundworks", "demolition", "civils", "drainage", "landscaping"]
        self.assertEqual(feats("Horeham Flat Farm, Horam - Design and Construction of 39 Affordable Homes", tags, "45111000")["fits"], ["building"])
        self.assertEqual(feats("Demolition of Garages", ["groundworks", "demolition"], "45111000")["fits"], ["groundworks", "demolition"])

    def test_review_codes_that_carry_a_tag_without_the_work(self):
        self.assertEqual(feats("Provision of Planned Preventative Maintenance for the Gas Detection Plant", ["civils"], "45259000")["fits"], [])
        self.assertEqual(feats("Provision of Fire Stopping Works", ["fire-safety", "fencing"], "45343000")["fits"], ["fire-safety"])
        self.assertEqual(feats("D60 Crane Refurbishment, Winfrith", ["fit-out"], "50530000")["fits"], [])
        self.assertEqual(feats("Refurbishment of the Public Toilets", ["fit-out"], "45000000")["fits"], ["fit-out"])

    def test_the_short_card_carries_it(self):
        t = {"id": "x", "title": "Roof works", "trades": ["roofing"], "cpv": "45261900", "description": "", "regions": ["Wales"], "buyer": "B", "deadline": "2027-01-20", "value": 50000}
        index, _ = B.build([t], [], "2026-12-21", ABROAD, TAX)
        self.assertEqual(index["cards"]["x"]["fits"], ["roofing"])


class Services(unittest.TestCase):
    def test_testing_cleaning_and_grounds_maintenance_are_services_whatever_the_code(self):
        for title in ("Laboratory Services for Utility Core Sample Testing", "Cleaning & Clearance Contract to Void Council Dwellings", "Grounds Maintenance and Street Cleansing", "Window cleaning"):
            self.assertEqual(B.work_class(title, "", ["45111250"]), "services", title)

    def test_building_work_beside_them_is_still_works(self):
        for title in ("Gutter cleaning and roof repairs", "Refurbishment of the laboratory", "Create a New Gas Incident Investigation Laboratory", "Installation of cleaning platforms", "Grounds maintenance depot construction"):
            self.assertEqual(B.work_class(title, "", ["45000000"]), "works", title)


class ReviewClasses(unittest.TestCase):
    def test_works_the_code_alone_hid(self):
        for title, code in (("Dfc 6829961 Irish Street Development Scheme 2026", "71000000"), ("DSP1 1457 - Tree Fell", "71000000"), ("Scaffolding Hire and Inspections", "45262120"),
                            ("P3617 - Project for delivery of Local Safety Schemes (LSS) Heybarnes Road", "34928450")):
            self.assertEqual(B.work_class(title, "", [code]), "works", title)
        self.assertEqual(B.work_class("Supply and delivery of kerbs", "", ["34928450"]), "supplies")
        self.assertEqual(B.work_class("Bicester Town Centre Masterplan", "", ["71410000"]), "consultancy")


class ReviewPlace(unittest.TestCase):
    def test_a_wide_buyers_own_region_is_marked(self):
        n = {"buyer": "Forestry Commission", "buyer_region": "South West", "delivery_regions": ["South West"], "delivery_subregions": []}
        self.assertTrue(X.place_is_buyers(n))
        self.assertTrue(X.place_is_buyers(dict(n, buyer="Defence Infrastructure Organisation", delivery_regions=[])))
        for kw in (dict(delivery_subregions=["Devon"]), dict(delivery_regions=["Wales"]), dict(buyer="Wellington Town Council"), dict(delivery_regions=["South West", "Wales"]), dict(buyer_region=None)):
            self.assertFalse(X.place_is_buyers(dict(n, **kw)), kw)

    def test_the_published_row_carries_it(self):
        with open(os.path.join(TOOLS, "export_data.py"), encoding="utf-8") as fh:
            self.assertIn('out["place_buyer"] = n.get("buyer_region")', fh.read())   # batch O: the region itself, in tender_where


class RecentlyWon(unittest.TestCase):
    def rows(self, awards):
        s = X.awards_summary(awards, "2026-12-21", ABROAD, ["Wales", "South West"])
        return {r[6] for r in s["rows"] if len(r) > 6}

    def test_a_region_s_latest_are_awards_that_name_it(self):
        aw = lambda i, regions, day: {"id": i, "title": "Works " + i, "buyer": "B", "suppliers": ["W"], "regions": regions, "trades": ["roofing"], "date": day, "value": 1000, "counted": True, "url": ""}
        many = [aw("u%d" % i, ["UK-wide"], "2026-12-%02d" % (10 + i)) for i in range(5)] + [aw("nine%d" % i, B.ENGLAND, "2026-12-%02d" % (16 + i)) for i in range(4)]
        got = self.rows(many + [aw("wales", ["Wales"], "2026-01-05"), aw("old", ["Wales", "South West"], "2025-06-01")])
        self.assertIn("wales", got)   # it would not be among them if awards naming no region counted in every region
        self.assertIn("old", got)

    def test_the_app_and_the_export_use_one_limit(self):
        with open(os.path.join(ROOT, "app", "js", "nudge", "market.js"), encoding="utf-8") as fh:
            self.assertEqual(int(re.search(r"N\.AWARD_REGIONS_MOST = (\d+);", fh.read()).group(1)), X.AWARD_REGIONS_MOST)


class Place(unittest.TestCase):
    def n(self, **kw):
        return dict({"title": "Rosemary Close Play Area", "buyer": "Bradley Stoke Town Council", "buyer_region": "South West", "delivery_regions": list(B.ENGLAND), "lots": 1}, **kw)

    def test_a_local_council_listing_all_nine_english_regions_is_in_its_own(self):
        self.assertEqual(X.tender_place(self.n()), (["South West"], 9))
        self.assertEqual(X.tender_place(self.n(buyer="London Borough of Bexley", buyer_region="London")), (["London"], 9))

    def test_nothing_else_is_read_from_the_buyer(self):
        for kw in (dict(lots=4), dict(title="National Developer Framework"), dict(buyer="Severn Trent Water Limited"), dict(buyer="Consumer Council for Water"), dict(buyer="Home Group Limited"),
                   dict(buyer_region=None), dict(buyer_region="Wales"), dict(delivery_regions=["South West", "Wales", "London", "South East"])):
            n = self.n(**kw)
            self.assertEqual(X.tender_place(n), (n["delivery_regions"], 0), kw)
        self.assertEqual(X.tender_place(self.n(delivery_regions=[])), (["South West"], 0))   # as before: no region listed


class StoredTags(unittest.TestCase):
    def test_a_stored_tender_loses_the_wrong_tag(self):
        lab = {"stage": "tender", "is_construction": True, "title": "Laboratory Services for Utility Core Sample Testing", "cpvs": ["45111250"], "description": "", "trades": ["groundworks", "landscaping"]}
        self.assertEqual(X.tender_trades(lab), [])   # service v24: testing samples is not Landscaping either


@unittest.skipUnless(os.path.exists(STATE), "the repository's state/ is not here")
class RealState(unittest.TestCase):
    def test_the_live_check_s_notices_are_fixed_and_no_tag_is_added(self):
        """Only what the stored row itself can show (a full notice may name groundworks the stored row does not)."""
        with gzip.open(STATE, "rt", encoding="utf-8") as fh:
            rows = json.load(fh)
        rows = rows.get("notices", rows) if isinstance(rows, dict) else rows
        rows = list(rows.values()) if isinstance(rows, dict) else rows
        self.assertGreater(len(rows), 100)
        named = re.compile(r"Laboratory Services for Utility Core|Trowbridge Town Council Grounds|Cleaning & Clearance Contract to Void", re.I)
        for n in rows:
            got = X.tender_trades(n)
            # batch O: only a trade the stored title itself names (service v19 TITLE_ADDS), or a code's own trade (batch P: a substation's), may be added
            self.assertLessEqual(set(got) - {"groundworks", "mechanical", "repairs-maintenance", "design-surveying", "drainage", "electrical"}, set(n.get("trades") or []), n["title"])
            if named.search(n.get("title") or ""):
                self.assertNotIn("groundworks", got, n["title"])


if __name__ == "__main__":
    unittest.main()
