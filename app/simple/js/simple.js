/* Bidly Simple: five tabs (Home, Find work, My bids, Nudge, More) with Nudge at the front.
   Reuses the full app's data layer and modules from ../js (core.js: data, prefs, saved, eligibility; account.js:
   Google and email sign-in and sync; router.js: the Ask reader; worker.js; used.js: the EarlyBurd row).
   Has its own small page switcher so the full app at / stays exactly as it is. The full app's screens are linked
   from More (../#/...). No AI: see js/nudge.js. */
(function () {
  'use strict';
  var BS = window.BS, N = BS.nudge, R = BS.router, esc = BS.esc, EX = window.SIMPLE_EX;
  var S = BS.simple = {};
  var app, token = 0;
  var FULL = '../';

  // ── example mode (?example=1 on the address or in the hash; ?example=0 to leave) ──
  function readExample() {
    var q = (location.search.match(/[?&]example=(\d)/) || location.hash.match(/[?&]example=(\d)/) || [])[1];
    try {
      if (q === '1') sessionStorage.setItem('bs:ex', '1'); else if (q === '0') sessionStorage.removeItem('bs:ex');
      BS.ex = sessionStorage.getItem('bs:ex') === '1';
    } catch (e) { BS.ex = q === '1'; }
  }
  /* In example mode the profile and saved list are the example's own and nothing is written to the device. */
  var realPrefs = BS.prefs, realSaved = BS.saved, realSet = BS.set;
  BS.prefs = function () {
    if (!BS.ex) return realPrefs();
    var p = EX.prefs; return { trades: p.trades.slice(), areas: p.areas.slice(), min: p.min, max: p.max, frequency: 'weekly', window: '30', matchedOnly: true, notify: {}, home: p.home, reach: p.reach };
  };
  BS.saved = function () { return BS.ex ? JSON.parse(JSON.stringify(EX.saved)) : realSaved(); };
  BS.set = function (name, value) {
    if (BS.ex && /^(prefs|saved|reminders|simple-check|seen|setup)$/.test(name)) { BS.toast('Example: nothing is saved. Use real data to keep it.'); return; }
    return realSet(name, value);
  };
  /* The Ask reader in router.js lists tenders through this (the full app defines it in its Find work screen). */
  if (!BS.applyTenderFilters) BS.applyTenderFilters = function (f) {
    var rows = N.filter(BS.data.tenders || [], { q: f.q, trades: f.trades, regions: f.regions, min: f.min, max: f.max, days: f.deadline === '' ? null : f.deadline, kind: f.kind, isNew: f.isNew });
    var far = '9999';
    return rows.sort(f.sort === 'value' ? function (a, b) { return (b.value || 0) - (a.value || 0); } : f.sort === 'newest' ? function (a, b) { return (b.published || '').localeCompare(a.published || ''); } : function (a, b) { return (a.deadline || far).localeCompare(b.deadline || far); });
  };

  // ── small pieces ──
  function all() { return BS.data.tenders || []; }
  function openList() { return all().filter(function (t) { return BS.isOpen(t) && !t.overseas; }); }
  S.aliases = {};   // notice ids dropped as duplicates of a newer notice of the same tender -> the id kept (so old saved links still open)
  S.byId = function (id) { id = S.aliases[id] || id; return all().filter(function (t) { return t.id === id; })[0]; };
  function href(path) { return '#' + path; }
  function tlink(t) { return '#/t/' + encodeURIComponent(t.id); }
  function badge(state, big) { return '<span class="sstate ' + state + (big ? ' big' : '') + '">' + I(state === 'ok' ? 'check' : state === 'no' ? 'x' : 'info') + '<span>' + N.STATE[state] + '</span></span>'; }
  function nmark() { return '<span class="nmark" aria-hidden="true">' + I('chat') + '</span>'; }
  function smarter(text) { return '<p class="smarter">' + I('star', 'ico-s') + '<span><b>' + N.SMARTER + '.</b> ' + esc(text) + '</span></p>'; }
  function isSaved(id) { var s = BS.saved()[id]; return !!s && !s.archived; }
  function saveBtn(t, big) {
    var on = unlocked() && isSaved(t.id);
    return '<button type="button" class="btn ' + (on ? 'a ' : 'line-y ') + 'ssave' + (big ? ' big' : '') + '" data-save-id="' + esc(t.id) + '" aria-pressed="' + on + '">' + I(on ? 'check' : 'bookmark') + '<span>' + (on ? 'Saved' : 'Save') + '</span></button>';
  }

  // ── accounts: what needs one ──
  /* Public without an account: welcome, example mode, Find work (the search), tender facts, explain, checklist, who won,
     and a simple count from Ask Nudge. Everything personal needs a free account (example mode shows it with made-up data). */
  function signedIn() { return !!(BS.auth && BS.auth.signedIn()); }
  function unlocked() { return BS.ex || signedIn(); }
  S.signedIn = signedIn; S.unlocked = unlocked;
  var LOCKS = {
    save: ['Sign up free to save this tender', 'Saved tenders go to My bids with their deadline and your next step, on every device.'],
    bids: ['Sign up free to keep track of your bids', 'Save tenders, note where you are with each one and see the soonest deadline first.'],
    nudge: ['Sign up free to talk to Nudge', 'Nudge picks work for your trade and area, reminds you before deadlines and answers questions about Bidly\u2019s data. Searching and counting open tenders work without an account.'],
    remind: ['Sign up free to set reminders', 'Nudge keeps your reminders and shows them on Home before the tender closes.'],
    canbid: ['Sign up free to see if you can bid', 'Nudge compares the notice with your trade, area and job size, and says what it could not check.'],
    briefing: ['Sign up free for Nudge\u2019s briefing', 'Every day Nudge counts the new work that fits your trade, area and job size, and picks the one to look at first.'],
    ask: ['Sign up free to ask Nudge this', 'Without an account Nudge can search open tenders and count them. Everything else needs a free account.'],
    start: ['Sign up free so Nudge can pick work for you', 'Tell Nudge your trade, area and job size after you sign up. It takes three taps.'],
    mine: ['Sign up free to filter by your trade and area', 'Nudge remembers your trade, area and job size and puts the best fit first.'],
    account: ['Sign up or sign in first', 'Your account settings appear here once you are signed in.']
  };
  function here() { return location.hash && location.hash.length > 1 ? location.hash : '#/'; }
  function lockHtml(why, next, inSheet) {
    var l = LOCKS[why] || LOCKS.ask, n = encodeURIComponent(next || here());
    if (!(BS.auth && BS.auth.ready())) return '<div class="lock" data-lockbox="' + esc(why) + '"><span class="lki" aria-hidden="true">' + I('user') + '</span><h2 class="s-h3">' + esc(l[0]) + '</h2><p class="small muted">Accounts are not available just now. Try again later.</p></div>';
    return '<div class="lock" data-lockbox="' + esc(why) + '"><span class="lki" aria-hidden="true">' + I('user') + '</span>' +
      (inSheet ? '<h2 class="s-h3" id="lockh">' + esc(l[0]) + '</h2>' : '<h2 class="s-h3">' + esc(l[0]) + '</h2>') + '<p class="small">' + esc(l[1]) + '</p>' +
      '<a class="btn y big block" href="#/signup?next=' + n + '" data-lock-go>Sign up free</a>' +
      '<p class="center small lk2">Already have an account? <a class="link y" href="#/signin?next=' + n + '" data-lock-go>Sign in</a></p></div>';
  }
  /* A lock as a sheet over the current screen (for a tap on Save, Set reminder and so on). */
  S.lock = function (why) {
    var d = document.getElementById('locksheet');
    if (!d) {
      d = document.createElement('div'); d.id = 'locksheet'; d.className = 'nsheet'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'lockh');
      document.body.appendChild(d);
      d.addEventListener('click', function (e) { if (e.target.closest('[data-close]') || e.target.closest('[data-lock-go]')) S.closeLock(); });
      d.addEventListener('keydown', function (e) { if (e.key === 'Escape') S.closeLock(); });
    }
    d.innerHTML = '<div class="nsheet-bg" data-close></div><div class="nsheet-in lsheet"><div class="bhead end"><button type="button" class="icon-btn sclose" data-close aria-label="Close">' + I('x') + '</button></div>' + lockHtml(why, here(), true) + '</div>';
    d.hidden = false; document.body.classList.add('nsheet-open');
    setTimeout(function () { var b = d.querySelector('[data-lock-go]'); if (b) b.focus(); }, 30);
  };
  S.closeLock = function () { var d = document.getElementById('locksheet'); if (d) d.hidden = true; document.body.classList.remove('nsheet-open'); };
  function closes(t) {
    if (!t.deadline) return 'Not published';
    var d = N.days(t);
    return BS.isOpen(t) ? BS.date(t.deadline, true) + ', ' + N.daysText(d) : 'Closed ' + BS.date(t.deadline, true);
  }
  function whereText(t) {
    if (t.overseas) return 'Outside the UK';
    var named = (t.regions || []).filter(function (r) { return r !== 'UK-wide'; });
    return named.length ? named.join(', ') : 'No region named';
  }
  function valueText(t) { return t.value ? BS.moneyShort(t.value) : 'Not published'; }
  function urgent(t) { var d = N.days(t); return d != null && BS.isOpen(t) && d <= 3; }

  /* A tender as a simple card: what, where, value, closing date, why it matches, and Nudge's line. */
  S.card = function (t, opts) {
    opts = opts || {};
    if (!unlocked()) return publicCard(t);
    var c = N.canBid(t), w = N.why(t, c);
    var why = c.state === 'ok' ? '<b>Why it matches:</b> ' + esc(cap(N.list(w.good.filter(notMethod)))) + '.'
      : c.state === 'no' ? '<b>Why not:</b> ' + esc(cap(N.list(w.bad))) + '.'
      : '<b>Check:</b> ' + esc(cap(N.list(w.unsure))) + '.' + (w.good.filter(notMethod).length ? ' <span class="muted">Fits: ' + esc(N.list(w.good.filter(notMethod))) + '.</span>' : '');
    return '<article class="scard ' + c.state + '"><div class="sc-top">' + badge(c.state) + (BS.isNew(t) ? '<span class="tag new">NEW</span>' : '') + (BS.ex ? '<span class="tag grey">Example</span>' : '') + '</div>' +
      '<h3><a href="' + tlink(t) + '">' + esc(t.title) + '</a></h3>' +
      '<p class="nsum">' + nmark() + '<span>' + esc(N.what(t)) + '.</span></p>' +
      '<dl class="facts"><div><dt>Where</dt><dd>' + esc(whereText(t)) + '</dd></div><div><dt>Value</dt><dd>' + esc(valueText(t)) + '</dd></div><div><dt>Closes</dt><dd' + (urgent(t) ? ' class="urgent"' : '') + '>' + esc(closes(t)) + '</dd></div></dl>' +
      '<p class="why">' + why + '</p>' +
      '<div class="sc-act"><a class="btn y" href="' + tlink(t) + '">Open<span class="sr"> ' + esc(t.title) + '</span></a>' + saveBtn(t) + '</div></article>';
  };
  /* Without an account: the published facts only (no fit check, which needs the visitor's trade and area). */
  function publicCard(t) {
    return '<article class="scard plain"><div class="sc-top">' + (BS.isNew(t) ? '<span class="tag new">NEW</span>' : '') + '</div>' +
      '<h3><a href="' + tlink(t) + '">' + esc(t.title) + '</a></h3>' +
      '<p class="nsum">' + nmark() + '<span>' + esc(N.what(t)) + '.</span></p>' +
      '<dl class="facts"><div><dt>Where</dt><dd>' + esc(whereText(t)) + '</dd></div><div><dt>Value</dt><dd>' + esc(valueText(t)) + '</dd></div><div><dt>Closes</dt><dd' + (urgent(t) ? ' class="urgent"' : '') + '>' + esc(closes(t)) + '</dd></div></dl>' +
      '<div class="sc-act"><a class="btn y" href="' + tlink(t) + '">Open<span class="sr"> ' + esc(t.title) + '</span></a>' + saveBtn(t) + '</div></article>';
  }
  function notMethod(x) { return !/^(Anyone can bid|Shortlist first|Framework call-off|Single supplier|Procedure not published)$/.test(x); }
  function cap(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }

  // ── pages ──
  var ROUTES = [];
  function route(re, def) { ROUTES.push({ re: re, def: def }); }
  function parse() {
    var raw = (location.hash || '#/').slice(1) || '/', q = {}, i = raw.indexOf('?');
    if (i >= 0) { raw.slice(i + 1).split('&').forEach(function (kv) { if (!kv) return; var p = kv.split('='); q[decodeURIComponent(p[0])] = decodeURIComponent((p[1] || '').replace(/\+/g, ' ')); }); raw = raw.slice(0, i); }
    return { path: raw, query: q };
  }
  S.go = function (path) { location.hash = '#' + path; };

  // HOME
  route(/^\/$/, { tab: 'home', title: 'Home', view: function () {
    var h = new Date().getHours();
    var hello = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
    if (!unlocked()) {
      var n = openList().length;
      return '<h1 class="s-h1 hello">' + hello + '</h1>' + promises(true) +
        '<section class="brief" id="briefing" aria-labelledby="bh"><div class="bhead">' + nmark() + '<div><h2 id="bh">Nudge</h2><span class="tiny muted">Worked out from today\u2019s notices</span></div></div>' +
        '<p class="bline" id="opencount">There ' + (n === 1 ? 'is 1 open tender' : 'are ' + n + ' open tenders') + ' in Bidly today.</p>' +
        '<a class="btn a big block" href="#/find">Search them</a>' + lockHtml('briefing', '#/') + '</section>' +
        '<p class="center"><a class="link y" href="?example=1#/">See an example first</a></p>' +
        (BS.usedBonus ? BS.usedBonus() : '');
    }
    var p = BS.prefs(), b = N.briefing(all(), p, BS.saved());
    var html = '<h1 class="s-h1 hello">' + hello + '</h1>' +
      (BS.hasProfile(p) ? '<p class="profile">' + esc(BS.profileLine(p)) + ' <a class="link y" href="#/start?s=1">Change</a></p>' : '') +
      promises(true) + briefingCard(b);
    var rest = b.matches.filter(function (x) { return !b.pick || x.t.id !== b.pick.t.id; }).slice(0, 4);
    if (!b.noProfile) {
      html += '<h2 class="s-h2">Today\u2019s matched work</h2>';
      html += rest.length ? rest.map(function (x) { return S.card(x.t); }).join('') : '<p class="empty small">' + (b.pick ? 'Nothing else fits today. ' : 'Nothing open fits your work today. ') + '<a class="link y" href="#/find">Look through all work</a></p>';
      if (b.matches.length > rest.length + (b.pick ? 1 : 0)) html += '<a class="btn line-y big block more" href="#/find">See all ' + b.matches.length + ' matches</a>';
    }
    html += signinCard();
    html += BS.usedBonus ? BS.usedBonus() : '';
    return html;
  } });
  function promises(tiles) {
    return '<section class="promises' + (tiles ? ' ptiles' : '') + '" aria-label="What Bidly does for you">' +
      '<a class="prom" href="#/find"><span class="pi">' + I('search') + '</span><span class="pt"><b>Find the right work</b><span>Public jobs that fit your trade and area</span></span></a>' +
      '<a class="prom" href="' + FULL + '#/awards"><span class="pi">' + I('trophy') + '</span><span class="pt"><b>See who won similar jobs</b><span>Past winners and what they were paid</span></span></a>' +
      '<a class="prom" href="#/bids"><span class="pi">' + I('clipboard') + '</span><span class="pt"><b>Price and prepare your bid</b><span>Checklists, reminders and an estimator</span></span></a></section>';
  }
  function briefingCard(b) {
    var when = BS.ex ? 'Example briefing' : 'Worked out from today\u2019s notices' + (BS.data.meta && BS.data.meta.updated ? ' (data of ' + BS.date(BS.data.meta.updated, true) + ')' : '');
    var html = '<section class="brief" id="briefing" aria-labelledby="bh"><div class="bhead">' + nmark() + '<div><h2 id="bh">Nudge\u2019s briefing</h2><span class="tiny muted">' + esc(when) + '</span></div></div>' +
      b.lines.map(function (l) { return '<p class="bline">' + esc(l) + '</p>'; }).join('');
    if (b.noProfile) html += '<a class="btn a big block" href="#/start?s=1">Tell Nudge what you do</a>';
    if (b.pick) {
      var t = b.pick.t, why = b.pick.why;
      html += '<div class="bpick"><p class="plabel">Here is the one I would look at first, and why</p>' + badge(b.pick.c.state) +
        '<h3><a href="' + tlink(t) + '">' + esc(t.title) + '</a></h3><p class="small muted">' + esc(t.buyer) + ' \u00b7 ' + esc(valueText(t)) + ' \u00b7 closes ' + esc(closes(t)) + '</p>' +
        (why.because.length ? '<p class="pwhy">Because ' + esc(N.list(why.because)) + '.</p>' : '') +
        (why.check.length ? '<p class="pcheck">Check first: ' + esc(N.list(why.check)) + '.</p>' : '') +
        '<div class="row2"><a class="btn a big" href="' + tlink(t) + '">Open it</a><a class="btn line-a big" href="#/find">All matches</a></div></div>';
    }
    return html + '</section>';
  }
  function signinCard() {
    if (BS.ex || !(BS.auth && BS.auth.ready()) || BS.auth.signedIn()) return '';
    return '<section class="scard plain signin"><h2 class="s-h3">Keep your work on every device</h2><p class="small muted">Sign in and your trades, saved bids and settings follow you.</p>' +
      '<button class="btn block big gbtn" type="button" data-google>' + GOOGLE_G + '<span>Continue with Google</span></button><a class="link y center-link" href="#/signin">Use my email instead</a></section>';
  }

  // FIND WORK
  route(/^\/find$/, { tab: 'find', title: 'Find work', view: function (ctx) {
    var q = ctx.query, open = unlocked(), p = open ? BS.prefs() : { trades: [], areas: [], min: '', max: '', home: '', reach: '' }, ask = (q.ask || '').trim(), parsed = ask ? N.parseAsk(ask, BS.data.meta) : null;
    var useAsk = parsed && N.isSearch(parsed), words = ask && !useAsk ? ask : '';
    if (useAsk && parsed.f.mine && !open) { parsed.unknown.push('\u201cmy area\u201d and \u201cmy trades\u201d need a free account'); parsed.f.mine = false; }
    var mineT = q.t != null ? q.t === '1' : (!ask && p.trades.length > 0), mineA = q.a != null ? q.a === '1' : (!ask && p.areas.length > 0), soon = q.s === '1';
    if (!open) { mineT = false; mineA = false; }
    var f = useAsk ? Object.assign({}, parsed.f) : { trades: [], regions: [], q: words.toLowerCase() };
    if (mineT && p.trades.length) f.trades = p.trades.slice();
    if (mineA && p.areas.length) f.regions = p.areas.slice();
    if (soon) f.days = 14;
    var found = N.filter(all(), f, p), far = '9999';
    var rows = open ? N.rank(found, p) : found.sort(function (a, b) { return (a.deadline || far).localeCompare(b.deadline || far); }).map(function (t) { return { t: t }; });
    var lim = Math.max(20, +q.n || 20);
    var qs = function (o) { var x = Object.assign({ ask: ask, t: mineT ? '1' : '0', a: mineA ? '1' : '0', s: soon ? '1' : '0' }, o); return '#/find?' + Object.keys(x).filter(function (k) { return x[k] !== ''; }).map(function (k) { return k + '=' + encodeURIComponent(x[k]); }).join('&'); };
    var chip = function (on, label, link, dis) { return '<a class="schip' + (dis ? ' off' : '') + '" role="button" aria-pressed="' + on + '" href="' + link + '">' + (on ? I('check', 'ico-s') : '') + esc(label) + '</a>'; };
    var lockChip = function (label) { return '<button type="button" class="schip locked" data-lock="mine">' + I('user', 'ico-s') + esc(label) + '</button>'; };
    var html = '<h1 class="s-h1">Find work</h1>' +
      '<form class="sfind" role="search" id="sfind"><label class="sr" for="fq">Search for work</label><div class="search">' + I('search') + '<input class="field big" id="fq" name="ask" type="search" maxlength="200" autocomplete="off" placeholder="Try: roofing under 150k in Scotland" value="' + esc(ask) + '"></div><button class="btn y big" type="submit">Search</button></form>' +
      '<div class="schips" aria-label="Filters">' + (open ? chip(mineT, 'My trades', qs({ t: mineT ? '0' : '1' }), !p.trades.length) + chip(mineA, 'My area', qs({ a: mineA ? '0' : '1' }), !p.areas.length) : lockChip('My trades') + lockChip('My area')) + chip(soon, 'Closing in 2 weeks', qs({ s: soon ? '0' : '1' })) + (ask || soon ? '<a class="schip clear" href="#/find?t=0&a=0">Clear</a>' : '') + '</div>';
    if (parsed) {
      var bits = N.readAs(parsed);
      html += '<div class="readas" id="readas">' + nmark() + '<div><p><b>' + (useAsk ? 'Nudge read this as:' : 'Nudge searched the words:') + '</b> ' + esc(useAsk ? bits.join(' \u00b7 ') : '\u201c' + ask + '\u201d') + '</p>' +
        parsed.notes.map(function (n) { return '<p class="tiny muted">' + esc(n) + '</p>'; }).join('') +
        (parsed.unknown.length ? '<p class="tiny muted">Not used: ' + esc(parsed.unknown.join('; ')) + '.</p>' : '') +
        (!useAsk ? '<p class="tiny muted">' + N.SMARTER + ': for now Nudge turns trades, places, sizes and dates into filters, and searches any other words in the notice text.</p>' : '') +
        ((mineT || mineA) && useAsk ? '<p class="tiny muted">Your own trades or area are also applied. Tap them above to turn them off.</p>' : '') + '</div></div>';
    }
    if (!open && !ask) html += '<p class="small muted">Searching is free without an account. <a class="link y" href="#/signup?next=' + encodeURIComponent('#/find') + '">Sign up free</a> and Nudge puts the work that fits you first.</p>';
    else if (!p.trades.length && !p.areas.length && !ask) html += '<p class="small muted">Tip: <a class="link y" href="#/start?s=1">tell Nudge your trade and area</a> to see what fits first.</p>';
    html += '<p class="count" id="count" role="status">' + N.plural(rows.length, 'open tender') + (rows.length > 1 ? (open ? ', best fit first' : ', closing soonest first') : '') + '</p>';
    html += rows.length ? rows.slice(0, lim).map(function (x) { return S.card(x.t); }).join('') : '<div class="empty"><b>Nothing open matches.</b><br>Try fewer words, or turn off a filter.</div>';
    if (rows.length > lim) html += '<a class="btn line-y big block more" href="' + qs({ n: lim + 20 }) + '">Show more</a>';
    return html;
  }, mount: function (el) {
    el.querySelector('#sfind').addEventListener('submit', function (e) { e.preventDefault(); var v = el.querySelector('#fq').value.trim(); S.go('/find' + (v ? '?ask=' + encodeURIComponent(v) : '')); });
  } });

  // TENDER
  route(/^\/t\/(.+)$/, { tab: 'find', title: 'Tender', view: function (ctx) {
    var t = S.byId(decodeURIComponent(ctx.params[0]));
    if (!t) return '<a class="back" href="#/find">' + I('chevl') + '<span>Find work</span></a><div class="empty"><b>This tender is not in Bidly\u2019s data any more.</b><br>It may have closed or been withdrawn.</div>';
    var open = unlocked(), c = N.canBid(t), rec = open ? BS.saved()[t.id] : null, rem = open ? N.reminders()[t.id] : null;
    var html = '<a class="back" href="#/find" data-back>' + I('chevl') + '<span>Back</span></a>' +
      '<div class="sc-top">' + (BS.isNew(t) ? '<span class="tag new">NEW</span>' : '') + (BS.ex ? '<span class="tag grey">Example</span>' : '') + '</div>' +
      '<h1 class="t-title">' + esc(t.title) + '</h1><p class="muted">' + esc(t.buyer || 'Buyer not published') + '</p>' +
      '<dl class="facts big"><div><dt>Where</dt><dd>' + esc(whereText(t)) + '</dd></div><div><dt>Value</dt><dd>' + esc(t.value ? BS.money(t.value) : 'Not published') + '</dd></div><div><dt>Closes</dt><dd' + (urgent(t) ? ' class="urgent"' : '') + '>' + esc(t.deadline ? BS.dateTime(t.deadline) : 'Not published') + '</dd></div></dl>';
    // Nudge card
    html += '<section class="ncard" aria-labelledby="nsay"><div class="bhead">' + nmark() + '<h2 id="nsay">Nudge says</h2></div><p class="nline" id="nsummary">' + esc(N.summary(t)) + '</p>' +
      '<h3 class="s-h3">Can I bid?</h3>' + (open ? '<div id="canbid">' + badge(c.state, true) + '<ul class="crows">' + c.rows.map(function (r) {
        return '<li class="' + r.s + '"><span class="ci">' + I(r.s === 'ok' ? 'check' : r.s === 'no' ? 'x' : 'info') + '</span><span><b>' + esc(r.k) + ':</b> ' + esc(r.why) + '</span></li>'; }).join('') + '</ul>' +
      '<p class="small muted">' + esc(c.compared) + '</p><p class="small muted" id="unknown">' + esc(c.unknownText) + '</p></div>' +
      '<p class="next" id="nextstep"><b>Next step:</b> ' + esc(N.nextStep(t, c, rec)) + '</p>' : lockHtml('canbid')) + '</section>';
    // helpers
    html += '<div class="helpers" role="group" aria-label="Nudge helpers">' +
      '<button type="button" class="hbtn" data-panel="explain" aria-expanded="false" aria-controls="p-explain">' + I('doclines') + '<span>Explain requirements</span></button>' +
      '<button type="button" class="hbtn" data-panel="check" aria-expanded="false" aria-controls="p-check">' + I('clipboard') + '<span>Bid checklist</span></button>' +
      (open ? '<button type="button" class="hbtn" data-panel="remind" aria-expanded="false" aria-controls="p-remind">' + I('bell') + '<span>' + (rem ? 'Reminder set' : 'Set reminder') + '</span></button>'
        : '<button type="button" class="hbtn" data-lock="remind">' + I('bell') + '<span>Set reminder</span></button>') +
      '<button type="button" class="hbtn" data-panel="won" aria-expanded="false" aria-controls="p-won">' + I('trophy') + '<span>Who won similar jobs</span></button></div>' +
      '<section class="panel" id="p-explain" hidden>' + explainPanel(t) + '</section>' +
      '<section class="panel" id="p-check" hidden>' + checkPanel(t) + '</section>' +
      '<section class="panel" id="p-remind" hidden>' + remindPanel(t) + '</section>' +
      '<section class="panel" id="p-won" hidden><p class="small muted">Loading published awards\u2026</p></section>';
    html += '<div class="row2 tacts">' + saveBtn(t, true) + (t.url ? '<a class="btn big" href="' + esc(t.url) + '" target="_blank" rel="noopener">' + I('ext') + 'Official notice</a>' : '') + '</div>' +
      '<p class="center"><a class="link small" href="' + FULL + '#/tender/' + encodeURIComponent(t.id) + '">Open in full Bidly</a></p>';
    return html;
  }, mount: function (el, ctx) {
    var t = S.byId(decodeURIComponent(ctx.params[0])); if (!t) return;
    el.querySelectorAll('[data-panel]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = 'p-' + b.getAttribute('data-panel'), pn = el.querySelector('#' + id), open = pn.hidden;
        el.querySelectorAll('.panel').forEach(function (x) { x.hidden = true; }); el.querySelectorAll('[data-panel]').forEach(function (x) { x.setAttribute('aria-expanded', 'false'); });
        pn.hidden = !open; b.setAttribute('aria-expanded', String(open));
        if (open && id === 'p-won') wonPanel(t, pn);
        if (open && id === 'p-explain') S.aiInto(pn.querySelector('.aibox'), 'explain', t.id, '');
        if (open && id === 'p-check') S.aiInto(pn.querySelector('.aibox'), 'checklist', t.id, '');
        if (open) pn.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      });
    });
    el.addEventListener('change', function (e) {
      var cb = e.target.closest('input[data-check]'); if (!cb) return;
      var all2 = BS.get('simple-check', {}) || {}, done = all2[t.id] || [], k = cb.getAttribute('data-check'), i = done.indexOf(k);
      if (cb.checked && i < 0) done.push(k); if (!cb.checked && i >= 0) done.splice(i, 1);
      all2[t.id] = done; BS.set('simple-check', all2);
      var n = el.querySelector('#checkn'); if (n) n.textContent = done.length + ' of ' + el.querySelectorAll('input[data-check]').length + ' done';
    });
    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-remind]');
      if (b) {
        if (BS.ex) { BS.toast('Example: nothing is saved. Use real data to keep it.'); return; }
        var days = +b.getAttribute('data-remind'); N.setReminder(t, days);
        if (!isSaved(t.id)) { BS.toggleSaved(t.id); var sb = el.querySelector('.tacts .ssave'); if (sb) sb.outerHTML = saveBtn(t, true); }
        el.querySelector('#p-remind').innerHTML = remindPanel(t); el.querySelector('[data-panel=remind] span').textContent = 'Reminder set';
        BS.toast('Reminder saved on this phone'); return;
      }
      if (e.target.closest('[data-ics]')) { var r = N.reminders()[t.id]; BS.download('bidly-' + String(t.id).replace(/[^a-z0-9]+/gi, '-').slice(-40) + '.ics', R.ics([t], r ? r.days : 2), 'text/calendar'); return; }
      if (e.target.closest('[data-unremind]')) { N.clearReminder(t.id); el.querySelector('#p-remind').innerHTML = remindPanel(t); el.querySelector('[data-panel=remind] span').textContent = 'Set reminder'; BS.toast('Reminder removed'); }
    });
  } });
  function explainPanel(t) {
    var x = N.explain(t);
    return '<h3 class="s-h3">What the notice asks for</h3><dl class="exp">' + x.items.map(function (i) { return '<div><dt>' + esc(i.k) + '</dt><dd>' + esc(i.text) + '</dd></div>'; }).join('') + '</dl>' +
      (x.missing ? '<p class="warnline" id="notext">' + esc(x.missing) + '</p>' : x.flags.length ? '<h4 class="s-h4">Mentioned in the notice text</h4><ul class="flags">' + x.flags.map(function (f) { return '<li><b>' + esc(cap(f.what)) + '.</b> <q>' + esc(f.quote) + '</q></li>'; }).join('') + '</ul>' : '<p class="small">The notice text names no certificates, insurance or questionnaires. The tender pack may still ask for them.</p>') +
      '<p class="small muted">' + esc(x.never) + '</p><div class="aibox" aria-live="polite"></div>';
  }
  // ── Nudge's note (AI), only where the router allows it: never instead of the plain-code answer ──
  var AI_SRC = { explain: 'Written by AI from the notice text. It can be wrong. The dates, value and buyer above come from the notice data, not from this note.',
    checklist: 'Suggested wording written by AI from the notice. The checklist above is Bidly\u2019s, filled from the notice data.',
    understand: 'Written by AI from your words and Bidly\u2019s notices. It can be wrong: check anything important in the notice.' };
  S.aiHtml = function (r, kind, retryAttr) {
    if (r.state === 'ok') return '<div class="ainote" role="note"><p class="ailabel">' + nmark() + '<b>' + esc(BS.ai.LABEL) + '</b>' + (r.cached ? '<span class="tiny muted"> \u00b7 saved answer</span>' : '') + '</p><p class="aitext">' + esc(r.text) + '</p><p class="tiny muted">' + esc(AI_SRC[kind] || AI_SRC.understand) + '</p></div>';
    if (r.state === 'busy') return '<div class="aibusy" role="status"><p><b>' + esc(BS.ai.BUSY) + '.</b> The answer above comes from Bidly\u2019s data and stays as it is.</p><button type="button" class="btn line-a" ' + retryAttr + '>' + I('refresh') + '<span>Retry</span></button></div>';
    if (r.state === 'not-allowed') return smarter('Nudge\u2019s written notes are being tested with a few accounts first.');
    return '';
  };
  /* Fills a box with Nudge's note for one tender ('explain' or 'checklist'). Shows nothing extra while AI is off. */
  S.aiInto = function (box, kind, tid, text) {
    if (!box || !BS.ai) return Promise.resolve();
    var retry = 'data-ai-retry="' + esc(kind) + '" data-ai-tid="' + esc(tid || '') + '"';
    return BS.ai.status().then(function (st) {
      if (st === 'on' && !box.innerHTML) box.innerHTML = '<p class="small muted aiwait">' + nmark() + 'Nudge is writing a note\u2026</p>';
      return N.nudgeAI(kind, tid, { text: text });
    }).then(function (r) { box.innerHTML = S.aiHtml(r, kind, retry); box.setAttribute('data-ai-state', r.state); return r; });
  };
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-ai-retry]'); if (!b) return;
    var box = b.closest('.aibox'); if (!box) return;
    box.innerHTML = ''; S.aiInto(box, b.getAttribute('data-ai-retry'), b.getAttribute('data-ai-tid') || null, '');
  });
  function checkPanel(t) {
    var items = N.checklist(t), done = (BS.get('simple-check', {}) || {})[t.id] || [];
    return '<h3 class="s-h3">Bid checklist</h3><p class="small muted" id="checkn">' + done.filter(function (d) { return items.some(function (i) { return i.id === d; }); }).length + ' of ' + items.length + ' done</p><ul class="checklist">' + items.map(function (i) {
      return '<li><label><input type="checkbox" data-check="' + i.id + '"' + (done.indexOf(i.id) >= 0 ? ' checked' : '') + '><span>' + esc(i.text) + (i.link ? ' <a class="link y" href="' + i.link + '">' + esc(i.linkText) + '</a>' : '') + '</span></label></li>'; }).join('') + '</ul><p class="tiny muted">Ticks are kept on this phone.</p><div class="aibox" aria-live="polite"></div>';
  }
  function remindPanel(t) {
    if (!t.deadline) return '<p>No closing date is published, so I cannot set a reminder.</p>';
    if (!BS.isOpen(t)) return '<p>It has closed, so there is nothing to remind you of.</p>';
    var r = N.reminders()[t.id], d = N.days(t);
    var opts = [1, 3, 7].filter(function (n) { return n < d; });
    var html = '<h3 class="s-h3">Remind me before it closes</h3>';
    if (r) html += '<p class="okline" id="remset">' + I('check', 'ico-s') + ' Reminder set for ' + esc(BS.date(N.remindAt(t, r.days))) + ', ' + N.plural(r.days, 'day') + ' before it closes. Nudge will show it on Home.</p>';
    html += opts.length ? '<div class="rbtns">' + opts.map(function (n) { return '<button type="button" class="btn big' + (r && r.days === n ? ' y' : '') + '" data-remind="' + n + '">' + N.plural(n, 'day') + ' before</button>'; }).join('') + '</div>' : '<p class="small">It closes ' + N.daysText(d) + ', too soon for a reminder. Add it to your calendar instead.</p>';
    html += '<p class="small muted">Bidly does not send reminder emails or texts yet. The reminder is kept on this phone and shown on Home. For an alert on your phone, add it to your calendar:</p>' +
      '<button type="button" class="btn line-y big block" data-ics>' + I('cal') + 'Add to my calendar</button>' + (r ? '<button type="button" class="link center-link" data-unremind>Remove the reminder</button>' : '');
    return html;
  }
  function wonPanel(t, pn) {
    if (BS.ex) { pn.innerHTML = '<p class="small">Example mode has no award notices. Use real data to see who won similar jobs.</p>'; return; }
    BS.need(['awards']).then(function () {
      var named = (t.regions || []).filter(function (r) { return r !== 'UK-wide'; });
      var list = (BS.data.awards || []).filter(function (a) {
        if (a.overseas || !t.trades.length) return false;
        if (!(a.trades || []).some(function (x) { return t.trades.indexOf(x) >= 0; })) return false;
        return !named.length || named.some(function (r) { return BS.inRegion(a, r); });
      }).slice(0, 5);
      pn.innerHTML = '<h3 class="s-h3">Who won similar jobs</h3><p class="small muted">Published awards for ' + esc(N.list(t.trades.map(BS.shortTrade))) + (named.length ? ' in ' + esc(named.join(', ')) : '') + ', newest first.</p>' +
        (list.length ? '<ul class="won">' + list.map(function (a) { return '<li><a href="' + FULL + '#/award/' + encodeURIComponent(a.id) + '"><b>' + esc(a.suppliers && a.suppliers[0] || 'Winner not named') + '</b><span>' + esc(a.title) + '</span><span class="small muted">' + esc(a.value ? (a.framework ? 'Ceiling ' : '') + BS.awardMoney(a, true) : 'Value not published') + ' \u00b7 ' + esc(BS.awardDate(a, true)) + '</span></a></li>'; }).join('') + '</ul>'
          : '<p>No published award for the same trade and region in Bidly\u2019s data.</p>') +
        '<p class="tiny muted">Counted from published award notices. Many contracts are never published.</p>';
    }).catch(function () { pn.innerHTML = '<p>The award notices could not load. Check your connection.</p>'; });
  }

  // MY BIDS
  route(/^\/bids$/, { tab: 'bids', title: 'My bids', view: function () {
    if (!unlocked()) return '<h1 class="s-h1">My bids</h1>' + lockHtml('bids', '#/bids');
    var s = BS.saved(), ids = Object.keys(s).filter(function (id) { return !s[id].archived; }), rem = N.reminders();
    var rows = ids.map(function (id) { return { id: id, t: S.byId(id), m: s[id] }; }).sort(function (a, b) { return ((a.t && a.t.deadline) || '9999').localeCompare((b.t && b.t.deadline) || '9999'); });
    var html = '<h1 class="s-h1">My bids</h1>';
    if (!rows.length) return html + '<div class="empty"><b>Nothing saved yet.</b><br>Tap Save on any job and it shows here with its deadline and your next step.</div><a class="btn y big block more" href="#/find">Find work</a>';
    html += '<p class="count">' + N.plural(rows.length, 'saved tender') + ', soonest deadline first</p>';
    rows.forEach(function (x) {
      if (!x.t) { html += '<article class="scard plain"><h3>A tender no longer in Bidly\u2019s data</h3><p class="small muted">It has probably closed.</p><button class="btn" type="button" data-save-id="' + esc(x.id) + '">Remove</button></article>'; return; }
      var t = x.t, c = N.canBid(t), r = rem[t.id];
      html += '<article class="scard bid ' + c.state + '"><div class="sc-top">' + badge(c.state) + '</div><h3><a href="' + tlink(t) + '">' + esc(t.title) + '</a></h3>' +
        '<p class="deadline' + (urgent(t) ? ' urgent' : '') + '">' + I('clock', 'ico-s') + ' ' + esc(t.deadline ? (BS.isOpen(t) ? 'Closes ' : '') + closes(t) : 'Closing date not published') + '</p>' +
        '<p class="next"><b>Next step:</b> ' + esc(N.nextStep(t, c, x.m)) + '</p>' +
        (r ? '<p class="small muted">' + I('bell', 'ico-s') + ' Reminder on ' + esc(BS.date(N.remindAt(t, r.days), true)) + '</p>' : '') +
        '<label class="fsel"><span>Where I am with it</span><select data-status="' + esc(t.id) + '">' + BS.options(BS.BID_STATUS, x.m.status || '') + '</select></label>' +
        '<div class="sc-act"><a class="btn y" href="' + tlink(t) + '">Open</a><button class="btn" type="button" data-save-id="' + esc(t.id) + '" aria-pressed="true">Remove</button></div></article>';
    });
    html += '<p class="center small"><a class="link" href="' + FULL + '#/bids">Archive, shortlist and export in full Bidly</a></p>';
    return html;
  }, mount: function (el) {
    if (!unlocked()) return;
    el.addEventListener('change', function (e) {
      var sel = e.target.closest('select[data-status]'); if (!sel) return;
      var s = BS.saved(), id = sel.getAttribute('data-status'); if (!s[id]) return;
      s[id].status = sel.value; BS.set('saved', s); BS.toast('Saved: ' + BS.statusName(sel.value)); S.redraw();
    });
  } });

  // NUDGE (chat)
  var CHAT = 'bs:simple-chat';
  function chat() { try { return JSON.parse(sessionStorage.getItem(CHAT) || '[]'); } catch (e) { return []; } }
  function keepChat(c) { try { sessionStorage.setItem(CHAT, JSON.stringify(c.slice(-30))); } catch (e) { /* nothing kept */ } }
  var EXAMPLES = ['Roofing under 150k in Scotland', 'What closes this week?', 'How many open tenders?', 'Remind me 3 days before my bids close', 'Who wins most roofing work in Scotland?', '20% of £45,000'];
  route(/^\/nudge$/, { tab: 'nudge', title: 'Nudge', fab: false, view: function (ctx) {
    if (!unlocked()) return '<h1 class="s-h1">Nudge</h1>' + lockHtml('nudge', '#/nudge') + (ctx.query.q ? '<p class="small muted">You asked: \u201c' + esc(ctx.query.q) + '\u201d. Sign up and ask again.</p>' : '');
    var b = N.briefing(all(), BS.prefs(), BS.saved());
    var first = '<div class="msg nudge">' + nmark() + '<div class="bubble"><p>' + b.lines.map(esc).join(' ') + '</p>' + (b.pick ? '<p>First pick: <a class="link y" href="' + tlink(b.pick.t) + '">' + esc(b.pick.t.title) + '</a>.</p>' : '') + '<p class="tiny muted">Ask me for work in plain words, a count, a reminder or a sum. I work these out in plain code from Bidly\u2019s data.</p></div></div>';
    return '<h1 class="s-h1">Nudge</h1><div class="chat" id="chat" aria-live="polite">' + first + chat().map(msgHtml).join('') + '</div>' +
      '<div class="sugg" aria-label="Things to ask">' + EXAMPLES.map(function (x) { return '<button type="button" class="schip" data-ask="' + esc(x) + '">' + esc(x) + '</button>'; }).join('') + '</div>' +
      '<form class="askbar" id="askbar"><label class="sr" for="askin">Ask Nudge</label><input class="field big" id="askin" type="text" maxlength="200" autocomplete="off" placeholder="Ask Nudge in plain words"><button class="btn a big" type="submit" aria-label="Send">' + I('send') + '</button></form>';
  }, mount: function (el, ctx) {
    if (!unlocked()) return;
    var form = el.querySelector('#askbar');
    form.addEventListener('submit', function (e) { e.preventDefault(); var v = el.querySelector('#askin').value.trim(); if (!v) return; el.querySelector('#askin').value = ''; S.converse(v); });
    el.querySelector('.sugg').addEventListener('click', function (e) { var b = e.target.closest('[data-ask]'); if (b) S.converse(b.getAttribute('data-ask')); });
    if (ctx.query.q) { history.replaceState(null, '', location.pathname + location.search + '#/nudge'); S.converse(ctx.query.q); }
    else { var c = el.querySelector('#chat'); if (chat().length) c.lastElementChild.scrollIntoView({ block: 'end' }); }
  } });
  function msgHtml(m, i) { return m.who === 'me' ? '<div class="msg me"><div class="bubble">' + esc(m.text) + '</div></div>' : '<div class="msg nudge" data-msg="' + i + '">' + nmark() + '<div class="bubble">' + m.html + '</div></div>'; }
  function mapHref(h) {
    if (/^#\/tender\//.test(h)) return '#/t/' + h.slice(9);
    if (/^#\//.test(h) && !/^#\/(find|bids)/.test(h)) return FULL + h;
    return h;
  }
  /* One question in the Nudge chat, answered in plain code (and, only where the router allows, a note from the AI). */
  S.converse = function (text) {
    var c = chat(); c.push({ who: 'me', text: text }); keepChat(c); S.redraw();
    return S.answer(text).then(function (html) { var c2 = chat(); c2.push({ who: 'nudge', html: html, q: text }); keepChat(c2); S.redraw(); var ch = document.getElementById('chat'); if (ch && ch.lastElementChild) ch.lastElementChild.scrollIntoView({ block: 'end' }); });
  };
  /* Retry after "Nudge is busy": the same question again, in the same place in the chat. */
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-chat-retry]'); if (!b) return;
    var m = b.closest('[data-msg]'), i = m ? +m.getAttribute('data-msg') : -1, c = chat();
    if (!c[i] || !c[i].q) return;
    b.disabled = true;
    S.answer(c[i].q).then(function (html) { var c2 = chat(); if (c2[i]) { c2[i].html = html; keepChat(c2); } S.redraw(); });
  });
  S.answer = function (text) {
    var route = N.route(text, BS.data.meta), p = route.parsed;
    if (route.route === 'search') {
      var rows = N.rank(N.filter(all(), p.f), BS.prefs());
      return Promise.resolve('<p><b>' + N.plural(rows.length, 'open tender') + ' found.</b> Read as: ' + esc(N.readAs(p).join(' \u00b7 ')) + '.</p>' +
        p.notes.map(function (n) { return '<p class="tiny muted">' + esc(n) + '</p>'; }).join('') + (p.unknown.length ? '<p class="tiny muted">Not used: ' + esc(p.unknown.join('; ')) + '.</p>' : '') +
        (rows.length ? '<ul class="alist">' + rows.slice(0, 3).map(function (x) { return '<li><a href="' + tlink(x.t) + '">' + esc(x.t.title) + '</a><span class="tiny muted">' + esc(valueText(x.t)) + ' \u00b7 closes ' + esc(closes(x.t)) + '</span></li>'; }).join('') + '</ul>' : '') +
        '<a class="btn a block" href="#/find?ask=' + encodeURIComponent(text) + '">Show ' + (rows.length > 3 ? 'all ' + rows.length : 'them') + ' in Find work</a>');
    }
    return R.answer(text.replace(/\bsmall jobs?\b/gi, 'jobs under £50k')).then(function (A) {
      if (route.route === 'ai' || A.route === 'worker') {
        var plain = '<p>I can\u2019t answer that in plain code yet: ' + esc((A.why || '').replace(/the AI assistant/g, 'an AI helper')) + '</p><p class="small">Things I can do now: find work (\u201croofing under 150k in Scotland\u201d), count, remind you before deadlines, and do sums.</p>';
        return N.nudgeAI('understand', null, { text: text }).then(function (ai) {
          return plain + S.aiHtml(ai, 'understand', 'data-chat-retry');
        });
      }
      var h = '<p><b>' + esc(A.headline || '') + '</b></p>';
      if (A.read && A.read.length) h += '<p class="tiny muted">Read as: ' + esc(A.read.join(' \u00b7 ')) + '</p>';
      if (A.items && A.items.length) h += '<ul class="alist">' + A.items.slice(0, 5).map(function (i) { return '<li><a href="' + esc(mapHref(i.href)) + '">' + esc(i.title) + '</a><span class="tiny muted">' + esc(i.sub) + (i.right ? ' \u00b7 ' + esc(i.right) : '') + '</span></li>'; }).join('') + '</ul>';
      (A.notes || []).forEach(function (n) { h += '<p class="tiny muted">' + esc(n) + '</p>'; });
      if (A.unknown && A.unknown.length) h += '<p class="tiny muted">Not used: ' + esc(A.unknown.join('; ')) + '.</p>';
      if (A.examples) h += '<p class="small">Try: ' + A.examples.map(function (x) { return '\u201c' + esc(x) + '\u201d'; }).join(', ') + '</p>';
      if (A.ics && A.ics.tenders.length) { S.lastIcs = A.ics; h += '<button type="button" class="btn line-y block" data-chat-ics>' + I('cal') + 'Add these to my calendar</button>'; }
      if (A.find) h += '<a class="btn line-a block" href="#/find?ask=' + encodeURIComponent(text) + '">Show in Find work</a>';
      return h;
    });
  };
  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-chat-ics]')) {
      var ics = S.lastIcs; if (!ics) { BS.toast('Ask again to make the calendar file'); return; }
      BS.download('bidly-deadlines.ics', R.ics(ics.tenders, ics.daysBefore), 'text/calendar');
    }
  });

  // MORE
  var TOOLS = [
    ['barchart', 'Intelligence', 'Who wins, who buys, typical prices', '#/intel'], ['trophy', 'Past awards', 'Every published award, with winners', '#/awards'],
    ['building', 'Companies', 'Firms that win public work', '#/companies'], ['bank', 'Buyers', 'Councils, NHS, schools and housing', '#/buyers'],
    ['people', 'Labour rates', 'Typical pay by trade', '#/costs/labour'], ['coins', 'Materials prices', 'Official price trends', '#/costs'],
    ['calc', 'Estimator', 'Price a job line by line', '#/costs/estimate'], ['map', 'Map', 'Open work by region', '#/find/map'],
    ['star', 'Plans and pricing', 'What is free', '#/pricing'], ['user', 'Account settings', 'Email, sign out, delete', '#/account'], ['more', 'All tools', 'Everything in full Bidly', '#/more']
  ];
  route(/^\/more$/, { tab: 'more', title: 'More', view: function () {
    var inn = signedIn(), email = BS.auth && BS.auth.email ? BS.auth.email() : BS.get('email', '');
    var row = function (icon, label, sub, h, ext, id) { return '<a class="mrow" href="' + h + '"' + (id ? ' id="' + id + '"' : '') + (ext ? ' target="_blank" rel="noopener"' : '') + '><span class="pi">' + I(icon) + '</span><span class="pt"><b>' + esc(label) + '</b>' + (sub ? '<span>' + esc(sub) + '</span>' : '') + '</span>' + I('chev', 'chev') + '</a>'; };
    return '<h1 class="s-h1">More</h1>' +
      '<h2 class="s-h2">You</h2><div class="mlist">' +
      (inn ? row('user', 'Account', email ? 'Signed in as ' + email : 'Signed in', '#/account', false, 'toaccount') + row('gear', 'My trade, area and job size', BS.hasProfile() ? BS.profileLine() : 'Not set yet', '#/start?s=1') +
          '<button type="button" class="mrow" id="signout"><span class="pi">' + I('logout') + '</span><span class="pt"><b>Sign out</b></span></button>'
        : row('user', 'Sign up free', 'Save tenders, reminders and Nudge\u2019s picks', '#/signup', false, 'tosignup') + row('logout', 'Sign in', 'I already have an account', '#/signin', false, 'tosignin')) + '</div>' +
      '<h2 class="s-h2">Full Bidly tools</h2><p class="small muted">These open in the full app.</p><div class="mlist">' + TOOLS.map(function (x) { return row(x[0], x[1], x[2], FULL + x[3]); }).join('') + '</div>' +
      '<h2 class="s-h2">Used equipment</h2>' + (BS.usedBonus ? BS.usedBonus() : '') +
      '<div class="mlist">' + (BS.ex ? row('refresh', 'Back to real data', 'Leave the example', '?example=0#/') : row('layers', 'See an example', 'Tap through with made-up tenders', '?example=1#/')) +
      row('help', 'Help', '', FULL + '#/help') + row('shield', 'Privacy', '', FULL + '#/privacy') + row('doclines', 'Terms', '', FULL + '#/terms') + '</div>' +
      '<a class="btn y big block more" href="' + FULL + '#/" id="tofull">Switch to full Bidly</a>';
  }, mount: function (el) {
    var so = el.querySelector('#signout');
    if (so) so.addEventListener('click', function () { BS.auth.signOut().then(function () { BS.toast('Signed out'); S.redraw(); }); });
  } });

  // ACCOUNT (More > Account): who is signed in, sign out, delete the account
  route(/^\/account$/, { tab: 'more', title: 'Account', view: function () {
    if (!signedIn()) return '<a class="back" href="#/more">' + I('chevl') + '<span>More</span></a><h1 class="s-h1">Account</h1>' + lockHtml('account', '#/account');
    var email = BS.auth.email();
    return '<a class="back" href="#/more">' + I('chevl') + '<span>More</span></a><h1 class="s-h1">Account</h1>' +
      '<div class="mlist"><div class="mrow static"><span class="pi">' + I('user') + '</span><span class="pt"><b>Signed in</b><span id="acc-email">' + esc(email) + '</span></span></div>' +
      '<a class="mrow" href="#/start?s=1"><span class="pi">' + I('gear') + '</span><span class="pt"><b>My trade, area and job size</b><span>' + esc(BS.hasProfile() ? BS.profileLine() : 'Not set yet') + '</span></span>' + I('chev', 'chev') + '</a>' +
      '<button type="button" class="mrow" id="signout"><span class="pi">' + I('logout') + '</span><span class="pt"><b>Sign out</b><span>Your account stays. Sign in again any time.</span></span></button></div>' +
      '<p class="small muted" id="aiuse"></p>' +
      '<h2 class="s-h2">Delete my account</h2><p class="small">This deletes your Bidly account and everything kept in it (trades, saved bids, settings), and clears this phone. It cannot be undone.</p>' +
      '<button type="button" class="btn big block danger" id="delacc">' + I('x') + '<span>Delete my account</span></button><p class="err" id="delerr" role="alert"></p>';
  }, mount: function (el) {
    if (!signedIn()) return;
    el.querySelector('#signout').addEventListener('click', function () { BS.auth.signOut().then(function () { BS.toast('Signed out'); S.go('/more'); }); });
    if (BS.ai) BS.ai.status().then(function (st) {
      if (st !== 'on') return;
      var u = BS.ai.usageToday(), x = el.querySelector('#aiuse');
      if (x) x.textContent = 'Nudge\u2019s notes on this phone today: ' + u.sent + ' asked, ' + u.cached + ' from saved answers, ' + (u.busy + u.timeout) + ' busy.';
    });
    var armed = false, btn = el.querySelector('#delacc');
    btn.addEventListener('click', function () {
      if (!armed) { armed = true; btn.querySelector('span').textContent = 'Tap again to delete it for good'; btn.classList.add('armed'); return; }
      btn.disabled = true;
      BS.auth.deleteAccount().then(function () {
        Object.keys(localStorage).forEach(function (k) { if (k.indexOf('bs:') === 0) localStorage.removeItem(k); });
        if (BS.ai) BS.ai.clearCache();
        BS.toast('Your account is deleted'); S.go('/welcome');
      }, function () { el.querySelector('#delerr').textContent = 'Could not delete the account just now. Nothing was removed. Try again.'; btn.disabled = false; armed = false; btn.querySelector('span').textContent = 'Delete my account'; btn.classList.remove('armed'); });
    });
  } });

  // SIGN UP and SIGN IN
  function authTop(back) { return '<a class="back" href="' + back + '">' + I('chevl') + '<span>Back</span></a>'; }
  var LEGAL = '<p class="small muted legal">By signing up you agree to Bidly\u2019s <a class="link y" href="' + FULL + '#/terms">Terms</a>. Read how we use your data in our <a class="link y" href="' + FULL + '#/privacy">Privacy</a> page.</p>';
  function noAuth(title) { return '<h1 class="w-h1">' + title + '</h1><div class="empty"><b>Accounts are not available just now.</b><br>You can still search open tenders.</div><a class="btn y big block" href="#/find">Find work</a>'; }
  /* After signing up or in: set-up first if Nudge does not know the trade yet, then back to where they were. */
  S.afterSignIn = function () {
    if (!BS.hasProfile()) { S.go('/start?s=1'); return; }
    var pl = BS.auth.takePlace(); location.hash = pl || '#/';
  };
  function emailOk(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v); }
  route(/^\/signup$/, { bare: true, title: 'Sign up', view: function () {
    if (!(BS.auth && BS.auth.ready())) return '<section class="auth">' + noAuth('Sign up') + '</section>';
    if (signedIn()) return '<section class="auth"><h1 class="w-h1">You are signed in</h1><p>' + esc(BS.auth.email()) + '</p><a class="btn y big block" href="#/">Go to Home</a></section>';
    return '<section class="auth">' + authTop('#/welcome') + '<h1 class="w-h1">Sign up free</h1><p class="lead">Save tenders, get Nudge\u2019s picks for your trade and set reminders. <span class="freepill">Free</span></p>' +
      '<button class="btn block big gbtn" type="button" data-google>' + GOOGLE_G + '<span>Sign up with Google</span></button>' +
      '<div class="or"><i></i><span>or with your email</span><i></i></div>' +
      '<form id="upf" novalidate><label class="flabel" for="em">Your email</label><input class="field big" id="em" type="email" autocomplete="email" inputmode="email" placeholder="you@example.co.uk">' +
      '<label class="flabel" for="pw">Choose a password</label><input class="field big" id="pw" type="password" autocomplete="new-password" minlength="8" placeholder="At least 8 characters">' +
      '<p class="err" id="err" role="alert"></p><button class="btn y big block" type="submit" id="upgo">Sign up</button></form>' + LEGAL +
      '<p class="center">Already have an account? <a class="link y" href="#/signin">Sign in</a></p></section>';
  }, mount: function (el, ctx) {
    if (BS.auth && BS.auth.rememberPlace) BS.auth.rememberPlace(ctx.query.next || '#/');
    var f = el.querySelector('#upf'); if (!f) return;
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = el.querySelector('#em').value.trim(), pw = el.querySelector('#pw').value, err = el.querySelector('#err'), go = el.querySelector('#upgo');
      if (!emailOk(v)) { err.textContent = 'Enter a valid email address.'; return; }
      if (pw.length < 8) { err.textContent = 'Choose a password of at least 8 characters.'; return; }
      err.textContent = ''; go.disabled = true;
      BS.auth.signUpPassword(v, pw).then(function (r) {
        go.disabled = false;
        if (!r.ok) { err.textContent = r.error; return; }
        if (r.state === 'confirm') { BS.set('email', v); f.outerHTML = '<div class="okline" id="sent">' + I('mailcheck', 'ico-s') + '<span>Nearly there. Open the link we emailed to ' + esc(v) + ' to confirm it, and you will come back here signed in. Look in junk if it is not there.</span></div>'; return; }
        BS.toast('Welcome to Bidly'); S.afterSignIn();
      });
    });
  } });
  route(/^\/signin$/, { bare: true, title: 'Sign in', view: function () {
    if (!(BS.auth && BS.auth.ready())) return '<section class="auth">' + noAuth('Sign in') + '</section>';
    if (signedIn()) return '<section class="auth"><h1 class="w-h1">You are signed in</h1><p>' + esc(BS.auth.email()) + '</p><a class="btn y big block" href="#/">Go to Home</a></section>';
    return '<section class="auth">' + authTop('#/welcome') + '<h1 class="w-h1">Sign in</h1><p class="lead">Welcome back. Your trades, saved bids and settings are in your account.</p>' +
      '<button class="btn block big gbtn" type="button" data-google>' + GOOGLE_G + '<span>Continue with Google</span></button>' +
      '<div class="or"><i></i><span>or with your email</span><i></i></div>' +
      '<form id="inf" novalidate><label class="flabel" for="em">Your email</label><input class="field big" id="em" type="email" autocomplete="email" inputmode="email" placeholder="you@example.co.uk" value="' + esc(BS.get('email', '')) + '">' +
      '<label class="flabel" for="pw">Password</label><input class="field big" id="pw" type="password" autocomplete="current-password" placeholder="Your password">' +
      '<p class="err" id="err" role="alert"></p><button class="btn y big block" type="submit" id="ingo">Sign in</button>' +
      '<button class="link center-link" type="button" id="maillink">Forgot your password? Email me a sign-in link</button></form>' +
      '<p class="center">New to Bidly? <a class="link y" href="#/signup">Sign up free</a></p></section>';
  }, mount: function (el, ctx) {
    if (BS.auth && BS.auth.rememberPlace && ctx.query.next) BS.auth.rememberPlace(ctx.query.next);
    var f = el.querySelector('#inf'); if (!f) return;
    var err = el.querySelector('#err');
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = el.querySelector('#em').value.trim(), pw = el.querySelector('#pw').value, go = el.querySelector('#ingo');
      if (!emailOk(v)) { err.textContent = 'Enter a valid email address.'; return; }
      if (!pw) { err.textContent = 'Enter your password, or get a sign-in link by email below.'; return; }
      err.textContent = ''; go.disabled = true;
      BS.auth.signInPassword(v, pw).then(function (r) {
        go.disabled = false;
        if (!r.ok) { err.textContent = r.error; return; }
        BS.toast('Signed in as ' + v); S.afterSignIn();
      });
    });
    el.querySelector('#maillink').addEventListener('click', function () {
      var v = el.querySelector('#em').value.trim();
      if (!emailOk(v)) { err.textContent = 'Enter your email above first.'; return; }
      err.textContent = '';
      BS.auth.sendLink(v).then(function (r) {
        if (!r.ok) { err.textContent = r.error || 'That did not work. Try again.'; return; }
        BS.set('email', v); BS.set('seen', true);
        f.outerHTML = '<div class="okline" id="sent">' + I('mailcheck', 'ico-s') + '<span>Check your inbox for the sign-in link. Look in junk if it is not there.</span></div>';
      });
    });
  } });

  // WELCOME (first visit)
  route(/^\/welcome$/, { bare: true, title: 'Welcome', view: function () {
    var ready = BS.auth && BS.auth.ready();
    return '<section class="welcome"><div class="wlogo">' + LOGO + '<b>Bidly</b></div><h1 class="w-h1">Public building work that fits you</h1>' +
      '<p class="lead">Nudge, your assistant in Bidly, picks the jobs worth your time.</p>' + promises() +
      (ready ? '<a class="btn y big block" href="#/signup" id="getstarted">Get started free</a>' +
        '<button class="btn block big gbtn" type="button" data-google>' + GOOGLE_G + '<span>Continue with Google</span></button>' : '') +
      '<a class="btn line-a big block" href="#/find" id="justsearch">Search without an account</a>' +
      '<p class="center"><a class="link y" href="?example=1#/">See an example first</a></p>' +
      (ready ? '<p class="center small">Already have an account? <a class="link y" href="#/signin" id="wsignin">Sign in</a></p>' : '') + '</section>';
  }, mount: function (el) {
    if (BS.auth && BS.auth.rememberPlace) BS.auth.rememberPlace('#/');
    el.querySelector('#justsearch').addEventListener('click', function () { BS.set('seen', true); });
  } });

  // ONBOARDING: three short steps
  route(/^\/start$/, { bare: true, title: 'Set up', view: function (ctx) {
    if (!unlocked()) return '<section class="start">' + lockHtml('start', '#/start?s=1') + '<a class="link center-link" href="#/">Not now</a></section>';
    var p = BS.prefs(), step = Math.min(3, Math.max(1, +(ctx.query.s || 1) || 1)), body;
    var dots = '<p class="steps" aria-label="Step ' + step + ' of 3"><span class="sdots">' + [1, 2, 3].map(function (n) { return '<i' + (n <= step ? ' class="on"' : '') + '></i>'; }).join('') + '</span>Step ' + step + ' of 3</p>';
    if (step === 1) body = '<h1 class="w-h1">What work do you do?</h1><p class="lead">Pick up to 3.</p><div class="pickg" id="trades">' +
      BS.data.meta.trades.map(function (t) { var on = p.trades.indexOf(t[0]) >= 0; return '<button type="button" data-t="' + t[0] + '" aria-pressed="' + on + '">' + esc(BS.shortTrade(t[0])) + '</button>'; }).join('') + '</div>';
    else if (step === 2) body = '<h1 class="w-h1">Where do you work?</h1><p class="lead">Your home region.</p><div class="pickg one" id="areas">' +
      [['', 'Anywhere in the UK']].concat(BS.data.meta.regions.map(function (r) { return [r, r]; })).map(function (r) { var on = p.reach === 'uk' ? r[0] === '' : p.home === r[0] && !!r[0]; return '<button type="button" data-a="' + esc(r[0]) + '" aria-pressed="' + on + '">' + esc(r[1]) + '</button>'; }).join('') + '</div>' +
      '<label class="cbig"><input type="checkbox" id="near"' + (p.reach === 'near' ? ' checked' : '') + '><span>Also show the regions next to mine</span></label>';
    else body = '<h1 class="w-h1">What size of job suits you?</h1><p class="lead">The contract value you usually go for.</p><div class="pickg one" id="sizes">' +
      BS.SIZES.map(function (z) { var cur = (p.min || p.max) ? (p.min || '0') + '-' + (p.max || '') : (BS.get('setup', false) ? '' : null); return '<button type="button" data-size="' + z[0] + '" aria-pressed="' + (cur === z[0]) + '">' + esc(z[1]) + '</button>'; }).join('') + '</div>';
    return '<section class="start">' + dots + body + '<div class="stbtns">' + (step < 3 ? '<button class="btn y big block" id="next" type="button">Next</button>' : '<button class="btn y big block" id="go" type="button">Show my work</button>') +
      (step > 1 ? '<a class="btn big block" href="#/start?s=' + (step - 1) + '">Back</a>' : '') + '<a class="link center-link" href="#/" id="skip">Skip for now</a></div>' +
      '<p class="center small muted">Kept on this phone' + (BS.auth && BS.auth.signedIn() ? ' and in your account' : '') + '. Change it any time in More.</p></section>';
  }, mount: function (el, ctx) {
    if (!unlocked()) return;
    var step = Math.min(3, Math.max(1, +(ctx.query.s || 1) || 1)), p = BS.prefs(), picked = p.trades.slice(), area = p.reach === 'uk' ? '' : p.home, size = null;
    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-t]');
      if (b) { var t = b.getAttribute('data-t'), i = picked.indexOf(t); if (i >= 0) picked.splice(i, 1); else if (picked.length >= 3) { BS.toast('Up to 3. Tap one to remove it.'); return; } else picked.push(t); b.setAttribute('aria-pressed', picked.indexOf(t) >= 0); return; }
      b = e.target.closest('[data-a]');
      if (b) { area = b.getAttribute('data-a'); el.querySelectorAll('[data-a]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); return; }
      b = e.target.closest('[data-size]');
      if (b) { size = b.getAttribute('data-size'); el.querySelectorAll('[data-size]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); }
    });
    function save() {
      if (BS.ex) return;
      var q = BS.prefs();
      if (step === 1) q.trades = picked;
      if (step === 2) { q.home = area || ''; q.reach = !area ? 'uk' : el.querySelector('#near').checked ? 'near' : 'region'; q.areas = BS.areasFor(q.home, q.reach); }
      if (step === 3 && size != null) { var z = size.split('-'); q.min = size && z[0] !== '0' ? z[0] : ''; q.max = size ? (z[1] || '') : ''; }
      BS.savePrefs(q);
    }
    var next = el.querySelector('#next'), go = el.querySelector('#go');
    if (next) next.addEventListener('click', function () { save(); S.go('/start?s=' + (step + 1)); });
    var place = function () { var pl = BS.auth && BS.auth.takePlace ? BS.auth.takePlace() : ''; return pl || '#/'; };
    if (go) go.addEventListener('click', function () { save(); BS.set('seen', true); BS.set('setup', true); if (!BS.ex) BS.toast('Saved. Nudge now picks work for you.'); location.hash = place(); });
    el.querySelector('#skip').addEventListener('click', function (e) { e.preventDefault(); BS.set('seen', true); BS.set('setup', true); location.hash = place(); });
  } });

  // ── the frame ──
  var TABS = [['home', '/', 'Home', 'home'], ['find', '/find', 'Find work', 'search'], ['bids', '/bids', 'My bids', 'clipboard'], ['nudge', '/nudge', 'Nudge', 'chat'], ['more', '/more', 'More', 'more']];
  function nav(active) {
    return '<nav class="nav5 s-nav" aria-label="Main">' + TABS.map(function (t) { return '<a href="#' + t[1] + '"' + (t[0] === active ? ' aria-current="page"' : '') + '><span class="in">' + I(t[3]) + '<span>' + t[2] + '</span></span></a>'; }).join('') + '</nav>';
  }
  function header(def) {
    return '<header class="top s-top"><a class="brand" href="#/" aria-label="Bidly home">' + LOGO + '<span>Bidly</span></a>' +
      (def.bare ? '' : '<div class="tools"><a class="icon-btn" href="#/more" aria-label="Account and more">' + I('user') + '</a></div>') + '</header>';
  }
  function exBanner() { return BS.ex ? '<div class="exbar" role="note">' + I('info', 'ico-s') + '<span><b>Example:</b> made-up tenders, nothing is saved.</span><a class="link y" href="?example=0#/">Use real data</a></div>' : ''; }
  var FAB = '<div class="askdock"><button type="button" class="askfab" id="askfab" aria-haspopup="dialog" aria-controls="asksheet">' + I('chat') + '<span>Ask Nudge</span></button></div>';
  function sheet() {
    if (document.getElementById('asksheet')) return;
    var d = document.createElement('div');
    d.id = 'asksheet'; d.className = 'nsheet'; d.hidden = true; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'askh');
    d.innerHTML = '<div class="nsheet-bg" data-close></div><div class="nsheet-in"><div class="bhead">' + nmark() + '<h2 id="askh">Ask Nudge</h2><button type="button" class="icon-btn sclose" data-close aria-label="Close">' + I('x') + '</button></div>' +
      '<form id="askform"><label class="sr" for="askq">What are you looking for?</label><input class="field big" id="askq" type="text" maxlength="200" autocomplete="off" placeholder="e.g. roofing under 150k in Scotland"><button class="btn a big block" type="submit">Ask</button></form>' +
      '<div id="askout" aria-live="polite"></div><p class="tiny muted">Searches, counts, reminders and sums are worked out in plain code from Bidly\u2019s data.</p><div class="sugg">' + EXAMPLES.slice(0, 4).map(function (x) { return '<button type="button" class="schip" data-q="' + esc(x) + '">' + esc(x) + '</button>'; }).join('') + '</div></div>';
    document.body.appendChild(d);
    d.addEventListener('click', function (e) { if (e.target.closest('[data-close]')) S.closeAsk(); var b = e.target.closest('[data-q]'); if (b) S.ask(b.getAttribute('data-q')); });
    d.querySelector('#askform').addEventListener('submit', function (e) { e.preventDefault(); var v = d.querySelector('#askq').value.trim(); if (v) S.ask(v); });
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape') S.closeAsk(); });
  }
  S.openAsk = function () { sheet(); var d = document.getElementById('asksheet'); d.hidden = false; document.body.classList.add('nsheet-open'); setTimeout(function () { d.querySelector('#askq').focus(); }, 30); };
  S.closeAsk = function () { var d = document.getElementById('asksheet'); if (d) { d.hidden = true; d.querySelector('#askq').value = ''; d.querySelector('#askout').innerHTML = ''; } document.body.classList.remove('nsheet-open'); var f = document.getElementById('askfab'); if (f) f.focus(); };
  /* Ask Nudge from anywhere: a search goes to Find work with the filters set; anything else is answered in the Nudge tab. */
  S.ask = function (text) {
    var r = N.route(text, BS.data.meta);
    if (r.route === 'search') { S.closeAsk(); S.go('/find?ask=' + encodeURIComponent(text)); return; }
    if (unlocked()) { S.closeAsk(); S.go('/nudge?q=' + encodeURIComponent(text)); return; }
    /* Not signed in: a simple count is answered here; anything more needs a free account. */
    var out = document.getElementById('askout');
    if (N.isSimpleCount(r)) {
      R.answer(text).then(function (A) { out.innerHTML = '<div class="msg nudge">' + nmark() + '<div class="bubble"><p><b>' + esc(A.headline || '') + '</b></p>' + (A.read && A.read.length ? '<p class="tiny muted">Read as: ' + esc(A.read.join(' \u00b7 ')) + '</p>' : '') + '</div></div>'; });
      return;
    }
    out.innerHTML = lockHtml('ask', '#/nudge?q=' + encodeURIComponent(text));
    out.querySelectorAll('[data-lock-go]').forEach(function (a) { a.addEventListener('click', function () { S.closeAsk(); }); });
  };

  // ── drawing ──
  function render() {
    readExample();
    var loc = parse(), hit = null, m;
    if (loc.path === '/join') { location.replace('#/signin'); return; }   // account.js sends a failed sign-in link here
    for (var i = 0; i < ROUTES.length; i++) if ((m = ROUTES[i].re.exec(loc.path))) { hit = ROUTES[i]; break; }
    if (!hit) { S.go('/'); return; }
    var def = hit.def, ctx = { params: m.slice(1), query: loc.query, path: loc.path }, mine = ++token;
    var ls = document.getElementById('locksheet'); if (ls && !ls.hidden && !S.keep) S.closeLock();   // a new screen closes the lock sheet
    S.load().then(function () {
      if (mine !== token) return;
      var body = def.view(ctx);
      document.title = (def.title ? def.title + ' \u00b7 ' : '') + 'Bidly';
      document.body.className = 'simple' + (def.bare ? ' bare' : ' has-nav') + (BS.ex ? ' ex' : '');
      app.innerHTML = header(def) + exBanner() + '<main id="main" class="s-main' + (def.bare ? ' bare' : '') + '">' + body + '</main>' + (def.bare ? '' : (def.fab === false ? '' : FAB) + nav(def.tab));
      var main = app.querySelector('main');
      if (def.mount) def.mount(main, ctx);
      if (!S.keep) window.scrollTo(0, 0); S.keep = false;
    }).catch(function (e) {
      app.innerHTML = header({}) + '<main class="s-main"><div class="empty"><b>Bidly could not load.</b><br>' + esc(e.message) + '<br><br><button class="btn y big" type="button" onclick="location.reload()">Try again</button></div></main>';
    });
  }
  S.redraw = function () { S.keep = true; var y = window.scrollY; render(); setTimeout(function () { window.scrollTo(0, y); }, 0); };
  /* One tender, one card: several notices of the same tender collapse to the latest (see N.dedupe). */
  function dedupeTenders() { var d = N.dedupe(BS.data.tenders || []); S.aliases = d.aliases; BS.data.tenders = d; }
  var loaded = null;
  S.load = function () {
    if (loaded) return loaded;
    if (BS.ex) {
      loaded = BS.load('meta').catch(function () { BS.data.meta = EX.meta; }).then(function () {
        BS.data.tenders = EX.tenders.map(function (t) { return BS.markAbroad(Object.assign({}, t)); });
        BS.data.latestPublished = BS.data.tenders.reduce(function (mx, t) { return t.published > mx ? t.published : mx; }, '');
      }).then(dedupeTenders);
    } else loaded = BS.need(['meta', 'tenders']).then(dedupeTenders);
    loaded.catch(function () { loaded = null; });
    return loaded;
  };

  function shared(e) {
    var b = e.target.closest('[data-save-id]');
    if (b) {
      e.preventDefault();
      if (BS.ex) { BS.toast('Example: nothing is saved. Use real data to keep it.'); return; }
      if (!signedIn()) { S.lock('save'); return; }
      var on = BS.toggleSaved(b.getAttribute('data-save-id'));
      BS.toast(on ? 'Saved to My bids' : 'Removed from My bids'); S.redraw(); return;
    }
    if (e.target.closest('[data-google]')) { BS.set('seen', true); if (!(BS.auth && BS.auth.google())) BS.toast('Google sign-in is not available just now. Use your email instead.'); return; }
    if (e.target.closest('#askfab')) { S.openAsk(); return; }
    var lk = e.target.closest('button[data-lock]'); if (lk) { S.lock(lk.getAttribute('data-lock')); return; }
    if (e.target.closest('[data-back]') && history.length > 1) { e.preventDefault(); history.back(); }
  }

  S.start = function () {
    app = document.getElementById('app');
    readExample();
    document.addEventListener('click', shared);
    window.addEventListener('hashchange', function () { if (/^#\/?(access_token|error)/.test(location.hash)) return; render(); });
    var cfg = function (u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); };
    var back = /access_token=/.test(location.hash || '');   // coming back from Google or an emailed link
    cfg('../config.json?v=7').catch(function () { return cfg('config.json?v=7'); }).catch(function () { return {}; }).then(function (c) {
      BS.config = c || {};
      if (BS.ai) BS.ai.configure(BS.config);
      return BS.auth ? BS.auth.boot() : null;
    }).then(function () {
      var h = location.hash || '';
      if (back && signedIn()) {
        if (!BS.hasProfile()) location.replace('#/start?s=1');            // new account: the 3 set-up steps first
        else location.replace(BS.auth.takePlace ? BS.auth.takePlace() || '#/' : '#/');   // back to the same place
      } else if ((!h || h === '#/' || h === '#') && !BS.ex && !BS.get('seen', false) && !signedIn()) location.replace('#/welcome');
      render();
      if (BS.note) { BS.toast(BS.note); BS.note = ''; }
    });
  };
})();
