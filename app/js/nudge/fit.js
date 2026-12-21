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
  N.STATE = { ok: 'Matches', check: 'Needs checking', no: 'Doesn\u2019t look like a fit' };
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
    if (/framework|call-off|call off|dynamic purchasing|\bdps\b/.test(m)) return { s: 'no', short: 'Framework call-off', why: 'The buyer is choosing from firms already on a framework or purchasing system (' + t.method + '). If you are not already on it, you cannot bid.' };
    if (/single tender|direct award|without (?:prior )?publication|negotiated without/.test(m)) return { s: 'check', short: 'Single supplier', why: 'The procedure is "' + t.method + '": the buyer may already be talking to one firm. Read the notice before spending time on it.' };
    if (/restricted|negotiat|dialogue|innovation partnership|competitive flexible/.test(m)) return { s: 'check', short: 'Shortlist first', why: 'The procedure is "' + t.method + '": the buyer shortlists from a questionnaire first, and only shortlisted firms price the job.' };
    if (/open/.test(m)) return { s: 'ok', short: 'Anyone can bid', why: 'Open procedure: any firm can send a bid.' };
    return { s: 'check', short: t.method, why: 'The procedure is "' + t.method + '". Check what it asks of bidders in the notice.' };
  };

  // ── Can I bid? ──
  /* Built on BS.eligibility (the full app's check), with two more published facts: the procedure and the time left.
     Returns { state, label, rows: [{k, s, why}], compared, unknown: [] }. */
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
      state: state, label: N.STATE[state], rows: rows,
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
  N.rank = function (tenders, p) {
    p = p || BS.prefs();
    return tenders.map(function (t) { var c = N.canBid(t, p); return { t: t, c: c, score: N.score(t, p, c) }; })
      .sort(function (a, b) { return b.score - a.score || (a.t.deadline || '9999').localeCompare(b.t.deadline || '9999'); });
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
    /* matches: N.mine (as Find work counts them), best fit first; fits: those of them that do not fail the job size or
       the procedure (a framework call-off), from which the pick and Look at first come */
    var ranked = N.rank(N.mine(open, p), p), fits = ranked.filter(function (x) { return x.c.state !== 'no'; });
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
    var best = fits.filter(function (x) { var d = N.days(x.t); return d == null || d >= 3; })[0] || fits[0];
    if (best) out.pick = { t: best.t, c: best.c, why: N.pickWhy(best.t, best.c) };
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
