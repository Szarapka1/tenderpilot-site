"""Batch L (21 Dec 2026) and L2 (its fixes): the shared tender analysis job, tools/analysis.py, against a stand-in AI lane and stand-in
sources (nothing is sent anywhere). Run from the repository root with SERVICE_DIR set to the unpacked service code;
node must be on the PATH (the number check is the advisor's own, app/js/advisor.js, run by tools/numbers_check.js).

The real Find a Tender notice 118229-2026 (UK4, 8 lots, a framework; tools/test_data/analysis/, its officer's contact
point replaced by a stand-in) and the service's recorded UK4 104923-2026 are the notices read."""
from __future__ import annotations

import copy
import datetime as dt
import gzip
import hashlib
import importlib.util
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import unittest

TOOLS = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(TOOLS)
SERVICE = os.environ.get("SERVICE_DIR") or os.path.join(ROOT, "service")
HAS_SERVICE = os.path.isfile(os.path.join(SERVICE, "bidscaffold", "ingest.py"))
FX = os.path.join(TOOLS, "test_data", "analysis")
NOW = "2026-12-21T06:00:00Z"
ON_ENV = {}
URL = "https://project.example.test/functions/v1/analysis-lane"
ON = {"analysis_enabled": True, "analysis_per_run": 300, "analysis_lane_share": 0.67, "analysis_newest": 300, "analysis_url": URL}


def TOKEN(refused=""):
    return "test-identity"


def later(hours):
    """NOW plus some hours, as the job writes times."""
    return (dt.datetime.fromisoformat(NOW.replace("Z", "+00:00")) + dt.timedelta(hours=hours)).strftime("%Y-%m-%dT%H:%M:%SZ")


def load_module():
    spec = importlib.util.spec_from_file_location("analysis_under_test", os.path.join(TOOLS, "analysis.py"))
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


A = load_module()


def fx(name):
    with open(os.path.join(FX, name), encoding="utf-8") as fh:
        return json.load(fh)


def card_name(tid):
    return hashlib.sha1(tid.encode("utf-8")).hexdigest()[:12]


# ── the notices ──
def t1():
    """Real: Leicestershire's Reactive Repairs and Maintenance Framework (FTS 118229-2026), its row and its card."""
    rel = fx("fts-118229-2026-uk4.json")["releases"][0]
    both = fx("fts-118229-2026-row-and-card.json")
    return both["row"], rel, both["card"]


def t2():
    """Real: Stonewater's Stoke Road, Henlade (FTS 104923-2026, from the service's recorded notices), with a 'go' card."""
    with open(os.path.join(SERVICE, "tests", "real", "fts-104923-2026-uk4.json"), encoding="utf-8") as fh:
        rel = json.load(fh)["releases"][0]
    rel["tender"]["tenderPeriod"]["endDate"] = "2027-01-20T17:00:00+00:00"
    row = {"key": "fts:tender:ocds-h6vhtk-07b368", "id": "fts:104923-2026", "ocid": "ocds-h6vhtk-07b368", "source": "fts", "stage": "tender",
           "status": "active", "title": "Stoke Road, Henlade", "buyer": "Stonewater Limited", "cpvs": ["45000000"], "trades": ["building"],
           "deadline": "2027-01-20T17:00:00Z", "published": "2026-11-04T20:41:48Z", "release_date": "2026-11-04T20:41:48Z", "value": 10300000.0,
           "lots": 1, "url": "https://www.find-tender.service.gov.uk/Notice/104923-2026", "description": "This procurement exercise is to support the delivery of 39 mixed-tenure homes"}
    card = {"id": row["key"], "verdict": "go", "tier": "range", "confidence": "medium", "n": 14, "shape": "job", "class": "works",
            "say": {"price": "Similar awards point to {stat:range_low} to {stat:range_high}.", "reasons": ["{stat:n} similar awards in the region."]},
            "ledger": [{"id": "n", "v": 14, "unit": "count", "label": "comparable awards"},
                       {"id": "range_low", "v": 8900000, "unit": "gbp", "label": "low"}, {"id": "range_high", "v": 11800000, "unit": "gbp", "label": "high"}],
            "fields": ["id", "title", "buyer", "winner", "value", "estimate", "date", "url", "tag"],
            "evidence": {"used": [["fts:a1", "New homes at Taunton", "Somerset Homes", "A1 Build Ltd", 9650000, 10000000, "2026-05-02", "https://www.find-tender.service.gov.uk/Notice/1-2026", "same work"],
                                  ["fts:a2", "Affordable housing scheme", "Stonewater Limited", "Barrett Builders Ltd", 7420000, None, "2025-11-12", "https://www.find-tender.service.gov.uk/Notice/2-2026", "same work"]],
                         "apart": []}}
    return row, rel, card


def t3():
    """Stand-in: a Contracts Finder notice whose text carries a private person's mobile number and a contact point."""
    rel = {"ocid": "ocds-b5fd17-00000000-test-cf", "id": "cf-rel-1", "date": "2026-12-18T10:00:00Z", "tag": ["tender"],
           "parties": [{"id": "x", "name": "Somewhere Council", "roles": ["buyer"], "address": {"streetAddress": "9 Private Road", "postalCode": "AB1 2CD"},
                        "contactPoint": {"name": "Sam Resident", "email": "sam.resident@example.invalid", "telephone": "07700 900456"}}],
           "buyer": {"name": "Somewhere Council"},
           "tender": {"title": "Level access shower adaptation", "description": "Adaptation at the home of the resident; call 07700 900456 to arrange access.",
                      "value": {"amount": 18000, "currency": "GBP"}, "tenderPeriod": {"endDate": "2027-01-08T12:00:00Z"},
                      "items": [{"id": "1", "deliveryAddresses": [{"streetAddress": "9 Private Road", "locality": "Townville", "postalCode": "AB1 2CD", "countryName": "United Kingdom"}]}],
                      "documents": [{"id": "1", "documentType": "tenderNotice", "url": "https://www.contractsfinder.service.gov.uk/Notice/x"},
                                    {"id": "2", "documentType": "biddingDocuments", "url": "https://www.contractsfinder.service.gov.uk/Notice/Attachment/x"}]}}
    row = {"key": "cf:tender:ocds-b5fd17-00000000-test-cf", "id": "cf:x", "ocid": rel["ocid"], "source": "cf", "stage": "tender", "status": "active",
           "title": "Level access shower adaptation", "buyer": "Somewhere Council", "cpvs": ["45330000"], "trades": ["plumbing"],
           "deadline": "2027-01-08T12:00:00Z", "published": "2026-12-18T10:00:00Z", "release_date": "2026-12-18T10:00:00Z", "value": 18000.0, "lots": 0,
           "url": "https://www.contractsfinder.service.gov.uk/Notice/x", "description": "(Not kept: the notice's text gives a private person's contact details. See the notice itself.)"}
    return row, rel, None


def extra_rows(n, published_base="2026-12-0", deadline="2027-02-01T12:00:00Z"):
    """n more Find a Tender notices made from t1's release (for the cap, the order and the share)."""
    out = []
    for i in range(n):
        row, rel, card = copy.deepcopy(t1())
        ocid = "ocds-test-%03d" % i
        row.update(key="fts:tender:" + ocid, ocid=ocid, title="%s %d" % (row["title"], i), id="fts:%d-2026" % i, published="2026-12-%02dT10:00:00Z" % (1 + i % 28), deadline=deadline,
                   release_date="2026-12-%02dT10:00:00Z" % (1 + i % 28))
        rel = dict(rel, ocid=ocid)
        card = dict(card, id=row["key"])
        out.append((row, rel, card))
    return out


# ── the stand-ins ──
class FakeFetcher:
    def __init__(self, notices, fail=()):
        self.by = {row["ocid"]: rel for row, rel, _c in notices}
        self.fail, self.calls = set(fail), []

    def release(self, row):
        self.calls.append(row["key"])
        if row["ocid"] in self.fail or row["ocid"] not in self.by:
            raise LookupError("stand-in source: not answering")
        return copy.deepcopy(self.by[row["ocid"]])


def good_answer(body):
    """A careful answer: every number copied from what it was given, the suggestion at the card's limit."""
    d = body["data"]
    days = next(s for s in d["signals"] if s["ref"] in ("s:days_left", "s:no_closing_date"))
    why = [{"text": "Timing: it " + days["text"] + ".", "refs": [days["ref"]]},
           {"text": "Bidly's rules card reads it as " + str(d["card"].get("verdict") or "not yet carded") + ".", "refs": ["card"]},
           {"text": "The notice sets out the scope and how bids are scored.", "refs": ["notice"]}]
    if d["comparable"]:
        e = d["comparable"][0]
        why.append({"text": "A similar award: " + e["title"] + ".", "refs": [e["ref"]]})
    return {"summary": "Work for " + d["notice"]["buyer"] + ": " + d["notice"]["title"] + ".",
            "requirements": ["Meet the conditions of participation set out in the notice.", "Register on the buyer's e-tendering portal."],
            "suggestion": d["card"]["max_suggestion"], "why": why}


class FakeLane:
    """The lane's HTTP contract, played back: POST /v1/jobs -> 202 id; GET /v1/jobs/<id> -> queued once, then done."""

    def __init__(self, answer=good_answer, post=None, poll=None, delay=0.0, ping=(200, {"ok": True})):
        self.answer, self.post_script, self.poll_script, self.delay = answer, list(post or []), list(poll or []), delay
        self.ping = ping                     # batch L3: POST /v1/ping (no answer made): the lane's own health, asked only on doubt
        self.bodies, self.calls, self.jobs = [], [], {}
        self.lock = threading.Lock()
        self.now = self.peak = 0
        self.headers = []

    def __call__(self, method, url, headers, body=None):
        with self.lock:
            self.calls.append((method, url))
            self.headers.append(dict(headers))
        if method == "POST" and url.endswith("/v1/ping"):
            return self.ping
        if method == "POST":
            with self.lock:
                self.bodies.append(body)
                step = self.post_script.pop(0) if self.post_script else None
            if callable(step):
                return step(body)
            if step is not None:
                return step
            jid = "job-%d" % len(self.bodies)
            with self.lock:
                self.jobs[jid] = {"body": body, "polls": 0}
            return 202, {"ok": True, "id": jid, "status": "queued", "poll": "/v1/jobs/" + jid + "?wait=25"}
        jid = url.split("/v1/jobs/")[1].split("?")[0]
        with self.lock:
            self.now += 1
            self.peak = max(self.peak, self.now)
            step = self.poll_script.pop(0) if self.poll_script else None
        try:
            if self.delay:
                time.sleep(self.delay)
            if step is not None:
                return step
            j = self.jobs[jid]
            j["polls"] += 1
            if j["polls"] == 1:
                return 200, {"ok": True, "id": jid, "status": "working"}
            ans = self.answer(j["body"])
            if ans is None:
                return 502, {"ok": False, "code": "failed", "status": "failed"}
            return 200, {"ok": True, "id": jid, "status": "done", "format": "json", "json": ans, "model": "claude-sonnet-test",
                         "latency_ms": 1200, "usage": {"input_tokens": 9000, "output_tokens": 700}}
        finally:
            with self.lock:
                self.now -= 1


@unittest.skipUnless(HAS_SERVICE, "set SERVICE_DIR to the unpacked service code")
class Base(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix="bidly-analysis-")
        self.state = os.path.join(self.tmp, "state")
        self.data = os.path.join(self.tmp, "data")
        os.makedirs(os.path.join(self.state, "notices"))
        os.makedirs(os.path.join(self.data, "bid-cards"))
        self.sleeps = []

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def world(self, notices, awards=()):
        with gzip.open(os.path.join(self.state, "notices", "tenders.json.gz"), "wt", encoding="utf-8") as fh:
            json.dump({"v": 1, "notices": [r for r, _rel, _c in notices]}, fh)
        with gzip.open(os.path.join(self.state, "notices", "awards-2026-01.json.gz"), "wt", encoding="utf-8") as fh:
            json.dump({"v": 1, "notices": list(awards)}, fh)
        with open(os.path.join(self.data, "tenders.json"), "w", encoding="utf-8") as fh:
            json.dump([{"id": r["key"], "regions": ["South West"]} for r, _rel, _c in notices], fh)
        for r, _rel, c in notices:
            if c:
                with open(os.path.join(self.data, "bid-cards", card_name(r["key"]) + ".json"), "w", encoding="utf-8") as fh:
                    json.dump(c, fh)

    def go(self, notices, lane=None, cfg=None, env=None, fetcher=None, dry_run=False, minutes=50, clock=time.monotonic, now=NOW):
        cfg = dict(ON, **(cfg or {}))
        env = ON_ENV if env is None else env
        fetcher = fetcher or FakeFetcher(notices)
        lane_obj = None
        if lane is not None:
            per_flight, per_min = A.lane_share(cfg["analysis_lane_share"])
            lane_obj = A.Lane(cfg["analysis_url"], TOKEN, A.Limiter(per_min), http=lane, sleep=self.sleeps.append)
        logs = []
        rep = A.run(self.state, self.data, cfg, env, now=now, lane=lane_obj, fetcher=fetcher, dry_run=dry_run, max_minutes=minutes,
                    clock=clock, log=logs.append)
        self.logs = logs
        return rep

    def stored(self):
        return A.Store(os.path.join(self.state, "analysis")).items


