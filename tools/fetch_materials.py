"""Fetches the government's monthly building materials price indices and writes app/data/materials.json.

    python tools/fetch_materials.py            fetch the latest release, then write
    python tools/fetch_materials.py --cached   use the file already in raw/dbt/tables.xlsx

Source: "Building materials and components statistics", the Department for Business and Trade's monthly
bulletin (Open Government Licence v3.0). Table 1a: construction material price indices by type of work.
Table 2: producer price indices of single materials. Every figure is as published. A value the bulletin
withholds as confidential ("[c]") is kept as missing, and a provisional month ("[p]") is marked so.
"""
from __future__ import annotations

import json
import os
import re
import sys
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.environ.get("SERVICE_DIR") or os.path.join(ROOT, "service"))
from bidscaffold import history  # noqa: E402  (its xlsx reader, standard library only)

COLLECTION = "https://www.gov.uk/api/content/government/collections/building-materials-and-components-monthly-statistics-2012"
RAW = os.path.join(ROOT, "raw", "dbt", "tables.xlsx")
OUT = os.path.join(ROOT, "app", "data", "materials.json")
AGENT = {"User-Agent": "bidly-data-job"}
MONTHS = {m: i for i, m in enumerate(["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], 1)}


def get(url: str) -> bytes:
    with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=60) as r:
        return r.read()


FULL_MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"]


def edition(doc: dict) -> str:
    """The month a bulletin is the edition of, from its title ("...: November 2026") or its address: "2026-11"; "" when neither says."""
    for text in (str(doc.get("title") or ""), str(doc.get("base_path") or "").replace("-", " ")):
        got = re.findall(r"\b(" + "|".join(FULL_MONTHS) + r")\s+(20\d\d)\b", text.lower())
        if got:
            return f"{got[-1][1]}-{FULL_MONTHS.index(got[-1][0]) + 1:02d}"
    return ""


def newest(docs: list) -> dict:
    """The newest edition. Not the one GOV.UK touched last: on 23 Dec 2026 it touched the March 2025 page again, and the app went back from
    October 2026 figures to January 2025 ones. The date only settles two pages of one edition."""
    named = [d for d in docs if edition(d)]
    if not named:
        raise RuntimeError("no document of the collection names its month; nothing written")
    return max(named, key=lambda d: (edition(d), d.get("public_updated_at") or ""))


def last_month(out: dict) -> str:
    return max((p[0] for w in out.get("work") or [] for p in w.get("points") or []), default="")


def latest_release() -> dict:
    doc = newest(json.loads(get(COLLECTION))["links"]["documents"])
    page = json.loads(get("https://www.gov.uk/api/content" + doc["base_path"]))
    tables = [a for a in page["details"]["attachments"] if "tables" in a.get("title", "").lower() and str(a.get("url", "")).endswith(".xlsx")
              and "charts" not in a.get("title", "").lower()]
    if not tables:
        raise RuntimeError("the latest release has no tables file")
    return {"title": page["title"], "page": "https://www.gov.uk" + doc["base_path"], "file": tables[0]["url"], "published": doc.get("public_updated_at", "")[:10]}


def month(label) -> tuple[str, bool]:
    """'Oct 2025', 'October [p]' with a year alongside -> ('2025-10', provisional)."""
    s = str(label)
    m = re.match(r"\s*([A-Za-z]{3})[a-z]*\s+(\d{4})", s)
    return (f"{m.group(2)}-{MONTHS[m.group(1).lower()]:02d}" if m and m.group(1).lower() in MONTHS else "", "[p]" in s)


def number(v):
    return round(v, 1) if isinstance(v, float) else None


def parse(data: bytes) -> dict:
    book = history.read_xlsx(data)
    # Table 1a: Year | Month | New Housing | Other New Work | Repair and Maintenance | All Work
    rows = book["1a"]
    head = next(r for r in sorted(rows) if rows[r].get(1) == "Year")
    names = {c: str(v).strip() for c, v in rows[head].items() if c > 2}
    work = {n: [] for n in names.values()}
    for r in sorted(rows):
        if r <= head or not isinstance(rows[r].get(1), float):
            continue
        ym, prov = month(f"{rows[r].get(2)} {int(rows[r][1])}".replace(" [p]", "") + (" [p]" if "[p]" in str(rows[r].get(2)) else ""))
        if not ym:
            continue
        for c, n in names.items():
            if number(rows[r].get(c)) is not None:
                work[n].append([ym, number(rows[r][c]), prov])
    base = next((str(rows[r][1]) for r in sorted(rows) if r < head and "Base year" in str(rows[r].get(1))), "")
    # Table 2: Category | Index | Code | Rating | one column per month
    rows = book["2"]
    head = next(r for r in sorted(rows) if rows[r].get(1) == "Category")
    cols = {c: month(v) for c, v in rows[head].items() if c > 4}
    items = []
    for r in sorted(rows):
        if r <= head or not rows[r].get(2):
            continue
        pts = [[cols[c][0], number(rows[r].get(c)), cols[c][1]] for c in sorted(cols) if cols[c][0]]
        pts = [p for p in pts if p[1] is not None]
        items.append({"category": str(rows[r].get(1, "")).strip(), "name": str(rows[r][2]).strip(), "code": str(rows[r].get(3, "")).strip(),
                      "rating": str(rows[r].get(4, "")).strip(), "points": pts})
    return {"work": [{"name": n, "points": p} for n, p in work.items()], "items": items, "base": base}


def main() -> None:
    cached = "--cached" in sys.argv
    meta = {"title": "Building materials and components statistics", "page": "https://www.gov.uk/government/collections/building-materials-and-components-monthly-statistics-2012", "file": "", "published": ""}
    if not cached:
        meta = latest_release()
        os.makedirs(os.path.dirname(RAW), exist_ok=True)
        with open(RAW, "wb") as fh:
            fh.write(get(meta["file"]))
        with open(RAW + ".json", "w", encoding="utf-8") as fh:
            json.dump(meta, fh)
    elif os.path.exists(RAW + ".json"):
        with open(RAW + ".json", encoding="utf-8") as fh:
            meta = json.load(fh)
    with open(RAW, "rb") as fh:
        out = parse(fh.read())
    if len(out["work"]) < 3 or len(out["items"]) < 10:
        raise RuntimeError("the tables did not read as expected; nothing written")
    try:   # never step back: older figures than those already kept are a wrong file
        with open(OUT, encoding="utf-8") as fh:
            had = last_month(json.load(fh))
    except (OSError, ValueError):
        had = ""
    if last_month(out) < had:
        raise RuntimeError(f"the file read ends at {last_month(out)}, the figures kept end at {had}; nothing written")
    out.update(source="Department for Business and Trade, Monthly Statistics of Building Materials and Components", licence="Open Government Licence v3.0",
               release=meta["title"], url=meta["page"], published=meta["published"],
               note="Indices, not prices in pounds. Weighted averages of producer price indices; electrical and mechanical materials are not included.")
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(",", ":"))
    last = out["work"][-1]["points"][-1]
    print(f"materials.json: {len(out['work'])} work types, {len(out['items'])} materials, latest {last[0]}{' (provisional)' if last[2] else ''}, release {meta['published']}")
    for cat in sorted({i['category'] for i in out['items']}):
        print("  ", cat, "-", len([i for i in out['items'] if i['category'] == cat]))


if __name__ == "__main__":
    main()
