"""Where the work is (batch O, 22 Dec 2026): the regions a stored notice is shown and filtered under. Plain rules on published fields,
read by tools/export_data.py for every tender and award row, old and new. A persona test of the live site found place of work wrong in
four ways, and each rule here answers one. Every rule says how it got its answer (the second value returned), so the app can say so.

1. title    a lot is in its own region. "Lot 4 - Full Component Replacement ... - Yorkshire and Humber (HG, YO, LS ... Postcodes)" carried all
            nine regions of its framework. A row that lists several regions (or none) whose own title names one, or lists postcode
            areas, takes those. A row that lists one region is never changed.
2. buyer    a council's own job is in the council's own region. A council notice that names no place, or only "United Kingdom", or all
            nine English regions, takes the region of the council's published address: this row's, or the one its other notices give.
            Only for one council buying for itself: never a framework, a national scheme, several lots or a buying group.
3. portal   an award on Public Contracts Scotland or Sell2Wales that names no place is Scotland's or Wales's: those are the notice
            services of the two countries' public bodies ("Earthworks - A716 Grennan Quarry Access" was UK-wide).
4. unknown  a buyer that works across the country does not say where the work is by having an office. "Raindale Beck Weir Removal" (North
            York Moors) was South West: the Forestry Commission's Bristol office. Such a tender takes the county its text names, else none.
"""
from __future__ import annotations

import collections
import re

UK_WIDE = "UK-wide"
ENGLAND = ["North East", "North West", "Yorkshire and the Humber", "East Midlands", "West Midlands", "East of England", "London", "South East", "South West"]
LISTS_EVERYWHERE = 9

# Postcode areas -> region (the region most of the area is in; an area that is split by a border is under its main town's region).
AREAS = {
    "North East": "DH DL NE SR TS", "North West": "BB BL CA CH CW FY L LA M OL PR SK WA WN", "Yorkshire and the Humber": "BD DN HD HG HU HX LS S WF YO",
    "East Midlands": "DE LE LN NG NN", "West Midlands": "B CV DY HR ST SY TF WR WS WV", "East of England": "AL CB CM CO IP LU NR PE SG SS WD",
    "London": "BR CR E EC EN HA IG KT N NW RM SE SM SW TW UB W WC", "South East": "BN CT DA GU HP ME MK OX PO RG RH SL SO TN",
    "South West": "BA BH BS DT EX GL PL SN SP TA TQ TR", "Wales": "CF LD LL NP SA", "Scotland": "AB DD DG EH FK G HS IV KA KW KY ML PA PH TD ZE",
    "Northern Ireland": "BT"}
AREA_REGION = {a: r for r, codes in AREAS.items() for a in codes.split()}
# Review of batch O: areas that reach well into another region (Chesterfield is S, Buxton SK, Gainsborough DN, Northallerton DL,
# Hemel Hempstead HP, Burton DE ...). Enough for a lot's list of areas, not for where one council is.
SPLIT_AREAS = frozenset("BH CH CR DA DE DL DN EN HA HP HR KT LD LL MK NG PE RM S SK SM SP SY TD TW WD".split())
POSTCODES = re.compile(r"((?:\b[A-Z]{1,2}\b(?:\s*(?:,|&|/|\band\b)\s*|\s+))+)Postcodes?\b")

# Region names as titles write them. What stands before and after must show the name is a place on its own: not "Yorkshire Water",
# "Scotland Road", "North East Lincolnshire", "University of South Wales" or "Transport for Wales".
NAMES = [("Yorkshire and the Humber", r"yorkshire(?: ?(?:and|&) ?(?:the )?humber(?:side)?)?"), ("North East", r"north[- ]?east(?:ern)?(?: england)?"),
         ("North West", r"north[- ]?west(?:ern)?(?: england)?"), ("South East", r"south[- ]?east(?:ern)?(?: england)?"), ("South West", r"south[- ]?west(?:ern)?(?: england)?"),
         ("East Midlands", r"east midlands"), ("West Midlands", r"west midlands"), ("East of England", r"east of england|east anglia"),
         ("London", r"(?:(?:north|south|east|west|central|inner|outer|greater) )?london"), ("Scotland", r"scotland"), ("Wales", r"(?:(?:north|mid|west) )?wales"),
         ("Northern Ireland", r"northern ireland")]
