"""28 Dec 2026: the data faults of the audit, at the export: what is open, limits by code, briefs on both copies, Raindale Beck, and the materials
bulletin (the newest edition, not the page touched last)."""
import json, os, sys, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.environ.get("SERVICE_DIR") or os.path.join(os.path.dirname(HERE), "service"))
import export_data as E
import fetch_materials as M
import places as P


def doc(month, touched, title=True):
    m, y = month.split()
    return {"title": f"Building materials and components statistics: {month}" if title else "Statistics", "public_updated_at": touched,
            "base_path": f"/government/statistics/building-materials-and-components-statistics-{m.lower()}-{y}"}


class Materials(unittest.TestCase):
    DOCS = [doc("November 2026", "2026-12-02T09:30:03Z"), doc("October 2026", "2026-11-04T09:30:06Z"), doc("August 2026", "2026-09-16T08:30:00Z"), doc("March 2025", "2026-12-23T15:16:57Z"), doc("February 2025", "2025-03-05T09:30:47Z")]

    def test_the_newest_edition_not_the_page_touched_last(self):   # the real list of 28 Dec 2026
        self.assertEqual(M.edition(M.newest(self.DOCS)), "2026-11")
        self.assertEqual(M.edition(doc("August 2026", "", title=False) | {"base_path": "/x/statistics-august-2026--2"}), "2026-08")
        self.assertEqual(M.edition(doc("December 2025", "2026-01-14")), "2025-12")
        with self.assertRaises(RuntimeError):
            M.newest([{"title": "A note", "base_path": "/x", "public_updated_at": "2026-12-23"}])

    def test_older_figures_never_replace_newer_ones(self):
        def book(last):
            return {"work": [{"name": n, "points": [["2024-01", 1.0, False], [last, 2.0, True]]} for n in "abc"], "items": [{"category": "c", "points": []}] * 10, "base": ""}
        old = (M.RAW, M.OUT, M.parse, sys.argv)
        with tempfile.TemporaryDirectory() as d:
            try:
                M.RAW, M.OUT, sys.argv = os.path.join(d, "t.xlsx"), os.path.join(d, "materials.json"), ["x", "--cached"]
                open(M.RAW, "wb").close()
                for last, kept in (("2026-10", "2026-10"), ("2025-01", None), ("2026-11", "2026-11")):
                    M.parse = lambda _b, last=last: book(last)
                    if kept:
                        M.main()
                        self.assertEqual(M.last_month(json.load(open(M.OUT))), kept)
                    else:
                        with self.assertRaises(RuntimeError):
                            M.main()
                        self.assertEqual(M.last_month(json.load(open(M.OUT))), "2026-10")
            finally:
                M.RAW, M.OUT, M.parse, sys.argv = old


class Tenders(unittest.TestCase):
    def test_limits_stored_before_v24(self):
        n = {"title": "Works", "description": "Scope.", "text_read": 22, "reserved": {"kind": "supported", "quote": "The notice is marked as reserved: sme vcse."}}
        self.assertEqual(E.tender_limit(n), {"kind": "small", "quote": ""})
        self.assertTrue(E.read_whole(n))
        self.assertFalse(E.read_whole(dict(n, text_read=21)))
        pig = "Contractors must identify whether asbestos-related activities require an HSE-licensed contractor, notification or specialist surveys."
        self.assertIsNone(E.tender_limit(dict(n, reserved={"kind": "accredited", "quote": pig})))
        area = E.tender_limit(dict(n, text_read=24, reserved={"kind": "area", "quote": "", "place": "Worcestershire", "more": {"kind": "small", "quote": "", "code": "smeVcse"}}))
        self.assertEqual((area["kind"], area["place"], area["regions"]), ("area", "Worcestershire", ["West Midlands"]))

    def test_no_bid_asked(self):
        self.assertEqual(E.tender_not_open({"status": "planned", "title": "x"}), "planned")
        self.assertIsNone(E.tender_not_open({"status": "active", "title": "x", "deadline": "2027-01-01"}))

    def test_a_brief_is_on_both_copies(self):
        rows = [{"title": "Provision of Roofing Services", "buyer": "UHI North,West and Hebrides", "deadline": "2027-01-11T12:00:00Z", "brief": {"summary": "s"}}, {"title": "Provision of roofing services", "buyer": "UHI North, West and Hebrides", "deadline": "2027-01-11T12:00:00Z", "brief": None},
                {"title": "Provision of Roofing Services", "buyer": "UHI North,West and Hebrides", "deadline": "2027-03-11T12:00:00Z", "brief": None}, {"title": "Provision of Roofing Services", "buyer": "Another", "deadline": "2027-01-11T12:00:00Z", "brief": None}]
        self.assertEqual(E.share_briefs(rows), 1)
        self.assertEqual([bool(r["brief"]) for r in rows], [True, True, False, False])

    def test_raindale(self):
        self.assertEqual(P.place_regions("Raindale Beck Weir Removal"), ["Yorkshire and the Humber"])
        self.assertEqual(P.place_regions("Raindale Road resurfacing"), [])


if __name__ == "__main__":
    unittest.main()
