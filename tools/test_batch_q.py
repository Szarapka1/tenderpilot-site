"""Batch Q (22 Dec 2026): named approvals and notices not read whole (tools/export_data.py), awards that are nobody's price for a job
(tools/bid_cards.py) and places other stored notices give (tools/places.py), from the persona test after batch P. The rows are stored rows of
22 Dec 2026. Needs SERVICE_DIR (service v22)."""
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
NW, SE, SW, WM, YH = "North West", "South East", "South West", "West Midlands", "Yorkshire and the Humber"


def n(title, description="", buyer="", regions=(), **kw):
    return {"title": title, "description": description, "buyer": buyer, "delivery_regions": list(regions), "source": "fts", "lots": 1, **kw}


class WhoMayBid(unittest.TestCase):
    def test_a_named_approval_is_found_in_a_stored_text(self):
        got = X.tender_limit(n("Stanley Road, Bootle - Roof Terrace Refurbishment Works", "refurbishment of the existing flat roof coverings at Stanley Road, Bootle. Bidders must be Bauder approved contractors. The Works generally include\u2026"))
        self.assertEqual(got, {"kind": "accredited", "quote": "Bidders must be Bauder approved contractors."})

    def test_a_second_limit_is_exported_too(self):
        more = {"kind": "accredited", "quote": "Bidders must be Bauder approved contractors."}
        got = X.tender_limit(n("Works", reserved={"kind": "area", "quote": "Only suppliers based in Leeds may bid.", "more": more}))
        self.assertEqual((got["regions"], got["more"]), ([YH], more))

    def test_only_a_notice_read_from_start_to_end_is_marked(self):
        from bidscaffold import ingest
        self.assertTrue(X.read_whole({"text_read": ingest.READ_RULE}))
        for row in ({}, {"text_read": None}, {"text_read": getattr(ingest, "WHOLE_RULE", ingest.READ_RULE) - 1}, {"description": "short and whole", "reserved": {"kind": "uk"}}):
            self.assertFalse(X.read_whole(row), row)


def award(title, winner="Smith Roofing Ltd", value=50000, cpv="45000000", i=[0], **kw):
    i[0] += 1
    return {"id": f"fts:ocds-h6vhtk-{i[0]:06x}:1", "title": title, "buyer": kw.pop("buyer", f"Council {i[0]}"), "suppliers": [winner], "value": value, "counted": True, "date": "2026-06-01", "regions": [YH], "trades": ["groundworks"], "cpv": cpv, "description": "", "source": "fts", **kw}


def classes(*rows):
    got = B.prepare(list(rows), "2026-12-22", re.compile(r"\bBelize\b"), {})[0]
    return {r["title"]: r["cls"] for r in got}


