/* Bidly UI: the pieces several screens share. BS.ui (U in the screens):
   - who may see what: signedIn, unlocked (signed in, or example mode), and the sign-up locks with their reasons;
   - a tender as a card, its badge, closing date, place and value;
   - the Ask Nudge sheet (from the docked strip on every screen) and the sign-up sheet;
   - Nudge's note from the AI client, shown under the plain-code answer only where the reader allows it. */
(function () {
  'use strict';
  var BS = window.BS, N = BS.nudge, R = BS.reader, esc = BS.esc;
  var U = BS.ui = {};

  // ── small pieces ──
  function all() { return BS.data.tenders || []; }
  function openList() { return all().filter(function (t) { return BS.isOpen(t) && !t.overseas; }); }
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
  var LOCKS = {
    save: ['Sign up free to save this tender', 'Saved tenders go to My bids with their deadline and your next step, on every device.'],
    bids: ['Sign up free to keep track of your bids', 'Save tenders, note where you are with each one and see the soonest deadline first.'],
    nudge: ['Sign up free to talk to Nudge', 'Ask anything, get work picked for your trade and area, and deadline reminders.'],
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
  U.lock = function (why) {
    var d = document.getElementById('locksheet');
    if (!d) {
      d = document.createElement('div'); d.id = 'locksheet'; d.className = 'nsheet'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'lockh');
      document.body.appendChild(d);
      d.addEventListener('click', function (e) { if (e.target.closest('[data-close]') || e.target.closest('[data-lock-go]')) U.closeLock(); });
      d.addEventListener('keydown', function (e) { if (e.key === 'Escape') U.closeLock(); });
    }
    d.innerHTML = '<div class="nsheet-bg" data-close></div><div class="nsheet-in lsheet"><div class="bhead end"><button type="button" class="icon-btn sclose" data-close aria-label="Close">' + I('x') + '</button></div>' + lockHtml(why, here(), true) + '</div>';
    d.hidden = false; document.body.classList.add('nsheet-open');
    setTimeout(function () { var b = d.querySelector('[data-lock-go]'); if (b) b.focus(); }, 30);
  };
  U.closeLock = function () { var d = document.getElementById('locksheet'); if (d) d.hidden = true; document.body.classList.remove('nsheet-open'); };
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
  U.card = function (t, opts) {
    opts = opts || {};
    if (!unlocked()) return publicCard(t, opts);
    var c = N.canBid(t), w = N.why(t, c), hd = cardHead(t);
    var why = c.state === 'ok' ? '<b>Why it matches:</b> ' + esc(cap(N.list(w.good.filter(notMethod)))) + '.'
      : c.state === 'no' ? '<b>Why not:</b> ' + esc(cap(N.list(w.bad))) + '.'
      : '<b>Check:</b> ' + esc(cap(N.list(w.unsure))) + '.' + (w.good.filter(notMethod).length ? ' <span class="muted">Fits: ' + esc(N.list(w.good.filter(notMethod))) + '.</span>' : '');
    return '<article class="scard ' + c.state + (opts.light ? ' lt' : '') + '"><div class="sc-top">' + badge(c.state) + (BS.isNew(t) ? '<span class="tag new">NEW</span>' : '') + (BS.ex ? '<span class="tag grey">Example</span>' : '') + '</div>' +
      '<h3><a href="' + tlink(t) + '" title="' + esc(t.title) + '">' + esc(hd.name) + '</a></h3>' +
      '<p class="nsum">' + nmark() + '<span>' + esc(dot(hd.sum)) + '</span></p>' +
      '<dl class="facts"><div><dt>Where</dt><dd>' + esc(whereText(t)) + '</dd></div><div><dt>Value</dt><dd>' + esc(valueText(t)) + '</dd></div><div><dt>Closes</dt><dd' + (urgent(t) ? ' class="urgent"' : '') + '>' + esc(closes(t)) + '</dd></div></dl>' + (opts.note || '') +
      '<p class="why">' + why + '</p>' +
      '<div class="sc-act"><a class="btn y" href="' + tlink(t) + '">Open<span class="sr"> ' + esc(hd.name) + '</span></a>' + saveBtn(t) + '</div></article>';
  };
  /* Without an account: the published facts only (no fit check, which needs the visitor's trade and area). */
  function publicCard(t, opts) {
    var hd = cardHead(t); opts = opts || {};
    return '<article class="scard plain' + (opts.light ? ' lt' : '') + '"><div class="sc-top">' + (BS.isNew(t) ? '<span class="tag new">NEW</span>' : '') + '</div>' +
      '<h3><a href="' + tlink(t) + '" title="' + esc(t.title) + '">' + esc(hd.name) + '</a></h3>' +
      '<p class="nsum">' + nmark() + '<span>' + esc(dot(hd.sum)) + '</span></p>' +
      '<dl class="facts"><div><dt>Where</dt><dd>' + esc(whereText(t)) + '</dd></div><div><dt>Value</dt><dd>' + esc(valueText(t)) + '</dd></div><div><dt>Closes</dt><dd' + (urgent(t) ? ' class="urgent"' : '') + '>' + esc(closes(t)) + '</dd></div></dl>' +
      '<div class="sc-act"><a class="btn y" href="' + tlink(t) + '">Open<span class="sr"> ' + esc(hd.name) + '</span></a>' + saveBtn(t) + '</div></article>';
  }
  /* Card heading and one-line summary: the notice's name (never a sentence), then the buyer and trade. */
  function cardHead(t) {
    var cn = N.cardName(t);
    return { name: cn.name || cn.buyer, sum: cn.notStated ? 'Trade not stated' : N.what(t) };
  }
  function dot(x) { return /[.\u2026]$/.test(x) ? x : x + '.'; }
  function notMethod(x) { return !/^(Anyone can bid|Shortlist first|Framework call-off|Single supplier|Procedure not published)$/.test(x); }
  function cap(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }


  // ── Nudge's note (AI), only where the router allows it: never instead of the plain-code answer ──
  var AI_SRC = { explain: 'Written by AI from the notice text. It can be wrong. The dates, value and buyer above come from the notice data, not from this note.',
    checklist: 'Suggested wording written by AI from the notice. The checklist above is Bidly\u2019s, filled from the notice data.',
    understand: 'Written by AI from your words and Bidly\u2019s notices. It can be wrong: check anything important in the notice.' };
  U.aiHtml = function (r, kind, retryAttr) {
    if (r.state === 'ok') return '<div class="ainote" role="note"><p class="ailabel">' + nmark() + '<b>' + esc(BS.ai.LABEL) + '</b>' + (r.cached ? '<span class="tiny muted"> \u00b7 saved answer</span>' : '') + '</p><p class="aitext">' + esc(r.text) + '</p><p class="tiny muted">' + esc(AI_SRC[kind] || AI_SRC.understand) + '</p></div>';
    if (r.state === 'busy') return '<div class="aibusy" role="status"><p><b>' + esc(BS.ai.BUSY) + '.</b> The answer above comes from Bidly\u2019s data and stays as it is.</p><button type="button" class="btn line-a" ' + retryAttr + '>' + I('refresh') + '<span>Retry</span></button></div>';
    if (r.state === 'not-allowed') return smarter('Nudge\u2019s written notes are being tested with a few accounts first.');
    return '';
  };
  /* Fills a box with Nudge's note for one tender ('explain' or 'checklist'). Shows nothing extra while AI is off. */
  U.aiInto = function (box, kind, tid, text) {
    if (!box || !BS.ai) return Promise.resolve();
    var retry = 'data-ai-retry="' + esc(kind) + '" data-ai-tid="' + esc(tid || '') + '"';
    return BS.ai.status().then(function (st) {
      if (st === 'on' && !box.innerHTML) box.innerHTML = '<p class="small muted aiwait">' + nmark() + 'Nudge is writing a note\u2026</p>';
      return BS.ai.nudgeAI(kind, tid, { text: text });
    }).then(function (r) { box.innerHTML = U.aiHtml(r, kind, retry); box.setAttribute('data-ai-state', r.state); return r; });
  };
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-ai-retry]'); if (!b) return;
    var box = b.closest('.aibox'); if (!box) return;
    box.innerHTML = ''; U.aiInto(box, b.getAttribute('data-ai-retry'), b.getAttribute('data-ai-tid') || null, '');
  });

  /* A published award as a list item: who won, what, value, buyer and date. */
  function wonItem(a) {
    return '<li><a href="#/award/' + encodeURIComponent(a.id) + '"><b>' + esc(a.suppliers[0]) + '</b><span class="small">' + esc(N.clip(a.title || 'Award', 70)) + '</span><span class="small muted">' +
      esc(a.value ? (a.framework ? 'Ceiling ' : '') + BS.awardMoney(a, true) : 'Value not published') + ' \u00b7 ' + esc(a.buyer || 'Buyer not named') + ' \u00b7 ' + esc(BS.date(N.awardDay(a), true)) + '</span></a></li>';
  }

  // ── Ask Nudge: the sheet behind the docked strip ──
  var EXAMPLES = ['Roofing under 150k in Scotland', 'What closes this week?', 'How many open tenders?', 'Remind me 3 days before my bids close', 'Who wins most roofing work in Scotland?', '20% of £45,000'];
  function sheet() {
    if (document.getElementById('asksheet')) return;
    var d = document.createElement('div');
    d.id = 'asksheet'; d.className = 'nsheet'; d.hidden = true; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'askh');
    d.innerHTML = '<div class="nsheet-bg" data-close></div><div class="nsheet-in"><div class="bhead">' + nmark() + '<h2 id="askh">Ask Nudge</h2><button type="button" class="icon-btn sclose" data-close aria-label="Close">' + I('x') + '</button></div>' +
      '<form id="askform"><label class="sr" for="askq">What are you looking for?</label><input class="field big" id="askq" type="text" maxlength="200" autocomplete="off" placeholder="e.g. roofing under 150k in Scotland"><button class="btn a big block" type="submit">Ask</button></form>' +
      '<div id="askout" aria-live="polite"></div><p class="tiny muted">Searches, counts, reminders and sums are worked out in plain code from Bidly\u2019s data.</p><div class="sugg">' + EXAMPLES.slice(0, 4).map(function (x) { return '<button type="button" class="schip" data-q="' + esc(x) + '">' + esc(x) + '</button>'; }).join('') + '</div></div>';
    document.body.appendChild(d);
    d.addEventListener('click', function (e) { if (e.target.closest('[data-close]')) U.closeAsk(); var b = e.target.closest('[data-q]'); if (b) U.ask(b.getAttribute('data-q')); });
    d.querySelector('#askform').addEventListener('submit', function (e) { e.preventDefault(); var v = d.querySelector('#askq').value.trim(); if (v) U.ask(v); });
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape') U.closeAsk(); });
  }
  U.openAsk = function () { sheet(); var d = document.getElementById('asksheet'); d.hidden = false; document.body.classList.add('nsheet-open'); setTimeout(function () { d.querySelector('#askq').focus(); }, 30); };
  U.closeAsk = function () { var d = document.getElementById('asksheet'); if (d) { d.hidden = true; d.querySelector('#askq').value = ''; d.querySelector('#askout').innerHTML = ''; } document.body.classList.remove('nsheet-open'); var f = document.getElementById('askfab'); if (f) f.focus(); };
  /* Ask Nudge from anywhere: a search goes to Find work with the filters set; anything else is answered in the Nudge tab. */
  U.ask = function (text) {
    var r = N.route(text, BS.data.meta);
    if (r.route === 'search') { U.closeAsk(); BS.go('/find?ask=' + encodeURIComponent(text)); return; }
    if (unlocked()) { U.closeAsk(); BS.go('/nudge?q=' + encodeURIComponent(text)); return; }
    /* Not signed in: a simple count is answered here; anything more needs a free account. */
    var out = document.getElementById('askout');
    if (N.isSimpleCount(r)) {
      R.answer(text).then(function (A) { out.innerHTML = '<div class="msg nudge">' + nmark() + '<div class="bubble"><p><b>' + esc(A.headline || '') + '</b></p>' + (A.read && A.read.length ? '<p class="tiny muted">Read as: ' + esc(A.read.join(' \u00b7 ')) + '</p>' : '') + '</div></div>'; });
      return;
    }
    out.innerHTML = lockHtml('ask', '#/nudge?q=' + encodeURIComponent(text));
    out.querySelectorAll('[data-lock-go]').forEach(function (a) { a.addEventListener('click', function () { U.closeAsk(); }); });
  };

  /* Runs fn once, when the box first comes on screen. Home and the splash use it for their award tiles, so even their
     small awards-summary.json is fetched only when a visitor gets that far down, never on the first paint of a phone. */
  U.whenSeen = function (box, fn) {
    if (!('IntersectionObserver' in window)) { fn(); return; }
    var done = false, io = new IntersectionObserver(function (es) {
      if (done || !es.some(function (x) { return x.isIntersecting; })) return;
      done = true; io.disconnect(); fn();
    });
    io.observe(box);
  };

  /* A new screen closes both sheets. */
  U.closeSheets = function () { U.closeLock(); var d = document.getElementById('asksheet'); if (d && !d.hidden) U.closeAsk(); };

  U.all = all; U.openList = openList; U.tlink = tlink; U.badge = badge; U.nmark = nmark; U.saveBtn = saveBtn; U.isSaved = isSaved;
  U.signedIn = signedIn; U.unlocked = unlocked; U.lockHtml = lockHtml; U.closes = closes; U.whereText = whereText; U.valueText = valueText; U.urgent = urgent;
  U.cardHead = cardHead; U.cap = cap; U.wonItem = wonItem; U.EXAMPLES = EXAMPLES;
})();