class TheSwitch(Base):
    def test_shipped_config_is_on_for_the_newest_twenty(self):
        with open(os.path.join(ROOT, "app", "config.json"), encoding="utf-8") as fh:
            c = json.load(fh)
        self.assertIs(c["analysis_enabled"], True)
        self.assertEqual((c["analysis_newest"], c["analysis_per_run"], c["analysis_lane_share"]), (20, 20, 0.67), "more only on Shane's word")
        self.assertEqual(c["analysis_url"], c["supabase_url"] + "/functions/v1/analysis-lane")
        s = A.settings(os.path.join(ROOT, "app", "config.json"))
        self.assertEqual(s, {k: c[k] for k in A.DEFAULTS})
        self.assertEqual(A.DEFAULTS, {"analysis_enabled": False, "analysis_per_run": 300, "analysis_lane_share": 0.67, "analysis_newest": 20, "analysis_url": ""})

    def test_odd_settings_fall_back(self):
        p = os.path.join(self.tmp, "c.json")
        for raw, want in [({"analysis_enabled": "true"}, False), ({"analysis_enabled": 1}, False), ({"analysis_enabled": True}, True)]:
            open(p, "w").write(json.dumps(raw))
            self.assertEqual(A.settings(p)["analysis_enabled"], want, raw)
        open(p, "w").write(json.dumps({"analysis_per_run": 10000, "analysis_lane_share": 3}))
        self.assertEqual((A.settings(p)["analysis_per_run"], A.settings(p)["analysis_lane_share"]), (300, 0.67))
        open(p, "w").write(json.dumps({}))
        self.assertEqual(A.settings(p)["analysis_per_run"], 300, "batch L3: the default is 300 a run")
        for odd in (0, -1, True, "all", None, 10 ** 6, 20.0):
            open(p, "w").write(json.dumps({"analysis_newest": odd}))
            self.assertEqual(A.settings(p)["analysis_newest"], 20, "never 'all': %r" % (odd,))
        open(p, "w").write(json.dumps({"analysis_per_run": 60}))
        self.assertEqual(A.settings(p)["analysis_per_run"], 60, "a smaller cap in config.json is kept")

    def test_gate_needs_the_setting_and_the_function_address(self):
        self.assertFalse(A.gate({"analysis_enabled": False, "analysis_url": URL})[0])
        self.assertFalse(A.gate(dict(ON, analysis_url=""))[0])
        self.assertFalse(A.gate(dict(ON, analysis_url="http://project.example.test"))[0])
        self.assertTrue(A.gate(ON)[0])

    def test_off_reads_nothing_and_calls_nothing(self):
        n = [t1()]
        self.world(n)
        lane, f = FakeLane(), FakeFetcher(n)
        rep = self.go(n, lane=lane, cfg={"analysis_enabled": False}, fetcher=f)
        self.assertEqual((rep["read"], lane.calls, f.calls), (0, [], []))
        self.assertFalse(os.path.exists(os.path.join(self.state, "analysis")))
        rep = self.go(n, lane=lane, cfg={"analysis_url": ""}, fetcher=f)
        self.assertEqual((rep["read"], lane.calls, f.calls), (0, [], []))

    def test_share_of_the_lane(self):
        self.assertEqual(A.lane_share(0.67), (2, 40))
        self.assertEqual(A.lane_share(1), (3, 60))
        self.assertEqual(A.lane_share(0.1), (1, 6))


class TheRead(Base):
    def test_one_read_is_stored_with_code_facts_and_checked_words(self):
        n = [t1()]
        self.world(n)
        lane = FakeLane()
        rep = self.go(n, lane=lane)
        self.assertEqual((rep["read"], rep["stored"], rep["failed"]), (1, 1, 0), self.logs)
        e = self.stored()[n[0][0]["key"]]
        f = e["facts"]
        self.assertEqual(f["buyer"], "Leicestershire County Council")
        self.assertEqual(f["value"]["amount"], 17850000.0)
        self.assertEqual(f["closing"], "2027-02-12T10:00:00Z")
        self.assertEqual(f["lots"]["n"], 8)
        self.assertEqual(f["contract"]["months"], 24)
        self.assertEqual(f["contract"]["max_end"][:10], "2031-06-30")
        self.assertIn({"name": "Quality", "type": "quality", "weight": 60}, f["award_criteria"])
        self.assertIn({"name": "Price", "type": "price", "weight": 40}, f["award_criteria"])
        self.assertTrue(f["framework"])
        self.assertEqual(f["read_from"], "notice text only")
        self.assertIn(f["documents"], ("no", "unknown"))
        self.assertEqual(e["read"]["basis"], "similar-award signals")
        self.assertEqual(e["read"]["suggestion"], "maybe", "a framework card says maybe at most")
        self.assertTrue(3 <= len(e["read"]["why"]) <= 5)
        self.assertEqual(e["h"], A.text_hash(A.notice_text(n[0][1], n[0][0], A.Scrub())))

    def test_the_request_follows_the_lane_contract(self):
        n = [t2()]
        self.world(n)
        lane = FakeLane()
        self.go(n, lane=lane)
        b = lane.bodies[0]
        self.assertEqual(set(b), {"input", "format", "schema", "functions", "client_id", "data"})
        self.assertEqual((b["format"], b["functions"]), ("json", []))
        self.assertEqual(b["schema"], A.SCHEMA)
        self.assertLessEqual(len(b["input"]), 200000)
        self.assertLessEqual(len(json.dumps(b["data"])), 600000)
        self.assertLessEqual(len(json.dumps(b["schema"])), 8000)
        self.assertEqual(lane.calls[0], ("POST", "%s/v1/jobs" % URL))
        self.assertTrue(all(h.get("Authorization") == "Bearer test-identity" and "Origin" not in h and "x-ai-key" not in h for h in lane.headers))
        self.assertTrue(any(m == "GET" and "/v1/jobs/job-1?wait=25" in u for m, u in lane.calls))

    def test_go_card_allows_bid_and_the_incumbent_is_cited(self):
        aw = [{"stage": "award", "buyer": "Stonewater Limited", "suppliers": [{"name": "Henlade Homes Ltd"}], "title": "Phase one homes",
               "cpvs": ["45000000"], "award_value": 6100000, "date_signed": "2021-05-01T00:00:00Z", "url": "https://www.find-tender.service.gov.uk/Notice/9-2021"}]
        n = [t2()]
        self.world(n, aw)
        def ans(body):
            a = good_answer(body)
            a["suggestion"] = "bid"
            a["why"][0] = {"text": "Henlade Homes Ltd won earlier similar work for this buyer.", "refs": ["i1"]}
            return a
        lane = FakeLane(answer=ans)
        rep = self.go(n, lane=lane)
        self.assertEqual(rep["stored"], 1, rep)
        e = self.stored()[n[0][0]["key"]]
        self.assertEqual(e["read"]["suggestion"], "bid")
        self.assertEqual(e["evidence"]["i1"]["winner"], "Henlade Homes Ltd")
        self.assertEqual(lane.bodies[0]["data"]["incumbents"][0]["ref"], "i1")

    def test_nothing_personal_is_sent_or_kept(self):
        n = [t1(), t3()]
        self.world(n)
        lane = FakeLane()
        self.go(n, lane=lane)
        sent = json.dumps(lane.bodies)
        for bad in ("Pat Example", "pat.example", "example.invalid", "07700", "Sam Resident", "Private Road", "1 Example Street", "AB1 2CD", "contactPoint"):
            self.assertNotIn(bad, sent, bad)
        cf = next(b for b in lane.bodies if b["data"]["notice"]["title"].startswith("Level access"))
        self.assertTrue(cf["data"]["notice"]["description"].startswith("(Not kept"), "a text with a mobile number is withheld whole")
        self.assertIn("Townville, AB1", json.dumps(cf["data"]["notice"]["location"]))
        kept = json.dumps(self.stored())
        for bad in ("example.invalid", "07700", "Sam Resident", "Private Road"):
            self.assertNotIn(bad, kept, bad)
        self.assertEqual(self.stored()[n[1][0]["key"]]["facts"]["documents"], "yes", "a bidding document linked in the data")

    def test_documents_status(self):
        S = A.Scrub()
        self.assertEqual(A.documents_status({"documents": [{"type": "biddingDocuments", "link": True}]}), "yes")
        self.assertEqual(A.documents_status({"documents": [{"type": "tenderNotice", "link": True}], "description": "Register on the e-tendering portal"}), "unknown")
        self.assertEqual(A.documents_status({"documents": [{"type": "tenderNotice", "link": True}], "description": "Repairs to a roof."}), "no")
        self.assertEqual(A.notice_text({"tender": {"title": "x"}}, {"source": "fts"}, S).get("documents", []), [])


class TheChecks(Base):
    def one(self, answer, notices=None):
        n = notices or [t1()]
        self.world(n)
        lane = FakeLane(answer=answer)
        rep = self.go(n, lane=lane)
        return rep, lane

    def refused(self, mutate, code):
        def ans(body):
            a = good_answer(body)
            mutate(a, body)
            return a
        rep, lane = self.one(ans)
        self.assertEqual(rep["stored"], 0, code)
        self.assertEqual(len(lane.bodies), 2, "one retry, then nothing")
        self.assertIn(code, lane.bodies[1]["input"], "the retry carries the checker's codes")
        self.assertEqual(self.stored(), {})
        self.assertTrue(rep["failures"] and code in rep["failures"][0], rep["failures"])

    def test_an_invented_number_is_refused(self):
        self.refused(lambda a, b: a["why"].__setitem__(0, {"text": "Similar jobs went for about £3.37m.", "refs": ["card"]}), "number")

    def test_a_number_in_words_is_refused(self):
        self.refused(lambda a, b: a.__setitem__("summary", "Repairs for the council worth several million pounds."), "number_words")

    def test_win_probability_is_refused(self):
        self.refused(lambda a, b: a["why"].__setitem__(1, {"text": "You have a good chance of winning this one.", "refs": ["card"]}), "win_probability")

    def test_contact_details_and_links_are_refused(self):
        self.refused(lambda a, b: a["requirements"].append("Ask questions at bids@example.test"), "contact_or_link")

    def test_markup_is_refused(self):
        self.refused(lambda a, b: a.__setitem__("summary", "Repairs <b>framework</b> for the council estate."), "markup")

    def test_an_unknown_ref_is_refused(self):
        self.refused(lambda a, b: a["why"][0].__setitem__("refs", ["e99"]), "ref_unknown")

    def test_a_raised_suggestion_is_refused(self):
        self.refused(lambda a, b: a.__setitem__("suggestion", "bid"), "suggestion_raised")

    def test_a_framework_never_says_bid_even_on_a_go_card(self):
        row, rel, card = t1()
        card = dict(card, verdict="go")
        def ans(body):
            self.assertEqual(body["data"]["card"]["max_suggestion"], "maybe")
            return dict(good_answer(body), suggestion="bid")
        rep, lane = self.one(ans, [(row, rel, card)])
        self.assertEqual((rep["stored"], len(lane.bodies)), (0, 2))
        self.assertIn("suggestion_raised", lane.bodies[1]["input"])

    def test_a_bad_shape_is_refused(self):
        self.refused(lambda a, b: a.__setitem__("why", a["why"][:2]), "shape")

    def test_a_number_from_the_notice_is_allowed_in_its_own_forms(self):
        def ans(body):
            a = good_answer(body)
            a["why"][2] = {"text": "Quality is 60% and price 40%; the estimate is £17.85m over 8 lots.", "refs": ["notice"]}
            a["requirements"].append("Price on the Commercial Pricing Schedule (30% labour rates, 10% job pricing).")
            return a
        rep, lane = self.one(ans)
        self.assertEqual((rep["stored"], len(lane.bodies)), (1, 1), rep["failures"])

    def test_the_retry_fixes_it(self):
        state = {"n": 0}
        def ans(body):
            state["n"] += 1
            a = good_answer(body)
            if state["n"] == 1:
                a["summary"] = "Repairs framework for about 9000 council homes."
            return a
        rep, lane = self.one(ans)
        self.assertEqual((rep["stored"], len(lane.bodies)), (1, 2))
        self.assertNotEqual(lane.bodies[0]["client_id"], lane.bodies[1]["client_id"])

    def test_the_number_check_is_the_advisors_own(self):
        src = open(os.path.join(TOOLS, "numbers_check.js"), encoding="utf-8").read()
        self.assertIn("require(path.join(__dirname, '..', 'app', 'js', 'advisor.js'))", src)
        self.assertIn("A.checkNumbers(", src)
        adv = open(os.path.join(ROOT, "app", "js", "advisor.js"), encoding="utf-8").read()
        self.assertIn("literalNumbers(bare, by, err).forEach", adv, "Our read uses the same rule")
        self.assertEqual(adv, open(os.path.join(ROOT, "supabase", "functions", "_shared", "advisor.js"), encoding="utf-8").read())
        errs = A.numbers_check([{"where": "x", "text": "39 homes, £10.3m, 70%"}, {"where": "y", "text": "40 homes"}],
                               {"notice": {"description": "39 mixed-tenure homes", "value": {"amount": 10300000.0}}, "facts": {"value": {"amount": 10300000.0}},
                                "comparable": [], "incumbents": [], "x": "price 70"}, [])
        self.assertEqual([(e["where"], e["code"]) for e in errs], [("y", "number")])

    def test_no_checker_means_no_answer(self):
        old = A.CHECKER
        try:
            A.CHECKER = os.path.join(self.tmp, "missing.js")
            errs = A.numbers_check([{"where": "x", "text": "nothing"}], {}, [])
        finally:
            A.CHECKER = old
        self.assertTrue(errs and errs[0]["code"] == "checker_unavailable")


