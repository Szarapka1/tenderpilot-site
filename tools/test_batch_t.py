"""Batch T: a region a buyer gets wrong on nearly every notice is not trusted."""
import os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import places as P


def row(buyer, regions):
    return {"buyer": buyer, "delivery_regions": list(regions), "buyer_region": regions[0] if regions else None, "buyer_postcode": "M1 1AA"}


class Distrust(unittest.TestCase):
    def test_nhs_property_north_west_is_dropped(self):
        r = row("NHS Property Services Ltd", ["North West"])
        self.assertEqual(P.distrust([r]), 1)
        self.assertEqual((r["delivery_regions"], r["buyer_region"], r["buyer_postcode"]), ([], None, None))

    def test_other_regions_and_buyers_stay(self):
        rows = [row("NHS Property Services Ltd", ["London"]), row("Salford City Council", ["North West"])]
        self.assertEqual(P.distrust(rows), 0)
        self.assertEqual([r["delivery_regions"] for r in rows], [["London"], ["North West"]])


if __name__ == "__main__":
    unittest.main()
