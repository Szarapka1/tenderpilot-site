/* The Ask reader (what is typed into Ask Nudge or the Find work box). ZERO AI.
   A typed request is read by plain rules. Filters, sorting, matching, counting, statistics, reminders and
   calculations are answered by plain code on the data already loaded in the app (no network call, no AI tokens).
   Anything that needs interpretation, reasoning or summarising is marked route 'ai': Nudge then says it cannot answer
   that in plain code, and only the AI client (ai.js, off unless switched on in config.json) may add a note.

   BS.reader.parse(text, meta)  -> what was asked (pure; also runs in Node for tests/unit.test.js)
   BS.reader.answer(text)       -> Promise of { route: 'code' | 'ai' | 'empty', ... } on the loaded data */
(function (root) {
  'use strict';
  var R = {};

  // ── words ──
  /* Trade words to Bidly's trade tags (meta.trades). Longest phrases are tried first. */
  var TRADE_WORDS = [
    ['m&e|m and e|mechanical and electrical|mechanical & electrical', 'm-and-e'],
    ['re-?roof(?:ing|s|ed)?|roofing|roofer|roofers|roofs|roof', 'roofing'], ['scaffolding|scaffolders?|scaffold', 'scaffolding'],
    ['electrical|electricians|electrician|electrics|rewiring|rewire', 'electrical'],
    ['plumbing|plumbers|plumber|heating|hvac|mechanical|ventilation|boilers?', 'mechanical'],
    ['groundworks|groundwork|groundworkers?|concrete|foundations', 'groundworks'], ['demolition|strip-out|strip out', 'demolition'],
    ['civils|civil engineering|highways|highway|roads|road|resurfacing|bridges?', 'civils'], ['drainage|drains|sewers?', 'drainage'],
    ['bricklaying|brickwork|bricklayers?|masonry|stonework', 'bricklaying'], ['fire safety|fire doors?|fire alarms?|sprinklers?|fire', 'fire-safety'],
    ['lifts|lift|escalators?', 'lifts'], ['insulation|retrofit|cladding', 'insulation'], ['joinery|joiners?|carpentry|carpenters?', 'joinery'],
    ['glazing|glaziers?|windows?', 'glazing'], ['plastering|plasterers?|drylining|dry lining', 'plastering'],
    ['painting|painters?|decorating|decorators?|decoration', 'painting'], ['flooring|floors?|tiling|tilers?', 'flooring'],
    ['fit-out|fit out|fitout|refurbishment|refurb', 'fit-out'], ['repairs and maintenance|repairs & maintenance|repairs|repair|maintenance', 'repairs-maintenance'],
    ['landscaping|landscapers?|landscape|grounds maintenance|grounds|gardening', 'landscaping'], ['fencing|fences?|gates', 'fencing'], ['asbestos', 'asbestos'],
    ['design|surveying|surveyors?|surveys?|consultancy|consultants?', 'design-surveying'], ['general building|new build|new-build|building work|building works|builders?', 'building']
  ];
  var REGION_WORDS = [
    ['northern ireland|n\\. ireland|\\bni\\b', ['Northern Ireland']], ['north east|north-east|northeast', ['North East']], ['north west|north-west|northwest', ['North West']],
    ['yorkshire and the humber|yorkshire|humber', ['Yorkshire and the Humber']], ['east midlands', ['East Midlands']], ['west midlands', ['West Midlands']],
    ['the midlands|midlands', ['East Midlands', 'West Midlands']], ['east of england|east anglia', ['East of England']], ['south east|south-east|southeast', ['South East']],
    ['south west|south-west|southwest', ['South West']], ['london', ['London']], ['scotland|scottish', ['Scotland']], ['wales|welsh', ['Wales']], ['england', ['England']]
  ];
  var KIND_WORDS = [['councils?|local authorit(?:y|ies)|borough', 'Councils'], ['nhs|hospitals?|health', 'NHS'], ['schools?|universit(?:y|ies)|colleges?|academ(?:y|ies)|education', 'Education'], ['housing associations?|housing', 'Housing']];
  /* Asking for a judgement, an explanation, a summary or a piece of writing: that needs the AI, never plain rules. */
  var REASON = /\b(summari[sz]e|summary|summarise|sum up|tl;?dr|explain|explanation|why|should (?:i|we)|would you|worth (?:it|bidding|a bid|going for)|is it worth|advice|advise|recommend|suggest|opinion|what do you think|interpret|what does .+ mean|meaning of|draft|write|compose|rewrite|reword|translate|proofread|help me (?:win|bid|write|price|prepare)|tips?|strategy|how (?:do|can|should) (?:i|we) (?:win|bid|price|approach|prepare|answer|write)|chances?|likely to win|risks?|pros and cons|analy[sz]e|analysis|assess|evaluate|review|key points|plain english|simplify|better|best|good fit for|tell me about|describe|what is this (?:tender|contract|job) about)\b/;
  /* Words that never narrow a search by themselves (batch M f.words): question and filler words, and the words the other
     rules read without removing them (sizes, dates, sorting, small firms, my area). */
  var FILLER = /^(the|and|for|with|all|any|some|show|find|list|give|get|see|what|which|where|who|whom|how|many|much|are|is|was|were|there|that|this|these|those|please|can|could|would|you|your|me|my|mine|our|i'm|im|need|want|looking|look|jobs?|work|works|tenders?|contracts?|opportunit(?:y|ies)|projects?|notices?|bids?|bidding|open|live|current|available|new|newly|published|just|added|fresh|this|next|last|past|week|weeks|month|months|year|years|today|tomorrow|days?|soon|soonest|closing|closes|close|deadline|deadlines|due|ending|ends|left|before|within|over|under|above|below|less|more|than|between|from|into|near|around|about|roughly|approximately|circa|least|most|max|maximum|min|minimum|value|worth|valued|budget|size|sized|small|big|large|larger|bigger|biggest|largest|highest|smallest|lowest|newest|latest|recent|recently|earliest|first|top|by|firms?|business(?:es)?|sme|smes|suitable|area|region|regions|local|uk|wide|national|nationally|across|country|brief|briefed|has|have|had|order|sorted|sort|also|only|just|via|not|any|each|every|other|off|out|per|grand|thousand|million|area's|match|matches|matching|fit|fits|suit|suits|profile|trade|trades|kind|type|types|sector|public|sector)$/;
  /* Batch S: a street or place name ("Stanley Road", "Castle Hill", "Bridge Street") is a name, not a trade: "road" in it
     must not filter by Civils, nor "school" in "School Road" by Education. Its words are searched in the notice like any
     other. A word that only says what sort of road it is ("access road", "road bridge") names nothing, and after a region
     or buyer word a word for road works ("London road resurfacing") keeps the old reading. */
  var SUFFIX = /^(road|rd|street|lane|avenue|crescent|terrace|hill|park|bridge|square|court|gardens|grove|parade|drive|close)$/;
  var STREETISH = /^(road|rd|street|lane|avenue|crescent|terrace|hill|drive|close)$/;   // what may follow a region or buyer word
  var GENERIC = /^(access|haul|private|public|main|rural|urban|local|ring|slip|trunk|link|service|estate|estates|forest|farm|track|unadopted|adopted|borough|village|town|city|residential|classified|minor|major|damaged|existing|temporary|permanent|dual|single|approach|entrance|internal|external|accommodation|car|cattle|motorway|canal|rail|railway|river|foot|footway|cycle|pedestrian|steel|timber|concrete|tarmac|asphalt|gravel|stone|rubber|unsurfaced|surface|surfacing|resurface|gritting|winter|emergency|reactive|planned|annual|framework|swing|lift|suspension|arch|weigh|deck|speed|pothole|potholes|bus|busway|guided|toll|level|underground|overhead|renew|replace|rebuild|construct|reconstruct|widen|widening|maintain|improve|upgrade|inspect|inspection|sweep|sweeping|mark|marking|clean|cleaning|closure|traffic|safety|street|improvement|improvements|construction|replacement|renewal)$/;
  var ROADWORK = /^\s*(?:and\s+(?:footway\s+)?)?(resurfacing|surfacing|surface|repairs?|maintenance|marking|markings|works?|schemes?|safety|improvements?|lighting|sweeping|gritting|reconstruction|construction|tenders|contracts|jobs|projects|framework)(?![a-z])/;
  R.streets = function (s, isArea) {
    var out = [], re = /[a-z0-9][a-z0-9'-]*/g, prev = null, m;
    while ((m = re.exec(s))) {
      var w = m[0], p = prev; prev = { w: w, at: m.index, end: re.lastIndex, before: p && p.w };
      if (!p || !SUFFIX.test(w) || !/^\s+$/.test(s.slice(p.end, m.index))) continue;
      var n = p.w, rest = s.slice(re.lastIndex);
      if (n.length < 3 || /\d/.test(n) || GENERIC.test(n)) continue;
      if (FILLER.test(n) && !(n === 'new' && /^(street|lane)$/.test(w))) continue;
      if (p.before && REGION_WORDS.some(function (r) { return any(r[0], p.before + ' ' + n) && !any(r[0], n); })) continue;   // "North West road"
      if (w === 'close' && /^\s*(this|next|today|tomorrow|soon|in|within|on|before|date|$)/.test(rest)) continue;
      if (n !== 'bridge' && TRADE_WORDS.some(function (t) { return any(t[0], n); })) continue;
      if (REGION_WORDS.concat(KIND_WORDS).some(function (r) { return any(r[0], n); }) || (isArea && isArea(n))) {
        if (!STREETISH.test(w) || ROADWORK.test(rest)) continue;
      }
      out.push({ at: p.at, end: re.lastIndex, name: s.slice(p.at, re.lastIndex) });
    }
    return out;
  };
  /* The words typed, with nothing read into them: what a search falls back on when its reading finds nothing. */
  R.plainWords = function (text) {
    return norm(text).split(/[^a-z0-9&'-]+/).filter(function (w) { return w.length >= 3 && !/\d/.test(w) && w !== 'greater' && !FILLER.test(w); })
      .filter(function (w, i, a) { return a.indexOf(w) === i; }).slice(0, 8);
  };
  var STAT = [['median|middle|typical', 'median'], ['average|mean|avg', 'mean'], ['total|sum|combined|altogether', 'total'], ['largest|biggest|highest|maximum|max|most expensive', 'max'], ['smallest|lowest|minimum|min|cheapest', 'min']];

  function norm(text) { return String(text == null ? '' : text).toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/\s+/g, ' ').trim(); }
  function any(re, s) { return new RegExp('(?:^|[^a-z])(?:' + re + ')(?![a-z])').test(s); }
  function strip(re, s) { return s.replace(new RegExp('(^|[^a-z])(?:' + re + ')(?![a-z])', 'g'), '$1 '); }

  /* "£100k", "1.5m", "250,000", "2 million" -> a number of pounds */
  var MONEY = /£\s*(\d[\d,]*(?:\.\d+)?)\s*(k|m|bn|million|thousand|grand)?\b|(\d[\d,]*(?:\.\d+)?)\s*(k|m|bn|million|thousand|grand)\b|(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d{4,}(?:\.\d+)?)(?!\s*(?:days?|weeks?|months?|years?|%))/;
  function money(m) {
    var n = parseFloat((m[1] || m[3] || m[5]).replace(/,/g, '')), u = (m[2] || m[4] || '').toLowerCase();
    return n * ({ k: 1e3, thousand: 1e3, grand: 1e3, m: 1e6, million: 1e6, bn: 1e9 }[u] || 1);
  }
  R.money = function (s) { var m = MONEY.exec(norm(s)); return m ? money(m) : null; };
  var MONEY_G = new RegExp(MONEY.source, 'g');

  // ── calculations: a small, safe arithmetic reader (no eval) ──
  function num(tok) { var m = /^£?(\d[\d,]*(?:\.\d+)?|\.\d+)(k|m|bn)?$/.exec(tok); if (!m) return null; return parseFloat(m[1].replace(/,/g, '')) * ({ k: 1e3, m: 1e6, bn: 1e9 }[m[2]] || 1); }
  R.arith = function (expr) {
    var s = expr.replace(/×|\bx\b|\btimes\b|\bmultiplied by\b/g, '*').replace(/÷|\bdivided by\b|\bover\b/g, '/').replace(/\bplus\b/g, '+').replace(/\bminus\b/g, '-').replace(/\s+/g, '');
    if (!/^[\d£.,kmbn+\-*/()%]+$/.test(s) || !/\d/.test(s)) return null;
    var toks = s.match(/£?(?:\d[\d,]*(?:\.\d+)?|\.\d+)(?:bn|k|m)?%?|[+\-*/()]/g);
    if (!toks || toks.join('') !== s) return null;
    var pos = 0;
    function peek() { return toks[pos]; }
    function factor() {
      var t = toks[pos++];
      if (t === '-') { var f = factor(); return f == null ? null : -f; }
      if (t === '(') { var v = sum(); if (toks[pos++] !== ')') return null; return v; }
      if (t == null) return null;
      var pct = /%$/.test(t), n = num(t.replace(/%$/, ''));
      return n == null ? null : pct ? n / 100 : n;
    }
    function term() { var v = factor(); while (v != null && (peek() === '*' || peek() === '/')) { var op = toks[pos++], r = factor(); if (r == null || (op === '/' && r === 0)) return null; v = op === '*' ? v * r : v / r; } return v; }
    function sum() { var v = term(); while (v != null && (peek() === '+' || peek() === '-')) { var op = toks[pos++], r = term(); if (r == null) return null; v = op === '+' ? v + r : v - r; } return v; }
    var out = sum();
    return pos === toks.length && out != null && isFinite(out) ? out : null;
  };
  function calc(s) {
    var c = s.replace(/^(?:what(?:'s| is)|calculate|calc|work out|compute|how much is)\s+/, '').replace(/[?=]+$/, '').trim(), m;
    var N = '£?\\s*\\d[\\d,]*(?:\\.\\d+)?\\s*(?:k|m|bn)?';
    var n = function (x) { return num(x.replace(/\s+/g, '')); };
    if ((m = new RegExp('^(\\d+(?:\\.\\d+)?)\\s*%\\s*of\\s*(' + N + ')$').exec(c))) return { kind: 'pct', a: +m[1], b: n(m[2]), value: +m[1] / 100 * n(m[2]), how: m[1] + '% of ' + m[2].trim() };
    if ((m = new RegExp('^(?:vat on|vat for|add vat to)\\s*(' + N + ')$|^(' + N + ')\\s*(?:\\+|plus|with|inc|including|incl\\.?)\\s*vat$').exec(c))) { var v = n(m[1] || m[2]); return { kind: 'vat', b: v, vat: v * 0.2, value: v * 1.2, how: 'VAT at the 20% standard rate on ' + (m[1] || m[2]).trim() }; }
    if ((m = new RegExp('^(?:add|plus)\\s*(\\d+(?:\\.\\d+)?)\\s*%\\s*(?:overheads?|margin|profit|contingency|uplift|mark-?up)?\\s*(?:to|on)\\s*(' + N + ')$').exec(c))) return { kind: 'add', value: n(m[2]) * (1 + m[1] / 100), how: n(m[2]) + ' plus ' + m[1] + '%' };
    if ((m = new RegExp('^(' + N + ')\\s*(\\+|plus|add|-|minus|less)\\s*(\\d+(?:\\.\\d+)?)\\s*%$').exec(c))) { var up = /\+|plus|add/.test(m[2]); return { kind: 'add', value: n(m[1]) * (1 + (up ? 1 : -1) * m[3] / 100), how: m[1].trim() + (up ? ' plus ' : ' less ') + m[3] + '%' }; }
    if ((m = new RegExp('^(?:a )?day rate (?:of )?(' + N + ')\\s*(?:to|as|in|into)?\\s*(?:an )?hourly(?: rate)?$|^(' + N + ')\\s*(?:a|per)\\s*day\\s*(?:to|as|in|into)?\\s*(?:an )?hourly(?: rate)?$').exec(c))) { var d = n(m[1] || m[2]); return { kind: 'day', value: d / 8, how: 'day rate ' + (m[1] || m[2]).trim() + ' over an 8-hour day' }; }
    if ((m = new RegExp('^(?:an )?hourly rate (?:of )?(' + N + ')\\s*(?:to|as|in|into)?\\s*(?:a )?day(?: rate)?$|^(' + N + ')\\s*(?:an|per)\\s*hour\\s*(?:to|as|in|into)?\\s*(?:a )?day(?: rate)?$').exec(c))) { var h = n(m[1] || m[2]); return { kind: 'hour', value: h * 8, how: 'hourly rate ' + (m[1] || m[2]).trim() + ' times an 8-hour day' }; }
    var a = R.arith(c);
    if (a != null && /[+\-*/×÷x%]|plus|minus|times|divided/.test(c) && /\d.*\d|%/.test(c)) return { kind: 'arith', value: a, how: c };
    return null;
  }

  /* Read a typed request. meta = { trades: [[slug, name]], regions: [names] }. Pure: no data, no network. */
  R.parse = function (text, meta) {
    var s = norm(text), f = { trades: [], regions: [], min: '', max: '', days: null, today: false, isNew: false, kind: '', sme: false, hasBrief: false, q: '', words: [], mine: false, sort: '', year: '', months: null };
    var out = { raw: String(text == null ? '' : text), text: s, route: 'code', intent: '', subject: '', stat: '', f: f, unknown: [], notes: [] };
    if (!s || !/[a-z0-9]/.test(s)) { out.route = 'empty'; out.intent = 'empty'; return out; }
    if (s.length > 300) { out.route = 'ai'; out.intent = 'long'; out.why = 'This is longer than a search or a sum, so it needs reading, which is the AI assistant\u2019s job.'; return out; }

    /* 28 Dec 2026: "what can I bid on this week" listed every tender closing this week, whatever the member's trade, area or size. It asks
       for open work that fits them and is not a Skip (f.canBid). About one tender ("can I bid on this?", "can I bid on Stanley Road") it is not this question. */
    var canBid = /\b(?:what|which|anything|something|everything|jobs?|work|tenders?|contracts?)\b[^?.]*\b(?:(?:can|could) (?:i|we)|(?:i|we) (?:can|could)) (?:bid|tender|quote)\b(?! (?:on|for) (?:this|that|it)(?! (?:week|month)))/.test(s);

    // 1. Reasoning, explanation, summary or writing: the AI's
    var hasNum = /\d/.test(s);
    if (REASON.test(s)) { out.route = 'ai'; out.intent = 'reason'; out.why = 'This asks for a judgement, an explanation or a summary, which needs the AI assistant.'; return out; }

    // 2. Calculations
    var c = calc(s);
    if (c && c.value != null && isFinite(c.value)) { out.intent = 'calc'; out.calc = c; return out; }

    // 3. Words that pick the subject and the job
    var awardsWord = /\b(awards?|awarded|won|winners?|winning|contract awards?|past (?:contracts|work|jobs)|historic|history|previous(?:ly)? (?:awarded|won))\b/.test(s);
    var tenderWord = /\b(tenders?|opportunit(?:y|ies)|contracts?|jobs?|work|projects?|notices?|open|live|bids?)\b/.test(s);
    var myWord = /\b(my (?:bids?|saved|tracked|shortlist(?:ed)?|list)|(?:i|i've|i have) (?:saved|tracked|bookmarked)|tracked (?:tenders|bids)|saved (?:tenders|bids)|(?:am i|i am|i'm) (?:tracking|saving|bidding on|following))\b/.test(s);
    var stat = STAT.filter(function (x) { return any(x[0], s); })[0];
    var countWord = /\b(how many|number of|count|how much work)\b/.test(s);

    // trades, regions, buyer kind
    var rest = s;
    // batch S: street names are set aside first (a pair that shares a word, "Victoria Park Road", is one name)
    var names = [];
    R.streets(s).forEach(function (x) { var l = names[names.length - 1]; if (l && x.at < l.end) l.end = x.end; else names.push({ at: x.at, end: x.end }); });
    for (var i = names.length - 1; i >= 0; i--) { names[i].name = s.slice(names[i].at, names[i].end); rest = rest.slice(0, names[i].at) + '\u0001' + i + '\u0001' + rest.slice(names[i].end); }
    if (names.length) f.street = true;
    TRADE_WORDS.forEach(function (t) { if (any(t[0], rest)) { if (f.trades.indexOf(t[1]) < 0) f.trades.push(t[1]); rest = strip(t[0], rest); } });
    // a trade written out as Bidly names it ("Roofing", "Asbestos")
    (meta && meta.trades || []).forEach(function (t) { var w = t[1].toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); if (any(w, rest) && f.trades.indexOf(t[0]) < 0) { f.trades.push(t[0]); rest = strip(w, rest); } });
    REGION_WORDS.forEach(function (r) { if (any(r[0], rest)) { r[1].forEach(function (x) { if (f.regions.indexOf(x) < 0) f.regions.push(x); }); rest = strip(r[0], rest); } });
    if (/\buk[- ]wide|across the uk|national(?:ly)?\b/.test(rest)) out.notes.push('Notices that name no region are not in any region\u2019s list: search without a region to see them.');
    KIND_WORDS.forEach(function (k) { if (!f.kind && any(k[0], rest)) { f.kind = k[1]; rest = strip(k[0], rest); } });
    if (/\b(sme|smes|small business(?:es)?|small firms?|suitable for small)\b/.test(rest)) f.sme = true;
    if (/\b(with (?:a )?brief|has (?:a )?brief|briefed)\b/.test(rest)) f.hasBrief = true;
    if (/\b(for me|match(?:es|ing)? me|that (?:fit|suit|match) me|fit me|my profile|my trades?|my area|my region|my size|in my (?:area|region))\b/.test(s) || canBid) f.mine = true;
    if (canBid) f.canBid = true;
    if (/\b(new|newly published|published this week|just published|added this week|fresh)\b/.test(rest) && !/\bnew build\b/.test(s)) f.isNew = true;
    var quoted = /"([^"]{2,60})"/.exec(out.raw.replace(/[\u201c\u201d]/g, '"'));
    var mention = /\b(?:mentioning|containing|with the words?|that mention|that say)\s+([a-z0-9][a-z0-9 &-]{1,40}?)(?=$|[,.?!]| in | over | under | closing| from )/.exec(s);
    if (quoted) f.q = quoted[1].trim(); else if (mention) f.q = mention[1].trim();
    /* Batch M: the other words that are not a trade, a place, a buyer kind, a size, a date or a filler word (the "kitchen"
       of "kitchen refurbishment") narrow the search: each must be in the notice's title, buyer or text (they were dropped). */
    if (!quoted && !mention) f.words = rest.replace(/\u0001(\d+)\u0001/g, function (x, i) { return ' ' + names[+i].name + ' '; }).replace(MONEY_G, ' ').split(/[^a-z0-9&'-]+/).filter(function (w) { return w.length >= 3 && !/\d/.test(w) && !FILLER.test(w); })
      .filter(function (w, i, a) { return a.indexOf(w) === i; }).slice(0, 6);

    // value
    var mm = [], mx; MONEY_G.lastIndex = 0;
    while ((mx = MONEY_G.exec(s))) { if (mx[5] && /^(19|20)\d\d$/.test(mx[5])) continue; mm.push({ v: money(mx), at: mx.index, end: mx.index + mx[0].length }); }
    var before = function (m) { return s.slice(Math.max(0, m.at - 22), m.at); };
    if (mm.length >= 2 && /\b(between|from)\b[^£\d]*$/.test(before(mm[0]))) { f.min = String(Math.min(mm[0].v, mm[1].v)); f.max = String(Math.max(mm[0].v, mm[1].v)); }
    else if (mm.length >= 2 && /^\s*(?:-|to|and)\s*$/.test(s.slice(mm[0].end, mm[1].at))) { f.min = String(Math.min(mm[0].v, mm[1].v)); f.max = String(Math.max(mm[0].v, mm[1].v)); }
    else mm.forEach(function (m) {
      var b = before(m);
      if (/(over|above|more than|greater than|at least|minimum|min|bigger than|larger than|exceeding|>=?|\+)\s*$/.test(b) || /^\s*(\+|or more|and (?:over|above|up)|plus)\b/.test(s.slice(m.end))) f.min = String(m.v);
      else if (/(under|below|less than|up to|at most|maximum|max|smaller than|no more than|not over|<=?)\s*$/.test(b) || /^\s*(or less|and under|and below)\b/.test(s.slice(m.end))) f.max = String(m.v);
      else if (/(around|about|roughly|approximately|circa|~)\s*$/.test(b)) { f.min = String(Math.round(m.v * 0.75)); f.max = String(Math.round(m.v * 1.25)); out.notes.push('"About" is read as 25% either side.'); }
      else out.unknown.push(s.slice(m.at, m.end).trim() + ' (say over, under or between)');
    });

    // time
    var dm;
    if (/\bclos(?:e|es|ing) today|deadline today|due today\b/.test(s)) { f.days = 0; f.today = true; }
    else if (/\b(tomorrow)\b/.test(s)) f.days = 1;
    else if ((dm = /\b(?:next|within|in the next|in|over the next)\s+(\d{1,3})\s*days?\b/.exec(s))) f.days = +dm[1];
    else if ((dm = /\b(?:next|within|in the next|in|over the next)\s+(\d{1,2})\s*weeks?\b/.exec(s))) f.days = +dm[1] * 7;
    else if (/\b(this week|next 7 days|within a week|in a week|7 days|end of the week|by friday|by sunday)\b/.test(s)) f.days = 7;
    else if (/\b(next week|two weeks|fortnight|14 days)\b/.test(s)) f.days = 14;
    else if (/\b(this month|next month|within a month|in a month|30 days|next few weeks)\b/.test(s)) f.days = 30;
    else if (/\bclosing soon|closes soon|soon\b/.test(s)) f.days = 14;
    if (canBid && f.days != null && !/\bclos|deadline|due|ends?\b|ending\b/.test(s)) { f.days = null; f.today = false; out.notes.push('Shows the work open to you now, not only what closes in that time: add \u201cclosing this week\u201d for that.'); }
    if (f.days != null && !/\bclos|deadline|due|ends?|ending|left|before\b/.test(s) && /\b(published|new|added)\b/.test(s)) { f.isNew = true; f.days = null; }
    var ym = /(?:^|[^£\d,.])(20[0-4]\d)(?![\d,.]|\s*(?:k|m|bn|million|thousand)\b)/.exec(s);
    if (ym) f.year = ym[1];
    var lm = /\b(?:last|past|previous)\s+(\d{1,2})\s*months?\b/.exec(s);
    if (lm) f.months = +lm[1]; else if (/\b(last|past) (?:12 months|year)\b/.test(s)) f.months = 12; else if (/\bthis year\b/.test(s)) f.year = String(new Date().getFullYear());

    // sorting
    if (/\b(biggest|largest|highest(?: value)?|most valuable|by value|top value)\b/.test(s) && !stat) f.sort = 'value';
    else if (/\b(closing (?:soonest|first|next)|soonest|by deadline|earliest deadline|ending soonest)\b/.test(s)) f.sort = 'closing';
    else if (/\b(newest|latest|most recent|recently published)\b/.test(s)) f.sort = 'newest';
    if (stat && stat[1] === 'max' && !/\bvalue|award|worth|paid\b/.test(s) && tenderWord && !awardsWord) { f.sort = 'value'; stat = null; }

    // place names Bidly cannot place: regions only (no towns, no counties)
    var plm, PL = /\b(?:in|near|around|at)\s+([a-z][a-z'-]+)/g, SKIP = /^(the|a|an|my|this|next|last|past|scotland|wales|london|england|northern|north|south|east|west|yorkshire|total|value|plain|order|full|which|days?|weeks?|months?|each|every|all|any|it|them|there|time|stock|between|over|under|least|most|once|risk|our|your|their|one|two|three|least|value|uk|britain|great|gb|public|private|progress)$/;
    var lost = [];
    while ((plm = PL.exec(s))) { var w = plm[1]; if (!SKIP.test(w) && !names.some(function (n) { return n.name.split(/\s+/).indexOf(w) >= 0; }) && !TRADE_WORDS.some(function (t) { return any(t[0], w); }) && !REGION_WORDS.some(function (r) { return any(r[0], w); }) && !KIND_WORDS.some(function (k) { return any(k[0], w); }) && !/\d/.test(w)) lost.push(w); }

    var anyFilter = f.trades.length || f.regions.length || f.min || f.max || f.days != null || f.isNew || f.kind || f.sme || f.hasBrief || f.q || f.mine || f.sort || f.street;
    if (!anyFilter) f.words = [];   // words alone are a plain text search (Find work), not a filter on top of nothing
    // 28 Dec 2026: a place Bidly does not know was called "not used" while its name was searched for in the notices
    lost.forEach(function (w) {
      if (f.words.indexOf(w) >= 0) out.notes.push('\u201c' + w + '\u201d is not a place Bidly knows, so it looks for the word in the notices.');
      else out.unknown.push('"' + w + '" is not a region Bidly knows (notices give regions such as South West, not towns)');
    });

    // 4. Reminders, alert emails, the visitor's own bids, help
    if (/\b(remind|reminders?|calendar|diary|ics)\b/.test(s)) { out.intent = 'remind'; var bm = /(\d{1,2})\s*days? before/.exec(s); out.daysBefore = bm ? +bm[1] : /\bday before\b/.test(s) ? 1 : 2; out.subject = myWord || !anyFilter ? 'bids' : 'tenders'; return out; }
    if (/\b(alert me|notify me|email me|text me|tell me when|let me know when)\b/.test(s)) { out.intent = 'alerts'; out.subject = 'tenders'; return out; }
    if (myWord) { out.intent = countWord ? 'count' : 'list'; out.subject = 'bids'; return out; }
    if (/^(help|\?|hi|hello|what can (?:you|i) (?:do|ask)|how does this work|what can i ask(?: you)?|examples?)\??$/.test(s)) { out.intent = 'help'; return out; }

    // 5. Who wins, who buys (counted from award notices)
    if (/\b(who (?:wins|won|gets|has won)|top (?:winners?|suppliers?|contractors?|companies|firms)|which (?:companies|firms|contractors|suppliers) (?:win|won)|most awards|competitors?)\b/.test(s)) { out.intent = 'top'; out.subject = 'winners'; return out; }
    if (/\b(who (?:buys|buys most|spends|awards most|tenders most)|top buyers?|biggest buyers?|which (?:councils|buyers|authorities|bodies) (?:buy|spend|award|tender))\b/.test(s)) { out.intent = 'top'; out.subject = 'buyers'; return out; }

    // 6. Statistics and counts
    if (countWord && stat && stat[1] === 'total') stat = null;
    if (stat) { out.intent = 'stat'; out.stat = stat[1]; out.subject = awardsWord || !/\b(open|live|tenders?|opportunit)/.test(s) ? 'awards' : 'tenders'; return out; }
    if (countWord) { out.intent = 'count'; out.subject = awardsWord ? 'awards' : 'tenders'; return out; }

    // 7. Lists with filters
    if (awardsWord && (anyFilter || tenderWord)) { out.intent = 'list'; out.subject = 'awards'; return out; }
    if (anyFilter || (tenderWord && !hasNum && s.split(' ').length <= 6)) { out.intent = 'list'; out.subject = 'tenders'; return out; }

    // 8. Nothing Bidly can do in plain code
    out.route = 'ai'; out.intent = 'unknown';
    out.why = 'This is not a filter, a count, a statistic, a reminder or a sum that Bidly can work out in plain code, so it would need the AI assistant.';
    return out;
  };

  var parseWords = R.parse;
  R.parse = function (text, meta) {
    var p = parseWords(text, meta);
    if (p.f.street && /^(awards|winners|buyers)$/.test(p.subject)) p.unknown.push('the street name (award figures are not narrowed by it)');
    return p;
  };

  // ── answers, in the browser, on the loaded data ──
  var BS = root && root.BS;
  function fmt(v) { return BS ? BS.money(v) : '£' + Math.round(v); }
  function readLine(p) {
    var f = p.f, bits = [];
    if (f.mine) bits.push(f.canBid ? 'open to you (your trade, area and job size, no Skips)' : 'your saved profile');
    if (f.trades.length) bits.push(f.trades.map(function (t) { return BS.tradeName(t); }).join(' or '));
    if (f.regions.length) bits.push(f.regions.join(' or ') + ' (notices that name it)');
    if (f.kind) bits.push(BS.buyerType(f.kind) + ' buyers');
    if (f.min && f.max) bits.push('value ' + BS.moneyShort(+f.min) + ' to ' + BS.moneyShort(+f.max));
    else if (f.min) bits.push('value at least ' + BS.moneyShort(+f.min));
    else if (f.max) bits.push('value up to ' + BS.moneyShort(+f.max));
    if (f.today) bits.push('closing today'); else if (f.days != null) bits.push('closing within ' + f.days + ' day' + (f.days === 1 ? '' : 's'));
    if (f.isNew) bits.push('new in the last 7 days');
    if (f.sme) bits.push('marked suitable for SMEs');
    if (f.hasBrief) bits.push('with a Bidly brief');
    if (f.q) bits.push('mentioning "' + f.q + '"');
    if (p.subject === 'tenders' && (f.words || []).length) bits.push('mentioning "' + f.words.join('", "') + '"');
    if (f.year) bits.push('in ' + f.year);
    if (f.months) bits.push('in the last ' + f.months + ' months');
    if (f.sort) bits.push({ value: 'highest value first', closing: 'closing soonest first', newest: 'newest first' }[f.sort]);
    return bits;
  }
  function tenderRows(p) {
    var f = p.f, prefs = BS.prefs();
    var ff = { q: f.q, words: f.words, trades: f.trades, regions: f.regions, min: f.min, max: f.max, deadline: f.today ? '1' : f.days != null ? String(f.days) : '', kind: f.kind, isNew: f.isNew, hasBrief: f.hasBrief, abroad: false, sort: f.sort || 'closing' };
    var rows = BS.applyTenderFilters(ff).filter(function (t) {
      if (f.sme && t.sme !== true) return false;
      if (f.mine && !BS.matches(t, prefs)) return false;
      if (f.canBid && BS.nudge.verdictOf(t, prefs).v === 'no-go') return false;
      if (f.today && (!t.deadline || BS.lastDay(t.deadline) !== BS.today())) return false;
      return true;
    });
    return { rows: rows, find: f.sme || f.mine || f.today ? null : ff };
  }
  /* 28 Dec 2026: award questions are counted from 2025 on, where the record is full; the older awards (half the download) are fetched and
     counted only when an earlier year is asked for. */
  function olderAsked(f) { var y = BS.DENSE_FROM.slice(0, 4); return (!!f.year && f.year < y) || (!!f.months && new Date(Date.now() - f.months * 30.44 * 864e5).toISOString().slice(0, 4) < y); }
  function awardRows(p) {
    var f = p.f, prefs = BS.prefs(), since = f.months ? new Date(Date.now() - f.months * 30.44 * 864e5).toISOString().slice(0, 10) : '';
    var old = olderAsked(f);
    return BS.data.awards.filter(function (a) {
      if (a.overseas || (!old && !(a.date >= BS.DENSE_FROM))) return false;
      if (f.trades.length && !a.trades.some(function (x) { return f.trades.indexOf(x) >= 0; })) return false;
      if (f.regions.length && !f.regions.some(function (r) { return BS.awardInRegion(a, r); })) return false;
      if (f.mine && !((!prefs.trades.length || a.trades.some(function (x) { return prefs.trades.indexOf(x) >= 0; })) && (!prefs.areas.length || prefs.areas.some(function (r) { return BS.awardInRegion(a, r); })))) return false;
      if (f.min && !(a.value >= +f.min)) return false;
      if (f.max && !(a.value && a.value <= +f.max)) return false;
      if (f.year && (a.date || '').slice(0, 4) !== f.year) return false;
      if (since && !(a.date && a.date >= since)) return false;
      if (f.q && (a.title + ' ' + a.buyer + ' ' + (a.description || '')).toLowerCase().indexOf(f.q) < 0) return false;
      return true;
    });
  }
  function median(v) { var s = v.slice().sort(function (a, b) { return a - b; }), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; }
  function tItem(t) { var l = BS.left(t); return { href: '#/t/' + BS.id(t.id), title: t.title, sub: t.buyer + ' \u00b7 ' + BS.regionsLabel(t.regions, t) + ' \u00b7 ' + l.text, right: t.value ? BS.moneyShort(t.value) : 'Value not given' }; }
  function aItem(a) { return { href: '#/award/' + BS.id(a.id), title: a.title, sub: (a.suppliers[0] || 'Winner not named') + ' \u00b7 ' + BS.awardDate(a, true) + ' \u00b7 ' + BS.regionsLabel(a.regions, a), right: BS.awardValueText(a, true) }; }
  R.HELP = ['roofing tenders in Scotland over £100k closing this week', 'how many open tenders', 'median award for electrical', 'who wins most roofing work in London', 'remind me 3 days before my bids close', '20% of £45,000'];

  /* An .ics file the visitor's own calendar uses to remind them: Bidly sends nothing. */
  R.ics = function (tenders, daysBefore) {
    var stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
    var esc2 = function (s) { return String(s).replace(/([,;\\])/g, '\\$1').replace(/\n/g, ' ').slice(0, 200); };
    var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Bidly//Tender deadlines//EN', 'CALSCALE:GREGORIAN'];
    tenders.forEach(function (t) {
      var d = t.deadline.length > 10 ? new Date(t.deadline) : new Date(t.deadline + 'T17:00:00Z'), z = d.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
      lines.push('BEGIN:VEVENT', 'UID:' + esc2(t.id).replace(/[^a-z0-9-]/gi, '') + '@bidly.guru', 'DTSTAMP:' + stamp, 'DTSTART:' + z, 'DTEND:' + z, 'SUMMARY:' + esc2('Tender closes: ' + t.title),
        'DESCRIPTION:' + esc2('Buyer: ' + t.buyer + '. Check the closing time on the official notice: ' + t.url), 'URL:' + t.url,
        'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc2('Tender closes in ' + daysBefore + ' day(s): ' + t.title), 'TRIGGER:-P' + daysBefore + 'D', 'END:VALARM', 'END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    return lines.join('\r\n');
  };

  /* parsed: the request as Ask Nudge already read it (N.parseAsk: towns too). Without it the words are read here again. */
  R.answer = function (text, parsed) {
    var p = parsed || R.parse(text, BS.data.meta);
    var A = { route: p.route, intent: p.intent, parsed: p, read: [], items: [], notes: p.notes.slice(), unknown: p.unknown.slice(), ai: false };
    if (p.route === 'empty') { A.headline = 'Type a question, for example: ' + R.HELP[0] + '.'; return Promise.resolve(A); }
    if (p.route === 'ai') { A.why = p.why; return Promise.resolve(A); }
    var needAwards = p.subject === 'awards' || p.subject === 'winners' || p.subject === 'buyers';
    // batch G: award descriptions are in their own files; only a question that searches award words fetches them all
    return (needAwards ? BS.need([olderAsked(p.f || {}) ? 'awards-whole' : 'awards']).then(function () { return p.f && p.f.q ? BS.allAwardText() : null; }) : Promise.resolve()).then(function () {
      A.read = readLine(p);
      if (needAwards && !olderAsked(p.f)) A.notes.push('Counted from awards dated from January 2025 on, where Bidly\u2019s record is full. Name an earlier year for older ones.');
      var f = p.f, r, vals, n;
      if (p.intent === 'help') { A.headline = 'Ask for tenders, counts, award figures, reminders or sums. These are worked out on Bidly\u2019s data in plain code, with no AI.'; A.examples = R.HELP; return A; }
      if (p.intent === 'calc') {
        var c = p.calc; A.prov = 'calc';
        var gbp = /£/.test(p.raw) || c.kind === 'vat' || c.kind === 'day' || c.kind === 'hour' ? '£' : '', mv = function (v) { return (v < 0 ? '-' : '') + gbp + fmt2(Math.abs(v)); };
        A.headline = c.kind === 'vat' ? 'VAT ' + mv(c.vat) + ', total ' + mv(c.value) : (c.kind === 'arith' ? '= ' : '') + mv(c.value) + (c.kind === 'day' ? ' an hour' : c.kind === 'hour' ? ' a day' : '');
        A.read = [c.how]; if (c.kind === 'day' || c.kind === 'hour') A.notes.push('Assumes an 8-hour working day, as the Labour page does.');
        if (c.kind === 'vat') A.notes.push('Standard rate 20%. Some building work is zero-rated or reduced-rate; check with HMRC guidance.');
        return A;
      }
      if (p.subject === 'bids') {
        var s = BS.saved(), ids = Object.keys(s).filter(BS.isSaved), list = ids.map(function (id) { return { id: id, t: BS.byId('tenders', id), m: s[id] }; });
        if (p.intent === 'remind') {
          var due = list.filter(function (x) { return x.t && x.t.deadline && BS.isOpen(x.t); }).sort(function (a, b) { return a.t.deadline.localeCompare(b.t.deadline); });
          A.prov = 'you';
          if (!due.length) { A.headline = ids.length ? 'None of your tracked tenders has an open closing date.' : 'You are not tracking any tender yet. Tap the bookmark on a tender, then ask again.'; return A; }
          A.headline = due.length + ' tracked tender' + (due.length === 1 ? '' : 's') + ' with a closing date. Download the reminders for your own calendar.';
          A.items = due.slice(0, 8).map(function (x) { return tItem(x.t); }); A.ics = { tenders: due.map(function (x) { return x.t; }), daysBefore: p.daysBefore };
          A.notes.push('Your calendar reminds you ' + p.daysBefore + ' day' + (p.daysBefore === 1 ? '' : 's') + ' before each closing time. Bidly itself sends no reminder.');
          return A;
        }
        A.prov = 'you';
        A.headline = ids.length ? 'You are tracking ' + ids.length + ' tender' + (ids.length === 1 ? '' : 's') + '.' : 'You are not tracking any tender yet.';
        var by = {}; list.forEach(function (x) { var k = BS.statusName(x.m.status); by[k] = (by[k] || 0) + 1; });
        if (ids.length) A.read = Object.keys(by).map(function (k) { return k + ': ' + by[k]; });
        A.items = list.filter(function (x) { return x.t; }).sort(function (a, b) { return (a.t.deadline || '9999').localeCompare(b.t.deadline || '9999'); }).slice(0, 8).map(function (x) { return tItem(x.t); });
        return A;
      }
      if (p.intent === 'remind') {
        r = tenderRows(p).rows.filter(function (t) { return t.deadline; }); A.prov = 'calc';
        A.headline = r.length ? r.length + ' open tender' + (r.length === 1 ? '' : 's') + ' match. Download reminders for your own calendar.' : 'No open tender matches, so there is nothing to remind you of.';
        A.items = r.slice(0, 8).map(tItem); if (r.length) A.ics = { tenders: r.slice(0, 50), daysBefore: p.daysBefore };
        A.notes.push('Your calendar does the reminding. Bidly itself sends no reminder.');
        return A;
      }
      if (p.intent === 'alerts') {
        r = tenderRows(p).rows; A.prov = 'calc';
        A.headline = (BS.alertsOn() ? 'To get these by email, switch on alert emails in More > Settings. ' : 'Bidly does not send alert emails yet. ') + r.length + ' open tender' + (r.length === 1 ? ' matches' : 's match') + ' this today.';
        A.items = r.slice(0, 5).map(tItem);
        return A;
      }
      if (p.intent === 'top') {
        r = awardRows(p); A.prov = 'calc';
        var m = {};
        r.forEach(function (a) { (p.subject === 'winners' ? (a.supplier_ids || []).map(function (id, i) { return [id, a.suppliers[i]]; }) : [[a.buyer_id, a.buyer]]).forEach(function (k) { if (!k[0]) return; var x = m[k[0]] || (m[k[0]] = { id: k[0], name: k[1], n: 0, v: 0 }); x.n++; if (a.counted && a.value) x.v += a.value; }); });
        var top = Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return b.n - a.n || b.v - a.v; }).slice(0, 8);
        A.headline = top.length ? (p.subject === 'winners' ? 'Most awards won' : 'Most awards made') + ', counted from ' + r.length.toLocaleString('en-GB') + ' published award notice' + (r.length === 1 ? '' : 's') + '.' : 'No award notice matches.';
        A.items = top.map(function (x) { return { href: '#/' + (p.subject === 'winners' ? 'company' : 'buyer') + '/' + BS.id(x.id), title: x.name, sub: x.n + ' award' + (x.n === 1 ? '' : 's') + (x.v ? ' \u00b7 ' + BS.moneyShort(x.v) + ' published value' : ''), right: '' }; });
        A.notes.push('A count of published notices, not market share: many contracts are never published.');
        return A;
      }
      if (p.subject === 'awards') {
        r = awardRows(p); A.prov = 'calc';
        vals = r.filter(function (a) { return a.counted && a.value; }).map(function (a) { return a.value; }); n = vals.length;
        if (p.intent === 'count' || p.stat === '') { A.headline = r.length.toLocaleString('en-GB') + ' award notice' + (r.length === 1 ? '' : 's') + ' (' + n.toLocaleString('en-GB') + ' with a published value).'; }
        if (p.intent === 'stat') {
          var st = p.stat;
          if ((st === 'median' || st === 'mean') && n < 5) A.headline = 'Only ' + n + ' published award value' + (n === 1 ? '' : 's') + ' match, too few for a ' + (st === 'mean' ? 'fair average' : 'median') + ' (Bidly needs at least 5).';
          else if (!n) A.headline = 'No published award value matches.';
          else if (st === 'median') A.headline = 'Median award: ' + fmt(median(vals)) + ' (from ' + n.toLocaleString('en-GB') + ' published values).';
          else if (st === 'mean') A.headline = 'Average award: ' + fmt(vals.reduce(function (a, b) { return a + b; }, 0) / n) + ' (from ' + n.toLocaleString('en-GB') + ' published values; the median is less pulled by a few big jobs: ' + fmt(median(vals)) + ').';
          else if (st === 'total') A.headline = 'Total published award value: ' + fmt(vals.reduce(function (a, b) { return a + b; }, 0)) + ' across ' + n.toLocaleString('en-GB') + ' awards.';
          else if (st === 'max' || st === 'min') {
            var pick = r.filter(function (a) { return a.counted && a.value; }).sort(function (a, b) { return st === 'max' ? b.value - a.value : a.value - b.value; });
            A.headline = (st === 'max' ? 'Largest' : 'Smallest') + ' published award: ' + fmt(pick[0].value) + '.'; A.items = pick.slice(0, 5).map(aItem);
          }
          A.notes.push('Framework ceilings, one-off very large awards and work outside the UK are left out of the values, as on Intelligence.');
        }
        if (p.intent === 'list') {
          var srt = r.slice().sort(f.sort === 'value' ? function (a, b) { return (b.value || 0) - (a.value || 0); } : function (a, b) { return (b.date || '').localeCompare(a.date || ''); });
          A.headline = r.length.toLocaleString('en-GB') + ' award notice' + (r.length === 1 ? '' : 's') + ' match.'; A.items = srt.slice(0, 8).map(aItem);

        } else if (!A.items.length && r.length) A.items = r.slice().sort(function (a, b) { return (b.date || '').localeCompare(a.date || ''); }).slice(0, 3).map(aItem);
        return A;
      }
      // open tenders
      var tr = tenderRows(p); r = tr.rows; A.prov = 'calc';
      vals = r.filter(function (t) { return t.value; }).map(function (t) { return t.value; }); n = vals.length;
      if (p.intent === 'stat') {
        var st2 = p.stat;
        if ((st2 === 'median' || st2 === 'mean') && n < 5) A.headline = 'Only ' + n + ' open tender' + (n === 1 ? '' : 's') + ' with a published value match, too few for a ' + (st2 === 'mean' ? 'fair average' : 'median') + '.';
        else if (!n) A.headline = 'No open tender with a published value matches.';
        else if (st2 === 'median') A.headline = 'Median buyer estimate: ' + fmt(median(vals)) + ' (' + n + ' of ' + r.length + ' open tenders publish a value).';
        else if (st2 === 'mean') A.headline = 'Average buyer estimate: ' + fmt(vals.reduce(function (a, b) { return a + b; }, 0) / n) + ' (' + n + ' of ' + r.length + ' open tenders publish a value).';
        else if (st2 === 'total') A.headline = 'Total of buyer estimates: ' + fmt(vals.reduce(function (a, b) { return a + b; }, 0)) + ' (' + n + ' of ' + r.length + ' open tenders publish a value).';
        else { var pk = r.filter(function (t) { return t.value; }).sort(function (a, b) { return st2 === 'max' ? b.value - a.value : a.value - b.value; }); A.headline = (st2 === 'max' ? 'Largest' : 'Smallest') + ' open tender: ' + fmt(pk[0].value) + ' (buyer\u2019s estimate).'; A.items = pk.slice(0, 5).map(tItem); }
        if (!A.items.length) A.items = r.slice(0, 5).map(tItem);
      } else {
        A.headline = r.length + ' open UK tender' + (r.length === 1 ? '' : 's') + (p.intent === 'count' ? '' : ' match') + '.';
        if (!r.length && A.read.length > 1) A.notes.push('Nothing matches all of these at once. Try leaving one out.');
        A.items = r.slice(0, p.intent === 'count' ? 3 : 8).map(tItem);
      }
      if (tr.find) A.find = tr.find;
      return A;
    });
  };
  function fmt2(v) { var neg = v < 0, a = Math.abs(v), s = a.toLocaleString('en-GB', { maximumFractionDigits: 2, minimumFractionDigits: a % 1 ? 2 : 0 }); return (neg ? '-' : '') + s; }

  if (typeof module !== 'undefined' && module.exports) module.exports = R;
  if (BS) BS.reader = R;
})(typeof window !== 'undefined' ? window : this);
