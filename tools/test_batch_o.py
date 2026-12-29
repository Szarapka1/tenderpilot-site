"""Batch O (22 Dec 2026): where the work is, placeholder values and the order of a tender's trades (tools/places.py, tools/export_data.py),
from a persona test of the live site. The rows are the stored rows of 22 Dec 2026. Needs SERVICE_DIR (service v19)."""
import contextlib
import io
import os
import sys
import tempfile
import unittest

TOOLS = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(TOOLS)
SERVICE = os.environ.get("SERVICE_DIR") or os.path.join(ROOT, "service")
sys.path.insert(0, TOOLS)
import export_data as X   # noqa: E402

P = X.places_module()
YH, EM, WM, NE, NW, SE, SW, EE, LON = ("Yorkshire and the Humber", "East Midlands", "West Midlands", "North East", "North West", "South East", "South West", "East of England", "London")
FULL = "Lot %d - Full Component Replacement and Planned and Responsive Works - "


class TitlePlace(unittest.TestCase):
    def test_a_lots_own_title(self):
        for title, want in ((FULL % 1 + "Scotland - Edinburgh / Glasgow", ["Scotland"]), (FULL % 4 + "Yorkshire and Humber (HG, YO, LS, WF, HU, DN and S Postcodes)", [YH]),
                            (FULL % 10 + "Southwest 2 (PO, SO, BH, DT, SP Postcodes)", [SE, SW]), (FULL % 12 + "Southeast and East (DA, ME, CT, TN Postcodes)", [SE]),
                            (FULL % 17 + "Southeast and East (North London, above Thames, inside M25)", [LON]), (FULL % 7 + "Central/West Midlands - (LN, NG, PE, LE Postcodes)", [EM, EE]),
                            (FULL % 3 + "Northeast - NE, SR, DH, DL, TS Postcodes", [NE]), ("Lot 2. London and South East", [SE, LON]), ("Lot 9 - South West", [SW]),
                            ("Loft and Cavity Wall Insulation (Yorkshire and Humberside)", [YH]), ("Lot 2 – North East & Yorkshire and Humber", [YH, NE]), ("Damp and Mould Works - Midlands", [EM, WM]),
                            ("Principal Designer Services South-East and South-West Regions", [SE, SW]), ("Lot 12 - Northern Ireland", ["Northern Ireland"])):
            self.assertEqual(sorted(P.title_regions(title)), sorted(want), title)

    def test_a_name_that_is_not_a_place_on_its_own(self):
        for title in ("CPU 6868 Minor Works - Scotland Road", "Sails Beck Bridge Diversion Works - Yorkshire Water", "Transport for Wales fleet", "Relocation, University of South Wales Campus",
                      "North East Lincolnshire paving", "Works across England and/or Scotland", "Lot 1 - Civil Assets North & East, East Coast and East Midlands", "CSF - NE & Yorkshire - Lot 2",
                      "Large Complex Works & Voids - Midlands & South Central", "Low rise roofing replacement", "", None,
                      "Works in England, Scotland", "Lot 1 - North & East, East Midlands", "Lot 2 - North West & Central"):
            self.assertEqual(P.title_regions(title), [], title)

    def test_every_postcode_area_once(self):
        areas = [a for v in P.AREAS.values() for a in v.split()]
        self.assertEqual(len(areas), len(set(areas)))
        self.assertGreaterEqual(len(areas), 120)


