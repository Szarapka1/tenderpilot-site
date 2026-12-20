"""Fetches official earnings for construction trades and writes app/data/labour.json.

    python tools/fetch_labour.py            fetch the latest edition, then write
    python tools/fetch_labour.py --cached   use raw/ashe/table14.zip

Source: Office for National Statistics, Annual Survey of Hours and Earnings (ASHE), Table 14: earnings by
occupation (four-digit SOC 2020). Table 14.6a, hourly pay excluding overtime, full-time employees
(Open Government Licence v3.0).

What this is, and is not: these are gross hourly earnings of EMPLOYEES. They are not the day rates a firm
charges or a self-employed tradesperson quotes, which also carry overheads, travel, tools and profit.
The app says so wherever it shows them. A figure ONS withholds as unreliable is kept as missing.

Release date: the edition's own metadata is wrong for "2026 provisional" (it says 2025-10-22T23:00Z, a year early).
The dataset's landing page gives the latest edition's real release (2026-10-21T23:00Z, which is 22 Oct 2026 in the
UK, the day ONS published ASHE 2026 provisional). release_date() takes that, as a UK calendar day, and never a date
from before the edition's own year.
"""
from __future__ import annotations

import io
import json
import os
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from datetime import datetime
from zoneinfo import ZoneInfo

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGE = "https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/earningsandworkinghours/datasets/occupation4digitsoc2010ashetable14"
RAW = os.path.join(ROOT, "raw", "ashe", "table14.zip")
OUT = os.path.join(ROOT, "app", "data", "labour.json")
AGENT = {"User-Agent": "bidly-data-job"}
NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main", "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships"}

# Trades are picked by the words ONS itself uses for the occupation; the code and name shown are the file's own.
WANT = [
    ("scaffolding", r"^scaffolders"), ("roofing", r"^roofers"), ("bricklaying", r"^bricklayers"), ("electrical", r"^electricians and electrical fitters"),
    ("mechanical", r"^plumbers"), ("joinery", r"^carpenters and joiners"), ("plastering", r"^plasterers"), ("painting", r"^painters and decorators"),
    ("flooring", r"^floorers"), ("glazing", r"^glaziers"), ("groundworks", r"^groundworkers"), ("civils", r"^road construction operatives"),
    ("building", r"^construction and building trades n\.e\.c"), ("", r"^steel erectors"), ("", r"^stonemasons"), ("", r"^construction and building trades supervisors"),
    ("", r"^construction operatives n\.e\.c"), ("", r"^elementary construction occupations n\.e\.c"), ("", r"^all employees$"),
]


def get(url: str) -> bytes:
    with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=120) as r:
        return r.read()


def col(ref: str) -> int:
    n = 0
    for ch in re.match(r"[A-Z]+", ref).group(0):
        n = n * 26 + ord(ch) - 64
    return n


def sheet(data: bytes, name: str) -> dict:
    """{row: {col: text or number}} for one sheet. Reads shared and inline strings."""
    z = zipfile.ZipFile(io.BytesIO(data))
    shared = []
    if "xl/sharedStrings.xml" in z.namelist():
        for si in ET.fromstring(z.read("xl/sharedStrings.xml")).findall("m:si", NS):
            shared.append("".join(t.text or "" for t in si.iter("{%s}t" % NS["m"])))
    rels = {r.get("Id"): r.get("Target") for r in ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))}
    for sh in ET.fromstring(z.read("xl/workbook.xml")).find("m:sheets", NS):
        if sh.get("name") != name:
            continue
        path = "xl/" + rels[sh.get("{%s}id" % NS["r"])].lstrip("/").replace("xl/", "")
        rows: dict = {}
        for c in ET.fromstring(z.read(path)).iter("{%s}c" % NS["m"]):
            kind, v = c.get("t"), c.find("m:v", NS)
            if kind == "inlineStr":
                val = "".join(t.text or "" for t in c.iter("{%s}t" % NS["m"]))
            elif v is None or v.text is None:
                continue
            elif kind == "s":
                val = shared[int(v.text)]
            else:
                try:
                    val = float(v.text)
                except ValueError:
                    val = v.text
            rows.setdefault(int(re.search(r"\d+", c.get("r")).group(0)), {})[col(c.get("r"))] = val
        return rows
    raise RuntimeError(f"sheet {name!r} not found")


