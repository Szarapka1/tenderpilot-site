/* Home: the overview. Nudge's briefing on top; New, My bids, Suggested bids, Recently won and the price graph; then three tenders to
   look at first; then the slim used-equipment row (earlyburd's own results, batch C4). Signed out it is the same overview with public counts and sign-up prompts. */
(function () {
  'use strict';
  var BS = window.BS, N = BS.nudge, U = BS.ui, esc = BS.esc;
  var all = U.all, openList = U.openList, tlink = U.tlink, nmark = U.nmark, unlocked = U.unlocked, lockHtml = U.lockHtml, closes = U.closes, whereText = U.whereText, valueText = U.valueText, cardHead = U.cardHead;

  /* Signed out it is the same overview with public counts and a sign-up prompt where it would be personal. Every number is
     counted from the data on screen; award tiles and the graph come from published award notices only (awards-summary.json,
     the few fields they need, fetched only when one of those tiles comes on screen: see BS.ui.whenSeen). */
  function hello() { var h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; }
  BS.route('/', { cls: 'home', tab: 'home', title: 'Overview', wide: true, view: function () {
    var open = unlocked(), p = open ? BS.prefs() : null, prof = open && BS.hasProfile(p);
    var b = open ? N.briefing(all(), p, BS.saved()) : null, pb = N.publicBriefing(all());
    var html = '<div class="ovhead"><h1 class="s-h1 hello">' + hello() + '</h1>' +
      (prof ? '<p class="profile">' + esc(BS.profileLine(p)) + ' <a class="link y" href="#/start?s=1">Change</a></p>' : !open ? '<p class="profile">Today\u2019s open public construction work, from published notices.</p>' : '') + '</div>';
    html += '<div class="ovgrid">' + (open ? briefingCard(b) : publicBrief(pb)) + newTile(b, prof) + bidsTile() + suggestTile() +
      '<section class="ovc lt wait" id="ov-won" aria-labelledby="wonh"><div class="ovt"><span class="ovi" aria-hidden="true">' + I('trophy') + '</span><h2 id="wonh">Recently won</h2></div><p class="small muted ovwait">Loading published award notices\u2026</p></section>' +
      '<section class="ovc wait" id="ov-price" aria-labelledby="priceh"><div class="ovt"><span class="ovi" aria-hidden="true">' + I('barchart') + '</span><h2 id="priceh">What the work is worth</h2></div><p class="small muted ovwait">Loading published award notices\u2026</p></section></div>';
    html += lookFirst(b, prof);
    return html + BS.usedBonus();
  }, mount: function (el) { fillAwards(el); fillSuggest(el); },
  /* Batch G: a signed-in visitor's Suggested bids file (bid-cards.json, about 35 KB on the wire) is asked for at the same
     time as the tenders, not after Home is drawn (app.js starts what early() names without waiting for it). */
  early: function () { return unlocked() && !BS.ex ? ['bid-cards'] : []; } });
  function briefingCard(b) {
    var when = BS.ex ? 'Example briefing' : 'Worked out from today\u2019s notices' + (BS.data.meta && BS.data.meta.updated ? ' (data of ' + BS.date(BS.data.meta.updated, true) + ')' : '');
    return '<section class="brief ovc lt sandy ovwide" id="briefing" aria-labelledby="bh"><div class="bhead">' + nmark() + '<div><h2 id="bh">Nudge\u2019s briefing</h2><span class="tiny muted">' + esc(when) + '</span></div></div>' +
      b.lines.map(function (l) { return '<p class="bline">' + esc(l) + '</p>'; }).join('') +
      (b.noProfile ? '<a class="btn y big block" href="#/start?s=1">Tell Nudge what you do</a>' : '') +
      (b.pick ? '<p class="small bfirst">First pick: <a class="link" href="' + tlink(b.pick.t) + '">' + esc(cardHead(b.pick.t).name) + '</a>, ' + esc(valueText(b.pick.t)) + ', closes ' + esc(closes(b.pick.t)) + '.</p>' +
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
    return '<a class="ovitem" href="' + tlink(t) + '"><b>' + esc(cardHead(t).name) + '</b><span class="small muted">' + esc(valueText(t)) + ' \u00b7 ' + esc(whereText(t)) + ' \u00b7 closes ' + esc(closes(t)) + '</span></a>';
  }
  function newTile(b, prof) {
    var list = prof ? b.fresh.map(function (x) { return x.t; }) : openNew(), n = list.length;
    var html = '<section class="ovc lt tile" id="ov-new" aria-labelledby="newh"><div class="ovt"><span class="ovi" aria-hidden="true">' + I('bell') + '</span><h2 id="newh">New</h2></div>' +
      '<p class="big-n"><b id="newcount">' + n + '</b> <span>' + (prof ? (n === 1 ? 'new match' : 'new matches') + ' for you this week' : (n === 1 ? 'new tender' : 'new tenders') + ' this week') + '</span></p>';
    html += n ? '<p class="tiny muted ovlab">' + (prof ? 'Top new match' : 'Newest') + '</p>' + miniT(list[0]) : '<p class="small">' + (prof ? 'No new matches this week.' : 'No new tenders this week.') + '</p>';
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
  /* Suggested bids: for up to 3 of the visitor's tenders (saved and still open, soonest deadline first, then the best
     matches), the bid suggester's short card (data/bid-cards.json, tools/bid_cards.py: verdict, range or why none), fetched with the
     tenders (batch G: early). Needs an account: the tenders are the visitor's own. */
  function sbTenders() {
    var s = BS.saved(), saved = Object.keys(s).filter(function (id) { return !s[id].archived; }).map(function (id) { return BS.byId('tenders', id); })
      .filter(function (t) { return t && BS.isOpen(t) && !t.overseas; }).sort(function (a, b) { return (a.deadline || '9999').localeCompare(b.deadline || '9999'); });
    var p = BS.prefs(), b = BS.hasProfile(p) ? N.briefing(all(), p, s) : null, matched = b ? b.fits.concat(b.matches).map(function (x) { return x.t; }) : [];
    var out = [];
    saved.concat(matched).forEach(function (t) { if (out.length < 3 && out.indexOf(t) < 0) out.push(t); });
    return { list: out, saved: saved.length };
  }
  function suggestTile() {
    var head = '<section class="ovc" id="ov-sbid" aria-labelledby="sbidsh"><div class="ovt"><span class="ovi" aria-hidden="true">' + I('coins') + '</span><h2 id="sbidsh">Suggested bids</h2></div>';
    if (!unlocked()) return head + '<p class="small ovsign"><a class="link y" href="#/signup?next=' + encodeURIComponent('#/') + '">Sign up free</a> to see what similar work was awarded for, for each tender you save or match.</p></section>';
    var x = sbTenders();
    if (!x.list.length) return head + '<p class="small" id="sbempty">Save a tender, or <a class="link y" href="#/start?s=1">tell Nudge your trade and area</a>, and a suggested bid for each shows here.</p></section>';
    return head + '<p class="small muted ovwait">Loading published award figures\u2026</p></section>';
  }
  function fillSuggest(el) {
    var box = el.querySelector('#ov-sbid');
    if (!box || !unlocked() || !box.querySelector('.ovwait')) return;
    var put = function (html) { var h = box.querySelector('.ovt'); box.innerHTML = (h ? h.outerHTML : '') + html; };
    if (BS.ex) { put('<p class="small">Example mode has no award notices, so there is no suggested bid.</p>'); return; }
    /* Batch G: at once, not on a scroll or a 2 s wait (it took 10 s on a phone: the scripts loaded one by one, then the
       tile waited 2 s more). Its file was asked for with the tenders (early), so it is usually here already. */
    BS.need(['bid-cards']).then(function () {
      if (!document.body.contains(box)) return;
      var x = sbTenders(), idx = BS.data['bid-cards'];
      put('<p class="tiny muted ovlab">' + (x.saved ? 'Your saved tenders first, then your best matches' : 'Your best matches') + '</p><ul class="won sbrows" id="sbrows">' + x.list.map(function (t) {
        var c = N.cardOf(t, idx), v = c ? N.verdictFor(c, N.canBid(t)) : null, sh = N.suggestShort(c, idx, v && v.label);
        return '<li><a href="' + tlink(t) + '" data-state="' + (c ? c.tier : 'none') + '"><b>' + esc(cardHead(t).name) + '</b><span class="sbfig' + (c && c.tier === 'range' ? '' : ' none') + '">' + esc(sh.main) + '</span>' +
          '<span class="small muted">' + esc(sh.sub) + (t.value ? ' \u00b7 estimate ' + esc(BS.moneyShort(t.value)) : '') + '</span></a></li>';
      }).join('') + '</ul><p class="tiny muted">Where similar work was usually won (8 in 10 similar awards), from published notices: a guide to aim at, not a promise. Open a tender for the reasons and the awards behind it.</p>');
    }).catch(function () { if (document.body.contains(box)) put('<p class="small">The award figures could not load. Check your connection.</p>'); });
  }
  /* Three tenders to look at first: Nudge's pick and the next best matches; without a profile, open work with time to prepare. */
  function lookFirst(b, prof) {
    var list, sub, more;
    if (prof) {
      list = (b.pick ? [b.pick] : []).concat(b.fits.filter(function (x) { return !b.pick || x.t.id !== b.pick.t.id; })).slice(0, 3);
      sub = 'Picked by Nudge from your matches, best fit first.';
      more = b.matches.length > list.length ? '<a class="btn line-y big block more" href="#/find">See all ' + b.matches.length + ' matches</a>' : '';
    } else {
      list = openList().filter(function (t) { var d = N.days(t); return d == null || d >= 3; }).sort(function (x, y) { return (y.value ? 1 : 0) - (x.value ? 1 : 0) || (x.deadline || '9999').localeCompare(y.deadline || '9999'); }).slice(0, 3).map(function (t) { return { t: t }; });
      sub = unlocked() ? 'Open now with time to prepare. Tell Nudge your trade and area and it picks the ones that fit.' : 'Open now with time to prepare, closing soonest first. Sign up free and Nudge picks the ones that fit you.';
      more = '<a class="btn line-y big block more" href="#/find?t=0&a=0">Look through all open work</a>';
    }
    var html = '<section class="ovlook" aria-labelledby="lookh"><h2 class="s-h2" id="lookh">Look at first</h2><p class="small muted">' + sub + '</p>';
    if (!list.length) return html + '<p class="empty small">' + (prof ? 'Nothing open fits your work today. ' : 'No open tender just now. ') + '<a class="link y" href="#/find?t=0&a=0">Look through all work</a></p></section>';
    html += '<div class="ovcards">' + list.map(function (x, i) {
      var note = i === 0 && prof && x.why ? '<div class="bpick"><p class="plabel">Here is the one I would look at first, and why</p>' + (x.why.because.length ? '<p class="pwhy">Because ' + esc(N.list(x.why.because)) + '.</p>' : '') + (x.why.check.length ? '<p class="pcheck">Check first: ' + esc(N.list(x.why.check)) + '.</p>' : '') + '</div>' : '';
      return U.card(x.t, { light: i % 2 === 0, note: note });
    }).join('') + '</div>' + more;
    if (prof === false && unlocked() && !BS.ex) html += '<a class="btn y big block more" href="#/start?s=1">Tell Nudge what you do</a>';
    return html + '</section>';
  }
  // ── the award tiles: recently won and the price graph ──
  function fillAwards(el) {
    var won = el.querySelector('#ov-won'), pr = el.querySelector('#ov-price');
    if (!won || !pr) return;
    var put = function (box, html) { var h = box.querySelector('.ovt'); box.innerHTML = (h ? h.outerHTML : '') + html; box.classList.remove('wait'); };
    if (BS.ex) { put(won, '<p class="small">Example mode has no award notices. Use real data to see who won.</p>'); put(pr, '<p class="small">Example mode has no award notices, so there is no price graph.</p>'); return; }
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
