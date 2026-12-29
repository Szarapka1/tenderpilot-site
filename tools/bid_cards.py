"""The bid suggester, rules version (batch C3; design: design/bidly/BID-SUGGESTER-DESIGN.md A, B, C, F, G, H, I).

Code computes, words are filled from what it computed. For every tender in tenders.json this writes one card:

    data/bid-cards.json            every tender's card in short (verdict, confidence, tier, rung, range): Home and lists
    data/bid-cards/<file>.json     one tender's whole card: the ledger, the wording, the evidence (awards used, with
                                   links; awards set apart; how many were left out and why). Loaded on the tender page.

A card is the same JSON an AI layer will later fill (design D/E): verdict, confidence, rung, range, a LEDGER of every
number computed (each with an id), the evidence ids, caveats, and wording whose numbers are placeholders like
{stat:range_low} that the app fills from the ledger. The rules version writes the wording itself; it holds no literal
number (tools/test_bid_cards.py checks). Nothing here calls a model.

A. Comparables, a widening ladder (the first rung with at least MIN_N awards is used, and recorded):
   1 same work, same region, similar size, same buyer   2 drop the buyer   3a the whole country   3b all of the UK
   4a CPV division (not the same work), country          4b CPV division, all of the UK
   "Same work" = the tender's main CPV code shares its first 5 digits with one of the award's, or the award is tagged with
   one of the tender's core trades AND its own CPV code or title says so (a 9-trade framework tag is not enough).
   "Similar size" = the award's size (its buyer's own estimate, else its value) within SIZE_FACTOR either way of the
   tender's estimate; with no estimate there is no size rung (said so).
   Works only: every award is classed works / land / consultancy / supplies / services (work_class) and only awards of
   the tender's own class count; the others are counted by tag, never silently dropped.
   Set apart (listed as outliers, not used for figures): framework or DPS ceilings, multi-year term contracts, a value
   published for several lots at once. Duplicates (the same ocid and value; or the same buyer, title and value) are one.
   Until Public Contracts Scotland awards are in the rows (service pcs.py, batch D), Scottish cards say they are not.
B. Statistics: with the buyer's estimate, the ratio award / estimate of comparables whose own estimate is independent (a
   Contracts Finder award usually repeats its value as its "estimate": ratio exactly 1 is not an independent estimate);
   otherwise the award values. Log scale: centre = median, spread = 1.4826 x MAD. The centre and spread are shrunk towards
   the wider set's with weight n / (n + SHRINK_K); the 80% range is centre +- 1.2816 x CAL x spread x sqrt(1 + 1/n).
   SHRINK_K and CAL were chosen by a backtest on held-out real awards (backtest(); see BATCH-C3-REPORT.md).
C. Confidence: high / medium / low, from n, spread, recency, rung and whether the buyer gave an estimate. Code only.
F/G. Tiers: 'range' (>= MIN_N truly comparable awards, rung 1-3b, p75/p25 of the range <= MAX_SPREAD), 'wide' (enough
   awards, too spread: median only, low confidence), 'few' (fewer than MIN_N truly comparable: the CPV division's awards,
   median only, low confidence), 'none' (no price: fit and criteria advice only), 'framework' (a framework, call-off or
   term notice whose value is a ceiling or whose jobs are small and unguaranteed: never "Worth a bid", no range).
   Verdict go / maybe / no-go with plain reasons; the app may lower it for the visitor's own profile, never raise it.
H. backtest(): each held-out award with an independent estimate is priced from the others as if it were a tender; the
   share whose real value fell inside its 80% range is the hit rate.
I. Every claim cites the ledger or an award; 'proves' (what the data shows), 'suggests' (what it may mean) and 'cannot'
   (what public data does not hold) are kept apart.
Batch M (21 Dec 2026, Shane's live test):
   - every card says WHY its verdict is what it is, as a reason code (REASONS; the short card's "why"), with the framework's
     per-job cap ("cap") and "no work guaranteed" ("ng"): the app's one verdict function (N.verdict, app/js/nudge/fit.js)
     turns them into one line, the same on every screen;
   - other named work is not similar work: an award whose title names a distinct kind of work (OTHER_WORK: solar PV,
     demolition, facilities management, EV charging, lifts, asbestos, tree work, cleaning) that the tender's own title and
     text do not name is never a comparable (a shared CPV code put solar PV under roofing and demolition under drainage);
   - size outliers: with no estimate to size by, an award more than OUTLIER_X times above or below the middle of its rung
     is left out (a GBP 325m facilities contract is not a similar job);
   - a framework's comparables are SINGLE JOBS of the same work in its area (who really wins this work and what jobs pay);
     framework ceilings and term contracts are listed apart and never counted as similar;
   - the likely incumbent: the firm that last won the same work from the same buyer, when the awards show one.
Batch N (21 Dec 2026): the app's verdict (N.verdict) is decided by the visitor's trade, area, job size and the time left, not
by how well a price can be checked, so the card's own verdict here is only the price check's. The short card gained "fits": the
tender's trades that its title or main CPV code names; when neither names one, the main code is a general works code and it has
FITS_MOST trades or fewer, those its other CPV codes name. A trade only the description mentions is never a fit (review of N: a roofer got a Bid on "HVPS
Transformer Relocation", a design firm on "ICT infrastructure Managed Services"). A title that says laboratory testing, cleaning or grounds maintenance is a service even under a building
work code (SERVICE_TITLE; "Laboratory Services for Utility Core Sample Testing" was filed under 45111250 and got a Bid).
Batch P (22 Dec 2026): a shared code or trade is not enough for "similar". "HVPS Transformer Relocation" had a band at high confidence from
23 awards under 45232, a code that covers everything laid for pipelines and cables: tidal flaps, renal plant, culverts, car park
resurfacing. An award is now similar only when it also names the same kind of work (SUBJECTS, alike), read from its title (from its
description when the title names none). The others are counted and said, never priced with. With fewer than MIN_N similar awards there is
no band and the card says why; a tender whose own words name no kind of work gets none; one whose title names only general work
(repairs, refurbishment: a ward, a crane, a lighthouse) or none is given a middle at low confidence, never a band.
Independent review of batch P: specialist work (SPECIAL), new building, surveys, upkeep and advice are only like their own kind.
Batch Q (22 Dec 2026): awards that are not somebody's price for a job are never "similar": agency staff, Network Rail asset protection agreements,
diversions paid to the network's own owner, work given to another council (NOT_A_JOB, OWNER; their own class, counted and said); design, support
and advice filed under a building code (DESIGN_ONLY), and what a consultancy won (its name says so, or most of its awards are consultancy), are
consultancy. A longer path is not a house extension; sustainable drainage is its own kind; the likely incumbent did the same work and no other.
"""
from __future__ import annotations

import collections
import datetime as dt
import hashlib
import math
import re

MIN_N = 8                # fewer truly comparable awards: never a range (design G)
THIN_N = 20              # 8 to 19: "thin data", confidence at most medium
MAX_SPREAD = 3.0         # the range's own p75 / p25 above this: low confidence, no range (C2's rule, kept)
FEW_MIN = 3              # fewer than this even at the widest rung: no price at all
WINDOW_DAYS = 1095       # awards signed in the 36 months up to today
DENSE_FROM = "2025-01-01"  # batch F: the published data is dense only from 2025 (a few notices a month before), so nothing older is compared
SIZE_FACTOR = 3.0        # "similar size": within 3 times either way of the tender's estimate
SHRINK_K = 32            # shrinkage weight n / (n + k); chosen by backtest (export_data.py --backtest; BATCH-C3-REPORT.md)
CAL = 1.3                # spread multiplier; chosen by the same backtest so an 80% range holds about 80% of held-out awards
Z80 = 1.2816             # the normal quantile for an 80% central range
Z50 = 0.6745             # for the range's own quartiles (the MAX_SPREAD check)
RATIO_SAME = 0.005       # |award / estimate - 1| under this: the estimate is the award repeated, not an estimate
RATIO_SANE = (0.05, 20)  # an award outside 1/20 to 20 times its own estimate is a typing slip: not used as a ratio
MULTI_YEAR_DAYS = 730    # a contract longer than 2 years is a term contract: set apart from single jobs
BACKTEST_MIN = 100       # the backtest is quoted on a card only when it tested at least this many held-out awards
STALE_DAYS = 3           # the app says "last refreshed" when the data is older than this
TITLE_MAX = 90
EVIDENCE_MAX = 120       # the most awards listed in one card, newest first (the count is always the true one)
APART_MAX = 30           # the most set-apart awards listed
ENGLAND = ["North East", "North West", "Yorkshire and the Humber", "East Midlands", "West Midlands", "East of England",
           "London", "South East", "South West"]
MAX_REGIONS = 2          # a tender naming more regions is compared across the UK (N.MAX_REGIONS in the app)
OUTLIER_X = 20.0         # batch M: with no estimate, an award over 20 times above or below its rung's middle is a size outlier
FITS_MOST = 3            # batch N: with this many trades or fewer, and none in its title or main code, its other codes say which fit
FRAMEWORK_JOBS_MIN = 3   # batch M: a framework's comparable jobs: the narrowest place (region, country, UK) with at least this many
AGE_OLD_MONTHS = 18      # "half the similar awards are more than 18 months old": the median award is dated before the day
AGE_OLD_DAYS = 548       # 18 calendar months before today, in days (548 on 20 or 21 Dec 2026; 546 to 550 by the date): see age_old_days


def age_old_days(today: str, months: int = AGE_OLD_MONTHS) -> int:
    """Days from the same day `months` calendar months before `today` (the last day of the month when that month is shorter)."""
    t = dt.date.fromisoformat(today)
    y, m = divmod(t.year * 12 + (t.month - 1) - months, 12)
    m += 1
    last = (dt.date(y + (m == 12), m % 12 + 1, 1) - dt.timedelta(days=1)).day
    return (t - dt.date(y, m, min(t.day, last))).days


# Batch M: why a card's verdict is what it is (the short card's "why"); the app words each one (N.cardWhy).
REASONS = ("clear-price", "go", "framework", "not-works", "tight-budget", "spread", "unlike", "no-ratio", "few-awards", "closed", "abroad")
# Batch M: kinds of work an award's title can name that are not the same work as a tender that does not name them.
OTHER_WORK = [("solar PV", r"\bsolar\b|photo-?voltaic|\bPV\b"), ("demolition", r"\bdemoli"),
              ("facilities management", r"\b(?:hard|soft|total|integrated)\s+FM\b|facilit(?:y|ies)\s+management"),
              ("EV charging", r"\bEV\b|electric vehicle"), ("lifts", r"\blifts?\b|\belevators?\b|\bescalators?\b"),
              ("asbestos", r"asbestos"), ("tree work", r"\btree\s+(?:works?|surgery|felling|maintenance|management)|arboricult"),
              ("cleaning", r"\bcleaning\b")]
OTHER_RX = [(k, re.compile(rx, re.I)) for k, rx in OTHER_WORK]


def other_work(text: str) -> frozenset:
    """The kinds of OTHER_WORK a text names."""
    return frozenset(k for k, rx in OTHER_RX if rx.search(text or ""))

