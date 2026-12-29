"""Batch P (22 Dec 2026): who may bid, places a text names, one buyer under several names and awards that are really alike (tools/places.py,
tools/export_data.py, tools/bid_cards.py), from a persona test of the live site. The rows are stored rows of 22 Dec 2026. Needs SERVICE_DIR
(service v21)."""
import os
import re
import sys
import unittest

TOOLS = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(TOOLS)
SERVICE = os.environ.get("SERVICE_DIR") or os.path.join(ROOT, "service")
sys.path.insert(0, TOOLS)
sys.path.insert(0, SERVICE)
import export_data as X   # noqa: E402

P = X.places_module_once()
B = X.bid_module()
YH, EM, WM, NE, NW, SE, SW, EE, LON = ("Yorkshire and the Humber", "East Midlands", "West Midlands", "North East", "North West", "South East", "South West", "East of England", "London")
HAVE_TAX = os.path.isdir(os.path.join(SERVICE, "bidscaffold"))


def n(title, description="", buyer="", regions=(), **kw):
    return {"title": title, "description": description, "buyer": buyer, "delivery_regions": list(regions), "source": "fts", "lots": 1, **kw}


def place(row):
    return P.tender_place(row, {}, X.buyer_key, X.place_is_buyers)


class Places(unittest.TestCase):
    def test_the_testers_rows(self):
        for row, want in (
                (n("Redevelopment of the EYFS Outdoor Playground", "Bradford Academy Trust invites tenders", "BRADFORD ACADEMY TRUST", ["UK-wide"], buyer_region=YH), ([YH], "buyer")),
                (n("Provision of Grounds Maintenance Services", "", "Hopwood Hall College", ["UK-wide"], buyer_region=NW), ([NW], "buyer")),
                (n("Construction of a New Soundstage Facility", "The Northern Studios Hartlepool Limited is seeking to appoint", "The Northern School of Art", ["UK-wide"], buyer_region=NE), ([NE], "text")),
                (n("NRW Timber Signs and Structures", "timber signage and structures across all of Wales", "Natural Resources Wales", ["UK-wide"], buyer_region="Wales"), (["Wales"], "text")),
                (n("Thornhill Trail - Resurfacing Works", "Location is Carr Lane, Thornhill, Derbyshire, S33 0AJ.", "Peak District National Park Authority", [NE, NW, YH, EM, WM]), ([EM], "text")),
                (n("Harwich Office Upgrades - HVAC", "", "Trinity House of Deptford Strond", ["UK-wide"]), ([EE], "title")),
                (n("Conversion of 90 Hermon Hill", "Hermon Hill, South Woodford, London, E18 1QB", "Happywoods Nursery", ["UK-wide"]), ([LON], "text"))):
            self.assertEqual(place(row), want, row["title"])

    def test_what_stays_unknown(self):
        for row in (n("Vehicle data", "for depots across the UK, managed from Leeds", "Some Agency", ["UK-wide"]),               # nationwide
                    n("Two sites", "works in Leeds and in Bristol", "Some Agency", ["UK-wide"]),                                # two regions
                    n("Works", "off the Bristol Road", "Some Agency", ["UK-wide"]), n("Works", "at Lancaster House", "Some Agency", ["UK-wide"]),   # a road, a building
                    n("Estate works", "", "Example Academy Group", ["UK-wide"], buyer_region=SW),
                    n("Repairs", "", "Harlow College", ["UK-wide"], lots=4, buyer_region=EE),
                    n("Minor Works - Cumbria & Yorkshire", "", "Some Agency", ["UK-wide"]), n("Fire works", "sites in Swansea and Scotland", "Some Agency", ["UK-wide"]),
                    n("Works", "GBE is a company registered in Scotland", "Some Agency", ["UK-wide"]),
                    n("Schools estate", "", "Ormiston Academies Trust", ["UK-wide"], buyer_region=WM),                           # many schools
                    n("Repairs", "", "Home Group", ["UK-wide"], buyer_region=NE),                                                # works across the country
                    n("Consultancy Framework", "", "Harlow College", ["UK-wide"], buyer_region=EE),
                    n("Schemes 5", "Leicestershire County Council is the procuring authority for the alliance", "Leicestershire County Council", ["UK-wide"], lots=3, buyer_region=EM),
                    n("A building", "The college in Leeds", "Example College", ["UK-wide"], buyer_region=SW)):                   # the text and the buyer disagree
            self.assertEqual(place(row)[0], ["UK-wide"], row["title"] + " / " + row["description"])

    def test_one_region_listed_is_never_changed(self):
        self.assertEqual(place(n("Works at Witham", "Witham, Essex, CM8 1AA", "Braintree District Council", [SE])), ([SE], ""))
        self.assertEqual(place(n("Works", "Bristol", "Some Agency", [YH, EM])), ([YH, EM], ""))   # the text's region is not one of the listed

    def test_postcodes(self):
        P2 = X.places_module()
        self.assertIsNone(P2.post_region("S33 0AJ"))   # Sheffield's area crosses the border and no list is loaded
        P2.set_postcodes({"pc": {"S330AJ": [53.3, -1.7, EM, "2026-12-22"], "ZZ11ZZ": [None, None, "", "2026-12-22"]}})
        self.assertEqual(P2.place_regions("Thornhill, S33 0AJ"), [EM])
        self.assertEqual(P2.place_regions("Send bids to S33 0AJ", "S33 0AJ"), [])   # the buyer's own address

    def test_londons_edge(self):
        """Independent review: older addresses give London's edge a county."""
        for text, want in (("Wingletye Lane, Hornchurch, Essex RM11 3TB", [LON]), ("Sydney Court, Surbiton, Surrey, KT6 5BB", [LON]), ("Borders Lane, Loughton IG10 3SA", [EE]), ("Sunbury TW16 7AA", [SE]), ("Grays, Essex RM17 6SL", [EE]),
                           ("Swanley, Kent BR8 7AA", [SE])):
            self.assertEqual(X.places_module().place_regions(text), want, text)

    def test_london_beside_a_county_is_two_places(self):
        self.assertEqual(X.places_module().place_regions("adaptations of north London homes, managed near Watford"), [EE, LON])
        self.assertEqual(place(n("Refurbishment Works North East London and Essex", "", "A Trust", [LON, EE, SE]))[0], [LON, EE, SE])
        self.assertEqual(place(n("Adaptations for London, Kent, and Sussex", "", "A Landlord", ["UK-wide"]))[0], ["UK-wide"])

    def test_no_town_is_in_two_regions(self):
        seen = {}
        for r, rx in P.TOWNS.items():
            for t in rx.split("|"):
                self.assertNotIn(t, seen, t)
                seen[t] = r