def uk_day(stamp) -> str:
    """'2026-10-21T23:00:00.000Z' -> '2026-10-22' (the day it was in the UK)."""
    try:
        return datetime.fromisoformat(str(stamp).replace("Z", "+00:00")).astimezone(ZoneInfo("Europe/London")).strftime("%Y-%m-%d")
    except ValueError:
        return ""


def release_date(landing: dict, info: dict) -> str:
    """When the downloaded edition was released: the landing page's releaseDate (it describes the latest edition,
    which is the one downloaded), else the edition's own; never a day before the edition's year."""
    year = (re.search(r"(20\d\d)", (info.get("description") or {}).get("edition", "")) or [None, ""])[1]
    for stamp in ((landing.get("description") or {}).get("releaseDate"), (info.get("description") or {}).get("releaseDate")):
        day = uk_day(stamp) if stamp else ""
        if day and day[:4] >= year:
            return day
    return ""


def num(v):
    return round(v, 2) if isinstance(v, float) else None


def main() -> None:
    meta = {}
    if "--cached" not in sys.argv:
        landing = json.loads(get(PAGE + "/data"))
        edition = landing["datasets"][0]["uri"]
        info = json.loads(get("https://www.ons.gov.uk" + edition + "/data"))
        name = info["downloads"][0]["file"]
        os.makedirs(os.path.dirname(RAW), exist_ok=True)
        with open(RAW, "wb") as fh:
            fh.write(get("https://www.ons.gov.uk/file?uri=" + edition + "/" + name))
        meta = {"edition": info["description"].get("edition", ""), "released": release_date(landing, info), "page": PAGE}
        with open(RAW + ".json", "w", encoding="utf-8") as fh:
            json.dump(meta, fh)
    else:
        with open(RAW + ".json", encoding="utf-8") as fh:
            meta = json.load(fh)
    z = zipfile.ZipFile(RAW)
    member = next(n for n in z.namelist() if re.search(r"14\.6a\b", n))
    rows = sheet(z.read(member), "Full-Time")
    head = next(r for r in sorted(rows) if any(isinstance(v, float) and v == 25.0 for v in rows[r].values()))
    pct = {int(v): c for c, v in rows[head].items() if isinstance(v, float)}
    title = next((str(rows[r][1]) for r in sorted(rows) if r < head and isinstance(rows[r].get(1), str)), "")
    out, seen = [], set()
    for r in sorted(rows):
        desc = rows[r].get(1)
        if r <= head or not isinstance(desc, str):
            continue
        d = desc.strip()
        for trade, pattern in WANT:
            if re.search(pattern, d, re.I) and d.lower() not in seen:
                seen.add(d.lower())
                code = rows[r].get(2)
                out.append({"trade": trade, "name": d, "code": str(int(code)) if isinstance(code, float) else re.sub(r"\D", "", str(code or "")),
                            "jobs_thousand": num(rows[r].get(3)), "median": num(rows[r].get(4)), "change_pct": num(rows[r].get(5)), "mean": num(rows[r].get(6)),
                            "p25": num(rows[r].get(pct.get(25))), "p75": num(rows[r].get(pct.get(75)))})
    with_median = [o for o in out if o["median"] is not None]
    if len(with_median) < 8:
        raise RuntimeError(f"only {len(with_median)} trades read; the table layout may have changed; nothing written")
    data = {"rows": out, "table": title, "file": member, "edition": meta.get("edition", ""), "released": meta.get("released", ""), "url": meta.get("page", PAGE),
            "source": "Office for National Statistics, Annual Survey of Hours and Earnings, Table 14.6a", "licence": "Open Government Licence v3.0",
            "what": "Gross hourly pay excluding overtime, full-time employees, UK. Median is the middle employee; the range is the middle half.",
            "not": "These are employees' earnings, not the day rates a firm or a self-employed tradesperson charges."}
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, separators=(",", ":"))
    print(f"labour.json: {len(out)} occupations ({len(with_median)} with a median), edition {data['edition']!r}")
    print("  table:", title[:110])
    for o in out:
        print(f"  {o['code']:>5} {o['name'][:52]:52} median {o['median']} mid-half {o['p25']}-{o['p75']} jobs {o['jobs_thousand']}k")


if __name__ == "__main__":
    main()
