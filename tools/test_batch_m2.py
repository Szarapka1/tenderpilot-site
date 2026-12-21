"""Batch M2 (21 Dec 2026): the export's side of the phone-check defects after batch M3.

    SERVICE_DIR=<unpacked service code, v17> python3 -m unittest discover -s tools -p "test_*.py"

- Companies: every spelling of AmcoGiffen in the store on 21 Dec 2026 ("AMCO GIFFEN", "Amalgamated Construction Ltd
  (AmcoGiffen)", "Amalgamated Construction t/a AmcoGiffen", "Amalgamated Construction Ltd (t/a AmcoGiffen)", "AmcoGiffen",
  "MCO-Giffen", "Amalgamated Construction Ltd", its lot list and its head office) is one company. The rules
  (export_data.company_groups): spaces do not split a name ("AMCO GIFFEN" = "AmcoGiffen"); "X t/a Y", "X (t/a Y)" and
  "X trading as Y" are one company; "X (Y)" joins X only when X and Y are already one company that way (so "(Scotland)"
  or "(North East)" never joins anything); a lot list in brackets ("(a1 a2 a3)") and "Head Office" are not part of the name; one typing slip, MCO-Giffen, is named in
  COMPANY_SLIPS. Different company numbers still stay apart; "WSP UK" and "WSP" still differ.
- Buyers: "The Highland Council" and "Highland Council" are one buyer (a leading "The" is not part of the key), on the
  buyer list, on every award and on every tender (export_data.buyer_key).
- Tenders, and award rows ingest tagged with v16's award rule: their stored trades lose the two slips service v17 fixed (an
  NHS Foundation Trust is not Groundworks; a lift job is not Electrical), via the service's own trades.without_v16_slips
  (export_data.tender_trades; export_awards for rows stamped v16-award-2), and nothing else changes.
"""
import importlib.util
import os
import sys
import unittest

TOOLS = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(TOOLS)
SERVICE = os.environ.get("SERVICE_DIR") or os.path.join(ROOT, "service")


def module(name):
    spec = importlib.util.spec_from_file_location(name, os.path.join(TOOLS, name + ".py"))
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


X = module("export_data")


def service_version():
    try:
        with open(os.path.join(SERVICE, "VERSION.txt"), encoding="utf-8") as fh:
            head = fh.read(40)
    except OSError:
        return 0
    import re
    m = re.match(r"Bidly service v(\d+)", head)
    return int(m.group(1)) if m else 0


# The spellings in the store on 21 Dec 2026 (supplier names of stored award rows), with how many rows name each.
AMCO = {"AMCO GIFFEN": 159, "Amalgamated Construction Ltd (AmcoGiffen)": 94, "Amalgamated Construction Ltd": 53,
        "Amalgamated Construction Ltd (a1 a2 a3 a4 a5 a6 a7 a8 a9 a10 a11)": 7, "Amalgamated Construction t/a AmcoGiffen": 2,
        "Amalgamated Construction Ltd (t/a AmcoGiffen)": 2, "Amalgamated Construction Ltd Head Office": 2, "AmcoGiffen": 1, "MCO-Giffen": 1}


def rows_of(counts):
    return [dict(suppliers=[n]) for n, c in counts.items() for _ in range(c)]


