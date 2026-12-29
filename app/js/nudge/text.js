/* Nudge part 2 of 4 (see nudge/fit.js): card names, the one-line summary, next step, explain requirements, the bid
   checklist and reminders. Plain code from the notice fields only. */
(function (root) {
  'use strict';
  var BS = root.BS, N = BS.nudge;
  var DAY = 864e5;
  function list(words) { return N.list(words); }
  function lowTrade(slug) { return N.lowTrade(slug); }

  // ── the one-line Nudge summary ──
  N.what = function (t) {
    var tr = (t.trades || []).map(lowTrade);
    return (t.buyer || 'A public buyer') + (tr.length ? ' wants ' + list(tr) + ' work' : ' \u00b7 Trade not stated');
  };

  // ── card names: the full short name, never a sentence, never a cut-off word ──
  /* Batch M: a card shows the notice's name up to N.NAME_MAX characters and lets it wrap over as many lines as it needs
     (it was cut at 70 characters and 3 lines, so long titles lost their end). */
  N.NAME_MAX = 140;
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
    var s = ' ' + words(text).replace(/[\u2018\u2019]/g, "'") + ' ', m;
    var objRe = '((?:[a-z][a-z\\-\']*)(?: (?:and )?[a-z][a-z\\-\']*){0,3}?)(?= (?:for|at|in|on|within|across|by|which|that|from|to|as|under|with|throughout|around|near|located|following|further|including|over|into|via|where|when|during|owned|managed|adjacent|between|within)\\b|[,.;:()]| \\d|\\s*$)';
    var re1 = new RegExp('\\b(' + NOUNS + ') of (?:the |a |an |some |new |existing |all |various )*' + objRe, 'i');
    var re2 = new RegExp('\\b(?:to|will|wishes to|intends to|seeks to|wish to|require to|need to|would like to|looking to) (' + VERBS + ') (?:the |a |an |some |new |existing |all |various )*' + objRe, 'i');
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
      var c = N.clip(nm, N.NAME_MAX);
      return { name: full && c === nm ? c : c.replace(/\u2026$/, '') + '\u2026', buyer: buyer, derived: !!full, notStated: false };
    }
    return { name: N.clip(title, N.NAME_MAX), buyer: buyer, derived: false, notStated: false };
  };
  N.where = function (t) {
    if (t.overseas) return 'outside the UK (' + t.overseas + ')';
    var named = (t.regions || []).filter(function (x) { return x !== 'UK-wide'; });
    return named.length ? 'in ' + list(named.map(N.place)) : 'with no region named';
  };
  /* A framework, by its own card (tools/bid_cards.py reads its shape from the notice's words). */
  N.isFramework = function (t) { var c = N.cardOf ? N.cardOf(t, BS.data['bid-cards']) : null; return !!(c && c.shape === 'framework'); };
  N.summary = function (t) {
    var d = N.days(t), open = BS.isOpen(t);
    /* Batch O: a framework's figure is the ceiling for all the work under it, and a figure for several lots is not one job's: neither is
       "worth about ..." (Peterborough's solar framework, \u00a31.5m). */
    var fw = N.isFramework(t), val = !t.value ? 'value not published' : fw ? 'with a ceiling of ' + BS.moneyShort(t.value) + ' for all the work under it, not one job' : t.lots > 1 ? 'with ' + BS.moneyShort(t.value) + ' for its ' + t.lots + ' lots together' : 'worth about ' + BS.moneyShort(t.value) + ' by the buyer\u2019s estimate';
    var close = !t.deadline ? 'Bidly has found no closing date.' : !open ? 'It closed on ' + BS.date(BS.lastDay(t.deadline)) + '.' : (t.deadline_kind === 'take_part' ? 'Ask to take part by ' : 'Closes ') + BS.closesOn(t.deadline, true) + ', ' + N.daysText(d) + '.';
    var none = !(t.trades || []).length;   // batch P: "Trade not stated in Yorkshire and the Humber, worth about ..." ran two facts together
    return (none ? (t.buyer || 'A public buyer') + ' has work' : N.what(t)) + ' ' + N.where(t) + ', ' + val + '. ' + (none ? 'Trade not stated: read the scope. ' : '') + close;
  };

  // ── next step ──
  N.nextStep = function (t, c, rec) {
    c = c || N.canBid(t); rec = rec || null;
    var d = N.days(t), st = rec && rec.status;
    if (!BS.isOpen(t)) return BS.shutWhy(t) + (t.deadline ? ' Nothing to do.' : '');
    if (st === 'submitted') return 'Bid sent. Wait for the buyer\u2019s decision and note the result here.';
    if (st === 'won' || st === 'lost' || st === 'passed') return 'Done. Nothing more to do on this one.';
    /* batch M: the next step follows the one verdict the screen shows (BS.ui.verdict: the profile only when signed in), so
       signed out it never says Skip under a top verdict of Bid. Without ui.js (Node tools) it reads the saved profile. */
    var v = BS.ui && BS.ui.verdict ? BS.ui.verdict(t) : N.verdictOf(t, BS.prefs());
    if (d === 0 && st === 'preparing') return 'Send your bid now if it is ready. ' + BS.dateTime(t.deadline) + ' is the closing time.';   // batch N: closing today is a Skip only for a bid not started
    if (v.v === 'no-go') return 'Skip it unless you know something the notice does not say. ' + v.why;
    if (d != null && d <= 2) return 'Very little time. Only go for it if your papers are ready today.';
    if (st === 'preparing') return 'Work through the bid checklist, then submit on the buyer\u2019s portal before ' + BS.closesOn(t.deadline, true) + '.';
    if (!rec) return v.v === 'go' ? 'Save it to My bids, then read the full notice.' : (v.check || !(v.unset || []).length ? 'Read the full notice to check ' + (v.check || N.why(t, c).unsure[0] || 'the details') + ', then decide.' : 'Set your ' + N.list(v.unset) + ' first: then Nudge can say Bid or Skip.');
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
    if (m.limit) items.push({ k: 'Who can bid', text: m.limit.full });   // batch P
    else if (N.unread(t) && !m.unread) items.push({ k: 'Who can bid', text: N.UNREAD + ': check it in the official notice.' });   // batch Q
    items.push({ k: 'How the buyer chooses', text: m.limit ? (t.method ? 'The procedure is "' + t.method + '".' : 'The procedure is not published in Bidly\u2019s data.') : m.why });
    items.push({ k: 'Value', text: !t.value ? (t.value_published ? 'Not published: the notice gives \u00a3' + t.value_published + ', which is a placeholder, not a price.' : 'Not published.') : N.isFramework(t) ? BS.money(t.value) + ' is the ceiling for all the work under the framework, shared by every firm on it. It is not what one job is worth and not a promise of work.' : t.lots > 1 ? 'The buyer estimates ' + BS.money(t.value) + ' for all ' + t.lots + ' lots together. Check what one lot is worth.' : 'The buyer estimates ' + BS.money(t.value) + '. That is an estimate, not a promise of work.' });
    /* Lines the notice gives nothing for are not drawn empty (batch C3): they are named once, in "Not in the notice". */
    var none = [];
    if (t.deadline) items.push({ k: 'Closing', text: BS.dateTime(t.deadline) + '.' }); else none.push('the closing date');
    if (t.sme === true || t.sme === false) items.push({ k: 'Small firms', text: t.sme ? 'The notice says it is suitable for small firms.' : 'The notice says it is not aimed at small firms.' }); else none.push('whether it suits small firms');
    if (t.lots >= 1) items.push({ k: 'Lots', text: t.lots > 1 ? 'Split into ' + t.lots + ' lots: you can bid for part of it.' : 'One lot.' }); else none.push('lots');
    if (none.length) items.push({ k: 'Not in the notice', text: N.list(none).charAt(0).toUpperCase() + N.list(none).slice(1) + '. Check the tender pack.' });
    var flags = N.flags(t);
    return {
      items: items, flags: flags,
      noText: !String(t.description || '').trim(),
      /* Batch Q: "The notice text names no certificates" stood under "Bidders must be Bauder approved contractors", and on texts Bidly keeps only the start of. */
      noFlags: (/\u2026\s*$/.test(t.description || '') ? 'The start of the notice, which is all of its text Bidly keeps, names no ' : 'The notice text names no ') + (m.limit && m.limit.approval ? 'other ' : '') + 'certificates, insurance or questionnaires. ' + (/\u2026\s*$/.test(t.description || '') ? 'The rest of it and the tender pack may ask for them.' : 'The tender pack may still ask for them.'),
      missing: !String(t.description || '').trim() ? 'The notice text is not published in Bidly\u2019s data, so I cannot list what it asks for. Open the official notice.' : '',
      never: 'Bidly does not check whether your firm has the insurance, accreditations, experience or turnover asked for. The tender pack sets those.'
    };
  };

  // ── bid checklist: a fixed template filled from the notice ──
  var PORTALS = [[/find-tender/, 'Find a Tender'], [/contractsfinder/, 'Contracts Finder'], [/publiccontractsscotland/, 'Public Contracts Scotland'], [/sell2wales/, 'Sell2Wales'], [/etendersni/, 'eTendersNI']];
  N.portal = function (t) { var u = String(t.url || ''); for (var i = 0; i < PORTALS.length; i++) if (PORTALS[i][0].test(u)) return PORTALS[i][1]; return ''; };
  /* The day to aim to submit by: two days before the deadline, moved back to a working day (Monday to Friday) when that
     falls on a weekend, so the advice never says "aim for Saturday" (batch C3). */
  N.aimDate = function (deadline) {
    var d = new Date(Date.parse(BS.lastDay(deadline) + 'T12:00:00Z') - 2 * DAY);
    while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d = new Date(d.getTime() - DAY);
    return d.toISOString().slice(0, 10);
  };
  N.checklist = function (t) {
    var out = [], m = N.method(t), flags = N.flags(t), portal = N.portal(t);
    out.push({ id: 'read', text: 'Read the full notice' + (portal ? ' on ' + portal : '') + '.' });
    out.push({ id: 'portal', text: 'Register on the buyer\u2019s e-tendering portal named in the notice and download the tender pack.' });
    out.push({ id: 'questions', text: 'Find the deadline for questions in the tender pack (it is not in Bidly\u2019s data).' });
    if (m.s === 'check' && /shortlist/i.test(m.short)) out.push({ id: 'sq', text: 'Fill in the selection questionnaire first: the buyer shortlists before asking for prices.' });
    if (m.s === 'no' && !m.limit) out.push({ id: 'fw', text: 'Check you are on the framework. If not, you cannot bid on this one.' });
    if (N.unread(t) && !m.limit) out.push({ id: 'who', text: 'Check who may bid in the official notice: Bidly has not read the whole of it yet.' });   // batch Q
    if (m.limit) out.push({ id: 'limit', text: (m.s === 'no' ? 'Check you can bid at all. ' : 'Check you qualify. ') + m.limit.full });
    else if (m.join) out.push({ id: 'dps', text: 'Check you are on the buyer\u2019s purchasing system (' + t.method + '). If not, apply to join it first (the notice says where): joining can take some days.' });
    if (t.lots > 1) out.push({ id: 'lots', text: 'Choose which of the ' + t.lots + ' lots you will bid for.' });
    flags.forEach(function (f, i) { if (f.what !== 'no guaranteed amount of work') out.push({ id: 'flag' + i, text: 'Have proof of ' + f.what + ' ready. The notice says: \u201c' + f.quote + '\u201d', quote: true }); });
    out.push({ id: 'docs', text: 'Gather your insurance certificates and any accreditations the pack asks for.' });
    out.push({ id: 'price', text: 'Work out your price, including materials, labour and your margin.', link: '#/costs/estimate?t=' + encodeURIComponent(t.id), linkText: 'Open the estimator' });
    if (t.deadline) {
      var aim = N.aimDate(t.deadline);
      out.push({ id: 'submit', text: 'Submit on the buyer\u2019s portal before ' + BS.dateTime(t.deadline) + '. Aim for ' + BS.date(aim) + ' so a portal problem does not stop you.' });
    } else out.push({ id: 'submit', text: 'Submit on the buyer\u2019s portal. The closing date is not published in Bidly\u2019s data: check the notice.' });
    return out;
  };

  // ── reminders: kept on this device; the calendar file does the reminding ──
  N.reminders = function () { return BS.byShownId(BS.get('reminders', {}) || {}); };
  N.setReminder = function (t, daysBefore) {
    var r = N.reminders(); r[t.id] = { days: daysBefore, at: BS.today(), deadline: t.deadline || '' }; BS.set('reminders', r); return r[t.id];
  };
  N.clearReminder = function (id) { var r = N.reminders(); delete r[id]; BS.set('reminders', r); };
  N.remindAt = function (t, daysBefore) { return t.deadline ? new Date(Date.parse(BS.lastDay(t.deadline) + 'T12:00:00Z') - daysBefore * DAY).toISOString().slice(0, 10) : ''; };   // UK days
  /* Reminders whose day has come, for tenders still open. */
  N.dueReminders = function (tenders) {
    var r = N.reminders(), today = BS.today();
    return (tenders || []).filter(function (t) { var x = r[t.id]; return x && t.deadline && BS.isOpen(t) && N.remindAt(t, x.days) <= today; });
  };

})(typeof window !== 'undefined' ? window : globalThis);
