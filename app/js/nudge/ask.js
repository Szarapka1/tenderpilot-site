/* Nudge part 4 of 4 (see nudge/fit.js): Ask Nudge. The Ask reader in reader.js, plus towns and plain size words, and
   who answers what. Pure: no data, no network. */
(function (root) {
  'use strict';
  var BS = root.BS, N = BS.nudge;
  function plural(n, one, many) { return N.plural(n, one, many); }

  // ── Ask Nudge: the router's reader, plus towns and plain size words ──
  /* Towns and counties to the region a notice would give. Notices give regions, not towns, so this is a lookup. 28 Dec 2026: the one
     list, for the map too (it had its own, so "roofing in Oldham" found nothing here). Words that are also ordinary English or
     surnames (reading, bath, down, borders, richmond) are in the map's box only (screens/map.js). */
  var PLACES = N.PLACES = {
    'Scotland': 'glasgow|edinburgh|aberdeen|dundee|inverness|stirling|perth|fife|highlands|ayrshire|lanarkshire|dumfries|galloway|scottish borders|hebrides|orkney|shetland|paisley|falkirk|livingston|ayr|kilmarnock|lothian|renfrewshire|moray|argyll|skye',
    'Wales': 'cardiff|swansea|newport|wrexham|gwynedd|powys|pembrokeshire|carmarthenshire|ceredigion|anglesey|bangor|aberystwyth|carmarthen|llanelli|merthyr|bridgend|conwy|denbighshire|flintshire|monmouthshire',
    'Northern Ireland': 'belfast|derry|londonderry|lisburn|newry|armagh|antrim|county down|tyrone|fermanagh|omagh|enniskillen|coleraine|ballymena',
    'North East': 'newcastle|sunderland|durham|gateshead|middlesbrough|teesside|northumberland|darlington|hartlepool|stockton|tyneside',
    'North West': 'manchester|liverpool|preston|bolton|wigan|blackpool|lancashire|cumbria|carlisle|cheshire|chester|merseyside|warrington|stockport|salford|blackburn|lancaster|oldham|rochdale|burnley|wirral',
    'Yorkshire and the Humber': 'leeds|sheffield|bradford|york|hull|wakefield|doncaster|huddersfield|rotherham|barnsley|harrogate|halifax|scarborough|grimsby|humberside',
    'East Midlands': 'nottingham|leicester|derby|lincoln|northampton|lincolnshire|derbyshire|nottinghamshire|leicestershire|northamptonshire|chesterfield|mansfield|loughborough|kettering|corby|rutland',
    'West Midlands': 'birmingham|coventry|wolverhampton|stoke|worcester|hereford|shropshire|staffordshire|warwickshire|walsall|dudley|shrewsbury|telford|solihull|redditch|worcestershire|herefordshire',
    'East of England': 'norwich|cambridge|ipswich|colchester|peterborough|luton|chelmsford|norfolk|suffolk|essex|hertfordshire|bedfordshire|cambridgeshire|southend|watford|stevenage|bedford',
    'London': 'westminster|camden|hackney|islington|southwark|lambeth|croydon|greenwich|ealing|barnet|lewisham|brent|enfield|harrow|hounslow|wandsworth|bromley|haringey|newham',
    'South East': 'brighton|southampton|portsmouth|oxford|kent|sussex|surrey|hampshire|berkshire|oxfordshire|buckinghamshire|milton keynes|canterbury|isle of wight|maidstone|guildford|crawley|slough|basingstoke|winchester|hastings|chichester',
    'South West': 'bristol|plymouth|exeter|gloucester|cornwall|devon|somerset|dorset|wiltshire|gloucestershire|swindon|bournemouth|cheltenham|poole|taunton|truro|torquay|salisbury'
  };
  N.parseAsk = function (text, meta) {
    var raw = String(text == null ? '' : text), s = raw, notes = [];
    var towns = Object.keys(PLACES).map(function (r) { return PLACES[r]; }).join('|'), town = new RegExp('^(?:' + towns + ')$', 'i');
    s = s.replace(new RegExp('\\bgreater (?=(?:london|' + towns + ')\\b)', 'gi'), '');   // batch S: "Greater Manchester" asks no notice for "greater"
    Object.keys(PLACES).forEach(function (region) {
      var streets = BS.reader.streets(s.toLowerCase(), function (w) { return town.test(w); });   // batch S: "York Road" is a street
      s = s.replace(new RegExp('\\b(' + PLACES[region] + ')\\b', 'gi'), function (w, g, at) { if (streets.some(function (x) { return at >= x.at && at < x.end; })) return w; notes.push('\u201c' + w + '\u201d read as ' + region + ': notices give regions, not towns.'); return region; });
    });
    s = s.replace(/\bsmall jobs?\b/gi, function () { notes.push('\u201csmall jobs\u201d read as up to £50k.'); return 'jobs under £50k'; });
    s = s.replace(/\bbig jobs?\b|\blarge jobs?\b/gi, function () { notes.push('\u201cbig jobs\u201d read as over £1m.'); return 'jobs over £1m'; });
    s = s.replace(/\bnear me\b|\bround here\b|\blocal\b/gi, function () { return 'in my area'; });
    var p = BS.reader.parse(s, meta);
    p.raw = raw; p.notes = notes.concat(p.notes);
    return p;
  };
  /* What the reader understood, in words. */
  N.readAs = function (p) {
    var f = p.f, bits = [];
    if (f.mine) bits.push(f.canBid ? (BS.hasProfile() ? 'open to you: your trades, area and job size, no Skips' : 'open to you (you have not set your trade, area or job size yet)') : 'your trades and area');
    if (f.trades.length) bits.push(f.trades.map(BS.shortTrade).join(' or '));
    if (f.regions.length) bits.push(f.regions.join(' or '));
    if (f.kind) bits.push(BS.buyerType(f.kind) + ' buyers');
    if (f.min && f.max) bits.push(BS.moneyShort(+f.min) + ' to ' + BS.moneyShort(+f.max));
    else if (f.min) bits.push('over ' + BS.moneyShort(+f.min));
    else if (f.max) bits.push('up to ' + BS.moneyShort(+f.max));
    if (f.today) bits.push('closing today'); else if (f.days != null) bits.push('closing within ' + plural(f.days, 'day'));
    if (f.isNew) bits.push('new this week');
    if (f.sme) bits.push('for small firms');
    if (f.q) bits.push('mentioning \u201c' + f.q + '\u201d');
    if ((f.words || []).length) bits.push('mentioning ' + N.list(f.words.map(function (w) { return '\u201c' + w + '\u201d'; })));
    return bits;
  };
  N.isSearch = function (p) {
    if (p.route !== 'code' || p.subject !== 'tenders' || p.intent !== 'list') return false;
    var f = p.f; return !!(f.trades.length || f.regions.length || f.min || f.max || f.days != null || f.isNew || f.kind || f.sme || f.q || f.mine || f.sort || (f.street && f.words.length));
  };
  /* Batch S: when the reading of a search (a trade, a place, a kind of buyer) finds nothing open and the words typed would
     find something, the words are searched instead. Size and date still apply. Returns the filters to use, or null; the
     screen that uses them says so. */
  N.fallback = function (tenders, p, prefs) {
    var f = p.f;
    if (f.mine || !(f.trades.length || f.regions.length || f.kind)) return null;
    var words = BS.reader.plainWords(p.raw);
    if (!words.length || N.filter(tenders, f, prefs).length) return null;
    var plain = Object.assign({}, f, { trades: [], regions: [], kind: '', q: '', words: words });
    if (N.filter(tenders, plain, prefs).length) return plain;
    /* 28 Dec 2026: a trade or place Bidly knows, plus a word no notice has ("roofing in Blahtown"): what the trade and place find, saying so. */
    var less = Object.assign({}, f, { words: [], q: '', unfound: (f.words || []).concat(f.q ? [f.q] : []) });
    return less.unfound.length && N.filter(tenders, less, prefs).length ? less : null;
  };
  N.fellBack = function (p, fell) { return fell && fell.unfound ? 'No open notice here says ' + N.quoted(fell.unfound) + ', so this is everything open for ' + N.readAs(Object.assign({}, p, { f: fell })).join(' \u00b7 ') + '.' : 'Read as ' + N.readAs(p).join(' \u00b7 ') + ', nothing open matched. These have your words in the notice instead; trade, place and buyer type are not used to filter them.'; };
  N.quoted = function (words) { return N.list(words.map(function (w) { return '\u201c' + w + '\u201d'; })); };
  /* Open tenders for a parsed request (same rules as Find work in the full app). Typed words (f.q, and batch M's f.words,
     the words the reader did not turn into a filter) must each be in the notice: every word, in any order. */
  N.textHas = function (t, words) {
    var hay = (t.title + ' ' + t.buyer + ' ' + (t.description || '')).toLowerCase();
    return words.every(function (w) { return new RegExp('(^|[^a-z0-9])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(hay); });
  };
  N.filter = function (tenders, f, p) {
    p = p || BS.prefs();
    var words = String(f.q || '').toLowerCase().split(/\s+/).filter(Boolean).concat(f.words || []);
    return BS.dedupe(tenders).filter(function (t) {
      if (!BS.isOpen(t) || t.overseas) return false;
      if (words.length && !N.textHas(t, words)) return false;
      if (f.trades && f.trades.length && !N.inTrades(t, f.trades)) return false;
      if (f.regions && f.regions.length && !f.regions.some(function (r) { return BS.inRegion(t, r); })) return false;
      if (f.min && (t.value == null || t.value < +f.min)) return false;
      if (f.max && (t.value == null || t.value > +f.max)) return false;
      if (f.days != null && f.days !== '') { var d = N.days(t); if (d == null || d > +f.days) return false; }
      if (f.today && (!t.deadline || BS.lastDay(t.deadline) !== BS.today())) return false;
      if (f.kind && t.buyer_kind !== f.kind) return false;
      if (f.isNew && !BS.isNew(t)) return false;
      if (f.sme && t.sme !== true) return false;
      if (f.canBid && N.verdictOf(t, p).v === 'no-go') return false;   // "what can I bid on": no Skips (their job size counts too)
      if (f.mine && !N.isMine(t, p)) return false;   // batch G: "your trades and area", the same test as Home and the chips
      return true;
    });
  };
  /* Batch K: how many of these tenders are in each trade, with N.filter's own trade test (Find work's trade chips). */
  N.tradeCounts = function (tenders, slugs) {
    var c = {};
    slugs.forEach(function (s) { c[s] = tenders.filter(function (t) { return N.inTrades(t, [s]); }).length; });
    return c;
  };

  // ── who answers what (pure: no data, no network) ──
  /* N.route(text, meta) -> { route, intent, parsed }
       'search'  a search: Find work lists it (plain code)
       'code'    a count, statistic, who-wins, reminder, sum or help: plain code (reader.js)
       'ai'      the plain-code reader could not turn it into any of those: the only case that may go to
                 nudgeAI('understand', ...), and only for an allowlisted, signed-in visitor with AI switched on
       'empty'   nothing typed
     Counts, filters, matching, reminders and calculations are never 'ai'. */
  N.route = function (text, meta) {
    var p = N.parseAsk(text, meta);
    if (p.route === 'empty') return { route: 'empty', intent: 'empty', parsed: p };
    if (N.isSearch(p)) return { route: 'search', intent: 'list', parsed: p };
    if (p.route === 'code') return { route: 'code', intent: p.intent, parsed: p };
    return { route: 'ai', intent: p.intent, parsed: p };
  };
  /* A simple count of open tenders (or "help"), the only Nudge answer open to visitors who are not signed in. */
  N.isSimpleCount = function (r) { return r.route === 'code' && ((r.intent === 'count' && r.parsed.subject === 'tenders') || r.intent === 'help'); };

})(typeof window !== 'undefined' ? window : globalThis);