class Buyers(unittest.TestCase):
    def test_one_buyer_however_it_is_written(self):
        for names in (("Kirklees Council", "The Council of the Borough of Kirklees"), ("City of Doncaster Council", "Doncaster Council"), ("Rotherham Metropolitan Borough Council", "Rotherham Borough Council"),
                      ("Wakefield Council", "The Council of the City of Wakefield"), ("National Highways", "National Highways Limited", "NATIONAL HIGHWAYS LTD."), ("Basildon Council", "Basildon Borough Council"),
                      ("Lisburn & Castlereagh City Council", "Lisburn and Castlereagh City Council"), ("UNIVERSITY OF NOTTINGHAM (THE)", "The University of Nottingham"), ("Keele University", "The University of Keele"),
                      ("London Borough of Bromley", "London Borough of Bromley Council", "Bromley Council"), ("DUDLEY MBC", "Dudley Metropolitan Borough Council"), ("West London NHS Trust", "West London NHS Foundation Trust")):
            self.assertEqual(len(set(X.buyer_groups(names).values())), 1, names)

    def test_different_buyers_stay_apart(self):
        for names in (("Chichester District Council", "Chichester City Council"), ("Basildon Council", "Basildon Town Council"), ("Swindon Borough Council", "Central Swindon North Parish Council"),
                      ("Nottingham City Council", "Nottinghamshire County Council", "University of Nottingham", "Nottingham Trent University", "Nottingham City Homes"), ("Islington Council", "Islington"),
                      ("Birmingham City University", "University of Birmingham", "Birmingham City Council"), ("City of London Corporation", "Greater London Authority", "London Councils"),
                      ("Homes England", "NHS England", "Historic England"), ("Wakefield Council", "Wakefield and District Housing"), ("Newcastle City Council", "Newcastle-under-Lyme Borough Council"),
                      ("Leeds City Council", "Leeds City College"), ("Hull City Council", "East Riding of Yorkshire Council")):
            self.assertEqual(len(set(X.buyer_groups(names).values())), len(names), names)

    def test_two_councils_of_one_name_in_two_regions(self):
        homes = {"newport-city-council": "Wales", "newport-council": SE}
        self.assertEqual(len(set(X.buyer_groups(["Newport City Council", "Newport Council"], homes).values())), 2)

    def test_the_id_is_the_commonest_names_own(self):
        ids = X.buyer_groups(["Kirklees Council"] * 3 + ["The Council of the Borough of Kirklees"])
        self.assertEqual(set(ids.values()), {"kirklees-council"})
        self.assertEqual(X.buyer_groups(["The Highland Council"]), {"The Highland Council": X.buyer_key("The Highland Council")})