COUNTIES = {
    "North East": "northumberland|county durham|teesside|tyneside|tyne and wear", "North West": "cumbria|lancashire|merseyside|cheshire|greater manchester",
    "Yorkshire and the Humber": "(?:north|south|west|east) yorkshire|east riding|north(?:[- ]east)? lincolnshire", "East Midlands": "derbyshire|nottinghamshire|leicestershire|(?<!north )(?<!north-east )(?<!north east )lincolnshire|northamptonshire|rutland|cranwell",
    "West Midlands": "staffordshire|shropshire|worcestershire|herefordshire|warwickshire", "East of England": "norfolk|suffolk|essex|cambridgeshire|hertfordshire|bedfordshire",
    "South East": "kent|surrey|(?:east |west )?sussex|hampshire|berkshire|buckinghamshire|oxfordshire|isle of wight",
    "South West": "cornwall|devon|somerset|dorset|wiltshire|gloucestershire|swindon"}
_BEFORE = r"(?:^|\.\s+|[-\u2013\u2014:,(/|;]\s*|\b(?:in|across|covering|region|lot \d+\w?|and)\s+|&\s*)"
_AFTER = r"(?=\s*$|\s*[-\u2013\u2014:,;)(/|&]|\s+(?:regions?|areas?|and|lots?|only|\d{1,2})\b|\s*\.\s|\s*\.$)"
_NAME = [(r, re.compile(_BEFORE + "(" + p + ")" + _AFTER, re.I)) for r, p in NAMES]
_COUNTY = [(r, re.compile(r"\b(?:" + p + r")\b(?!\s+(?:street|road|lane|avenue|close|house|court|place|terrace|gardens?|gate|hall|cevcp|police|constabulary|county cricket|partnership|university))", re.I)) for r, p in COUNTIES.items()]
_ANY = re.compile(r"\s*(?:the\s+)?(?:" + "|".join(p for _r, p in NAMES) + r"|midlands|east)\b", re.I)


# "across England and/or Scotland", "North & East, East Coast and East Midlands": more than the names known here, so no answer
NATIONAL = re.compile(r"\b(?:england|great britain|united kingdom|uk|nationwide|national)\b", re.I)
PART_NAMED = re.compile(r"(?<!south )(?<!north )\b(?:north|south|east|west|central)\s*(?:&|and)\s*(?:north|south|east|west|central)\b(?![- ]?(?:east|west|ern))", re.I)

_END = re.compile(r"(?:" + "|".join(p for _r, p in NAMES) + r"|midlands|east)$", re.I)


def _named(text: str) -> list[str]:
    """The regions a title names as places on their own, in NAMES order; [] when one of them is joined to something not known here
    ("Midlands & South Central"): then the title does not give the whole answer."""
    rest = re.sub(r"(?i)\b(?:north|south)[- ]?(?:east|west)(?:ern)? england\b|\beast of england\b", " ", text)
    if NATIONAL.search(rest) or PART_NAMED.search(text):
        return []
    found = []
    for region, rx in _NAME:
        at = 0
        while True:   # by hand, so one separator can close a name and open the next ("Scotland/Wales")
            m = rx.search(text, at)
            if not m:
                break
            join = re.match(r"\s*(?:and|&|/)\s+(?=\S)", text[m.end():])
            if join and not _ANY.match(text[m.end() + join.end():]):
                return []
            left = re.search(r"(\S+)\s*(?:\band|&|/)\s*$", text[:m.start(1)])   # "NE & Yorkshire": the left half is not known here
            if left and not _END.search(text[:left.end(1)]):
                return []
            if left:   # "Services South-East and South-West Regions": the left name counts too, whatever stands before it
                found += [r for r, p in NAMES if re.search(r"(?:" + p + r")$", text[:left.end(1)], re.I)][:1]
            if region == "South East" and re.match(r"\s*(?:and|&|/)\s*east\b(?! midlands)", text[m.end():], re.I):
                found.append("East of England")
            found.append(region)
            if join:   # review of batch O: "Midlands and East Anglia Asbestos ...", "(Yorkshire & East)": the name joined on counts too
                nxt = text[m.end() + join.end():]
                found += [r for r, p in NAMES if re.match(r"(?:the\s+)?(?:" + p + r")\b", nxt, re.I)]
                found += ["East of England"] if re.match(r"east\b(?!\s*(?:midlands|anglia|of|coast|london|wales|scotland))", nxt, re.I) else []
            at = m.end()
    if re.search(_BEFORE + r"(?:central|east|west)\s*/\s*(?:east|west) midlands", text, re.I):
        found += ["East Midlands", "West Midlands"]
    elif re.search(_BEFORE + r"midlands" + _AFTER, text, re.I):
        if not re.search(r"midlands\s*(?:and|&)\s+(?!" + "|".join(p for _r, p in NAMES) + ")", text, re.I):
            found += ["East Midlands", "West Midlands"]
            found += [r for r, p in NAMES if re.search(r"midlands\s*(?:and|&)\s+(?:" + p + r")\b", text, re.I)]
    order = [r for r, _p in NAMES]
    return sorted(dict.fromkeys(found), key=order.index)