class TheLane(Base):
    def keep_old(self, lane, code=None):
        shutil.rmtree(os.path.join(self.state, "analysis"), ignore_errors=True)   # each case from a clean store
        n = [t1()]
        self.world(n)
        self.go(n, lane=FakeLane())
        before = json.dumps(self.stored(), sort_keys=True)
        row, rel, card = n[0]
        rel = copy.deepcopy(rel)
        rel["tender"]["description"] += " Changed."
        row = dict(row, release_date="2026-12-20T10:00:00Z")
        n2 = [(row, rel, card)]
        self.world(n2)
        rep = self.go(n2, lane=lane)
        self.assertEqual(rep["stored"], 0)
        self.assertEqual(json.dumps(self.stored(), sort_keys=True), before, "the old analysis stays")
        if code:
            self.assertIn(code, rep["stop"])
        return rep

    def test_lane_off_stops_the_run_and_keeps_the_old_read(self):
        for code in ("lane_off", "paused", "home_offline", "plan_limit"):
            lane = FakeLane(post=[(503, {"ok": False, "code": code})])
            self.keep_old(lane, code)
            self.assertEqual(len(lane.calls), 1, code)

    def test_bad_key_and_not_allowed_stop(self):
        for st, code in ((401, "bad_key"), (403, "not_allowed")):
            self.keep_old(FakeLane(post=[(st, {"ok": False, "code": code})]), code)

    def test_cloudflare_page_failed_job_and_timeout_store_nothing(self):
        for poll in ([(200, {"ok": True, "status": "working"}), (502, None)],
                     [(502, {"ok": False, "status": "failed", "code": "failed"})] * 2,     # asked twice (29 Dec 2026)
                     [(504, {"ok": False, "status": "failed", "code": "timeout"})],
                     [(200, {"ok": True, "status": "needs", "needs": [{"name": "x"}]})],
                     [(200, {"ok": True, "status": "done", "format": "text", "text": "hi"})],
                     [(200, {"ok": True, "status": "done", "format": "text", "text": "hi", "json": {"summary": "x"}})],
                     [(200, {"ok": False, "status": "done", "format": "json", "json": {}})]):
            self.keep_old(FakeLane(poll=list(poll)))

    def test_busy_backs_off_then_reads(self):
        n = [t1()]
        self.world(n)
        lane = FakeLane(post=[(429, {"ok": False, "code": "rate_limited"}), (503, {"ok": False, "code": "busy"})])
        rep = self.go(n, lane=lane)
        self.assertEqual(rep["stored"], 1)
        self.assertEqual(self.sleeps[:2], [15, 30], "backs off 15 s, then 30 s")

    def test_busy_too_long_stops(self):
        n = [t1()]
        self.world(n)
        lane = FakeLane(post=[(429, {"ok": False, "code": "rate_limited"})] * (A.BUSY_TRIES + 1))
        rep = self.go(n, lane=lane)
        self.assertEqual(rep["stored"], 0)
        self.assertIn("busy", rep["stop"])

    def test_concurrency_never_above_the_share(self):
        n = extra_rows(8)
        self.world(n)
        lane = FakeLane(delay=0.05)
        rep = self.go(n, lane=lane)
        self.assertEqual(rep["stored"], 8, rep["failures"])
        self.assertLessEqual(lane.peak, 2)
        self.assertGreaterEqual(lane.peak, 1)

    def test_requests_a_minute_never_above_the_share(self):
        t = {"now": 0.0}
        lim = A.Limiter(3, clock=lambda: t["now"], sleep=lambda s: t.__setitem__("now", t["now"] + s))
        stamps = []
        for _ in range(10):
            lim.take()
            stamps.append(t["now"])
        for i in range(len(stamps)):
            self.assertLessEqual(sum(1 for s in stamps if stamps[i] <= s < stamps[i] + 60), 3)
        self.assertGreaterEqual(stamps[-1], 180)


class TheQueue(Base):
    def test_cap_per_run(self):
        n = extra_rows(7)
        self.world(n)
        lane = FakeLane()
        rep = self.go(n, lane=lane, cfg={"analysis_per_run": 3})
        self.assertEqual((rep["read"], rep["stored"], len(lane.bodies)), (3, 3, 3))
        rep = self.go(n, lane=lane, cfg={"analysis_per_run": 3})
        self.assertEqual(rep["stored"], 3)
        self.assertEqual(len(self.stored()), 6, "the next run takes the next ones")

    def test_newest_and_soonest_closing_first(self):
        rows = [{"key": "k%d" % i, "stage": "tender", "published": "2026-12-%02dT00:00:00Z" % (i + 1),
                 "deadline": "2027-%02d-01T00:00:00Z" % (i + 1) if i % 2 else "2026-12-%02dT12:00:00Z" % (22 + i)} for i in range(8)]
        order = [r["key"] for r in A.queue_order(A.candidates(rows, NOW), NOW)]
        self.assertEqual(order[:4], ["k0", "k7", "k2", "k6"], order)
        self.assertEqual(sorted(order), sorted(r["key"] for r in rows))

    def test_closing_too_soon_closed_and_samples_are_left_out(self):
        rows = [{"key": "a", "stage": "tender", "deadline": "2026-12-21T10:00:00Z"}, {"key": "b", "stage": "tender", "deadline": "2026-12-20T10:00:00Z"},
                {"key": "c", "stage": "tender", "deadline": "2027-01-01T00:00:00Z", "sample": True}, {"key": "d", "stage": "award", "deadline": "2027-01-01T00:00:00Z"},
                {"key": "e", "stage": "tender", "deadline": ""}, {"key": "f", "stage": "tender", "deadline": "2027-01-01T00:00:00Z"}]
        self.assertEqual([r["key"] for r in A.candidates(rows, NOW)], ["e", "f"])

    def test_notices_that_are_not_open_are_never_picked(self):
        base = {"stage": "tender", "status": "active", "published": NOW[:10] + "T00:00:00Z", "title": "Roof repairs"}
        rows = [{**base, "key": "open"}, {**base, "key": "planned", "status": "planned"}, {**base, "key": "old", "published": "2020-01-01T09:00:00Z"},
                {**base, "key": "pin", "description": "This is a Prior Information Notice."}, {**base, "key": "dated", "published": "2020-01-01T09:00:00Z", "deadline": "2099-01-01T12:00:00Z"}]
        self.assertEqual([r["key"] for r in A.candidates(rows, NOW)], ["open", "dated"])

    def test_read_once_and_again_only_when_the_text_changes(self):
        n = [t1()]
        self.world(n)
        lane, f = FakeLane(), FakeFetcher(n)
        self.go(n, lane=lane, fetcher=f)
        h1 = self.stored()[n[0][0]["key"]]["h"]
        self.assertEqual(A.pending(self.state, NOW), 0)
        rep = self.go(n, lane=lane, fetcher=f)
        self.assertEqual((rep["read"], len(lane.bodies), len(f.calls)), (0, 1, 1), "unchanged: not even fetched")
        row, rel, card = n[0]
        n2 = [(dict(row, release_date="2026-12-19T00:00:00Z"), rel, card)]
        self.world(n2)
        self.assertEqual(A.pending(self.state, NOW), 1)
        rep = self.go(n2, lane=lane, fetcher=FakeFetcher(n2))
        self.assertEqual((rep["unchanged"], rep["read"], len(lane.bodies)), (1, 0, 1), "same text: fetched, not read")
        self.assertEqual(A.pending(self.state, NOW), 0)
        rel2 = copy.deepcopy(rel)
        rel2["tender"]["lots"][0]["description"] += " Now includes out-of-hours call-outs."
        n3 = [(dict(row, release_date="2026-12-20T00:00:00Z"), rel2, card)]
        self.world(n3)
        rep = self.go(n3, lane=lane, fetcher=FakeFetcher(n3))
        self.assertEqual((rep["read"], rep["stored"], len(lane.bodies)), (1, 1, 2))
        self.assertNotEqual(self.stored()[row["key"]]["h"], h1)

    def test_a_failed_reread_is_tried_again_next_run(self):
        n = [t1()]
        self.world(n)
        self.go(n, lane=FakeLane())
        row, rel, card = n[0]
        rel2 = copy.deepcopy(rel)
        rel2["tender"]["title"] += " (amended)"
        n2 = [(dict(row, release_date="2026-12-20T00:00:00Z"), rel2, card)]
        self.world(n2)
        self.go(n2, lane=FakeLane(post=[(503, {"ok": False, "code": "home_offline"})]), fetcher=FakeFetcher(n2))
        self.assertEqual(A.pending(self.state, NOW), 1, "the change is still waiting")
        rep = self.go(n2, lane=FakeLane(), fetcher=FakeFetcher(n2))
        self.assertEqual(rep["stored"], 1)

    def test_gives_up_on_a_text_after_three_failed_runs(self):
        """batch L2: tried again 6 h after the first failure, 24 h after the second, then set aside for 7 days."""
        n = [t1()]
        self.world(n)
        bad = lambda body: dict(good_answer(body), summary="About 12345 homes to repair across the county.")  # noqa: E731
        for at in (0, 6, 30):
            rep = self.go(n, lane=FakeLane(answer=bad), now=later(at))
            self.assertEqual(rep["read"], 1, at)
        q = A.Store(os.path.join(self.state, "analysis")).queue[n[0][0]["key"]]
        self.assertEqual((q["fails"], q["last_try"], q["next"]), (3, later(30), later(30 + 168)))
        lane = FakeLane(answer=bad)
        rep = self.go(n, lane=lane, now=later(31))
        self.assertEqual((rep["read"], lane.calls), (0, []))
        row, rel, card = n[0]
        n2 = [(dict(row, release_date="2026-12-20T00:00:00Z"), rel, card)]
        self.world(n2)
        rep = self.go(n2, lane=lane, now=later(32))
        self.assertEqual((rep["read"], rep["skipped_gave_up"], lane.calls), (0, 1, []), "the row changed, the text did not: still set aside")
        rep = self.go(n2, lane=FakeLane(), now=later(30 + 168))
        self.assertEqual(rep["stored"], 1, "7 days on, it is tried again")

    def test_a_job_that_keeps_failing_goes_last_then_waits_for_a_new_text(self):
        n = extra_rows(3)
        self.world(n)
        failing = A.card_file(n[0][0]["key"])
        lane = FakeLane(answer=lambda body: None if failing in body["client_id"] else good_answer(body))
        rep = self.go(n, lane=lane, cfg={"analysis_per_run": 3})
        self.assertEqual((rep["stored"], rep["failed"]), (2, 1))
        for at in (6, 30):
            lane = FakeLane(answer=lambda body: None)
            rep = self.go(n, lane=lane, now=later(at))
            self.assertEqual(rep["read"], 1, "only the failing one is left, and it is tried")
        lane = FakeLane()
        rep = self.go(n, lane=lane, now=later(31))
        self.assertEqual((rep["read"], lane.calls), (0, []), "after three failed runs it is set aside")

    def test_the_lane_being_away_never_counts_against_a_notice(self):
        n = [t1()]
        self.world(n)
        for post, poll in (([(503, {"ok": False, "code": "home_offline"})], None), (None, [(0, None)]), (None, [(502, None)]),
                           (None, [(504, {"ok": False, "code": "timeout"})]), ([(503, {"ok": False, "code": "paused"})], None)):
            self.go(n, lane=FakeLane(post=post, poll=poll))
        self.assertEqual(A.Store(os.path.join(self.state, "analysis")).queue[n[0][0]["key"]].get("fails"), None)
        rep = self.go(n, lane=FakeLane())
        self.assertEqual(rep["stored"], 1)

    def test_a_notice_that_failed_before_goes_to_the_back(self):
        n = extra_rows(4)
        self.world(n)
        st = A.Store(os.path.join(self.state, "analysis"))
        first = A.queue_order(A.candidates(A.load_rows(self.state), NOW), NOW)[0]["key"]
        st.queue[first] = {"fails": 1, "fail_h": "x"}
        st.save(NOW)
        lane = FakeLane()
        self.go(n, lane=lane, cfg={"analysis_per_run": 1})
        self.assertNotIn(A.card_file(first), lane.bodies[0]["client_id"])

    def test_fetch_failures_store_nothing_and_stop_after_five(self):
        n = extra_rows(8)
        self.world(n)
        lane = FakeLane()
        rep = self.go(n, lane=lane, fetcher=FakeFetcher(n, fail={r["ocid"] for r, _x, _c in n}))
        self.assertEqual((rep["fetch_failed"], rep["read"], lane.calls), (A.FETCH_FAILS_IN_A_ROW, 0, []))
        self.assertIn("fetches failed", rep["stop"])

    def test_closed_notices_leave_the_store(self):
        n = [t1(), t2()]
        self.world(n)
        self.go(n, lane=FakeLane())
        self.assertEqual(len(self.stored()), 2)
        self.world([n[1]])
        rep = self.go([n[1]], lane=FakeLane())
        self.assertEqual((rep["pruned"], list(self.stored())), (1, [n[1][0]["key"]]))

    def test_dry_run_calls_no_lane_and_changes_nothing(self):
        n = extra_rows(3)
        self.world(n)
        rep = self.go(n, lane=None, cfg={"analysis_enabled": False}, env={}, dry_run=True)
        self.assertEqual((rep["read"], rep["stored"]), (3, 0))
        self.assertFalse(os.path.exists(os.path.join(self.state, "analysis")), "a dry run writes nothing")

    def test_time_limit(self):
        n = extra_rows(4)
        self.world(n)
        t = {"now": 0.0}
        def clock():
            t["now"] += 400
            return t["now"]
        rep = self.go(n, lane=FakeLane(), minutes=10, clock=clock)
        self.assertIn("time", rep["stop"])
        self.assertLess(rep["read"], 4)