class Companies(unittest.TestCase):
    def test_every_amcogiffen_spelling_is_one_company(self):
        rows = rows_of(AMCO) + [dict(suppliers=["Kier Construction Ltd"])]
        X.name_companies(rows)
        ids = {r["supplier_ids"][0] for r in rows if r["suppliers"][0] != "Kier Construction Ltd"}
        self.assertEqual(len(ids), 1, ids)
        self.assertEqual({r["suppliers"][0] for r in rows if r["supplier_ids"][0] in ids}, {"AMCO GIFFEN"})   # the spelling most rows use
        self.assertNotIn(rows[-1]["supplier_ids"][0], ids)

    def test_spaces_and_trading_names(self):
        g = X.company_groups(["AMCO GIFFEN", "AmcoGiffen"])
        self.assertEqual(g["AMCO GIFFEN"], g["AmcoGiffen"])
        g = X.company_groups(["Smith Roofing Ltd trading as Topline Roofing", "Topline Roofing"])
        self.assertEqual(g["Smith Roofing Ltd trading as Topline Roofing"], g["Topline Roofing"])
        g = X.company_groups(["Bloggs Ltd (T/A Bloggs Building)", "Bloggs Building Ltd", "Bloggs Ltd"])
        self.assertEqual(len(set(g.values())), 1, g)

    def test_a_bracketed_name_joins_only_its_own_trading_name(self):
        # "X (Y)" is one company with X only when a notice says "X t/a Y" (or the two are one name without spaces)
        g = X.company_groups(["Amalgamated Construction Ltd (AmcoGiffen)", "Amalgamated Construction t/a AmcoGiffen", "Amalgamated Construction Ltd", "AmcoGiffen"])
        self.assertEqual(len(set(g.values())), 1, g)
        g = X.company_groups(["Amalgamated Construction Ltd (AmcoGiffen)", "Amalgamated Construction Ltd"])
        self.assertEqual(len(set(g.values())), 2, g)
        # a place or a division in brackets is a name of its own: never joined to the name without it, nor to the place
        g = X.company_groups(["Robertson Construction (Scotland)", "Scotland Ltd", "Robertson Construction", "PBS Construction (North East) Ltd", "PBS Construction"])
        self.assertEqual(len(set(g.values())), 5, g)

    def test_what_stays_apart(self):
        g = X.company_groups(["WSP UK Ltd", "WSP Ltd", "Smith Builders Ltd (01234567)", "Smith Builders Ltd (07654321)", "Bell Group UK Limited", "Bell Group Ltd",
                              "\u682a\u5f0f\u4f1a\u793e\u5927\u6797\u7d44", "\u0395\u039b\u039b\u0391\u039a\u03a4\u03a9\u03a1 \u0391.\u0395."])
        self.assertEqual(len(set(g.values())), 8, g)

    def test_the_merge_never_chains_through_a_common_word(self):
        # a bracket that is a whole company's name joins it; a bracket of one common word joins nothing
        g = X.company_groups(["Alpha Ltd (Construction)", "Construction", "Beta Ltd (Construction)"])
        self.assertNotEqual(g["Alpha Ltd (Construction)"], g["Beta Ltd (Construction)"])

    def test_lot_lists_and_head_office_are_not_part_of_the_name(self):
        g = X.company_groups(["Amalgamated Construction Ltd (a1 a2 a3 a4 a5 a6 a7 a8 a9 a10 a11)", "Amalgamated Construction Ltd Head Office", "Amalgamated Construction Ltd",
                              "Jones Ltd (Lot 1, Lot 2)", "Jones Ltd"])
        self.assertEqual(len(set(g.values())), 2, g)

    def test_never_splits_what_company_key_joins(self):
        # real pair, 21 Dec 2026 (the e2e found it): a stray "+" after the brackets must not split one company in two
        names = ["Jeremy Benn Associates Limited (t/a JBA Consulting)", "Jeremy Benn Associates Limited (t/a JBA Consulting)+", "Reed Talent Solutions Limited (trading as Consultancy+)", "Reed Talent Solutions Ltd (trading as Consultancy+)"]
        g = X.company_groups(names)
        for a in names:
            for b in names:
                if X.company_key(a) == X.company_key(b):
                    self.assertEqual(g[a], g[b], (a, b))

    def test_the_typing_slip_is_named_and_only_it(self):
        self.assertEqual(X.COMPANY_SLIPS, {"mcogiffen": "amcogiffen"})
        g = X.company_groups(["MCO-Giffen", "AmcoGiffen", "MCO Group Ltd"])
        self.assertEqual(g["MCO-Giffen"], g["AmcoGiffen"])
        self.assertNotEqual(g["MCO Group Ltd"], g["AmcoGiffen"])