# Review of batch O: "GB-London: Skerryvore Lighthouse Survey" is how an EU notice titled itself: the BUYER's town, not the place.
_FIRM = re.compile(r"\([^()]*\)\s*(?:ltd|limited|llp|plc)\b", re.I)   # "TM Engineers (Midlands) Ltd" is a firm
_TOWN = re.compile(r"^\s*G[BN]-[^:]{2,40}:\s*")


def _words(title) -> str:
    return re.sub(r"\s+", " ", _FIRM.sub(" ", _TOWN.sub("", str(title or ""))))


def title_regions(title: str) -> list[str]:
    """The regions a lot's own title gives: its list of postcode areas when it has one (the closest), else a region named in
    brackets, else a region named on its own."""
    text = _words(title)
    codes = [c for m in POSTCODES.finditer(text) for c in re.findall(r"\b[A-Z]{1,2}\b", m.group(1))]
    if codes:
        return list(dict.fromkeys(AREA_REGION[c] for c in codes)) if all(c in AREA_REGION for c in codes) else []
    brackets = " - ".join(re.findall(r"\(([^()]*)\)", text))
    inner = _named(brackets)
    counties = county_regions(brackets) if sum(len(rx.findall(brackets)) for _r, rx in _COUNTY) >= 2 else []
    if counties:   # review of batch O: "South West - South (Berkshire, Hampshire and Dorset)" is in two regions
        return sorted(dict.fromkeys(inner + counties), key=[r for r, _p in NAMES].index)
    return inner or _named(text)


def county_regions(*texts) -> list[str]:
    text = re.sub(r"(?i)\b\w+ (?:county )?council, trading as\b", " ", " . ".join(_words(x) for x in texts))
    return [r for r, rx in _COUNTY if rx.search(text)]


# ── the council's own region ──
LOCAL = re.compile(r"\bcouncil\b|^(?:the )?(?:london|royal) borough of\b|^cyngor\b|^comhairle\b", re.I)
NOT_LOCAL = re.compile(r"\b(?:arts|british|sports?|medical|pharmaceutical|dental|nursing|midwifery|research|facilities council|financial|consumer|reserve|energy|national|design council|"
                       r"engineering|professions|teaching|learning|consortium|alliance|framework|procurement (?:hub|group)|lead\)|on behalf of|t/a|trading as|direct services|ltd|limited)\b|"
                       r"\bt/a\b|\bcouncils\b|\bcouncil\b.*(?:&|\band\b).*\bcouncil\b", re.I)
NOT_ONE_PLACE = re.compile(r"\bnational\b|\bframework\b|\bdynamic\b|\bDPS\b|\bpartner(?:ship)?\b|\bnationwide\b|\bcollaborat\w*", re.I)
HOME_SHARE = 0.9   # a council's other notices must agree on its region (one slip in many is a slip)


def is_council(name: str) -> bool:
    return bool(LOCAL.search(name or "") and not NOT_LOCAL.search(name or ""))


def homes(rows: list, key) -> dict:
    """{key(buyer): region} from the address regions the buyers' notices publish, where at least HOME_SHARE of them agree."""
    seen: dict = collections.defaultdict(collections.Counter)
    for n in rows:
        r = n.get("buyer_region")
        if n.get("buyer") and r and r != UK_WIDE:
            seen[key(n["buyer"])][r] += 1
    out = {}
    for k, c in seen.items():
        r, top = c.most_common(1)[0]
        if top >= HOME_SHARE * sum(c.values()):
            out[k] = r
    return out


