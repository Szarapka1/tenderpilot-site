/* Home: the overview. Nudge's briefing on top; New, My bids, Nudge's verdicts, Recently won and the price graph; then three tenders to
   look at first; then the slim used-equipment row (earlyburd's own results, batch C4). Signed out it is the same overview with public counts and sign-up prompts. */
(function () {
  'use strict';
  var BS = window.BS, N = BS.nudge, U = BS.ui, esc = BS.esc;
  var all = U.all, openList = U.openList, tlink = U.tlink, nmark = U.nmark, unlocked = U.unlocked, lockHtml = U.lockHtml, closesLine = U.closesLine, whereText = U.whereText, valueText = U.valueText, cardHead = U.cardHead;

  /* Signed out it is the same overview with public counts and a sign-up prompt where it would be personal. Every number is
     counted from the data on screen; award tiles and the graph come from published award notices only (awards-summary.json,
     the few fields they need, fetched only when one of those tiles comes on screen: see BS.ui.whenSeen). */
  /* UK time, like every date on the page (batch M) */
  function hello() { var h = BS.london().hour; return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; }
  /* Batch M: bid-cards.json (every tender's similar-award signals, for the verdicts) is needed before Home is drawn, so the
     verdicts and the verdict tile are there on the first paint, never "Loading" or empty. */
  BS.route('/', { cls: 'home', tab: 'home', title: 'Overview', wide: true, needs: ['bid-cards'], view: function () {
    var open = unlocked(), p = open ? BS.prefs() : null, prof = open && BS.hasProfile(p);
    var b = open ? N.briefing(all(), p, BS.saved()) : null, pb = N.publicBriefing(all());
    var html = '<div class="ovhead"><h1 class="s-h1 hello">' + hello() + '</h1>' +
      (prof ? '<p class="profile">' + esc(BS.profileLine(p)) + ' <a class="link y" href="#/start?s=1">Change</a></p>' : !open ? '<p class="profile">Today\u2019s open public construction work, from published notices.</p>' : '') + '</div>';
    html += '<div class="ovgrid">' + (open ? briefingCard(b) : publicBrief(pb)) + newTile(b, prof) + bidsTile() + suggestTile() +
      '<section class="ovc lt wait" id="ov-won" aria-labelledby="wonh"><div class="ovt"><span class="ovi" aria-hidden="true">' + I('trophy') + '</span><h2 id="wonh">Recently won</h2></div>' + U.skeleton(6) + '</section>' +
      '<section class="ovc wait" id="ov-price" aria-labelledby="priceh"><div class="ovt"><span class="ovi" aria-hidden="true">' + I('barchart') + '</span><h2 id="priceh">What the work is worth</h2></div>' + U.skeleton(5) + '</section></div>';
    html += lookFirst(b, prof);
    return html + BS.usedBonus();
  }, mount: function (el) { fillAwards(el); U.fillComps(el); } });
  function briefingCard(b) {
    var when = BS.ex ? 'Example briefing' : 'Worked out from today\u2019s notices' + (BS.data.meta && BS.data.meta.updated ? ' (data of ' + BS.date(BS.data.meta.updated, true) + ', UK time)' : '');
    return '<section class="brief ovc lt sandy ovwide" id="briefing" aria-labelledby="bh"><div class="bhead">' + nmark() + '<div><h2 id="bh">Nudge\u2019s briefing</h2><span class="tiny muted">' + esc(when) + '</span></div></div>' +
      b.lines.map(function (l) { return '<p class="bline">' + esc(l) + '</p>'; }).join('') +
      (!b.noProfile && b.matches.length < 15 ? '<p class="small" id="widen">Seeing little? Your trade and area leave ' + b.matches.length + ' of ' + openList().length + ' open tenders. <a class="link" href="#/start?s=2">Add areas</a> or <a class="link" href="#/start?s=1">add trades</a> to see more.</p>' : '') +
      (b.noProfile ? '<a class="btn y big block" href="#/start?s=1">Tell Nudge what you do</a>' : '') +
      (b.pick ? '<p class="small bfirst" id="firstpick">First pick: <a class="link" href="' + tlink(b.pick.t) + '">' + esc(cardHead(b.pick.t).name) + '</a> (' + esc(b.pick.v.label) + '), ' + esc(valueText(b.pick.t)) + ', ' + esc(closesLine(b.pick.t)) + '.</p>' +
        '<div class="row2"><a class="btn y big" href="' + tlink(b.pick.t) + '">Open it</a><a class="btn big" href="#/find">All matches</a></div>' : '') + '</section>';
  }
  function publicBrief(pb) {
    var n = pb.open;
    return '<section class="brief ovc lt sandy ovwide" id="briefing" aria-labelledby="bh"><div class="bhead">' + nmark() + '<div><h2 id="bh">Nudge</h2><span class="tiny muted">Worked out from today\u2019s notices</span></div></div>' +
      '<p class="bline" id="opencount">There ' + (n === 1 ? 'is 1 open tender' : 'are ' + n + ' open tenders') + ' in Bidly today.</p>' +
      (pb.lines[1] ? '<p class="small">' + esc(pb.lines[1]) + '</p>' : '') + lockHtml('briefing', '#/') + '</section>';
  }
  function openNew() {
    return openList().filter(function (t) { return BS.isNew(t); }).sort(function (a, b) { return (b.published || '').localeCompare(a.published || '') || (a.deadline || '9999').localeCompare(b.deadline || '9999'); });
  }
  function miniT(t) {
    return '<a class="ovitem" href="' + tlink(t) + '"><b>' + esc(cardHead(t).name) + '</b><span class="small muted">' + esc(valueText(t)) + ' \u00b7 ' + esc(whereText(t)) + ' \u00b7 ' + esc(closesLine(t)) + '</span></a>';
  }
  function newTile(b, prof) {
    var list = prof ? b.fresh.map(function (x) { return x.t; }) : openNew(), n = list.length;
    var shown = prof ? list[0] : list.filter(function (t) { return U.verdict(t).v !== 'no-go' && t.value >= 1000; })[0] || list[0];
    var html = '<section class="ovc lt tile" id="ov-new" aria-labelledby="newh"><div class="ovt"><span class="ovi" aria-hidden="true">' + I('bell') + '</span><h2 id="newh">New</h2></div>' +
      '<p class="big-n"><b id="newcount">' + n + '</b> <span>' + (prof ? (n === 1 ? 'new match' : 'new matches') + ' for you this week' : (n === 1 ? 'new tender' : 'new tenders') + ' this week') + '</span></p>';
    html += n ? '<p class="tiny muted ovlab">' + (prof ? 'Top new match' : 'Newest') + '</p>' + miniT(shown) : '<p class="small">' + (prof ? 'No new matches this week.' : 'No new tenders this week.') + '</p>';
    html += '<a class="link y ovmore" href="' + (prof ? '#/find' : '#/find?t=0&a=0') + '">' + (prof ? 'All my matches' : 'Look through all work') + '</a>';
    if (!unlocked()) html += '<p class="small ovsign"><a class="link y" href="#/signup?next=' + encodeURIComponent('#/') + '">Sign up free</a> to see only the new work that fits your trade and area.</p>';
    return html + '</section>';
  }
  function bidsTile() {
    var head = '<section class="ovc tile" id="ov-bids" aria-labelledby="bidsh"><div class="ovt"><span class="ovi" aria-hidden="true">' + I('clipboard') + '</span><h2 id="bidsh">My bids</h2></div>';
    if (!unlocked()) return head + lockHtml('bids', '#/bids') + '</section>';
    var s = BS.saved(), rows = Object.keys(s).filter(function (id) { return !s[id].archived; }).map(function (id) { return BS.byId('tenders', id); }).filter(Boolean);
    var live = rows.filter(function (t) { return BS.isOpen(t); }).sort(function (a, b) { return (a.deadline || '9999').localeCompare(b.deadline || '9999'); });
    var soon = live.filter(function (t) { var d = N.days(t); return d != null && d <= 7; }).length;
    var html = head + '<p class="big-n"><b id="bidcount">' + rows.length + '</b> <span>saved</span>' + (rows.length ? '<span class="ovsoon' + (soon ? ' urgent' : '') + '">' + soon + ' closing within 7 days</span>' : '') + '</p>';
    if (!rows.length) html += '<p class="small">Nothing saved yet. Tap Save on any job and it shows here with its deadline.</p><a class="link y ovmore" href="#/find">Find work</a>';
    else html += (live[0] ? '<p class="tiny muted ovlab">Next deadline</p>' + miniT(live[0]) : '<p class="small">None of your saved tenders is still open.</p>') + '<a class="link y ovmore" href="#/bids">Open My bids</a>';
    return html + '</section>';
  }
  /* Nudge's verdicts: for up to 3 of the visitor's tenders (saved and still open, soonest deadline first, then the best
     matches), the one verdict and its reason (N.verdict, as on their cards), drawn with the page (bid-cards.json is in
     Home's needs). Pro adds the price band similar work was won for. Needs an account: the tenders are the visitor's own. */
  function sbTenders() {
    var s = BS.saved(), saved = Object.keys(s).filter(function (id) { return !s[id].archived; }).map(function (id) { return BS.byId('tenders', id); })
      .filter(function (t) { return t && BS.isOpen(t) && !t.overseas; }).sort(function (a, b) { return (a.deadline || '9999').localeCompare(b.deadline || '9999'); });
    var p = BS.prefs(), b = BS.hasProfile(p) ? N.briefing(all(), p, s) : null, matched = b ? b.fits.map(function (x) { return x.t; }) : [];   // batch O: a Skip is not a best match
    var out = [];
    saved.concat(matched).forEach(function (t) { if (out.length < 3 && out.indexOf(t) < 0) out.push(t); });
    return { list: out, saved: saved.length, skips: b ? b.matches.length : 0 };
  }
  function suggestTile() {
    var head = '<section class="ovc" id="ov-sbid" aria-labelledby="sbidsh"><div class="ovt"><span class="ovi" aria-hidden="true">' + I('coins') + '</span><h2 id="sbidsh">Bid, maybe or skip</h2></div>';
    if (!unlocked()) return head + '<p class="small">Every tender in Find work shows Nudge\u2019s verdict. <a class="link y" href="#/signup?next=' + encodeURIComponent('#/') + '">Sign up free</a> and it also checks your trade, area and job size, here for the work you save or match.</p></section>';
    var x = sbTenders();
    if (!x.list.length && x.skips) return head + '<p class="small" id="sballskip">' + esc(x.skips === 1 ? 'The one open tender in your trade and area is a Skip' : 'All ' + x.skips + ' open tenders in your trade and area are Skips') + ' for you today. <a class="link y" href="#/find">See why</a>.</p></section>';
    if (!x.list.length) return head + '<p class="small" id="sbempty">Save a tender, or <a class="link y" href="#/start?s=1">tell Nudge your trade and area</a>, and Nudge\u2019s verdict on each shows here.</p></section>';
    var idx = BS.data['bid-cards'], pro = BS.billing.isPro();
    return head + '<p class="tiny muted ovlab">' + (x.saved ? 'Your saved tenders first, then your best matches' : 'Your best matches') + '</p><ul class="won sbrows" id="sbrows">' + x.list.map(function (t) {
      var v = U.verdict(t), band = pro ? N.bandShort(N.cardOf(t, idx)) : '';
      return '<li data-verdict="' + v.v + '"><a href="' + tlink(t) + '"><b>' + esc(cardHead(t).name) + '</b><span>' + U.vchip(v) + '</span><span class="small vwhy">' + esc(v.why) + '</span>' +
        (band ? '<span class="small muted">' + esc(band) + '</span>' : '') + '</a></li>';
    }).join('') + '</ul><p class="tiny muted">' + esc(N.VBASIS) + (pro ? ' The price band is where 8 in 10 similar awards were won: a guide to aim at, not a promise.' : ' <a class="link y" href="#/plan">Pro</a> adds the price band similar work was won for.') + '</p></section>';
  }
  /* Three tenders to look at first: Nudge's pick and the next best matches; without a profile, open work with time to prepare. */
  function lookFirst(b, prof) {
    var list, sub, more;
    if (prof) {
      list = (b.pick ? [b.pick] : []).concat(b.fits.filter(function (x) { return !b.pick || x.t.id !== b.pick.t.id; })).slice(0, 3);
      sub = 'Picked by Nudge from your matches, best fit first.';
      more = b.matches.length > list.length ? '<a class="btn line-y big block more" href="#/find">See all ' + b.matches.length + ' matches' + (b.matches.length > b.fits.length ? ' (' + (b.matches.length - b.fits.length) + (b.matches.length - b.fits.length === 1 ? ' is a Skip)' : ' are Skips)') : '') + '</a>' : '';
    } else {
      var seen = {}, first = [], rest = [];
      U.strong(BS.data['bid-cards']).forEach(function (t) { var k = t.trades[0]; if (!seen[k]) { seen[k] = 1; first.push(t); } else rest.push(t); });
      list = first.concat(rest);
      if (list.length < 3) list = list.concat(openList().filter(function (t) { var d = N.days(t); return list.indexOf(t) < 0 && (d == null || d >= 3); }).sort(function (x, y) { return (y.value ? 1 : 0) - (x.value ? 1 : 0) || (x.deadline || '9999').localeCompare(y.deadline || '9999'); }));
      list = list.slice(0, 3).map(function (t) { return { t: t }; });
      sub = unlocked() ? 'One-off jobs with time to prepare. Tell Nudge your trade and area and it picks the ones that fit.' : 'One-off jobs with time to prepare, newest first. Sign up free and Nudge picks the ones that fit you.';
      more = '<a class="btn line-y big block more" href="#/find?t=0&a=0">Look through all open work</a>';
    }
    var html = '<section class="ovlook" aria-labelledby="lookh"><h2 class="s-h2" id="lookh">Look at first</h2><p class="small muted">' + sub + '</p>';
    if (!list.length) return html + '<p class="empty small">' + (prof ? 'Nothing open fits your work today. ' : 'No open tender just now. ') + '<a class="link y" href="#/find?t=0&a=0">Look through all work</a></p></section>';
    html += '<div class="ovcards">' + list.map(function (x, i) {
      var note = i === 0 && prof && x.why ? '<div class="bpick"><p class="plabel">Here is the one I would look at first, and why</p>' + (x.why.because.length ? '<p class="pwhy">' + esc(N.pickText(x.why)) + '</p>' : '') + (x.why.check.length ? '<p class="pcheck">Check first: ' + esc(N.list(x.why.check)) + '.</p>' : '') + '</div>' : '';
      return U.richCard(x.t, { light: i % 2 === 0, note: note });
    }).join('') + '</div>' + more;
    if (prof === false && unlocked() && !BS.ex) html += '<a class="btn y big block more" href="#/start?s=1">Tell Nudge what you do</a>';
    return html + '</section>';
  }
  // ── the award tiles: recently won and the price graph ──
  function fillAwards(el) {
    var won = el.querySelector('#ov-won'), pr = el.querySelector('#ov-price');
    if (!won || !pr) return;
    var put = function (box, html) { var h = box.querySelector('.ovt'); box.innerHTML = (h ? h.outerHTML : '') + html; box.classList.remove('wait'); };
    var started = false, load = function () { if (!started) { started = true; awards(); } };
    U.whenSeen(won, load, U.IDLE_LOAD_MS); U.whenSeen(pr, load, U.IDLE_LOAD_MS);   // on screen, or ~2 s after Home opens
    function awards() { BS.need(['awards-summary']).then(function () {
      if (!document.body.contains(won)) return;
      var p = unlocked() ? BS.prefs() : null, aw = BS.data['awards-summary'] || [];
      put(won, wonHtml(N.recentWins(aw, p, 3)));
      put(pr, BS.priceHtml(N.priceScope(aw, p), false));
    }).catch(function () {
      if (!document.body.contains(won)) return;
      put(won, '<p class="small">The award notices could not load. Check your connection.</p>'); put(pr, '<p class="small">The award notices could not load, so there is no price graph.</p>');
    }); }
  }
  function wonHtml(w) {
    var html = BS.scopeNote(w, 'awards');
    html += w.list.length ? '<ul class="won ovwon" id="wonlist">' + w.list.map(U.wonItem).join('') + '</ul>' : '<p class="small">No published award with a named winner in Bidly\u2019s data.</p>';
    html += '<a class="link y ovmore" href="#/awards">See who won: all past awards</a><p class="tiny muted">From published award notices. Many contracts are never published.</p>';
    if (!unlocked()) html += '<p class="small ovsign"><a class="link y" href="#/signup?next=' + encodeURIComponent('#/') + '">Sign up free</a> to see who wins in your trade and area.</p>';
    return html;
  }
})();
