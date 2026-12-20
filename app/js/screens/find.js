/* Find work: one search box read by the Ask reader, basic filters (my trades, my area, closing soon) and tender cards,
   best fit first. Searching is open without an account. */
(function () {
  'use strict';
  var BS = window.BS, N = BS.nudge, U = BS.ui, esc = BS.esc;
  var all = U.all, nmark = U.nmark, unlocked = U.unlocked;

  BS.route('/find', { cls: 'find', tab: 'find', title: 'Find work', view: function (ctx) {
    var q = ctx.query, open = unlocked(), p = open ? BS.prefs() : { trades: [], areas: [], min: '', max: '', home: '', reach: '' }, ask = (q.ask || '').trim(), parsed = ask ? N.parseAsk(ask, BS.data.meta) : null;
    var useAsk = parsed && N.isSearch(parsed), words = ask && !useAsk ? ask : '';
    if (useAsk && parsed.f.mine && !open) { parsed.unknown.push('\u201cmy area\u201d and \u201cmy trades\u201d need a free account'); parsed.f.mine = false; }
    var mineT = q.t != null ? q.t === '1' : (!ask && p.trades.length > 0), mineA = q.a != null ? q.a === '1' : (!ask && p.areas.length > 0), soon = q.s === '1';
    if (!open) { mineT = false; mineA = false; }
    var f = useAsk ? Object.assign({}, parsed.f) : { trades: [], regions: [], q: words.toLowerCase() };
    // batch G: My trades and My area are applied by N.mine, the one function Home's briefing counts with (in place of
    // any trade or place typed, as before)
    var useT = mineT && p.trades.length > 0, useA = mineA && p.areas.length > 0;
    if (useT) f.trades = [];
    if (useA) f.regions = [];
    if (soon) f.days = 14;
    var found = N.mine(N.filter(all(), f, p), p, { trades: useT, areas: useA }), far = '9999';
    var rows = open ? N.rank(found, p) : found.sort(function (a, b) { return (a.deadline || far).localeCompare(b.deadline || far); }).map(function (t) { return { t: t }; });
    var lim = Math.max(20, +q.n || 20);
    var qs = function (o) { var x = Object.assign({ ask: ask, t: mineT ? '1' : '0', a: mineA ? '1' : '0', s: soon ? '1' : '0' }, o); return '#/find?' + Object.keys(x).filter(function (k) { return x[k] !== ''; }).map(function (k) { return k + '=' + encodeURIComponent(x[k]); }).join('&'); };
    var chip = function (on, label, link, dis) { return '<a class="schip' + (dis ? ' off' : '') + '" role="button" aria-pressed="' + on + '" href="' + link + '">' + (on ? I('check', 'ico-s') : '') + esc(label) + '</a>'; };
    var lockChip = function (label) { return '<button type="button" class="schip locked" data-lock="mine">' + I('user', 'ico-s') + esc(label) + '</button>'; };
    var html = '<h1 class="s-h1">Find work</h1>' +
      '<form class="sfind" role="search" id="sfind"><label class="sr" for="fq">Search tenders</label><div class="search">' + I('search') + '<input class="field big" id="fq" name="ask" type="search" maxlength="200" autocomplete="off" placeholder="Search tenders" value="' + esc(ask) + '"></div><button class="btn y big" type="submit">Search</button></form>' +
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
    // the filters that are on, in words (batch C2: "Closing in 2 weeks" says it is on here as well as on its chip)
    var on = [mineT ? 'in your trades' : '', mineA ? 'in your area' : '', soon ? 'closing in the next 2 weeks' : ''].filter(Boolean);
    var totalOpen = U.openList().length;   // batch F: say which count this is
    html += '<p class="count" id="count" role="status">' + N.plural(rows.length, 'open tender') + (on.length ? ' ' + N.list(on) + (rows.length !== totalOpen ? ' (of ' + totalOpen + ' open in all)' : '') : ' in all, every trade and area') + (rows.length > 1 ? (open ? ', best fit first' : ', closing soonest first') : '') + '</p>';
    html += rows.length ? rows.slice(0, lim).map(function (x) { return U.card(x.t); }).join('') : '<div class="empty"><b>Nothing open matches.</b><br>Try fewer words, or turn off a filter.</div>';
    if (rows.length > lim) html += '<a class="btn line-y big block more" href="' + qs({ n: lim + 20 }) + '">Show more</a>';
    return html + BS.usedBonus();
  }, mount: function (el) {
    /* A tapped filter chip shows its new state at once, before the list is drawn again (batch C2) */
    el.querySelectorAll('.schips a.schip[aria-pressed]').forEach(function (a) {
      a.addEventListener('click', function () { a.setAttribute('aria-pressed', String(a.getAttribute('aria-pressed') !== 'true')); });
    });
    el.querySelector('#sfind').addEventListener('submit', function (e) { e.preventDefault(); var v = el.querySelector('#fq').value.trim(); BS.go('/find' + (v ? '?ask=' + encodeURIComponent(v) : '')); });
  } });
})();