class ReviewPlaces(unittest.TestCase):
    """Review of batch O: stored titles that gave a wrong, or only a part of the, region."""
    def aw(self, title, **kw):
        return P.award_place(dict({"title": title, "buyer": "A Trust", "buyer_region": None, "delivery_regions": ["UK-wide"], "source": "cf"}, **kw), {}, X.buyer_key, False)

    def test_the_buyers_town_in_front_of_a_title_is_not_the_place(self):
        for title in ("GB-London: STA1449 Skerryvore Lighthouse Survey PO 179540", "GB-LONDON: T0516 - Trevose Tank Works", "GB-London: Blackbird Leys District Centre", "GN-London: Works"):
            self.assertEqual(self.aw(title), (["UK-wide"], ""), title)
        self.assertEqual(self.aw("GB-Leeds: Office works, Norfolk")[0], [EE])

    def test_every_region_a_title_names(self):
        for title, want in (("South West - South (Berkshire, Hampshire and Dorset)", [SE, SW]), ("South West - North (Gloucestershire, Oxfordshire and Wiltshire)", [SE, SW]),
                            ("Midlands and East Anglia Asbestos Related Services", [EM, WM, EE]), ("Supported Living Flooring - Lot 4 (Yorkshire & East)", [YH, EE]),
                            ("Central & North - Central West (West Midlands, Staffordshire, Warwickshire)", [WM])):
            self.assertEqual(sorted(P.title_regions(title)), sorted(want), title)
        self.assertEqual(P.title_regions("TM Engineers (Midlands) Ltd"), [])

    def test_a_title_that_shares_nothing_with_a_short_list_does_not_replace_it(self):
        self.assertEqual(self.aw("North East", delivery_regions=[LON, SE]), ([LON, SE], ""))
        self.assertEqual(self.aw("Damp and Mould Works - Scotland", delivery_regions=list(P.ENGLAND)), (["Scotland"], "title"))

    def test_a_county_in_an_awards_title(self):
        for title, want in (("Heating Upgrades, Northumberland", NE), ("Grounds Maintenance - Oxfordshire - AWARD", SE), ("London Borough of Havering - Strategic Heating Partner", LON), ("Public Art in North East Lincolnshire", YH),
                            ("Lincolnshire PSRA Fencing", EM), ("Homes England York Central, North Yorkshire", YH)):
            self.assertEqual(self.aw(title), ([want], "title"), title)
        for title in ("104 and 124 Rutland Gate", "Leicestershire County Council, trading as ESPO: Lot 5. Lifts", "Ward Programme (Albert, Somerset, Samaritan wards)", "Minor Works Framework - Cumbria & Yorkshire",
                      "Works at Rutland Hall", "19 Cornwall Gardens", "Duke of Norfolk CEVCP rewire"):
            self.assertEqual(self.aw(title), (["UK-wide"], ""), title)
        self.assertEqual(self.aw("Works, Norfolk", delivery_regions=[LON]), ([LON], ""))

    def test_a_postcode_area_split_between_regions_does_not_place_a_council(self):
        for pc in ("S40 1LP", "SK17 6EL", "HP1 1DN", "DL6 2UU", "DN21 2NA", "TW18 1XB"):   # Chesterfield, High Peak, Dacorum, Hambleton, West Lindsey, Spelthorne
            self.assertIsNone(P._post_region({"buyer_postcode": pc}), pc)
        self.assertEqual(P._post_region({"buyer_postcode": "PL12 6JX"}), SW)

    def test_a_place_read_from_the_description_says_so(self):
        n = {"title": "Office repairs", "description": "at the office in Devon", "buyer": "Forestry Commission", "buyer_region": "South East", "delivery_regions": ["South East"], "delivery_subregions": [], "source": "fts"}
        self.assertEqual(X.tender_where(n), {"regions": [SW], "place_from": "text"})


