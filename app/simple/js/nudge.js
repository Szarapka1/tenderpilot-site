/* Nudge: the plain-code brain of Bidly Simple. ZERO AI.
   Everything here is worked out from fields a notice publishes and what the visitor told Bidly (trades, area,
   job size). Nothing is invented: a field the notice does not give is said to be "not published".
   Needs ../js/core.js (BS) and ../js/router.js (BS.router). Also runs in Node for tests/nudge.test.js.

   Router (who answers what):
     counts, filters, matching, reminders, sums, checklists, summaries  -> plain code (this file, router.js)
     free text it cannot read, a plain-English explanation, checklist wording -> BS.ai.nudgeAI (js/ai-client.js)
   The AI client is OFF unless config.json says ai_enabled true with a gateway address, and then only for
   signed-in visitors on ai_allowlist. The plain-code answer is always shown. See design/bidly/NUDGE-AI-SPEC.md. */
(function (root) {
  'use strict';
  var BS = root.BS, N = {};
  var DAY = 864e5;

  // ── words ──
  N.STATE = { ok: 'Matches', check: 'Needs checking', no: 'Doesn\u2019t look like a fit' };
  N.SMARTER = 'Smarter answers coming';
  var THE = { 'North East': 1, 'North West': 1, 'East Midlands': 1, 'West Midlands': 1, 'East of England': 1, 'South East': 1, 'South West': 1 };
  N.place = function (r) { return (THE[r] ? 'the ' : '') + r; };
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }
  N.plural = plural;
  function list(words) { return words.length < 2 ? (words[0] || '') : words.slice(0, -1).join(', ') + ' and ' + words[words.length - 1]; }
  N.list = list;
  function lowTrade(slug) { var s = BS.shortTrade(slug); return /^[A-Z&]{2,}/.test(s) ? s : s.toLowerCase(); }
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
    if (r.k === 'Still open') return r.s === 'no' ? 'closed' : 'no closing date published';
    return '';
  };

  // ── the one-line Nudge summary ──
  N.what = function (t) {
    var tr = (t.trades || []).map(lowTrade);
    return (t.buyer || 'A public buyer') + (tr.length ? ' wants ' + list(tr) + ' work' : ' \u00b7 Trade not stated');
  };

  // ── card names: the full short name, never a sentence, never a cut-off word ──
  var VERBS = 'plant|install|replace|refurbish|upgrade|repair|construct|build|demolish|resurface|renew|remove|improve|extend|renovate|clean|paint|decorate|maintain|erect|convert|redevelop|re-roof|reroof|strip out|clear|survey|insulate|refit|rewire|fence|landscape|service|test|inspect|supply and install|supply|fit';
  var NOUNS = 'installation|replacement|refurbishment|upgrade|upgrades|repair|repairs|renewal|removal|construction|demolition|resurfacing|maintenance|renovation|extension|redevelopment|decoration|cleaning|painting|testing|servicing|inspection|improvement|improvements|rebuild|conversion|retrofit|re-roofing|refit|rewire|surveying|clearance|fencing';
  var OBJ_STOP = /^(contractor|contractors|company|companies|supplier|suppliers|provider|providers|framework|contract|contracts|service|services|works|work|tender|bidder|bidders|organisation|firm|firms|consultant|consultants|team|one|two|three|number|range|list|panel|dps|agreement)$/;
  var STOPW = /^(the|a|an|some|new|existing|all|of|our|its|their|various|suitable|suitably|qualified|experienced|and|or|to|for|at|in|on|by|with)$/;
  function words(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
  function capFirst(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  /* Cut at a whole word, with a clean ellipsis only when something was cut. */
  N.clip = function (s, max) {
    s = words(s); if (s.length <= max) return s;
    var cut = s.slice(0, max + 1), i = cut.lastIndexOf(' ');
    cut = (i > max * 0.5 ? cut.slice(0, i) : s.slice(0, max)).replace(/[\s,;:\-\u2013(\/&]+$/, '');
    cut = cut.replace(/\s+(of|the|and|for|to|at|in|on|a|an|with|by|or)$/i, '');
    return cut + '\u2026';
  };
  function cleanTitle(t) {
    return words(String(t.title || '').replace(/^GB-[^:]{1,40}:\s*/i, '').replace(/^[A-Z0-9]{2,6}[-\/][A-Z0-9\-\/]{1,12}\s+[-\u2013]\s+/, ''));
  }
  /* A title that reads as a sentence (a notice's first line) and not as a name. */
  N.isSentenceTitle = function (title) {
    var s = words(title), n = s ? s.split(' ').length : 0;
    if (n < 5) return false;
    if (/^(the (object|purpose|aim|intention|scope|requirement|council|authority|trust|college|university|board|contract|client|buyer|association|school|academy|organisation|company|service|trustees|governors|landlord|housing)\b|this (is|contract|tender|procurement|opportunity|notice|framework)\b|we (are|wish|would|intend|seek|require|need|invite)\b|our\b|it is\b|there (is|are)\b|to (appoint|provide|supply|carry|deliver|undertake|carry out|procure|install|replace)\b|tenders? (is|are)\b|bids? (is|are)\b)/i.test(s)) return true;
    if (/\b(wishes|wish|intends?|seeks?|invites?|requires?|would like|is looking|are looking|is seeking|are seeking|is inviting|are inviting|will be|has been|have been)\b/i.test(s) && n >= 6) return true;
    if (/[a-z)]\.$/.test(s) && n >= 7) return true;
    return false;
  };
  function nameFrom(text) {
    var s = ' ' + words(text).replace(/[\u2018\u2019]/g, "'") + ' ', m, obj, v;
    var objRe = '((?:[a-z][a-z\\-\']*)(?: (?:and )?[a-z][a-z\\-\']*){0,3}?)(?= (?:for|at|in|on|within|across|by|which|that|from|to|as|under|with|throughout|around|near|located|following|further|including|over|into|via|where|when|during|owned|managed|adjacent|between|within)\\b|[,.;:()]| \\d|\\s*$)';
    var re1 = new RegExp('\\b(' + NOUNS + ') of (?:the |a |an |some |new |existing |all |various )*' + objRe, 'i');
    var re2 = new RegExp('\\b(?:to|will|wishes to|intends to|seeks to|wish to|require to|need to|would like to|looking to) (' + VERBS + ') (?:the |a |an |some |new |existing |all |various )*' + objRe, 'i');
    var re3 = new RegExp('\\b(' + VERBS + ') (?:the |a |an |some |new |existing |all |various )*' + objRe, 'i');
    var low = s.toLowerCase();
    function okObj(o) { var w = o.trim().split(' '); return w.length && !OBJ_STOP.test(w[0]) && !OBJ_STOP.test(w[w.length - 1]) && !STOPW.test(w[w.length - 1]) && o.trim().length >= 3; }
    if ((m = re1.exec(low)) && okObj(m[2])) return capFirst(words(m[2]) + ' ' + m[1].toLowerCase());
    if ((m = re2.exec(low)) && okObj(m[2])) return capFirst(m[1] + ' ' + words(m[2]));
    return '';
  }
  /* {name, buyer, derived}: what a card shows as its heading. */
  N.cardName = function (t) {
    var title = cleanTitle(t), buyer = t.buyer || 'A public buyer', desc = words(t.description);
    var trade = (t.trades || []).length ? BS.shortTrade(t.trades[0]) + ' work' : '';
    var trunc = /(\.{3}|\u2026)\s*$/.test(title);
    if (N.isSentenceTitle(title) || (!title)) {
      var n = nameFrom(title) || nameFrom(desc.slice(0, 600)) || trade;
      return { name: n ? N.clip(capFirst(n), 60) : '', buyer: buyer, derived: true, notStated: !n };
    }
    if (trunc) {
      var stem = title.replace(/\s*(\.{3}|\u2026)\s*$/, ''), key = stem.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(), full = '';
      var dnorm = desc.replace(/[^A-Za-z0-9]+/g, ' ');
      if (key.length > 8 && dnorm.toLowerCase().indexOf(key) === 0) {
        var m = /^(.{0,120}?)(?:[.;:]| - |\n|$)/.exec(desc);
        if (m && m[1].toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().indexOf(key) === 0 && m[1].length >= stem.length) full = m[1];
      }
      var nm;
      if (full) nm = words(full);
      else {
        nm = stem.replace(/[\s,;:\-\u2013(\/&]+$/, '');
        var parts = nm.split(' '), lw = parts[parts.length - 1].replace(/[^A-Za-z0-9]/g, '');
        var whole = lw.length > 0 && new RegExp('(^|[^A-Za-z0-9])' + lw + '([^A-Za-z0-9]|$)', 'i').test(desc);
        if (parts.length > 1 && !whole) nm = parts.slice(0, -1).join(' ');
      }
      var c = N.clip(nm, 70);
      return { name: full && c === nm ? c : c.replace(/\u2026$/, '') + '\u2026', buyer: buyer, derived: !!full, notStated: false };
    }
    return { name: N.clip(title, 70), buyer: buyer, derived: false, notStated: false };
  };
  N.where = function (t) {
    if (t.overseas) return 'outside the UK (' + t.overseas + ')';
    var named = (t.regions || []).filter(function (x) { return x !== 'UK-wide'; });
    return named.length ? 'in ' + list(named.map(N.place)) : 'with no region named';
  };
  N.summary = function (t) {
    var d = N.days(t), open = BS.isOpen(t);
    var val = t.value ? 'worth about ' + BS.moneyShort(t.value) + ' by the buyer\u2019s estimate' : 'value not published';
    var close = !t.deadline ? 'No closing date is published.' : !open ? 'It closed on ' + BS.date(t.deadline) + '.' : 'Closes ' + BS.date(t.deadline, true) + ', ' + N.daysText(d) + '.';
    return N.what(t) + ' ' + N.where(t) + ', ' + val + '. ' + close;
  };

  // ── next step ──
  N.nextStep = function (t, c, rec) {
    c = c || N.canBid(t); rec = rec || null;
    var d = N.days(t), st = rec && rec.status;
    if (!BS.isOpen(t)) return 'It has closed. Nothing to do.';
    if (st === 'submitted') return 'Bid sent. Wait for the buyer\u2019s decision and note the result here.';
    if (st === 'won' || st === 'lost' || st === 'passed') return 'Done. Nothing more to do on this one.';
    if (c.state === 'no') return 'Skip it unless you know something the notice does not say: ' + (N.why(t, c).bad[0] || 'it does not fit') + '.';
    if (d != null && d <= 2) return 'Very little time. Only go for it if your papers are ready today.';
    if (st === 'preparing') return 'Work through the bid checklist, then submit on the buyer\u2019s portal before ' + BS.date(t.deadline, true) + '.';
    if (!rec) return c.state === 'ok' ? 'Save it to My bids, then read the full notice.' : 'Read the full notice to check ' + (N.why(t, c).unsure[0] || 'the details') + ', then decide.';
    return 'Read the notice and the tender pack, then decide whether to bid.';
  };

  // ── explain requirements: only from published fields ──
  var FLAGS = [
    [/constructionline/i, 'Constructionline membership'], [/\bCHAS\b/, 'CHAS'], [/\bSSIP\b/, 'SSIP health and safety accreditation'],
    [/safecontractor/i, 'SafeContractor'], [/ISO\s?9001/i, 'ISO 9001 (quality)'], [/ISO\s?14001/i, 'ISO 14001 (environment)'], [/ISO\s?45001/i, 'ISO 45001 (health and safety)'],
    [/cyber essentials/i, 'Cyber Essentials'], [/\bturnover\b/i, 'a minimum turnover'], [/insurance|indemnity/i, 'insurance cover'],
    [/\b(PQQ|SQ|ESPD|selection questionnaire|single procurement document)\b/i, 'a selection questionnaire'], [/site visit/i, 'a site visit'],
    [/\bNICEIC|NAPIT|Gas Safe|CSCS|SMSTS|IPAF|PASMA|NFRC|CITB\b/i, 'trade cards or scheme membership'], [/\bTUPE\b/, 'TUPE (staff transfer)'],
    [/no (?:specific )?guarantee|not guarantee|no guarantee of work/i, 'no guaranteed amount of work']
  ];
  function sentences(text) { return String(text || '').replace(/\s+/g, ' ').split(/(?<=[.!?])\s+(?=[A-Z0-9£])/); }
  N.flags = function (t) {
    var out = [], ss = sentences(t.description);
    FLAGS.forEach(function (f) {
      for (var i = 0; i < ss.length; i++) if (f[0].test(ss[i])) { out.push({ what: f[1], quote: ss[i].trim().slice(0, 240) }); break; }
    });
    return out;
  };
  N.explain = function (t) {
    var items = [], m = N.method(t);
    items.push({ k: 'How the buyer chooses', text: m.why });
    items.push({ k: 'Value', text: t.value ? 'The buyer estimates ' + BS.money(t.value) + '. That is an estimate, not a promise of work.' : 'Not published.' });
    items.push({ k: 'Closing', text: t.deadline ? BS.dateTime(t.deadline) + '.' : 'Not published.' });
    items.push({ k: 'Small firms', text: t.sme === true ? 'The notice says it is suitable for small firms.' : t.sme === false ? 'The notice says it is not aimed at small firms.' : 'Not published.' });
    items.push({ k: 'Lots', text: t.lots > 1 ? 'Split into ' + t.lots + ' lots: you can bid for part of it.' : t.lots === 1 ? 'One lot.' : 'Not published.' });
    var flags = N.flags(t);
    return {
      items: items, flags: flags,
      noText: !String(t.description || '').trim(),
      missing: !String(t.description || '').trim() ? 'The notice text is not published in Bidly\u2019s data, so I cannot list what it asks for. Open the official notice.' : '',
      never: 'Bidly does not check insurance, accreditations, experience or turnover. Those are set in the tender pack.'
    };
  };

  // ── bid checklist: a fixed template filled from the notice ──
  var PORTALS = [[/find-tender/, 'Find a Tender'], [/contractsfinder/, 'Contracts Finder'], [/publiccontractsscotland/, 'Public Contracts Scotland'], [/sell2wales/, 'Sell2Wales'], [/etendersni/, 'eTendersNI']];
  N.portal = function (t) { var u = String(t.url || ''); for (var i = 0; i < PORTALS.length; i++) if (PORTALS[i][0].test(u)) return PORTALS[i][1]; return ''; };
  N.checklist = function (t) {
    var out = [], m = N.method(t), flags = N.flags(t), portal = N.portal(t);
    out.push({ id: 'read', text: 'Read the full notice' + (portal ? ' on ' + portal : '') + '.' });
    out.push({ id: 'portal', text: 'Register on the buyer\u2019s e-tendering portal named in the notice and download the tender pack.' });
    out.push({ id: 'questions', text: 'Find the deadline for questions in the tender pack (it is not in Bidly\u2019s data).' });
    if (m.s === 'check' && /shortlist/i.test(m.short)) out.push({ id: 'sq', text: 'Fill in the selection questionnaire first: the buyer shortlists before asking for prices.' });
    if (m.s === 'no') out.push({ id: 'fw', text: 'Check you are on the framework or purchasing system. If not, you cannot bid on this one.' });
    if (t.lots > 1) out.push({ id: 'lots', text: 'Choose which of the ' + t.lots + ' lots you will bid for.' });
    flags.forEach(function (f, i) { if (f.what !== 'no guaranteed amount of work') out.push({ id: 'flag' + i, text: 'Have proof of ' + f.what + ' ready. The notice says: \u201c' + f.quote + '\u201d', quote: true }); });
    out.push({ id: 'docs', text: 'Gather your insurance certificates and any accreditations the pack asks for.' });
    out.push({ id: 'price', text: 'Work out your price, including materials, labour and your margin.', link: '../#/costs/estimate', linkText: 'Open the estimator' });
    if (t.deadline) {
      var aim = new Date(Date.parse(t.deadline) - 2 * DAY).toISOString().slice(0, 10);
      out.push({ id: 'submit', text: 'Submit on the buyer\u2019s portal before ' + BS.dateTime(t.deadline) + '. Aim for ' + BS.date(aim) + ' so a portal problem does not stop you.' });
    } else out.push({ id: 'submit', text: 'Submit on the buyer\u2019s portal. The closing date is not published in Bidly\u2019s data: check the notice.' });
    return out;
  };

  // ── reminders: kept on this device; the calendar file does the reminding ──
  N.reminders = function () { return BS.get('reminders', {}) || {}; };
  N.setReminder = function (t, daysBefore) {
    var r = N.reminders(); r[t.id] = { days: daysBefore, at: BS.today(), deadline: t.deadline || '' }; BS.set('reminders', r); return r[t.id];
  };
  N.clearReminder = function (id) { var r = N.reminders(); delete r[id]; BS.set('reminders', r); };
  N.remindAt = function (t, daysBefore) { return t.deadline ? new Date(Date.parse(t.deadline) - daysBefore * DAY).toISOString().slice(0, 10) : ''; };
  /* Reminders whose day has come, for tenders still open. */
  N.dueReminders = function (tenders) {
    var r = N.reminders(), today = BS.today();
    return (tenders || []).filter(function (t) { var x = r[t.id]; return x && t.deadline && BS.isOpen(t) && N.remindAt(t, x.days) <= today; });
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
  N.ocidOf = function (t) { var m = /(ocds-[a-z0-9]+-[a-z0-9-]+)/i.exec(String((t && (t.ocid || t.id)) || '')); return m ? m[1].toLowerCase() : ''; };
  function norm(x) { return String(x || '').toLowerCase().replace(/^\s*[a-z]{2}-[^:]{1,40}:\s*/, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim(); }
  N.tenderKeys = function (t) {
    var k = [], o = N.ocidOf(t), ti = norm(t.title);
    if (o) k.push('o:' + o);
    if (ti) k.push('t:' + norm(t.buyer) + '|' + ti);
    return k.length ? k : ['i:' + t.id];
  };
  N.dedupe = function (tenders) {
    var list2 = tenders || [], parent = list2.map(function (_, i) { return i; }), seen = {};
    function find(i) { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; }
    list2.forEach(function (t, i) { N.tenderKeys(t).forEach(function (k) { if (k in seen) parent[find(i)] = find(seen[k]); else seen[k] = i; }); });
    var best = {};
    list2.forEach(function (t, i) {
      var r = find(i), b = best[r];
      if (b == null) { best[r] = i; return; }
      var a = list2[b], ka = String(a.published || '') + '|' + String(a.deadline || ''), kt = String(t.published || '') + '|' + String(t.deadline || '');
      if (kt >= ka) best[r] = i;
    });
    var keep = {}, aliases = {};
    Object.keys(best).forEach(function (r) { keep[best[r]] = true; });
    list2.forEach(function (t, i) { if (!keep[i]) aliases[t.id] = list2[best[find(i)]].id; });
    var out = list2.filter(function (_, i) { return keep[i]; });
    out.aliases = aliases;
    return out;
  };

  /* The daily briefing. Every number is a count of the data on screen; every reason is a field of the notice. */
  N.briefing = function (tenders, p, saved) {
    p = p || BS.prefs(); saved = saved || {};
    var open = N.dedupe(tenders).filter(function (t) { return BS.isOpen(t) && !t.overseas; });
    var out = { open: open.length, lines: [], pick: null, matches: [], fresh: [], soon: [], savedSoon: [], due: N.dueReminders(open) };
    out.savedSoon = open.filter(function (t) { var s = saved[t.id]; var d = N.days(t); return s && !s.archived && d != null && d <= 3; });
    if (!BS.hasProfile(p)) {
      out.noProfile = true;
      out.lines.push('There ' + (open.length === 1 ? 'is 1 open tender' : 'are ' + open.length + ' open tenders') + ' in Bidly today.');
      out.lines.push('Tell me your trade and where you work, and I will pick the ones worth your time.');
      return out;
    }
    var ranked = N.rank(open.filter(function (t) { return BS.matches(t, p); }), p).filter(function (x) { return x.c.state !== 'no'; });
    out.matches = ranked;
    out.fresh = ranked.filter(function (x) { return BS.isNew(x.t); });
    out.soon = ranked.filter(function (x) { var d = N.days(x.t); return d != null && d <= 3; });
    var head = [];
    head.push(out.fresh.length ? plural(out.fresh.length, 'new match', 'new matches') + ' this week' : 'No new matches this week');
    if (out.soon.length) { var d0 = N.days(out.soon[0].t); head.push(out.soon.length === 1 ? '1 closing ' + N.daysText(d0) : out.soon.length + ' closing within 3 days'); }
    out.lines.push(head.join(', ') + '. ' + (ranked.length ? plural(ranked.length, 'open tender') + ' fit' + (ranked.length === 1 ? 's' : '') + ' your work in all.' : 'Nothing open fits your work right now.'));
    if (out.savedSoon.length) out.lines.push(plural(out.savedSoon.length, 'of your saved bids closes', 'of your saved bids close') + ' within 3 days.');
    if (out.due.length) out.lines.push('Reminder: ' + out.due[0].title + ' closes ' + N.daysText(N.days(out.due[0])) + '.');
    var best = ranked.filter(function (x) { var d = N.days(x.t); return d == null || d >= 3; })[0] || ranked[0];
    if (best) out.pick = { t: best.t, c: best.c, why: N.pickWhy(best.t, best.c) };
    if (!ranked.length) out.lines.push('Widen your area or job size, or try Find work.');
    return out;
  };

  /* The briefing without an account: only counts of the open tenders on screen. */
  N.publicBriefing = function (tenders) {
    var open = N.dedupe(tenders).filter(function (t) { return BS.isOpen(t) && !t.overseas; });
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

  // ── the overview: recent awards and the price graph, from published award notices only ──
  /* An award notice that can be shown as a UK award: not abroad, not in another currency. */
  N.awardUK = function (a) { return !!a && !a.overseas && !a.foreign && !(a.currency && a.currency !== 'GBP'); };
  /* A usable award date (YYYY-MM-DD, not in the future: a future "award date" is not reliable). */
  N.awardDay = function (a) { var d = String((a && a.date) || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= BS.today() ? d : ''; };
  N.median = function (xs) {
    var s = xs.slice().sort(function (a, b) { return a - b; }), n = s.length;
    return !n ? null : n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
  };
  /* The scopes tried, narrowest first: my trade in my area, my area, my trade, all UK. Each names itself in words. */
  N.awardScopes = function (p) {
    var tr = (p && p.trades) || [], ar = (p && p.areas) || [], out = [];
    var tw = tr.map(BS.shortTrade).join(' or '), aw = ar.length > 3 ? 'your area' : ar.join(', ');
    if (tr.length && ar.length) out.push({ key: 'trade-area', trades: tr, regions: ar, label: tw + ' in ' + aw });
    if (ar.length) out.push({ key: 'area', trades: [], regions: ar, label: aw + ', all trades' });
    if (tr.length) out.push({ key: 'trade', trades: tr, regions: [], label: tw + ', all of the UK' });
    out.push({ key: 'uk', trades: [], regions: [], label: 'all UK construction awards' });
    return out;
  };
  N.awardsIn = function (awards, scope) {
    return (awards || []).filter(function (a) {
      if (!N.awardUK(a)) return false;
      if (scope.trades.length && !(a.trades || []).some(function (x) { return scope.trades.indexOf(x) >= 0; })) return false;
      if (scope.regions.length && !scope.regions.some(function (r) { return BS.inRegion(a, r); })) return false;
      return true;
    });
  };
  /* The latest published awards with a named winner, newest first. The narrowest scope with at least `want` of them is used;
     when it widens, .widened says so (the screen says it too). */
  N.recentWins = function (awards, p, want) {
    want = want || 3;
    var scopes = N.awardScopes(p), pick = null;
    for (var i = 0; i < scopes.length; i++) {
      var list = N.awardsIn(awards, scopes[i]).filter(function (a) { return N.awardDay(a) && (a.suppliers || []).length && a.suppliers[0]; })
        .sort(function (a, b) { return N.awardDay(b).localeCompare(N.awardDay(a)); });
      pick = { scope: scopes[i], list: list.slice(0, want), total: list.length, widened: i > 0 };
      if (list.length >= want) break;
    }
    return pick;
  };
  /* Median published award value by month, for one scope, over the 12 calendar months that end with the latest month that
     has an award. Only awards counted by the data (a value, not a framework ceiling), with a usable date, in £, in the UK.
     A month with no award has no point: nothing is filled in. */
  N.priceSeries = function (awards, scope, months) {
    months = months || 12;
    var by = {}, used = [];
    N.awardsIn(awards, scope).forEach(function (a) {
      var d = N.awardDay(a);
      if (!d || !(a.counted === true) || !(+a.value > 0)) return;
      (by[d.slice(0, 7)] = by[d.slice(0, 7)] || []).push(+a.value); used.push(a);
    });
    var keys = Object.keys(by).sort(), last = keys[keys.length - 1];
    if (!last) return { scope: scope, slots: [], points: [], awards: 0 };
    var y = +last.slice(0, 4), m = +last.slice(5, 7), slots = [];
    for (var i = months - 1; i >= 0; i--) { var mm = m - i, yy = y; while (mm < 1) { mm += 12; yy--; } slots.push(yy + '-' + (mm < 10 ? '0' : '') + mm); }
    var points = slots.filter(function (k) { return by[k]; }).map(function (k) { return { month: k, median: N.median(by[k]), n: by[k].length }; });
    var n = points.reduce(function (s, x) { return s + x.n; }, 0);
    var srcs = {}; used.forEach(function (a) { if (slots.indexOf(N.awardDay(a).slice(0, 7)) >= 0) { var s = N.portal({ url: a.url }); if (s) srcs[s] = 1; } });
    return { scope: scope, slots: slots, points: points, awards: n, sources: Object.keys(srcs) };
  };
  N.MIN_POINTS = 4;
  /* The narrowest scope with enough months to draw (N.MIN_POINTS); otherwise the widest, which the screen shows as "not enough". */
  N.priceScope = function (awards, p) {
    var scopes = N.awardScopes(p), s = null;
    for (var i = 0; i < scopes.length; i++) { s = N.priceSeries(awards, scopes[i]); s.widened = i > 0; if (s.points.length >= N.MIN_POINTS) { s.enough = true; return s; } }
    s.enough = false; return s;
  };

  // ── Ask Nudge: the router's reader, plus towns and plain size words ──
  /* Towns and counties to the region a notice would give. Notices give regions, not towns, so this is a lookup. */
  var PLACES = {
    'Scotland': 'glasgow|edinburgh|aberdeen|dundee|inverness|stirling|perth|fife|highlands|ayrshire|lanarkshire|dumfries|galloway|scottish borders|hebrides|orkney|shetland',
    'Wales': 'cardiff|swansea|newport|wrexham|gwynedd|powys|pembrokeshire|carmarthenshire|ceredigion|anglesey|bangor',
    'Northern Ireland': 'belfast|derry|londonderry|lisburn|newry|armagh|antrim|county down|tyrone|fermanagh',
    'North East': 'newcastle|sunderland|durham|gateshead|middlesbrough|teesside|northumberland|darlington|hartlepool',
    'North West': 'manchester|liverpool|preston|bolton|wigan|blackpool|lancashire|cumbria|carlisle|cheshire|chester|merseyside|warrington|stockport|salford',
    'Yorkshire and the Humber': 'leeds|sheffield|bradford|york|hull|wakefield|doncaster|huddersfield|rotherham|barnsley|harrogate',
    'East Midlands': 'nottingham|leicester|derby|lincoln|northampton|lincolnshire|derbyshire|nottinghamshire|leicestershire|northamptonshire',
    'West Midlands': 'birmingham|coventry|wolverhampton|stoke|worcester|hereford|shropshire|staffordshire|warwickshire|walsall|dudley',
    'East of England': 'norwich|cambridge|ipswich|colchester|peterborough|luton|chelmsford|norfolk|suffolk|essex|hertfordshire|bedfordshire|cambridgeshire',
    'London': 'westminster|camden|hackney|islington|southwark|lambeth|croydon|greenwich|ealing|barnet',
    'South East': 'brighton|southampton|portsmouth|oxford|kent|sussex|surrey|hampshire|berkshire|oxfordshire|buckinghamshire|milton keynes|canterbury|isle of wight',
    'South West': 'bristol|plymouth|exeter|gloucester|cornwall|devon|somerset|dorset|wiltshire|gloucestershire|swindon|bournemouth|cheltenham'
  };
  N.parseAsk = function (text, meta) {
    var raw = String(text == null ? '' : text), s = raw, notes = [];
    Object.keys(PLACES).forEach(function (region) {
      s = s.replace(new RegExp('\\b(' + PLACES[region] + ')\\b', 'gi'), function (w) { notes.push('\u201c' + w + '\u201d read as ' + region + ': notices give regions, not towns.'); return region; });
    });
    s = s.replace(/\bsmall jobs?\b/gi, function () { notes.push('\u201csmall jobs\u201d read as up to £50k.'); return 'jobs under £50k'; });
    s = s.replace(/\bbig jobs?\b|\blarge jobs?\b/gi, function () { notes.push('\u201cbig jobs\u201d read as over £1m.'); return 'jobs over £1m'; });
    s = s.replace(/\bnear me\b|\bround here\b|\blocal\b/gi, function () { return 'in my area'; });
    var p = BS.router.parse(s, meta);
    p.raw = raw; p.notes = notes.concat(p.notes);
    return p;
  };
  /* What the reader understood, in words. */
  N.readAs = function (p) {
    var f = p.f, bits = [];
    if (f.mine) bits.push('your trades and area');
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
    return bits;
  };
  N.isSearch = function (p) {
    if (p.route !== 'code' || p.subject !== 'tenders' || p.intent !== 'list') return false;
    var f = p.f; return !!(f.trades.length || f.regions.length || f.min || f.max || f.days != null || f.isNew || f.kind || f.sme || f.q || f.mine || f.sort);
  };
  /* Open tenders for a parsed request (same rules as Find work in the full app). */
  N.filter = function (tenders, f, p) {
    p = p || BS.prefs();
    var q = (f.q || '').toLowerCase();
    return N.dedupe(tenders).filter(function (t) {
      if (!BS.isOpen(t) || t.overseas) return false;
      if (q && (t.title + ' ' + t.buyer + ' ' + (t.description || '')).toLowerCase().indexOf(q) < 0) return false;
      if (f.trades && f.trades.length && !t.trades.some(function (x) { return f.trades.indexOf(x) >= 0; })) return false;
      if (f.regions && f.regions.length && !f.regions.some(function (r) { return BS.inRegion(t, r); })) return false;
      if (f.min && (t.value == null || t.value < +f.min)) return false;
      if (f.max && (t.value == null || t.value > +f.max)) return false;
      if (f.days != null && f.days !== '') { var d = N.days(t); if (d == null || d > +f.days) return false; }
      if (f.today && (!t.deadline || t.deadline.slice(0, 10) !== BS.today())) return false;
      if (f.kind && t.buyer_kind !== f.kind) return false;
      if (f.isNew && !BS.isNew(t)) return false;
      if (f.sme && t.sme !== true) return false;
      if (f.mine && !BS.matches(t, p)) return false;
      return true;
    });
  };

  // ── who answers what (pure: no data, no network) ──
  /* N.route(text, meta) -> { route, intent, parsed }
       'search'  a search: Find work lists it (plain code)
       'code'    a count, statistic, who-wins, reminder, sum or help: plain code (router.js)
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

  // ── the AI hook: see ai-client.js (BS.ai). Kept here so older callers work. ──
  N.hash = function (s) { return BS.ai ? BS.ai.hash(s) : ''; };
  N.normText = function (s) { return BS.ai ? BS.ai.normText(s) : String(s || ''); };
  N.nudgeAI = function (kind, tenderId, payload) {
    if (!BS.ai) return Promise.resolve({ state: 'off', ok: false, text: '', cached: false, extra: '', why: 'ai-client.js not loaded' });
    return BS.ai.nudgeAI(kind, tenderId, payload);
  };

  BS.nudge = N;
  if (typeof module !== 'undefined' && module.exports) module.exports = N;
})(typeof window !== 'undefined' ? window : globalThis);
