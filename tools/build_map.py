"""Turns the ONS region outlines into the small drawing the tender map uses: app/data/regions.json.

    python tools/build_map.py      (reads raw/geo/itl1_buc.geojson)

Source: Office for National Statistics, International Territorial Level 1 (January 2021) boundaries, UK,
ultra generalised (BUC). Contains OS data (c) Crown copyright and database right. Open Government Licence v3.0.
The outlines are thinned for a phone screen and tiny islands are left out, so this is a picture, not a survey.
"""
import json, math, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.environ.get("SERVICE_DIR") or os.path.join(ROOT, "service"))
from bidscaffold.regions import REGION_NAMES  # noqa: E402
SRC = os.path.join(ROOT, "raw", "geo", "itl1_buc.geojson")
OUT = os.path.join(ROOT, "app", "data", "regions.json")
W = 400.0
NAMES = {"east": "East of England", "yorkshire and the humber": "Yorkshire and the Humber"}

def area(ring):
    return abs(sum(ring[i][0] * ring[i - 1][1] - ring[i - 1][0] * ring[i][1] for i in range(len(ring)))) / 2

def thin(ring, tol):
    """Douglas-Peucker."""
    if len(ring) < 4:
        return ring
    def rec(a, b):
        ax, ay = ring[a]; bx, by = ring[b]; best, at = 0.0, None
        dx, dy = bx - ax, by - ay; ln = math.hypot(dx, dy) or 1e-9
        for i in range(a + 1, b):
            d = abs(dy * (ring[i][0] - ax) - dx * (ring[i][1] - ay)) / ln
            if d > best: best, at = d, i
        return rec(a, at)[:-1] + rec(at, b) if best > tol and at else [ring[a], ring[b]]
    mid = len(ring) // 2
    return rec(0, mid)[:-1] + rec(mid, len(ring) - 1)

def main():
    with open(SRC, encoding="utf-8") as fh:
        feats = json.load(fh)["features"]
    name_key = next(k for k in feats[0]["properties"] if k.upper().endswith("NM"))
    polys = []
    for f in feats:
        raw = f["properties"][name_key].replace(" (England)", "").strip()
        name = NAMES.get(raw.lower(), raw)
        match = next((n for n in REGION_NAMES if n.lower() == name.lower()), None)
        if not match:
            raise SystemExit(f"region {raw!r} is not one the app knows")
        g = f["geometry"]
        rings = [p[0] for p in (g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]])]
        polys.append((match, rings))
    lons = [x for _, rs in polys for r in rs for x, _ in r]; lats = [y for _, rs in polys for r in rs for _, y in r]
    lon0, lon1, lat0, lat1 = min(lons), max(lons), min(lats), max(lats)
    k = math.cos(math.radians((lat0 + lat1) / 2))
    scale = W / ((lon1 - lon0) * k)
    H = (lat1 - lat0) * scale
    def xy(p): return ((p[0] - lon0) * k * scale, (lat1 - p[1]) * scale)
    out = []
    for name, rings in polys:
        drawn = [[xy(p) for p in r] for r in rings]
        biggest = max(drawn, key=area)
        keep = [r for r in drawn if area(r) >= max(18.0, area(biggest) * 0.012)] or [biggest]
        d = ""
        for r in keep:
            t = thin(r, 0.45)
            d += "M" + "L".join(f"{x:.1f} {y:.1f}" for x, y in t) + "Z"
        a = sx = sy = 0.0
        for i in range(len(biggest)):
            x0, y0 = biggest[i - 1]; x1, y1 = biggest[i]; c = x0 * y1 - x1 * y0
            a += c; sx += (x0 + x1) * c; sy += (y0 + y1) * c
        out.append({"name": name, "d": d, "cx": round(sx / (3 * a), 1), "cy": round(sy / (3 * a), 1)})
    if sorted(o["name"] for o in out) != sorted(REGION_NAMES):
        raise SystemExit("the outlines do not cover the 12 regions; nothing written")
    data = {"w": W, "h": round(H, 1), "regions": out, "source": "Office for National Statistics, ITL1 boundaries (January 2021), ultra generalised",
            "credit": "Source: Office for National Statistics licensed under the Open Government Licence v3.0. Contains OS data \u00a9 Crown copyright and database right."}
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, separators=(",", ":"))
    print(f"regions.json: {len(out)} regions, {os.path.getsize(OUT) // 1024} KB, {W:.0f} x {H:.0f}")

if __name__ == "__main__":
    main()
