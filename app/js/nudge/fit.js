/* Nudge, the plain-code brain of Bidly (ZERO AI), part 1 of 4: can I bid, ranking and the daily briefing.
   Everything here is worked out from fields a notice publishes and what the visitor told Bidly (trades, area,
   job size). Nothing is invented: a field the notice does not give is said to be "not published".
   Parts: nudge/fit.js (this), nudge/text.js (names, summaries, explain, checklist, reminders), nudge/market.js (awards
   and the price graph), nudge/ask.js (reading what is typed into Ask Nudge). All add to BS.nudge. Needs core.js.
   Also runs in Node for tests/unit.test.js.
   Who answers what: counts, filters, matching, reminders, sums, checklists, summaries are plain code (nudge/*.js and
   reader.js). Only free text the reader cannot read, a plain-English explanation and checklist wording may go to the AI
   client (ai.js), which is OFF unless config.json says ai_enabled true with a gateway, and then only for signed-in
   visitors on ai_allowlist. The plain-code answer is always shown. See design/bidly/NUDGE-AI-SPEC.md. */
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

  // ── how the buyer is choosing (from the published procedure) ──
  N.method = function (t) {
    var m = String(t.method || '').toLowerCase();
    if (!m) return { s: 'check', short: 'Procedure not published', why: 'How the buyer is choosing is not published in Bidly\u2019s data. Check the notice.' };
    /* A dynamic purchasing system (or a dynamic market, its Procurement Act 2023 successor) stays open to new firms for its
       whole term: any firm can join and then bid, so it is "check", never "no". Only a framework call-off is closed. */
    if (/dynamic purchasing|\bdps\b|dynamic market/.test(m)) return { s: 'check', join: true, short: 'Join the purchasing system first', why: 'The buyer is choosing from firms on its ' + (/market/.test(m) ? 'dynamic market' : 'dynamic purchasing system') + ' (' + t.method + '). Any firm can apply to join it while it runs: join the purchasing system first (the notice says where), then you can bid.' };
    if (/framework|call-off|call off/.test(m)) return { s: 'no', short: 'Framework call-off', why: 'The buyer is choosing from firms already on a framework or purchasing system (' + t.method + '). If you are not already on it, you cannot bid.' };
    if (/single tender|direct award|without (?:prior )?publication|negotiated without/.test(m)) return { s: 'check', short: 'Single supplier', why: 'The procedure is "' + t.method + '": the buyer may already be talking to one firm. Read the notice before spending time on it.' };
    if (/restricted|negotiat|dialogue|innovation partnership|competitive flexible/.test(m)) return { s: 'check', short: 'Shortlist first', why: 'The procedure is "' + t.method + '": the buyer shortlists from a questionnaire first, and only shortlisted firms price the job.' };
    if (/open/.test(m)) return { s: 'ok', short: 'Anyone can bid', why: 'Open procedure: any firm can send a bid.' };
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
    var m = N.method(t); rows.push({ k: 'How to bid', s: m.s, why: m.why });
    var d = N.days(t);
    if (d != null && BS.isOpen(t) && d <= 3) rows.push({ k: 'Time to prepare', s: 'check', why: 'It closes ' + N.daysText(d) + ' (' + BS.dateTime(t.deadline) + '). That is very little time to prepare a bid.' });
    var state = rows.some(function (r) { return r.s === 'no'; }) ? 'no' : rows.every(function (r) { return r.s === 'ok'; }) ? 'ok' : 'check';
    var mine = [];
    mine.push(p.trades.length ? 'your trades (' + p.trades.map(BS.shortTrade).join(', ') + ')' : 'your trades (not set)');
    mine.push(p.areas.length ? 'your area (' + (p.reach === 'near' && p.home ? p.home + ' and next-door regions' : p.areas.join(', ')) + ')' : p.reach === 'uk' ? 'your area (anywhere in the UK)' : 'your area (not set)');
    mine.push(p.min || p.max ? 'your job size (' + (p.min ? BS.moneyShort(p.min) : '£0') + ' to ' + (p.max ? BS.moneyShort(p.max) : 'any size') + ')' : 'your job size (not set)');
    var unknown = ['insurance', 'accreditations', 'experience and references', 'turnover'];
    if (!t.value) unknown.unshift('the contract value (not published)');
    unknown.push('the exact site (notices give a region, not an address)');
    return {
      state: state, rows: rows,
      compared: 'I compared ' + list(mine) + ' with the notice\u2019s trade tags, region, value, closing date and procedure.',
      unknown: unknown,
      unknownText: 'Not checked: ' + list(unknown) + '. These are in the tender pack, not in the notice data Bidly has.'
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
    if (r.k === 'Trade') return r.s === 'ok' ? list(t.trades.filter(function (x) { return p.trades.indexOf(x) >= 0; }).map(lowTrade)) + ' is your trade' : !p.trades.length ? 'trades not set' : !t.trades.length ? 'trade not stated' : 'reads as ' + list(t.trades.map(BS.shortTrade)) + ', not your trade';
    if (r.k === 'Area') return r.s === 'ok' ? named.join(', ') + ' is in your area' : t.overseas ? 'outside the UK' : !named.length ? 'no region named' : !p.areas.length ? 'area not set' : named.join(', ') + ' is outside your area';
    if (r.k === 'Job size') return !t.value ? 'value not published' : (!p.min && !p.max) ? 'job size not set' : BS.moneyShort(t.value) + (r.s === 'ok' ? ' is in your range' : ' is outside your range');
    if (r.k === 'How to bid') return N.method(t).short;
    if (r.k === 'Time to prepare') return 'closes ' + N.daysText(N.days(t));
    if (r.k === 'Still open') return r.s === 'no' ? 'closed' : '';
    if (r.k === 'Closing date') return 'no closing date published';
    return '';
  };


  // ── THE verdict (batch M): Bid, Maybe or Skip, and one line of why ──
  /* One function decides the verdict every screen shows (the Find work card, the top of the notice page, the bid brief,
     Home and My bids), so they can never disagree. It reads the notice, the similar-award signals the daily export worked
     out for it (its short card in data/bid-cards.json: tools/bid_cards.py holds every award rule: the comparable awards,
     frameworks, outliers, the verdict on the notice and the awards alone and its reason code) and, for a member, their own
     trades, area and job size. It only lowers that verdict, never raises it. Free for everyone: Pro adds the price band
     and the awards behind it, never the verdict. Its basis is "similar-award signals", never a chance of winning.
     THE SEAM for the shared AI analysis (batch L, data/analysis/): when its read is published, it may replace `why` and
     may only lower `v`, here and nowhere else. */
  N.VERDICT = { go: 'Bid', maybe: 'Maybe', 'no-go': 'Skip' };
  N.BASIS = 'similar-award signals';
  N.VBASIS = 'Nudge\u2019s verdict, from similar-award signals and the notice. Not a chance of winning.';
  var VRANK = N.VRANK = { go: 0, maybe: 1, 'no-go': 2 };
  var CLASS = { consultancy: 'consultancy, design or surveys', land: 'a land or property purchase', supplies: 'supplies (goods, not work)', services: 'a service, not building work' };
  /* A framework in a few words: "Framework, jobs up to £15k each" (the per-job cap the notice states). */
  /* Batch M2: every framework flag says the same two things: "Framework", and the per-job figure or that none is published. */
  N.frameworkTag = function (s) { return s && s.cap ? 'Framework, jobs up to ' + BS.moneyShort(s.cap) + ' each' : 'Framework, per-job value not published'; };
  /* The card's reason code (tools/bid_cards.py REASONS) in words. Figures only from the short card; never the price band. */
  N.cardWhy = function (s) {
    var n = s.n || 0;
    switch (s.why) {
      case 'framework': return s.cap ? 'A framework: jobs up to ' + BS.moneyShort(s.cap) + ' each' + (s.ng ? ', with no work guaranteed' : '') + '. Work comes later as orders, not one job to price.'
        : 'A framework or call-off' + (s.ng ? ' with no work guaranteed' : '') + ': work comes later as orders, not one job to price.';
      case 'not-works': return 'It reads as ' + (CLASS[s['class']] || 'something other than building work') + ', not building work.';
      case 'spread': return 'Similar awards vary too much to say what this job pays.';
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
  /* t: the tender; s: its short card (N.cardOf) or null; p: the member's profile, or null signed out. */
  N.verdict = function (t, s, p) {
    if (!BS.isOpen(t)) return V('no-go', 'It has closed.', s);
    if (t.overseas || (s && s.tier === 'abroad')) return V('no-go', 'The work appears to be outside the UK.', s);
    if (N.method(t).s === 'no') return V('no-go', 'A call-off from an existing framework: only firms already on it can bid.', s);
    if (p) {
      var named = (t.regions || []).filter(function (x) { return x !== 'UK-wide'; });
      if (p.areas.length && named.length && !p.areas.some(function (a) { return BS.inRegion(t, a); })) return V('no-go', N.list(named) + (named.length > 1 ? ' are' : ' is') + ' outside your area.', s);
      if (t.value && (p.min || p.max) && ((p.min && t.value < +p.min) || (p.max && t.value > +p.max))) return V('no-go', BS.moneyShort(t.value) + ' is outside your job size (' + (p.min ? BS.moneyShort(+p.min) : '\u00a30') + ' to ' + (p.max ? BS.moneyShort(+p.max) : 'any size') + ').', s);
      if (p.trades.length && (t.trades || []).length && !N.inTrades(t, p.trades)) return V('no-go', 'It reads as ' + list(t.trades.slice(0, 2).map(lowTrade)) + ' work, not one of your trades.', s);
    }
    // a dynamic purchasing system: Maybe at best (join it first), never Skip for that alone; a card's own Skip stays Skip
    if (N.method(t).join && !(s && s.verdict === 'no-go')) return V('maybe', 'Only firms on the buyer\u2019s purchasing system can bid, and any firm can apply to join it: join the purchasing system first.', s);
    if (!s) return V('maybe', 'No similar-award signals for this tender yet: judge it on the notice.', s);
    var d = N.days(t);
    if (s.verdict === 'go' && d != null && d <= 2) return V('maybe', 'It closes ' + N.daysText(d) + ': very little time to prepare a bid.', s);
    return V(VRANK.hasOwnProperty(s.verdict) ? s.verdict : 'maybe', N.cardWhy(s), s);
  };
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
  N.pickWhy = function (t, c) {
    var out = [], w = N.why(t, c), d = N.days(t), m = N.method(t);
    var order = function (g) { return / is your trade$/.test(g) ? 0 : / in your area$/.test(g) ? 1 : 2; };
    w.good.filter(function (g) { return g !== m.short; }).sort(function (a, b) { return order(a) - order(b); }).forEach(function (g) { out.push(g); });
    if (d != null && d >= 7) out.push('it closes on ' + BS.date(t.deadline, true) + ', ' + d + ' days away, so there is time to prepare');
    else if (d != null) out.push('it closes ' + N.daysText(d) + ', so move fast');
    if (m.s === 'ok') out.push('anyone can bid (open procedure)');
    return { because: out, check: w.unsure.filter(function (x) { return !/^closes/.test(x); }) };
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
    ['Job size', 'How to bid'].forEach(function (k) {   // what the others fail on, job size first
      if (ranked.some(function (x) { return x.c.rows.some(function (r) { return r.k === k && r.s === 'no'; }); })) but.push(k === 'Job size' ? 'within your job size' : 'open to any firm (not a framework call-off)');
    });
    var also = fits.length < ranked.length ? ' ' + (fits.length ? fits.length + ' of them ' : 'None of them ') + (fits.length > 1 ? 'are ' : 'is ') + but.join(' and ') + '.' : '';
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
