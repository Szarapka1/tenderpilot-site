"""Turns the service's own store (state/notices, state/indices, briefings) into the JSON the app reads.

    python tools/export_data.py                    writes app/data/*.json (needs SERVICE_DIR, the unpacked service code)
    python tools/export_data.py --summary DIR [--today YYYY-MM-DD]   writes DIR/awards-summary.json from DIR/awards.json (test data)

Nothing is invented here: every figure is a field of a published notice, or a sum or count of such
fields. A value that a notice does not give stays null, and the app says so.

Awards:
- the same award published on two services is exported once (the service's ingest.dedupe_awards);
- an award dated after today has not been awarded yet: it stays in the award files (the app leaves it out by the visitor's
  own date) but is counted in no buyer, supplier or meta total;
- per-award facts are exported only when the notice gives them: currency, bids (number of tenders received), criteria
  and price_weight, estimate (the lot's or tender's estimated value, net) and estimate_gross, value_gross, contract
  start/end/max_end, method_type, notice_type, above_threshold, also_url (the same award on the other service);
- awards-summary.json: the few fields Home's and the splash's award tiles use, so those screens never load the full
  awards file (see awards_summary).
- bid-cards.json and bid-cards/<f>.json: the bid suggester's card for every tender (verdict, confidence, the ladder rung,
  the 80% range when there is one, the ledger of computed numbers, the wording and the evidence). Every rule is in
  tools/bid_cards.py; this file only feeds it the rows (with the stored CPV codes and lot counts it needs).

    python tools/export_data.py --backtest FILE   the bid suggester's backtest on the real rows (needs SERVICE_DIR), to FILE
    python tools/export_data.py --cards DIR [--today YYYY-MM-DD]   writes DIR/bid-cards.json from DIR/tenders.json and DIR/awards.json
    python tools/export_data.py --awards DIR      writes DIR/awards/ (the published award files, below) from DIR/awards.json (test data)

Batch G (20 Dec 2026):
- an award value under MIN_CONTRACT_VALUE (GBP 1,000) is not a contract total: it is published, but as a rate, a lot
  score or a placeholder (Dalmuir Park Housing Association's 17-lot framework, Find a Tender 048326-2026, gives each lot
  GBP 22 to GBP 62.50; GBP 1 and GBP 0.01 placeholders; bus routes priced by the day). Such an award is exported with no
  value (so it is in no sum, median, range or "in all" total) and the published figure is kept as value_published;
- the full awards.json (31 MB on 20 Dec 2026) is no longer published. The awards are app/data/awards/: index.json, one
  list file per year from 2025 (older years in one file) with only what the award screens list and filter on, and
  text/NN.json (by a hash of the award id) with each award's description, procedure and per-award facts, fetched only
  for an award's own page (or an Ask question that searches award text). read_awards() puts the rows back together
  exactly as awards.json had them. There are at least TEXT_FILES text files, more as the text grows, so none is over
  TEXT_FILE_MOST (text_file_count, batch M3 review); index.json says how many (text_files) and the app reads it there.

Batch M3 (21 Dec 2026, data trust; tidy_awards and suppliers_from):
- every stored award row is tagged again with the service's one tagger (bidscaffold.trades.classify, v16: an award's own
  (lot) title first, then its codes, then its description, plus a trade most winners' names name), so rows stored before
  v16 get the same trades as new ones; a row the service's ingest tagged with that same rule (trades_rule) keeps its
  trades, which ingest took from the whole notice;
- a signed date before EARLIEST_AWARD ("0024-07-17") is a slip in the notice: the notice's published date is used;
- an award dated after the run day has not been awarded yet and is not published at all (meta.counts.awards_after_today);
- a winner "name" that only points elsewhere ("A list of successful suppliers can be found in the attachments") is not
  a company and is dropped from the winners;
- the same award republished (same source and ocid, title, winners and value) is one row, the newest notice kept;
- one notice's lot awarded to several winners in one row each (same notice, title and value) is one row with every
  winner: the value is the lot's (a framework ceiling or a shared value), never one winner's;
- a title that is only a lot label ("LOT-0001. Works up to GBP 200,000") is named with its buyer;
- one company written several ways (WSP UK Limited / WSP UK Ltd / Wsp Uk Ltd.) is one supplier: one id and name for
  every row, so its counts and totals are whole;
- non-GBP values are in no GBP total (counted false), as the app already treats them.
"""
from __future__ import annotations

import collections
import glob
import gzip
import json
import math
import os
import re
import sys
import unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# The service code sits beside this folder on a developer's computer; the daily job unpacks it elsewhere and says where.
SERVICE = os.environ.get("SERVICE_DIR") or os.path.join(ROOT, "service")
STATE = os.path.join(ROOT, "state")
OUT = os.path.join(ROOT, "app", "data")
CORE_JS = os.path.join(ROOT, "app", "js", "core.js")
LICENCE = "Contains public sector information licensed under the Open Government Licence v3.0."
# Per-award facts copied when the stored row has them: exported name <- stored name.
AWARD_FACTS = {"bids": "bids", "price_weight": "price_weight", "estimate": "estimate_net", "estimate_gross": "estimate_gross",
               "value_gross": "award_value_gross", "contract_start": "contract_start", "contract_end": "contract_end",
               "contract_max_end": "contract_max_end", "method_type": "method_type", "notice_type": "notice_type",
               "above_threshold": "above_threshold", "also_url": "also_url"}
# Batch G: a published award value under this (GBP) is not a contract total (a rate, a lot score or a placeholder).
MIN_CONTRACT_VALUE = 1000
# Batch G: the published award files (app/data/awards/). The app has the same numbers (app/js/data.js; tests check).
TEXT_FILES = 64            # at least this many text files (text/00.json ..); more when the text is large (text_file_count)
TEXT_FILE_MOST = 320 * 1024   # no text file over this many bytes (the real-state test allows 400 KB: room for a day's growth)
TEXT_FILE_FILL = 0.8          # the first guess fills the files to this share of TEXT_FILE_MOST on average (the hash is uneven)
TEXT_FILES_MOST = 1000        # the most text files (an award whose own text is over TEXT_FILE_MOST cannot be split)
LIST_FROM_YEAR = "2025"    # a list file per year from this one; earlier (and undated) awards are in older.json
TEXT_KEYS = ["description", "method", "source", "source_name", "cpv", "value_published"] + list(AWARD_FACTS) + ["criteria", "place_from"]


def clean_buyer(name: str) -> str:
    """Batch O: a buyer's name without stray punctuation at its ends ("Gloucestershire County Council-", ".East Riding Of Yorkshire
    Council", "Swansea Council,"). Letters, digits, brackets, quotes and a closing full stop ("Ltd.") are left as published."""
    s = re.sub(r"\s+", " ", str(name or "")).strip()
    return re.sub(r"^[\s.,;:\u2013\u2014-]+(?=\w)|[\s,;:\u2013\u2014-]+$", "", s) or s


def load(pattern: str) -> list[dict]:
    rows: list[dict] = []
    for path in sorted(glob.glob(os.path.join(STATE, "notices", pattern))):
        with gzip.open(path, "rt", encoding="utf-8") as fh:
            data = json.load(fh)
        rows.extend(data if isinstance(data, list) else data.get("notices") or list(data.values()))
    for r in rows:
        if isinstance(r, dict) and r.get("buyer"):
            r["buyer"] = clean_buyer(r["buyer"])
    rows = [r for r in rows if isinstance(r, dict) and not r.get("sample")]
    places_module_once().distrust(rows)   # batch T: a region a buyer gets wrong on nearly every notice
    return rows


def slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", str(text).lower()).strip("-")[:70]


def buyer_kind(name: str) -> str:
    n = name.lower()
    if re.search(r"\bnhs\b|hospital|health board|healthcare|health and social|clinical|ambulance", n):
        return "NHS"
    if re.search(r"school|academy|academies|college|university|education|trust for learning|diocese", n):
        return "Education"
    if re.search(r"housing|homes\b|living\b|habitat", n):
        return "Housing"
    if re.search(r"council|borough|county|city of|district|combined authority|corporation of|comhairle", n):
        return "Councils"
    return "Other"


def regions_of(n: dict) -> list[str]:
    got = [r for r in (n.get("delivery_regions") or []) if r]
    if not got and n.get("buyer_region"):
        got = [n["buyer_region"]]
    return got or ["UK-wide"]


# Batch N: a town or parish council's notice that lists all nine English regions (the form's "England") names no place, but its
# buyer does: a local council's own job is in the council's own area, and the notice publishes the council's address region.
# Batch O: the place rules are tools/places.py, for tenders and award rows (a lot's own region, a council's own region, a buyer that works
# across the country).
LISTS_EVERYWHERE = 9
# Review of batch N: when a notice names no region, the service stores its BUYER's address region (normalize.py), and the stored
# row does not say so. For a buyer that works across the country that is not where the work is ("Raindale Beck Weir Removal",
# in North Yorkshire, is stored under the Forestry Commission's Bristol office: South West). Such a row (its one region is the
# buyer's own, with no sub-region) is marked: the app then asks where the work is, and never says Bid or Skip on its place.
WIDE_BUYER = re.compile(r"\bministry of\b|\bdefence\b|\bdepartment for (?:transport|work|energy|environment|education)\b|^foreign, commonwealth|\bforestry (?:commission|england)\b|"
                        r"\b(?:natural|historic|homes|sport) england\b|\benglish heritage\b|\bnational (?:highways|trust|grid)\b|\benvironment agency\b|\bnetwork rail\b|"
                        r"\btrinity house\b|\bcanal (?:&|and) river\b|\bATOC\b|\brail delivery group\b|\bnuclear\b|\bmining remediation\b|\bcoal authority\b", re.I)