# Batch P: the kinds of work a title can name. Two notices are alike when they share one (alike). A kind of building (a school, a depot) is
# not a kind of work: a school's roof is not like a school's boiler.
SUBJECTS = [(k, re.compile(rx, re.I)) for k, rx in [
    ("roof", r"\b(?:re-?)?roof(?!top)\w*|\bslat(?:e|es|ing)\b|\bgutter|\bfascias?\b|\bsoffits?\b|\bleadwork|\brainwater goods"),
    ("external walls", r"\bcladding\b|\brainscreen|\brender(?:ing)?\b|\bEWI\b|\bexternal wall|\bfa[c\u00e7]ades?\b|\bre-?cladding"),
    ("insulation and retrofit", r"\binsulat|\bretrofit|\bdecarbon|\benergy efficien|\bSHDF\b|\bwarm homes\b|\bnet zero\b"),
    ("windows", r"\bwindows?\b|\bglaz(?:ing|ed)\b|\bcurtain wall|\brooflights?\b"), ("doors", r"(?<!tidal )(?<!flood )(?<!lock )(?<!fire )(?<!shield )(?<!roller )(?<!automatic )(?<!auto )(?<!sectional )\bdoors?\b(?! entry)|(?<!fire )\bdoorsets?\b"),
    ("powered doors", r"\b(?:roller|automatic|auto|sectional|power(?:ed)?(?: assisted)?) (?:\w+ )?(?:and \w+ )?doors?\b|\bshutters?\b"),
    ("fire doors", r"\bfire[- ]?(?:exit )?door"), ("fire alarms", r"\b(?:fire|smoke)[^.;]{0,20}(?:alarm|detect)"), ("fire suppression", r"\bsprinkler|\bsuppression|\bdry risers?|\bhydrants?\b"), ("dampers", r"\bdampers?\b"),
    ("fire risk assessment", r"\bfire risk"), ("fire safety", r"\bcompartmentation|\bfire[- ]?stopping|\bpassive fire|\bfire (?!station|doors?\b|alarms?|detect|risk|damper|suppression)\w*(?: \w+)? ?(?:works?|remed\w+|improvement\w*|safety|protection|upgrade\w*|break\w*|project)"),
    ("high voltage", r"\btransformers?\b|\bsub-?stations?\b|\bH\.?V\b|\bhigh voltage|\bswitch ?gear|\b\d+ ?kV\b"),
    ("electrical", r"\belectric(?!al vehicle| vehicle)\w*|\bre-?wir\w*|\bwiring\b|\bEICR|\bfixed wire|\bdistribution boards?|\bM ?& ?E\b|\bMEP\b|\bgenerators?\b|\bUPS\b"),
    ("lighting", r"(?<!street )(?<!street)\blighting\b|\bLEDs?\b|\bfloodlight|\b(?<!street )(?<!street)lights?\b"), ("street lighting", r"\bstreet ?light"), ("district heating", r"\bdistrict[- ]heating|\bheat networks?\b"),
    ("heating", r"\bheat(?:ing|ers?|)\b|\bboilers?\b|\bASHP|\bGSHP|\bradiators?\b|\bcalorifiers?\b|\bplant ?rooms?\b|\bLTHW\b|\bCHP\b|\bgas (?:servic|install|safety)|\bM ?& ?E\b|\bmechanical\b"),
    ("ventilation and cooling", r"\bventilat|\bair[- ](?:handling|con)|\bAHUs?\b|\bHVAC\b|\bchill(?:ers?|ed)\b|\bcooling\b|\bBMS\b|\bfume cupboard"),
    ("water services", r"\bplumb|\bpipe(?:work|line)|\bwater (?:hygiene|tanks?|mains?|heaters?|safety|treatment|services?|pumps?)|\bhot water|\blegionella|\bpump(?:s|ing)\b"),
    ("kitchens", r"\bkitchens?\b"), ("bathrooms and toilets", r"\bbathrooms?\b|\bshowers?\b|\bwashrooms?\b|\btoilets?\b|\bWCs?\b|\bwet ?rooms?\b|\bpublic conveniences?\b"),
    ("flooring", r"\bfloor(?:ing|s| cover)|\bcarpets?\b|\bvinyl\b|\btiling\b"), ("painting", r"\bpaint|\b(?:re-?)?decorat"), ("plastering", r"\bplaster|\bdry ?lin|\bceilings?\b|\bpartition"),
    ("drainage", r"\bdrain(?:s|age)?\b|\bsewers?\b|\bsewage\b|\bgull(?:y|ies)\b|\bmanholes?\b|\bseptic"), ("sustainable drainage", r"\bSuDS\b|\bsustainable (?:urban )?drainage|\brain ?gardens?\b|\bswales?\b|\battenuation\b"), ("culverts", r"\bculverts?\b"),
    ("rivers and coast", r"\bflood|\bweirs?\b|\briver|\bsluices?\b|\btidal\b|\bcoast(?:al)?\b|\bsea ?walls?\b|\bgroynes?\b|\bharbour|\bquays?\b|\bpiers?\b|\bslipways?\b|\bcanal|\brevetment|\bdredg"),
    ("bridges and structures", r"(?<!menai )(?<!acle )(?<!bridge )\bbridges?\b(?! (?:end|street|road|house|lane|school|primary|farm|hall|toilet|library|centre|surgery|community|estate|court|close|public|medical|park)\b)|\bfootbridges?\b|\bviaducts?\b|\bparapets?\b|\bunderpass|\bsubways?\b|\btunnels?\b"),
    ("retaining walls", r"\b(?:retaining|gabion|wing) walls?\b"),
    ("roads", r"\bre-?surfac|\bsurfacing\b|\bsurface (?:dressing|treatment)|\bcarriageways?\b|\bhighways?\b(?! england)|\bfootways?\b|\bpotholes?\b|\bpatching\b|\bjunctions?\b|\broundabouts?\b|\bkerb|\btraffic\b|\bcrossings?\b|\broad ?(?:markings?|works?|improvements?)|\bpublic realm\b"),
    ("paths", r"\bfoot ?paths?\b|\bpaths?\b|\bpathways?\b|\btow ?paths?\b|\bpaving\b|\bcycle ?(?:ways?|paths?|tracks?|routes?)\b|\bboardwalks?\b|\btrails?\b"),
    ("car parks", r"\bcar[- ]?parks?\b|\bcar[- ]?parking\b|\bparking\b"),
    ("play areas", r"\bplay(?:ground|grounds| ground| areas?| parks?| equipment| space)|\bskate|\bpump track|\bBMX\b"), ("sports pitches", r"\bpitch(?:es)?\b|\b3G\b|\bMUGA|\bmulti[- ]use games|\btennis|\bcourts?\b(?! house)|\bathletics track|\barena\b"),
    ("landscaping", r"\blandscap|\bplanting\b|\bgrounds? maintenance|\bparks?\b(?= (?:improvement|restoration|works))"), ("fencing", r"\bfenc(?:e|es|ing)\b|\bgates?\b|\brailings?\b|\bbollards?\b|\bbarriers?\b"),
    ("groundworks", r"\bgroundworks?\b|\bearthworks?\b|\bexcavat|\bfoundations?\b(?! (?:trust|stage))|\bpiling\b|\bremediation of land|\bsite clearance|\benabling works?"),
    ("structural repairs", r"\bstructural\b|\bunderpin|\bconcrete repair|\bsteelwork|\bsubsidence|\bRAAC\b"),
    ("masonry", r"\bbrick|\bmasonry|\bstone ?(?:work|repair|mason)|\b(?:re-?)?pointing\b|\bchimneys?\b"), ("conservation", r"\bconservation\b|\brestoration\b|\bheritage\b|\blisted building"), ("damp and mould", r"\bdamp\b|\bmould\b"),
    ("scaffolding", r"\bscaffold"), ("demolition", r"\bdemoli|\bstrip[- ]out|\bsoft strip"), ("asbestos", r"\basbestos"), ("solar", r"\bsolar\b|\bphoto-?voltaic|\bPV\b"), ("EV charging", r"\bEV\b|\belectric(?:al)? vehicle"),
    ("lifts", r"\blifts?\b|\belevators?\b|\bescalators?\b|\bhoists?\b"), ("security", r"\bCCTV\b|\baccess control|\bintruder|\bsecurity\b|\bdoor entry|\balarms?\b(?<!fire alarm)(?<!fire alarms)"),
    ("adaptations", r"\badapt(?:at)?ions?\b|\blevel[- ]access|\bdisabled\b|\bDFG\b"), ("signs", r"\bsign(?:s|age)\b"), ("trees", r"\btrees?\b|\barboricult|\bwoodland|\bforestry\b"), ("swimming pools", r"\bswimming|\bpools?\b"),
    ("cleaning", r"\bclean(?:ing|sing)?\b"), ("catering equipment", r"\bcatering\b"), ("furniture", r"\bfurniture\b"),
    ("new building", r"\bnew[- ]build|(?<!path )(?<!way )(?<!cemetery )(?<!drainage )(?<!cable )(?<!network )(?<!pot )(?<!line )(?<!route )(?<!track )(?<!trail )(?<!contract )(?<!month )(?<!year )(?<!term )(?<!interim )(?<!slab )\bextensions?\b(?! (?:of|to) (?:contract|term|(?:a |the )?(?:foot|cycle)?(?:path|way))|(?: \w+)? services?\b)|\bmodular\b|\berection\b|\bconstruction of (?:a |an |the |\d+ )?(?:\w+ ){0,4}?(?:homes?|houses?|dwellings?|flats|apartments|bungalows|building|school|centre|facility|unit|block|studio|hall|hub)|\b\d+ (?:\w+ ){0,3}?(?:homes|houses|dwellings|flats|apartments|bungalows)\b|\bnew (?:\w+ ){0,3}?(?:homes|houses|building|school|centre|facility|block|hall|classrooms?|pavilion)\b|\bhousing development|\bdevelopment of\b"),
    ("ground investigation", r"\b(?:ground|site|geotechnical|geo-?environmental) investigat|\bboreholes?\b"), ("land surveys", r"\btopograph|\bGPR\b|\butilit(?:y|ies) (?:\w+ )?survey|\bgeophysic"), ("stock surveys", r"\bstock (?:condition )?surveys?\b|\bstock conditions?\b|\bdisrepair\b|\bdilapidation"), ("marine surveys", r"\b(?:marine|subtidal|benthic|bathymetr\w*|seismic|vessel|reef|intertidal|seabed|hydrographic)\b(?=.{0,60}\b(?:surveys?|monitoring)\b)"),
    ("surveys", r"\bsurveys?\b|(?<!quantity )\bsurveying\b|\binspections?\b|\b(?:building|condition|structural|fabric) assessments?\b"), ("ecology", r"\becolog|\bhabitat|\bbiodivers|\bwildlife"), ("archaeology", r"\barchaeolog"),
    ("architecture", r"\barchitect"), ("project management", r"\bproject manage|\bemployer.?s agent|\bclerk of works|\bcontract administ|\bquantity survey|\bcost (?:consult|manage)|\bQS\b|\bprincipal designer|\bCDM\b"),
    ("engineering design", r"\bengineering (?:services|design|consult)|\bstructural engineer|\bcivil engineer|\bdetailed design|\bmulti-?disciplin"), ("planning studies", r"\bmaster ?plan|\bfeasibility|\bplanning (?:advice|consult|services)|\blocal plan|\bviability|\bstrateg(?:y|ic)\b|\btransport (?:model|assess|study)|\bflood risk"),
    ("valuation", r"\bvaluations?\b|\bvaluer"), ("testing", r"\btest(?:s|ing)\b"), ("training", r"\btraining\b"), ("software and data", r"\bsoftware\b|\bdata\b|\bdigital\b|\bmodelling\b|\bIT\b"),
    ("refurbishment", r"\b(?:re)?furb\w*|\brefurb|\bfit[- ]?out|\bremodel|\bre-?config|\balterations?\b|\bconversions?\b|\brenovat|\brefit\b|\bredevelop"),
    ("repairs and maintenance", r"\brepairs?\b|\bmaintenance\b|\bvoids?\b|\bresponsive\b|\bminor works\b|\bremedial\b|\bPPM\b")]]