class TheStoreAndPublishing(Base):
    def test_shards_are_small_and_keyed_by_id_and_hash(self):
        n = extra_rows(6) + [t2()]
        self.world(n)
        self.go(n, lane=FakeLane())
        folder = os.path.join(self.state, "analysis")
        shards = [f for f in os.listdir(folder) if re.fullmatch(r"[0-9a-f]{2}\.json", f)]
        self.assertTrue(shards)
        for f in shards:
            items = json.load(open(os.path.join(folder, f)))["items"]
            for tid, e in items.items():
                self.assertEqual(f[:2], A.shard(tid))
                self.assertEqual(e["id"], tid)
                self.assertRegex(e["h"], r"^[0-9a-f]{16}$")
        ix = json.load(open(os.path.join(folder, "index.json")))
        self.assertEqual(ix["n"], 7)
        self.assertEqual(ix["basis"], "similar-award signals")

    def test_publish_only_open_notices_and_hold_back_anything_private(self):
        n = [t1(), t2()]
        self.world(n)
        self.go(n, lane=FakeLane())
        st = A.Store(os.path.join(self.state, "analysis"))
        e = st.items[n[1][0]["key"]]
        e["read"]["requirements"].append("write to someone@example.test")
        st.put(e)
        st.save(NOW)
        out = os.path.join(self.tmp, "site")
        rep = A.publish(os.path.join(self.state, "analysis"), out, [n[0][0]["key"], n[1][0]["key"], "other"])
        self.assertEqual((rep["n"], rep["held"]), (1, [n[1][0]["key"]]))
        files = os.listdir(os.path.join(out, "analysis"))
        self.assertIn("index.json", files)
        self.assertNotIn("_queue.json", files)
        pub = "".join(open(os.path.join(out, "analysis", f)).read() for f in files)
        self.assertNotIn("example.test", pub)
        rep = A.publish(os.path.join(self.state, "analysis"), out, [n[0][0]["key"]])
        self.assertEqual(rep["n"], 1)
        self.assertEqual(A.publish(os.path.join(self.state, "analysis"), out, [])["n"], 0, "a closed notice is not published")
        self.assertEqual(A.publish(os.path.join(self.tmp, "none"), out, [])["n"], 0)
        self.assertEqual(os.listdir(os.path.join(out, "analysis")), ["index.json"], "nothing read yet: an empty index, no 404")
        self.assertEqual(json.load(open(os.path.join(out, "analysis", "index.json")))["n"], 0)

    def test_the_state_check_passes(self):
        n = [t1(), t3()]
        self.world(n)
        self.go(n, lane=FakeLane())
        import sys
        if SERVICE not in sys.path:
            sys.path.insert(0, SERVICE)
        from bidscaffold.state import find_emails_in_tree
        self.assertEqual(find_emails_in_tree(os.path.join(self.state, "analysis")), [])


class TheFetcher(Base):
    def test_find_a_tender_record_package(self):
        row, rel, _c = t1()
        seen = []
        f = A.Fetcher(get=lambda u: seen.append(u) or {"records": [{"compiledRelease": rel}]})
        self.assertEqual(f.release(row)["tender"]["title"], rel["tender"]["title"])
        self.assertEqual(seen, ["https://www.find-tender.service.gov.uk/api/1.0/ocdsRecordPackages/ocds-h6vhtk-051508"])
        with self.assertRaises(LookupError):
            A.Fetcher(get=lambda u: {"records": []}).release(row)

    def test_contracts_finder_search_around_its_time(self):
        row, rel, _c = t3()
        other = dict(rel, ocid="ocds-other")
        older = dict(rel, date="2026-12-01T00:00:00Z", tender=dict(rel["tender"], title="old"))
        seen = []
        f = A.Fetcher(get=lambda u: seen.append(u) or {"releases": [other, older, rel], "links": {}})
        self.assertEqual(f.release(row)["tender"]["title"], "Level access shower adaptation")
        self.assertIn("publishedFrom=2026-12-18T09%3A58%3A00Z", seen[0])
        self.assertIn("contractsfinder.service.gov.uk/Published/Notices/OCDS/Search", seen[0])

    def test_scotland_month_lists(self):
        rel = {"ocid": "ocds-r6ebe6-1", "tender": {"title": "Scottish roof"}}
        row = {"source": "pcs", "ocid": "ocds-r6ebe6-1", "published": "2026-11-04T00:00:00Z", "key": "pcs:tender:ocds-r6ebe6-1"}
        seen = []
        def pg(src, url):
            seen.append(url)
            return {"releases": [rel]} if "noticeType=5" in url else {"releases": []}
        self.assertEqual(A.Fetcher(get=None, portal_get=pg).release(row)["tender"]["title"], "Scottish roof")
        self.assertTrue(all("dateFrom=11-2026" in u for u in seen))
        self.assertTrue(all("noticeType=1&" not in u and "noticeType=3&" not in u for u in seen), "tender types only")


class BatchL2SetAside(Base):
    """Defect 1: a notice that can never be fetched (or that the lane refuses as too large / not found) is set aside."""

    def queue(self):
        return A.Store(os.path.join(self.state, "analysis")).queue

    def test_five_unfetchable_notices_at_the_front_never_block_the_rest(self):
        n = extra_rows(8)
        self.world(n)
        order = [r["key"] for r in A.queue_order(A.candidates([r for r, _x, _c in n], NOW), NOW)]
        bad = {r["ocid"] for r, _x, _c in n if r["key"] in order[:5]}
        f = FakeFetcher(n, fail=bad)
        rep = self.go(n, lane=FakeLane(), fetcher=f)
        self.assertEqual((rep["fetch_failed"], rep["stored"], rep["source_skipped"]), (5, 0, 3), rep)
        q = self.queue()
        for k in order[:5]:
            self.assertEqual((q[k]["fails"], q[k]["fail_h"], q[k]["last_try"], q[k]["next"]), (1, "fetch", NOW, later(6)), k)
            self.assertIn("fetch LookupError", q[k]["last"])
        self.assertEqual(A.pending(self.state, later(1)), 3, "the five are not pending while set aside")
        f2 = FakeFetcher(n, fail=bad)
        rep = self.go(n, lane=FakeLane(), fetcher=f2, now=later(1))
        self.assertEqual((rep["stored"], rep["fetch_failed"], rep["backing_off"]), (3, 0, 5), rep)
        self.assertEqual(sorted(f2.calls), sorted(order[5:]), "the five were not even fetched")
        self.assertEqual(A.pending(self.state, later(2)), 0)
        self.assertEqual(A.pending(self.state, later(6)), 5, "6 hours on, they are tried again")
        rep = self.go(n, lane=FakeLane(), fetcher=FakeFetcher(n, fail=bad), now=later(6))
        self.assertEqual(self.queue()[order[0]]["fails"], 2)
        self.assertEqual(self.queue()[order[0]]["next"], later(6 + 24))
        rep = self.go(n, lane=FakeLane(), fetcher=FakeFetcher(n, fail=bad), now=later(30))
        self.assertEqual((self.queue()[order[0]]["fails"], self.queue()[order[0]]["next"]), (3, later(30 + 168)))
        self.assertEqual(A.pending(self.state, later(30 + 167)), 0, "then set aside for 7 days")
        rep = self.go(n, lane=FakeLane(), fetcher=FakeFetcher(n), now=later(30 + 168))
        self.assertEqual(rep["stored"], 5, "the source answers again: read")
        self.assertTrue(all("fails" not in self.queue()[k] for k in order), "a read clears the failure")

    def test_a_changed_row_is_fetched_at_once_even_while_set_aside(self):
        n = [t1()]
        self.world(n)
        self.go(n, lane=FakeLane(), fetcher=FakeFetcher(n, fail={n[0][0]["ocid"]}))
        row, rel, card = n[0]
        n2 = [(dict(row, release_date="2026-12-20T00:00:00Z"), rel, card)]
        self.world(n2)
        self.assertEqual(A.pending(self.state, later(1)), 1)
        rep = self.go(n2, lane=FakeLane(), now=later(1))
        self.assertEqual(rep["stored"], 1)

    def test_one_source_failing_does_not_stop_the_others(self):
        row, rel, card = t3()
        n = extra_rows(6) + [(dict(row, published="2026-11-01T10:00:00Z", release_date="2026-11-01T10:00:00Z"), rel, card)]
        self.world(n)
        order = [r["key"] for r in A.queue_order(A.candidates([r for r, _x, _c in n], NOW), NOW)]
        self.assertEqual(order[-1], n[-1][0]["key"], "Contracts Finder comes after the Find a Tender notices")
        f = FakeFetcher(n, fail={r["ocid"] for r, _x, _c in n if r["source"] == "fts"})
        rep = self.go(n, lane=FakeLane(), fetcher=f)
        self.assertEqual((rep["fetch_failed"], rep["stored"]), (5, 1), rep)
        self.assertIn(n[-1][0]["key"], self.stored(), "Contracts Finder read while Find a Tender is down")
        self.assertIn("fts: 5 notice fetches failed", rep["stop"])

    def test_too_large_and_not_found_are_counted_and_set_aside(self):
        # batch L3: not_found / bad_request / a raw 400 or 404 are counted only once the lane's own ping says it is there
        for st, code in ((413, "too_large"), (404, "not_found"), (400, "bad_request"), (413, None), (404, None)):
            shutil.rmtree(os.path.join(self.state, "analysis"), ignore_errors=True)
            n = [t1()]
            self.world(n)
            first = FakeLane(post=[(st, {"ok": False, "code": code} if code else None)])
            rep = self.go(n, lane=first)
            self.assertEqual((rep["stored"], rep["stop"]), (0, ""), code)
            self.assertEqual(any(u.endswith("/v1/ping") for _m, u in first.calls), st == 404 or st == 400, (st, code))
            q = self.queue()[n[0][0]["key"]]
            self.assertEqual((q.get("fails"), q.get("next")), (1, later(6)), (st, code, q))
            lane = FakeLane()
            rep = self.go(n, lane=lane, now=later(1))
            self.assertEqual((rep["read"], lane.calls), (0, []), "set aside: no lane call an hour later")

    def test_the_lane_being_away_is_not_set_aside(self):
        n = [t1()]
        self.world(n)
        self.go(n, lane=FakeLane(post=[(503, {"ok": False, "code": "home_offline"})]))
        q = self.queue()[n[0][0]["key"]]
        self.assertNotIn("fails", q)
        self.assertNotIn("next", q)
        self.assertEqual(A.pending(self.state, later(1)), 1)

    def test_the_lanes_own_failed_is_asked_once_more_in_the_same_run(self):
        """29 Dec 2026: 8 of the lane's jobs came back "failed" and most were read on a later try, hours later."""
        n = extra_rows(1)
        self.world(n)
        key = n[0][0]["key"]
        lane = FakeLane(post=[(502, {"ok": False, "status": "failed", "code": "failed"})])
        rep = self.go(n, lane=lane)
        self.assertEqual((rep["stored"], rep["failed"], len(lane.bodies)), (1, 0, 2), rep)
        self.assertNotEqual(lane.bodies[0]["client_id"], lane.bodies[1]["client_id"], "asked afresh, not the kept failure")
        self.assertNotIn("fails", self.queue()[key])

    def test_failed_twice_is_counted_once_and_set_aside(self):
        n = extra_rows(1)
        self.world(n)
        lane = FakeLane(post=[(502, {"ok": False, "status": "failed", "code": "failed"})] * 2)
        rep = self.go(n, lane=lane)
        self.assertEqual((rep["stored"], rep["failed"], len(lane.bodies)), (0, 1, 2), rep)
        self.assertEqual(self.queue()[n[0][0]["key"]]["fails"], 1)

    def test_the_schedule(self):
        q = {}
        for n, hours in ((1, 6), (2, 24), (3, 168), (4, 168)):
            A.record_failure(q, "h1", "s", "checks: number", NOW)
            self.assertEqual((q["fails"], q["next"]), (n, later(hours)))
        A.record_failure(q, "h2", "s", "checks: number", NOW)
        self.assertEqual(q["fails"], 1, "a new text starts again")
        self.assertEqual(len(A.BACKOFF_HOURS), A.GIVE_UP_AFTER)
        self.assertEqual(A.due(q, None, "s", later(5)), (False, "backoff"))
        self.assertEqual(A.due(q, None, "other", later(5)), (True, ""), "a changed row is fetched")
        self.assertEqual(A.due(q, None, "s", later(6)), (True, ""))