def place_is_buyers(n: dict) -> bool:
    if n.get("place_from") == "notice":   # service v19 says where the region came from: the notice's own place of work
        return False
    regions = [r for r in n.get("delivery_regions") or [] if r]
    own = n.get("buyer_region")
    return bool(own and own != "UK-wide" and regions in ([], [own]) and not n.get("delivery_subregions") and WIDE_BUYER.search(n.get("buyer") or ""))


def works_everywhere(n: dict) -> bool:
    """Batch Q: the buyer works across the country, whatever this row says of its place."""
    return bool(WIDE_BUYER.search(n.get("buyer") or ""))


def places_module():
    """tools/places.py, loaded by path as bid_module() loads bid_cards.py."""
    import importlib.util
    spec = importlib.util.spec_from_file_location("places", os.path.join(os.path.dirname(os.path.abspath(__file__)), "places.py"))
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def tender_place(n: dict, known: dict | None = None) -> tuple[list[str], int]:
    """(a tender's regions, how many the notice listed when the place is read from the buyer instead, else 0): batch N's two answers
    of tender_where."""
    w = tender_where(n, known)
    return w["regions"], w.get("regions_listed") or 0


def tender_where(n: dict, known: dict | None = None) -> dict:
    """What the export says about where a tender's work is (batch O; tools/places.py holds the rules): regions, and only when it is not
    simply the notice's own list, place_from (title, buyer, portal or unknown), regions_listed (batch N: the notice listed every
    region and the place is its council's) and place_buyer (the address region of a country-wide buyer, which is not the place)."""
    regions, how = places_module_once().tender_place(n, known or {}, buyer_key, place_is_buyers)
    out = {"regions": regions}
    if how:
        out["place_from"] = how
    if how == "buyer" and len([r for r in n.get("delivery_regions") or [] if r and r != "UK-wide"]) >= LISTS_EVERYWHERE:
        out["regions_listed"] = len(regions_of(n))
    if how == "unknown":
        out["place_buyer"] = n.get("buyer_region")
    return out


_PLACES = None


def places_module_once():
    global _PLACES
    if _PLACES is None:
        _PLACES = places_module()
        try:   # batch P: the service's postcode list, so a full postcode in a notice gives its region
            with open(os.path.join(STATE, "geo.json"), encoding="utf-8") as fh:
                _PLACES.set_postcodes(json.load(fh))
        except (OSError, ValueError):
            pass
    return _PLACES


# Batch O: a tender value under this (GBP) is a placeholder typed where the form wants a number (GBP 1, 2p), not a value: the app shows
# "Not published", and the published figure is kept as value_published, as an award's is.
PLACEHOLDER_VALUE = 100


def tender_value(n: dict) -> tuple:
    """(a tender's value, the published figure when it is only a placeholder)."""
    v = n.get("value")
    if not v or isinstance(v, bool) or not isinstance(v, (int, float)):
        return None, None
    return (None, v) if v < PLACEHOLDER_VALUE else (v, None)


def tender_limit(n: dict) -> dict | None:
    """Batch P: the limit a notice puts on who may bid: {kind, quote[, regions]}, or None. Service v21 reads it from the whole notice at
    ingest; a row stored before that is read here, from its stored text (600 characters), with the same rules (bidscaffold.reserved).
    regions: for a limit to one area, the regions of the places the notice's own sentence names."""
    got = n.get("reserved")
    try:
        from bidscaffold import reserved
    except ImportError:   # an older service
        reserved = None
    if got and reserved and hasattr(reserved, "settle") and not read_with_rule(n):
        got = reserved.settle(got)   # 28 Dec 2026: stored before service v24: a small-firms code is not "supported businesses"
        if not got:
            return None
    if not got and reserved:
        got = reserved.find(n.get("title"), n.get("description"))
    if not got:
        return None
    out = {"kind": got["kind"], "quote": got["quote"], **({"part": True} if got.get("part") else {}), **{k: got[k] for k in ("place", "more") if got.get(k)}}
    # review: "within 50 miles of York" or "and neighbouring counties" reaches into the next region, so no region is given to say Skip by
    if got["kind"] == "area" and not re.search(r"\bmiles?\b|\bkm\b|\bradius\b|\bminutes?\b|\bhours?\b|\bneighbo\w+|\bborder\w*|\badjoining\b|\badjacent\b|\bsurrounding\b|\bnearby\b", got["quote"] or got.get("place") or "", re.I):
        regions = places_module_once().place_regions(re.sub(r"\((?:England|Scotland|Wales)\)", " ", got["quote"] or got.get("place") or ""))
        if regions:
            out["regions"] = regions
    return out


def read_whole(n: dict) -> bool:
    """Batch Q: has the service read this notice from start to end for who may bid (v22, ingest.read_open)? A row stored before that has only
    its first 600 characters, so the app must not say that anyone can bid until it is read again."""
    from_rule = _ingest_number("WHOLE_RULE") or _ingest_number("READ_RULE")   # service v24: a newer rule asks for a notice again, but it was read whole
    return bool(from_rule) and (n.get("text_read") or 0) >= from_rule


def read_with_rule(n: dict) -> bool:
    """Was this notice read with the service's rules of today?"""
    rule = _ingest_number("READ_RULE")
    return bool(rule) and (n.get("text_read") or 0) >= rule


def _ingest_number(name: str) -> int:
    try:
        from bidscaffold import ingest
    except ImportError:   # an older service: it never read them whole
        return 0
    return getattr(ingest, name, 0)


def tender_not_open(n: dict) -> str | None:
    """28 Dec 2026: "closed", "planned" or "notice" when a stored notice asks for no bid (bidscaffold.ingest.not_open holds the rule), else None.
    The app keeps such a tender (it may be saved) but never calls it open."""
    try:
        from bidscaffold.ingest import not_open
    except ImportError:   # an older service
        return None
    return not_open(n)


def share_briefs(rows: list[dict]) -> int:
    """A tender published on two services is two rows here and one card in the app, which keeps one of them (app/js/data.js BS.dedupe): the
    written bid brief of one is given to its twin, so it is there whichever is kept. Twins: the same buyer and title (case and punctuation
    aside) and the same closing day. Returns how many rows took one."""
    groups: dict = collections.defaultdict(list)
    for t in rows:
        if title_key(t["title"]) and t.get("deadline"):
            groups[(title_key(t["buyer"]), title_key(t["title"]), t["deadline"][:10])].append(t)
    n = 0
    for g in groups.values():
        brief = next((t["brief"] for t in g if t.get("brief")), None)
        for t in g if brief else []:
            if not t.get("brief"):
                t["brief"] = brief
                n += 1
    return n


def share_readings(rows: list[dict], notes: dict) -> int:
    """29 Dec 2026: marks every card row whose tender has a reading of the full notice (notes: tools/analysis.py
    card_notes) and gives it the notice's award criteria. The app shows one card for the copies of a tender and finds the
    reading under any of them (app/js/data.js BS.dedupe), so copies (the same ocid, or the same buyer and title) share
    it. Returns how many rows were marked."""
    def keys(t):
        ocid = re.search(r"ocds-[a-z0-9]+-[a-z0-9-]+", str(t.get("id") or ""), re.I)
        ti = title_key(t.get("title") or "")
        return ([("o", ocid.group(0).lower())] if ocid else []) + ([("t", title_key(t.get("buyer") or ""), ti)] if ti else [])

    found: dict = {}
    for t in sorted((t for t in rows if t.get("id") in notes), key=lambda t: bool(notes[t["id"]])):   # one with criteria wins
        for k in keys(t):
            found[k] = notes[t["id"]]
    n = 0
    for t in rows:
        crit = notes[t["id"]] if t.get("id") in notes else next((found[k] for k in keys(t) if k in found), None)
        if crit is not None:
            t["_ai_read"], t["_criteria"] = True, crit
            n += 1
    return n


def rank_trades(n: dict, trades: list) -> list:
    """Batch O: a tender's trades, the job's own first: those its title names, then its main work code's, then its other codes', then
    those only the description mentions ("Repairs to roof as necessary" put Roofing first on a toilet block's conversion to a store).
    No trade is added or dropped; ties keep the order they had."""
    try:
        from bidscaffold.trades import TRADES_BY_SLUG as by
    except ImportError:
        return list(trades)
    codes = [str(c) for c in n.get("cpvs") or []]

    def place(slug):
        t = by.get(slug)
        if t is None:
            return 3
        if t.regex.search(n.get("title") or ""):
            return 0
        hit = [i for i, c in enumerate(codes) if any(c.startswith(p) for p in t.cpv)]
        return 1 if hit and hit[0] == 0 else 2 if hit else 3
    return sorted(trades, key=place)


def text(value, most: int) -> str:
    s = re.sub(r"\s+", " ", str(value or "")).strip().lstrip("?").strip()
    return s if len(s) <= most else s[: most - 1].rstrip() + "…"


SMALL = {"a", "an", "and", "at", "by", "for", "in", "of", "on", "or", "the", "to", "with"}


