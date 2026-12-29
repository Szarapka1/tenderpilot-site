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

Batch P (22 Dec 2026), from the next persona test: local jobs were still "No region named" ("Redevelopment of the EYFS Outdoor Playground",
Bradford Academy Trust), and two Peak District jobs with a full address stood in five regions. Rules 1 and 2 go further:
5. text     a row that lists no region, or several, takes the one region its own title or description names: a full postcode (looked up in the
            service's own postcode list, state/geo.json), a county, or a town in TOWNS. Two places in two regions give no answer, and neither does
            a text that says the work is nationwide. When the notice lists regions, the answer must be one of them.
6. buyer    not only councils: a college, a school, a university, a hospital trust, a national park, a police or fire body, or a buyer whose own
            name names a place in its own region. Never a group of academies, a national body, a framework or several lots.

Batch Q (22 Dec 2026): a notice that names no region, answered from Bidly's other stored notices (Known), never from outside knowledge:
7. client   the text says which body the work is for, and it is not the notice's buyer: "Bron Afon Community Housing intends to establish ..." on a
            notice of Barcud Shared Services (UK-wide). Bron Afon's own stored notices are all in Wales.
8. project  the title begins with a project's name that another stored notice's title begins with too, and that notice names its place: "M6 Lune
            Gorge - Lawtland Structural Investigation Works" is where "M6 Lune Gorge - Ground Investigation" is.
9. record   the buyer's own notices that name a place all name one region (at least TRACK_MIN of them): Transport for Wales.
10. wales   "South East Wales Led ..." names Wales, not the South East.
28 Dec 2026: "Raindale Beck Weir Removal" is in Yorkshire and the Humber. The notice (112539-2026) gives no place of work, only the Forestry
Commission's Bristol address, so the beck itself is named in TOWNS: Raindale is in the North York Moors, in Cropton Forest by Newtondale.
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
    "Wales": "(?<!university of )(?<!new )(?:south[- ](?:east|west)|south|mid|north) wales",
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
    return r if r and r != UK_WIDE else POST.get(str(n.get("buyer_postcode") or "").replace(" ", "").upper()) or known.get(key(n.get("buyer") or "")) or _post_region(n)


def listed(n: dict) -> list[str]:
    return [r for r in n.get("delivery_regions") or [] if r and r != UK_WIDE]


# ── batch P: places a text names ──
# Towns and cities with one meaning, by region. Left out on purpose: names that are also ordinary words or people (Reading, Bath, Bury, Sale,
# Rugby, Wells, Deal, Barking, Eden, Hart), that several regions share (Newport, Ashford, Richmond, Washington, Boston, Wellington, Newcastle
# without "upon Tyne" or "under Lyme"), and London boroughs that are first of all a street or a surname.
TOWNS = {
    "North East": "Newcastle upon Tyne|Newcastle-upon-Tyne|Sunderland|Gateshead|Middlesbrough|Hartlepool|Darlington|Stockton[- ]on[- ]Tees|Redcar|Billingham|Tynemouth|South Shields|Morpeth|Blyth|Hexham|Alnwick|Berwick[- ]upon[- ]Tweed|Consett|Bishop Auckland|Ashington|Cramlington",
    "North West": "Manchester|Liverpool|Salford|Bolton|Wigan|Stockport|Oldham|Rochdale|Warrington|Blackpool|Blackburn|Burnley|Lancaster|Morecambe|Carlisle|Barrow[- ]in[- ]Furness|Kendal|Workington|Whitehaven|Penrith|Crewe|Macclesfield|Birkenhead|Wirral|Southport|Bootle|Runcorn|Widnes|St\\.? Helens|Ellesmere Port|Accrington|Chorley|Skelmersdale|Altrincham|Ashton[- ]in[- ]Makerfield|Failsworth|Handforth|Congleton|Nantwich|Knutsford|Ulverston|Keswick|Lytham",
    "Yorkshire and the Humber": "Raindale|Leeds|Sheffield|Bradford|Wakefield|Doncaster|Huddersfield|Rotherham|Barnsley|Harrogate|Kingston upon Hull|Scarborough|Grimsby|Scunthorpe|Immingham|Cleethorpes|Skipton|Ripon|Northallerton|Pontefract|Dewsbury|Keighley|Bridlington|Whitby|Pickering|Beverley|Goole|Castleford|Batley|Ilkley|Thirsk|Helmsley|Thornton[- ]le[- ]Dale",
    "East Midlands": "Nottingham|Leicester|Northampton|Loughborough|Chesterfield|Mansfield|Kettering|Corby|Wellingborough|Daventry|Grantham|Skegness|Gainsborough|Worksop|Newark[- ]on[- ]Trent|Hinckley|Buxton|Bakewell|Ilkeston|Matlock|Glossop|Ingoldmells|Oakham|Market Harborough|Melton Mowbray|Coalville|Swadlincote",
    "West Midlands": "Birmingham|Coventry|Wolverhampton|Stoke[- ]on[- ]Trent|Walsall|Dudley|Solihull|Telford|Shrewsbury|Worcester|Hereford|Redditch|Kidderminster|Nuneaton|Leamington Spa|Tamworth|Cannock|Burton[- ](?:up)?on[- ]Trent|Newcastle[- ]under[- ]Lyme|West Bromwich|Oldbury|Bromsgrove|Ross[- ]on[- ]Wye|Stratford[- ]upon[- ]Avon|Oswestry|Ryton[- ]on[- ]Dunsmore",
    "East of England": "Norwich|Ipswich|Colchester|Peterborough|Luton|Chelmsford|Great Yarmouth|Lowestoft|King.?s Lynn|Southend[- ]on[- ]Sea|Basildon|Harlow|Stevenage|Watford|Hemel Hempstead|St\\.? Albans|Welwyn|Hatfield|Hertford|Huntingdon|Thetford|Felixstowe|Harwich|Clacton|Braintree|Witham|Cromer|Bury St\\.? Edmunds|Thurrock|Tilbury|Letchworth|Hitchin|Wisbech|Dereham",
    "London": "Croydon|Hounslow|Ealing|Hackney|Islington|Lambeth|Southwark|Lewisham|Haringey|Tower Hamlets|Newham|Wandsworth|Hillingdon|Uxbridge|Twickenham|Wembley|Walthamstow|Edmonton|South Woodford|Battersea|Euston|Hammersmith|Kensington",
    "South East": "Brighton|Southampton|Portsmouth|Milton Keynes|Slough|Basingstoke|Maidstone|Canterbury|Guildford|Crawley|Eastbourne|Hastings|Worthing|Gosport|Fareham|Aldershot|Farnborough|Aylesbury|High Wycombe|Banbury|Abingdon|Didcot|Folkestone|Margate|Ramsgate|Dartford|Gravesend|Chatham|Gillingham|Tunbridge Wells|Tonbridge|Woking|Epsom|Redhill|Bracknell|Maidenhead|Weybridge|Leatherhead|Reigate|Dorking|Andover|Winchester|Horsham|Chichester|Bognor Regis|Littlehampton|Newbury|Sevenoaks|Sittingbourne|Bicester",
    "South West": "Bristol|Plymouth|Exeter|Bournemouth|Swindon|Gloucester|Cheltenham|Taunton|Torquay|Paignton|Truro|Falmouth|Penzance|Barnstaple|Yeovil|Salisbury|Weymouth|Dorchester|Bridgwater|Weston[- ]super[- ]Mare|Trowbridge|Chippenham|Stroud|Cirencester|Tewkesbury|St\\.? Austell|Newquay|Bodmin|Tiverton|Frome|Glastonbury|Minehead|Bideford",
    "Wales": "Cardiff|Swansea|Wrexham|Merthyr Tydfil|Barry, CF|Bridgend|Llanelli|Aberystwyth|Carmarthen|Haverfordwest|Caernarfon|Llandudno|Rhyl|Pontypridd|Pontypool|Cwmbran|Ebbw Vale|Neath|Port Talbot|Caerphilly|Llandrindod Wells|Rhondda|Gwynedd|Powys|Ceredigion|Pembrokeshire|Carmarthenshire|Anglesey|Flintshire|Denbighshire|Conwy|Torfaen|Blaenau Gwent",
    "Scotland": "Glasgow|Edinburgh|Aberdeen|Dundee|Inverness|Stirling|Paisley|Kilmarnock|Dunfermline|Kirkcaldy|Falkirk|Motherwell|Livingston|Dumfries|Galashiels|Oban|Fort William|Stornoway|Kirkwall|Lerwick|Aberdeenshire|Lanarkshire|Ayrshire|Orkney|Shetland",
    "Northern Ireland": "Belfast|Londonderry|Lisburn|Newry|Armagh|Craigavon|Ballymena|Coleraine|Omagh|Enniskillen|Fermanagh|Tyrone"}
# Not the place: a road, a building, a firm or a club called after a town ("Lancaster House", "Bristol Road", "Leeds Building Society").
_NOT_TOWN = r"(?!(?:'s)?[ -](?:Road|Rd|Street|St|Lane|Avenue|Ave|Way|Drive|Close|Court|Place|Terrace|Crescent|Square|Gardens|Grove|House|Building(?: Society)?|Block|Ward|Suite|Room|Arms|Hotel|Airport|Framework|Gate|Line|Bridge|Tower|Theatre|Park)\b)"
_TOWNS = [(r, re.compile(r"(?<![\w@./-])(?<!Port of )(?<!River )(?<!Lower )(?<!Upper )(?:" + rx + r")\b" + _NOT_TOWN)) for r, rx in TOWNS.items()]
FULL_POSTCODE = re.compile(r"\b([A-PR-UWYZ][A-HK-Y]?[0-9][0-9A-HJKS-UW]?) ?([0-9][ABD-HJLNP-UW-Z]{2})\b")
EVERYWHERE = re.compile(r"\b(?:nation-?wide|national(?:ly)?|worldwide|global(?:ly)?|international|(?:across|throughout|around) (?:the )?(?:UK|United Kingdom|country|England|Great Britain|GB)|UK[- ]wide|(?:all|every) regions?)\b", re.I)
_COUNTRY = [(c, re.compile(r"\b(?:across|throughout)\s+(?:all of |the whole of |all )?" + c + r"\b", re.I)) for c in ("Scotland", "Wales", "Northern Ireland")]
_BESIDE = [(r, re.compile(r"\b" + rx + r"\b(?! (?:road|street|water|police))", re.I)) for r, rx in (("Yorkshire and the Humber", r"(?<!north )(?<!south )(?<!east )(?<!west )(?<!of )yorkshire"), ("Scotland", r"(?<!of )(?<!for )scotland"), ("Wales", r"(?<!of )(?<!for )(?<!new south )wales"), ("Northern Ireland", r"(?<!of )(?<!for )northern ireland"), ("London", r"(?:north|south|east|west) london|london(?=\s*(?:,|&|and\b|/))"))]
POST: dict = {}   # postcode (no space) -> region, from the service's state/geo.json; set by tools/export_data.py


def set_postcodes(geo: dict) -> None:
    """state/geo.json's postcodes: {"NR226XX": [lat, lon, region, date]}."""
    POST.clear()
    POST.update({k: v[2] for k, v in ((geo or {}).get("pc") or {}).items() if isinstance(v, list) and len(v) > 2 and v[2]})


# Review of batch P: the postcodes of London's edge, which older addresses give a county ("Hornchurch, Essex RM11 3TB" was East of England,
# "Bromley, Kent" and "Croydon, Surrey" the South East). Whole outward codes; those a border runs through are left out.
_EDGE = {"RM": ("London", "1 2 3 5 6 7 8 9 10 11 12 13 14", "East of England", "15 16 17 18 19 20"), "EN": ("London", "1 2 3 4 5", "East of England", "6 7 8 9 10 11"),
         "IG": ("London", "1 2 3 4 5 6 8 11", "East of England", "7 9 10"), "CR": ("London", "0 2 4 5 7 8 9", "South East", "3 6"), "KT": ("London", "1 2 3 5 6 9", "South East", "7 8 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24"),
         "TW": ("London", "1 2 3 4 5 6 7 8 9 10 11 12 13 14", "South East", "15 16 17 18 19 20"), "DA": ("London", "5 6 7 8 14 15 16 17 18", "South East", "2 3 4 9 10 11 12 13"),
         "SM": ("London", "1 2 3 4 5 6", "South East", "7"), "HA": ("London", "0 1 2 3 4 5 6 7 8 9", "", ""), "BR": ("London", "1 2 3 4 5 6 7", "South East", "8")}
EDGE = {a + d: r for a, (r1, one, r2, two) in _EDGE.items() for r, ds in ((r1, one), (r2, two)) for d in ds.split()}


def post_region(code: str) -> str | None:
    """The region of a full postcode: looked up, else its area's when the area lies in one region (SPLIT_AREAS do not)."""
    k = re.sub(r"\s+", "", str(code or "")).upper()
    if POST.get(k):
        return POST[k]
    if k[:-3] in EDGE:
        return EDGE[k[:-3]]
    m = re.match(r"([A-Z]{1,2})\d", k)
    return AREA_REGION.get(m.group(1)) if m and m.group(1) not in SPLIT_AREAS and m.group(1) not in _EDGE else None


def place_regions(text: str, own_code: str = "") -> list[str]:
    """Every region the places a text names are in, in NAMES order: full postcodes (not the buyer's own, own_code), counties and towns."""
    s = _words(text)
    codes = [m.group(1) + m.group(2) for m in FULL_POSTCODE.finditer(s)]
    at = {post_region(c) for c in codes if c != re.sub(r"\s+", "", str(own_code or "")).upper()}
    if at - {None}:   # a postcode is the closest there is: a town beside it is then only its address
        return sorted(at - {None}, key=[r for r, _p in NAMES].index)
    got = set(county_regions(s)) | {r for r, rx in _TOWNS if rx.search(s)} | {c for c, rx in _COUNTRY if rx.search(s)}
    got |= {r for r, p in NAMES if r not in ("Scotland", "Wales") and re.search(r"\bin (?:the )?(?:" + p + r")\b(?! (?:road|street))", s, re.I)}   # "... is in the West Midlands near Whitchurch and Wrexham"
    if got:   # "Cumbria & Yorkshire", "Bristol and Scotland": a country or Yorkshire named beside the place is a second place
        got |= {r for r, rx in _BESIDE if rx.search(s)}
    if "Wales" in got and re.search(r"\bsouth west(?:ern)? (?:england )?and (?:south )?wales\b", s, re.I):
        got.add("South West")
    return sorted(got, key=[r for r, _p in NAMES].index)


# A body that works where it is. A group of schools, a national body and a buying body do not.
LOCAL_BODY = re.compile(r"\b(?:college|school|academy|sixth form|university|universities|hospitals?|infirmary|NHS (?:foundation )?trust|national park|police|constabulary|fire (?:and|&) rescue|fire authority|cathedral|borough of|parish)\b", re.I)
NOT_LOCAL_BODY = re.compile(r"\bacademies\b|\bmulti[- ]academy\b|\b(?:learning|education(?:al)?|schools?|academy) (?:trust|partnership)s?\b(?<!academy trust)|\bcollege of (?:policing|surgeons|physicians|nursing|general practitioners)\b|\bopen university\b|\bfederation\b|\bgroup\b|"
                            r"\bambulance\b|\bNHS (?:england|property|shared|supply|blood|professionals|business|digital|resolution|wales|scotland|national)\b|\bnational (?!park)|\bprocurement\b|\bconsortium\b|\bpurchasing\b|\bcollaborat|"
                            r"\bBritish\b|\btransport police\b|\bpolice (?:digital|ict|crime prevention)|\buniversities (?!of)|\bhousing\b|\bhomes\b|\bon behalf of\b|\bcouncils?\b", re.I)


def local_body(n: dict, own: str | None) -> bool:
    """The buyer works in one place: by what it is (LOCAL_BODY), or because its own name names a place in its own region ("Diocese of Norwich
    Education and Academies Trust"; not London, which many country-wide bodies carry in their names)."""
    name = str(n.get("buyer") or "")
    if LOCAL_BODY.search(name) and not NOT_LOCAL_BODY.search(name):
        return True
    named = place_regions(name)
    return bool(own and own != "London" and named == [own] and not re.search(r"\b(?:ltd|limited|plc|llp|housing|homes|council|consortium|procurement|group|partnership|services|NHS (?!foundation|trust))\b", name, re.I))


_BODY = re.compile(r"(?:\b[A-Z][\w'\u2019&-]+,? (?:of |and |the |upon |on )*){1,6}(?:Council|Combined Authority|University|College|Trust|Authority|Constabulary|Police|Partnership|Association|Homes|Housing)\b")


def text_place(n: dict, names: list, shared: bool = False) -> tuple[list[str], str]:
    """Rule 5: ([the one region], "title" or "text"), else ([], ""). The buyer's own name in a description says who buys, not where (rule 6
    reads that); in a framework's (shared: other bodies may use it) no public body's name does."""
    title, desc = str(n.get("title") or ""), str(n.get("description") or "")
    if n.get("buyer"):
        desc = re.sub(re.escape(str(n["buyer"])), " ", desc, flags=re.I)
    if shared:
        desc = _BODY.sub(" ", desc)
    if re.search(r"\bwards\b", title, re.I):
        return [], ""
    for text, how in ((title, "title"), (desc, "text")):
        got = place_regions(text, n.get("buyer_postcode"))
        if got:
            if len(got) != 1 or (names and got[0] not in names) or EVERYWHERE.search(re.sub(r"(?i)\bnational (?:park|trust|grid|highways|nature|cycle|federation|framework|museum|gallery|library|insurance|minimum|living)\b|\binternational (?:airport|centre)\b", " ", title + " . " + desc)):
                return [], ""
            return got, how
    return [], ""


def buyer_place(n: dict, known: dict, key) -> str | None:
    """Rule 6: the buyer's own region, for one job of a body that works where it is, when the notice names no one place."""
    names = listed(n)
    title, desc = str(n.get("title") or ""), str(n.get("description") or "")
    if (names and len(names) < LISTS_EVERYWHERE) or NOT_ONE_PLACE.search(title) or EVERYWHERE.search(title) or re.search(r"\bframework agreement\b|\boverseas\b", desc, re.I):
        return None
    own = own_region(n, known, key)
    return own if own and local_body(n, own) and (not names or own in names) else None


def _title(n: dict, names: list) -> list[str]:
    """title_regions, unless it shares nothing with a notice's short list: "North East" from a landlord whose notice lists only
    London and the South East is a part of London (review of batch O)."""
    got = title_regions(n.get("title"))
    return [] if names and len(names) < LISTS_EVERYWHERE and not set(got) & set(names) else got


# ── batch Q: what Bidly's other stored notices say about a place (rules 7 to 9) ──
TRACK_MIN, TRACK_SHARE = 8, 0.95   # a buyer's record: this many of its notices name one region themselves, and this share of them the same one
CLIENT_MIN = 3                     # a body named in a text: at least this many stored notices of its own, all in the region of its address
_SAYS = r"(?:intends?|is seeking|are seeking|seeks?|is looking|are looking|wishes|wish|requires?|invites?|is inviting|are inviting|is procuring|has a requirement|is tendering)"
CLIENT = re.compile(r"(?:^|[.!?]\s+)(?:The )?((?:[A-Z][\w'\u2019&.-]*|of|and|the|for|&)(?: (?:[A-Z][\w'\u2019&.-]*|of|and|the|for|&)){1,7}?)(?: (?:Ltd|Limited))?(?: \([^)]{1,40}\))? " + _SAYS + r"\b")
MANY_BODIES = re.compile(r"\b(?:participating|other (?:contracting|public|eligible)|its members|member (?:organi[sz]ations|authorities)|on behalf of)\b", re.I)
_NO_PROJECT = re.compile(r"\b(?:lots?|phase|framework|dynamic|DPS|contract|tender|award|package|programme|services?|supply|provision|various|project \d|stage|works?|maintenance|refurbishment|repairs?|replacement|NHS|fire|doors?|roofs?|roofing|windows?|lighting|heating|boilers?|council|trust|university|college|limited|ltd|housing|homes?)\b", re.I)


def project(title: str) -> str:
    """The name a title begins with, before " - " or ":" ("M6 Lune Gorge"): two words or more, at least two with a capital, none of them a
    word for a kind of work, a contract or a body. "" when there is none. A name with a road's number in it is one place; any other name
    ("Willow Park", in Wakefield and in Wales) only says where for the same buyer (Known.projects)."""
    m = re.match(r"\s*([^:\u2013-]{6,60}?)\s*(?: [-\u2013] |:)\s*\S", _words(title))
    s = m.group(1).strip() if m else ""
    words = s.split()
    return s.lower() if 2 <= len(words) <= 6 and sum(w[:1].isupper() and len(w) > 2 for w in words) >= 2 and not _NO_PROJECT.search(s) and (_ROAD.search(s) or not re.search(r"[\d(]", s)) else ""


_ROAD = re.compile(r"\b[amb]\d{1,4}(?:\(m\))?\b", re.I)


# Its award notices give a region that is not its titles' town in 83 of 233 cases ("Replacement ... at Chatham" is stored as the North West)
_SLIPS = re.compile(r"\bnhs property services\b", re.I)


def body(key, name) -> str:
    """A buyer's key without its legal form: a text says "Bron Afon Community Housing", its notices "Bron Afon Community Housing Ltd"."""
    return re.sub(r"-(?:ltd|limited|plc|llp|cyf)$", "", key(name or ""))


class Known(dict):
    """homes() with what the stored notices themselves say (it is still the same map of {buyer: address region}): record {buyer: region},
    clients {buyer: region}, projects {(name, buyer or ""): region}. wide(row): the row's buyer works across the country."""

    def __init__(self, rows: list, key, wide=None):
        super().__init__(homes(rows, key))
        self.key = key
        own, projects, skip = collections.defaultdict(collections.Counter), collections.defaultdict(set), set()
        for n in rows:
            names = listed(n)
            # the notice's own place: it says so (service v19), gives a sub-region, or its region is not its buyer's address (the service only falls back on that)
            said = len(names) == 1 and (n.get("place_from") == "notice" or bool(n.get("delivery_subregions")) or names[0] != n.get("buyer_region"))
            k = body(key, n.get("buyer"))
            if wide and wide(n):
                skip.add(k)
            if said or len(names) > 1:
                own[k][names[0] if said else "several"] += 1
            p = project(n.get("title"))
            if p and said and p != str(n.get("buyer") or "").lower() and not _SLIPS.search(str(n.get("buyer") or "")):
                projects[(p, "" if _ROAD.search(p) else k)].add(names[0])
        near = {body(key, k): r for k, r in self.items()}   # its address must agree: a buyer that only ever bought for one far site is not "from" there
        tops = {k: (c.most_common(1)[0], sum(c.values())) for k, c in own.items() if k and k not in skip}
        agreed = {k: (r, m) for k, ((r, m), total) in tops.items() if m >= TRACK_SHARE * total and near.get(k) == r}
        self.record = {k: r for k, (r, m) in agreed.items() if m >= TRACK_MIN}
        self.clients = {k: r for k, (r, m) in agreed.items() if m >= CLIENT_MIN}
        self.projects = {p: next(iter(rs)) for p, rs in projects.items() if len(rs) == 1}


def from_others(n: dict, names: list, known: dict, key, shared: bool = False) -> tuple[list[str], str]:
    """Rules 7 to 9 for a tender or award that names no one region: ([region], "client", "project" or, from its record, "buyer"), else ([], ""). shared: a
    framework or several lots, where the buyer's own record says nothing about the jobs."""
    if not isinstance(known, Known) or names and len(names) < LISTS_EVERYWHERE:
        return [], ""
    title, desc = str(n.get("title") or ""), str(n.get("description") or "")
    text = title + " . " + desc
    p, me = project(title), body(key, n.get("buyer"))
    if EVERYWHERE.search(text) or MANY_BODIES.search(desc):
        return [], ""
    r = known.projects.get((p, "")) or known.projects.get((p, me)) if p else None
    if r:
        return [r], "project"
    for m in CLIENT.finditer(desc[:600]):
        k = body(key, m.group(1))
        if k != me and k in known.clients:
            return [known.clients[k]], "client"
    r = None if shared else known.record.get(me)
    if r and not NOT_ONE_PLACE.search(title) and not place_regions(text):
        return [r], "buyer"   # as rule 2: the app says the place is its buyer's
    return [], ""


YH = "Yorkshire and the Humber"
BOROUGH = re.compile(r"\blondon borough of\b", re.I)


def _title_county(n: dict) -> list[str]:
    """The one region of a county (or London borough) a title names, when the notice names no region at all; else []."""
    title = str(n.get("title") or "")
    if re.search(r"\bwards\b", title, re.I):   # "(Albert, Somerset, Samaritan wards)": a hospital's wards
        return []
    beside = {r for r, rx in ((YH, r"(?<!north )(?<!south )(?<!east )(?<!west )yorkshire"), ("Scotland", "scotland"), ("Wales", "wales"), ("Northern Ireland", "northern ireland"), ("London", r"london(?=\s*(?:,|&|and\b|/))")) if re.search(r"\b" + rx + r"\b", title, re.I)}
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


def _batch_p(n: dict, names: list, known: dict, key, several: bool) -> tuple[list[str], str]:
    """Rules 5 and 6 for a row that names no one region: the place its text names, else a local body's own region; ([], "") when neither
    says, or when a local body's text names a place in another region (then it is not clear which)."""
    got, how = text_place(n, names, several)
    own = None if several else buyer_place(n, known, key)
    if got and how == "text" and (names and several or own and own != got[0]):
        return [], ""
    return (got, how) if got else ([own], "buyer") if own else ([], "")


def award_place(n: dict, known: dict, key, framework: bool) -> tuple[list[str], str]:
    """(an award row's regions, how: "" as the notice lists them, title, text, buyer or portal)."""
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
        got, how = _batch_p(n, names, known, key, framework)
        if not got:
            got, how = from_others(n, names, known, key, framework)
        if got:
            return got, how
    if not names and n.get("source") in PORTAL_COUNTRY and not (n.get("buyer_region") and n["buyer_region"] != UK_WIDE):
        return [PORTAL_COUNTRY[n["source"]]], "portal"
    return names or ([n["buyer_region"]] if n.get("buyer_region") and not n.get("delivery_regions") else [UK_WIDE]), ""


def distrust(rows: list) -> int:
    """Batch T (28 Dec 2026): NHS Property Services publishes its notices as North West wherever the building is (455 of 488 stored
    awards, among them Edgware, Chatham, Falmouth and Dorking). That region is dropped before anything reads it; the rules above may
    still place the row by its own title or text, and a real North West one by its town or postcode. Returns how many were dropped."""
    n = 0
    for r in rows:
        if "nhs property services" in str(r.get("buyer") or "").lower() and listed(r) == ["North West"]:
            r["delivery_regions"], r["delivery_subregions"], r["buyer_region"], r["buyer_postcode"] = [], [], None, None
            n += 1
    return n


PORTAL_COUNTRY = {"pcs": "Scotland", "s2w": "Wales"}


def tender_place(n: dict, known: dict, key, wide_buyer) -> tuple[list[str], str]:
    """(a tender's regions, how: "", title, text (its description), buyer, portal or unknown)."""
    names = listed(n)
    if wide_buyer(n):
        got, how = county_regions(n.get("title")), "title"
        if not got:
            got, how = county_regions(n.get("description")), "text"
        if not got:   # batch P: a town or a full postcode says it too
            got, how = text_place(n, [])
        if not got:   # batch Q
            got, how = from_others(n, [], known, key, True)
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
        got, how = _batch_p(n, names, known, key, (n.get("lots") or 0) > 1)
        if not got:
            got, how = from_others(n, names, known, key, (n.get("lots") or 0) > 1)
        if got:
            return got, how
    if not names and n.get("source") in PORTAL_COUNTRY and not (n.get("buyer_region") and n["buyer_region"] != UK_WIDE):
        return [PORTAL_COUNTRY[n["source"]]], "portal"
    return names or ([n["buyer_region"]] if n.get("buyer_region") and not n.get("delivery_regions") else [UK_WIDE]), ""