class CouncilPlace(unittest.TestCase):
    KNOWN = {X.buyer_key("Nottingham City Council"): EM, X.buyer_key("Dumfries and Galloway Council"): "Scotland"}

    def award(self, **kw):
        return dict({"title": "Carriageway Surfacing", "buyer": "Nottingham City Council", "buyer_region": None, "delivery_regions": ["UK-wide"], "source": "cf"}, **kw)

    def go(self, fw=False, **kw):
        return P.award_place(self.award(**kw), self.KNOWN, X.buyer_key, fw)

    def test_a_council_award_naming_no_place(self):
        self.assertEqual(self.go(), ([EM], "buyer"))
        self.assertEqual(self.go(delivery_regions=list(P.ENGLAND)), ([EM], "buyer"))
        self.assertEqual(self.go(buyer="Dumfries and Galloway Council", title="Award of Earthworks - A716 Grennan Quarry Access", delivery_regions=[], source="pcs"), (["Scotland"], "buyer"))

    def test_what_is_left_as_it_is(self):
        self.assertEqual(self.go(fw=True), (["UK-wide"], ""))
        self.assertEqual(self.go(title="National Developer Framework"), (["UK-wide"], ""))
        self.assertEqual(self.go(delivery_regions=[YH]), ([YH], ""))   # one region named is never changed, by title or buyer
        self.assertEqual(self.go(delivery_regions=[YH], title="Works - Scotland"), ([YH], ""))
        self.assertEqual(self.go(delivery_regions=[YH], title="Lot 2 - North East & Yorkshire and Humber"), ([YH], ""))
        self.assertEqual(self.go(delivery_regions=[YH, "Wales"]), ([YH, "Wales"], ""))
        for buyer in ("Arts Council England", "Nursing and Midwifery Council", "Science & Technology Facilities Council", "Kent County Council (t/a KCS)", "City of York Council (Consortium Lead)", "National Highways",
                      "Scottish Procurement Alliance (SPA) on behalf of North Ayrshire Council", "High Peak Borough Council & Staffordshire Moorlands District Council"):
            self.assertFalse(P.is_council(buyer), buyer)
        for buyer in ("Wigan Council", "Cyngor Gwynedd", "The Borough Council of Newcastle-under-Lyme", "London Borough of Lewisham", "Newry, Mourne and Down District Council (NMD)"):
            self.assertTrue(P.is_council(buyer), buyer)

    def test_the_scottish_and_welsh_notice_services(self):
        self.assertEqual(self.go(buyer="NHS Lanarkshire", title="NHSL1002 LED Works Cleland Hospital", delivery_regions=[], source="pcs"), (["Scotland"], "portal"))
        self.assertEqual(self.go(buyer="NHS Lanarkshire", delivery_regions=[], source="s2w"), (["Wales"], "portal"))
        self.assertEqual(self.go(buyer="NHS Lanarkshire", delivery_regions=[], source="cf"), (["UK-wide"], ""))

    def test_a_council_is_where_its_notices_agree_it_is(self):
        rows = [{"buyer": "Hull City Council", "buyer_region": YH}] * 12 + [{"buyer": "Hull City Council", "buyer_region": NE}] + [{"buyer": "Harlow Council", "buyer_region": LON}, {"buyer": "Harlow Council", "buyer_region": EE}, {"buyer": "X", "buyer_region": "UK-wide"}]
        self.assertEqual(P.homes(rows, X.buyer_key), {X.buyer_key("Hull City Council"): YH})


class TenderPlace(unittest.TestCase):
    def n(self, **kw):
        return dict({"title": "Low rise roofing replacement", "description": "", "buyer": "Newcastle City Council", "buyer_region": NE, "delivery_regions": ["UK-wide"], "delivery_subregions": [], "lots": 1, "source": "fts"}, **kw)

    def test_newcastle(self):
        self.assertEqual(X.tender_where(self.n()), {"regions": [NE], "place_from": "buyer"})
        self.assertEqual(X.tender_where(self.n(lots=3)), {"regions": ["UK-wide"]})
        self.assertEqual(X.tender_where(self.n(buyer="Saltash Town Council", buyer_region=None, buyer_postcode="PL12 6JX")), {"regions": [SW], "place_from": "buyer"})

    def test_raindale_beck(self):
        dale = self.n(title="Raindale Beck Weir Removal", description="Forestry England has commissioned feasibility work", buyer="Forestry Commission", buyer_region=SW, delivery_regions=[SW])
        self.assertEqual(X.tender_where(dale), {"regions": ["Yorkshire and the Humber"], "place_from": "title"})   # 28 Dec 2026: the beck is named in places.TOWNS
        self.assertEqual(X.tender_where(dict(dale, title="Weir Removal")), {"regions": ["UK-wide"], "place_from": "unknown", "place_buyer": SW})
        self.assertEqual(X.tender_where(dict(dale, title="Roof Replacement Works - Bullers Hill Office, Haldon, Devon."))["regions"], [SW])
        self.assertEqual(X.tender_where(dict(dale, place_from="notice")), {"regions": [SW]})   # service v19: the notice itself names it
        self.assertEqual(X.tender_where(dict(dale, delivery_subregions=["Devon"])), {"regions": [SW]})

    def test_a_county_in_the_title_of_a_notice_that_names_no_region(self):
        self.assertEqual(X.tender_where(self.n(buyer="Corserv Solutions Ltd", buyer_region=SW, title="Surface Dressing Works - Various Locations Cornwall 2027-28")), {"regions": [SW], "place_from": "title"})
        self.assertEqual(X.tender_where(self.n(buyer="A Trust", title="Repairs at Norfolk Street"))["regions"], ["UK-wide"])