class NotTheSameWork(unittest.TestCase):
    def test_awards_that_are_nobodys_price_for_a_job(self):
        rows = [("PLACE804H MHA PSP4 Agency Staff - General Civil and Highway Activities -MB- 25/26", "Waterman Aspen"), ("M27 Station Road- NwR BAPA", "NETWORK RAIL"), ("M23 London to Brighton APA", "Some Rail Body"),
                ("LTC-UK Power Networks \u2013 Diversion Agreement \u2013 Station Road (11kV-0024)", "UK Power Networks"), ("M53 Clatterbridge N&S - Deck Replacement", "BT Openreach (CIS)"), ("Gilda Brook Roundabout", "ELECTRICITY NORTH WEST LIMITED"),
                ("Westbourne SuDs retrofit scheme installation", "Swansea Council"), ("DCO Interface, Co-ordination and Consultation Services", "C3 Communications Ltd"), ("Stow Heath Primary School - PCSA (con_27720)", "Tilbury Douglas"),
                ("North Fareham Eel/Fish Easement", "Land and Water Services Ltd"), ("CALL-OFF - Meadows Way Provision of Labour Resource (SEM7961)", "Trust Utility Management Ltd")]
        got = classes(*[award(t, w) for t, w in rows])
        self.assertEqual({t: c for t, c in got.items() if c != "notjob"}, {})

    def test_jobs_that_only_look_like_it_stay(self):
        rows = [("Bcu-dco-64511 - Medical Records Library Refurbishment Wmh", "Rackline Limited"), ("Framework Agreement for Carriageway Retexturing", "Nolan Road Marking Ltd"), ("New Water Mains Installation", "Smith Civils Ltd"), ("Council House Roof Works", "M & J Roofing Ltd"),
                ("Section 278 Highway Works at Mill Lane", "Fitzgerald Contractors Ltd"), ("Electrical Upgrade", "Council Contractors Ltd"), ("Staff Room Refurbishment", "Geo Houlton & Sons Ltd")]
        got = classes(*[award(t, w) for t, w in rows])
        self.assertEqual({t: c for t, c in got.items() if c != "works"}, {})

    def test_design_and_advice_under_a_building_code(self):
        for title in ("Elsecar Heritage Design Support for Drainage Works", "Enfield Town Liveable Neighbourhood Design 2026", "Support services for Priory Drive footbridge removal and replacement schemes", "Bell Weir Refurbishment - ECC PM", "M&E design works",
                      "WMD - Attingham (Tern Sluice) Detailed Designs", "GI - M180 J1 Entry Drainage", "Technical Approval Authority Services related to the Bearing Replacement Works", "Graphic Design Bridge Work 2026", "Design and supervision fees for the main kitchen ventilation"):
            self.assertEqual(B.work_class(title, "", ["45000000"]), "consultancy", title)
        for title in ("Design and Build of a Bike Pump Track", "Design, Supply & Install Air Source Heat Pumps", "Bridge Deck Replacement Design and Installation", "Hook Flood Alleviation Scheme, Detailed Design and Construction Contract", "Kinnaird House Design & Enabling Works",
                      "Damp and Mould Surveying and Consultancy Services and Remedial Works across England", "DCH Portesham Redesign Works"):
            self.assertEqual(B.work_class(title, "", ["45000000"]), "works", title)

    def test_what_a_consultancy_won_is_consultancy(self):
        firm = [award(f"Feasibility study {i}", "Mason Clark Associates", cpv="71000000") for i in range(5)]
        got = classes(*firm, award("Hessle Road Flyover deck", "Mason Clark Associates"), award("Retrofitting drainage at St Marys School", "RAB Consultants Ltd"), award("Weir repair", "Smith Civils Ltd"))
        self.assertEqual((got["Hessle Road Flyover deck"], got["Retrofitting drainage at St Marys School"], got["Weir repair"]), ("consultancy", "consultancy", "works"))
        few = [award(f"Survey {i}", "Bright Homes Ltd", cpv="71000000") for i in range(B.FIRM_MIN - 1)]
        self.assertEqual(classes(*few, award("Kitchen works", "Bright Homes Ltd", cpv="45000000"))["Kitchen works"], "works")   # too few to say

    def test_a_winner_that_supplies_staff(self):
        rows = [award(f"Agency Staff - Highways {i}", "Waterman Aspen", 60000 + i) for i in range(5)] + [award("Nec4 Project Manager", "Waterman Aspen", cpv="71000000")]
        self.assertEqual(set(classes(*rows).values()), {"notjob"})

    def alike(self, a, b):
        s = lambda t: {"subj": B.subjects(t)}   # noqa: E731
        return B.alike(s(a), s(b))

    def test_kinds_that_shared_a_word(self):
        for a, b in (("Footpath Extension at Sutton Bank, North Yorkshire", "AAU Modular Enabling IOW"), ("Footpath Extension at Sutton Bank, North Yorkshire", "Prenton Rugby Club Community Hub Extension Groundwork & Drainage Package"),
                     ("The Supply and Installation of Sustainable Drainage Planters, Kingston upon Hull", "Sutton Upon Derwent Drainage Diversion"), ("The Supply and Installation of Sustainable Drainage Planters, Kingston upon Hull", "Qtr 1 Interim Drainage Contract"),
                     ("Bk 2-32 Cornleaze - Retaining Wall Rebuild", "Straight Bridge Repointing Works"), ("BEEMS Subtidal Sabellaria Reef Monitoring Surveys HPC", "Stock Condition Surveys - SHP 2025"), ("Esk Valley Feasibility Study", "Library kitchen refurbishment")):
            self.assertFalse(self.alike(a, b), (a, b))
        for a, b in (("Footpath Extension at Sutton Bank, North Yorkshire", "West Carr Footpath Improvements"), ("The Supply and Installation of Sustainable Drainage Planters, Kingston upon Hull", "Hotspur Primary School - SuDs in School Project"),
                     ("Cornleaze - Retaining Wall Rebuild", "Garrigill Retaining Wall Rebuild"), ("Classroom extension", "Changing Room extension")):
            self.assertTrue(self.alike(a, b), (a, b))

    def card(self, tender, awards):
        index, cards = B.build([tender], awards, "2026-12-22", re.compile(r"\bBelize\b"), {})
        return next(iter(cards.values()))

    def test_a_package_of_several_works_is_not_like_one_of_them(self):
        """Review of batch Q: this title was given a price band from solar panel awards alone."""
        whole = "Design & construction of flat roof replacement, thermal insulation upgrades, windows replacement and installation of a roof mounted solar PV system"
        self.assertFalse(self.alike(whole, "HPFT - Solar Panel Installation"))
        self.assertTrue(self.alike(whole, "Grandstand Roof Replacement & Solar PV Reinstatement"))
        self.assertTrue(self.alike("Design, Supply, Installation and Commissioning of a Roof-Mounted Solar Photovoltaic (PV) System", "Solar Panel Provision"))

    def test_the_card_leaves_them_out_and_says_so(self):
        t = {"id": "t1", "title": "West Area Footway Improvements", "description": "", "buyer": "Hull City Council", "regions": [YH], "trades": ["groundworks"], "value": 100000, "cpv": "45233000", "deadline": "2027-01-20"}
        good = [award(f"Footway resurfacing {i}", f"Surfacing {i} Ltd", 90000 + 1000 * i, "45233000") for i in range(4)]
        bad = [award(f"Agency Staff - Highway Activities {i}", "Waterman Aspen", 68000 + i, "45233000") for i in range(3)] + [award("A27 highway BAPA", "NETWORK RAIL", 99000, "45233000"), award("Town highway design 2026", "Metis Consultants Ltd", 88000, "45233000")]
        c = self.card(t, good + bad)
        self.assertEqual(sorted(r[1] for r in c["evidence"]["used"]), sorted(a["title"] for a in good))
        self.assertEqual(c["left_out"]["agreements, fees and agency staff"], 4)
        self.assertTrue(any("not building work" in s or "Left out as not building work" in s for s in c["say"]["proves"]), c["say"]["proves"])

    def test_the_likely_incumbent_did_this_work_and_no_other(self):
        t = {"id": "t2", "title": "Ashton Library Scaffolding and Temporary Roof", "description": "", "buyer": "Wigan Council", "regions": [YH], "trades": ["groundworks"], "value": None, "cpv": "45262100", "deadline": "2027-01-20"}
        depot = award("Makerfield Way Depot - Removal of Ceiling Panels Including Insulation, Netting and Scaffolding", "Parklands Services (NW) Ltd", 30000, "45262100", buyer="Wigan Council")
        self.assertIsNone(self.card(t, [depot]).get("incumbent"))
        same = award("Leigh Library Scaffolding", "Pride Scaffolding Ltd", 30000, "45262100", buyer="Wigan Council")
        self.assertEqual(self.card(t, [depot, same])["incumbent"]["winner"], "Pride Scaffolding Ltd")