class BatchL2Saving(Base):
    """Defect 1 and 4: no 'updated'-only rewrite; the store is saved as it goes."""

    def files(self):
        folder = os.path.join(self.state, "analysis")
        return {f: open(os.path.join(folder, f), "rb").read() for f in sorted(os.listdir(folder))}

    def test_a_run_that_changes_nothing_rewrites_nothing(self):
        n = [t1(), t2()]
        self.world(n)
        self.go(n, lane=FakeLane())
        before = self.files()
        rep = self.go(n, lane=FakeLane(), now=later(1))
        self.assertEqual((rep["read"], rep["changed"]), (0, False))
        self.assertEqual(self.files(), before, "index.json is not rewritten for its time alone")
        row, rel, card = n[0]
        n2 = [(dict(row, release_date="2026-12-20T00:00:00Z"), rel, card), n[1]]
        self.world(n2)
        rep = self.go(n2, lane=FakeLane(), now=later(2))
        self.assertEqual(rep["unchanged"], 1)
        after = self.files()
        self.assertEqual(after["index.json"], before["index.json"], "a changed row with the same text: index.json as it was")
        self.assertEqual(json.loads(after["index.json"])["updated"], NOW)
        self.assertFalse([f for f in after if f.endswith(".part")])

    def test_the_index_changes_when_an_entry_does(self):
        n = [t1()]
        self.world(n)
        self.go(n, lane=FakeLane())
        row, rel, card = n[0]
        rel2 = copy.deepcopy(rel)
        rel2["tender"]["title"] += " (amended)"
        n2 = [(dict(row, release_date="2026-12-20T00:00:00Z"), rel2, card)]
        self.world(n2)
        rep = self.go(n2, lane=FakeLane(), now=later(3))
        self.assertEqual((rep["stored"], rep["changed"]), (1, True))
        self.assertEqual(json.load(open(os.path.join(self.state, "analysis", "index.json")))["updated"], later(3))

    def test_saved_as_it_goes(self):
        n = extra_rows(13)
        self.world(n)
        seen = []
        def ans(body):
            if body["client_id"].endswith("-1") and len(seen) < 20:
                seen.append(len(A.Store(os.path.join(self.state, "analysis")).items))
            return good_answer(body)
        rep = self.go(n, lane=FakeLane(answer=ans))
        self.assertEqual((rep["stored"], rep["saves"]), (13, 1))
        self.assertGreaterEqual(max(seen), A.SAVE_EVERY, "the 10 answers before were on disk while the run went on")
        self.assertEqual(min(seen), 0)

    def test_a_run_that_is_killed_keeps_what_it_saved(self):
        """The runner is killed mid-run (os._exit at the 12th job, no final save): the first 10 reads are on disk."""
        import subprocess
        import sys
        n = extra_rows(13)
        self.world(n)
        child = (
            "import os, sys; sys.path.insert(0, %r); import tools.test_analysis as T\n"
            "n = T.extra_rows(13); calls = [0]\n"
            "def ans(body):\n"
            "    calls[0] += 1\n"
            "    if calls[0] >= 12: os._exit(9)\n"
            "    return T.good_answer(body)\n"
            "lane = T.FakeLane(answer=ans)\n"
            "L = T.A.Lane(T.URL, T.TOKEN, T.A.Limiter(60), http=lane, sleep=lambda s: None)\n"
            "T.A.run(%r, %r, dict(T.ON, analysis_lane_share=0.34), T.ON_ENV, now=T.NOW, lane=L, fetcher=T.FakeFetcher(n), log=lambda *a: None)\n"
            "print('not killed')\n") % (ROOT, self.state, self.data)
        p = subprocess.run([sys.executable, "-c", child], cwd=ROOT, capture_output=True, text=True, timeout=300,
                           env=dict(os.environ, SERVICE_DIR=SERVICE, PYTHONDONTWRITEBYTECODE="1"))
        self.assertEqual(p.returncode, 9, p.stdout + p.stderr)
        self.assertEqual(len(self.stored()), A.SAVE_EVERY, "saved after 10 answers; the 11th was lost with the run")
        st = A.Store(os.path.join(self.state, "analysis"))
        self.assertEqual(len([k for k, q in st.queue.items() if q.get("sig")]), A.SAVE_EVERY)

    def test_dry_run_still_writes_nothing(self):
        n = extra_rows(12)
        self.world(n)
        self.go(n, lane=None, cfg={"analysis_enabled": False}, env={}, dry_run=True, fetcher=FakeFetcher(n, fail={n[0][0]["ocid"]}))
        self.assertFalse(os.path.exists(os.path.join(self.state, "analysis")))


class BatchL2Words(Base):
    """Defects 2, 3 and 5: the checks on the AI's words."""

    def one(self, answer, notices=None):
        shutil.rmtree(os.path.join(self.state, "analysis"), ignore_errors=True)   # each case from a clean store
        n = notices or [t1()]
        self.world(n)
        lane = FakeLane(answer=answer)
        return self.go(n, lane=lane), lane

    def refused(self, text, code, where="summary", notices=None):
        def ans(body):
            a = good_answer(body)
            if where == "summary":
                a["summary"] = text
            else:
                a["why"][0] = {"text": text, "refs": ["notice"]}
            return a
        rep, lane = self.one(ans, notices)
        self.assertEqual(rep["stored"], 0, text)
        self.assertEqual(len(lane.bodies), 2, text)
        self.assertIn(code, lane.bodies[1]["input"], text)
        self.assertTrue(any(code in f for f in rep["failures"]), (text, rep["failures"]))

    def allowed(self, text, notices=None):
        def ans(body):
            a = good_answer(body)
            a["why"][0] = {"text": text, "refs": ["notice"]}
            return a
        rep, lane = self.one(ans, notices)
        self.assertEqual((rep["stored"], len(lane.bodies)), (1, 1), (text, rep["failures"]))

    def test_digits_reused_as_pounds_are_refused(self):
        for text in ("Similar jobs went for £45.3m in total.", "Expect about £2,026 a year in fees.", "A job worth about £118,229 to the winner.",
                     "A job worth about 118,229 pounds to the winner."):
            self.refused(text, "number")

    def test_number_words_are_refused_unless_given(self):
        for text in ("Four lots are open to bid for here.", "About half the work is roof repairs.", "It is double the size of past awards.",
                     "A third of the work is out of hours.", "Two thirds of the work is housing.", "It is twice the usual value.",
                     "Nine homes need the same shower adaptation."):
            self.refused(text, "number_words", notices=[t3()])   # a small notice: its numbers are 0 1 8 10 12 18, its years, 18000

    def test_full_width_and_other_digits_are_refused(self):
        for text in ("Repairs to about \uff14\uff15 council homes.", "Repairs to \u0663 council homes.", "About \u00bd of the work is roofing."):
            self.refused(text, "number" if "\u00bd" not in text else "number_words")

    def test_legit_numbers_still_pass(self):
        for text in ("It closes on 12 February 2027, with 8 lots.", "CPV 45000000 work: quality 60%, price 40%.", "Eight lots: the notice splits the work by area.",
                     "Full-width \uff18 lots as the notice gives them.", "Lot 1 is one of the 8 lots.", "No one lot is larger than the others.",
                     "A third-party certificate of insurance is needed."):
            self.allowed(text)

    def test_a_number_word_the_notice_uses_is_allowed(self):
        row, rel, card = t2()
        rel = copy.deepcopy(rel)
        rel["tender"]["description"] = "Build half of the homes in phase one, and double the parking."
        self.allowed("Phase one covers half of the homes and double the parking.", [(row, rel, card)])

    def test_the_percentage_ledger_is_not_widened(self):
        row, rel, card = t2()
        rel = copy.deepcopy(rel)
        rel["tender"]["description"] = "Lot 3 covers 39 homes; the price weighting is 30."
        for text in ("39% of the homes are flats.", "3% of the work is external."):
            self.refused(text, "number", "why", [(row, rel, card)])
        self.allowed("Price is weighted at 30% of the score.", [(row, rel, card)])

    def test_win_odds_in_new_words_are_refused(self):
        for text in ("You will probably win this framework place.", "There are good prospects for a small firm here.", "This one looks winnable for a local firm.",
                     "A local firm is likely to win this one."):
            self.refused(text, "win_probability")
        for ok in ("Winning gives a place on the framework, not a job.", "The award goes to the best score on quality and price.",
                   "Your best bet is to read the documents first."):
            self.assertIsNone(A.WIN_ODDS.search(ok), ok)

    def test_bare_domains_and_document_links_are_refused(self):
        for text in ("Read the documents at council.gov.uk/tenders before bidding.", "Register on in-tend.co.uk to see the documents.",
                     "The documents are at https://www.contractsfinder.service.gov.uk/Notice/Attachment/x today."):
            self.refused(text, "contact_or_link")
        for ok in ("The U.K. buyer wants a firm with St. Albans experience.", "Similar awards ran to about 1.5m pounds.", "Leicestershire County Council."):
            self.assertIsNone(A.LINK_OR_CONTACT.search(ok), ok)

    def test_document_links_are_never_sent(self):
        n = [t3()]
        self.world(n)
        lane = FakeLane()
        self.go(n, lane=lane)
        docs = lane.bodies[0]["data"]["notice"]["documents"]
        self.assertTrue(docs and all(d["link"] is True for d in docs))
        self.assertNotIn("Notice/Attachment", json.dumps(lane.bodies[0]["data"]))

    def test_peoples_names_not_given_are_refused(self):
        for text in ("Contact John Smith at the council before bidding.", "Mr Jones runs the site visits for the buyer.", "Ask Dr A Patel about access."):
            self.refused(text, "person_name")

    def test_names_given_are_allowed(self):
        aw = [{"stage": "award", "buyer": "Stonewater Limited", "suppliers": [{"name": "John Smith Builders Ltd"}], "title": "Phase one homes",
               "cpvs": ["45000000"], "award_value": 6100000, "date_signed": "2021-05-01T00:00:00Z", "url": "https://www.find-tender.service.gov.uk/Notice/9-2021"}]
        n = [t2()]
        self.world(n, aw)
        def ans(body):
            a = good_answer(body)
            a["why"][0] = {"text": "John Smith Builders Ltd won earlier similar work for this buyer.", "refs": ["i1"]}
            return a
        rep = self.go(n, lane=FakeLane(answer=ans))
        self.assertEqual(rep["stored"], 1, rep["failures"])

    def test_no_card_never_says_bid(self):
        row, rel, _c = t2()
        self.refused_bid([(row, rel, None)])

    def refused_bid(self, notices):
        def ans(body):
            self.assertEqual(body["data"]["card"]["max_suggestion"], "maybe")
            return dict(good_answer(body), suggestion="bid")
        rep, lane = self.one(ans, notices)
        self.assertEqual((rep["stored"], len(lane.bodies)), (0, 2))
        self.assertIn("suggestion_raised", lane.bodies[1]["input"])


class BatchL2Lane(Base):
    """Defect 5: the lane's odd answers."""

    def test_200_ok_false_done_to_the_first_request_stores_nothing(self):
        n = [t1(), t2()]
        self.world(n)
        lane = FakeLane(post=[lambda body: (200, {"ok": False, "status": "done", "format": "json", "json": good_answer(body)})])
        rep = self.go(n, lane=lane)
        self.assertEqual((rep["stored"], rep["failed"], rep["stop"]), (1, 1, ""), rep)
        self.assertTrue(any("http_200" in f for f in rep["failures"]), rep["failures"])

    def test_a_raw_401_or_403_with_no_code_stops_the_run(self):
        for st, b in ((401, None), (401, {}), (403, None), (401, {"ok": False})):
            shutil.rmtree(os.path.join(self.state, "analysis"), ignore_errors=True)
            n = [t1(), t2()]
            self.world(n)
            lane = FakeLane(post=[(st, b)])
            rep = self.go(n, lane=lane)
            self.assertEqual(rep["stored"], 0, (st, b))
            self.assertTrue(rep["stop"], (st, b))
            self.assertEqual(len([c for c in lane.calls if c[0] == "POST"]), 1, "nothing more is sent")
            self.assertNotIn("fails", A.Store(os.path.join(self.state, "analysis")).queue.get(n[0][0]["key"], {}))

    def test_a_poll_401_with_no_code_stops_the_run(self):
        n = [t1()]
        self.world(n)
        rep = self.go(n, lane=FakeLane(poll=[(401, None)]))
        self.assertEqual(rep["stored"], 0)
        self.assertIn("not_json", rep["stop"])


