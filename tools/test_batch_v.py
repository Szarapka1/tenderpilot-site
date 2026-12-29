"""29 Dec 2026: the bid card and the reading of the full notice say the same about how bids are scored.
Run from the repository root: SERVICE_DIR=<unpacked service> python3 tools/test_batch_v.py"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import analysis as A      # noqa: E402
import bid_cards as B     # noqa: E402
import export_data as E   # noqa: E402

PRICE, QUALITY = {"type": "price", "weight": 70}, {"type": "quality", "weight": 30}
NOT_FOUND = "not found in the summary"


def card(**more):
    t = {"id": "fts:tender:ocds-h6vhtk-000001", "title": "Window redecoration", "description": "Decoration of timber windows.",
         "buyer": "A Council", "regions": ["Wales"], "trades": ["painting"], **more}
    c = B.build([t], [], "2026-12-29", E.abroad_rule(), {})[1]
    say = next(iter(c.values()))["say"]
    return " ".join(say["proves"]), " ".join(say["check"])


class Split(unittest.TestCase):
    def test_a_clear_split(self):
        self.assertEqual(B.stated_split([PRICE, QUALITY]), {"price": 70, "quality": 30})
        self.assertEqual(B.stated_split([{"type": "cost", "weight": 60}, {"type": "quality", "weight": 25}, {"type": "quality", "weight": 15}]),
                         {"price": 60, "quality": 40})

    def test_nothing_is_guessed(self):
        for crit in ([], None, [{"type": "quality", "weight": 100}], [PRICE, {"type": "quality"}], [PRICE, {"weight": 30}],
                     [PRICE, QUALITY, {"type": "price", "weight": 40}, {"type": "quality", "weight": 60}], [{"type": "price", "weight": 2}, {"type": "quality", "weight": 1}]):
            self.assertIsNone(B.stated_split(crit), crit)

    def test_written_in_words_only(self):
        lot = lambda s: {"award_criteria": [{"description": s}]}   # noqa: E731
        got = A.written_split({"lots": [lot("40% price and \n60% quality")]})
        self.assertEqual([(c["type"], c["weight"]) for c in got], [("price", 40), ("quality", 60)])
        self.assertEqual(A.written_split({"award_criteria": "Price 50% Quality 50%"})[0]["weight"], 50)
        for n in ({}, {"lots": [lot("Most advantageous tender")]}, {"lots": [lot("40% price 60% quality"), lot("70% price 30% quality")]},
                  {"lots": [lot("40% price 60% quality"), lot("see documents")]}, {"lots": [lot("price 40%")]}):
            self.assertEqual(A.written_split(n), [], n)

    def test_facts_carry_it(self):
        f = A.facts_of({"lots": [{"award_criteria": [{"description": "40% price and 60% quality"}]}]}, {}, None, None)
        self.assertEqual([(c["name"], c["weight"]) for c in f["award_criteria"]], [("Price", 40), ("Quality", 60)])


class CardWords(unittest.TestCase):
    def test_the_notices_criteria_are_stated(self):
        proves, check = card(_ai_read=True, _criteria=[PRICE, QUALITY])
        self.assertIn("price", proves)
        self.assertIn("The notice scores bids on", proves)
        self.assertNotIn("weighting", check)

    def test_never_says_the_notice_gives_none(self):
        for more, words in (({}, NOT_FOUND), ({"_ai_read": True, "_criteria": []}, "What the full notice says"),
                            ({"_ai_read": True, "_criteria": [{"type": "quality", "weight": 100}]}, "the notice lists them")):
            proves, check = card(**more)
            self.assertIn(words, check)
            self.assertNotIn("scores bids on", proves)
            self.assertNotIn("does not give", check)

    def test_the_description_still_counts(self):
        self.assertIn("The notice scores bids on", card(description="Scored 60% price and 40% quality.")[0])


class Copies(unittest.TestCase):
    def test_every_copy_of_a_read_tender(self):
        rows = [{"id": "fts:tender:ocds-h6vhtk-000001", "title": "Roof works", "buyer": "A Council"},
                {"id": "cf:tender:ocds-b5fd17-aa", "title": "ROOF WORKS.", "buyer": "A council"},
                {"id": "cf:tender:ocds-b5fd17-bb", "title": "Other works", "buyer": "A Council"}]
        self.assertEqual(E.share_readings(rows, {rows[1]["id"]: [PRICE, QUALITY]}), 2)
        self.assertEqual(rows[0]["_criteria"], [PRICE, QUALITY])
        self.assertNotIn("_ai_read", rows[2])

    def test_no_store(self):
        self.assertEqual(A.card_notes("/nonexistent"), {})


if __name__ == "__main__":
    unittest.main()