def clean_title(raw: str) -> str:
    """A notice title as a person would say it: without the buyer's reference code in front, and not in capitals.
    Only the front is trimmed and the case changed; no word is added. The notice's own title is kept beside it."""
    s = re.sub(r"\s+", " ", str(raw or "")).strip().lstrip("?").strip()
    for _ in range(3):
        t = re.sub(r"^(?:GB|UK)-[^:]{2,40}:\s*", "", s)
        t = re.sub(r"^(?:[A-Za-z]{0,8}[-/ ]?\d[\w./]*(?:-\d[\w./]*)*)\s*[-\u2013:|]\s+", "", t)
        t = re.sub(r"^(?:ITT|RFQ|PQQ|ITQ|EOI|RFP)\b\s*(?:for\b)?\s*[-\u2013:]?\s*", "", t)
        if t == s:
            break
        s = t
    if len(s) < 8:
        s = re.sub(r"\s+", " ", str(raw or "")).strip()
    letters = [c for c in s if c.isalpha()]
    if letters and sum(c.isupper() for c in letters) > 0.7 * len(letters):
        words = s.lower().split(" ")
        s = " ".join(w if (i and w in SMALL) else w[:1].upper() + w[1:] for i, w in enumerate(words))
    s = s[:1].upper() + s[1:]
    return s if len(s) <= 160 else s[:159].rstrip() + "\u2026"


def abroad_rule(core_js: str = CORE_JS):
    """The app's own rule for work outside the UK (BS.markAbroad in app/js/core.js), read from that file so the rule
    lives in one place. The summary leaves those awards out, as the app's award tiles do."""
    with open(core_js, encoding="utf-8") as fh:
        m = re.search(r"var ABROAD = /(.+)/i;", fh.read())
    if not m:
        raise SystemExit("export_data: the ABROAD rule was not found in app/js/core.js; nothing written")
    return re.compile(m.group(1), re.I)


AWARD_REGIONS_MOST = 3   # batch N: an award listing more regions than this does not say where the work was (N.AWARD_REGIONS_MOST in the app)


def awards_summary(awards: list[dict], today: str, abroad, region_names: list[str], updated: str = "") -> dict:
    """What Home's and the splash's award tiles need (app/js/nudge/market.js: N.recentWins, N.priceScope), small.

    Rows are the exported awards the tiles can use, in the same order as awards.json: in the UK (the app's abroad rule),
    in pounds, dated on or before today, and either counted (a value that is not a framework ceiling or an outlier) or a
    possible "recently won" item. A row is [date, value, counted, trade indexes, region indexes, source index] and,
    for a possible recently won item, also [id, title, buyer, winner, framework, url]. Recently won items are the 3
    latest awards with a named winner (all those on the third date when several share it) of every single trade,
    region, trade in region and all UK: the latest 3 of any profile's scope (a union of those) are always among them."""
    def day(a):
        d = str(a.get("date") or "")[:10]
        return d if re.fullmatch(r"\d{4}-\d{2}-\d{2}", d) and d <= today else ""

    use = [a for a in awards if day(a) and not abroad.search(" ".join([a.get("title") or "", a.get("description") or "", a.get("buyer") or ""]))
           and (not a.get("currency") or a["currency"] == "GBP")]
    regions = sorted(set(region_names) | {r for a in use for r in a.get("regions") or []})

    def cells(a):   # batch N: an award is in a region only when its notice names it (N.awardNames), never because it names none
        rs = [r for r in a.get("regions") or [] if r != "UK-wide"]
        rs = rs if len(rs) <= AWARD_REGIONS_MOST else []
        out = ["uk"] + ["t:" + t for t in a.get("trades") or []] + ["r:" + r for r in rs]
        return out + ["tr:" + t + "|" + r for t in a.get("trades") or [] for r in rs]

    latest: dict[str, list] = collections.defaultdict(list)
    for i in sorted((i for i, a in enumerate(use) if a.get("suppliers")), key=lambda i: day(use[i]), reverse=True):
        for c in cells(use[i]):
            got = latest[c]
            if len(got) < 3 or day(use[got[-1]]) == day(use[i]):
                got.append(i)
    wins = {i for got in latest.values() for i in got}
    trades = sorted({t for a in use for t in a.get("trades") or []})
    sources, rows = [], []
    for i, a in enumerate(use):
        counted = bool(a.get("counted")) and (a.get("value") or 0) > 0
        if not counted and i not in wins:
            continue
        m = re.match(r"https?://[^/]+/", a.get("url") or "")
        src = m.group(0) if m else ""
        if src not in sources:
            sources.append(src)
        row = [day(a), a.get("value"), 1 if counted else 0, [trades.index(t) for t in a.get("trades") or []],
               [regions.index(r) for r in a.get("regions") or []], sources.index(src)]
        if i in wins:
            row += [a["id"], a.get("title") or "", a.get("buyer") or "", a["suppliers"][0], 1 if a.get("framework") else 0, a.get("url") or ""]
        rows.append(row)
    return {"v": 1, "updated": updated, "today": today, "trades": trades, "regions": regions, "sources": sources, "rows": rows}


# ── bid-cards: the bid suggester (tools/bid_cards.py holds every rule; this file only feeds it) ──
STREAMS = {"fts": "fts:all", "cf": "cf:award", "pcs": "pcs:notices", "s2w": "s2w:notices"}   # state/ingest.json streams whose award history is read month by month


def bid_module():
    """tools/bid_cards.py, loaded by path (this script also runs as python -I, which leaves its folder off sys.path)."""
    import importlib.util
    spec = importlib.util.spec_from_file_location("bid_cards", os.path.join(os.path.dirname(os.path.abspath(__file__)), "bid_cards.py"))
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def analysis_module():
    """tools/analysis.py, loaded by path as bid_module() loads bid_cards.py."""
    import importlib.util
    spec = importlib.util.spec_from_file_location("analysis", os.path.join(os.path.dirname(os.path.abspath(__file__)), "analysis.py"))
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def service_taxonomy() -> dict:
    """The service's trades (CPV prefixes and keywords) for "the same work"; {} when the service code is not at hand
    (then only CPV codes and trade tags are compared, and the file says so)."""
    try:
        sys.path.insert(0, SERVICE)
        from bidscaffold.trades import TRADES
        return bid_module().taxonomy(TRADES)
    except ImportError:
        return {}


def write_cards(index: dict, cards: dict, out: str = OUT) -> None:
    """bid-cards.json and a fresh bid-cards/ folder (a card left from an earlier run is removed first)."""
    import shutil
    folder = os.path.join(out, "bid-cards")
    shutil.rmtree(folder, ignore_errors=True)
    os.makedirs(folder)
    for name, card in cards.items():
        with open(os.path.join(folder, name + ".json"), "w", encoding="utf-8") as fh:
            json.dump(card, fh, ensure_ascii=False, separators=(",", ":"))
    write_json("bid-cards", index, out)
    print(f"bid-cards/: {len(cards)} cards, {sum(os.path.getsize(os.path.join(folder, f)) for f in os.listdir(folder)) // 1024} KB")


def complete_from(ingest: dict, stream: str, today: str) -> str | None:
    """The first month ('YYYY-MM') from which the service has read a stream's award history completely, up to today:
    the months from today's back to it are all 'done' in state/ingest.json (or the whole backfill is done, back to its
    target). None when even the latest month is not done. Nothing is assumed about months not marked done."""
    back = ((ingest or {}).get(stream) or {}).get("back") or {}
    months = back.get("months") or {}
    if back.get("done") and back.get("target"):
        return str(back["target"])[:7]
    y, m = int(today[:4]), int(today[5:7])
    first = None
    while months.get(f"{y:04d}-{m:02d}") == "done":
        first = f"{y:04d}-{m:02d}"
        y, m = (y - 1, 12) if m == 1 else (y, m - 1)
    return first


def award_value(a: dict) -> tuple:
    """(the value Bidly uses, the published value when it is too small to be a contract total). Batch G item 2."""
    v = a.get("award_value")
    if not v or isinstance(v, bool) or not isinstance(v, (int, float)):
        return None, None
    return (None, v) if v < MIN_CONTRACT_VALUE else (v, None)


# ── the published award files (batch G item 4) ──
def text_hash(award_id: str) -> int:
    """FNV-1a (32 bit) of the id's UTF-16 code units, as BS.textFile in app/js/data.js."""
    h = 0x811C9DC5
    b = str(award_id).encode("utf-16-le")
    for i in range(0, len(b), 2):
        h ^= b[i] | (b[i + 1] << 8)
        h = (h * 0x01000193) & 0xFFFFFFFF
    return h


def text_file(award_id: str, files: int = TEXT_FILES) -> str:
    """Which text/NN.json of `files` holds an award's text: the top bits of text_hash (scaled to files), as BS.textFile
    in app/js/data.js (which reads files from awards/index.json's text_files), so the app finds the file from the id
    alone. Its low bits depend only on the low bits of each character, and ids are mostly hex digits, so they bunch up."""
    return "%02d" % ((text_hash(award_id) * files) >> 32)


def text_entry_bytes(award_id: str, values: list) -> int:
    """The bytes an award's entry takes in its text file ('"id":[...],')."""
    return len(json.dumps(award_id, ensure_ascii=False).encode("utf-8")) + len(json.dumps(values, ensure_ascii=False, separators=(",", ":")).encode("utf-8")) + 2