class BatchL2Checker(Base):
    """Defect 5: the checker fails closed on anything but a clear yes."""

    def fake(self, body, code=0):
        p = os.path.join(self.tmp, "fake_check.js")
        with open(p, "w") as fh:
            fh.write("process.stdin.resume(); process.stdin.on('end', () => { process.stdout.write(%s); process.exit(%d); });" % (json.dumps(body), code))
        return p

    def test_no_verdict_means_no_answer(self):
        old = A.CHECKER
        try:
            for body, code in (('{}', 0), ('{"ok": "yes"}', 0), ('{"ok": true}', 0), ('[]', 0), ('{"ok": true, "errors": []}', 1),
                               ('{"ok": 1, "errors": []}', 0), ('{"ok": true, "errors": "none"}', 0), ('', 0), ('{"ok": true, "errors": [{}]}', 0)):
                A.CHECKER = self.fake(body, code)
                errs = A.numbers_check([{"where": "x", "text": "nothing"}], {}, [])
                self.assertTrue(errs and errs[0]["code"] == "checker_unavailable", (body, code, errs))
            A.CHECKER = self.fake('{"ok": true, "errors": []}', 0)
            self.assertEqual(A.numbers_check([{"where": "x", "text": "nothing"}], {}, []), [])
        finally:
            A.CHECKER = old

    def test_keyed_sources_and_units(self):
        given = {"notice": {"cpv": [{"id": "45261000", "description": "Roof works"}], "notice_url": "https://www.find-tender.service.gov.uk/Notice/118229-2026",
                            "closing": "2027-02-12T10:00:00Z", "description": "Estimated value of the contract is 250000. Works start in 2026.",
                            "lots": [{"award_criteria": [{"name": "Quality", "weight": 60}]}]},
                 "facts": {"value": {"amount": 17850000.0}}, "comparable": [], "incumbents": []}
        texts = [{"where": "a", "text": "CPV 45261000, closing 12 February 2027 at 10:00, value 250,000, £17.85m, quality 60%"},
                 {"where": "b", "text": "£45.3m"}, {"where": "c", "text": "£2,027"}, {"where": "d", "text": "£118,229"}, {"where": "e", "text": "£2,026"},
                 {"where": "f", "text": "works start in 2026"}]
        errs = A.numbers_check(texts, given, [])
        self.assertEqual(sorted({e["where"] for e in errs}), ["b", "c", "d", "e"], errs)


class BatchL3Prep(Base):
    """D1: a notice that fetches but cannot be prepared is set aside on its own; it never crashes the run or blocks the queue."""

    def queue(self):
        return A.Store(os.path.join(self.state, "analysis")).queue

    def test_an_end_date_at_24_00_or_unpadded_is_read(self):
        for end, day in (("2027-02-12T24:00:00Z", "13 February 2027"), ("2027-2-12", "12 February 2027"), ("2027-02-12T24:00", "13 February 2027")):
            shutil.rmtree(os.path.join(self.state, "analysis"), ignore_errors=True)
            row, rel, card = t1()
            rel = copy.deepcopy(rel)
            rel["tender"]["tenderPeriod"]["endDate"] = end
            n = [(row, rel, card), t2()]
            self.world(n)
            lane = FakeLane()
            rep = self.go(n, lane=lane)
            self.assertEqual((rep["stored"], rep["failed"], rep.get("prep_failed")), (2, 0, 0), (end, rep["failures"]))
            sig = [s for b in lane.bodies for s in b["data"]["signals"] if s["ref"] == "s:days_left" and day in s["text"]]
            self.assertTrue(sig, (end, [b["data"]["signals"] for b in lane.bodies]))

    def test_times_are_read_tolerantly_and_strictly_otherwise(self):
        self.assertEqual(A.iso(A.parse("2027-02-12T24:00:00Z")), "2027-02-13T00:00:00Z")
        self.assertEqual(A.iso(A.parse("2027-2-3T9:05:00Z")), "2027-02-03T09:05:00Z")
        self.assertEqual(A.iso(A.parse("2027-02-12T10:00:00+01:00")), "2027-02-12T09:00:00Z")
        for bad in ("soon", "2027-02-30", "", "2027-02-12T25:00:00Z", None, 20270212):
            with self.assertRaises((ValueError, TypeError), msg=bad):
                A.parse(bad)
        ev = A.evidence_of(None, [], {}, {"closing": "2027-02-30T10:00:00Z", "documents": "no"}, NOW)
        self.assertIn("s:closing_unreadable", [s["ref"] for s in ev["signals"]], "an unreadable closing date is said, not crashed on")

    def test_a_notice_whose_preparation_fails_is_set_aside_and_never_blocks(self):
        n = extra_rows(4)
        self.world(n)
        order = [r["key"] for r in A.queue_order(A.candidates([r for r, _x, _c in n], NOW), NOW)]
        bad = order[0]
        real = A.facts_of
        def broken(notice, row, export_row, card):
            if row["key"] == bad:
                raise ValueError("Invalid isoformat string: '2027-02-12T99:00:00Z'")
            return real(notice, row, export_row, card)
        A.facts_of = broken
        try:
            for hour in (0, 1, 2):
                rep = self.go(n, lane=FakeLane(), now=later(hour))       # never raises
            self.assertEqual(len(self.stored()), 3, "the three behind it are read on the first run")
            q = self.queue()[bad]
            self.assertEqual((q["fails"], q["fail_h"], q["next"]), (1, "prep", later(6)), q)
            self.assertIn("prep ValueError", q["last"])
            self.assertEqual(A.pending(self.state, later(3)), 0, "set aside: not pending, so no hourly work")
            rep = self.go(n, lane=FakeLane(), now=later(6))
            self.assertEqual((rep["prep_failed"], self.queue()[bad]["fails"], self.queue()[bad]["next"]), (1, 2, later(30)))
        finally:
            A.facts_of = real
        rep = self.go(n, lane=FakeLane(), now=later(30))
        self.assertEqual(rep["stored"], 1, "once it can be prepared, it is read")
        self.assertNotIn("fails", self.queue()[bad])

    def test_a_queue_entry_or_row_that_breaks_the_loop_is_set_aside_too(self):
        n = extra_rows(3)
        self.world(n)
        order = [r["key"] for r in A.queue_order(A.candidates([r for r, _x, _c in n], NOW), NOW)]
        real = A.notice_text
        def broken(rel, row, S):
            if row["key"] == order[0]:
                raise TypeError("'<' not supported between instances of 'int' and 'str'")
            return real(rel, row, S)
        A.notice_text = broken
        try:
            rep = self.go(n, lane=FakeLane())
        finally:
            A.notice_text = real
        self.assertEqual((rep["stored"], rep["prep_failed"]), (2, 1), rep["failures"])
        self.assertEqual(self.queue()[order[0]]["fail_h"], "prep")

    def test_a_crash_outside_one_notice_still_saves_what_was_read(self):
        """Anything that ends the run early (a bug, an interrupt, the step's time running out) saves the reads first."""
        n = extra_rows(14)
        self.world(n)
        class Cut(FakeFetcher):
            def release(self, row):
                if len(self.calls) >= 12:
                    raise KeyboardInterrupt
                return FakeFetcher.release(self, row)
        with self.assertRaises(KeyboardInterrupt):
            self.go(n, lane=FakeLane(), fetcher=Cut(n), cfg={"analysis_lane_share": 0.34})
        self.assertGreaterEqual(len(self.stored()), A.SAVE_EVERY + 1, "more than the last 10-answer save is on disk")
        self.assertFalse([f for f in os.listdir(os.path.join(self.state, "analysis")) if f.endswith(".part")])


class BatchL3Money(Base):
    """D2: a bare number written as pounds must be a sum of money that was given (every number in an answer must appear in
    what was given, as what it was given as)."""

    one = BatchL2Words.one
    refused = BatchL2Words.refused
    allowed = BatchL2Words.allowed

    def test_bare_digits_written_as_pounds_are_refused(self):
        for text, notice in (("Valued at 118229.", t1), ("Valued at 2026.", t1), ("The budget is 731.", t1), ("It costs 488.", t2),
                             ("Costs 16 for the work.", t2), ("A budget of 14.", t2), ("The contract value is 8 for the lots.", t1)):
            self.refused(text, "number", "why", [notice()])

    def test_bare_money_and_counts_that_were_given_still_pass(self):
        for text in ("The estimate is 17,850,000 across the lots.", "Quality 60, price 40 in the award criteria.",
                     "The budget covers 8 lots over 24 months.", "The budget for 2027 is set out in the notice.",
                     "Value is in the notice: it closes on 12 February 2027."):
            self.allowed(text)

    def test_the_checker_itself(self):
        given = {"notice": {"description": "Estimated value of the contract is 250000. Works take 731 days.", "closing": "2027-02-12T10:00:00Z"},
                 "comparable": [], "incumbents": []}
        texts = [{"where": "a", "text": "Valued at 250000."}, {"where": "b", "text": "Valued at 731."}, {"where": "c", "text": "Works take 731 days."},
                 {"where": "d", "text": "The budget is 2027."}, {"where": "e", "text": "Works start in 2027 on a budget of 250000."},
                 {"where": "f", "text": "It costs 12 per hour."}, {"where": "g", "text": "Works take 7\u200b31 days."}]
        errs = A.numbers_check(texts, given, [])
        self.assertEqual(sorted({e["where"] for e in errs}), ["b", "d", "f"], errs)


class BatchL3Words(Base):
    """D3: the checks run on the NFKC text with invisible characters taken out; more win-odds words; any web address."""

    one = BatchL2Words.one
    refused = BatchL2Words.refused
    allowed = BatchL2Words.allowed

    WIN = ("You'll win this one.", "You\u2019ll win this one.", "You'd win it easily.", "You won't win this.", "You can't win on price.",
           "You should be winning this.", "You are well placed to secure the contract.", "It is likely to be awarded to you.",
           "You should land this job.", "You will be successful.", "You are almost certain to be appointed.", "Success is likely here.",
           "You are the frontrunner.", "A front-runner for the work.", "You are in pole position.", "A strong contender for this.",
           "It is a dead cert.", "This is a good bet for you.", "It is a long shot.", "It is even money.", "You stand to win here.",
           "You will w\u200bin this.", "You will \uff57\uff49\uff4e this.", "A 1 in 3 shot at it.", "You are in the running for it.")
    NOT_WIN = ("Winning gives a place on the framework, not a job.", "The award goes to the best score on quality and price.",
               "Your best bet is to read the documents first.", "The contract is expected to be awarded in March 2027.",
               "Bidders must secure a performance bond.", "Shot blasting and repainting of the steel frame.",
               "Successful bidders will be appointed to the framework.", "The buyer will evaluate quality before price.")
    LINKS = ("See bidly.guru for more.", "See proactisplaza.ie for the documents.", "Go to example.app/x first.", "Register at portal.tech today.",
             "https\uff1a//x\uff0ecom has it.", "See www\uff0ex\uff0ecom for it.", "See council\uff0egov\uff0euk for it.", "Write to info at council dot gov dot uk.",
             "See BIDLY.GURU for more.", "Bidly.guru has it.", "Email bids@council.gov.uk today.", "Ask at bids (at) council (dot) gov.",
             "See bidly\u200b.guru for more.")
    NOT_LINKS = ("The U.K. buyer wants St. Albans experience.", "For example e.g. roofing, i.e. repairs.", "No.10 is the lot.",
                 "Similar awards ran to about 1.5m pounds.", "Leicestershire County Council.", "The drawings.pdf file is in the pack.",
                 "Engineers with a B.Sc are needed.", "The work starts at 9 a.m. daily.", "The red dot on the plan marks the site.",
                 "It runs 24 months.Then it ends.")

    def codes(self, text):
        return {e["code"] for e in A.words_check([{"where": "x", "text": text}])}

    def test_win_odds_gaps_are_closed(self):
        for t in self.WIN:
            self.assertIn("win_probability", self.codes(t), t)
        for t in self.NOT_WIN:
            self.assertNotIn("win_probability", self.codes(t), t)

    def test_any_web_address_is_refused(self):
        for t in self.LINKS:
            self.assertIn("contact_or_link", self.codes(t), t)
        for t in self.NOT_LINKS:
            self.assertNotIn("contact_or_link", self.codes(t), t)

    def test_invisible_and_full_width_tricks_are_refused_in_a_real_read(self):
        for text, code in (("You will w\u200bin this framework place.", "win_probability"), ("You\u2019ll win this framework place.", "win_probability"),
                           ("Read it at bidly\uff0eguru before bidding.", "contact_or_link"), ("Read it at bidly.guru before bidding.", "contact_or_link"),
                           ("Repairs <\u200bb>framework</b> for the council.", "markup")):
            self.refused(text, code)

    def test_what_is_stored_is_what_was_checked(self):
        def ans(body):
            a = good_answer(body)
            a["summary"] = "Repairs\u200b and main\u00adtenance across the county, \uff18 lots."
            return a
        rep, _lane = self.one(ans)
        self.assertEqual(rep["stored"], 1, rep["failures"])
        e = list(self.stored().values())[0]
        self.assertEqual(e["read"]["summary"], "Repairs and maintenance across the county, 8 lots.")


