"""Puts the finished site together: the Bidly app, plus the few pages the emails link to.

    python tools/assemble.py --service-site DIR --out DIR

The service's own generator still makes the pages that sign-up emails point at (/confirm/, /unsubscribe/) and
their styles. Those are kept. Everything else on the site is the Bidly app. Stops with an error, writing
nothing usable, if the app or its data is missing, so a broken build is never published.
"""
import argparse, json, os, shutil, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KEEP = ["confirm", "unsubscribe", "assets", "favicon.svg", "status.json"]  # status.json is what the health check reads
NEEDED = ["index.html", "config.json", "css/base.css", "css/tokens.css", "css/tools.css", "js/core.js", "js/account.js", "data/meta.json", "data/tenders.json",
          "data/awards.json", "data/buyers.json", "data/suppliers.json", "data/series.json", "data/materials.json", "data/labour.json", "data/regions.json"]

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
        if src and os.path.exists(src):
            dst = os.path.join(a.out, name)
            shutil.copytree(src, dst) if os.path.isdir(src) else shutil.copy2(src, dst)
            kept.append(name)
    with open(os.path.join(a.out, "404.html"), "w", encoding="utf-8") as fh:
        fh.write('<!doctype html><meta charset="utf-8"><title>Bidly</title><meta name="robots" content="noindex"><p>That page has moved. <a href="./">Go to Bidly</a>.</p>'
                 '<script>var p=location.pathname.split("/");location.replace((location.hostname.indexOf("github.io")>0?"/"+p[1]+"/":"/"))</script>')
    open(os.path.join(a.out, ".nojekyll"), "w").close()
    missing = [n for n in NEEDED if not os.path.isfile(os.path.join(a.out, n)) or os.path.getsize(os.path.join(a.out, n)) < 20]
    if missing:
        sys.exit("not publishing: missing " + ", ".join(missing))
    with open(os.path.join(a.out, "data", "tenders.json"), encoding="utf-8") as fh:
        n = len(json.load(fh))
    if n < 1:
        sys.exit("not publishing: no tenders in the data")
    size = sum(os.path.getsize(os.path.join(d, f)) for d, _, fs in os.walk(a.out) for f in fs)
    print(f"site assembled: {n} tenders, {size // 1024} KB, kept from the service: {', '.join(kept) or 'nothing'}")

if __name__ == "__main__":
    main()
