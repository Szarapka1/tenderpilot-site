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
  text/NN.json (TEXT_FILES of them, by a hash of the award id) with each award's description, procedure and per-award
  facts, fetched only for an award's own page (or an Ask question that searches award text). read_awards() puts the rows
  back together exactly as awards.json had them.
"""
from __future__ import annotations

import collections
import glob
import gzip
import json
import os
import re
import sys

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
TEXT_FILES = 64            # text/00.json .. text/63.json
LIST_FROM_YEAR = "2025"    # a list file per year from this one; earlier (and undated) awards are in older.json
TEXT_KEYS = ["description", "method", "source", "source_name", "cpv", "value_published"] + list(AWARD_FACTS) + ["criteria"]


def load(pattern: str) -> list[dict]:
    rows: list[dict] = []
    for path in sorted(glob.glob(os.path.join(STATE, "notices", pattern))):
        with gzip.open(path, "rt", encoding="utf-8") as fh:
            data = json.load(fh)
        rows.extend(data if isinstance(data, list) else data.get("notices") or list(data.values()))
    return [r for r in rows if isinstance(r, dict) and not r.get("sample")]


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
    named = [r for r in regions if r != "UK-wide"]   # a UK-wide award is in every region (BS.inRegion)

    def cells(a):
        rs = named if "UK-wide" in (a.get("regions") or []) else [r for r in a.get("regions") or [] if r != "UK-wide"]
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
def text_file(award_id: str, files: int = TEXT_FILES) -> str:
    """Which text/NN.json holds an award's text: FNV-1a (32 bit) of the id's UTF-16 code units, as BS.textFile in
    app/js/data.js, so the app finds the file from the id alone. The file is the hash's top bits (scaled to files): its
    low bits depend only on the low bits of each character, and ids are mostly hex digits, so they bunch up."""
    h = 0x811C9DC5
    b = str(award_id).encode("utf-16-le")
    for i in range(0, len(b), 2):
        h ^= b[i] | (b[i + 1] << 8)
        h = (h * 0x01000193) & 0xFFFFFFFF
    return "%02d" % ((h * files) >> 32)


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
    texts: dict[str, dict] = {"%02d" % i: {} for i in range(TEXT_FILES)}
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
                texts[text_file(a["id"])][a["id"]] = t
        with open(os.path.join(folder, name + ".json"), "w", encoding="utf-8") as fh:
            json.dump(dict(tables, v=1, rows=out_rows), fh, ensure_ascii=False, separators=(",", ":"))
        files.append({"name": name, "n": len(out_rows), "bytes": os.path.getsize(os.path.join(folder, name + ".json"))})
    for k, t in texts.items():
        with open(os.path.join(folder, "text", k + ".json"), "w", encoding="utf-8") as fh:
            json.dump({"v": 1, "keys": TEXT_KEYS, "rows": t}, fh, ensure_ascii=False, separators=(",", ":"))
    index = {"v": 1, "updated": updated, "today": today, "n": len(rows), "files": files, "text_files": TEXT_FILES,
             "text_keys": TEXT_KEYS, "about": "Published award notices. One list file per year (older: before " + LIST_FROM_YEAR +
             "); each award's description, procedure and facts are in text/NN.json (NN from the award id)."}
    with open(os.path.join(folder, "index.json"), "w", encoding="utf-8") as fh:
        json.dump(index, fh, ensure_ascii=False, separators=(",", ":"))
    size = sum(f["bytes"] for f in files) // 1024
    tsize = sum(os.path.getsize(os.path.join(folder, "text", f)) for f in os.listdir(os.path.join(folder, "text"))) // 1024
    print(f"awards/: {len(rows)} awards in {len(files)} list files, {size} KB; text/: {TEXT_FILES} files, {tsize} KB")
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
    from bidscaffold import awards as awards_mod, bulk, ingest
    from bidscaffold.normalize import SOURCE_NAMES
    abroad = abroad_rule()
    os.makedirs(OUT, exist_ok=True)
    tenders = [n for n in load("tenders.json.gz") if n.get("stage") == "tender"]
    planning = load("planning.json.gz")
    awards = ingest.dedupe_awards([n for n in load("awards-*.json.gz") if n.get("stage") == "award"])
    with open(os.path.join(STATE, "status.json"), encoding="utf-8") as fh:
        status = json.load(fh)
    updated = status.get("run_at") or status.get("at") or ""
    today = updated[:10]

    briefs: dict = {}
    for path in sorted(glob.glob(os.path.join(SERVICE, "briefings", "*.json"))):
        with open(path, encoding="utf-8") as fh:
            briefs.update(json.load(fh).get("briefs") or {})

    # ── awards ──
    # batch G: a value too small to be a contract total is not a value at all, for the outlier caps too
    caps = awards_mod.outlier_caps([dict(a, award_value=award_value(a)[0]) for a in awards])
    out_awards, inner = [], []   # inner: the same rows plus the stored CPV list and lot count, for the bid suggester only
    for a in awards:
        suppliers = [s.get("name") for s in (a.get("suppliers") or []) if s.get("name")]
        value, small = award_value(a)
        row = {
            "id": a["key"], "title": clean_title(a.get("title")), "buyer": a.get("buyer") or "", "buyer_id": slug(a.get("buyer") or ""),
            "regions": regions_of(a), "trades": a.get("trades") or [], "value": value,
            # A framework's ceiling, or a value far outside the rest, is shown but never added up or averaged.
            "counted": bool(value) and not awards_mod.is_framework(a) and not awards_mod.value_excluded(a, caps),
            "framework": awards_mod.is_framework(a),
            "date": (a.get("date_signed") or a.get("published") or "")[:10], "suppliers": suppliers,
            "supplier_ids": [slug(s) for s in suppliers], "url": a.get("url") or "", "method": a.get("procurement_method") or "",
            "description": text(a.get("description"), 400), "source": a.get("source") or "",
            "source_name": SOURCE_NAMES.get(a.get("source"), a.get("source") or ""),
        }
        if main_cpv(a):
            row["cpv"] = main_cpv(a)
        if small is not None:
            row["value_published"] = small   # batch G: published, but too small to be a contract total
        if a.get("currency") and value:
            row["currency"] = a["currency"]
        for name, field in AWARD_FACTS.items():
            if a.get(field) not in (None, ""):
                row[name] = a[field]
        if a.get("criteria"):
            row["criteria"] = [[c.get("type"), c.get("weight")] for c in a["criteria"]]
        out_awards.append(row)
        inner.append({**row, "_cpvs": [str(c) for c in a.get("cpvs") or []], "_lots": a.get("lots") or 0})
    out_awards.sort(key=lambda a: a["date"], reverse=True)
    if backtest_to:
        B = bid_module()
        result = B.backtest(inner, today, abroad, B.taxonomy(TRADES))
        with open(backtest_to, "w", encoding="utf-8") as fh:
            json.dump(result, fh, indent=1)
        print(json.dumps({k: v for k, v in result.items() if k != "grid_tune_half"}, indent=1))
        return
    # dated after today: not awarded yet, so in no total (the app leaves them out of every list by the visitor's date)
    future = [a for a in out_awards if a["date"] > today]
    current = [a for a in out_awards if a["date"] <= today]

    # ── buyers and suppliers, from the awards and the open tenders ──
    buyers: dict[str, dict] = {}
    suppliers: dict[str, dict] = {}

    def buyer(name: str) -> dict:
        return buyers.setdefault(slug(name), {"id": slug(name), "name": name, "kind": buyer_kind(name), "awards": 0, "total": 0.0, "counted": 0,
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
        for name, sid in zip(a["suppliers"], a["supplier_ids"]):
            s = suppliers.setdefault(sid, {"id": sid, "name": name, "awards": 0, "total": 0.0, "counted": 0, "first": a["date"], "last": a["date"],
                                           "trades": collections.Counter(), "regions": collections.Counter(), "buyers": collections.Counter()})
            s["awards"] += 1
            s["first"] = min(s["first"], a["date"]) if a["date"] else s["first"]
            s["last"] = max(s["last"], a["date"])
            if a["counted"]:
                # An award shared by several suppliers does not say who got what: its value is counted for none of them.
                if len(a["suppliers"]) == 1:
                    s["total"] += a["value"]
                    s["counted"] += 1
            for t in a["trades"]:
                s["trades"][t] += 1
            for r in a["regions"]:
                s["regions"][r] += 1
            s["buyers"][a["buyer"]] += 1

    # ── tenders ──
    out_tenders, inner_t = [], []
    for n in tenders:
        if n.get("buyer"):
            buyer(n["buyer"])["open_tenders"] += 1
        b = briefs.get(n["key"])
        out_tenders.append({
            "id": n["key"], "title": clean_title(n.get("title")), "notice_title": text(n.get("title"), 200), "buyer": n.get("buyer") or "", "buyer_id": slug(n.get("buyer") or ""),
            "buyer_kind": buyer_kind(n.get("buyer") or ""), "regions": regions_of(n), "trades": n.get("trades") or [],
            "value": n.get("value") or None, "deadline": n.get("deadline") or "", "published": (n.get("published") or "")[:10],
            "first_seen": (n.get("first_seen") or "")[:10], "url": n.get("url") or "", "method": n.get("procurement_method") or "",
            "description": text(n.get("description"), 1400), "sme": n.get("sme_suitable"), "lots": n.get("lots") or 0,
            "source": n.get("source") or "", "source_name": SOURCE_NAMES.get(n.get("source"), n.get("source") or ""),
            "brief": b or None,
        })
        if main_cpv(n):
            out_tenders[-1]["cpv"] = main_cpv(n)
        inner_t.append({**out_tenders[-1], "_cpvs": [str(c) for c in n.get("cpvs") or []]})
    out_tenders.sort(key=lambda t: t["published"], reverse=True)

    def top(counter, most=6):
        return [[k, round(v, 2) if isinstance(v, float) else v] for k, v in counter.most_common(most)]

    out_buyers = [{**b, "total": round(b["total"], 2), "trades": top(b["trades"]), "trade_value": top(b["trade_value"]), "regions": top(b["regions"], 4),
                   "by_year": sorted([[y, round(v, 2)] for y, v in b["by_year"].items() if y])} for b in buyers.values()]
    out_buyers.sort(key=lambda b: (b["awards"] + b["open_tenders"]), reverse=True)
    out_suppliers = [{**s, "total": round(s["total"], 2), "trades": top(s["trades"]), "regions": top(s["regions"], 4), "buyers": top(s["buyers"], 8)}
                     for s in suppliers.values()]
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
            "counts": {"tenders": len(out_tenders), "awards": len(current), "awards_after_today": len(future), "buyers": len(out_buyers),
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
    write_cards(*B.build(inner_t, inner, today, abroad, tax, coverage, updated))
    # batch L: the shared tender analysis (tools/analysis.py keeps it in state/analysis/), published for these notices only
    analysis_module().publish(os.path.join(STATE, "analysis"), OUT, [t["id"] for t in out_tenders], updated)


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
