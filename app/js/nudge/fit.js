/* Nudge, the plain-code brain of Bidly (ZERO AI), part 1 of 4: can I bid, ranking and the daily briefing.
   Everything here is worked out from fields a notice publishes and what the visitor told Bidly (trades, area,
   job size). Nothing is invented: a field the notice does not give is said to be "not published".
   Parts: nudge/fit.js (this), nudge/text.js (names, summaries, explain, checklist, reminders), nudge/market.js (awards
   and the price graph), nudge/ask.js (reading what is typed into Ask Nudge). All add to BS.nudge. Needs core.js.
   Also runs in Node for tests/unit.test.js.
   Who answers what: counts, filters, matching, reminders, sums, checklists, summaries are plain code (nudge/*.js and
   reader.js). Only free text the reader cannot read, a plain-English explanation and checklist wording may go to the AI
   client (ai.js), which is OFF unless config.json says ai_enabled true with a gateway, and then only for signed-in
   accounts it is open to (Bidly's function decides). The plain-code answer is always shown. See design/bidly/NUDGE-AI-SPEC.md. */
(function (root) {
  'use strict';
  var BS = root.BS, N = BS.nudge = {};

  // ── words ──
  N.SMARTER = 'Smarter answers coming';
  var THE = { 'North East': 1, 'North West': 1, 'East Midlands': 1, 'West Midlands': 1, 'East of England': 1, 'South East': 1, 'South West': 1 };
  N.place = function (r) { return (THE[r] ? 'the ' : '') + r; };
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }
  N.plural = plural;
  function list(words) { return words.length < 2 ? (words[0] || '') : words.slice(0, -1).join(', ') + ' and ' + words[words.length - 1]; }
  N.list = list;
  /* A trade in running text: "roofing", but "M&E" stays as written. */
  function lowTrade(slug) { var s = BS.shortTrade(slug); return /^[A-Z&]{2,}/.test(s) ? s : s.toLowerCase(); }
  N.lowTrade = lowTrade;
  N.days = function (t) { return t && t.deadline ? BS.daysTo(t.deadline) : null; };
  N.daysText = function (d) { return d == null ? '' : d <= 0 ? 'today' : d === 1 ? 'tomorrow' : 'in ' + d + ' days'; };

  // ── who may bid (batch P) ──
  /* A notice can be kept for some firms only: t.reserved = { kind, quote, regions } (the service finds it in the notice's own
     words). "Ashton Library Scaffolding" was "any firm can send a bid" and a Bid; its text keeps it for firms in Greater Manchester.
     Bidly does not know where a firm is based, how big it is or what it has joined, so such a tender is never a Bid. */
  var LIMIT = {
    area: { short: 'Local firms only', why: 'The buyer has reserved this for firms based in one area', check: 'that your firm is based in the area it is reserved for' },
    uk: { short: 'UK firms only', why: 'The buyer has reserved this for firms in the UK', check: 'that your firm is registered in the UK' },
    small: { short: 'Small and medium firms', why: 'Kept for small and medium firms and community bodies. Most trade firms qualify', check: 'that yours does in the notice' },
    supported: { short: 'Supported businesses only', why: 'The buyer has reserved this for supported businesses or public service mutuals', check: 'that your firm is of the kind it is reserved for' },
    invited: { short: 'Invited firms only', why: 'Only firms the buyer has invited can bid', no: true },
    members: { short: 'Framework members only', why: 'Only firms already on the buyer\u2019s framework can bid', no: true },
    market: { short: 'Join the purchasing system first', why: 'Only firms on the buyer\u2019s dynamic market can bid, and any firm can apply to join one: join it first', check: 'how to join the purchasing system', join: true },
    body: { short: 'Members of a trade body only', why: 'The notice says bidders must belong to a named body', check: 'that your firm belongs to the body it names' },
    accredited: { short: 'Approved firms only', why: 'The notice asks for a named approval, licence or accreditation', check: 'that your firm holds the approval it asks for' },   // batch Q: "Bidders must be Bauder approved contractors"
    part: { short: 'Some lots are reserved', why: 'The buyer has reserved some of the lots for certain firms', check: 'which lots your firm can bid for' },
    other: { short: 'Reserved contract', why: 'The notice says it is reserved, so not every firm can bid', check: 'which firms can bid' }
  };
  N.limit = function (t) {
    var r = t && t.reserved; if (!r) return null;
    var also = r.more && r.more.kind === 'small' && !r.more.quote ? ' It is also kept for small and medium firms and community bodies.' : r.more && r.more.quote ? ' It also says: \u201c' + r.more.quote + '\u201d' : '';   // batch Q: a second limit in the same notice
    var k = r.part ? 'part' : r.kind === 'members' && /dynamic|\bdps\b/i.test(r.quote || '') ? 'market' : LIMIT[r.kind] ? r.kind : 'other', L = LIMIT[k];
    return { kind: k, s: L.no ? 'no' : 'check', short: L.short, why: L.why + '.', check: L.check || '', join: !!L.join, regions: r.regions || [], quote: r.quote || '', full: L.why + '.' + (r.quote ? ' The notice says: \u201c' + r.quote + '\u201d' : '') + (r.place ? ' The area given is ' + r.place + '.' : '') + also,
      ask: k === 'accredited' && r.quote && r.quote.length <= 120 ? 'The notice says \u201c' + r.quote + '\u201d Check that your firm holds it.' : '',   // short enough to say on a card
      approval: k === 'accredited' || !!(r.more && r.more.kind === 'accredited') };
  };
  /* Batch Q: "anyone can bid" is said only of a notice the service has read from start to end (t.read_whole, tools/export_data.py). A stored
     text is cut at 600 characters, and a limit written after that was missed; until a notice has been read again, who may bid is not known. */
  N.UNREAD = 'Bidly has not read the whole of this notice yet, so it does not know who may bid';
  N.unread = function (t) { return !t.read_whole; };

  // ── how the buyer is choosing (from the published procedure) ──
  N.method = function (t) {
    var m = String(t.method || '').toLowerCase(), lim = N.limit(t);
    if (lim && !/framework|call-off|call off/.test(m)) return { s: lim.s, short: lim.short, why: lim.full, limit: lim, join: lim.join };
    if (!m) return { s: 'check', short: 'Procedure not published', why: 'How the buyer is choosing is not published in Bidly\u2019s data. Check the notice.' };
    /* A dynamic purchasing system (or a dynamic market, its Procurement Act 2023 successor) stays open to new firms for its
       whole term: any firm can join and then bid, so it is "check", never "no". Only a framework call-off is closed. */
    if (/dynamic purchasing|\bdps\b|dynamic market/.test(m)) return { s: 'check', join: true, short: 'Join the purchasing system first', why: 'The buyer is choosing from firms on its ' + (/market/.test(m) ? 'dynamic market' : 'dynamic purchasing system') + ' (' + t.method + '). Any firm can apply to join it while it runs: join the purchasing system first (the notice says where), then you can bid.' };
    if (/framework|call-off|call off/.test(m)) return { s: 'no', short: 'Framework call-off', why: 'The buyer is choosing from firms already on a framework or purchasing system (' + t.method + '). If you are not already on it, you cannot bid.' };
    if (/single tender|direct award|without (?:prior )?publication|negotiated without/.test(m)) return { s: 'check', short: 'Single supplier', why: 'The procedure is "' + t.method + '": the buyer may already be talking to one firm. Read the notice before spending time on it.' };
    if (/restricted|negotiat|dialogue|innovation partnership|competitive flexible/.test(m)) return { s: 'check', short: 'Shortlist first', why: 'The procedure is "' + t.method + '": the buyer shortlists from a questionnaire first, and only shortlisted firms price the job.' };
    if (/open/.test(m)) return N.unread(t) ? { s: 'check', short: 'Who can bid not checked yet', why: 'Open procedure. ' + N.UNREAD + ': check it in the official notice.', unread: true }
      : { s: 'ok', short: 'Anyone can bid', why: 'Open procedure: any firm can send a bid, unless the tender pack limits who can.' };
    return { s: 'check', short: t.method, why: 'The procedure is "' + t.method + '". Check what it asks of bidders in the notice.' };
  };

  // ── Can I bid? ──
  /* Built on BS.eligibility (the full app's check), with two more published facts: the procedure and the time left.
     Returns { state, rows: [{k, s, why}], compared, unknown: [] }. The rows are the checklist under "Can I bid?"; the one
     label a tender shows is N.verdict's (batch M), never a second one from here. */
  N.canBid = function (t, p) {
    p = p || BS.prefs();
    var e = BS.eligibility(t, p), rows = [];
    var NAMES = { 'Still open': 'Still open', 'Area': 'Area', 'Job size': 'Job size', 'Your trade': 'Trade' };
    e.rows.forEach(function (r) { rows.push({ k: NAMES[r.k] || r.k, s: r.s, why: r.why }); });
    /* Batch N: the checklist agrees with the verdict (N.verdict): a ceiling or a value for several lots is not one job's
       size, and work that is not building work is a row of its own. */
    var card = N.cardOf ? N.cardOf(t, BS.data['bid-cards']) : null, sz = N.sizeFit(t, card, p), kind = N.kindFit(t, card, p);
    if (sz === 'ceiling' || sz === 'lots') rows.forEach(function (r) { if (r.k === 'Job size') { r.s = 'check'; r.why = sz === 'lots' ? BS.money(t.value) + ' covers ' + t.lots + ' lots. Check what one lot is worth.' : BS.money(t.value) + ' is the ceiling for the whole framework, not one job. Check the size of its jobs.'; } });
    if (N.partOnly(t, card, p)) rows.forEach(function (r) { if (r.k === 'Trade') { r.s = 'no'; r.part = true; r.why = 'It is one contract for ' + list(card.fits.slice(0, 2).map(lowTrade)) + ' work, not split into lots. ' + list(mineOf(t, p).map(BS.shortTrade)) + ' is only a part of it.'; } });
    if (buyersPlace(t)) rows.forEach(function (r) { if (r.k === 'Area' && r.s !== 'check') r.why = fromBuyer(t) + ' Your area: ' + p.areas.join(', ') + '.'; });
    if (placeholder(t)) rows.forEach(function (r) { if (r.k === 'Job size' && (p.min || p.max)) { r.s = 'check'; r.why = 'The notice\u2019s value is a placeholder, not a price. Check the size of the job.'; } });
    if (t.place_buyer && !t.overseas) rows.forEach(function (r) { if (r.k === 'Area' && p.areas.length) { r.s = 'check'; r.why = PLACE_BUYER(t); } });
    if (kind !== 'works') rows.push({ k: 'Kind of work', s: kind === 'no' ? 'no' : kind === 'ok' ? 'ok' : 'check', why: 'It reads as ' + CLASS[card['class']] + ', not building work' + (kind === 'ok' ? '. It is your kind of work.' : '.') });
    var m = N.method(t); rows.push({ k: 'How to bid', s: m.s, why: m.why });
    var d = N.days(t);
    if (d === 0 && BS.isOpen(t)) rows.push({ k: 'Time to prepare', s: 'no', why: N.closesToday(t) });
    else if (d != null && BS.isOpen(t) && d <= 3) rows.push({ k: 'Time to prepare', s: 'check', why: 'It closes ' + N.daysText(d) + ' (' + BS.dateTime(t.deadline) + '). That is very little time to prepare a bid.' });
    var state = rows.some(function (r) { return r.s === 'no'; }) ? 'no' : rows.every(function (r) { return r.s === 'ok'; }) ? 'ok' : 'check';
    var mine = [];
    mine.push(p.trades.length ? 'your trades (' + p.trades.map(BS.shortTrade).join(', ') + ')' : 'your trades (not set)');
    mine.push(p.areas.length ? 'your area (' + (p.reach === 'near' && p.home ? p.home + ' and next-door regions' : p.areas.join(', ')) + ')' : p.reach === 'uk' ? 'your area (anywhere in the UK)' : 'your area (not set)');
    mine.push(p.min || p.max ? 'your job size (' + (p.min ? BS.moneyShort(p.min) : '£0') + ' to ' + (p.max ? BS.moneyShort(p.max) : 'any size') + ')' : 'your job size (not set)');
    var unknown = ['insurance', 'accreditations', 'experience and references', 'turnover'];
    if (m.limit && m.limit.approval) unknown.splice(1, 1, 'any other accreditations');   // batch Q: one is in the notice, and is shown
    if (!t.value) unknown.unshift('the contract value (not published)');
    unknown.push('the exact site (notices give a region, not an address)');
    return {
      state: state, rows: rows,
      compared: 'I compared ' + list(mine) + ' with the notice\u2019s trade tags, region, value, closing date and procedure.',
      unknown: unknown,
      unknownText: 'Not checked: ' + list(unknown) + '. Look for these in the tender pack.'
    };
  };
  /* The short reasons for a card: what fits, then what does not, in plain words. */
  N.why = function (t, c) {
    c = c || N.canBid(t);
    var good = [], bad = [], unsure = [];
    c.rows.forEach(function (r) {
      if (r.k === 'Still open' && r.s === 'ok') return;
      var w = N.rowShort(t, r);
      if (!w) return;
      (r.s === 'ok' ? good : r.s === 'no' ? bad : unsure).push(w);
    });
    return { good: good, bad: bad, unsure: unsure };
  };
  N.rowShort = function (t, r) {
    var p = BS.prefs(), named = (t.regions || []).filter(function (x) { return x !== 'UK-wide'; });
    if (r.k === 'Trade') return r.part ? 'your trade is only a part of it' : r.s === 'ok' ? list(t.trades.filter(function (x) { return p.trades.indexOf(x) >= 0; }).map(lowTrade)) + ' is your trade' : !p.trades.length ? 'trades not set' : !t.trades.length ? 'trade not stated' : 'reads as ' + list(t.trades.map(BS.shortTrade)) + ', not your trade';
    if (r.k === 'Area') return r.s === 'ok' ? named.join(', ') + ' is in your area' : t.overseas ? 'outside the UK' : !named.length ? 'no region named' : !p.areas.length ? 'area not set' : t.place_buyer ? 'place of work not clear' : named.join(', ') + ' is outside your area';
    if (r.k === 'Job size') return !t.value || placeholder(t) ? 'value not published' : (!p.min && !p.max) ? 'job size not set' : BS.moneyShort(t.value) + (r.s === 'ok' ? ' is in your range' : ' is outside your range');
    if (r.k === 'How to bid') return N.method(t).short;
    if (r.k === 'Kind of work') return r.s === 'ok' ? 'your kind of work' : 'not building work';
    if (r.k === 'Time to prepare') return 'closes ' + N.daysText(N.days(t));
    if (r.k === 'Still open') return r.s === 'no' ? 'closed' : '';
    if (r.k === 'Closing date') return 'no closing date published';
    return '';
  };


  // ── THE verdict (batch M; what decides it: batch N): Bid, Maybe or Skip, and one line of why ──
  /* One function decides the verdict every screen shows (the Find work card, the top of the notice page, the bid brief,
     Home and My bids), so they can never disagree.
     Batch N (21 Dec 2026: 10 of 10 live tenders said Maybe). The verdict used to be the price card's: Bid needed 8 similar
     awards with their own estimates AND a buyer's estimate, which almost no notice has, so everything was Maybe. How well
     Bidly can check a PRICE does not say whether a job is right for a firm. Now four published facts decide it, against
     what the visitor set: the trade, the place, the size and the time left.
       Skip   a fact rules it out: closed, closes today, abroad, a call-off for firms already on a framework, not building
              work (and not a trade the visitor picked), another trade, one undivided contract for another trade with the
              visitor's only a part, another region, outside the job size.
       Bid    all four fit on published facts, and nothing below is open.
       Maybe  a fact is missing or needs reading: the reason names it and says what to check (no value, no region, no
              closing date, a framework, only part of the job, very little time, an estimate that looks low).
     A missing fact is never taken as a fit. With no trades or area set there is no Bid: the reason says those decide it.
     The price evidence (tools/bid_cards.py) is a note on a Bid ("14 similar awards to check your price against"), never the
     verdict, except "the estimate looks low". Free for everyone; no AI here, and never a probability of winning.
     THE SEAM for the shared AI analysis (batch L, data/analysis/): when its read is published, it may replace `why` and
     may only lower `v`, here and nowhere else. */
  N.VERDICT = { go: 'Bid', maybe: 'Maybe', 'no-go': 'Skip' };
  N.BASIS = 'from the published notice';
  N.VBASIS = 'Nudge\u2019s verdict: how the notice\u2019s published facts fit your trade, area, job size and time. It does not predict who will win.';
  /* What decides it, for a visitor who has set nothing yet (Find work, the notice page). */
  N.DECIDES = 'Four things decide it: your trade, where the work is, the job size and the days left. Bid means all four fit, Skip means one clearly does not, and Maybe names what the notice leaves out.';
  var VRANK = N.VRANK = { go: 0, maybe: 1, 'no-go': 2 };
  /* Each completes "It reads as ..., not building work." (batch N: no phrase here says "not building work" itself) */
  var CLASS = { consultancy: 'consultancy, design or surveys', land: 'a land or property purchase', supplies: 'a supply of goods', services: 'a service' };
  /* A framework in a few words: "Framework, jobs up to £15k each" (the per-job cap the notice states). */
  /* Batch M2: every framework flag says the same two things: "Framework", and the per-job figure or that none is published. */
  N.frameworkTag = function (s) { return s && s.cap ? 'Framework, jobs up to ' + BS.moneyShort(s.cap) + ' each' : 'Framework, per-job value not published'; };
  /* The card's reason code (tools/bid_cards.py REASONS) in words. Figures only from the short card; never the price band. */
  N.cardWhy = function (s) {
    var n = s.n || 0;
    switch (s.why) {
      case 'framework': return s.cap ? 'A framework: jobs up to ' + BS.moneyShort(s.cap) + ' each' + (s.ng ? ', with no work guaranteed' : '') + '. Work comes later as orders, not one job to price.'
        : 'A framework or call-off' + (s.ng ? ' with no work guaranteed' : '') + ': work comes later as orders, not one job to price.';
      case 'not-works': return 'It reads as ' + (CLASS[s['class']] || 'something else') + ', not building work.';
      case 'spread': return 'Similar awards vary too much to say what this job pays.';
      case 'unlike': return 'The title does not name a kind of work, so no award can be called similar to it.';
      case 'no-ratio': return s.est ? 'Too few similar awards give an estimate to check this one\u2019s price against.' : 'The buyer gives no estimate, so the price cannot be checked against similar awards.';
      case 'tight-budget': return 'The buyer\u2019s estimate looks low next to what similar work was won for: check the scope.';
      case 'few-awards': return n >= 3 ? 'Only ' + plural(n, 'similar award') + ': too few to check the price.' : 'Almost no similar awards to check the price against.';
      case 'clear-price': return 'One job to price, with ' + plural(n, 'similar award') + ' to compare it with.';
      case 'go': return 'One job to price, open to bids.';
      case 'abroad': return 'The work appears to be outside the UK.';
      case 'closed': return 'It has closed.';
    }
    return 'Some of it needs checking in the notice first.';
  };
  function V(v, why, s) { return { v: v, label: N.VERDICT[v], why: why, framework: !!(s && s.shape === 'framework'), tag: s && s.shape === 'framework' ? N.frameworkTag(s) : '' }; }
  function named(t) { return (t.regions || []).filter(function (x) { return x !== 'UK-wide'; }); }
  function mineOf(t, p) { return (t.trades || []).filter(function (x) { return p.trades.indexOf(x) >= 0; }); }
  /* Of the visitor's trades in this tender, those the notice clearly names (the card's "fits": its title or main work
     code, or, when neither names a trade, its other codes); a trade only its text mentions is not enough for a Bid. A card without the list: the tags as they are. */
  function sureOf(t, s, p) { var m = mineOf(t, p); return s && s.fits ? m.filter(function (x) { return s.fits.indexOf(x) >= 0; }) : m; }
  /* 'works' (building work), or for anything else: 'ok' (a trade the visitor picked is that kind of work), 'part' (it touches
     their trade: check), 'no' (it is not theirs), 'unset' (no trades set, but Bidly has a trade for it). */
  var TESTS = /\binspect|\btest(?:s|ing)?\b|\bservicing\b|\bcompliance\b|\bEICR/i;
  N.kindFit = function (t, s, p) {
    var c = (s && s['class']) || 'works';
    if (c === 'works' || !CLASS[c]) return 'works';
    if (!p || !p.trades.length) return c === 'land' || c === 'supplies' || (!(t.trades || []).length && !TESTS.test(t.title || '')) ? 'no' : 'unset';
    var sure = sureOf(t, s, p), mine = mineOf(t, p), tests = TESTS.test(t.title || ''), design = 'design-surveying';
    // review of N: a trade tag that the title and codes do not bear out is 'part' (check), never a Bid and never "not yours"
    if (c === 'consultancy') return sure.indexOf(design) >= 0 ? 'ok' : mine.indexOf(design) >= 0 || (tests && (mine.length || !(t.trades || []).length)) ? 'part' : 'no';
    if (c === 'services') return sure.length ? 'ok' : mine.length ? 'part' : 'no';
    return c === 'supplies' && mine.length ? 'part' : 'no';
  };
  /* The published value against the job size set: 'ok', 'out', 'none' (no value published), 'unset' (no size set), or
     'ceiling' / 'lots' (over the size set, but the figure is a framework's ceiling or covers several lots, not one job). */
  N.sizeFit = function (t, s, p) {
    if (!t.value || placeholder(t)) return 'none';
    if (!p || (!p.min && !p.max)) return 'unset';
    if (p.min && t.value < +p.min) return 'out';
    if (s && s.shape === 'framework') return 'ceiling';   // batch O: a ceiling inside the range says nothing about the size of its jobs either
    if (p.max && t.value > +p.max) return t.lots > 1 ? 'lots' : 'out';
    return 'ok';
  };
  /* Review of N: buyers type \u00a31 (or 2p) where the form wants a value. It is no size: not a fit, not outside a range. */
  function placeholder(t) { return !!t.value_published || (!!t.value && t.value < 100); }   // batch O: the export takes such a figure out of value and keeps it as value_published
  /* Review of N: the one region given may only be the buyer's address (tools/export_data.py place_is_buyers). */
  function PLACE_BUYER(t) { return 'The only region on record, ' + N.place(typeof t.place_buyer === 'string' ? t.place_buyer : t.regions[0]) + ', may be just its buyer\u2019s address, and the buyer works across the country: check where the work is.'; }
  /* One contract, not split into lots, for several trades, whose title or main code names another trade than the visitor's.
     Review of N: only for a specialist whose trade is far from the one named. A general builder, fit-out or repairs firm can run a
     job of several trades (it was told to Skip "Construction of 39 Affordable Homes" and "Vacant Property Repairs"), and a trade
     next to the one named (M&E and heating, civils and groundworks) may be the job itself. And only from £1m: smaller jobs of several
     trades (a £55k toilet block that is mostly its roof) are bid for by trade firms. Those are Maybe, "check how much". */
  var GENERAL = ['building', 'fit-out', 'repairs-maintenance'];
  var KIN = [['civils', 'groundworks', 'drainage', 'landscaping'], ['groundworks', 'demolition'], ['demolition', 'asbestos'], ['landscaping', 'fencing'], ['mechanical', 'electrical', 'm-and-e'],
    ['electrical', 'm-and-e', 'fire-safety'], ['insulation', 'roofing', 'glazing', 'mechanical', 'electrical', 'm-and-e', 'plastering'], ['joinery', 'glazing'], ['joinery', 'fit-out'], ['plastering', 'painting'], ['roofing', 'scaffolding'], ['bricklaying', 'roofing']];
  /* The first set of "insulation" is that trade's own (Insulation & retrofit): the others in it are not near each other. */
  function near(a, b) { return KIN.some(function (k) { return k.indexOf(a) >= 0 && k.indexOf(b) >= 0 && (k[0] !== 'insulation' || a === 'insulation' || b === 'insulation'); }); }
  N.partOnly = function (t, s, p) {
    return !!(p && p.trades.length && s && (s.fits || []).length && s.shape !== 'framework' && N.kindFit(t, s, p) === 'works' && t.lots === 1 && t.value >= BIG && (t.trades || []).length > PARTS && mineOf(t, p).length && !sureOf(t, s, p).length &&
      s.fits.some(function (f) { return f !== 'repairs-maintenance'; }) &&
      !mineOf(t, p).some(function (m) { return GENERAL.indexOf(m) >= 0 || s.fits.some(function (f) { return near(m, f); }); }));
  };
  N.closesToday = function (t) {
    var l = String(t.deadline || '').length > 15 ? BS.london(t.deadline) : null;
    return 'It closes today' + (l ? ' at ' + (l.time === '00:00' ? 'midnight' : l.time) + ' (UK time)' : '') + ': too late to start a bid.';
  };
  var PARTS = 3;       // more trades than this in one notice: a trade its title and main work code do not name is only a part
  var BIG = 1000000;   // with no job size set, a contract from this up is asked about, never a Bid ("Any size" chosen in set-up is an answer)
  /* A local council's notice that listed every English region: the place is its buyer's (tools/export_data.py tender_place). */
  function fromBuyer(t) { return listsWhat(t) + '; its buyer, ' + t.buyer + ', is in ' + N.place(t.regions[0]) + '.'; }
  /* Batch O: a council's own job also takes the council's region when the notice names no region at all (place_from "buyer"). */
  function buyersPlace(t) { return !!t.regions_listed || t.place_from === 'buyer'; }
  function listsWhat(t) { return t.regions_listed ? 'The notice lists ' + t.regions_listed + ' regions' : 'The notice names no region'; }
  /* Where the place on a tender comes from, when it is not simply the notice's own list ('' otherwise). */
  N.placeNote = function (t) {
    if (t.overseas) return '';
    if (t.place_buyer) return PLACE_BUYER(t);
    if (buyersPlace(t)) return 'Place: ' + fromBuyer(t).replace(/^The/, 'the') + ' Check the exact place in the notice.';
    if (t.place_from === 'title') return 'Place: read from the notice\u2019s own title.';
    if (t.place_from === 'text') return 'Place: read from the notice\u2019s description.';
    if (t.place_from === 'client') return 'Place: the notice names no region; the body its text says the work is for works in ' + N.place(t.regions[0]) + ', by its other notices. Check the exact place in the notice.';   // batch Q
    if (t.place_from === 'project') return 'Place: this notice names no region; another notice of the same project is in ' + N.place(t.regions[0]) + '. Check the exact place in the notice.';
    if (t.place_from === 'portal') return 'Place: the notice names no region; it is on ' + N.place(t.regions[0]) + '\u2019s own notice service for public bodies.';
    return '';
  };
  var MANY = 3;   // a notice listing more regions than this does not say where the work is
  /* t: the tender; s: its short card (N.cardOf) or null; p: the member's profile, or null signed out. */
  N.verdict = function (t, s, p) {
    var m = N.method(t), d = N.days(t), fw = !!(s && s.shape === 'framework'), reg = named(t), tags = t.trades || [];
    // facts that rule it out for everyone
    if (!BS.isOpen(t)) return V('no-go', BS.shutWhy(t), s);
    if (t.overseas || (s && s.tier === 'abroad')) return V('no-go', 'The work appears to be outside the UK.', s);
    if (m.limit && m.s === 'no') return V('no-go', m.limit.why, s);   // batch P
    if (m.s === 'no') return V('no-go', 'A call-off from an existing framework: only firms already on it can bid.', s);
    if (d === 0) return V('no-go', N.closesToday(t), s);
    if (s && s.verdict === 'no-go') return V('no-go', N.cardWhy(s), s);
    // facts that rule it out for this visitor
    var kind = N.kindFit(t, s, p), notWork = kind === 'works' ? '' : 'It reads as ' + CLASS[s['class']] + ', not building work';
    var hasT = !!(p && p.trades.length), uk = !!(p && p.reach === 'uk' && !p.areas.length), hasA = !!(p && p.areas.length), size = N.sizeFit(t, s, p);
    if (kind === 'no') return V('no-go', notWork + (hasT ? ', and not one of your trades.' : '.'), s);
    if (hasT && tags.length && !N.inTrades(t, p.trades)) return V('no-go', 'It reads as ' + list(tags.slice(0, 2).map(lowTrade)) + ' work, not one of your trades.', s);
    if (hasA && reg.length && !t.place_buyer && !p.areas.some(function (a) { return BS.inRegion(t, a); })) return V('no-go', N.list(reg) + (reg.length > 1 ? ' are' : ' is') + ' outside your area' + (t.regions_listed ? ' (the buyer\u2019s region: the notice lists ' + t.regions_listed + ')' : buyersPlace(t) ? ' (the buyer\u2019s region: the notice names none)' : '') + '.', s);
    // batch P: kept for firms based in one area, and the visitor's own region is another
    if (m.limit && m.limit.kind === 'area' && m.limit.regions.length && p && p.home && p.home !== 'England' && m.limit.regions.indexOf(p.home) < 0) return V('no-go', 'Reserved for firms based in ' + list(m.limit.regions.map(N.place)) + ', and your region is ' + N.place(p.home) + '.', s);
    if (size === 'out') return V('no-go', BS.moneyShort(t.value) + ' is outside your job size (' + (p.min ? BS.moneyShort(+p.min) : '\u00a30') + ' to ' + (p.max ? BS.moneyShort(+p.max) : 'any size') + ').', s);
    // one contract, not split into lots, for another trade, with the visitor's only a part of it: not a job they can bid for alone
    if (N.partOnly(t, s, p))
      return V('no-go', 'One contract for ' + list(s.fits.slice(0, 2).map(lowTrade)) + ' work, not split into lots: ' + list(mineOf(t, p).map(lowTrade)) + ' is only a part of it.', s);
    // what is missing or needs reading: [the line of why, the same in a few words, say what fits first]
    var open = [], ask = function (why, few, lead) { open.push({ why: why, few: few, lead: !!lead }); };
    var mine = hasT ? mineOf(t, p) : [], sure = kind === 'ok' && !sureOf(t, s, p).length ? mine : hasT ? sureOf(t, s, p) : [], others = s && s.fits ? s.fits.filter(function (x) { return mine.indexOf(x) < 0; }) : [];
    if (m.limit) ask(m.limit.ask || m.limit.why.replace(/\.$/, '') + ': check ' + m.limit.check + '.', m.limit.check);
    else if (m.join) ask('Only firms on the buyer\u2019s purchasing system can bid, and any firm can apply to join it: join the purchasing system first.', 'how to join the purchasing system');
    if (m.short === 'Single supplier') ask('The buyer may already be talking to one firm (' + t.method + '): check that others can bid.', 'that others can bid');
    if (!s && !BS.ex) ask('No similar-award signals for this tender yet: judge it on the notice.', 'what it asks for');   // no card: Bidly has not read its kind or shape
    if (kind === 'part' || kind === 'unset') ask(notWork + ': check it is work you do.', 'the kind of work');
    if (!tags.length) ask('The notice does not say which trade it needs: read the scope.', 'the trade');
    else if (hasT && kind === 'works' && !sure.length) ask(others.length ? 'It reads mainly as ' + list(others.slice(0, 2).map(lowTrade)) + ', with ' + list(mine.map(lowTrade)) + ' as a part: check how much of it is yours.' : tags.length > PARTS ? 'It lists many trades and ' + list(mine.map(lowTrade)) + ' is only one of them: check how much of it is yours.' : 'Only its details point to ' + list(mine.map(lowTrade)) + ', not its title or main code: check how much of it is yours.', 'how much of it is ' + list(mine.map(lowTrade)));
    if (fw) ask(N.cardWhy(Object.assign({}, s, { why: 'framework' })), 'how the framework gives out work');
    if (hasA && !reg.length && !t.place_buyer) ask('The notice names no region: check where the work is.', 'where the work is', true);
    else if (hasA && t.place_buyer) ask(PLACE_BUYER(t), 'where the work is', true);
    else if (hasA && reg.length > MANY && reg.some(function (r) { return !p.areas.some(function (a) { return BS.inRegion({ regions: [r] }, a); }); })) ask('The notice lists ' + reg.length + ' regions, not one place: check where the work is.', 'where the work is', true);
    if (size === 'none' && !fw) ask(placeholder(t) ? 'The notice\u2019s value is a placeholder, not a price: check the size of the job.' : 'The notice gives no value: check the size of the job.', 'the size of the job', true);
    if (size === 'lots') ask(BS.moneyShort(t.value) + ' covers ' + t.lots + ' lots: check what one lot is worth.', 'what one lot is worth', true);
    if (size === 'unset' && !fw && p && !p.anySize && t.value >= BIG) ask('It is worth ' + BS.moneyShort(t.value) + ' and you have not set a job size: check it is a size you take on.', 'the size of the job', true);
    if (d == null) ask('Bidly has found no closing date: check the notice before you start.', 'the closing date', true);
    else if (d <= 2) ask('It closes ' + N.daysText(d) + ': very little time to prepare a bid.', 'the time left (it closes ' + N.daysText(d) + ')');
    if (s && s.why === 'tight-budget') ask(N.cardWhy(s), 'the estimate, which looks low');
    if (!m.limit && N.unread(t)) ask(N.UNREAD + ': check the official notice.', 'who may bid (Bidly has not read the whole notice yet)', true);   // batch Q: never a Bid before it has been read
    // the trades or area not set: never a Bid; say what is known and that those two decide it
    var unset = [hasT ? '' : 'trades', hasA || uk ? '' : 'area'].filter(Boolean);
    var also = function (from) { var x = open.slice(from).map(function (o) { return o.few; }).filter(function (w, i, a) { return a.indexOf(w) === i; }); return x.length ? ' Also check ' + list(x) + '.' : ''; };
    var ret = function (v) { v.check = open.length ? open[0].few : ''; v.unset = unset; return v; };   // for the next step (N.nextStep)
    if (unset.length) {
      var facts = (tags.length ? cap1(list(tags.slice(0, 2).map(lowTrade).concat(tags.length > 2 ? ['other'] : []))) + ' work' : 'Work') + (reg.length === 1 ? ' in ' + N.place(reg[0]) : reg.length ? ' in ' + reg.length + ' regions' : '') + (d != null ? ', closes ' + N.daysText(d) : '') + '.';
      var soon = open.filter(function (o) { return /^the time left/.test(o.few); })[0];   // closing in a day or two is said first
      return ret(V('maybe', (soon ? soon.why : open.length ? open[0].why : facts) + (m.limit ? ' It is never shown as a Bid; set your ' + list(unset) + ' to see if it is a Skip.' : ' Your ' + list(unset) + (unset.length > 1 ? ' decide' : ' decides') + ' the rest: set ' + (unset.length > 1 || unset[0] === 'trades' ? 'them' : 'it') + ' for a Bid or Skip.'), s));
    }
    var fits = ['trade', uk || (reg.length && reg.length <= MANY && !t.place_buyer) || (reg.length && !open.some(function (o) { return o.few === 'where the work is'; })) ? 'area' : '', size === 'ok' ? 'job size' : ''].filter(Boolean);
    if (!sure.length || (kind !== 'works' && kind !== 'ok')) fits.shift();
    if (open.length) return ret(V('maybe', (open[0].lead && fits.length ? 'Fits your ' + list(fits) + '. ' : '') + open[0].why + also(1), s));
    return V('go', 'Fits your ' + list(fits.map(function (x) { return x === 'trade' ? 'trade (' + list(sure.map(lowTrade)) + ')' : x; })) + ', and closes ' + N.daysText(d) + '.' +
      (m.s === 'ok' ? '' : m.short === 'Shortlist first' ? ' The buyer may shortlist firms first.' : !t.method ? ' Check the notice for how to bid.' : '') +
      (buyersPlace(t) ? ' The place is the buyer\u2019s: ' + listsWhat(t).replace(/^The/, 'the') + '.' : '') +
      (s && s.tier === 'range' ? ' ' + plural(s.n, 'similar award') + ' to check your price against.' : ' Past awards give no reliable price guide.'), s);
  };
  function cap1(x) { return x.charAt(0).toUpperCase() + x.slice(1); }
  /* The verdict with the tender's own short card (data/bid-cards.json, loaded by every screen that shows a verdict). */
  N.verdictOf = function (t, p) { return N.verdict(t, N.cardOf(t, BS.data['bid-cards']), p || null); };

  // ── ranking and the daily briefing ──
  N.score = function (t, p, c) {
    c = c || N.canBid(t, p);
    var s = c.state === 'ok' ? 100 : c.state === 'check' ? 50 : 0, d = N.days(t);
    s += (t.trades || []).filter(function (x) { return p.trades.indexOf(x) >= 0; }).length * 10;
    if ((t.regions || []).some(function (r) { return r !== 'UK-wide'; })) s += 5;
    if (t.value && (!p.min || t.value >= +p.min) && (!p.max || t.value <= +p.max)) s += 10;
    if (d != null) s += d < 3 ? -30 : d < 7 ? 0 : d <= 30 ? 15 : 5;
    return s;
  };
  /* Best first: Bid, then Maybe, then Skip (N.verdict); within each, real jobs before frameworks (batch M: a framework
     was Home's First pick above real jobs), then the fit score, then the soonest deadline. */
  N.rank = function (tenders, p) {
    p = p || BS.prefs();
    return tenders.map(function (t) { var c = N.canBid(t, p); return { t: t, c: c, v: N.verdictOf(t, p), score: N.score(t, p, c) }; })
      .sort(function (a, b) { return VRANK[a.v.v] - VRANK[b.v.v] || (a.v.framework ? 1 : 0) - (b.v.framework ? 1 : 0) || b.score - a.score || (a.t.deadline || '9999').localeCompare(b.t.deadline || '9999'); });
  };
  /* Batch O: the pick's reasons as sentences: what fits, then the time, then how to bid. They ran on as one "Because ..., it closes
     ..., so there is time to prepare and anyone can bid" sentence. */
  N.pickText = function (why) {
    var fit = [], rest = [];
    (why.because || []).forEach(function (x) { (/^it closes|^anyone can bid/.test(x) ? rest : fit).push(x); });
    return (fit.length ? ['Why: ' + list(fit)] : []).concat(rest.map(cap1)).map(function (x) { return x + '.'; }).join(' ');
  };
  N.pickWhy = function (t, c) {
    var out = [], w = N.why(t, c), d = N.days(t), m = N.method(t);
    var order = function (g) { return / is your trade$/.test(g) ? 0 : / in your area$/.test(g) ? 1 : 2; };
    w.good.filter(function (g) { return g !== m.short; }).sort(function (a, b) { return order(a) - order(b); }).forEach(function (g) { out.push(g); });
    if (d != null && d >= 7) out.push('it closes ' + (BS.atMidnight(t.deadline) ? 'at ' : 'on ') + BS.closesOn(t.deadline, true) + ', ' + d + ' days away, so there is time to prepare');
    else if (d != null) out.push('it closes ' + N.daysText(d) + ', so move fast');
    if (m.s === 'ok') out.push('anyone can bid (open procedure)');
    if (m.limit) m = { short: '', s: m.s };   // batch P: said under Check first, in its own words
    /* Batch O: "Check first: value not published and Shortlist first." strung labels together; each is now a thing to check. */
    var CHECK = { 'value not published': 'the size of the job (the notice gives no value)', 'no region named': 'where the work is (the notice names no region)', 'place of work not clear': 'where the work is',
      'no closing date published': 'the closing date (none is published)', 'trade not stated': 'which trade it needs', 'Shortlist first': 'the questionnaire (the buyer shortlists firms before asking for prices)',
      'Single supplier': 'that other firms can bid (the buyer may already be talking to one)', 'Join the purchasing system first': 'how to join the buyer\u2019s purchasing system', 'Procedure not published': 'how to bid (the procedure is not published)',
      'Who can bid not checked yet': 'who may bid (Bidly has not read the whole notice yet)',
      'not building work': 'the kind of work (it does not read as building work)', 'job size not set': 'the size of the job (you have not set yours)', 'area not set': 'where the work is (you have not set your area)', 'trades not set': 'the trade (you have not set yours)' };
    Object.keys(LIMIT).forEach(function (k) { if (LIMIT[k].check && !CHECK[LIMIT[k].short]) CHECK[LIMIT[k].short] = LIMIT[k].check; });
    var checks = w.unsure.filter(function (x) { return !/^closes/.test(x); }).map(function (x) {
      return CHECK[x] || (/^reads as /.test(x) ? 'the trade (it ' + x + ')' : / is outside your range$/.test(x) ? 'the size of one job (' + x.replace(/ is outside your range$/, '') + ' may cover more than one)' : x === m.short ? 'the procedure (' + x + ')' : x); });
    return { because: out, check: checks };
  };
  /* One tender, one card. The same tender can arrive as several notices (an amendment, a corrigendum, a republication,
     each with its own notice id). Two records are the same tender when they share an ocid, or the same buyer and the same
     title (title compared without case, spacing, punctuation or a leading "GB-Town:" prefix). The latest notice
     (published, then deadline, then the one listed last) is kept. The returned array has .aliases, a map of each dropped id to the kept id. */

  /* Batch G: THE list of open tenders in the visitor's trades and area, the one function Home's briefing and Find work's
     "My trades" / "My area" both count with (they said 8 and 17 for the same profile: Home also applied the job size and
     called it "trade and area"). Open, in the UK, one card per tender; use.trades / use.areas say which of the two apply
     (both when left out). A profile with no trades (or no area) is not limited by them. */
  /* Batch K: THE trade test (a tender is in one of these trades), used by N.isMine, N.filter and Find work's trade chips. */
  N.inTrades = function (t, trades) { return (t.trades || []).some(function (x) { return trades.indexOf(x) >= 0; }); };
  N.isMine = function (t, p, use) {
    p = p || BS.prefs(); use = use || { trades: true, areas: true };
    if (!BS.isOpen(t) || t.overseas) return false;
    if (use.trades && p.trades.length && !N.inTrades(t, p.trades)) return false;
    if (use.areas && p.areas.length && !p.areas.some(function (a) { return BS.inRegion(t, a); })) return false;
    return true;
  };
  N.mine = function (tenders, p, use) {
    p = p || BS.prefs();
    return BS.dedupe(tenders || []).filter(function (t) { return N.isMine(t, p, use); });
  };
  /* What N.mine applied, in the briefing's words. */
  function mineWords(p) { return p.trades.length && p.areas.length ? 'fit your trade and area' : p.trades.length ? 'fit your trade' : p.areas.length ? 'are in your area' : 'are open'; }

  N.briefing = function (tenders, p, saved) {
    p = p || BS.prefs(); saved = saved || {};
    var open = BS.dedupe(tenders).filter(function (t) { return BS.isOpen(t) && !t.overseas; });
    var out = { open: open.length, lines: [], pick: null, matches: [], fresh: [], soon: [], savedSoon: [], due: N.dueReminders(open) };
    out.savedSoon = open.filter(function (t) { var s = saved[t.id]; var d = N.days(t); return s && !s.archived && d != null && d <= 3; });
    if (!BS.hasProfile(p)) {
      out.noProfile = true;
      out.lines.push('There ' + (open.length === 1 ? 'is 1 open tender' : 'are ' + open.length + ' open tenders') + ' in Bidly today.');
      out.lines.push('Tell me your trade and where you work, and I will pick the ones worth your time.');
      return out;
    }
    /* matches: N.mine (as Find work counts them), best first; fits: those of them whose verdict is not Skip (they do not
       fail the job size or the procedure, a framework call-off), from which the pick and Look at first come */
    var ranked = N.rank(N.mine(open, p), p), fits = ranked.filter(function (x) { return x.v.v !== 'no-go'; });
    out.matches = ranked; out.fits = fits;
    out.fresh = ranked.filter(function (x) { return BS.isNew(x.t); });
    out.soon = ranked.filter(function (x) { var d = N.days(x.t); return d != null && d <= 3; });
    var head = [];
    head.push(out.fresh.length ? plural(out.fresh.length, 'new match', 'new matches') + ' this week' : 'No new matches this week');
    if (out.soon.length) { var d0 = N.days(out.soon[0].t); head.push(out.soon.length === 1 ? '1 closing ' + N.daysText(d0) : out.soon.length + ' closing within 3 days'); }
    var words = mineWords(p), but = [];
    if (ranked.length === 1) words = words.replace(/^fit /, 'fits ').replace(/^are /, 'is ');
    var BUT = { 'Job size': 'within your job size', 'Trade': 'mainly your trade', 'Kind of work': 'your kind of work', 'How to bid': 'not limited to firms already chosen (a framework or an invitation)', 'Time to prepare': 'open after today' };   // batch N: every reason a match can be a Skip
    Object.keys(BUT).forEach(function (k) {   // what the others fail on, job size first
      if (ranked.some(function (x) { return x.c.rows.some(function (r) { return r.k === k && r.s === 'no'; }); })) but.push(BUT[k]);
    });
    var also = fits.length < ranked.length ? ' ' + (fits.length ? fits.length + ' of them ' : 'None of them ') + (fits.length > 1 ? 'are ' : 'is ') + (but.length ? list(but) : 'worth a look') + '.' : '';
    out.lines.push(head.join(', ') + '. ' + (ranked.length ? plural(ranked.length, 'open tender') + ' ' + words + ', out of ' + open.length + ' open in all.' + also : 'Nothing open fits your work right now.'));
    if (out.savedSoon.length) out.lines.push(plural(out.savedSoon.length, 'of your saved bids closes', 'of your saved bids close') + ' within 3 days.');
    if (out.due.length) out.lines.push('Reminder: ' + out.due[0].title + ' closes ' + N.daysText(N.days(out.due[0])) + '.');
    /* the First pick: a real job with time to prepare; a framework only when no real job fits */
    var jobs = fits.filter(function (x) { return !x.v.framework; }), roomy = function (x) { var d = N.days(x.t); return d == null || d >= 3; };
    var best = jobs.filter(roomy)[0] || jobs[0] || fits.filter(roomy)[0] || fits[0];
    if (best) out.pick = { t: best.t, c: best.c, v: best.v, why: N.pickWhy(best.t, best.c) };
    if (!ranked.length) out.lines.push('Widen your area or job size, or try Find work.');
    return out;
  };

  /* The briefing without an account: only counts of the open tenders on screen. */
  N.publicBriefing = function (tenders) {
    var open = BS.dedupe(tenders).filter(function (t) { return BS.isOpen(t) && !t.overseas; });
    var d = function (t) { return N.days(t); };
    var wk = open.filter(function (t) { return d(t) != null && d(t) <= 7; }).length, soon = open.filter(function (t) { return d(t) != null && d(t) <= 3; }).length;
    var fresh = open.filter(function (t) { return BS.isNew(t); }).length, nov = open.filter(function (t) { return !t.value; }).length;
    var small = open.filter(function (t) { return t.value && t.value < 50000; }).length;
    var lines = ['There ' + (open.length === 1 ? 'is 1 open tender' : 'are ' + open.length + ' open tenders') + ' in Bidly today.'];
    if (open.length) {
      var bits = [];
      bits.push(plural(fresh, 'tender') + ' new this week');
      bits.push(plural(wk, 'tender') + ' closing within 7 days' + (soon ? ' (' + soon + ' within 3)' : ''));
      lines.push(bits.join(', ') + '.');
      if (small) lines.push(plural(small, 'tender') + ' worth under \u00a350k; ' + nov + ' with no value published.');
    }
    return { open: open.length, week: wk, soon: soon, fresh: fresh, small: small, lines: lines };
  };

})(typeof window !== 'undefined' ? window : globalThis);