# Independent review of batch P: a shared word was still not the same work: highway tree works priced from resurfacing, a skatepark
# "extension" from house extensions, fire dampers from fire doors, boiler servicing from boiler replacements, public toilets at Menai Bridge from
# bridges, a heating consultant from heating installers.
# SPECIAL: work a specialist does. When either title names one, the two must share one. BOTH: when one title names it, the other must too.
SPECIAL = frozenset({"solar", "EV charging", "demolition", "asbestos", "lifts", "trees", "play areas", "sports pitches", "swimming pools", "fire doors", "fire alarms", "fire suppression", "dampers",
                     "fire risk assessment", "fire safety", "high voltage", "district heating", "street lighting", "powered doors", "security", "cleaning", "scaffolding", "ecology", "archaeology", "land surveys",
                     "ground investigation", "catering equipment", "furniture", "signs", "software and data", "training", "testing", "valuation", "adaptations", "bathrooms and toilets", "kitchens", "damp and mould", "sustainable drainage", "retaining walls", "stock surveys", "marine surveys"})
UPKEEP, ADVICE = "~upkeep", "~advice"
BOTH = frozenset({"new building", "surveys", UPKEEP, ADVICE})
# looking after something that is there (servicing, planned maintenance) and not also putting a new one in; and advising on a job, not doing it
_UPKEEP = re.compile(r"\bservicing\b|\bmaint(?:enance|ain)\b|\bPPM\b|\bpreventati?ve\b|\binspections?\b|\bservice (?:contract|and repair)|\bheating support\b|\bgrass cutting\b|\bqtr\b|\bquarter(?:ly)?\b|\binterim\b(?=.*\b(?:contract|repairs?|works)\b)", re.I)
_NEW_ONE = re.compile(r"\breplac|\binstall|\brefurb|\bupgrad|\brenew|\bnew\b|\bconstruct|\bresurfac|\bimprovement|\bplanned maintenance\b(?! prevent)|\bcyclical\b|\bcapital\b", re.I)
_ADVICE = re.compile(r"\bconsultan|\bdesign team|\barchitect|\bsurveyor|\bquantity survey|\bemployer.?s agent|\bproject manage|\bengineering (?:services|consult|team)|\b(?:design|professional|advisory) services|\bfeasibility|\bmaster ?plan|\bdetailed design\b(?! (?:and|&) (?:build|construct))|\bRIBA\b", re.I)
GENERAL_SUBJECTS = frozenset({"refurbishment", "repairs and maintenance", "planning studies", UPKEEP, ADVICE})   # they say how much is done, not what to


def subjects(title: str, desc: str = "") -> frozenset:
    """The kinds of work a notice names: its title's, or its description's when the title names none."""
    got = frozenset(k for k, rx in SUBJECTS if rx.search(title or "")) or frozenset(k for k, rx in SUBJECTS if rx.search(desc or ""))
    flags = {UPKEEP} if _UPKEEP.search(title or "") and not _NEW_ONE.search(title or "") else set()
    return got | flags | ({ADVICE} if _ADVICE.search(title or "") else set()) if got else got


def names_work(title: str) -> bool:
    """Does a tender's title name a kind of work, more than that there is some (GENERAL_SUBJECTS)? Without that no band is given: a mention in
    the description is not what the job is."""
    return any(rx.search(title or "") for k, rx in SUBJECTS if k not in GENERAL_SUBJECTS)


def alike(f: dict, r: dict) -> bool:
    """The award does the same kind of work as the tender: they share a named kind; two notices that both name only general work
    (repairs, refurbishment) share that; general work and a named kind are not alike."""
    a, b = f.get("subj") or frozenset(), r.get("subj") or frozenset()
    if (a ^ b) & BOTH:
        return False
    if a - GENERAL_SUBJECTS:
        # review of batch Q: a package of three or more named kinds ("flat roof replacement, thermal insulation upgrades, windows replacement and ... solar")
        # is not like an award for one of them alone (it was priced from solar panels only)
        if len(a - GENERAL_SUBJECTS - BOTH) >= 3 and len(a & b - GENERAL_SUBJECTS - BOTH) < 2:
            return False
        if (a | b) & SPECIAL:
            return bool(a & b & SPECIAL)
        return bool((a & b) - GENERAL_SUBJECTS)
    return bool((a & b) - {UPKEEP, ADVICE}) and not b - GENERAL_SUBJECTS


RUNGS = {"1": "the same work, region, size and buyer", "2": "the same work, region and size",
         "3a": "the same work and size in the same country", "3b": "the same work and size, all of the UK",
         "4a": "the same CPV division in the same country", "4b": "the same CPV division, all of the UK"}
TRUE_RUNGS = ("1", "2", "3a", "3b")


def rung_words(rung: str, sized: bool) -> str:
    """The rung in words; without the buyer's estimate there is no size to match, so "size" is not claimed."""
    w = RUNGS[rung]
    return w if sized else w.replace(", size and buyer", " and buyer").replace(", region and size", " and region").replace(" and size", "")

# ── classing a notice: works, land, consultancy, supplies or services ──
LAND = re.compile(r"\bacqui(?:re|sition|ring)\b(?!.{0,30}\b(?:data|lidar|survey))|\bpurchase of (?:the )?(?:land|homes|houses|propert|dwellings|units|sites?)\b|"
                  r"\b(?:land|property|asset|site) (?:disposal|sale)\b|\bdisposal of (?:land|propert|sites?)\b|\bs106 (?:homes|units|dwellings|housing)\b|"
                  r"\b(?:lease|leasing) of (?:land|premises|propert)", re.I)
CONSULT = re.compile(r"\bconsultan\w*|\bsurvey(?:s|ing|or|ors)?\b|\bassessments?\b|\bfeasibility\b|\bprofessional services\b|\badvis[eo]r\w*|"
                     r"\barchitect\w*|\bquantity survey|\bproject manage\w*|\bclerk of works\b|\bprincipal designer\b|\bdesign team\b|"
                     r"\bengineering services\b|\bdue diligence\b|\bmonitoring\b|\bcontract administration\b|\binspections?\b|\bstud(?:y|ies)\b", re.I)
WORKS_WORDS = re.compile(r"\b(?:repairs?|remedia\w*|works?|install\w*|replac\w*|refurbish\w*|construct\w*|redevelop\w*|upgrad\w*|"
                         r"re-?roof\w*|demoli\w*|retrofit\w*|fit[- ]?out|resurfac\w*|maintenance|scaffold\w*|tree fell\w*|development scheme)\b", re.I)
SUPPLY = re.compile(r"\bsupply\b|\bsupplies\b|\bpurchase\b|\bdelivery of\b(?!.{0,40}\b(?:schemes?|projects?|programmes?|works?)\b)|\bequipment\b|\bgoods\b|\bmaterials\b|\bfleet\b|\bvehicles?\b|\bfurniture\b", re.I)
SERVICE_DIVS = {"55", "60", "63", "64", "65", "66", "75", "77", "80", "85", "90", "92", "98"}
# Batch N: a service whatever its code, unless the rest of the title names building work ("Gutter cleaning and roof repairs").
SERVICE_TITLE = re.compile(r"\blaborator(?:y|ies)\b(?=.{0,40}\b(?:services?|test))|\b(?:sample|materials?|core) testing\b|"
                           r"\b(?:street |environmental |window |gutter |deep |void )?clean(?:ing|sing)\b|\bgrounds? maintenance\b|\bgrass[- ]cutting\b|\bmowing\b", re.I)
# Review of batch N: new homes filed under a site-preparation code ("Design and Construction of 39 Affordable Homes", 45111000)
# are General building, not the groundworker's job; and codes under 713 that are not design or surveying work.
NEW_HOMES = re.compile(r"\b(?:construct\w*|build(?:ing)?|erection|new[- ]build|development)\b.{0,60}\b(?:homes|houses|housing|dwellings|apartments|flats|bungalows)\b|"
                       r"\bhousing development\b|\bnew[- ]build\b", re.I)
ENABLING = {"groundworks", "demolition"}
# codes that carry a trade's tag but do not bear it out: energy, telecoms, health and safety and technical services for design;
# plant maintenance, heating mains, substations and water treatment for civils and drainage ("Gas Detection Plant" servicing)
NOT_BORNE = {"design-surveying": ("71314", "71316", "71317", "71356"), "civils": ("45251", "45259", "45232141", "4523222", "45232430"), "drainage": ("45232430",),
             # fire doors and dampers sit under the fencing codes (4534); repair of plant and equipment is not building repairs; archaeology is not groundworks
             "fencing": ("45343",), "repairs-maintenance": ("50710", "50711", "50712", "50720", "50730", "50800"), "groundworks": ("45112450",)}
# "refurbishment" of these is not a fit-out ("D60 Crane Refurbishment", "Refurbishment of Eight Wooden Groynes")
NOT_FIT_OUT = re.compile(r"\b(?:cranes?|groynes?|white goods?|pump(?:ing)? stations?|bridges?|fountains?|play (?:areas?|parks?|grounds?)|playgrounds?|pitch(?:es)?|MUGA|courts? resurfac\w*)\b", re.I)
# Batch Q: design or advice whatever its code and whatever job it is for ("Elsecar Heritage Design Support for Drainage Works", "Support services for
# Priory Drive footbridge removal", "Bell Weir Refurbishment - ECC PM"); never "Design and Build" or "design, supply and install".
DESIGN_ONLY = re.compile(r"\bgraphic design\b|\bfees\b|\bdesigns?\s+(?:support|services?|advice|works?|team|consult\w*|fees?|commission|stage|review|specialist|requirements?|requirment|note|replacement)\b(?!\s*(?:and|&|,)\s*(?:build|construct|install|enabling))|"
                         r"\bdesigns?\s*(?:(?:-\s*)?20\d\d|only|to RIBA|\(phase|$)|\bdetailed designs?\b(?!\s*(?:and|&|,|/))|\bpost[- ]FBC\b|\b(?:SOC|OBC)[- ](?:OBC|FBC)\b|\b(?:construction stage|construction design|technical) support\b|"
                         r"\bsupport(?:ing)? services (?:for|to)\b|\bservices related to (?:the )?|\btechnical approval\b|\bconsultation for\b|\bECC PM\b|\bcost manager\b|\bprincipal designer\b|\bCDM\b|\bQS\b|\bRIBA stages?\b|\bconsultancy\b(?!.*\band (?:\w+ )?(?:works?|remed\w+|install\w*|repairs?)\b)|\bretrofit (?:assessor|coordinator)", re.I)