class Buyers(unittest.TestCase):
    def test_a_leading_the_is_not_part_of_the_buyer(self):
        self.assertEqual(X.buyer_key("The Highland Council"), X.buyer_key("Highland Council"))
        self.assertEqual(X.buyer_key("THE HIGHLAND COUNCIL"), "highland-council")
        self.assertNotEqual(X.buyer_key("Theatre Royal Glasgow"), X.buyer_key("Royal Glasgow"))
        self.assertEqual(X.buyer_key("Theatre Royal Glasgow"), "theatre-royal-glasgow")
        self.assertEqual(X.buyer_key(""), "")

    def test_one_buyer_name_for_every_spelling(self):
        names = X.buyer_names(["The Highland Council"] * 3 + ["Highland Council"] * 5 + ["THE HIGHLAND COUNCIL"])
        self.assertEqual(names, {"highland-council": "Highland Council"})


@unittest.skipUnless(service_version() >= 17, "set SERVICE_DIR to the unpacked service code (v17)")
class Tenders(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        sys.path.insert(0, SERVICE)

    def test_stored_tenders_lose_the_two_slips(self):
        water = {"stage": "tender", "is_construction": True, "title": "8027/27 Provision of Water Systems Authorising Engineer", "cpvs": ["71318000"],
                 "description": "Leeds and York Partnership NHS Foundation Trust requires an Authorising Engineer (Water).", "trades": ["groundworks", "design-surveying"]}
        lift = {"stage": "tender", "is_construction": True, "title": "EDC/2026/4397 Lift Refurbishment Milngavie Enterprise Centre", "cpvs": ["45313100"],
                "description": "", "trades": ["electrical", "lifts", "fit-out"]}
        self.assertEqual(X.tender_trades(water), ["design-surveying"])
        self.assertEqual(X.tender_trades(lift), ["lifts", "fit-out"])

    def test_award_rows_ingest_tagged_with_v16_keep_their_trades_less_the_two_slips(self):
        """Rows ingest stamped v16-award-2 (5,252 in the store on 21 Dec 2026) keep the trades ingest read from the whole notice,
        less v17's corrections; they are not tagged again from the shorter stored row (which would drop other trades too)."""
        import json, copy
        with open(os.path.join(TOOLS, "test_data", "awards-m3-real-slice.json"), encoding="utf-8") as fh:
            d = json.load(fh)
        base = copy.deepcopy(d["rows"][0])
        mk = lambda i, **kw: dict(copy.deepcopy(base), key="t:" + i, id="t:" + i, ocid="o-" + i, url="https://x/" + i, suppliers=[{"name": "Test Firm Ltd", "scale": None}], **kw)
        v16 = mk("v16", title="Lift refurbishment, Block A", cpvs=["45313100"], description="For Example NHS Foundation Trust.", trades=["groundworks", "electrical", "lifts", "roofing"], trades_rule="v16-award-2")
        keep = mk("keep", title="New school foundations", cpvs=["45262210"], description="", trades=["groundworks", "roofing"], trades_rule="v16-award-2")
        rows, _, rep = X.export_awards([v16, keep], d["today"])
        got = {a["id"]: a["trades"] for a in rows}
        self.assertEqual(got["t:v16"], ["lifts", "roofing"])         # roofing kept from ingest: the stored row alone would not give it
        self.assertEqual(got["t:keep"], ["groundworks", "roofing"])
        self.assertEqual(rep["retagged"].get("kept_from_ingest_corrected"), 1)
        self.assertEqual(rep["retagged"].get("kept_from_ingest"), 1)

    def test_other_tenders_keep_their_trades(self):
        roof = {"stage": "tender", "is_construction": True, "title": "SPS-11034 Installation of Roof Edge Protection at SPS College", "cpvs": ["45260000"],
                "description": "permanent roof edge protection to identified flat roof areas", "trades": ["drainage", "roofing", "m-and-e", "repairs-maintenance"]}
        self.assertEqual(X.tender_trades(roof), roof["trades"])


if __name__ == "__main__":
    unittest.main()