@unittest.skipUnless(HAVE_TAX, "needs the service")
class Limits(unittest.TestCase):
    def test_a_stored_row_and_a_new_one(self):
        old = n("Ashton Library", "Wigan Council has elected to reserve this competition to Contractors based within the Wigan Borough or within the county of Greater Manchester.")
        got = X.tender_limit(old)
        self.assertEqual((got["kind"], got["regions"]), ("area", [NW]))
        self.assertEqual(X.tender_limit(dict(old, description="", reserved={"kind": "small", "quote": "Reserved for SMEs."})), {"kind": "small", "quote": "Reserved for SMEs."})
        self.assertIsNone(X.tender_limit(n("Works", "The Council reserves the right not to award.")))

    def test_a_radius_gives_no_region_to_skip_by(self):
        """Independent review: a firm in Darlington is within 50 miles of York, and "Yorkshire" would have told it to Skip."""
        got = X.tender_limit(n("Kitchen", "Only suppliers located within a 50-mile radius of York, North Yorkshire are invited to complete this tender."))
        self.assertEqual(got["kind"], "area")
        self.assertNotIn("regions", got)
        self.assertNotIn("regions", X.tender_limit(n("Works", "Reserved for suppliers based in Leeds and neighbouring counties.")))

    def test_part_goes_through(self):
        self.assertTrue(X.tender_limit(n("Works", "Lot 2 is reserved for SMEs."))["part"])


def award(i, title, value, est, code="45232220", trades=("civils",), **kw):
    return {"id": "a%s" % i, "title": title, "buyer": "Buyer %s" % i, "regions": [SE], "trades": list(trades), "value": value, "counted": True, "framework": False, "date": "2026-06-%02d" % (i % 27 + 1),
            "suppliers": ["Firm %d" % i], "url": "https://x/%s" % i, "estimate": est, "_cpvs": [code], "_lots": 1, "description": "", **kw}


HVPS = {"id": "t", "title": "HVPS Transformer Relocation", "buyer": "UK Atomic Energy Authority", "regions": [SE], "trades": ["civils", "building"], "value": 300000, "_cpvs": ["45232220"], "description": "", "lots": 1, "deadline": "2027-02-01"}
OTHER = ["Lymington Tidal Flaps", "Renal Plant Services", "Water Hygiene and PPM", "Autoweedraker", "Culvert Package 4", "Car Park Resurfacing"]


