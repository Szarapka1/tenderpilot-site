"""Puts the finished site together: the Bidly app, plus the few pages the emails link to.

    python tools/assemble.py --service-site DIR --out DIR

The service's own generator still makes the pages that sign-up emails point at (/confirm/, /unsubscribe/) and
their styles. Those are kept, and so is relay/ (code.txt, loader.txt): the sign-up relay in Google Apps Script loads its
code from relay/code.txt, so the relay's own emails and pages change with the service (no secret is in it). Everything else on the site is the Bidly app, copied as it is, including the app's own
404.html (GitHub Pages' page for a missing address, which keeps ?query and #/screen: this script never writes one).
Stops with an error, writing nothing usable, if the app or its data is missing, so a broken build is never published.
The files the app needs are read from app/index.html itself (every local stylesheet and script it loads), so a renamed
or added file is checked without editing this list.
Batch G: the awards are published as data/awards/ (index.json, the list files it names, text/NN.json), never as the
one 31 MB data/awards.json; a site that still has data/awards.json, or misses a file the index names, is not published.
"""
import argparse, json, os, re, shutil, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KEEP = ["confirm", "unsubscribe", "assets", "favicon.svg", "status.json", "relay"]  # status.json: the health check; relay/: the relay's code
NEEDED = ["index.html", "404.html", "config.json", "data/meta.json", "data/tenders.json", "data/awards/index.json", "data/awards-summary.json", "data/bid-cards.json", "data/buyers.json",
          "data/suppliers.json", "data/series.json", "data/materials.json", "data/labour.json", "data/regions.json"]


def loaded_by(index_html: str) -> list:
    """Every local file index.html loads (<link href> and <script src>), without its ?v= version."""
    found = re.findall(r'<(?:link[^>]*\shref|script[^>]*\ssrc)="([^"]+)"', index_html)
    return sorted({u.split("?")[0] for u in found if not re.match(r"^(?:[a-z]+:)?//", u, re.I) and not u.startswith("#")})


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--service-site", default=""); ap.add_argument("--out", required=True)
    a = ap.parse_args()
    app = os.path.join(ROOT, "app")
    if os.path.exists(a.out):
        shutil.rmtree(a.out)
    shutil.copytree(app, a.out, ignore=shutil.ignore_patterns("tests", "CNAME"))
    kept = []
    for name in KEEP:
        src = os.path.join(a.service_site, name) if a.service_site else ""
        dst = os.path.join(a.out, name)
        if src and os.path.exists(src):
            if os.path.exists(dst):
                sys.exit(f"not publishing: the service's {name} would overwrite the app's own {name}")
            shutil.copytree(src, dst) if os.path.isdir(src) else shutil.copy2(src, dst)
            kept.append(name)
    open(os.path.join(a.out, ".nojekyll"), "w").close()
    index = os.path.join(a.out, "index.html")
    needed = NEEDED + (loaded_by(open(index, encoding="utf-8").read()) if os.path.isfile(index) else [])
    idx = os.path.join(a.out, "data", "awards", "index.json")
    if os.path.isfile(idx):
        with open(idx, encoding="utf-8") as fh:
            ai = json.load(fh)
        needed += ["data/awards/" + f["name"] + ".json" for f in ai.get("files") or []] + ["data/awards/text/%02d.json" % i for i in range(ai.get("text_files") or 0)]
    if os.path.exists(os.path.join(a.out, "data", "awards.json")):
        sys.exit("not publishing: data/awards.json is the old full award file (batch G publishes data/awards/ instead)")
    missing = [n for n in needed if not os.path.isfile(os.path.join(a.out, n)) or os.path.getsize(os.path.join(a.out, n)) < (2 if n.startswith("data/awards/text/") else 20)]
    if missing:
        sys.exit("not publishing: missing " + ", ".join(missing))
    with open(os.path.join(a.out, "data", "tenders.json"), encoding="utf-8") as fh:
        n = len(json.load(fh))
    if n < 1:
        sys.exit("not publishing: no tenders in the data")
    size = sum(os.path.getsize(os.path.join(d, f)) for d, _, fs in os.walk(a.out) for f in fs)
    print(f"site assembled: {n} tenders, {len(needed)} files checked, {size // 1024} KB, kept from the service: {', '.join(kept) or 'nothing'}")


if __name__ == "__main__":
    main()