def text_file_count(entries: dict, most: int = TEXT_FILE_MOST, least: int = TEXT_FILES) -> int:
    """How many text files the awards' text needs: at least `least`, and enough that no file is over `most` bytes, so the
    files stay small as the awards grow (the review of 21 Dec 2026: 64 files had grown to 414 KB each at the largest).
    The first guess fills them to TEXT_FILE_FILL of `most` on average; while the largest is still over, a quarter more.
    Stops at TEXT_FILES_MOST (one award's text over `most` cannot be split: the tests then fail and say so)."""
    head = len(json.dumps({"v": 1, "keys": TEXT_KEYS, "rows": {}}, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
    sized = [(text_hash(k), text_entry_bytes(k, v)) for k, v in entries.items()]
    n = max(least, min(TEXT_FILES_MOST, math.ceil(sum(b for _, b in sized) / (TEXT_FILE_FILL * most))))
    while n < TEXT_FILES_MOST:
        per = collections.Counter()
        for h, b in sized:
            per[(h * n) >> 32] += b
        if max(per.values(), default=0) + head <= most:
            break
        n = min(TEXT_FILES_MOST, n + max(1, n // 4))
    return n


def list_file(a: dict) -> str:
    y = str(a.get("date") or "")[:4]
    return y if y >= LIST_FROM_YEAR else "older"


def publish_awards(rows: list[dict], out: str, abroad, updated: str = "", today: str = "") -> dict:
    """Writes out/awards/ from the exported award rows (newest first) and removes out/awards.json if an older run left it.
    A list file: {"buyers": [[name, id]], "suppliers": [[name, id]], "regions": [...], "trades": [...], "hosts": [...],
    "rows": [[id, title, buyer, [regions], [trades], value, flags (1 counted, 2 framework), date, [suppliers], host,
    rest of the url, currency or "", the overseas place the app's abroad rule found or ""]]}. A text file:
    {"keys": TEXT_KEYS, "rows": {id: [the values in that order, null when not given, trailing nulls left off]}}.
    Returns the index."""
    import shutil
    folder = os.path.join(out, "awards")
    shutil.rmtree(folder, ignore_errors=True)
    os.makedirs(os.path.join(folder, "text"))
    if os.path.exists(os.path.join(out, "awards.json")):
        os.remove(os.path.join(out, "awards.json"))
    groups: dict[str, list] = {}
    for a in rows:
        groups.setdefault(list_file(a), []).append(a)
    order = sorted((k for k in groups if k != "older"), reverse=True) + (["older"] if "older" in groups else [])
    entries: dict = {}
    files = []
    for name in order:
        tables = {k: [] for k in ("buyers", "suppliers", "regions", "trades", "hosts")}
        seen = {k: {} for k in tables}

        def ix(kind, value):
            key = json.dumps(value, ensure_ascii=False)
            if key not in seen[kind]:
                seen[kind][key] = len(tables[kind])
                tables[kind].append(value)
            return seen[kind][key]
        out_rows = []
        for a in groups[name]:
            url = a.get("url") or ""
            m = re.match(r"https?://[^/]+/", url)
            host = m.group(0) if m else ""
            found = abroad.search(" ".join([a.get("title") or "", a.get("description") or "", a.get("buyer") or ""]))
            out_rows.append([a["id"], a.get("title") or "", ix("buyers", [a.get("buyer") or "", a.get("buyer_id") or ""]),
                             [ix("regions", r) for r in a.get("regions") or []], [ix("trades", t) for t in a.get("trades") or []],
                             a.get("value"), (1 if a.get("counted") else 0) | (2 if a.get("framework") else 0), a.get("date") or "",
                             [ix("suppliers", [s, ((a.get("supplier_ids") or [])[j:j + 1] or [""])[0]]) for j, s in enumerate(a.get("suppliers") or [])],
                             ix("hosts", host), url[len(host):], a.get("currency") or "", found.group(1) if found else ""])
            t = [a[k] if a.get(k) not in (None, "") else None for k in TEXT_KEYS]
            while t and t[-1] is None:
                t.pop()
            if t:
                entries[a["id"]] = t
        with open(os.path.join(folder, name + ".json"), "w", encoding="utf-8") as fh:
            json.dump(dict(tables, v=1, rows=out_rows), fh, ensure_ascii=False, separators=(",", ":"))
        files.append({"name": name, "n": len(out_rows), "bytes": os.path.getsize(os.path.join(folder, name + ".json"))})
    n_text = text_file_count(entries, TEXT_FILE_MOST, TEXT_FILES)
    texts: dict[str, dict] = {"%02d" % i: {} for i in range(n_text)}
    for k, t in entries.items():
        texts[text_file(k, n_text)][k] = t
    for k, t in texts.items():
        with open(os.path.join(folder, "text", k + ".json"), "w", encoding="utf-8") as fh:
            json.dump({"v": 1, "keys": TEXT_KEYS, "rows": t}, fh, ensure_ascii=False, separators=(",", ":"))
    index = {"v": 1, "updated": updated, "today": today, "n": len(rows), "files": files, "text_files": n_text,
             "text_keys": TEXT_KEYS, "about": "Published award notices. One list file per year (older: before " + LIST_FROM_YEAR +
             "); each award's description, procedure and facts are in text/NN.json (NN from the award id)."}
    with open(os.path.join(folder, "index.json"), "w", encoding="utf-8") as fh:
        json.dump(index, fh, ensure_ascii=False, separators=(",", ":"))
    size = sum(f["bytes"] for f in files) // 1024
    tsize = sum(os.path.getsize(os.path.join(folder, "text", f)) for f in os.listdir(os.path.join(folder, "text"))) // 1024
    big = max(os.path.getsize(os.path.join(folder, "text", f)) for f in os.listdir(os.path.join(folder, "text"))) // 1024
    print(f"awards/: {len(rows)} awards in {len(files)} list files, {size} KB; text/: {n_text} files, {tsize} KB, the largest {big} KB")
    return index


def read_awards(out: str, text: bool = True) -> list[dict]:
    """The award rows from out/awards/ exactly as awards.json had them (with text: also the description and the facts;
    without: what the list files hold). For tests and tools; the app does the same in app/js/data.js (BS.awardsFrom)."""
    folder = os.path.join(out, "awards")
    with open(os.path.join(folder, "index.json"), encoding="utf-8") as fh:
        index = json.load(fh)
    texts = {}
    if text:
        for i in range(index["text_files"]):
            with open(os.path.join(folder, "text", "%02d.json" % i), encoding="utf-8") as fh:
                t = json.load(fh)
            texts.update({k: {key: v for key, v in zip(t["keys"], vals) if v is not None} for k, vals in t["rows"].items()})
    rows = []
    for f in index["files"]:
        with open(os.path.join(folder, f["name"] + ".json"), encoding="utf-8") as fh:
            part = json.load(fh)
        for r in part["rows"]:
            b = part["buyers"][r[2]]
            sup = [part["suppliers"][i] for i in r[8]]
            a = {"id": r[0], "title": r[1], "buyer": b[0], "buyer_id": b[1], "regions": [part["regions"][i] for i in r[3]],
                 "trades": [part["trades"][i] for i in r[4]], "value": r[5], "counted": bool(r[6] & 1), "framework": bool(r[6] & 2),
                 "date": r[7], "suppliers": [s[0] for s in sup], "supplier_ids": [s[1] for s in sup], "url": part["hosts"][r[9]] + r[10]}
            if r[11]:
                a["currency"] = r[11]
            if text:
                a.update({"method": "", "description": "", "source": "", "source_name": ""})
                a.update(texts.get(r[0]) or {})
            rows.append(a)
    return rows


# ── batch M3: data trust (tidy_awards, suppliers_from) ──
EARLIEST_AWARD = "1990-01-01"   # a signed date before this is a slip in the notice ("0024-07-17" for 2024-07-17)
# A winner "name" that is a pointer or a placeholder, not a company (seen: "A list of successful suppliers can be found in
# the attachments a...", "Refer  to the attachments area", "N/A - project abandoned", "Various Providers"). Words such as
# Various, Multiple, TBC or N/A are a placeholder only as the whole name, before " - ", or before a word for several firms
# or works: "Multiple Solutions Ltd", "NA Construction Ltd" and "TBC Construction" are companies (review of 21 Dec 2026).
# A "name" of punctuation only (".") is not a company either.
PLACEHOLDER_SUPPLIER = re.compile(r"\battachments?\b|\brefer\s+to\b|\bsee (?:the )?(?:attached|notice|documents?)\b|"
                                  r"\blist of (?:the )?(?:successful|awarded|appointed)\b|"
                                  r"^[\W_]*$|^\W*(?:various|multiple|tbc|tba|n/?a|none|to be (?:confirmed|advised))\W*$|"
                                  r"^\W*(?:various|multiple|tbc|n/?a)\s+-\s|"
                                  r"^\W*(?:various|multiple)\s+(?:[\w&]+\s+){0,6}?(?:suppliers|contractors|providers|companies|firms|"
                                  r"winners|bidders|organisations|organizations|works)\W*$", re.I)
LEGAL_SUFFIX = re.compile(r"\s+(?:limited|ltd|plc|llp|lp|cic|inc|incorporated|co|company)$")
LOT_ONLY = re.compile(r"^lot[\s_-]*0*(\d+(?:\.\d+)?)\s*[.:)\u2013-]?\s*", re.I)


def company_key(name: str) -> str:
    """A company's name as one key: case, '&', punctuation, a leading 'The' and a trailing legal form (Limited, Ltd,
    PLC, LLP...) set aside. 'WSP UK Limited' and 'WSP UK Ltd.' are one key; 'WSP UK' and 'WSP' are not."""
    k = re.sub(r"[^a-z0-9]+", " ", str(name or "").lower().replace("&", " and ")).strip()
    k = re.sub(r"^the\s+", "", k)
    prev = None
    while k != prev:   # every trailing legal form, as many as there are ("... Company Inc Limited" is "...")
        prev = k
        k = LEGAL_SUFFIX.sub("", k).strip()
    # a name with no Latin letters or digits (in Japanese or Greek script, say) has nothing left: its own words, cleaned,
    # are its key, so two such companies never share the empty key
    return k or "~" + re.sub(r"\s+", " ", unicodedata.normalize("NFKC", str(name or "")).strip().casefold())


# Batch M2 (21 Dec 2026): one company under more spellings than company_key folds (the phone check found AmcoGiffen under
# six profiles). company_groups works over every spelling in the data at once:
# - spaces do not split a name: "AMCO GIFFEN" and "AmcoGiffen" are one company;
# - "X t/a Y", "X (t/a Y)", "X trading as Y": one company, under X and under Y;
# - "X (Y)" joins X only when X and Y are already one company by the rules above (a notice said "X t/a Y" somewhere), so a
#   place or a division in brackets ("(Scotland)", "(North East)") never joins anything;
# - a list of lots in brackets ("(a1 a2 a3)", "(Lot 1, Lot 2)", "(2, 3, 4)") and a trailing "Head Office" are not part of
#   the name (a company number in brackets is: company_key keeps different numbers apart);
# - COMPANY_SLIPS: a misspelling in a notice that no rule can see, named here one by one.
COMPANY_SLIPS = {"mcogiffen": "amcogiffen"}   # "MCO-Giffen" (one award row, 21 Dec 2026): AmcoGiffen with its first letter lost
TRADING_AS = re.compile(r"^(.*?)\s*(?:[,-]\s*)?(?:\(\s*(?:t\s*[/?]\s*a|trading as)\.?\s+(.+?)\s*\)|\s(?:t\s*[/?]\s*a|trading as)\.?\s+(.+))\s*$", re.I)
_LOT = r"(?:lots?\s*)?[a-z]?\d{1,3}r?(?![\da-z])"   # "a1", "b12", "3", "2R", "Lot 1": never a company number (6 to 8 digits)
LOT_LIST = re.compile(r"\s*\(\s*" + _LOT + r"(?:\s*(?:,|&|/|\band\b)?\s*" + _LOT + r")*\s*\)\s*$", re.I)
HEAD_OFFICE = re.compile(r"[\s,-]+head office\s*$", re.I)
BRACKETED = re.compile(r"^(.*\S)\s*\(([^()]+)\)\s*$")


def company_groups(names) -> dict:
    """Every name -> its company's key: the first, in sort order, of the compact company_keys the rules above join (so it
    never depends on the order the names came in)."""
    compact = lambda n: company_key(n).replace(" ", "")
    parent: dict = {}

    def find(k):
        parent.setdefault(k, k)
        while parent[k] != k:
            parent[k] = parent[parent[k]]
            k = parent[k]
        return k

    def union(a, b):
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[max(ra, rb)] = min(ra, rb)

    def slip(k):
        return COMPANY_SLIPS.get(k, k)

    base, bracket = {}, {}
    for n in dict.fromkeys(names):
        b = HEAD_OFFICE.sub("", LOT_LIST.sub("", str(n or "").strip())) or str(n or "").strip()
        m = TRADING_AS.match(b)
        if m and compact(m.group(1)):
            k, y = slip(compact(m.group(1))), m.group(2) or m.group(3)
            find(k)
            if compact(y):
                union(k, slip(compact(y)))
        else:
            k = slip(compact(b))
            find(k)
            m = BRACKETED.match(b)
            if m and compact(m.group(1)) and compact(m.group(2)) and not re.fullmatch(r"[\d\s]+", m.group(2)):
                bracket[n] = (slip(compact(m.group(1))), slip(compact(m.group(2))))
        base[n] = k
        union(k, slip(compact(str(n or ""))))   # never split what company_key joins (batch M3): its key, without spaces, is in the group too
    # "X (Y)": X and Y one company already (by a t/a or a spelling) -> the name is that company
    for n, (x, y) in bracket.items():
        if x in parent and y in parent and find(x) == find(y):
            union(base[n], x)
    return {n: find(k) for n, k in base.items()}


def buyer_key(name: str) -> str:
    """A buyer's id: its name as a slug, without a leading "The" ("The Highland Council" and "Highland Council" are one
    buyer; "Theatre Royal" keeps its first word)."""
    return slug(re.sub(r"^\s*the\s+", "", str(name or ""), flags=re.I))


# Batch P (22 Dec 2026): one public buyer under several names was several buyers, its award history split ("Kirklees Council" and "The Council
# of the Borough of Kirklees", "National Highways" and "National Highways Limited", "Doncaster Council" and "City of Doncaster Council").
# Two names are one buyer when they are the same but for: case, punctuation, "&"/"and", a "The" anywhere, a legal form at the end (Limited,
# Ltd ...), "Foundation" in an NHS trust's name (the same trust, before and after), "X University" / "University of X", and, for a council
# only, the words that say what kind of council it is (borough, city, metropolitan, district, county, "Council of the Borough of", MBC, CBC).
# A town, parish or community council is never the district's or county's of the same name, and two councils whose notices give different
# regions stay apart. Nothing is joined on a guess: a bare "Islington" or a housing group's trading name stays as published.
COUNCIL_TIER = {"council", "city", "borough", "metropolitan", "district", "county", "london", "royal", "cyngor", "mbc", "cbc", "bc", "mdc", "corporation"}
COUNCIL_SHORT = re.compile(r"\b(?:M ?B ?C|C ?B ?C|M ?D ?C)\s*$")
COUNCIL_NAME = re.compile(r"\bcouncil\b|\b(?:london|royal|metropolitan) borough of\b|^(?:the )?borough of\b|^(?:the )?city (?:and|&) county of\b|^(?:the )?city of (?!london\b)[\w' -]+$|^cyngor\b", re.I)
NOT_A_COUNCIL = re.compile(r"\b(?:arts|british|sports?|medical|pharmaceutical|dental|nursing|midwifery|research|facilities|financial|consumer|reserve|energy|national|design|engineering|professions|teaching|learning|"
                           r"college|university|school|academy|trust|homes|housing|ltd|limited|consortium|alliance|framework|procurement|partnership|services|on behalf of|t/a|trading as|councils|museums?|philharmonic|police|parks?)\b", re.I)
CITY_PARISH = {"chichester", "ely", "lichfield", "ripon", "salisbury", "truro", "wells", "hereford", "durham"}   # a "City Council" that is the town's parish council, beside a district or county of the same name
_REORDER = re.compile(r"^(?:the )?university of (.+)$")


def buyer_core(name: str) -> str:
    """What two names of one public buyer share (see above); a council's starts with "council:"."""
    s = re.sub(r"\((?:the)\)", " ", str(name or ""), flags=re.I)
    s = re.sub(r"[\u2018\u2019']", "", s.replace("&", " and "))
    if (COUNCIL_NAME.search(s) or COUNCIL_SHORT.search(s)) and not NOT_A_COUNCIL.search(s) and not re.search(r"\s[-\u2013/|]\s|[(),]", s):
        words = [w for w in re.findall(r"[a-z0-9]+", s.lower()) if w not in COUNCIL_TIER and w not in ("the", "of")]
        while words and words[0] == "and":
            words.pop(0)
        while words and words[-1] == "and":
            words.pop()
        if words:
            core = "-".join(words)
            return "council:" + core + ("-city" if core in CITY_PARISH and re.search(r"\bcity\b", s, re.I) else "")
    k = company_key(" ".join(w for w in s.split() if w.lower() != "the"))
    k = re.sub(r"\bnhs foundation trust\b|\bfoundation nhs trust\b", "nhs trust", k)
    m = _REORDER.match(k)
    return m.group(1) + " university" if m else k


def buyer_groups(names, homes: dict | None = None) -> dict:
    """{a buyer's name: its id}. Names with one buyer_core are one buyer, unless they are councils and the regions their own notices give
    (homes: {buyer_key: region}) differ; the id is the buyer_key of the name most rows use, so a buyer with one name keeps the id it had."""
    homes = homes or {}
    c = collections.Counter(n for n in names if n)
    groups: dict = collections.defaultdict(list)
    for n in c:
        groups[buyer_core(n)].append(n)
    out = {}
    for core, got in groups.items():
        regions = set() if not core.startswith("council:") else {homes[buyer_key(n)] for n in got if homes.get(buyer_key(n))}
        parts: dict = collections.defaultdict(list)
        for n in got:   # two regions: each name goes with its own; one with none stays by itself
            parts["" if len(regions) < 2 else homes.get(buyer_key(n)) or "?" + buyer_key(n)].append(n)
        for part in parts.values():
            best = max(part, key=lambda n: (c[n], len(n), [-ord(x) for x in n]))
            out.update({n: buyer_key(best) for n in part})
    return out


def buyer_names(names, ids: dict | None = None) -> dict:
    """a buyer's id -> the spelling most rows use (then the longer, then the first in sort order)."""
    c = collections.Counter(n for n in names if n)
    best: dict = {}
    for n, k in c.items():
        key = (ids or {}).get(n) or buyer_key(n)
        if key not in best or (k, len(n), [-ord(x) for x in n]) > best[key][0]:
            best[key] = ((k, len(n), [-ord(x) for x in n]), n)
    return {k: v[1] for k, v in best.items()}


def tender_trades(n: dict) -> list:
    """A stored tender's trades (batch M2): what ingest gave it, less the slips service v17 and v18 fixed (an NHS
    Foundation Trust is not Groundworks; a lift job is not Electrical; batch N: laboratory testing, cleaning, grounds
    maintenance and landscaping codes are not Groundworks), by the service's own trades.without_v16_slips. With an older
    service the stored trades are kept as they are."""
    try:
        from bidscaffold import trades as trades_mod
    except ImportError:
        return list(n.get("trades") or [])
    fix = getattr(trades_mod, "without_v16_slips", None)
    return fix(n) if fix else list(n.get("trades") or [])


def title_key(title: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", str(title or "").lower()).strip()


def award_date(a: dict) -> tuple:
    """(the award's date, how it was found): the signed date, or the published date when the signed one is missing or
    before EARLIEST_AWARD (a slip in the notice), or '' when neither is a real date."""
    ok = lambda d: bool(re.fullmatch(r"\d{4}-\d{2}-\d{2}", d)) and d >= EARLIEST_AWARD
    signed, published = str(a.get("date_signed") or "")[:10], str(a.get("published") or "")[:10]
    if ok(signed):
        return signed, "signed"
    if ok(published):
        return published, "published" if not signed else "published, signed date " + signed + " is not a date"
    return "", "none"


def lot_title(title: str, buyer: str) -> str:
    """A title that is only a lot label, named with its buyer: 'LOT-0001. Works up to ...' -> 'Birmingham City Council:
    Lot 1. Works up to ...'. Any other title is returned as it is."""
    m = LOT_ONLY.match(title or "")
    if not m or not buyer:
        return title
    rest = title[m.end():].strip()
    return buyer + ": Lot " + m.group(1) + (". " + rest[:1].upper() + rest[1:] if rest else "")


def tidy_awards(rows: list[dict], today: str) -> tuple:
    """The exported award rows made trustworthy (batch M3; see the module notes). rows carry '_ocid', '_published' and
    '_date_how' (award_date's second value). Returns (rows, report): report holds every count the batch M3 evidence quotes."""
    rep = collections.Counter()
    out = []
    for a in rows:
        keep = [n for n in a["suppliers"] if not PLACEHOLDER_SUPPLIER.search(n)]
        if len(keep) != len(a["suppliers"]):
            rep["placeholder_winner_names_dropped"] += len(a["suppliers"]) - len(keep)
            a["suppliers"] = keep
        if a["_date_how"].startswith("published, signed"):
            rep["dates_from_published_signed_not_a_date"] += 1
        if a["date"] and a["date"] > today:
            rep["future_dated_left_out"] += 1
            continue
        out.append(a)
    # the same award republished: one row, the newest notice
    groups: dict = collections.OrderedDict()
    for a in out:
        k = (a["source"], a.get("_ocid") or a["url"] or a["id"], title_key(a["title"]),
             tuple(sorted(company_key(n) for n in a["suppliers"])), a["value"], a.get("value_published"))
        groups.setdefault(k, []).append(a)
    once = []
    for g in groups.values():
        g.sort(key=lambda a: (a["_published"], a["id"]), reverse=True)
        once.append(g[0])
        rep["republished_duplicates_removed"] += len(g) - 1
    # one lot, several winners in one row each: one row with every winner
    lots: dict = collections.OrderedDict()
    for a in once:
        k = (a["url"], title_key(a["title"]), a["value"], a.get("value_published")) if a["url"] else ("", a["id"])
        lots.setdefault(k, []).append(a)
    merged = []
    for g in lots.values():
        a = g[0]
        if len(g) > 1:
            rep["lot_rows_merged_into_one"] += len(g) - 1
            rep["lots_with_several_winners_in_rows"] += 1
            names: dict = {}
            for n in (n for b in g for n in b["suppliers"]):
                names.setdefault(company_key(n), n)
            names = list(names.values())
            a = dict(a, suppliers=names, framework=any(b["framework"] for b in g))
            a["counted"] = a["counted"] and not a["framework"]
        merged.append(a)
    for a in merged:
        t = lot_title(a["title"], a["buyer"])
        if t != a["title"]:
            rep["lot_titles_named_with_buyer"] += 1
            a["title"] = t
        if a.get("currency") and a["currency"] != "GBP" and a["counted"]:
            a["counted"] = False
            rep["non_gbp_values_out_of_totals"] += 1
    rep["supplier_name_variants_merged"] = name_companies(merged)
    return merged, dict(rep)


def name_companies(rows: list[dict]) -> int:
    """One supplier id and name per company over every row: names with one company_key are one company ('WSP UK Limited',
    'WSP UK Ltd' and 'Wsp Uk Ltd.'), and so are the spellings company_groups joins (batch M2). Its name is the spelling most rows use (then the longer). Sets each row's suppliers
    and supplier_ids; returns how many spellings were folded into another. Companies House numbers in the notices are
    NOT used: on the real data of 21 Dec 2026 one number stood for AECOM and Mott MacDonald, another for Kier and Wates."""
    group = company_groups(sorted({n for a in rows for n in a["suppliers"]}))   # batch M2: AmcoGiffen's spellings and the like
    spell = collections.Counter((group[n], n) for a in rows for n in a["suppliers"])
    best: dict = {}
    for (k, n), c in spell.items():
        if k not in best or (c, len(n), n) > best[k]:
            best[k] = (c, len(n), n)
    names = {k: v[2] for k, v in best.items()}
    ids: dict = {}
    for k, n in sorted(names.items(), key=lambda x: (x[1], x[0])):
        sid, j = slug(n) or "supplier", 2
        while sid in ids.values():
            sid, j = (slug(n) or "supplier") + "-" + str(j), j + 1
        ids[k] = sid
    for a in rows:
        keys = list(dict.fromkeys(group[n] for n in a["suppliers"]))   # one company named twice in a row: once
        a["suppliers"], a["supplier_ids"] = [names[k] for k in keys], [ids[k] for k in keys]
    return len(spell) - len(names)


def suppliers_from(current: list[dict]) -> list[dict]:
    """The supplier directory from the published award rows. A supplier's total is the sum of the values of the awards
    it won alone that are counted (a value, not a framework ceiling, not an outlier, in pounds): exactly the rows its
    profile lists with a value in the total. The rest are counted by kind, so the profile can say why they are not in it."""
    suppliers: dict = {}
    for a in current:
        for name, sid in zip(a["suppliers"], a["supplier_ids"]):
            s = suppliers.setdefault(sid, {"id": sid, "name": name, "awards": 0, "total": 0.0, "counted": 0, "ceilings": 0, "shared": 0,
                                           "unpublished": 0, "first": a["date"], "last": a["date"], "trades": collections.Counter(),
                                           "regions": collections.Counter(), "buyers": collections.Counter()})
            s["awards"] += 1
            s["first"] = min(s["first"], a["date"]) if a["date"] else s["first"]
            s["last"] = max(s["last"], a["date"])
            kind = share_kind(a)
            if kind == "own":
                s["total"] += a["value"]
                s["counted"] += 1
            elif kind in ("shared", "unpublished"):
                s[kind] += 1
            elif kind == "ceiling":
                s["ceilings"] += 1
            for t in a["trades"]:
                s["trades"][t] += 1
            for r in a["regions"]:
                s["regions"][r] += 1
            if a["buyer"]:
                s["buyers"][a["buyer"]] += 1
    return list(suppliers.values())


def share_kind(a: dict) -> str:
    """How an award's value stands in a winner's total (the app's BS.shareKind says the same): own (counted, one winner:
    in the total), ceiling (a framework's ceiling), shared (a counted value split between several winners: who got what
    is not published), unpublished (no value), other (a value left out as an outlier or not in pounds)."""
    if not a.get("value"):
        return "unpublished"
    if a.get("framework"):
        return "ceiling"
    if not a.get("counted"):
        return "other"
    return "own" if len(a.get("suppliers") or []) == 1 else "shared"


def export_awards(awards: list[dict], today: str, known_homes: dict | None = None, buyer_ids: dict | None = None) -> tuple:
    """The stored award rows (after ingest.dedupe_awards) as published rows, newest first: tagged again by the service's
    tagger, valued (batch G), dated (award_date) and tidied (tidy_awards). Returns (rows, the same rows with the fields
    only the bid suggester reads, the tidy report). Needs the service code on sys.path."""
    from bidscaffold import awards as awards_mod
    from bidscaffold.normalize import SOURCE_NAMES
    from bidscaffold.trades import classify
    # batch M3: every award row, old or new, has the service's v16 award rule's trades (its own title first). Tenders keep
    # the trades the service gave them on the way in: their rule is unchanged, and the stored rows keep only 8 codes and
    # 600 characters of description, so tagging them again here would drop trades the full notice gave.
    # A row the service's ingest already tagged with this same rule (trades_rule) keeps those trades: ingest read the whole
    # notice (every code, the full description), the stored row only 8 codes and 240 characters.
    from bidscaffold import trades as trades_mod
    rule = getattr(trades_mod, "AWARD_RULE", None)
    retagged = collections.Counter()
    fixable, fix = getattr(trades_mod, "FIXABLE_RULES", ()), getattr(trades_mod, "without_v16_slips", None)
    for n in awards:
        if rule and n.get("trades_rule") == rule:
            retagged["kept_from_ingest"] += 1
            continue
        if fix and n.get("trades_rule") in fixable:   # batch M2 and N: older ingest trades, kept less the corrections since
            new = fix(n)
            retagged["kept_from_ingest_corrected" if new != (n.get("trades") or []) else "kept_from_ingest"] += 1
            n["trades"] = new
            continue
        new = classify(n)
        retagged["changed" if new != (n.get("trades") or []) else "same"] += 1
        n["trades"] = new
    # batch G: a value too small to be a contract total is not a value at all, for the outlier caps too
    PL = places_module_once()   # batch O: a lot's own region, a council's own region (tools/places.py)
    known = known_homes if known_homes is not None else PL.Known(awards, buyer_key, works_everywhere)
    where = collections.Counter()
    caps = awards_mod.outlier_caps([dict(a, award_value=award_value(a)[0]) for a in awards])
    inner = []
    for a in awards:
        suppliers = [s.get("name") for s in (a.get("suppliers") or []) if s.get("name")]
        value, small = award_value(a)
        regions, how = PL.award_place(a, known, buyer_key, bool(awards_mod.is_framework(a)))
        if how:
            where[how] += 1
        row = {
            "id": a["key"], "title": clean_title(a.get("title")), "buyer": a.get("buyer") or "", "buyer_id": (buyer_ids or {}).get(a.get("buyer")) or buyer_key(a.get("buyer") or ""),
            "regions": regions, "trades": a.get("trades") or [], "value": value,
            # A framework's ceiling, or a value far outside the rest, is shown but never added up or averaged.
            "counted": bool(value) and not awards_mod.is_framework(a) and not awards_mod.value_excluded(a, caps),
            "framework": awards_mod.is_framework(a),
            "date": award_date(a)[0], "suppliers": suppliers,
            "supplier_ids": [slug(s) for s in suppliers], "url": a.get("url") or "", "method": a.get("procurement_method") or "",
            "description": text(a.get("description"), 400), "source": a.get("source") or "",
            "source_name": SOURCE_NAMES.get(a.get("source"), a.get("source") or ""),
        }
        if main_cpv(a):
            row["cpv"] = main_cpv(a)
        if how:
            row["place_from"] = how   # title, buyer or portal: the award's page says so
        if small is not None:
            row["value_published"] = small   # batch G: published, but too small to be a contract total
        if a.get("currency") and value:
            row["currency"] = a["currency"]
        for name, field in AWARD_FACTS.items():
            if a.get(field) not in (None, ""):
                row[name] = a[field]
        if a.get("criteria"):
            row["criteria"] = [[c.get("type"), c.get("weight")] for c in a["criteria"]]
        inner.append({**row, "_cpvs": [str(c) for c in a.get("cpvs") or []], "_lots": a.get("lots") or 0, "_ocid": a.get("ocid") or "",
                      "_published": str(a.get("published") or ""), "_date_how": award_date(a)[1]})
    before = len(inner)
    inner, tidy = tidy_awards(inner, today)
    inner.sort(key=lambda a: (a["date"], a["id"]), reverse=True)
    out_awards = [{k: v for k, v in a.items() if not k.startswith("_")} for a in inner]
    tidy.update({"rows_before": before, "rows_after": len(out_awards), "retagged": dict(retagged), "places_from": dict(where)})
    return out_awards, inner, tidy


def write_json(name: str, data, out: str = OUT) -> None:
    with open(os.path.join(out, f"{name}.json"), "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, separators=(",", ":"))
    print(f"{name}.json: {len(data)} entries, {os.path.getsize(os.path.join(out, name + '.json')) // 1024} KB")


def main(backtest_to: str = "") -> None:
    """The daily export. With backtest_to, only the bid suggester's backtest on the real rows runs (bid_cards.backtest),
    written to that file; nothing else is written."""
    sys.path.insert(0, SERVICE)
    from bidscaffold.trades import TRADES
    from bidscaffold.regions import REGION_NAMES
    from bidscaffold import bulk, ingest
    from bidscaffold.normalize import SOURCE_NAMES
    abroad = abroad_rule()
    os.makedirs(OUT, exist_ok=True)
    tenders = [n for n in load("tenders.json.gz") if n.get("stage") == "tender"]
    planning = load("planning.json.gz")
    stored_awards = [n for n in load("awards-*.json.gz") if n.get("stage") == "award"]
    try:   # service v24: an order placed under a framework is a job, not the framework
        from bidscaffold.awards import settle_orders
        print("orders under a framework read as jobs:", settle_orders(stored_awards))
    except ImportError:   # an older service
        pass
    awards = ingest.dedupe_awards(stored_awards)
    with open(os.path.join(STATE, "status.json"), encoding="utf-8") as fh:
        status = json.load(fh)
    updated = status.get("run_at") or status.get("at") or ""
    today = updated[:10]

    briefs: dict = {}
    for path in sorted(glob.glob(os.path.join(SERVICE, "briefings", "*.json"))):
        with open(path, encoding="utf-8") as fh:
            briefs.update(json.load(fh).get("briefs") or {})

    # ── awards ──
    homes = places_module_once().Known(awards + tenders, buyer_key, works_everywhere)   # batch Q: and what the stored notices say of a client, a project and a buyer's record; batch O: each council's region, from every notice it published
    ids = buyer_groups([a.get("buyer") for a in awards] + [n.get("buyer") for n in tenders], homes)   # batch P: one id per buyer, however it is written
    out_awards, inner, tidy = export_awards(awards, today, homes, ids)   # inner: the same rows plus the stored CPV list and lot count, for the bid suggester only
    print("batch M3 tidy:", json.dumps(tidy, sort_keys=True))
    if backtest_to:
        B = bid_module()
        result = B.backtest(inner, today, abroad, B.taxonomy(TRADES))
        with open(backtest_to, "w", encoding="utf-8") as fh:
            json.dump(result, fh, indent=1)
        print(json.dumps({k: v for k, v in result.items() if k != "grid_tune_half"}, indent=1))
        return
    current = out_awards   # batch M3: an award dated after the run day is not published at all (tidy_awards)

    # ── buyers and suppliers, from the awards and the open tenders ──
    buyers: dict[str, dict] = {}

    # batch M2: one buyer per buyer_key ("The Highland Council" = "Highland Council"), named as most rows name it
    bname = buyer_names([a["buyer"] for a in current] + [n.get("buyer") or "" for n in tenders], ids)
    also: dict = collections.defaultdict(set)   # batch P: the ids a buyer had before its names were joined: a followed buyer and an old link still open
    for n, k in ids.items():
        if buyer_key(n) != k:
            also[k].add(buyer_key(n))

    def buyer(name: str) -> dict:
        k = ids.get(name) or buyer_key(name)
        return buyers.setdefault(k, {"id": k, "name": bname.get(k, name), "kind": buyer_kind(bname.get(k, name)), "awards": 0, "total": 0.0, "counted": 0,
                                              "open_tenders": 0, "trades": collections.Counter(), "trade_value": collections.Counter(),
                                              "regions": collections.Counter(), "by_year": collections.Counter()})

    for a in current:
        if not a["buyer"]:
            continue
        b = buyer(a["buyer"])
        b["awards"] += 1
        for t in a["trades"]:
            b["trades"][t] += 1
        for r in a["regions"]:
            b["regions"][r] += 1
        if a["counted"]:
            b["total"] += a["value"]
            b["counted"] += 1
            b["by_year"][a["date"][:4]] += a["value"]
            for t in a["trades"][:1]:
                b["trade_value"][t] += a["value"]

    # ── tenders ──
    out_tenders, inner_t = [], []
    for n in tenders:
        if n.get("buyer"):
            buyer(n["buyer"])["open_tenders"] += 1
        b = briefs.get(n["key"])
        where, (value, placeholder) = tender_where(n, homes), tender_value(n)
        out_tenders.append({
            "id": n["key"], "title": clean_title(n.get("title")), "notice_title": text(n.get("title"), 200), "buyer": n.get("buyer") or "", "buyer_id": ids.get(n.get("buyer")) or buyer_key(n.get("buyer") or ""),
            "buyer_kind": buyer_kind(n.get("buyer") or ""), "regions": where.pop("regions"), "trades": rank_trades(n, tender_trades(n)),
            "value": value, "deadline": n.get("deadline") or "", "published": (n.get("published") or "")[:10],
            "first_seen": (n.get("first_seen") or "")[:10], "url": n.get("url") or "", "method": n.get("procurement_method") or "",
            "description": text(n.get("description"), 1400), "sme": n.get("sme_suitable"), "lots": n.get("lots") or 0,
            "source": n.get("source") or "", "source_name": SOURCE_NAMES.get(n.get("source"), n.get("source") or ""),
            "brief": b or None,
        })
        out_tenders[-1].update(where)   # place_from, regions_listed, place_buyer: the app says where the place comes from
        if placeholder is not None:
            out_tenders[-1]["value_published"] = placeholder
        limit = tender_limit(n)
        if limit:
            out_tenders[-1]["reserved"] = limit   # batch P: the notice limits who may bid
        if read_whole(n):
            out_tenders[-1]["read_whole"] = True   # batch Q
        if n.get("deadline") and n.get("deadline_kind"):
            out_tenders[-1]["deadline_kind"] = n["deadline_kind"]   # "take_part": the date to ask to take part by
        shut = tender_not_open(n)
        if shut:
            out_tenders[-1]["not_open"] = shut
        if main_cpv(n):
            out_tenders[-1]["cpv"] = main_cpv(n)
        inner_t.append({**out_tenders[-1], "_cpvs": [str(c) for c in n.get("cpvs") or []]})
    print("bid briefs given to the other copy of a tender:", share_briefs(out_tenders))
    out_tenders.sort(key=lambda t: t["published"], reverse=True)

    def top(counter, most=6):
        return [[k, round(v, 2) if isinstance(v, float) else v] for k, v in counter.most_common(most)]

    out_buyers = [{**b, "total": round(b["total"], 2), "trades": top(b["trades"]), "trade_value": top(b["trade_value"]), "regions": top(b["regions"], 4),
                   "by_year": sorted([[y, round(v, 2)] for y, v in b["by_year"].items() if y]), **({"also": sorted(also[b["id"]])} if also.get(b["id"]) else {})} for b in buyers.values()]
    out_buyers.sort(key=lambda b: (b["awards"] + b["open_tenders"]), reverse=True)
    out_suppliers = [{**s, "total": round(s["total"], 2), "trades": top(s["trades"]), "regions": top(s["regions"], 4), "buyers": top(s["buyers"], 8)}
                     for s in suppliers_from(current)]
    out_suppliers.sort(key=lambda s: s["awards"], reverse=True)

    # ── cost series (Office for National Statistics, Open Government Licence) ──
    series = []
    report = {}
    try:
        with open(os.path.join(STATE, "indices", "_report.json"), encoding="utf-8") as fh:
            report = json.load(fh)
    except OSError:
        pass
    titles = {}
    for i, found in enumerate((report.get("series") or {}).get("OPI", {}).get("found") or []):
        titles[i] = re.sub(r"\s+", " ", found.get("title") or "")
    for path in sorted(glob.glob(os.path.join(STATE, "indices", "*.json"))):
        if os.path.basename(path).startswith("_"):
            continue
        with open(path, encoding="utf-8") as fh:
            d = json.load(fh)
        months = sorted((k, v) for k, v in (d.get("points") or {}).items() if re.fullmatch(r"\d{4}-\d{2}", k))
        if len(months) < 6:
            continue
        series.append({"id": d.get("id"), "title": d.get("title") or d.get("name") or d.get("id"), "base": d.get("base"), "source": d.get("source"),
                       "url": d.get("download_url"), "licence": d.get("licence"), "retrieved": d.get("retrieved"), "points": months[-60:]})

    sources = [["Find a Tender", "https://www.find-tender.service.gov.uk/"], ["Contracts Finder", "https://www.contractsfinder.service.gov.uk/"]]
    for src, site in (("pcs", "https://www.publiccontractsscotland.gov.uk/"), ("s2w", "https://www.sell2wales.gov.wales/")):
        if any(a.get("source") == src for a in awards) or any(n.get("source") == src for n in tenders):
            sources.append([SOURCE_NAMES[src], site])
    via_ocp = any(a.get("via") == "ocp" for a in awards)
    if via_ocp:  # the bulk load's own attribution (bidscaffold/bulk.py), and the registry it came from
        sources.append(["Open Contracting Partnership Data Registry", "https://data.open-contracting.org/"])
    meta = {"updated": updated, "trades": [[t.slug, t.name] for t in TRADES], "regions": REGION_NAMES,
            "counts": {"tenders": len(out_tenders), "awards": len(current), "awards_after_today": tidy.get("future_dated_left_out", 0), "buyers": len(out_buyers),
                       "suppliers": len(out_suppliers), "planning": len(planning)},
            "sources": sources, "licence": bulk.ATTRIBUTION if via_ocp else LICENCE}

    ingest_state = {}
    try:
        with open(os.path.join(STATE, "ingest.json"), encoding="utf-8") as fh:
            ingest_state = json.load(fh)
    except (OSError, ValueError):
        pass
    coverage = {src: complete_from(ingest_state, stream, today) for src, stream in STREAMS.items()}
    # when each service last answered (Public Contracts Scotland and Sell2Wales are read by their own modules and can
    # be down for days: Sell2Wales' API answered HTTP 500 on 19 Dec 2026); nothing stored is dropped meanwhile
    meta["source_status"] = {src: {"name": SOURCE_NAMES[src], "last_refreshed": (ingest_state.get(stream) or {}).get("last_ok"),
                                   "last_error_at": ((ingest_state.get(stream) or {}).get("last_error") or {}).get("at")}
                             for src, stream in (("pcs", "pcs:notices"), ("s2w", "s2w:notices"))}
    for name, data in [("tenders", out_tenders), ("buyers", out_buyers), ("suppliers", out_suppliers), ("series", series), ("meta", meta),
                       ("awards-summary", awards_summary(out_awards, today, abroad, REGION_NAMES, updated))]:
        write_json(name, data)
    publish_awards(out_awards, OUT, abroad, updated, today)   # batch G: app/data/awards/, not one 31 MB awards.json
    B = bid_module()
    tax = B.taxonomy(TRADES)
    print("bid cards given their reading's award criteria:", share_readings(inner_t, analysis_module().card_notes(os.path.join(STATE, "analysis"))))
    write_cards(*B.build(inner_t, inner, today, abroad, tax, coverage, updated))
    # batch L: the shared tender analysis (tools/analysis.py keeps it in state/analysis/), published for these notices only
    analysis_module().publish(os.path.join(STATE, "analysis"), OUT, [t["id"] for t in out_tenders], updated)
    try:   # how many tenders have a published summary: the app claims summaries only when this is above 0
        with open(os.path.join(OUT, "analysis", "index.json"), encoding="utf-8") as fh:
            meta["analysis_n"] = int(json.load(fh).get("n") or 0)
    except (OSError, ValueError):
        meta["analysis_n"] = 0
    write_json("meta", meta)


def main_cpv(n: dict) -> str:
    """The notice's main CPV code (the first one it lists), when it is an 8-digit code."""
    c = str((n.get("cpvs") or [""])[0] or "")[:8]
    return c if re.fullmatch(r"\d{8}", c) else ""


def cards_only(folder: str, today: str = "") -> None:
    """bid-cards.json for a folder that already holds tenders.json and awards.json (the app's test data). today defaults
    to the computer's UTC date; a test passes its own so the result never depends on when it runs."""
    from datetime import datetime, timezone
    with open(os.path.join(folder, "awards.json"), encoding="utf-8") as fh:
        awards = json.load(fh)
    with open(os.path.join(folder, "tenders.json"), encoding="utf-8") as fh:
        tenders = json.load(fh)
    meta = {}
    if os.path.exists(os.path.join(folder, "meta.json")):
        with open(os.path.join(folder, "meta.json"), encoding="utf-8") as fh:
            meta = json.load(fh)
    today = today or datetime.now(timezone.utc).strftime("%Y-%m-%d")
    B = bid_module()
    write_cards(*B.build(tenders, awards, today, abroad_rule(), service_taxonomy(), meta.get("coverage") or {}, meta.get("updated") or ""), folder)


def summary_only(folder: str, today: str = "") -> None:
    """awards-summary.json for a folder that already holds awards.json and meta.json (the app's test data). today defaults
    to the computer's UTC date; a test passes its own."""
    with open(os.path.join(folder, "awards.json"), encoding="utf-8") as fh:
        awards = json.load(fh)
    with open(os.path.join(folder, "meta.json"), encoding="utf-8") as fh:
        meta = json.load(fh)
    from datetime import datetime, timezone
    today = today or datetime.now(timezone.utc).strftime("%Y-%m-%d")
    write_json("awards-summary", awards_summary(awards, today, abroad_rule(), meta.get("regions") or [], meta.get("updated") or ""), folder)


def awards_only(folder: str) -> None:
    """folder/awards/ (the published award files) from folder/awards.json (the app's test data). folder/awards.json is kept."""
    with open(os.path.join(folder, "awards.json"), encoding="utf-8") as fh:
        awards = json.load(fh)
    keep = os.path.join(folder, "awards.json.keep")
    os.replace(os.path.join(folder, "awards.json"), keep)
    try:
        publish_awards(awards, folder, abroad_rule())
    finally:
        os.replace(keep, os.path.join(folder, "awards.json"))


if __name__ == "__main__":
    if sys.argv[1:2] == ["--awards"]:
        awards_only(sys.argv[2])
    elif sys.argv[1:2] == ["--summary"]:
        summary_only(sys.argv[2], sys.argv[4] if sys.argv[3:4] == ["--today"] else "")
    elif sys.argv[1:2] == ["--backtest"]:
        main(sys.argv[2])
    elif sys.argv[1:2] == ["--cards"]:
        cards_only(sys.argv[2], sys.argv[4] if sys.argv[3:4] == ["--today"] else "")
    else:
        main()