class BatchL3Lane(Base):
    """D4: an error of the lane itself (a wrong address, a 404 for every request, a key or account refused) stops the run
    with a clear message and sets nothing aside; only when the lane's own ping says it is there is a 404/400 about the notice."""

    def queue(self):
        return A.Store(os.path.join(self.state, "analysis")).queue

    def posts(self, lane):
        return [u for m, u in lane.calls if m == "POST" and u.endswith("/v1/jobs")]

    def test_a_wrong_lane_address_stops_the_run_and_sets_nothing_aside(self):
        for post, ping in (((404, {"ok": False, "code": "not_found"}), (404, {"ok": False, "code": "not_found"})), ((404, None), (404, None)),
                           ((405, None), (405, None)), ((400, {"ok": False, "code": "bad_request"}), (0, None)),
                           ((404, {"ok": False, "code": "not_found"}), (200, None))):
            shutil.rmtree(os.path.join(self.state, "analysis"), ignore_errors=True)
            n = extra_rows(8)
            self.world(n)
            lane = FakeLane(post=[post] * 8, ping=ping)
            rep = self.go(n, lane=lane)
            self.assertEqual(rep["stored"], 0)
            self.assertTrue(rep.get("lane_error"), (post, ping, rep))
            self.assertIn("analysis_url is deployed", rep["stop"])
            self.assertIn("nothing was set aside", rep["stop"])
            self.assertLessEqual(len(self.posts(lane)), 2, "the run stops at once (at most the jobs already in flight)")
            self.assertFalse([k for k, q in self.queue().items() if q.get("fails")], (post, ping, self.queue()))
            self.assertEqual(A.pending(self.state, later(1)), 8, "every notice still waits, none set aside")
            self.assertEqual(A.exit_code(rep), 2, "the run shows red")

    def test_a_lane_that_never_answers_stops_the_run(self):
        """A mistyped lane host (no answer at all, or a page that is not the lane's JSON) to the first requests of a run."""
        for post, ping in (((0, None), (0, None)), ((502, None), (502, None))):
            shutil.rmtree(os.path.join(self.state, "analysis"), ignore_errors=True)
            n = extra_rows(8)
            self.world(n)
            lane = FakeLane(post=[post] * 8, ping=ping)
            rep = self.go(n, lane=lane, cfg={"analysis_lane_share": 0.34})
            self.assertTrue(rep.get("lane_error"), (post, rep))
            self.assertIn("analysis_url is deployed", rep["stop"])
            self.assertEqual(len(self.posts(lane)), A.LANE_ERRORS_IN_A_ROW, "it stops after a few, not after the whole queue")
            self.assertFalse([k for k, q in self.queue().items() if q.get("fails")])
        lane = FakeLane(post=[(0, None)] * 3, ping=(200, {"ok": True}))
        rep = self.go(n, lane=lane, cfg={"analysis_lane_share": 0.34})
        self.assertEqual((rep["stored"], rep.get("lane_error")), (5, None), "the lane answers its ping: a blip, the run goes on")
        self.assertTrue(any(u.endswith("/v1/ping") for _m, u in lane.calls))
        self.assertFalse([k for k, q in self.queue().items() if q.get("fails")], "a blip is never counted")

    def test_a_refused_key_or_account_is_a_lane_error_too(self):
        for st, b, word in ((401, {"ok": False, "code": "bad_key"}, "the lane key kept in"), (403, {"ok": False, "code": "not_allowed"}, "the account kept in"),
                            (401, None, "the lane key kept in"), (503, {"ok": False, "code": "not_configured"}, "nothing is stored yet"),
                            (403, {"ok": False, "code": "wrong_caller"}, "who calls")):
            shutil.rmtree(os.path.join(self.state, "analysis"), ignore_errors=True)
            n = extra_rows(4)
            self.world(n)
            lane = FakeLane(post=[(st, b)] * 4)
            rep = self.go(n, lane=lane)
            self.assertTrue(rep.get("lane_error"))
            self.assertIn(word, rep["stop"])
            self.assertEqual(A.exit_code(rep), 2)
            self.assertFalse([k for k, q in self.queue().items() if q.get("fails")])

    def test_the_lane_off_or_busy_is_not_an_error(self):
        n = [t1()]
        self.world(n)
        rep = self.go(n, lane=FakeLane(post=[(503, {"ok": False, "code": "lane_off"})]))
        self.assertTrue(rep["stop"])
        self.assertFalse(rep.get("lane_error"))
        self.assertEqual(A.exit_code(rep), 0)

    def test_three_lane_errors_in_a_row_after_good_reads_stop_without_counting(self):
        n = extra_rows(6)
        self.world(n)
        nf = (404, {"ok": False, "code": "not_found"})
        lane = FakeLane(post=[None, None, nf, nf, nf, nf], ping=(404, None))
        rep = self.go(n, lane=lane, cfg={"analysis_lane_share": 0.34})
        self.assertEqual(rep["stored"], 2)
        self.assertTrue(rep.get("lane_error"))
        self.assertEqual(len(self.posts(lane)), 2 + A.LANE_ERRORS_IN_A_ROW)
        self.assertFalse([k for k, q in self.queue().items() if q.get("fails")], self.queue())

    def test_lane_errors_the_ping_clears_are_about_their_notices(self):
        n = extra_rows(6)
        self.world(n)
        nf = (404, {"ok": False, "code": "not_found"})
        lane = FakeLane(post=[None, None, nf, nf, nf], ping=(200, {"ok": True}))
        rep = self.go(n, lane=lane, cfg={"analysis_lane_share": 0.34})
        self.assertEqual((rep["stored"], rep["stop"], rep.get("lane_error")), (3, "", None), rep)
        self.assertEqual(len([k for k, q in self.queue().items() if q.get("fails") == 1 and q.get("next") == later(6)]), 3)

    def test_one_odd_error_after_good_reads_is_counted_against_its_notice(self):
        n = extra_rows(4)
        self.world(n)
        lane = FakeLane(post=[None, (400, {"ok": False, "code": "bad_request"})], ping=(404, None))
        rep = self.go(n, lane=lane, cfg={"analysis_lane_share": 0.34})
        self.assertEqual((rep["stored"], rep["stop"]), (3, ""), rep)
        self.assertFalse(any(u.endswith("/v1/ping") for _m, u in lane.calls), "the lane had answered: no doubt, no ping")
        self.assertEqual(len([k for k, q in self.queue().items() if q.get("fails")]), 1)

    def test_one_odd_error_at_the_end_of_a_good_run_is_counted(self):
        n = extra_rows(3)
        self.world(n)
        lane = FakeLane(post=[None, None, (400, {"ok": False, "code": "bad_request"})], ping=(404, None))
        rep = self.go(n, lane=lane, cfg={"analysis_lane_share": 0.34})
        self.assertEqual((rep["stored"], rep["stop"]), (2, ""), rep)
        self.assertEqual(len([k for k, q in self.queue().items() if q.get("fails")]), 1)

    def test_a_lost_job_is_not_counted_against_the_notice(self):
        n = [t1()]
        self.world(n)
        rep = self.go(n, lane=FakeLane(poll=[(404, {"ok": False, "code": "not_found"})]))
        self.assertEqual((rep["stored"], rep["stop"]), (0, ""))
        self.assertNotIn("fails", self.queue()[n[0][0]["key"]])
        self.assertTrue(any("lost_job" in f for f in rep["failures"]), rep["failures"])


class BatchL3Time(Base):
    """D7: the read step's own limit is shorter than the job's, no job runs past the run's hard end, and the state is saved
    even when the time runs out."""

    def read_job(self):
        wf = open(os.path.join(ROOT, ".github", "workflows", "analysis.yml"), encoding="utf-8").read()
        return wf, wf.split("\n  read:\n")[1]

    def test_every_step_has_a_limit_and_they_fit_in_the_job(self):
        wf, read = self.read_job()
        job = int(re.search(r"^    timeout-minutes: (\d+)\b", read, re.M).group(1))
        steps = re.split(r"\n      - ", read.split("\n    steps:\n", 1)[1])
        limits = []
        for s in steps:
            m = re.search(r"^\s+timeout-minutes: (\d+)$", s, re.M)
            self.assertTrue(m, "a step with no time limit of its own: " + s[:80])
            limits.append(int(m.group(1)))
        self.assertGreater(job, sum(limits), "the job's limit is longer than all its steps together, so the save step always runs")
        cmd = next(s for s in steps if "tools/analysis.py run" in s)
        mins = int(re.search(r"--minutes (\d+)", cmd).group(1))
        step = int(re.search(r"timeout-minutes: (\d+)", cmd).group(1))
        self.assertGreaterEqual(step, mins + A.HARD_EXTRA_MINUTES + 3, "the read stops itself well before its step limit")
        self.assertIn("exec python3 -P tools/analysis.py run", cmd, "the step's stop signal reaches python, which saves")
        save = next(s for s in steps if "git add state/analysis" in s)
        self.assertIn("!cancelled()", save)
        self.assertIn("analysis_per_run (default 300", wf)

    def test_no_job_polls_past_the_hard_end(self):
        t = {"polls": 0}
        def http(method, url, headers, body=None):
            if method == "POST":
                return 202, {"ok": True, "id": "j1", "status": "queued"}
            t["polls"] += 1
            return 200, {"ok": True, "id": "j1", "status": "working"}
        c = {"now": 0.0}
        def clock():
            c["now"] += 1
            return c["now"]
        L = A.Lane(URL, TOKEN, A.Limiter(10 ** 6), http=http, sleep=lambda s: None, clock=clock)
        L.past = lambda: t["polls"] >= 5
        ans, why, _m = L.job({"x": 1})
        self.assertEqual((ans, why), (None, "timeout"))
        self.assertLessEqual(t["polls"], 6, "it stops at the run's hard end, not after JOB_SECONDS of polls")

    def test_no_retry_is_started_after_the_run_time(self):
        n = [t1()]
        self.world(n)
        t = {"now": 0.0}
        def ans(body):
            t["now"] = 10 ** 6                       # the run's time is up while the first answer is made
            return dict(good_answer(body), summary="About 12345 homes to repair across the county.")
        lane = FakeLane(answer=ans)
        rep = self.go(n, lane=lane, clock=lambda: t["now"], minutes=10)
        self.assertEqual((rep["stored"], len(lane.bodies)), (0, 1), "no second attempt once the time is up")
        self.assertNotIn("fails", A.Store(os.path.join(self.state, "analysis")).queue.get(n[0][0]["key"], {}), "not the notice's fault")

    def test_a_stop_signal_saves_what_was_read(self):
        """The step's limit sends a stop signal (SIGTERM / SIGINT): the reads so far are saved before it ends."""
        import subprocess
        import sys
        n = extra_rows(16)
        self.world(n)
        child = (
            "import os, signal, sys; sys.path.insert(0, %r); import tools.test_analysis as T\n"
            "n = T.extra_rows(16); calls = [0]\n"
            "def ans(body):\n"
            "    calls[0] += 1\n"
            "    if calls[0] == 14: os.kill(os.getpid(), signal.SIGTERM)\n"
            "    return T.good_answer(body)\n"
            "lane = T.FakeLane(answer=ans)\n"
            "L = T.A.Lane(T.URL, T.TOKEN, T.A.Limiter(600), http=lane, sleep=lambda s: None)\n"
            "T.A.on_signals()\n"
            "try:\n"
            "    T.A.run(%r, %r, dict(T.ON, analysis_lane_share=0.34), T.ON_ENV, now=T.NOW, lane=L, fetcher=T.FakeFetcher(n), log=lambda *a: None)\n"
            "except KeyboardInterrupt:\n"
            "    print('stopped by the signal'); os._exit(7)\n"
            "print('not stopped')\n") % (ROOT, self.state, self.data)
        p = subprocess.run([sys.executable, "-c", child], cwd=ROOT, capture_output=True, text=True, timeout=300,
                           env=dict(os.environ, SERVICE_DIR=SERVICE, PYTHONDONTWRITEBYTECODE="1"))
        self.assertEqual(p.returncode, 7, p.stdout + p.stderr)
        self.assertGreaterEqual(len(self.stored()), 13, "the 13 reads before the signal are on disk, not only the first 10")


def identity(exp, name="t"):
    """A token as GitHub's looks from here: only its end is read by the job."""
    import base64
    b = lambda o: base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip("=")   # noqa: E731
    return "%s.%s.sig-%s" % (b({"alg": "RS256"}), b({"exp": exp}), name)