class Places(unittest.TestCase):
    ROWS = ([n(f"Bron Afon job {i}", "", "Bron Afon Community Housing Ltd", ["Wales"], place_from="notice", buyer_region="Wales") for i in range(3)] +
            [n("M6 Lune Gorge - Ground Investigation", "", "National Highways", [NW])] +
            [n(f"Depot {i}", "", "Transport for Wales", ["Wales"], place_from="notice", buyer_region="Wales") for i in range(8)] +
            [n(f"Lighthouse {i}", "", "The Corporation of Trinity House", ["London"], place_from="notice", buyer_region="London") for i in range(9)] +
            [n(f"Homes {i}", "", "Home Group Limited", [r], place_from="notice", buyer_region="North East") for i, r in enumerate(["North East"] * 6 + [SE, SW])] +
            [n("Willow Park - Fencing", "", "Caerphilly Homes", ["Wales"], place_from="notice")] + [n(f"Office {i}", "", "Example Agency", ["London"], buyer_region="London") for i in range(20)])

    def place(self, row, rows=None):
        return P.tender_place(row, P.Known(rows or self.ROWS, X.buyer_key, X.works_everywhere), X.buyer_key, X.place_is_buyers)

    def test_the_testers_rows(self):
        self.assertEqual(self.place(n("BAF26028 \u2013 DLO SUPPORT FRAMEWORK", "Bron Afon Community Housing intends to establish an open framework scheme for the provision of additional contractor capacity.", "Barcud Shared Services", ["UK-wide"])), (["Wales"], "client"))
        self.assertEqual(self.place(n("M6 Lune Gorge - Lawtland Structural Investigation Works (SI)", "Kier Transportation require a subcontractor", "KIER TRANSPORTATION LIMITED")), ([NW], "project"))
        self.assertEqual(self.place(n("Fleet Replacement Consultancy", "Transport for Wales requires specialist rolling stock expertise", "Transport for Wales Rail Limited (Utility Buyer)", ["UK-wide"])), (["Wales"], "client"))
        self.assertEqual(self.place(n("Depot heating", "", "Transport for Wales", ["UK-wide"])), (["Wales"], "buyer"))
        self.assertEqual(self.place(n("South East Wales Led Technical & Professional Services 2", "", "Cardiff Council", ["UK-wide"]))[0], ["Wales"])

    def test_what_no_stored_notice_says_stays_unknown(self):
        beck = n("Beck Weir Removal", "A contract for the full removal of the beck weir.", "Forestry Commission", [SW], buyer_region=SW)
        self.assertEqual(self.place(beck), (["UK-wide"], "unknown"))
        for row in (n("Willow Park - Wall insulation", "", "Wakefield Homes", ["UK-wide"]),                                             # the same name, another place
                    n("Studies", "The Corporation of Trinity House invites interested suppliers to survey six offshore stations", "Someone Else", ["UK-wide"]),  # works across the country
                    n("Works", "Home Group is seeking to appoint a supplier", "Someone Else", ["UK-wide"]),                               # several regions
                    n("Works", "Example Agency is seeking a supplier", "Someone Else", ["UK-wide"]),                                      # only ever its address, never a place of work
                    n("Works", "Bron Afon Community Housing intends to buy on behalf of its members", "Someone Else", ["UK-wide"]),
                    n("Works", "Bron Afon Community Housing intends to appoint a national supplier", "Someone Else", ["UK-wide"]),
                    n("Consultancy Framework", "", "Transport for Wales", ["UK-wide"]), n("Depots", "", "Transport for Wales", ["UK-wide"], lots=4),
                    n("Study at the University of South Wales", "", "Someone Else", ["UK-wide"]), n("Depot works", "for a site in Bristol and one in Leeds", "Transport for Wales", ["UK-wide"])):
            self.assertEqual(self.place(row)[0], ["UK-wide"], row["title"] + " / " + row["description"])

    def test_a_region_the_notice_names_is_never_changed(self):
        self.assertEqual(self.place(n("M6 Lune Gorge - Bridge", "", "Kier", [YH])), ([YH], ""))
        self.assertEqual(self.place(n("Works", "Bron Afon Community Housing intends to build", "X", [SW, SE])), ([SW, SE], ""))

    def test_project_names(self):
        self.assertEqual(P.project("M6 Lune Gorge - Ground Investigation"), "m6 lune gorge")
        for title in ("Grounds Maintenance - 2026", "Fire Doors - Supply and Installation", "Lot 4 - Leeds", "Minor Works Framework - Lot 2", "APHA CapEx (23/24): Cell Counter", "Harrow Council - Roofs", "Works"):
            self.assertEqual(P.project(title), "", title)

    def test_an_award_takes_it_too_and_two_places_give_none(self):
        k = P.Known(self.ROWS + [n("M6 Lune Gorge - Painting", "", "Other", [YH])], X.buyer_key, X.works_everywhere)
        self.assertEqual(P.award_place(n("M6 Lune Gorge - Steel", "", "Kier"), k, X.buyer_key, False)[0], ["UK-wide"])
        self.assertEqual(P.award_place(n("M6 Lune Gorge - Steel", "", "Kier"), P.Known(self.ROWS, X.buyer_key), X.buyer_key, False), ([NW], "project"))
        self.assertEqual(P.award_place(n("Depot roof", "", "Transport for Wales"), P.Known(self.ROWS, X.buyer_key), X.buyer_key, True)[0], ["UK-wide"])   # a framework may be for others


if __name__ == "__main__":
    unittest.main()