class Values(unittest.TestCase):
    def test_placeholders(self):
        self.assertEqual([X.tender_value({"value": v}) for v in (1.0, 0.02, 99, 100, 45000.0, None, 0, True)], [(None, 1.0), (None, 0.02), (None, 99), (100, None), (45000.0, None), (None, None), (None, None), (None, None)])

    def test_the_app_and_the_export_use_one_limit(self):
        with open(os.path.join(ROOT, "app", "js", "nudge", "fit.js"), encoding="utf-8") as fh:
            self.assertIn("t.value < %d" % X.PLACEHOLDER_VALUE, fh.read())

    def test_buyer_names(self):
        for raw, want in (("Gloucestershire County Council-", "Gloucestershire County Council"), (".East Riding Of Yorkshire Council", "East Riding Of Yorkshire Council"), ("Forestry Commission,", "Forestry Commission"),
                          ("A B Ltd.", "A B Ltd."), ("Housing Consortium (\"CHIC\"),", "Housing Consortium (\"CHIC\")"), ("BRITISH COUNCIL(THE)", "BRITISH COUNCIL(THE)"), ("-", "-")):
            self.assertEqual(X.clean_buyer(raw), want)


@unittest.skipUnless(os.path.isdir(os.path.join(SERVICE, "bidscaffold")), "needs SERVICE_DIR")
class TradeOrder(unittest.TestCase):
    def setUp(self):
        sys.path.insert(0, SERVICE)

    def test_the_jobs_own_trade_first(self):
        toilet = {"title": "Toilet Refurbishment to Store", "cpvs": ["45000000"], "description": "render ... Repairs to roof as necessary."}
        self.assertEqual(X.rank_trades(toilet, ["roofing", "plastering", "fit-out"]), ["fit-out", "roofing", "plastering"])
        self.assertEqual(X.rank_trades({"title": "Works", "cpvs": ["45310000", "45261000"]}, ["building", "roofing", "electrical"]), ["electrical", "roofing", "building"])
        self.assertEqual(X.rank_trades({"title": "Works", "cpvs": []}, ["b", "a"]), ["b", "a"])

    def test_an_awards_place_is_published_with_how(self):
        row = {"key": "cf:1", "title": "Surfacing", "buyer": "Nottingham City Council", "buyer_region": None, "delivery_regions": ["UK-wide"], "source": "cf", "cpvs": ["45233000"], "trades": ["civils"], "is_construction": True, "stage": "award",
               "award_value": 5000.0, "currency": "GBP", "date_signed": "2026-12-01T00:00:00Z", "suppliers": [{"name": "S Ltd"}], "url": "https://www.contractsfinder.service.gov.uk/Notice/1"}
        out, _inner, tidy = X.export_awards([row], "2026-12-22", CouncilPlace.KNOWN)
        self.assertEqual((out[0]["regions"], out[0]["place_from"], tidy["places_from"]), ([EM], "buyer", {"buyer": 1}))
        self.assertIn("place_from", X.TEXT_KEYS)
        with tempfile.TemporaryDirectory() as d, contextlib.redirect_stdout(io.StringIO()):
            X.publish_awards(out, d, X.abroad_rule())
            self.assertEqual(X.read_awards(d)[0]["place_from"], "buyer")


@unittest.skipUnless(os.path.isfile(os.path.join(ROOT, "state", "notices", "tenders.json.gz")) and os.path.isdir(os.path.join(SERVICE, "bidscaffold")), "needs the real state")
class RealTenders(unittest.TestCase):
    """Every stored tender: rules, not single notices, so they hold whatever the day's data is."""
    @classmethod
    def setUpClass(cls):
        sys.path.insert(0, SERVICE)
        cls.rows = [n for n in X.load("tenders.json.gz") if n.get("stage") == "tender"]
        cls.known = P.homes(cls.rows, X.buyer_key)

    def test_a_region_the_notice_names_alone_is_never_changed(self):
        for n in self.rows:
            names = P.listed(n)
            if len(names) == 1 and not X.place_is_buyers(n):
                self.assertEqual(X.tender_where(n, self.known), {"regions": names}, n["key"])

    def test_no_country_wide_buyers_office_is_a_place_of_work(self):
        for n in self.rows:
            if X.place_is_buyers(n):
                w = X.tender_where(n, self.known)
                self.assertTrue(w["place_from"] in ("title", "text") or w["regions"] == ["UK-wide"], n["key"])

    def test_no_trade_is_added_or_lost_by_the_order(self):
        for n in self.rows:
            tr = X.tender_trades(n)
            self.assertEqual(sorted(X.rank_trades(n, tr)), sorted(tr), n["key"])


if __name__ == "__main__":
    unittest.main()