class NewestTwenty(Base):
    """28 Dec 2026: only the newest N open notices, picked once; a later run never goes on to the next ones."""
    TWENTY = {"analysis_newest": 20, "analysis_per_run": 20}

    def picked(self):
        with open(os.path.join(self.state, "analysis", "_picked.json"), encoding="utf-8") as fh:
            return json.load(fh)["ids"]

    def rows(self, n):
        out = extra_rows(n)
        for i, (row, _rel, _card) in enumerate(out):     # 000 is the newest
            row["published"] = (dt.datetime(2026, 12, 20) - dt.timedelta(hours=i)).strftime("%Y-%m-%dT%H:%M:%SZ")
        return out

    def test_the_newest_twenty_and_then_nothing_more(self):
        n = self.rows(50)
        self.world(n)
        want = {row["key"] for row, _r, _c in n[:20]}
        self.assertEqual(A.pending(self.state, NOW, 20), 20)
        rep = self.go(n, lane=FakeLane(), cfg=self.TWENTY)
        self.assertEqual((rep["stored"], set(self.stored()), set(self.picked())), (20, want, want))
        for hour in range(1, 6):
            lane, f = FakeLane(), FakeFetcher(n)
            self.assertEqual(A.pending(self.state, later(hour), 20), 0, "the hourly run stops at the gate")
            rep = self.go(n, lane=lane, fetcher=f, cfg=self.TWENTY, now=later(hour))
            self.assertEqual((rep["read"], lane.calls, f.calls, len(self.stored())), (0, [], [], 20))

    def test_newer_closed_failed_and_cut_short_never_bring_in_others(self):
        n = self.rows(40)
        self.world(n)
        first = [row["key"] for row, _r, _c in n[:20]]
        bad = {n[3][0]["ocid"]}
        rep = self.go(n, lane=FakeLane(post=[None] * 5 + [(503, {"ok": False, "code": "home_offline"})] * 9), cfg=dict(self.TWENTY, analysis_lane_share=0.34), fetcher=FakeFetcher(n, fail=bad))
        self.assertEqual(rep["stored"], 5)
        self.assertEqual(sorted(self.picked()), sorted(first), "the pick is kept though the run was cut short")
        new = [(dict(r, key=r["key"] + "-new", ocid=r["ocid"] + "-new", title="New " + r["title"], published="2026-12-21T05:00:00Z"), dict(rel, ocid=r["ocid"] + "-new"), c)
               for r, rel, c in self.rows(3)]
        n2 = new + n[2:]                       # three newer ones published, two of the picked withdrawn
        self.world(n2)
        for hour in (1, 7, 31, 200):
            self.go(n2, lane=FakeLane(), cfg=self.TWENTY, now=later(hour), fetcher=FakeFetcher(n2, fail=bad))
        self.assertLessEqual(set(self.stored()), set(first))
        self.assertEqual(len(self.stored()), 17, "20 less the two withdrawn and the one its source never gave")

    def test_a_changed_text_is_read_again_and_raising_the_number_adds_up_to_it(self):
        n = self.rows(30)
        self.world(n)
        cfg = {"analysis_newest": 5}
        self.go(n, lane=FakeLane(), cfg=cfg)
        n[2][0]["description"] = "changed"
        n[2][1]["tender"] = dict(n[2][1]["tender"], description="A changed scope of works for the same homes.")
        self.world(n)
        self.assertEqual(self.go(n, lane=FakeLane(), cfg=cfg, now=later(2))["stored"], 1)
        rep = self.go(n, lane=FakeLane(), cfg={"analysis_newest": 8}, now=later(3))
        self.assertEqual((rep["stored"], set(self.picked())), (3, {r["key"] for r, _x, _c in n[:8]}))
        self.assertEqual(self.go(n, lane=FakeLane(), cfg=cfg, now=later(4))["read"], 0, "lowered: nothing new, nothing picked again")

    def test_two_notices_of_one_tender_take_one_place(self):
        n = self.rows(6)
        n[1][0].update(title=n[0][0]["title"].upper())
        self.world(n)
        self.go(n, lane=FakeLane(), cfg={"analysis_newest": 3})
        self.assertEqual(set(self.picked()), {n[i][0]["key"] for i in (0, 2, 3)})

    def test_a_spoilt_pick_file_stops_the_run_and_never_the_site(self):
        n = self.rows(4)
        self.world(n)
        self.go(n, lane=FakeLane(), cfg={"analysis_newest": 2})
        with open(os.path.join(self.state, "analysis", "_picked.json"), "w") as fh:
            fh.write("{")
        with self.assertRaises(ValueError):
            self.go(n, lane=FakeLane(), cfg={"analysis_newest": 2})
        self.assertEqual(A.publish(os.path.join(self.state, "analysis"), self.data, [r["key"] for r, _x, _c in n])["n"], 2)

    def test_a_dry_run_measures_all_twenty_even_when_read(self):
        n = self.rows(30)
        self.world(n)
        self.go(n, lane=FakeLane(), cfg=self.TWENTY)
        before = {f: open(os.path.join(self.state, "analysis", f)).read() for f in os.listdir(os.path.join(self.state, "analysis"))}
        t = {"now": 0.0}

        class Slow(FakeFetcher):
            def release(self, row):
                t["now"] += 2.5
                return super().release(row)
        rep = self.go(n, lane=None, dry_run=True, cfg=dict(self.TWENTY, analysis_enabled=False), fetcher=Slow(n), clock=lambda: t["now"])
        self.assertEqual({x["id"] for x in rep["notices"]}, {r["key"] for r, _x, _c in n[:20]})
        self.assertTrue(all(x["chars"] > 5000 and x["fetch_seconds"] == 2.5 and x["cut"] == 0 for x in rep["notices"]), rep["notices"])
        self.assertEqual(len([x for x in self.logs if re.search(r"text \S+: \d+ characters, fetched in 2\.5 s", x)]), 20)
        self.assertEqual({f: open(os.path.join(self.state, "analysis", f)).read() for f in before}, before)

    def test_each_read_says_how_long_it_took(self):
        n = self.rows(3)
        self.world(n)
        self.go(n, lane=FakeLane(), cfg=self.TWENTY)
        self.assertEqual(len([x for x in self.logs if re.search(r"AI read \S+, try 1: \d+\.\d s, answered", x)]), 3, self.logs)

    def test_the_whole_text_is_sent_and_a_cut_is_said(self):
        row, rel, card = t2()
        rel["tender"]["description"] = "Roof work to every block. " * 1500          # 39,000 characters
        self.world([(row, rel, card)])
        lane = FakeLane()
        rep = self.go([(row, rel, card)], lane=lane)
        self.assertEqual(lane.bodies[0]["data"]["notice"]["description"].count("Roof work"), 1500)
        self.assertEqual(rep["notices"][0]["cut"], 0)
        rel["tender"]["description"] = "Roof work to every block. " * 4000
        rep = self.go([(row, rel, card)], lane=None, dry_run=True)
        self.assertGreater(rep["notices"][0]["cut"], 0)
        big = {"lots": [{"description": "x" * 59000} for _ in range(30)]}
        self.assertLessEqual(len(A.dumps(A.ai_notice(big))), A.DATA_MAX)


class GithubsToken(Base):
    """The job's proof of who it is: GitHub's own token, asked for again before it ends and when it is refused."""
    ENV = {"ACTIONS_ID_TOKEN_REQUEST_URL": "https://actions.example.test/token?v=1", "ACTIONS_ID_TOKEN_REQUEST_TOKEN": "ask-me"}

    def make(self, life=300, env=None):
        self.t, self.asked = 1000.0, []

        def http(method, url, headers, body=None):
            self.asked.append((method, url, headers))
            return 200, {"value": identity(self.t + life, "n%d" % len(self.asked))}
        return A.GithubIdentity(self.ENV if env is None else env, http=http, now=lambda: self.t, sleep=lambda s: None)

    def test_asked_once_then_again_near_its_end_or_when_refused(self):
        g = self.make()
        a = g()
        self.assertEqual(self.asked[0], ("GET", "https://actions.example.test/token?v=1&audience=bidly-analysis-lane", {"Authorization": "bearer ask-me"}))
        self.t += 200
        self.assertEqual((g(), len(self.asked)), (a, 1))
        self.t += 20                                      # 80 s left
        b = g()
        self.assertNotEqual(a, b)
        self.assertNotEqual(g(refused=b), b)
        self.assertEqual(len(self.asked), 3)

    def test_no_permission_stops_red_and_sets_nothing_aside(self):
        n = [t1()]
        self.world(n)
        lane = FakeLane()
        L = A.Lane(URL, self.make(env={}), A.Limiter(60), http=lane, sleep=lambda s: None)
        rep = A.run(self.state, self.data, ON, {}, now=NOW, lane=L, fetcher=FakeFetcher(n), log=lambda *a: None)
        self.assertEqual((rep["stored"], lane.calls, A.exit_code(rep)), (0, [], 2))
        self.assertIn("id-token: write", rep["stop"])

    def test_a_token_that_runs_out_mid_poll_is_replaced_and_the_job_goes_on(self):
        n = [t1()]
        self.world(n)
        lane = FakeLane(poll=[(401, {"ok": False, "code": "bad_token"})])
        g = self.make()
        rep = A.run(self.state, self.data, ON, {}, now=NOW, lane=A.Lane(URL, g, A.Limiter(60), http=lane, sleep=lambda s: None),
                    fetcher=FakeFetcher(n), log=lambda *a: None)
        self.assertEqual((rep["stored"], len(self.asked)), (1, 2))
        self.assertEqual(len({h["Authorization"] for h in lane.headers}), 2)
        lane = FakeLane(post=[(401, {"ok": False, "code": "bad_token"})] * 9)
        shutil.rmtree(os.path.join(self.state, "analysis"))
        rep = A.run(self.state, self.data, ON, {}, now=NOW, lane=A.Lane(URL, self.make(), A.Limiter(60), http=lane, sleep=lambda s: None),
                    fetcher=FakeFetcher(n), log=lambda *a: None)
        self.assertEqual((rep["stored"], len(lane.calls), A.exit_code(rep)), (0, 2, 2), "refused twice: it stops, red")

    def test_a_function_that_is_not_deployed_is_said_and_nothing_is_set_aside(self):
        n = extra_rows(4)
        self.world(n)
        gone = (404, {"code": "NOT_FOUND", "message": "Requested function was not found"})
        rep = self.go(n, lane=FakeLane(post=[gone] * 9, ping=gone))
        self.assertIn("is deployed", rep["stop"])
        self.assertFalse([q for q in A.Store(os.path.join(self.state, "analysis")).queue.values() if q.get("fails")])


class SignOfLife(unittest.TestCase):
    """The gate's one tiny request to Supabase: the public key only, and it can never fail the run."""

    def go(self, curl):
        import subprocess
        import yaml
        wf = yaml.safe_load(open(os.path.join(ROOT, ".github", "workflows", "analysis.yml"), encoding="utf-8"))
        step = next(s for s in wf["jobs"]["gate"]["steps"] if "bidly_alive" in str(s.get("run")))
        with tempfile.TemporaryDirectory() as d:
            with open(os.path.join(d, "curl"), "w") as fh:
                fh.write('#!/bin/bash\nprintf "%s\\n" "$@" > ' + d + "/args\n" + curl)
            os.chmod(os.path.join(d, "curl"), 0o755)
            p = subprocess.run(["bash", "-e", "-o", "pipefail", "-c", step["run"]], cwd=ROOT, capture_output=True, text=True, env=dict(os.environ, PATH=d + ":" + os.environ["PATH"]))
            return p, open(os.path.join(d, "args")).read()

    def test_it_asks_with_the_public_key(self):
        c = json.load(open(os.path.join(ROOT, "app", "config.json"), encoding="utf-8"))
        p, args = self.go("printf 200")
        self.assertEqual(p.returncode, 0, p.stderr)
        self.assertIn(c["supabase_url"] + "/rest/v1/rpc/bidly_alive\n", args)
        self.assertIn("apikey: " + c["supabase_key"], args)
        self.assertNotIn("warning", p.stdout)

    def test_it_never_fails_the_run(self):
        for curl in ("printf 404", "printf 000; exit 6"):
            p, _a = self.go(curl)
            self.assertEqual(p.returncode, 0, p.stderr)
            self.assertIn("::warning::", p.stdout)


class TheFiles(unittest.TestCase):
    def test_the_workflow_runs_only_when_on_and_holds_no_key(self):
        wf = open(os.path.join(ROOT, ".github", "workflows", "analysis.yml"), encoding="utf-8").read()
        self.assertIn("python3 -P tools/analysis.py gate --identity", wf)
        old = subprocess.run([sys.executable, "-P", os.path.join(ROOT, "tools", "analysis.py"), "gate"], capture_output=True, text=True).stdout
        self.assertIn("on=false", old)   # the older workflow file with these tools does nothing
        self.assertIn("if [ -f tools/analysis.py ]", wf, "uploaded before batch L is deployed, it stays off")
        self.assertNotRegex(wf, r"secrets\.|NUDGE_AI|x-ai-key", "no secret at all: GitHub's own identity token instead")
        wf = re.sub(r"(?m)^#.*$", "", wf)
        self.assertEqual(wf.count("id-token: write"), 1)
        self.assertLess(wf.index("\n  read:\n"), wf.index("id-token: write"), "only the read job may ask for it")
        self.assertIn("group: analysis", wf)
        self.assertIn("git add state/analysis", wf)
        self.assertIn("check-state state", wf)
        self.assertIn("git pull --rebase", wf)
        self.assertIn("env.DRY != 'true'", wf)
        for f in ("tools/analysis.py", "tools/numbers_check.js", ".github/workflows/analysis.yml", "app/config.json"):
            src = open(os.path.join(ROOT, f), encoding="utf-8").read()
            self.assertNotRegex(src, r"(?i)nudge-ai-lane|workers\.dev|szarapka|hayley|@gmail\.com(?<!info\.earlyburd@gmail\.com)|sk-ant|x-ai-key: [A-Za-z0-9]", f)

    def test_l2_off_is_one_small_gate_job_and_a_cut_short_read_is_still_saved(self):
        wf = open(os.path.join(ROOT, ".github", "workflows", "analysis.yml"), encoding="utf-8").read()
        gate, read = wf.split("\n  read:\n")
        self.assertIn("\n  gate:\n", gate)
        self.assertIn("sparse-checkout: |\n            app/config.json\n            tools/analysis.py\n", gate, "the gate checks out two files only")
        self.assertIn("go: ${{ steps.gate.outputs.go }}", gate)
        self.assertIn("needs: gate\n    if: needs.gate.outputs.go == 'true'\n", read, "off: the read job does not start")
        self.assertNotIn("service.tgz", gate)
        self.assertIn("timeout-minutes: 58", read, "the read step has its own time limit, under the job's")
        self.assertIn("if: ${{ !cancelled() && steps.pending.outputs.pending != '0' && env.DRY != 'true' }}", read,
                      "the save step runs after a failed or timed-out read")
        self.assertIn("rm -f state/analysis/.*.part", read)

    def test_published_by_the_daily_export(self):
        src = open(os.path.join(TOOLS, "export_data.py"), encoding="utf-8").read()
        self.assertIn('analysis_module().publish(os.path.join(STATE, "analysis"), OUT, [t["id"] for t in out_tenders], updated)', src)


if __name__ == "__main__":
    unittest.main()