GI_TITLE = re.compile(r"(?:^|- )GI\b|\bGI (?:works?|survey)\b")   # ground investigation, as National Highways writes it
CONSULT_FIRM = re.compile(r"\bconsult(?:ants?|ing|ancy)\b|\barchitects?\b|\barchitecture\b|\bsurveyors?\b", re.I)
FIRM_MIN, FIRM_SHARE = 5, 0.7   # a winner is a consultancy when at least this many of its awards are consultancy, and this share of them
# Batch Q: an award nobody priced against others: people hired, an agreement, a fee, a diversion its owner does itself
AGENCY = re.compile(r"\bagency (?:staff|workers?|labour)\b", re.I)
AGENCY_SHARE = 0.3   # a winner that supplies agency staff (FIRM_MIN awards say so, and this share of all it won): its "Project Manager" is a person too
NOT_A_JOB = re.compile(r"\bagency (?:staff|workers?|labour)\b|\blabour(?:[- ]only)? resource\b|\bprovision of labour\b|\bsecond(?:ment|ee)s?\b|\brecruitment\b|\btemporary (?:staff|workers)\b|\bstaffing\b|\basset protection\b|\b(?-i:B?APA)\b|"
                       r"\b(?:diversion|connection|costs?|service level|hosting|licen[cs]e|overage|development|funding|grant|adoption|pre-?construction services?) agreement\b|\bPCSA\b|\beasement\b|\bwayleaves?\b|^contribut|\bcontribution (?:to|towards)\b|"
                       r"\bpayment for\b|\babortive\b|\butility (?:diversions?|divisions?)\b|\bDCO (?:interface|consultation|examination|application)\b|\bdevelopment consent order\b", re.I)
OWNER = re.compile(r"^(?:the )?(?:network rail|national grid|uk power networks|northern powergrid|sp energy|scottish ?power|electricity north west|western power distribution|cadent|sgn\b|southern gas network|scotland gas network|northern gas networks|wales (?:&|and) west util|"
                   r"(?:bt )?openreach|british telecom|virgin media|vodafone|c\.? ?a\.? telecom|thames water|yorkshire water|united utilities water|severn trent water|anglian water|southern water|south west water|wessex water|northumbrian water|affinity water|"
                   r"d[wr\u0175]+ cymru|welsh water|scottish water|(?:the )?environment agency)|\bcouncil\b(?!.*\b(?:ltd|limited)\b)", re.I)
CONSULT_DIVS = {"71", "72", "73", "79"}
WORKS_DIVS = {"45", "50", "51"}
COUNT_WORDS = {"notjob": "agreements, fees and agency staff", "works": "building work awards", "land": "land or property purchases", "consultancy": "consultancy or survey awards",
               "supplies": "supply contracts", "services": "service contracts"}
CLASS_WORDS = {"notjob": "an agreement or staff, not a job", "works": "building work", "land": "land or property purchase", "consultancy": "consultancy, design or surveys",
               "supplies": "supplies (goods, not work)", "services": "services, not building work"}


def work_class(title: str, desc: str, cpvs: list) -> str:
    """works / land / consultancy / supplies / services, from the main CPV code and the title (the description only when
    there is no code). Buyers often file works under a supplies or consultancy code, so the title's words can move a
    notice to works (and a works code's title saying only "survey" or "consultant" moves it to consultancy)."""
    div = str((cpvs or [""])[0] or "")[:2]
    t = title or ""
    works, consult = bool(WORKS_WORDS.search(t)), bool(CONSULT.search(t))
    if div == "70" or LAND.search(t):
        return "land"
    if DESIGN_ONLY.search(t) or GI_TITLE.search(t):   # batch Q
        return "consultancy"
    if SERVICE_TITLE.search(t) and not WORKS_WORDS.search(SERVICE_TITLE.sub(" ", t)):
        return "services"
    if div in CONSULT_DIVS:
        return "works" if works and not consult else "consultancy"
    if consult and not works:
        return "consultancy"
    if div in WORKS_DIVS:
        return "works"
    if div in SERVICE_DIVS:
        return "works" if works and not re.search(r"\bmaintenance\b", t, re.I) else "services"
    if re.fullmatch(r"\d\d", div) and div < "45":
        return "supplies" if SUPPLY.search(t) and not works else "works"
    if not div and CONSULT.search(desc or "") and not WORKS_WORDS.search((desc or "")[:300]):
        return "consultancy"
    return "works"


# ── the shape of a notice: one job, a multi-year term contract, or a framework / call-off arrangement ──
FRAMEWORK_TEXT = re.compile(r"framework agreement|\bestablish\w*(?: of)? (?:a|the|an) [^.]{0,60}framework|\bcall[- ]offs?\b|\bdynamic purchasing\b|"
                            r"\bmini[- ]competition|\bno (?:specific )?guarantee|\bnot guarantee|\bas[- ]required basis\b|\bschedule of rates\b|"
                            r"\bmaximum individual value\b|\bindividual (?:job|order|project|works?)s? (?:of )?up to\b", re.I)
TERM_TEXT = re.compile(r"\bterm (?:contract|contractor|maintenance)\b|\bmeasured term\b|\bcycli(?:c|cal)\b|"
                       r"\b(?:over|for) (?:a period of )?(?:three|four|five|six|seven|3|4|5|6|7) years\b|\b(?:three|four|five|3|4|5)[- ]year (?:contract|term|period|programme)\b", re.I)
YEARS = re.compile(r"\b20(\d\d)\s*(?:-|\u2013|/|to)\s*(?:20)?(\d\d)\b")


MONEY = r"(?:GBP|£)\s?(\d[\d,]*(?:\.\d+)?)\s*(k|K|m|M|million)?"
JOB_CAP = re.compile(r"(?:maximum individual value|individual (?:job|order|project|works?)s? (?:value )?(?:of )?up to|jobs? (?:valued |of )?up to|"
                     r"up to a maximum (?:individual )?value of|each (?:job|order) (?:up to|not exceeding|below))\s*(?:of\s*)?" + MONEY, re.I)
ANNUAL = re.compile(r"annual (?:spend|value|budget)[^.£]{0,60}?" + MONEY + r"(?:\s*(?:-|\u2013|to)\s*(?:GBP|£)?\s?(\d[\d,]*(?:\.\d+)?)\s*(k|K|m|M|million)?)?", re.I)
WEIGHTS = re.compile(r"(?:(price|cost|commercial|quality|technical|social value)\D{0,12}(\d{1,2}(?:\.\d)?)\s?%|(\d{1,2}(?:\.\d)?)\s?%\s*(price|cost|commercial|quality|technical|social value))", re.I)


def money(num: str, unit: str | None) -> float:
    v = float(num.replace(",", ""))
    u = (unit or "").lower()
    return v * 1e3 if u == "k" else v * 1e6 if u in ("m", "million") else v


def notice_facts(title: str, desc: str) -> dict:
    """What a tender notice itself says about how the work comes: framework/call-off wording, a per-job cap, the annual
    spend, the award weighting. Only what the text states; nothing is guessed."""
    text = (title or "") + " . " + (desc or "")
    span = max([int(b) - int(a) for a, b in YEARS.findall(text) if 0 < int(b) - int(a) < 15] or [0])
    f = {"framework": bool(re.search(r"\bframework\b|\bDPS\b", title or "", re.I) or FRAMEWORK_TEXT.search(text)),
         "term": bool(TERM_TEXT.search(text)) or span >= 2}
    m = JOB_CAP.search(text)
    if m:
        f["job_cap"] = money(m.group(1), m.group(2))
    m = ANNUAL.search(text)
    if m:
        f["annual_low"] = money(m.group(1), m.group(2))
        if m.group(3):
            f["annual_high"] = money(m.group(3), m.group(4) or m.group(2))
    if re.search(r"\bno (?:specific )?guarantee|\bnot guarantee", text, re.I):
        f["no_guarantee"] = True
    w = {}
    for m in WEIGHTS.finditer(text):
        name = (m.group(1) or m.group(4)).lower()
        val = float(m.group(2) or m.group(3))
        key = "price" if name in ("price", "cost", "commercial") else "quality" if name in ("quality", "technical") else "social"
        w.setdefault(key, val)
    if "price" in w or "quality" in w:
        f["weights"] = w
    return f


def stated_split(criteria: list) -> dict | None:
    """29 Dec 2026: the price and quality split from the notice's own list of award criteria, or None when the list does
    not make one: every criterion is price, cost or quality with a weight, both sides are there and they add up to 100.
    Anything else (lots weighted differently, an order of importance, one criterion named "60:40") is not guessed at."""
    total = {"price": 0.0, "quality": 0.0}
    for c in criteria or []:
        kind, w = str(c.get("type") or "").lower(), c.get("weight")
        if kind not in ("price", "cost", "quality") or not isinstance(w, (int, float)) or w <= 0:
            return None
        total["quality" if kind == "quality" else "price"] += w
    if not (total["price"] and total["quality"]) or abs(total["price"] + total["quality"] - 100) > 0.01:
        return None
    return {k: round(v, 2) for k, v in total.items()}


# ── preparing award rows ──
def sig(code: str) -> str:
    """A CPV code without its trailing zeros (45261910 -> 4526191, 45000000 -> 45): how specific it really is."""
    c = re.sub(r"0+$", "", str(code or "")[:8])
    return c if len(c) >= 2 else str(code or "")[:2]


def cpv5(codes) -> set:
    return {sig(c)[:5] for c in codes or [] if len(sig(c)) >= 5}


def day(v) -> str:
    d = str(v or "")[:10]
    return d if re.fullmatch(r"\d{4}-\d{2}-\d{2}", d) else ""