def _post_region(n: dict) -> str | None:
    m = re.match(r"([A-Z]{1,2})\d", str(n.get("buyer_postcode") or ""))
    return AREA_REGION.get(m.group(1)) if m and m.group(1) not in SPLIT_AREAS else None


def own_region(n: dict, known: dict, key) -> str | None:
    r = n.get("buyer_region")
    return r if r and r != UK_WIDE else known.get(key(n.get("buyer") or "")) or _post_region(n)


def listed(n: dict) -> list[str]:
    return [r for r in n.get("delivery_regions") or [] if r and r != UK_WIDE]


def _title(n: dict, names: list) -> list[str]:
    """title_regions, unless it shares nothing with a notice's short list: "North East" from a landlord whose notice lists only
    London and the South East is a part of London (review of batch O)."""
    got = title_regions(n.get("title"))
    return [] if names and len(names) < LISTS_EVERYWHERE and not set(got) & set(names) else got


YH = "Yorkshire and the Humber"
BOROUGH = re.compile(r"\blondon borough of\b", re.I)


def _title_county(n: dict) -> list[str]:
    """The one region of a county (or London borough) a title names, when the notice names no region at all; else []."""
    title = str(n.get("title") or "")
    if re.search(r"\bwards\b", title, re.I):   # "(Albert, Somerset, Samaritan wards)": a hospital's wards
        return []
    beside = {r for r, rx in ((YH, r"(?<!north )(?<!south )(?<!east )(?<!west )yorkshire"), ("Scotland", "scotland"), ("Wales", "wales"), ("Northern Ireland", "northern ireland")) if re.search(r"\b" + rx + r"\b", title, re.I)}
    if beside - set(county_regions(title)):   # "Cumbria & Yorkshire": more than one place, so no single answer
        return []
    got = sorted(set(county_regions(title)) | ({"London"} if BOROUGH.search(title) else set()))
    return got if len(got) == 1 and not NATIONAL.search(re.sub(r"(?i)\bhomes england\b|\benglish\b", " ", title)) else []


def council_place(n: dict, known: dict, key) -> str | None:
    """The council's own region, for its own single job whose notice names no one place."""
    names = listed(n)
    if (names and len(names) < LISTS_EVERYWHERE) or not is_council(n.get("buyer")) or NOT_ONE_PLACE.search(n.get("title") or ""):
        return None
    own = own_region(n, known, key)
    return own if own and (not names or own in names) else None


def award_place(n: dict, known: dict, key, framework: bool) -> tuple[list[str], str]:
    """(an award row's regions, how: "" as the notice lists them, title, buyer or portal)."""
    names = listed(n)
    if len(names) != 1:
        got = _title(n, names)
        if got and set(got) != set(names):
            return got, "title"
        if not framework:
            own = council_place(n, known, key)
            if own:
                return [own], "buyer"
        if not names and _title_county(n):   # review of batch O: tenders had this rule, awards did not
            return _title_county(n), "title"
    if not names and n.get("source") in PORTAL_COUNTRY and not (n.get("buyer_region") and n["buyer_region"] != UK_WIDE):
        return [PORTAL_COUNTRY[n["source"]]], "portal"
    return names or ([n["buyer_region"]] if n.get("buyer_region") and not n.get("delivery_regions") else [UK_WIDE]), ""


PORTAL_COUNTRY = {"pcs": "Scotland", "s2w": "Wales"}


def tender_place(n: dict, known: dict, key, wide_buyer) -> tuple[list[str], str]:
    """(a tender's regions, how: "", title, text (its description), buyer, portal or unknown)."""
    names = listed(n)
    if wide_buyer(n):
        got, how = county_regions(n.get("title")), "title"
        if not got:
            got, how = county_regions(n.get("description")), "text"
        return (got, how) if len(got) == 1 else ([UK_WIDE], "unknown")
    if len(names) != 1:
        got = _title(n, names)
        if got and set(got) != set(names):
            return got, "title"
        if (n.get("lots") or 0) <= 1:
            own = council_place(n, known, key)
            if own:
                return [own], "buyer"
        if not names and _title_county(n):
            return _title_county(n), "title"
    if not names and n.get("source") in PORTAL_COUNTRY and not (n.get("buyer_region") and n["buyer_region"] != UK_WIDE):
        return [PORTAL_COUNTRY[n["source"]]], "portal"
    return names or ([n["buyer_region"]] if n.get("buyer_region") and not n.get("delivery_regions") else [UK_WIDE]), ""