class Similar(unittest.TestCase):
    def card(self, t, awards):
        import datetime
        return B.build([t], awards, "2026-12-22", re.compile("(?!)"), {})[1][B.file_name(t["id"])]

    def test_a_shared_code_is_not_similar_work(self):
        c = self.card(HVPS, [award(i, OTHER[i % 6] + " %d" % i, 200000 + i * 3000, 210000) for i in range(24)])
        self.assertIsNone(c["range"])
        self.assertEqual((c["confidence"], c["n"]), ("low", 0))
        self.assertIn("name other work", c["say"]["price"])
        self.assertEqual(c["left_out"]["awards for other work"], 24)
        self.assertEqual(c["evidence"]["used"], [])

    def test_alike_awards_still_make_a_band(self):
        c = self.card(HVPS, [award(i, "Substation %d transformer replacement" % i, 200000 + i * 3000, 190000) for i in range(24)] + [award(i, OTHER[i % 6] + " %d" % i, 1000000, 210000) for i in range(30, 60)])
        self.assertEqual(c["tier"], "range")
        self.assertEqual(c["n"], 24)
        self.assertTrue(all("ransformer" in e[1] for e in c["evidence"]["used"]))

    def test_alike(self):
        f = lambda title, desc="": {"subj": B.subjects(title, desc)}   # noqa: E731
        for x, y in (("Roof replacement, Hill School", "Re-roofing works at the depot"), ("Boiler replacement", "Heating upgrade, Block A"), ("Refurbishment works", "Office refurbishment"), ("Window and door renewal", "New windows")):
            self.assertTrue(B.alike(f(x), f(y)), (x, y))
        for x, y in (("Hill School roof", "Hill School boiler"), ("Refurbishment works", "Toilet refurbishment"), ("Toilet refurbishment", "Office refurbishment"), ("PA23 UK4", "Anything at all"), ("Car park resurfacing", "Flood culvert")):
            self.assertFalse(B.alike(f(x), f(y)), (x, y))

    def test_a_shared_word_is_not_the_same_work(self):
        """Independent review: each of these pairs made a band in the stored data."""
        f = lambda title: {"subj": B.subjects(title)}   # noqa: E731
        for x, y in (("Highway Tree Works", "Carriageway resurfacing"), ("Newbiggin Skatepark Extension", "Disabled Extension Works at 10 Ascot Avenue"), ("Fire Damper Testing", "Fire Door Installations"),
                     ("PPM and RM 04 - Boiler Plant", "Boiler Replacement"), ("Refurbishment Works of Menai Bridge - Public Convenience", "Broadhead Bridge replacement structure"), ("Fire Doors ITT", "Fire Alarm System Upgrades"),
                     ("Mechanical & Electrical Consultancy Services - Replacement of Depot Heating System", "Boiler Plant Replacement"), ("Shield Door", "Fire Door Replacement"), ("Topographical Survey", "Quantity Surveying"), ("Roof repairs", "Window repairs")):
            self.assertFalse(B.alike(f(x), f(y)), (x, y))
            self.assertFalse(B.alike(f(y), f(x)), (y, x))
        for x, y in (("Highway Tree Works", "Tree works - Finsbury Park"), ("Grounds Maintenance Contract", "Provision of Grounds Maintenance Services"), ("Fire Door Remediation", "Gassiot House Fire Door Replacement"),
                     ("Employers Agent", "Quantity Surveyor"), ("Lift Maintenance", "Lift servicing"), ("LED lighting", "Lighting replacement")):
            self.assertTrue(B.alike(f(x), f(y)), (x, y))

    def test_a_title_that_names_no_work_gets_no_band(self):
        for title in ("Refurbishment works", "D60 Crane Refurbishment", "Utility Management Services"):
            t = dict(HVPS, title=title, trades=["fit-out"], _cpvs=["45453100"])
            c = self.card(t, [award(i, "Office refurbishment %d" % i, 200000 + i * 500, 190000, "45453100", ("fit-out",)) for i in range(40)])
            self.assertIsNone(c["range"], title)
            self.assertEqual(c["confidence"], "low", title)
        self.assertEqual(self.card(dict(HVPS, title="Refurbishment works", trades=["fit-out"], _cpvs=["45453100"]), [award(i, "Office refurbishment %d" % i, 200000 + i * 500, 190000, "45453100", ("fit-out",)) for i in range(40)])["why"], "unlike")


@unittest.skipUnless(HAVE_TAX and os.path.isdir(os.path.join(X.STATE, "notices")), "needs the service and the stored rows")
class RealState(unittest.TestCase):
    """Rules over whatever the day's data is, never one notice that may close."""

    @classmethod
    def setUpClass(cls):
        cls.t = [r for r in X.load("tenders.json.gz") if r.get("stage") == "tender"]

    def test_no_wrong_code_trade_is_left(self):
        for r in self.t:
            got, codes = X.tender_trades(r), r.get("cpvs") or []
            if len(codes) < 8 and "fencing" in got:
                self.assertTrue(any(c.startswith(("45340", "45341", "45342")) for c in codes) or re.search(r"fenc|railing|gates|bollard|restraint", (r["title"] + (r.get("description") or "")), re.I) or (r.get("description") or "").endswith("\u2026"), r["title"])

    def test_a_place_from_the_text_is_one_region_the_notice_allows(self):
        homes = P.homes(self.t, X.buyer_key)
        for r in self.t:
            w = X.tender_where(r, homes)
            if w.get("place_from") == "text":
                self.assertEqual(len(w["regions"]), 1, r["title"])
                self.assertTrue(not P.listed(r) or w["regions"][0] in P.listed(r) or r.get("place_from") == "buyer" or X.place_is_buyers(r), r["title"])

    def test_no_limit_is_found_in_a_right_reserved(self):
        for r in self.t:
            got = X.tender_limit(r)
            if got:
                self.assertTrue(got["quote"].strip() or got.get("place") or got["kind"] in ("small", "supported", "other"), r["title"])   # 28 Dec 2026: a published code has no words to quote
                self.assertNotIn("marked as reserved", got["quote"])   # review: the wording is the notice's, so no list of words can stop a deploy
                self.assertNotRegex(got["quote"], r"(?i)^[^.]*reserves? the right[^.]*\.?$")


if __name__ == "__main__":
    unittest.main()