def norm(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", str(s or "").lower()).strip()


def country(regions: list) -> str:
    named = [r for r in regions or [] if r and r not in ("UK-wide",)]
    if not named:
        return ""
    cs = {"England" if r in ENGLAND else r for r in named}
    return cs.pop() if len(cs) == 1 else ""


def strong_trades(trades: list, codes: list, title: str, tax: dict) -> set:
    """The award's trades that its own CPV code or title confirm (not only a tag from a long list). Without the service's
    trade list (a test folder), the award's own tags are taken as they are."""
    if not tax:
        return set(trades or [])
    out = set()
    for tr in trades or []:
        cpv_p, rx = tax.get(tr, ((), None))
        if any(str(c).startswith(p) for c in codes or [] for p in cpv_p) or (rx is not None and rx.search(title or "")):
            out.add(tr)
    return out


def years_between(a: str, b: str) -> int | None:
    try:
        return (dt.date.fromisoformat(b[:10]) - dt.date.fromisoformat(a[:10])).days
    except (TypeError, ValueError):
        return None


def consultancies(rows: list) -> set:
    """Batch Q: the winners whose own awards are mostly consultancy (Mason Clark, Ove Arup: their names do not say it, their awards do)."""
    seen: dict = collections.defaultdict(collections.Counter)
    for r in rows:
        if r["winner"]:
            seen[norm(r["winner"])][r["cls"] == "consultancy"] += 1
    return {w for w, c in seen.items() if c[True] >= FIRM_MIN and c[True] >= FIRM_SHARE * sum(c.values())}


def prepare(awards: list, today: str, abroad, tax: dict) -> tuple[list, dict]:
    """Award rows as the suggester reads them, each with its class, shape and features; plus counts of what was left out.
    Rows: exported awards.json rows (main() adds _cpvs and _lots from the stored notice; a test row may lack them)."""
    window_from = max((dt.date.fromisoformat(today) - dt.timedelta(days=WINDOW_DAYS)).isoformat(), DENSE_FROM)
    left = collections.Counter()
    rows = []
    for a in awards:
        d = day(a.get("date"))
        if not d or d > today or d < window_from:
            left["outside the 36 months"] += 1
            continue
        if a.get("currency") and a["currency"] != "GBP":
            left["another currency"] += 1
            continue
        if abroad.search(" ".join([a.get("title") or "", a.get("description") or "", a.get("buyer") or ""])):
            left["work outside the UK"] += 1
            continue
        codes = [c for c in (a.get("_cpvs") or ([a["cpv"]] if a.get("cpv") else [])) if re.fullmatch(r"\d{8}", str(c)[:8])]
        v = a.get("value") if isinstance(a.get("value"), (int, float)) and not isinstance(a.get("value"), bool) and a["value"] > 0 else None
        est = a.get("estimate") if isinstance(a.get("estimate"), (int, float)) and a.get("estimate", 0) > 0 else None
        title = a.get("title") or ""
        span = years_between(a.get("contract_start") or "", a.get("contract_end") or "")
        shape = "framework" if a.get("framework") else "term" if (span and span > MULTI_YEAR_DAYS) or re.search(r"\bterm (?:contract|maintenance)\b|\bmeasured term\b", title, re.I) else "job"
        multi_lot = (a.get("_lots") or 0) > 1 and not re.search(r":ocds-[^:]+:.+$", str(a.get("id") or ""))
        r = {"id": a.get("id"), "title": title, "buyer": a.get("buyer") or "", "bnorm": a.get("buyer_id") or norm(a.get("buyer")), "winner": (a.get("suppliers") or [""])[0] or "",
             "value": v, "counted": bool(a.get("counted")) and v is not None, "date": d,
             "published": a.get("value_published") if isinstance(a.get("value_published"), (int, float)) and not isinstance(a.get("value_published"), bool) else None, "url": a.get("url") or "", "source": a.get("source") or "",
             "regions": [x for x in a.get("regions") or [] if x and x != "UK-wide"], "codes": codes, "c5": cpv5(codes), "div": (codes[0][:2] if codes else ""),
             "cls": work_class(title, a.get("description") or "", codes), "shape": "lots" if multi_lot and shape == "job" else shape,
             "strong": strong_trades(a.get("trades"), codes, title, tax), "bids": a.get("bids") if isinstance(a.get("bids"), int) else None,
             "price_weight": a.get("price_weight") if isinstance(a.get("price_weight"), (int, float)) else None,
             "ocid": (re.search(r"(ocds-[a-z0-9]+-[a-z0-9-]+?)(?::|$)", str(a.get("id") or "")) or [None, ""])[1], "kinds": other_work(title), "subj": subjects(title, a.get("description") or "")}
        r["country"] = country(r["regions"])
        r["est"] = None
        if est and v:
            ratio = v / est
            if abs(ratio - 1) >= RATIO_SAME and RATIO_SANE[0] <= ratio <= RATIO_SANE[1]:
                r["est"] = est
        r["size"] = r["est"] or v
        rows.append(r)
    firms = consultancies(rows)   # batch Q
    staff, all_won = collections.Counter(norm(r["winner"]) for r in rows if AGENCY.search(r["title"])), collections.Counter(norm(r["winner"]) for r in rows)
    staff = {w for w, k in staff.items() if w and k >= FIRM_MIN and k >= AGENCY_SHARE * all_won[w]}
    for r in rows:
        if NOT_A_JOB.search(r["title"]) or OWNER.search(r["winner"]) or norm(r["winner"]) in staff:
            r["cls"] = "notjob"
        elif r["cls"] in ("works", "services") and (CONSULT_FIRM.search(r["winner"]) or norm(r["winner"]) in firms) and not LAND.search(r["title"]):
            r["cls"] = "consultancy"
    # one row per award: the same ocid and value, or the same buyer, title and value (UK6 + UK7, old and new rows).
    # Batch G: a value under GBP 1,000 is no value (tools/export_data.py MIN_CONTRACT_VALUE), but the published figure
    # (value_published) still tells rows apart here, as before: the 17 lots of one framework notice (Dalmuir Park Housing
    # Association, 048326-2026, GBP 22 to GBP 62.50 each) stay 17 awards instead of becoming one.
    keep, seen, dup = [], {}, 0
    rows.sort(key=lambda r: r["date"], reverse=True)
    for r in sorted(rows, key=lambda r: (r["est"] is None, not r["winner"])):
        same = r["value"] or r["published"] or 0
        keys = [("t", r["bnorm"], norm(r["title"]), round(same))]
        if r["ocid"]:
            keys.append(("o", r["ocid"], round(same)))
        if any(k in seen for k in keys):
            dup += 1
            continue
        for k in keys:
            seen[k] = 1
        keep.append(r)
    left["duplicates merged"] = dup
    keep.sort(key=lambda r: (r["date"], str(r["id"])), reverse=True)
    return keep, dict(left)


# ── one tender ──
def tender_features(t: dict, tax: dict) -> dict:
    codes = [c for c in (t.get("_cpvs") or ([t["cpv"]] if t.get("cpv") else [])) if re.fullmatch(r"\d{8}", str(c)[:8])]
    named = [r for r in t.get("regions") or [] if r and r not in ("UK-wide", "Outside the UK")]
    if len(named) > MAX_REGIONS:
        named = []
    main = codes[0] if codes else ""
    core = [tr for tr in t.get("trades") or [] if any(main.startswith(p) for p in tax.get(tr, ((), None))[0])] if main else []
    if not core:
        core = [tr for tr in t.get("trades") or [] if tax.get(tr, ((), None))[1] is not None and tax[tr][1].search(t.get("title") or "")]
    if not core and len(t.get("trades") or []) <= 2 and not tax:
        core = list(t.get("trades") or [])
    tags = t.get("trades") or []
    borne = lambda tr, c: any(c.startswith(p) for p in tax.get(tr, ((), None))[0]) and not c.startswith(NOT_BORNE.get(tr, ("-",)))   # noqa: E731
    by_code = {tr for tr in tags if main and borne(tr, main)}
    by_title = {tr for tr in tags if tax.get(tr, ((), None))[1] is not None and tax[tr][1].search(t.get("title") or "")}
    if "building" in tags and NEW_HOMES.search(t.get("title") or ""):
        by_title.add("building")
        by_code -= ENABLING
    if NOT_FIT_OUT.search(t.get("title") or "") or (main and main[:2] not in ("45", "50")):
        by_title.discard("fit-out")
    named_fits = by_code | by_title
    if not named_fits and len(tags) <= FITS_MOST and main[:2] == "45" and len(sig(main)) <= 3:   # a general works code: the others say
        named_fits = {tr for tr in tags if any(borne(tr, c) for c in codes[1:])}
    fits = [tr for tr in tags if not tax or tr in named_fits]
    facts = notice_facts(t.get("title") or "", t.get("description") or "")
    split = stated_split(t.get("_criteria"))   # the notice's own criteria list, when the full notice was read, comes first
    if split:
        facts["weights"] = split
    facts["criteria_listed"], facts["ai_read"] = bool(t.get("_criteria")), bool(t.get("_ai_read"))
    v = t.get("value") if isinstance(t.get("value"), (int, float)) and t.get("value", 0) > 0 else None
    shape = "framework" if facts["framework"] or facts.get("job_cap") else "term" if facts["term"] else "job"
    return {"codes": codes, "c5": sig(main)[:5] if len(sig(main)) >= 5 else "", "div": main[:2], "core": core, "fits": fits, "regions": named,
            "country": country(named), "est": v, "bnorm": t.get("buyer_id") or norm(t.get("buyer")), "cls": work_class(t.get("title") or "", t.get("description") or "", codes),
            "shape": shape, "facts": facts, "lots": t.get("lots") or 0, "kinds": other_work((t.get("title") or "") + " . " + (t.get("description") or "")),
            "subj": subjects(t.get("title") or "", t.get("description") or ""), "named": names_work(t.get("title") or "")}


def same_kind(f: dict, r: dict) -> bool:
    """Batch M: the award names no other kind of work (OTHER_WORK) that the tender does not name."""
    return not (r.get("kinds") or frozenset()) - f.get("kinds", frozenset())


def same_work(f: dict, r: dict) -> bool:
    return bool((f["c5"] and f["c5"] in r["c5"]) or (set(f["core"]) & r["strong"]))


class Pool:
    """The rows of one class (newest first), indexed by CPV class, confirmed trade and CPV division."""

    def __init__(self, rows: list):
        self.rows = rows
        self.pos = {id(r): i for i, r in enumerate(rows)}
        self.c5, self.trade, self.div, self.div_named = (collections.defaultdict(list) for _ in range(4))
        for r in rows:
            for c in r["c5"]:
                self.c5[c].append(r)
            for t in r["strong"]:
                self.trade[t].append(r)
            (self.div_named if r["kinds"] else self.div)[r["div"]].append(r)   # batch M: rows naming other work kept apart

    def work(self, f: dict, only=None) -> list:
        """Every row doing the same work as the tender (same_work) and naming no other work (same_kind), newest first; with only, those it
        is true of (batch P: tested before the sort, which is what the backtest spends its time on)."""
        got = {id(r): r for r in self.c5.get(f["c5"], [])} if f["c5"] else {}
        for t in f["core"]:
            got.update((id(r), r) for r in self.trade.get(t, []))
        return sorted((r for r in got.values() if (only is None or only(r)) and same_kind(f, r)), key=lambda r: self.pos[id(r)])

    def other_named(self, f: dict) -> int:
        """How many same-work rows were left out for naming other work (said on the card)."""
        got = {id(r): r for r in self.c5.get(f["c5"], [])} if f["c5"] else {}
        for t in f["core"]:
            got.update((id(r), r) for r in self.trade.get(t, []))
        return sum(1 for r in got.values() if not same_kind(f, r))

    def division(self, f: dict) -> list:
        """The CPV division's rows, newest first, without those naming other work the tender does not (same_kind)."""
        if not f["div"]:
            return []
        plain, named = self.div.get(f["div"], []), [r for r in self.div_named.get(f["div"], []) if same_kind(f, r)]
        return sorted(plain + named, key=lambda r: self.pos[id(r)]) if named else plain


def in_place(f: dict, r: dict, rung: str) -> bool:
    """Is the award in the tender's region (rungs 1, 2), country (3a, 4a) or anywhere in the UK (3b, 4b)?"""
    if rung in ("1", "2"):
        return bool(set(r["regions"]) & set(f["regions"]))
    if rung in ("3a", "4a"):
        return r["country"] == f["country"] or f["country"] in r["regions"]
    return True


def ladder(f: dict, work: list, division: list) -> list:
    """[(rung, members)] narrowest first, from rows already of the tender's class and shape. Sizes are similar when it
    has an estimate. A rung is skipped when it cannot differ from the one before (no region named, no buyer)."""
    est = f["est"]

    def sized(r):
        return est is None or (r["size"] and est / SIZE_FACTOR <= r["size"] <= est * SIZE_FACTOR)

    work = [r for r in work if sized(r)]
    div = [r for r in division if sized(r)]
    out = []
    if f["regions"]:
        inreg = [r for r in work if in_place(f, r, "2")]
        if f["bnorm"]:
            out.append(("1", [r for r in inreg if r["bnorm"] == f["bnorm"]]))
        out.append(("2", inreg))
    if f["country"] and f["country"] not in f["regions"]:
        out.append(("3a", [r for r in work if in_place(f, r, "3a")]))
    out.append(("3b", work))
    if f["country"]:
        out.append(("4a", [r for r in div if in_place(f, r, "4a")]))
    out.append(("4b", div))
    return out


def no_outliers(rows: list) -> list:
    """Batch M: the rows whose value is within OUTLIER_X times of the middle value of the set (rows with no value stay).
    Used where the buyer's estimate does not size the set (the value method, too few similar awards, a framework's jobs),
    so a GBP 190m package never sits among GBP 100k jobs."""
    vals = sorted(r["value"] for r in rows if r["value"])
    if len(vals) < 3:
        return rows
    mid = quantile(vals, 0.5)
    return [r for r in rows if not r["value"] or mid / OUTLIER_X <= r["value"] <= mid * OUTLIER_X]


def log_stats(xs: list) -> tuple[float, float]:
    """Median and 1.4826 x MAD of the logs (a robust centre and spread)."""
    lg = sorted(math.log(x) for x in xs)
    med = quantile(lg, 0.5)
    mad = quantile(sorted(abs(x - med) for x in lg), 0.5)
    return med, 1.4826 * mad


def quantile(s: list, q: float) -> float:
    """Linear interpolation between the two nearest ranks of a sorted list (spreadsheet QUARTILE.INC)."""
    if not s:
        raise ValueError("no values")
    i = (len(s) - 1) * q
    lo = int(i)
    hi = min(lo + 1, len(s) - 1)
    return s[lo] + (s[hi] - s[lo]) * (i - lo)


def estimate_range(narrow: list, wide: list, k: float = SHRINK_K, cal: float = CAL) -> dict:
    """The 80% range (in the units of the values given: ratios or pounds) from a narrow set shrunk towards a wider one."""
    n = len(narrow)
    mn, sn = log_stats(narrow)
    mw, sw = log_stats(wide) if len(wide) >= 2 else (mn, sn)
    w = n / (n + k) if n + k else 1.0
    c = w * mn + (1 - w) * mw
    s = math.sqrt(w * sn * sn + (1 - w) * sw * sw) * cal * math.sqrt(1 + 1 / max(n, 1))
    return {"n": n, "w": w, "mid": math.exp(c), "lo": math.exp(c - Z80 * s), "hi": math.exp(c + Z80 * s),
            "q1": math.exp(c - Z50 * s), "q3": math.exp(c + Z50 * s), "med_narrow": math.exp(mn), "med_wide": math.exp(mw), "s": s}


def choose(f: dict, rungs: list) -> dict:
    """Which rung and which measure. With the buyer's estimate: the first truly comparable rung (1-3b) holding MIN_N
    ratios award / own estimate. Otherwise (or too few ratios): the first truly comparable rung holding MIN_N values
    (method 'value': a median only, never a range; see RANGE_FROM), size outliers left out (batch M, no_outliers). The
    wider set for shrinkage is the next rung that holds more."""
    def xs_of(members, ratio):
        return [r["value"] / r["est"] for r in members if r["est"]] if ratio else [r["value"] for r in no_outliers(members)]

    for ratio in ([True, False] if f["est"] else [False]):
        for i, (k, m) in enumerate(rungs):
            if k not in TRUE_RUNGS:
                continue
            xs = xs_of(m, ratio)
            if len(xs) >= MIN_N:
                wider = next((w for w in (xs_of(m2, ratio) for _k2, m2 in rungs[i + 1:]) if len(w) > len(xs)), xs)
                return {"rung": k, "members": [r for r in m if r["est"]] if ratio else no_outliers(m), "ratio": ratio, "xs": xs, "wider": wider}
    return {}


# ── the card ──
def fmt_money(v: float) -> str:
    """As the app's BS.moneyShort, for the report and tests only (the app fills its own)."""
    if v >= 1e9:
        return "£" + ("%.1f" % (v / 1e9)).replace(".0", "") + "bn"
    if v >= 1e6:
        return "£" + ("%.1f" % (v / 1e6)).replace(".0", "") + "m"
    if v >= 1e4:
        return "£%dk" % round(v / 1e3)
    return "£{:,}".format(round(v))


def fill(text: str, ledger: list) -> str:
    """{stat:id} -> the ledger's value in words (as the app's N.fillStat; for the report and tests)."""
    by = {x["id"]: x for x in ledger}

    def one(m):
        x = by[m.group(1)]
        v, u = x["v"], x["unit"]
        if u == "gbp":
            return fmt_money(v)
        if u == "pct":
            return "%d%%" % round(v)
        if u == "times":
            return ("%.1f" % v).rstrip("0").rstrip(".") + " times"
        if u == "date":
            return dt.date.fromisoformat(v).strftime("%-d %b %Y")
        if u == "count":
            return str(int(v)) if float(v).is_integer() else ("%.1f" % v)
        return str(v)
    return re.sub(r"\{stat:([a-z0-9_]+)\}", one, text)


class Card:
    """One card being built: the ledger of numbers, the wording (citing the ledger), the verdict and its reasons."""
    ORDER = {"go": 0, "maybe": 1, "no-go": 2}

    def __init__(self, t: dict, f: dict, today: str):
        self.t, self.f, self.today = t, f, today
        self.ledger, self.ids = [], set()
        self.verdict = "go"
        self.say = {"price": "", "reasons": [], "proves": [], "suggests": [], "cannot": [], "check": [], "change": []}
        self.out = {"id": t.get("id"), "v": 1, "today": today, "tier": "none", "rung": None, "method": None, "range": None, "mid": None,
                    "n": 0, "confidence": "low", "confidence_why": [], "class": f["cls"], "shape": f["shape"], "core": f["core"], "fits": f["fits"], "est": f["est"]}
        self.used, self.apart = [], []
        self.why = None
        self.unlike = []   # batch P: awards sharing the code or trade that name other work

    def stat(self, key: str, v, unit: str, label: str) -> str:
        if key not in self.ids:
            self.ids.add(key)
            self.ledger.append({"id": key, "v": round(v, 4) if isinstance(v, float) else v, "unit": unit, "label": label})
        return "{stat:" + key + "}"

    def ref(self, key: str) -> str:
        assert key in self.ids, key
        return "{stat:" + key + "}"

    def lower(self, to: str, reason: str, code: str) -> None:
        """The verdict only ever goes down (go > maybe > no-go); every step down gives its reason, and the step that set the
        final level gives the card's reason code (REASONS)."""
        assert code in REASONS, code
        if self.ORDER[to] > self.ORDER[self.verdict]:
            self.verdict = to
            self.why = code
        self.say["reasons"].append(reason)


def evidence_row(r: dict, tag: str) -> list:
    t = r["title"] if len(r["title"]) <= TITLE_MAX else r["title"][: TITLE_MAX - 1].rstrip() + "\u2026"
    return [r["id"], t, r["buyer"], r["winner"], round(r["value"]) if r["value"] else None, round(r["est"]) if r["est"] else None, r["date"], r["url"], tag]


def notice_part(c: Card, abroad) -> None:
    """What the tender notice itself says: where, whether it is open, the estimate, how work comes, its class, lots and
    award weighting."""
    t, f, say, facts = c.t, c.f, c.say, c.f["facts"]
    if abroad.search(" ".join([t.get("title") or "", t.get("description") or "", t.get("buyer") or ""])):
        c.out["tier"] = "abroad"
        c.lower("no-go", "The work appears to be outside the UK, so UK award prices are no guide.", "abroad")
    deadline = day(t.get("deadline"))
    if deadline and deadline < c.today:
        c.lower("no-go", "It has closed.", "closed")
    if f["est"]:
        say["proves"].append("The buyer\u2019s estimate is " + c.stat("estimate", f["est"], "gbp", "the buyer's estimate (tender notice)") + ".")
    else:
        say["proves"].append("The buyer gives no estimate, so no size could be matched.")
    if f["shape"] == "framework":
        bits = []
        if facts.get("job_cap"):
            bits.append("jobs are up to " + c.stat("job_cap", facts["job_cap"], "gbp", "per-job cap stated in the notice") + " each")
        if facts.get("no_guarantee"):
            bits.append("no work is guaranteed")
        if facts.get("annual_low"):
            bits.append("the buyer expects to spend " + c.stat("annual_low", facts["annual_low"], "gbp", "annual spend stated in the notice (low)") +
                        (" to " + c.stat("annual_high", facts["annual_high"], "gbp", "annual spend stated in the notice (high)") if facts.get("annual_high") else "") + " a year")
        c.lower("maybe", "A framework or call-off arrangement" + (": " + ", ".join(bits) if bits else "") +
                ". Work comes later as orders or mini-competitions, so it is not one job to price." +
                (" The estimate is for the whole arrangement over its life, not what one job pays." if f["est"] else ""), "framework")
        say["check"].append("How jobs are given out (rates, rotation or mini-competition) and how long the arrangement runs.")
        say["change"].append("A guaranteed amount of work, or one priced job instead of a call-off arrangement.")
    elif f["shape"] == "term":
        say["suggests"].append("It reads as a term contract over several years, so it is compared with other term contracts, not single jobs.")
    if f["cls"] != "works":
        c.lower("maybe", "It reads as " + CLASS_WORDS[f["cls"]] + ", so it is compared with " + CLASS_WORDS[f["cls"]] + " awards only, never with building work.", "not-works")
        say["change"].append("If you do offer " + CLASS_WORDS[f["cls"]] + ", it is an ordinary tender for you.")
    if f["lots"] > 1:
        say["check"].append("The notice has " + c.stat("lots", f["lots"], "count", "lots in the tender notice") + " lots" +
                            (": the estimate may cover all of them, so price only the lots you bid for." if f["est"] else ": price only the lots you bid for."))
    w = facts.get("weights")
    if w:
        parts = []
        if "price" in w:
            parts.append(c.stat("w_price", w["price"], "pct", "price weighting stated in the notice") + " price")
        if "quality" in w:
            parts.append(c.stat("w_quality", w["quality"], "pct", "quality weighting stated in the notice") + " quality")
        say["proves"].append("The notice scores bids on " + " and ".join(parts) + ".")
        if w.get("quality", 0) > w.get("price", 100):
            say["suggests"].append("Quality outweighs price here: the cheapest bid does not win by itself, so put the effort into the method statement.")
    elif facts.get("criteria_listed"):
        say["check"].append("The award criteria and their weighting: the notice lists them, but not as one price and quality split. Check how bids are scored.")
    elif facts.get("ai_read"):
        say["check"].append("The award criteria and their weighting (price against quality): see \u201cWhat the full notice says\u201d and check the notice.")
    else:   # this card reads a shortened description only, so it never says what the whole notice leaves out
        say["check"].append("The award criteria and their weighting (price against quality): not found in the summary Bidly\u2019s card reads. Check the notice.")


def price_part(c: Card, work: list, division: list, note: dict | None) -> None:
    """The price, by tier: range (ratio method, tight), median (too spread, or award values only), few, none."""
    f, say = c.f, c.say
    rungs = ladder(f, work, division)
    pick = choose(f, rungs)
    if not pick:
        few_part(c, rungs)
        return
    c.used = pick["members"]
    rg = estimate_range(pick["xs"], pick["wider"])
    mult = f["est"] if pick["ratio"] else 1.0
    lo, hi, mid = rg["lo"] * mult, rg["hi"] * mult, rg["mid"] * mult
    spread = rg["q3"] / rg["q1"]
    c.out.update(rung=pick["rung"], method="ratio" if pick["ratio"] else "value", n=len(pick["xs"]), mid=round(mid))
    c.stat("n", len(pick["xs"]), "count", "comparable awards used")
    c.stat("rung", pick["rung"], "text", "ladder rung used: " + rung_words(pick["rung"], bool(f["est"])))
    c.stat("weight", rg["w"], "ratio", "shrinkage weight n/(n+k) towards the wider set")
    c.stat("k", SHRINK_K, "count", "shrinkage constant k (chosen by backtest)")
    c.stat("spread_x", spread, "times", "the range's own p75 / p25")
    dates = sorted(r["date"] for r in c.used)
    say["proves"].append(c.ref("n") + " published awards for " + rung_words(pick["rung"], bool(f["est"])) + ", signed " + c.stat("since", dates[0], "date", "oldest award used") +
                         " to " + c.stat("until", dates[-1], "date", "newest award used") + ".")
    if pick["ratio"]:
        c.stat("ratio_mid", rg["mid"] * 100, "pct", "middle award as a share of its own buyer's estimate (after shrinkage)")
        say["proves"].append("Their winning prices came in at about " + c.ref("ratio_mid") + " of their own buyer\u2019s estimate in the middle case.")
    if pick["ratio"] and spread <= MAX_SPREAD and f["named"]:
        c.out["tier"], c.out["range"] = "range", [round(lo), round(hi)]
        say["price"] = ("Similar work was usually won at " + c.stat("range_low", lo, "gbp", "80% range, low") + " to " + c.stat("range_high", hi, "gbp", "80% range, high") +
                        ", middle " + c.stat("mid", mid, "gbp", "middle (shrunk median)") + ".")
        say["proves"].append("About eight in ten similar awards fall in a range built this way: the buyer\u2019s estimate times how similar awards compared with their own estimates.")
        if note and note.get("n", 0) >= BACKTEST_MIN:
            say["proves"].append("Tested on past awards, ranges built this way held the real winning price " +
                                 c.stat("bt_hit", note["hit"] * 100, "pct", "backtest: held-out awards inside their 80% range") + " of the time (" +
                                 c.stat("bt_n", note["n"], "count", "backtest: held-out awards tested") + " tested).")
        if f["est"] < lo:
            c.lower("maybe", "The buyer\u2019s estimate is below what similar work was won for: the budget may be tight. Check the scope before you price.", "tight-budget")
            say["change"].append("A scope smaller than similar jobs, which would make the estimate realistic.")
        elif f["est"] > hi:
            say["suggests"].append("The estimate is above what similar work was won for: there may be more scope or a longer contract. Read the specification.")
        c.out["confidence"], c.out["confidence_why"] = confidence(c, pick, rg)
        return
    c.out["tier"] = "median"
    c.stat("mid", mid, "gbp", "middle (shrunk median)")
    if pick["ratio"] and not f["named"]:   # batch P
        say["price"] = ("Low confidence: the title does not name a kind of work, only that there is some, so Bidly cannot tell which awards are really like it and gives no range. The nearest had a middle of " + c.ref("mid") + ".")
        c.out["confidence_why"] = ["the title names no kind of work"]
    elif pick["ratio"]:
        say["price"] = ("Low confidence: similar awards vary a lot (" + c.ref("spread_x") + " between the ends of the middle half), so there is no range to aim at. The middle was " + c.ref("mid") + ".")
        c.out["confidence_why"] = ["similar awards vary a lot"]
    else:
        say["price"] = ("Low confidence: similar awards had a middle of " + c.ref("mid") + ", but too few of them publish their own estimate to set a range." +
                        (" The buyer gives no estimate to compare with." if not f["est"] else ""))
        c.out["confidence_why"] = ["no comparison with buyers\u2019 estimates"]
    c.lower("maybe", "Bidly cannot say what this job pays with confidence.", "spread" if pick["ratio"] and f["named"] else "unlike" if pick["ratio"] else "no-ratio")


def unlike_words(c: Card) -> str:
    """Why there are so few (batch P): the awards with the same code or trade that name other work, or that the tender names none."""
    if not c.unlike:
        return ""
    if not c.f["subj"]:
        return " The notice does not say what kind of work it is, so its code alone cannot show which awards are alike."
    return " Another " + c.stat("n_unlike", len(c.unlike), "count", "awards with the same code or trade whose titles name other work") + " share its code or trade but name other work, so they are not counted as similar."


def few_part(c: Card, rungs: list) -> None:
    """Fewer than MIN_N truly comparable awards: the CPV division's awards as rough context (low confidence), or no price."""
    close = no_outliers(next((m for k, m in rungs if k == "3b"), []))
    wide_k, wide = next(((k, no_outliers(m)) for k, m in rungs if k in ("4a", "4b") and len(m) >= MIN_N), (None, []))
    c.used = close
    c.out["n"] = len(close)
    if len(close) >= FEW_MIN or wide:
        c.out["tier"] = "few"
        c.say["price"] = ("Not enough truly similar awards for a range: Bidly has " + c.stat("n_close", len(close), "count", "truly comparable awards (same work)") +
                          " for the same work, and a range needs " + c.stat("min_n", MIN_N, "count", "minimum for a range") + "." + unlike_words(c))
        if wide:
            med = quantile(sorted(r["value"] for r in wide), 0.5)
            c.out["rung"], c.out["mid"] = wide_k, round(med)
            c.say["proves"].append("Across " + rung_words(wide_k, bool(c.f["est"])) + ", " + c.stat("n_wide", len(wide), "count", "awards in the wider set") + " awards had a middle of " +
                                   c.stat("mid_wide", med, "gbp", "median of the wider set") + ": wider work, so a rough guide only.")
        c.out["confidence_why"] = ["fewer than eight truly similar awards"]
    else:
        c.out["tier"] = "none"
        c.say["price"] = "No price: Bidly holds almost no published award for this kind of work." + unlike_words(c) + " Judge it on fit, the award criteria and the documents."
        c.out["confidence_why"] = ["almost no similar award"]
    c.lower("maybe", "Too few similar awards to check the price.", "few-awards")


def framework_part(c: Card, work_all: list) -> None:
    """A framework or call-off: no price. Batch M: its comparables are SINGLE JOBS of the same work (who really wins this
    work, and what one job pays), from the narrowest place holding FRAMEWORK_JOBS_MIN of them (its region, its country,
    the UK), size outliers left out; framework ceilings and term contracts for the same work are listed apart and never
    counted as similar (a ceiling is not what was paid: one GBP 40m ceiling row was the whole "who wins" list)."""
    f = c.f
    c.out["tier"] = "framework"
    c.say["price"] = "No price range: a framework\u2019s value is a ceiling for all its work, and its jobs are priced later." + (
        " Each job is up to " + c.ref("job_cap") + "." if f["facts"].get("job_cap") else "")
    jobs = [r for r in work_all if r["shape"] == "job" and r["counted"]]
    places = [r for r in ("2", "3a") if (r == "2" and f["regions"]) or (r == "3a" and f["country"])]
    pick = next((m for m in ([r for r in jobs if in_place(f, r, k)] for k in places) if len(m) >= FRAMEWORK_JOBS_MIN), jobs)
    c.used = no_outliers(pick)
    c.apart = [r for r in work_all if r["shape"] != "job" and (not f["regions"] or in_place(f, r, "2") or in_place(f, r, "3a"))]
    c.out["confidence_why"] = ["a framework or call-off: no single price"]


def context_part(c: Card, pools: dict, work_all: list) -> None:
    """What was left out and set apart (by tag, never silently), and what the awards used show: winners, bids, weighting."""
    f, say = c.f, c.say
    others = {cls: len(p.work(f)) for cls, p in pools.items() if cls != f["cls"]}
    others = {k: v for k, v in others.items() if v}
    c.out["left_out"] = {COUNT_WORDS[k]: v for k, v in sorted(others.items())}
    if c.unlike:
        c.out["left_out"]["awards for other work"] = len(c.unlike)
        c.stat("n_unlike", len(c.unlike), "count", "awards with the same code or trade whose titles name other work")
        if c.out["tier"] in ("range", "median"):
            say["proves"].append(c.ref("n_unlike") + " more awards share its code or trade but name other work, so they were left out.")
    named = pools[f["cls"]].other_named(f) if f["cls"] in pools else 0
    if named:
        c.out["left_out"]["awards naming other work"] = named
        say["proves"].append(c.stat("x_other", named, "count", "same-code awards left out for naming other work (solar PV, demolition, facilities management and the like)") +
                             " awards with the same code were left out because their titles name other work, such as solar PV, demolition or facilities management.")
    if others:
        say["proves"].append("Left out as not " + CLASS_WORDS[f["cls"]] + ": " + ", ".join(
            c.stat("x_" + k, v, "count", "same-work awards left out: " + COUNT_WORDS[k]) + " " + COUNT_WORDS[k] for k, v in sorted(others.items())) + ".")
    if c.out["tier"] != "framework":
        want = f["shape"]
        rung = c.out["rung"] if c.out["rung"] in TRUE_RUNGS else "3b"
        c.apart = [r for r in work_all if r["shape"] != want and in_place(f, r, rung)]
    if c.apart:
        say["proves"].append(c.stat("set_apart", len(c.apart), "count", "same-work awards set apart (framework ceilings, term contracts, several lots)") +
                             " framework ceilings, term contracts or several-lot awards for the same work are listed apart and never counted as similar.")
    inc = incumbent(f, work_all)
    if inc:
        c.out["incumbent"] = inc
        say["proves"].append("The last award for the same work from this buyer went to " + c.stat("incumbent", inc["winner"], "text", "the likely incumbent (the last winner of the same work from this buyer)") +
                             ", signed " + c.stat("incumbent_date", inc["date"], "date", "when the likely incumbent's award was signed") + ".")
    used = c.used
    if not used:
        return
    winners = collections.Counter(r["winner"] for r in used if r["winner"])
    if winners:
        top, k = winners.most_common(1)[0]
        if k > 1:
            say["proves"].append("The most frequent winner, " + c.stat("top_winner", top, "text", "the most frequent winner") + ", won " + c.stat("top_wins", k, "count", "awards won by the most frequent winner") + " of them.")
    bids = sorted(r["bids"] for r in used if r["bids"])
    if bids:
        say["proves"].append("Where the notice says, similar awards drew a middle of " + c.stat("bids_mid", quantile(bids, 0.5), "count", "median number of bids received") +
                             " bids (" + c.stat("bids_n", len(bids), "count", "awards publishing a bid count") + " notices).")
    pw = sorted(r["price_weight"] for r in used if r["price_weight"] is not None)
    if pw:
        say["suggests"].append("Similar awards that published their weighting gave price a middle of " + c.stat("pw_mid", quantile(pw, 0.5), "pct", "median price weighting in similar awards") + ".")
    noname = sum(1 for r in used if not r["winner"])
    if noname:
        c.stat("no_winner", noname, "count", "similar awards that name no winner")


def incumbent(f: dict, work_all: list) -> dict | None:
    """Batch M: the likely incumbent: the winner of the newest award for the same work (any shape) from the tender's own
    buyer, or None. "Likely": an award notice never says the work is being re-let."""
    if not f["bnorm"]:
        return None
    more = lambda r: (r.get("subj") or frozenset()) - f["subj"] - GENERAL_SUBJECTS   # noqa: E731  batch Q: taking ceiling panels down at a depot, with its scaffold, is not a library's scaffold
    r = next((r for r in work_all if r["bnorm"] == f["bnorm"] and r["winner"] and not more(r)), None)
    return {"winner": r["winner"], "title": r["title"][:TITLE_MAX], "date": r["date"], "url": r["url"], "id": r["id"]} if r else None


def card_for(t: dict, pools: dict, today: str, abroad, tax: dict, note: dict | None = None, pcs_loaded: bool = False) -> dict:
    """One tender's whole card (see the module notes)."""
    f = tender_features(t, tax)
    c = Card(t, f, today)
    notice_part(c, abroad)
    pool = pools.get(f["cls"]) or Pool([])
    coded = pool.work(f)
    # batch P: of the awards sharing its code or trade, those that name the same kind of work. A framework that names only general work (or
    # none: "Works Framework 2026") is no job to price: its single jobs are still those of its trades.
    work_all = coded if f["shape"] == "framework" and not f["subj"] - GENERAL_SUBJECTS else [r for r in coded if alike(f, r)]
    c.unlike = [r for r in coded if r["shape"] == f["shape"] and r["counted"] and not alike(f, r)] if work_all is not coded else []
    if c.out["tier"] == "abroad":
        pass
    elif f["shape"] == "framework":
        framework_part(c, work_all)
    else:
        price_part(c, [r for r in work_all if r["shape"] == f["shape"] and r["counted"]],
                   [r for r in pool.division(f) if r["shape"] == f["shape"] and r["counted"]], note)
    if c.out["tier"] != "abroad":
        context_part(c, pools, work_all)
    say = c.say
    if f["country"] == "Scotland" and not pcs_loaded:
        say["cannot"].append("Public Contracts Scotland awards are not in Bidly yet, so smaller Scottish jobs are under-counted.")
    say["cannot"].append("Losing bids are never published: these are winning prices only. Subcontract prices are not in award notices.")
    say["cannot"].append("Bidly does not read the tender documents (drawings, specification, pricing schedule): they decide the real scope.")
    if c.out["tier"] in ("range", "median"):
        say["cannot"].append("Award values can cover several years and options, and are not adjusted for inflation.")
    if c.verdict == "go":
        say["reasons"].insert(0, "Open, building work, one job to price" + (", and similar work has a clear price." if c.out["tier"] == "range" else "."))
        c.why = "clear-price" if c.out["tier"] == "range" else "go"
    tags = {"framework": "framework ceiling", "term": "term contract", "lots": "several lots", "job": "single job"}
    facts = f["facts"]
    c.out.update(verdict=c.verdict, why=c.why, cap=facts.get("job_cap") if f["shape"] == "framework" else None, ng=bool(facts.get("no_guarantee")) and f["shape"] == "framework",
                 say=say, ledger=c.ledger,
                 evidence={"used": [evidence_row(r, "single job" if c.out["tier"] == "framework" else "same work" if same_work(f, r) else "same CPV division")
                                    for r in c.used[:EVIDENCE_MAX]], "used_n": len(c.used),
                           "apart": [evidence_row(r, tags.get(r["shape"], r["shape"])) for r in c.apart[:APART_MAX]], "apart_n": len(c.apart)},
                 fields=["id", "title", "buyer", "winner", "value", "estimate", "date", "url", "tag"])
    return c.out


def confidence(c: Card, pick: dict, rg: dict) -> tuple[str, list]:
    """high / medium / low and why, from n, spread, recency, rung and the estimate (design C). Nothing raises it later."""
    why = []
    if len(pick["xs"]) < THIN_N:
        why.append("thin data (under twenty similar awards)")
    if pick["rung"] in ("3a", "3b"):
        why.append("compared beyond the tender\u2019s region")
    if rg["q3"] / rg["q1"] > 2:
        why.append("a fairly wide spread")
    ages = sorted((dt.date.fromisoformat(c.today) - dt.date.fromisoformat(r["date"])).days for r in c.used)
    if ages and quantile(ages, 0.5) > age_old_days(c.today):   # the median age, over 18 calendar months (not a fixed 540 days)
        why.append("half the similar awards are more than 18 months old")
    if c.f["lots"] > 1:
        why.append("the tender has several lots")
    return ("high" if not why else "medium" if len(why) <= 2 else "low"), why


def file_name(tid: str) -> str:
    return hashlib.sha1(str(tid).encode("utf-8")).hexdigest()[:12]


def summary(card: dict) -> dict:
    """The short form in bid-cards.json (Home and lists)."""
    return {k: card[k] for k in ("verdict", "why", "cap", "ng", "confidence", "tier", "rung", "method", "range", "mid", "n", "est", "shape", "class", "fits")} | {"f": file_name(card["id"])}


def taxonomy(trades) -> dict:
    """{slug: (CPV prefixes, keyword regex)} from the service's trade list (bidscaffold.trades.TRADES)."""
    return {t.slug: (tuple(t.cpv), t.regex) for t in trades}


def pool_of(awards: list, today: str, abroad, tax: dict) -> tuple[list, dict, dict]:
    """(rows, what was left out, {class: Pool}): the awards a card may use or set apart."""
    pool, left = prepare(awards, today, abroad, tax)
    by = collections.defaultdict(list)
    for r in pool:
        if r["counted"] or r["shape"] != "job":
            by[r["cls"]].append(r)
    return pool, left, {k: Pool(v) for k, v in by.items()}


def build(tenders: list, awards: list, today: str, abroad, tax: dict, coverage: dict | None = None, updated: str = "") -> tuple[dict, dict]:
    """(index, {file: card}) for every tender. The backtest of the shipped SHRINK_K and CAL runs on the same rows each day
    and is quoted on every card that shows a range."""
    pool, left, pools = pool_of(awards, today, abroad, tax)
    bt = run_backtest(pool, pools, tax, (SHRINK_K,), (CAL,))
    note = {"n": bt["all"]["n"], "hit": round(bt["all"]["hit"], 4), "width_median": bt["all"]["width_median"]}
    cards = {}
    pcs_loaded = any(a.get("source") == "pcs" for a in awards)   # Public Contracts Scotland's own awards (service pcs.py)
    index = {"v": 1, "today": today, "updated": updated, "coverage": coverage or {}, "stale_days": STALE_DAYS,
             "rules": {"min_n": MIN_N, "thin_n": THIN_N, "max_spread": MAX_SPREAD, "few_min": FEW_MIN, "window_days": WINDOW_DAYS, "dense_from": DENSE_FROM,
                       "size_factor": SIZE_FACTOR, "shrink_k": SHRINK_K, "cal": CAL, "range": "80% (centre +- 1.2816 x spread, log scale)",
                       "rungs": RUNGS, "taxonomy": bool(tax)},
             "pool": {"awards": len(pool), "left_out": left, "by_class": {k: len(p.rows) for k, p in pools.items()}},
             "backtest": note, "files": "bid-cards/<f>.json", "cards": {}}
    for t in tenders:
        c = card_for(t, pools, today, abroad, tax, note, pcs_loaded)
        cards[file_name(t.get("id"))] = c
        index["cards"][t.get("id")] = summary(c)
    return index, cards


# ── H. backtest on held-out awards ──
def half_of(r: dict) -> int:
    return int(hashlib.sha1(str(r["id"]).encode()).hexdigest(), 16) % 2


def run_backtest(pool: list, pools: dict, tax: dict, ks, cals) -> dict:
    """Each single-job award is priced from the others as a tender would be (its own class, the ladder; its own ocid and
    duplicates left out). Awards with an independent estimate are priced with it (the tender's estimate); the others with
    none (as a tender that publishes no estimate). A case counts when the card would show a range (ratio method, tight);
    a hit is its real value inside the range. The value method (a median only on cards) is scored as if it gave a range,
    to show why it does not. The grid of k and CAL is scored on one half of the awards (a hash of the id) and the best
    pair is reported on the other half, so the hit rate quoted is out of sample."""
    cases = []
    for r in pool:
        if not (r["counted"] and r["shape"] == "job"):
            continue
        t = {"id": "bt:" + str(r["id"]), "title": r["title"], "buyer": r["buyer"], "regions": r["regions"], "trades": sorted(r["strong"]),
             "value": r["est"], "_cpvs": r["codes"], "description": ""}
        f = tender_features(t, tax)
        f["cls"], f["shape"], f["subj"] = r["cls"], "job", r["subj"]
        p = pools.get(r["cls"]) or Pool([])

        def other(x):
            return x["counted"] and x["shape"] == "job" and x is not r and not (r["ocid"] and x["ocid"] == r["ocid"])
        pick = choose(f, ladder(f, p.work(f, lambda x: other(x) and alike(f, x)), [x for x in p.division(f) if other(x)]))
        cases.append({"half": half_of(r), "pick": pick, "truth": r["value"], "est": r["est"], "kind": "estimate" if r["est"] else "no estimate"})

    def score(k, cal, half=None, kind=None, ratio=True):
        hit = n = narrow = 0
        widths, rungs = [], collections.Counter()
        for c in cases:
            if (half is not None and c["half"] != half) or (kind and c["kind"] != kind) or not c["pick"] or c["pick"]["ratio"] != ratio:
                continue
            rg = estimate_range(c["pick"]["xs"], c["pick"]["wider"], k, cal)
            if rg["q3"] / rg["q1"] > MAX_SPREAD:
                continue
            m = c["est"] if c["pick"]["ratio"] else 1.0
            n += 1
            ok = rg["lo"] * m <= c["truth"] <= rg["hi"] * m
            hit += ok
            rungs[c["pick"]["rung"]] += 1
            widths.append(rg["hi"] / rg["lo"])
            narrow += len(c["pick"]["xs"])
        return {"k": k, "cal": cal, "n": n, "hit": hit / n if n else 0.0, "width_median": round(quantile(sorted(widths), 0.5), 3) if widths else None,
                "comparables_mean": round(narrow / n, 1) if n else 0, "rungs": dict(rungs)}

    grid = [score(k, cal, 0, "estimate") for k in ks for cal in cals]
    best = min(grid, key=lambda g: (abs(g["hit"] - 0.8), g["width_median"] or 99))
    picked = [c for c in cases if c["pick"]]
    return {"cases": len(cases), "with_estimate": sum(1 for c in cases if c["kind"] == "estimate"),
            "with_comparables": len(picked), "ratio_method": sum(1 for c in picked if c["pick"]["ratio"]),
            "comparables_median": quantile(sorted(len(c["pick"]["xs"]) for c in picked), 0.5) if picked else 0,
            "grid_tune_half": grid, "chosen": {"k": best["k"], "cal": best["cal"], "tune_hit": best["hit"], "tune_n": best["n"]},
            "chosen_held_out_half": score(best["k"], best["cal"], 1, "estimate"),
            "shipped_held_out_half": score(SHRINK_K, CAL, 1, "estimate"),
            "value_method_with_estimate": score(SHRINK_K, CAL, None, "estimate", False),
            "value_method_no_estimate": score(SHRINK_K, CAL, None, "no estimate", False),
            "all": score(SHRINK_K, CAL, None, "estimate")}


def backtest(awards: list, today: str, abroad, tax: dict, ks=(0, 2, 4, 8, 16, 32, 64), cals=(0.8, 0.9, 1.0, 1.1, 1.2, 1.3, 1.4, 1.6)) -> dict:
    """export_data.py --backtest: the whole grid on the real rows."""
    pool, _left, pools = pool_of(awards, today, abroad, tax)
    return run_backtest(pool, pools, tax, ks, cals)
