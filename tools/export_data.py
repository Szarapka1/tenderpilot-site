"""Turns the service's own store (state/notices, state/indices, briefings) into the JSON the app reads.

    python tools/export_data.py            writes app/data/*.json

Nothing is invented here: every figure is a field of a published notice, or a sum or count of such
fields. A value that a notice does not give stays null, and the app says so.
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
sys.path.insert(0, SERVICE)
from bidscaffold.trades import TRADES  # noqa: E402
from bidscaffold.regions import REGION_NAMES  # noqa: E402
from bidscaffold import awards as awards_mod  # noqa: E402

STATE = os.path.join(ROOT, "state")
OUT = os.path.join(ROOT, "app", "data")
TRADE_NAMES = {t.slug: t.name for t in TRADES}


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


def main() -> None:
    os.makedirs(OUT, exist_ok=True)
    tenders = [n for n in load("tenders.json.gz") if n.get("stage") == "tender"]
    planning = load("planning.json.gz")
    awards = [n for n in load("awards-*.json.gz") if n.get("stage") == "award"]

    briefs: dict = {}
    for path in sorted(glob.glob(os.path.join(SERVICE, "briefings", "*.json"))):
        with open(path, encoding="utf-8") as fh:
            briefs.update(json.load(fh).get("briefs") or {})

    # ── awards ──
    caps = awards_mod.outlier_caps(awards)
    out_awards = []
    for a in awards:
        suppliers = [s.get("name") for s in (a.get("suppliers") or []) if s.get("name")]
        value = a.get("award_value") if a.get("award_value") else None
        out_awards.append({
            "id": a["key"], "title": clean_title(a.get("title")), "buyer": a.get("buyer") or "", "buyer_id": slug(a.get("buyer") or ""),
            "regions": regions_of(a), "trades": a.get("trades") or [], "value": value,
            # A framework's ceiling, or a value far outside the rest, is shown but never added up or averaged.
            "counted": bool(value) and not awards_mod.is_framework(a) and not awards_mod.value_excluded(a, caps),
            "framework": awards_mod.is_framework(a),
            "date": (a.get("date_signed") or a.get("published") or "")[:10], "suppliers": suppliers,
            "supplier_ids": [slug(s) for s in suppliers], "url": a.get("url") or "", "method": a.get("procurement_method") or "",
            "description": text(a.get("description"), 400), "source": a.get("source") or "",
        })
    out_awards.sort(key=lambda a: a["date"], reverse=True)

    # ── buyers and suppliers, from the awards and the open tenders ──
    buyers: dict[str, dict] = {}
    suppliers: dict[str, dict] = {}

    def buyer(name: str) -> dict:
        return buyers.setdefault(slug(name), {"id": slug(name), "name": name, "kind": buyer_kind(name), "awards": 0, "total": 0.0, "counted": 0,
                                              "open_tenders": 0, "trades": collections.Counter(), "trade_value": collections.Counter(),
                                              "regions": collections.Counter(), "by_year": collections.Counter()})

    for a in out_awards:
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
    out_tenders = []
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
            "source": n.get("source") or "", "brief": b or None,
        })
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

    with open(os.path.join(STATE, "status.json"), encoding="utf-8") as fh:
        status = json.load(fh)
    meta = {"updated": status.get("run_at") or status.get("at") or "", "trades": [[t.slug, t.name] for t in TRADES], "regions": REGION_NAMES,
            "counts": {"tenders": len(out_tenders), "awards": len(out_awards), "buyers": len(out_buyers), "suppliers": len(out_suppliers), "planning": len(planning)},
            "sources": [["Find a Tender", "https://www.find-tender.service.gov.uk/"], ["Contracts Finder", "https://www.contractsfinder.service.gov.uk/"]],
            "licence": "Contains public sector information licensed under the Open Government Licence v3.0."}

    for name, data in [("tenders", out_tenders), ("awards", out_awards), ("buyers", out_buyers), ("suppliers", out_suppliers), ("series", series), ("meta", meta)]:
        with open(os.path.join(OUT, f"{name}.json"), "w", encoding="utf-8") as fh:
            json.dump(data, fh, ensure_ascii=False, separators=(",", ":"))
        print(f"{name}.json: {len(data)} entries, {os.path.getsize(os.path.join(OUT, name + '.json')) // 1024} KB")


if __name__ == "__main__":
    main()
