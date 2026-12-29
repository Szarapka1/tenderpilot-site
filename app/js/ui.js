/* Bidly UI: the pieces several screens share. BS.ui (U in the screens):
   - who may see what: signedIn, unlocked (signed in, or example mode), and the sign-up locks with their reasons;
   - a tender as a card, Nudge's verdict (batch M: one chip and one line of why, from N.verdict, on every screen),
     closing date, place and value;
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
  /* Nudge's verdict as a chip: Bid, Maybe or Skip (N.verdict). */
  function vchip(v, big) { return '<span class="vchip ' + v.v + (big ? ' big' : '') + '" data-v="' + v.v + '">' + I(v.v === 'go' ? 'check' : v.v === 'no-go' ? 'x' : 'info') + '<span class="vlabel">' + esc(v.label) + '</span></span>'; }
  /* The verdict for this visitor: with their trades, area and job size when signed in (or in example mode), on the notice
     and the awards alone when signed out. Every screen asks here, so they all show the same label and reason. */
  function verdict(t) { return N.verdictOf(t, unlocked() ? BS.prefs() : null); }
  /* The verdict at the top of a notice and of its bid brief: the chip, the framework flag, the one line of why and its basis. */
  U.verdictBlock = function (t, short) {   // short (batch R, the bid brief): the chip, the flag and the why; its basis opens on a tap there (U.verdictBasis)
    var v = verdict(t);
    return '<section class="verdict" id="verdict" aria-label="Nudge\u2019s verdict" data-verdict="' + v.v + '"><div class="vtop">' + vchip(v, true) + (v.tag ? '<span class="tag outline fwtag" id="fwtag">' + esc(v.tag) + '</span>' : '') + '</div>' +
      '<p class="vwhy" id="vwhy">' + esc(v.why) + '</p>' + (short ? '' : U.verdictBasis(t)) + '</section>';
  };
  U.verdictBasis = function (t) {
    return '<p class="tiny muted vbasis">' + esc(N.VBASIS) + (unlocked() ? '' : ' Signed in, it also checks your trade, area and job size.') + '</p>' + U.setupAsk(t);
  };
  /* Batch N: with no trades or no area set there is no Bid; under the verdict, what decides it and where to set them. */
  U.setupAsk = function (t) {
    var p = unlocked() ? BS.prefs() : null;
    if ((p && p.trades.length && (p.areas.length || p.reach === 'uk')) || (t && verdict(t).v === 'no-go')) return '';
    return '<p class="small" id="decides">' + esc(N.DECIDES) + ' <a class="link y" href="' + (p ? '#/start?s=' + (p.trades.length ? 2 : 1) + '">' + (p.trades.length ? 'Set your area' : 'Set your trades and area') : '#/signup?next=' + encodeURIComponent('#/start?s=1') + '">Sign up free and set yours') + '</a></p>';
  };
  /* Grey bars in the shape of what is coming, in place of "Loading..." words (batch M: no blank or loading-text states). */
  U.skeleton = function (n) { var h = '<div class="skel" aria-hidden="true">'; for (var i = 0; i < (n || 3); i++) h += '<span class="skl"></span>'; return h + '</div><span class="sr" role="status">Loading</span>'; };
  function nmark() { return '<span class="nmark" aria-hidden="true">' + I('chat') + '</span>'; }
  function smarter(text) { return '<p class="smarter">' + I('star', 'ico-s') + '<span><b>' + N.SMARTER + '.</b> ' + esc(text) + '</span></p>'; }
  var isSaved = BS.isSaved;
  function saveBtn(t, big) {
    var on = unlocked() && isSaved(t.id);
    return '<button type="button" class="btn ' + (on ? 'y ' : 'line-y ') + 'ssave' + (big ? ' big' : '') + '" data-save-id="' + esc(t.id) + '" aria-pressed="' + on + '">' + I(on ? 'check' : 'bookmark') + '<span>' + (on ? 'Saved' : 'Save') + '</span></button>';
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
    start: ['Sign up free so Nudge can pick work for you', 'Tell Nudge your trade, area and job size after you sign up: three short steps.'],
    mine: ['Sign up free to filter by your trade and area', 'Nudge remembers your trade, area and job size and puts the best fit first.'],
    settings: ['Sign up or sign in first', 'Your settings appear here once you are signed in.']
  };
  function here() { return location.hash && location.hash.length > 1 ? location.hash : '#/'; }
  /* Batch J: a Pro feature (BS.billing's gates: suggest, brief, follow, awards) shows the Pro gate with Upgrade instead. */
  function lockHtml(why, next, inSheet) {
    if (BS.billing.isGate(why)) return BS.billing.gateHtml(why, inSheet);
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
    if (!t.deadline) return BS.NO_CLOSING;
    var d = N.days(t);
    return BS.isOpen(t) ? BS.closesOn(t.deadline, true) + ', ' + N.daysText(d) + (t.deadline_kind === 'take_part' ? ' (to ask to take part)' : '') : 'Closed ' + BS.date(BS.lastDay(t.deadline), true);
  }
  /* The closing date in running text: "closes 08 Jan, in 18 days", or "no closing date published". */
  function closesLine(t) { return t.deadline ? 'closes ' + closes(t) : BS.NO_CLOSING.toLowerCase(); }
  function whereText(t) {
    if (t.overseas) return 'Outside the UK';
    var named = (t.regions || []).filter(function (r) { return r !== 'UK-wide'; });
    return named.length ? named.join(', ') : 'No region named';
  }
  function valueText(t) { return t.value >= 1000 ? BS.moneyShort(t.value) : 'Not published'; }   // under \u00a31,000 is a placeholder, not a price
  /* Batch M2: a framework's figure is the ceiling for all the work that may follow, not one job's value: its card and
     notice page call it "Ceiling" (as the award pages do since batch M3), and its flag gives the per-job figure the
     notice states or says it is not published. */
  U.valueLabel = function (t) { return verdict(t).framework ? 'Ceiling' : 'Value'; };
  /* Batch M2: the notice's own words a builder may not know (the procedure, the CPV code, a framework), each with a
     one-line meaning on a tap. */
  U.noticeWords = function (t) {
    var bits = [];
    if (t.method) bits.push('<span class="gw"><span class="gk">Procedure</span>' + BS.methodGloss(t.method) + '</span>');
    var lim = N.limit(t);
    if (lim) bits.unshift('<span class="gw" id="wholimit"><span class="gk">Who can bid</span>' + esc(lim.full) + '</span>');   // batch P
    else if (N.unread(t) && BS.isOpen(t)) bits.unshift('<span class="gw" id="whounread"><span class="gk">Who can bid</span>Not checked yet: Bidly has not read the whole of this notice. See the official notice.</span>');   // batch Q
    if (t.cpv) bits.push('<span class="gw"><span class="gk">Work code</span>' + BS.gloss('cpv', 'CPV ' + t.cpv) + '</span>');
    if (verdict(t).framework) bits.push('<span class="gw"><span class="gk">Kind</span>' + BS.gloss('framework', 'Framework') + '</span>');
    return bits.length ? '<div class="nwords" id="nwords" aria-label="Words in this notice">' + bits.join('') + '</div>' : '';
  };
  function urgent(t) { var d = N.days(t); return d != null && BS.isOpen(t) && d <= 3; }

  /* A tender as a card: Nudge's verdict and why (for everyone: signed out it reads the notice and the awards alone), the
     framework flag, the notice's name, what, where, value and closing date. */
  U.card = function (t, opts) {
    opts = opts || {};
    var v = verdict(t), hd = cardHead(t);
    return '<article class="scard v-' + v.v + (opts.light ? ' lt' : '') + '" data-verdict="' + v.v + '"><div class="sc-top">' + vchip(v) + '<span class="vbasis tiny">' + esc(N.BASIS) + '</span>' + (BS.isNew(t) ? '<span class="tag new">NEW</span>' : '') + (BS.ex ? '<span class="tag grey">Example</span>' : '') + '</div>' +
      '<p class="vwhy">' + esc(v.why) + '</p>' +
      '<h3><a href="' + tlink(t) + '" title="' + esc(t.title) + '">' + esc(hd.name) + '</a></h3>' + (v.tag ? '<p class="fwflag"><span class="tag outline fwtag">' + esc(v.tag) + '</span></p>' : '') +
      '<p class="nsum">' + nmark() + '<span>' + esc(dot(hd.sum)) + '</span></p>' +
      '<dl class="facts"><div><dt>Where</dt><dd>' + esc(whereText(t)) + '</dd></div><div><dt>' + (v.framework ? 'Ceiling' : 'Value') + '</dt><dd>' + esc(valueText(t)) + '</dd></div><div><dt>Closes</dt><dd' + (urgent(t) ? ' class="urgent"' : '') + '>' + esc(closes(t)) + '</dd></div></dl>' + (opts.note || '') +
      '<div class="sc-act"><a class="btn y" href="' + tlink(t) + '">Open<span class="sr"> ' + esc(hd.name) + '</span></a>' + saveBtn(t) + '</div></article>';
  };
  /* Three real, current tenders worth looking at (28 Dec 2026): one job (not a framework) with a published value in the size
     a small firm can take on, one named region, days left to bid, the notice read whole and open to any firm, and a price
     range from similar awards; a different trade each, newest first. */
  U.strong = function (index) {
    return openList().filter(function (t) {
      var d = N.days(t), c = N.cardOf(t, index);
      return !/^fixture:/i.test(t.id) && t.value >= 25000 && t.value <= 3000000 && (t.regions || []).length === 1 && t.regions[0] !== 'UK-wide' && d != null && d >= 5 &&
        c && c.tier === 'range' && c.shape !== 'framework' && !N.limit(t) && !N.unread(t) && (t.trades || []).length && U.verdict(t).v !== 'no-go';
    }).sort(function (a, b) { return (b.published || '').localeCompare(a.published || '') || (a.deadline || '9999').localeCompare(b.deadline || '9999'); });
  };
  /* The home page's tender card (28 Dec 2026): the value and days left at a glance, the verdict with its reason, and who
     won similar work for how much (filled from the tender's own bid card: published awards only, "same work" rows only). */
  U.richCard = function (t, opts) {
    opts = opts || {};
    var v = verdict(t), hd = cardHead(t), d = N.days(t);
    var left = d == null ? 'No closing date' : d <= 0 ? 'Closes today' : d === 1 ? '1 day left' : d + ' days left';
    return '<article class="scard rich v-' + v.v + (opts.light ? ' lt' : '') + '" data-verdict="' + v.v + '"' + (opts.id ? ' id="' + opts.id + '"' : '') + '><div class="sc-top">' + vchip(v) + (BS.isNew(t) ? '<span class="tag new">NEW</span>' : '') + (BS.ex ? '<span class="tag grey">Example</span>' : '') +
      '<span class="rleft' + (urgent(t) ? ' urgent' : '') + '">' + esc(left) + '</span></div>' +
      '<p class="vwhy">' + esc(v.why) + '</p>' +
      '<h3><a href="' + tlink(t) + '" title="' + esc(t.title) + '">' + esc(hd.name) + '</a></h3>' + (v.tag ? '<p class="fwflag"><span class="tag outline fwtag">' + esc(v.tag) + '</span></p>' : '') +
      '<p class="small rwho">' + esc(t.buyer || 'Buyer not published') + ' \u00b7 ' + esc(whereText(t)) + '</p>' +
      '<div class="rnums"><p class="rval">' + (t.value >= 1000 ? '<b>' + esc(valueText(t)) + '</b><span>' + (v.framework ? 'ceiling for all work' : 'buyer\u2019s estimate') + '</span>' : '<b class="none">Not published</b><span>value</span>') + '</p>' +
      (t.deadline ? '<p class="rdue"><b>' + esc(BS.date(BS.lastDay(t.deadline), true)) + '</b><span>closing date</span></p>' : '') + '</div>' +
      (opts.note || '') +
      '<div class="rsim wait" data-comps="' + esc(t.id) + '"><p class="rsimh">Who won similar work</p>' + U.skeleton(2) + '</div>' +
      '<div class="rchk" data-check="' + esc(t.id) + '"></div>' +
      (BS.isExt(t.url) ? '<p class="small rsrc"><a class="link y" href="' + BS.href(t.url) + '" target="_blank" rel="noopener">Official notice on ' + esc(N.portal(t) || 'the source site') + '</a></p>' : '') +
      '<div class="sc-act"><a class="btn y" href="' + tlink(t) + '">Open tender<span class="sr"> ' + esc(hd.name) + '</span></a>' + saveBtn(t) + '</div></article>';
  };
  /* Up to two published awards for the same kind of work, newest first, one per winner, from a tender's bid card. */
  U.similarWins = function (d) {
    var f = {}, seen = {};
    (d && d.fields || []).forEach(function (k, i) { f[k] = i; });
    return ((d && d.evidence && d.evidence.used) || []).filter(function (a) { return a[a.length - 1] === 'same work' && a[f.winner] && a[f.value] > 0; })
      .sort(function (a, b) { return String(b[f.date] || '').localeCompare(String(a[f.date] || '')); })
      .filter(function (a) { if (seen[a[f.winner]]) return false; seen[a[f.winner]] = 1; return true; }).slice(0, 2)
      .map(function (a) { return { id: a[f.id], url: a[f.url], title: a[f.title], buyer: a[f.buyer], winner: a[f.winner], value: a[f.value], date: a[f.date] }; });
  };
  U.similarHtml = function (rows) {
    return '<p class="rsimh">Who won similar work</p>' + (rows.length ? '<ul>' + rows.map(function (w) {
      return '<li><a href="#/award/' + encodeURIComponent(w.id) + '"><span class="rsw"><b>' + esc(w.winner) + '</b><b class="rsv">' + esc(BS.moneyShort(w.value)) + '</b></span><span class="small muted">' + esc(N.clip(w.title || 'Award', 60)) + (w.date ? ' \u00b7 ' + esc(BS.date(w.date, true)) : '') + (N.portal(w) ? ' \u00b7 ' + esc(N.portal(w)) : '') + '</span></a></li>';
    }).join('') + '</ul>' : '<p class="small muted">No close match with a named winner in the published awards.</p>');
  };
  /* What to look for in the tender pack: what the tender's bid card says to check, then what a notice summary rarely gives. */
  U.checkHtml = function (d) {
    var list = ((d && d.say && d.say.check) || []).map(function (x) { return N.fillStat(x, d.ledger || {}); }).filter(Boolean).slice(0, 2);
    list.push('Insurance and accreditations needed, and any site visit.');
    return '<p class="rsimh">Check in the tender pack</p><ul>' + list.map(function (x) { return '<li class="small">' + esc(x) + '</li>'; }).join('') + '</ul>';
  };
  U.fillComps = function (el) {
    [].forEach.call(el.querySelectorAll('[data-comps].wait'), function (box) {
      var t = BS.byId('tenders', box.getAttribute('data-comps'));
      U.whenSeen(box, function () {
        if (!t) return;
        U.cardFor(t).then(function (r) {
          box.classList.remove('wait');
          if (r.state === 'ok') box.innerHTML = U.similarHtml(U.similarWins(r.card)); else box.innerHTML = U.similarHtml([]);
          var chk = box.parentNode.querySelector('.rchk');
          if (chk) chk.innerHTML = U.checkHtml(r.state === 'ok' ? r.card : null);
        });
      }, U.IDLE_LOAD_MS);
    });
  };
  /* Card heading and one-line summary: the notice's name (never a sentence), then the buyer and trade. */
  function cardHead(t) {
    var cn = N.cardName(t);
    return { name: cn.name || cn.buyer, sum: cn.notStated ? 'Trade not stated' : N.what(t) };
  }
  function dot(x) { return /[.\u2026]$/.test(x) ? x : x + '.'; }
  function cap(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }


  // ── Nudge's note (AI), only where the router allows it: never instead of the plain-code answer ──
  var AI_SRC = { explain: 'Written by AI from the notice text. It can be wrong. The dates, value and buyer above come from the notice data, not from this note.',
    checklist: 'Suggested wording written by AI from the notice. The checklist above is Bidly\u2019s, filled from the notice data.',
    understand: 'Written by AI from your words and Bidly\u2019s notices. It can be wrong: check anything important in the notice.' };
  U.aiHtml = function (r, kind, retryAttr) {
    if (r.state === 'ok') return '<div class="ainote" role="note"><p class="ailabel">' + nmark() + '<b>' + esc(BS.ai.LABEL) + '</b>' + (r.cached ? '<span class="tiny muted"> \u00b7 saved answer</span>' : '') + '</p><p class="aitext">' + esc(r.text) + '</p><p class="tiny muted">' + esc(AI_SRC[kind] || AI_SRC.understand) + '</p></div>';
    if (r.state === 'busy') return '<div class="aibusy" role="status"><p><b>' + esc(BS.ai.BUSY) + '.</b> The answer above comes from Bidly\u2019s data and stays as it is.</p><button type="button" class="btn line-y" ' + retryAttr + '>' + I('refresh') + '<span>Retry</span></button></div>';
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

  // ── The price band and similar awards (the tender page and the bid brief): Pro's layer of the bid suggester's card ──
  /* The card is worked out by tools/bid_cards.py (data/bid-cards.json, then bid-cards/<f>.json for one tender):
     confidence, the ladder rung, the 80% range when there is one, the likely incumbent, a ledger of every number and the
     wording, whose numbers are {stat:id} placeholders filled here from that ledger (N.fillStat). Nothing here works out a
     price; the only sum is the visitor's own rough share of a range they type in themselves. The verdict is not here: it
     is at the top of the page (U.verdictBlock), free for everyone; this layer is Pro's (batch M). */
  var SB_CAVEAT = 'A guide to aim at, not a quote or a rule: it never stops you bidding. Winning prices only (losing bids are never published).';
  function sbHead() { return '<div class="sbhead"><span class="ovi" aria-hidden="true">' + I('coins') + '</span><h2 id="sbidh">Price band and similar awards</h2><span class="tag yellow">Guide, not a quote</span></div>'; }
  U.suggestWait = function () { return sbHead() + U.skeleton(4); };
  /* The short card (index) and the whole card (detail) for a tender; the detail is fetched once per tender. */
  U.cardFor = function (t) {
    if (BS.ex) return Promise.resolve({ state: 'example' });
    return BS.need(['bid-cards']).then(function () {
      var index = BS.data['bid-cards'], c = N.cardOf(t, index);
      if (!c) return { state: 'none', index: index };
      return BS.load(N.cardFile(c)).then(function (d) { return { state: 'ok', index: index, short: c, card: d }; }, function () { return { state: 'no-data' }; });
    }, function () { return { state: 'no-data' }; });
  };
  /* Who won the similar awards behind the card (Shane asked for the competitors): the winners among the comparables, most wins
     first. Only winners are published, never the other bidders, so this is who wins this kind of work, not who will bid.
     Batch M: the awards behind a card are single jobs only, framework tenders included (tools/bid_cards.py lists ceilings
     and term contracts apart and never uses them), so "in all" adds up what jobs paid, never a ceiling. (Values under
     £1,000, which are not contract totals, are not in the cards at all: tools/export_data.py MIN_CONTRACT_VALUE.) */
  U.competitors = function (d) {
    var ev = d.evidence || {}, f = {}, count = {};
    (d.fields || []).forEach(function (k, i) { f[k] = i; });
    var rows = (ev.used && ev.used.length ? ev.used : []);
    rows.forEach(function (a) {
      var w = a[f.winner]; if (!w) return; var c = count[w] || (count[w] = { n: 0, v: 0 });
      c.n++; c.v += a[f.value] || 0;
    });
    var top = Object.keys(count).sort(function (x, y) { return count[y].n - count[x].n || count[y].v - count[x].v || x.localeCompare(y); }).slice(0, 5);
    if (!top.length) return '';
    var named = rows.length;
    return '<div class="sbcomp" id="sbcomp"><h3 class="sbh">Who wins this kind of work</h3><ul class="dots sbl">' + top.map(function (w) {
      var c = count[w];
      return '<li><b>' + esc(w) + '</b>: ' + (c.n === 1 ? '1 win' : c.n + ' wins') + ' of the ' + named + ' similar awards' + (c.v ? ', ' + esc(BS.moneyShort(c.v)) + ' in all' : '') + '</li>';
    }).join('') + '</ul><p class="tiny muted">These are the winners of the similar awards behind this card. Only winners are published, never the other bidders, so they show who wins this kind of work, not who will bid.</p></div>';
  };
  function lines(list, ledger) { return (list || []).map(function (x) { return N.fillStat(x, ledger); }).filter(Boolean); }
  function ul(list, id) { return list.length ? '<ul class="dots sbl"' + (id ? ' id="' + id + '"' : '') + '>' + list.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : ''; }
  var TAG = { 'range': 'Price range', 'median': 'No range', 'few': 'Too few similar awards', 'none': 'No price', 'framework': 'Framework', 'abroad': 'Outside the UK' };
  /* The likely incumbent: the firm that last won the same work from this same buyer (tools/bid_cards.py incumbent). */
  U.incumbentHtml = function (d) {
    var x = d.incumbent;
    if (!x || !x.winner) return '';
    return '<p class="small" id="sbinc"><b>Likely incumbent:</b> ' + esc(x.winner) + ' won <a class="link" href="' + BS.href(x.url) + '"' + (BS.isExt(x.url) ? ' target="_blank" rel="noopener"' : '') + '>' + esc(N.clip(x.title || 'the same work', 80)) + '</a> for this buyer on ' + esc(BS.date(x.date)) + '.</p>';
  };
  U.suggestHtml = function (r, t) {
    if (r.state === 'example') return sbHead() + '<p class="small" id="sbbasis">This tender is made up, so it has no price band. Home shows real awards and prices for the trade you picked.</p>';
    if (r.state === 'no-data') return sbHead() + '<p class="small" id="sbbasis">The bid figures could not load. Check your connection.</p>';
    if (r.state === 'none') return sbHead() + '<p class="small" id="sbbasis">Bidly has no bid card for this tender yet. It is made each day from published notices.</p>';
    var d = r.card, L = d.ledger, say = d.say, open = unlocked();
    var noPrice = d.tier === 'framework' || d.tier === 'abroad', conf = noPrice ? 'No single price' : N.CONF[d.confidence];
    var html = sbHead() + '<div class="sbtop"><span class="sbconf ' + d.confidence + '" id="sbconf">' + esc(conf) + '</span></div>';
    if (d.tier === 'range') html += '<p class="sbrange"><span class="tiny muted">Likely winning range (8 in 10 similar awards)</span><b id="sbrange">' + esc(BS.moneyShort(d.range[0]) + ' to ' + BS.moneyShort(d.range[1])) + '</b>' +
      '<span class="sbmid">Middle <b id="sbmid">' + esc(BS.moneyShort(d.mid)) + '</b></span></p>';
    var price = d.tier === 'range' ? '' : N.fillStat(say.price, L);   // a range is already shown in figures above
    if (price) html += '<p class="sbadv" id="sbprice">' + esc(price) + '</p>';
    if (!noPrice && d.confidence_why && d.confidence_why.length) html += '<p class="small muted" id="sbconfwhy">' + esc(conf) + ': ' + esc(N.list(d.confidence_why)) + '.</p>';
    var share = open && !noPrice ? N.tradeShare(t, d, BS.prefs()) : { kind: '' };
    if (share.kind === 'share') html += '<div class="sbshare" id="sbshare"><p class="small"><b>Your ' + esc(N.list(share.trades.map(N.lowTrade))) + ' part.</b> This job is more than ' + esc(N.list(share.trades.map(N.lowTrade))) +
      '. Award notices give the whole contract only, so the ' + esc(N.lowTrade(share.trades[0])) + ' share cannot be read from public data.' + (d.tier === 'range' ? ' Enter a rough share to see what it might come to:' : '') + '</p>' +
      (d.tier === 'range' ? '<label class="sbshin"><span class="small">Your share</span><input class="field slim" id="sbsharepc" type="number" inputmode="decimal" min="1" max="100" step="1" placeholder="e.g. 30"><span class="small">%</span></label><p class="small" id="sbshareout" aria-live="polite"></p>' : '') + '</div>';
    else if (share.kind === 'main') html += '<p class="small muted" id="sbshare">The price is for ' + esc(N.list(share.trades.map(N.lowTrade))) + ' work: the tender\u2019s main code is your trade\u2019s.</p>';
    html += U.incumbentHtml(d);
    var stale = N.staleDays(r.index);
    if (stale) html += '<p class="sbwarn" id="sbstale">' + I('info', 'ico-s') + '<span>Data last refreshed ' + esc(BS.date(String(r.index.updated || r.index.today).slice(0, 10))) + ' (' + stale + ' days ago): new notices since then are not in it.</span></p>';
    var cov = (N.coverageNote(r.index) + ' Compared with awards from January 2025 on only: older notices are too few to rely on.').trim();
    if (cov) html += '<p class="tiny muted" id="sbcov">' + esc(cov) + '</p>';
    var n = d.evidence.used_n;
    if (n) html += '<button type="button" class="btn line-y block sbbtn" data-sbawards aria-expanded="false" aria-controls="sbawards">' + I('doclines') + '<span>See the ' + (n === 1 ? 'award' : n + ' awards') + ' behind it</span></button><div id="sbawards" hidden></div>';
    var comp = U.competitors(d);
    if (comp) html += comp;
    var more = [['On the notice and the awards alone', lines(say.reasons, L)], ['What the data shows', lines(say.proves, L)], ['What it suggests', lines(say.suggests, L)], ['What it cannot see', lines(say.cannot, L)], ['Check in the documents', lines(say.check, L)], ['What would change this', lines(say.change, L)]];
    html += '<button type="button" class="link center-link" data-sbhow aria-expanded="false" aria-controls="sbhow">How Bidly worked this out</button><div id="sbhow" hidden>' +
      more.filter(function (m) { return m[1].length; }).map(function (m) { return '<h3 class="sbh">' + esc(m[0]) + '</h3>' + ul(m[1]); }).join('') +
      '<h3 class="sbh">Numbers used</h3><dl class="sbledger" id="sbledger">' + L.filter(function (x) { return x.label; }).map(function (x) { return '<div><dt>' + esc(x.label.charAt(0).toUpperCase() + x.label.slice(1)) + '</dt><dd>' + esc(N.statWords(x)) + '</dd></div>'; }).join('') + '</dl>' +
      '<p class="tiny muted">' + esc(TAG[d.tier] || '') + (d.rung ? ' \u00b7 ladder step ' + esc(d.rung) : '') + ' \u00b7 worked out ' + esc(BS.date(d.today)) + ' by Bidly\u2019s rules (no AI).</p></div>';
    return html + '<p class="tiny muted sbcav">' + esc(SB_CAVEAT) + '</p>';
  };
  /* The awards behind a card: title, buyer, winner, value, the buyer's own estimate, date, each opening its notice. */
  function sbItems(rows, fields) {
    var f = {}; fields.forEach(function (k, i) { f[k] = i; });
    return rows.map(function (a) {
      var url = a[f.url], who = [a[f.buyer] || 'Buyer not named', a[f.winner] ? 'won by ' + a[f.winner] : 'winner not named'].join(' \u00b7 ');
      var val = a[f.value] ? (a[f.tag] === 'framework ceiling' ? 'Ceiling ' : '') + BS.money(a[f.value]) : 'Value not published';
      return '<li><a href="' + BS.href(url) + '"' + (BS.isExt(url) ? ' target="_blank" rel="noopener"' : '') + '><b>' + esc(a[f.title] || 'Award') + '</b><span class="small">' + esc(who) + '</span>' +
        '<span class="small muted">' + esc(val + (a[f.estimate] ? ' (estimate ' + BS.moneyShort(a[f.estimate]) + ')' : '') + ' \u00b7 ' + BS.date(a[f.date]) + ' \u00b7 ' + a[f.tag]) + '</span></a></li>';
    }).join('');
  }
  /* Draws the card into box for tender t, then wires its buttons (the awards behind it, how it was worked out, the share).
     Pro's layer: on Free and signed out it is the Pro gate (what Pro adds), below the free verdict, never in its place. */
  U.fillSuggest = function (box, t) {
    if (!box) return Promise.resolve();
    if (!BS.ex && !BS.billing.isPro()) { box.innerHTML = sbHead() + lockHtml('suggest'); box.setAttribute('data-state', 'pro'); return Promise.resolve({ state: 'pro' }); }
    return U.cardFor(t).then(function (r) {
      box.innerHTML = U.suggestHtml(r, t); box.setAttribute('data-state', r.card ? r.card.tier : r.state);
      if (!r.card) return r;
      var d = r.card, btn = box.querySelector('[data-sbawards]'), how = box.querySelector('[data-sbhow]'), pc = box.querySelector('#sbsharepc');
      if (btn) btn.addEventListener('click', function () {
        var out = box.querySelector('#sbawards'), op = out.hidden;
        out.hidden = !op; btn.setAttribute('aria-expanded', String(op));
        if (!op || out.getAttribute('data-done')) return;
        var rows = d.evidence.used, all = rows.length > 10 ? '<button type="button" class="link center-link" data-sball>Show all ' + rows.length + '</button>' : '';
        out.innerHTML = '<p class="tiny muted">Newest first. Each opens the official award notice.' + (d.evidence.used_n > rows.length ? ' The newest ' + rows.length + ' of ' + d.evidence.used_n + ' are listed.' : '') + '</p><ul class="won sblist" id="sblist">' + sbItems(rows.slice(0, 10), d.fields) + '</ul>' + all +
          (d.evidence.apart_n ? '<h3 class="sbh">Set apart, not used for the price</h3><p class="tiny muted">Framework ceilings, term contracts and awards for several lots at once: not what one job pays, and not counted as similar.' + (d.evidence.apart_n > d.evidence.apart.length ? ' The newest ' + d.evidence.apart.length + ' of ' + d.evidence.apart_n + '.' : '') + '</p><ul class="won sblist" id="sbapart">' + sbItems(d.evidence.apart, d.fields) + '</ul>' : '');
        out.setAttribute('data-done', '1');
        var a = out.querySelector('[data-sball]');
        if (a) a.addEventListener('click', function () { out.querySelector('#sblist').innerHTML = sbItems(rows, d.fields); a.remove(); });
      });
      if (how) how.addEventListener('click', function () { var x = box.querySelector('#sbhow'); x.hidden = !x.hidden; how.setAttribute('aria-expanded', String(!x.hidden)); });
      if (pc) pc.addEventListener('input', function () {
        var v = +pc.value, o = box.querySelector('#sbshareout');
        o.textContent = v > 0 && v <= 100 ? 'At ' + v + '%: about ' + BS.moneyShort(d.range[0] * v / 100) + ' to ' + BS.moneyShort(d.range[1] * v / 100) + '. Your own rough share, not from published data.' : '';
      });
      return r;
    });
  };

  // ── Ask Nudge: the sheet behind the docked strip ──
  var EXAMPLES = ['Roofing under 150k in Scotland', 'What closes this week?', 'How many open tenders?', 'Remind me 3 days before my bids close', 'Who wins most roofing work in Scotland?', '20% of £45,000'];
  function sheet() {
    if (document.getElementById('asksheet')) return;
    var d = document.createElement('div');
    d.id = 'asksheet'; d.className = 'nsheet'; d.hidden = true; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'askh');
    d.innerHTML = '<div class="nsheet-bg" data-close></div><div class="nsheet-in"><div class="bhead">' + nmark() + '<h2 id="askh">Ask Nudge</h2><button type="button" class="icon-btn sclose" data-close aria-label="Close">' + I('x') + '</button></div>' +
      '<form id="askform"><label class="sr" for="askq">Search tenders or ask a question</label><input class="field big" id="askq" type="text" maxlength="200" autocomplete="off" placeholder="Search tenders or ask a question"><button class="btn y big block" type="submit">Ask</button></form>' +
      '<div id="askout" aria-live="polite"></div><p class="tiny muted">Searches, counts, reminders and sums are worked out in plain code from Bidly\u2019s data.</p><div class="sugg">' + EXAMPLES.filter(U.answers).slice(0, 4).map(function (x) { return '<button type="button" class="schip" data-q="' + esc(x) + '">' + esc(x) + '</button>'; }).join('') + '</div></div>';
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
      R.answer(text, r.parsed).then(function (A) { out.innerHTML = '<div class="msg nudge">' + nmark() + '<div class="bubble"><p><b>' + esc(A.headline || '') + '</b></p>' + (A.read && A.read.length ? '<p class="tiny muted">Read as: ' + esc(A.read.join(' \u00b7 ')) + '</p>' : '') + '</div></div>'; });
      return;
    }
    out.innerHTML = lockHtml('ask', '#/nudge?q=' + encodeURIComponent(text));
    out.querySelectorAll('[data-lock-go]').forEach(function (a) { a.addEventListener('click', function () { U.closeAsk(); }); });
  };

  /* Runs fn once, when the box first comes on screen, or after idleMs when that is given and the box is still on the
     page. Home and the splash use it for their award tiles: their small awards-summary.json is never fetched on the
     first paint of a phone, yet the tiles fill in about 2 s after the page opens without any scrolling (batch C2: a
     visitor who did not scroll saw the tiles loading for ever). The award files (data/awards/) are never used. */
  U.IDLE_LOAD_MS = 2000;
  U.whenSeen = function (box, fn, idleMs) {
    var done = false, io = null, timer = null;
    var go = function () { if (done) return; done = true; if (io) io.disconnect(); clearTimeout(timer); fn(); };
    if (idleMs) timer = setTimeout(function () { if (document.body.contains(box)) go(); else if (io) io.disconnect(); }, idleMs);
    if (!('IntersectionObserver' in window)) { go(); return; }
    io = new IntersectionObserver(function (es) { if (es.some(function (x) { return x.isIntersecting; })) go(); });
    io.observe(box);
  };

  /* "Continue with Google" leaves for the account service, which sends the browser on to Google. On a phone that takes a
     second or more with nothing changing on screen, so a first tap looked like it did nothing and a second tap started
     it again (batch C2). The button now says at once that Google is opening and ignores further taps; if the page is
     still here after GOOGLE_WAIT_MS (no connection) or comes back from Google (Back), the button is ready again. */
  U.GOOGLE_WAIT_MS = 15000;
  U.googleBusy = function (btn) {
    var label = btn.querySelector('span'), was = label ? label.textContent : '';
    btn.setAttribute('aria-busy', 'true'); btn.setAttribute('aria-disabled', 'true'); btn.classList.add('busy');
    if (label) label.textContent = 'Opening Google\u2026';
    var spin = document.createElement('i'); spin.className = 'gspin'; spin.setAttribute('aria-hidden', 'true'); btn.appendChild(spin);
    var reset = function (why) {
      if (!document.body.contains(btn) || btn.getAttribute('aria-busy') !== 'true') return;
      btn.removeAttribute('aria-busy'); btn.removeAttribute('aria-disabled'); btn.classList.remove('busy'); spin.remove();
      if (label) label.textContent = was;
      if (why) BS.toast(why);
    };
    setTimeout(function () { reset('Google did not open. Check your connection and tap again.'); }, U.GOOGLE_WAIT_MS);
    window.addEventListener('pageshow', function (e) { if (e.persisted) reset(''); }, { once: true });
  };

  /* A new screen closes both sheets. */
  U.closeSheets = function () { U.closeLock(); var d = document.getElementById('asksheet'); if (d && !d.hidden) U.closeAsk(); };

  U.all = all; U.openList = openList; U.tlink = tlink; U.vchip = vchip; U.verdict = verdict; U.nmark = nmark; U.saveBtn = saveBtn; U.isSaved = isSaved;
  U.signedIn = signedIn; U.unlocked = unlocked; U.lockHtml = lockHtml; U.closes = closes; U.closesLine = closesLine; U.whereText = whereText; U.valueText = valueText; U.urgent = urgent;
  /* A suggested question is offered only when it finds something (a search that finds nothing is left out). */
  U.answers = function (x) {
    var r = N.route(x, BS.data.meta), p = r.parsed;
    if (r.route !== 'search') return true;
    var fell = N.fallback(all(), p, BS.prefs());
    return N.filter(all(), fell || p.f).length > 0;
  };
  U.cardHead = cardHead; U.cap = cap; U.wonItem = wonItem; U.EXAMPLES = EXAMPLES; U.sbHead = sbHead;
})();
