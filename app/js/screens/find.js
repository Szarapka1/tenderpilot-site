/* Find work: one search box read by the Ask reader, a row of trade chips (batch K), a row of job sizes (batch M), basic
   filters (my trades, my area, closing soon) and tender cards with Nudge's verdict, best first (N.rank: Bid, Maybe, Skip;
   real jobs before frameworks). Searching is open without an account. */
(function () {
  'use strict';
  var BS = window.BS, N = BS.nudge, U = BS.ui, esc = BS.esc;
  var all = U.all, nmark = U.nmark, unlocked = U.unlocked;

  /* Batch K (Shane, 20 Dec 2026, 10:40 PM: "on the find work there should be quick selects to filter by trade"). The chips
     are the trade categories the data has (meta.json trades, from the service's taxonomy); the ones Shane named come first,
     in his order, the rest follow in the data's order. A name with no category in the data gets no chip. */
  var FIRST = ['roofing', 'groundworks', 'electrical', 'mechanical', 'scaffolding', 'joinery', 'plastering', 'painting', 'demolition', 'civils', 'landscaping', 'building'];
  function tradeSlugs() {
    var have = ((BS.data.meta || {}).trades || []).map(function (x) { return x[0]; });
    return FIRST.filter(function (s) { return have.indexOf(s) >= 0; }).concat(have.filter(function (s) { return FIRST.indexOf(s) < 0; }));
  }
  /* THE RULE: the trade filter has one source at a time, kept in the address like the other filters.
       tr=a,b   the trades picked on the chips (a tender in any of them); My trades is off
       tr=all   every trade ("All" pressed)
       no tr    as before: My trades (on by default for a member with trades), else a trade typed in the search
     Picking a chip turns My trades off; turning My trades on clears the chips; All clears both. Area, typed size and words,
     and Closing in 2 weeks apply on top. */
  function picked(q, slugs) {
    if (q.tr === 'all') return { all: true, list: [] };
    var want = String(q.tr || '').split(',');
    return { all: false, list: slugs.filter(function (s) { return want.indexOf(s) >= 0; }) };
  }
  function orWords(words) { return words.length < 2 ? words[0] || '' : words.slice(0, -1).join(', ') + ' or ' + words[words.length - 1]; }
  var rowX = 0;   // where the trade row was scrolled to, so a tap does not send it back to the start
  /* Batch M: job size, one at a time, kept in the address as z= like the other filters. It stands in for a size typed in
     the search. A size leaves out tenders that publish no value (said in the count line). */
  var SIZES = [['s', 'Up to \u00a350k', '', '50000'], ['m', '\u00a350k to \u00a3250k', '50000', '250000'], ['l', '\u00a3250k to \u00a31m', '250000', '1000000'], ['x', 'Over \u00a31m', '1000000', '']];
  function sizeOf(q) { return SIZES.filter(function (z) { return z[0] === q.z; })[0] || null; }
  /* Batch N: the size chosen in set-up is the chip that is on when Find work opens (the row said "Any size" to a member who
     had picked "Up to \u00a350k"). It hides nothing, so the count is still Home's: a tender whose value is outside it is a Skip and
     comes last, and the line under the count says so. In the address: nothing or z=mine is the set-up's size, z=any is Any
     size, z=s, m, l, x a size picked here, which does leave the others out. */
  function mySize(p) {
    if (!p.min && !p.max) return null;
    return SIZES.filter(function (z) { return String(z[2]) === String(p.min || '') && String(z[3]) === String(p.max || ''); })[0] || ['own', (p.min ? BS.moneyShort(+p.min) : '\u00a30') + ' to ' + (p.max ? BS.moneyShort(+p.max) : 'any size'), p.min, p.max];
  }

  /* Batch M2: a link may carry the search as q= (as #/find?q=framework) or ask= (what the search box writes): both search. */
  BS.route('/find', { cls: 'find', tab: 'find', title: 'Find work', needs: ['bid-cards'], view: function (ctx) {
    var q = ctx.query, open = unlocked(), p = open ? BS.prefs() : { trades: [], areas: [], min: '', max: '', home: '', reach: '' }, ask = (q.ask || q.q || '').trim(), parsed = ask ? N.parseAsk(ask, BS.data.meta) : null;
    var useAsk = parsed && N.isSearch(parsed), words = ask && !useAsk ? ask : '';
    if (useAsk && parsed.f.mine && !open) { parsed.unknown.push('\u201cmy area\u201d and \u201cmy trades\u201d need a free account'); parsed.f.mine = false; parsed.f.canBid = false; }
    var slugs = tradeSlugs(), pk = picked(q, slugs), chose = pk.all || pk.list.length > 0;
    var mineT = chose ? false : q.t != null ? q.t === '1' : (!ask && p.trades.length > 0), mineA = q.a != null ? q.a === '1' : (!ask && p.areas.length > 0), soon = q.s === '1';
    if (!open) { mineT = false; mineA = false; }
    var fell = useAsk ? N.fallback(all(), parsed, p) : null;   // batch S
    var f = useAsk ? Object.assign({}, fell || parsed.f) : { trades: [], regions: [], q: words.toLowerCase() };
    // batch G: My trades and My area are applied by N.mine, the one function Home's briefing counts with (in place of
    // any trade or place typed, as before)
    var useT = mineT && p.trades.length > 0, useA = mineA && p.areas.length > 0;
    if (useT || chose) f.trades = pk.list;   // My trades or the chips stand in for a trade typed in the search
    if (useA) f.regions = [];
    if (soon) f.days = 14;
    /* 28 Dec 2026: r= a region (or "none": no region named) and tg=1 (only notices with a trade tag): the map's links, so its list is what it counted. */
    var reg = q.r === 'none' || ((BS.data.meta || {}).regions || []).indexOf(q.r) >= 0 ? q.r : '';
    if (reg) { mineA = false; useA = false; f.regions = reg === 'none' ? [] : [reg]; }
    var kept = function (rows) { return rows.filter(function (t) { return (reg !== 'none' || BS.noRegion(t)) && (!reg || q.tg !== '1' || t.trades.length > 0); }); };
    var size = sizeOf(q), own = open ? mySize(p) : null, plain = !ask && q.t == null && q.a == null && q.tr == null;
    var useS = !!own && !size && (q.z === 'mine' || (q.z == null && plain));
    if (size) { f.min = size[2]; f.max = size[3]; }
    var found = kept(N.mine(N.filter(all(), f, p), p, { trades: useT, areas: useA })), far = '9999';
    // batch K: each chip's number is the list with that trade alone picked (every other filter as it is now); All's, no trade
    var base = kept(N.mine(N.filter(all(), Object.assign({}, f, { trades: [] }), p), p, { trades: false, areas: useA })), counts = N.tradeCounts(base, slugs);
    var anyTrade = useT || f.trades.length > 0;
    var rows = open ? N.rank(found, p) : found.map(function (t) { var d = N.days(t); return { t: t, last: U.verdict(t).v === 'no-go' ? 2 : d != null && d <= 2 ? 1 : 0 }; }).sort(function (a, b) { return a.last - b.last || (a.t.deadline || far).localeCompare(b.t.deadline || far); });   // batch N: work there is time to bid for first; closing in a day or two next; a Skip never tops the list
    var lim = Math.max(20, +q.n || 20);
    var qs = function (o) { var x = Object.assign({ ask: ask, t: mineT ? '1' : '0', a: mineA ? '1' : '0', s: soon ? '1' : '0', tr: pk.all ? 'all' : pk.list.join(','), z: size ? size[0] : useS ? 'mine' : own && q.z === 'any' ? 'any' : '', r: reg, tg: reg && q.tg === '1' ? '1' : '' }, o); return '#/find?' + Object.keys(x).filter(function (k) { return x[k] !== ''; }).map(function (k) { return k + '=' + encodeURIComponent(x[k]); }).join('&'); };
    var chip = function (on, label, link, dis) { return '<a class="schip' + (dis ? ' off' : '') + '" role="button" aria-pressed="' + on + '" href="' + link + '">' + (on ? I('check', 'ico-s') : '') + esc(label) + '</a>'; };
    var tchip = function (s) {
      var on = pk.list.indexOf(s) >= 0, next = on ? pk.list.filter(function (x) { return x !== s; }) : slugs.filter(function (x) { return x === s || pk.list.indexOf(x) >= 0; });
      return '<a class="schip tchip' + (!on && !counts[s] ? ' off' : '') + '" role="button" aria-pressed="' + on + '" href="' + qs({ tr: next.length ? next.join(',') : 'all', t: '0' }) + '" title="' + esc(BS.tradeName(s)) + '" data-trade="' + esc(s) + '">' + (on ? I('check', 'ico-s') : '') + esc(BS.shortTrade(s)) + '<span class="n">' + counts[s] + '</span></a>';
    };
    var tradeRow = '<div class="schips tchips" id="tchips" role="group" aria-label="Trades"><a class="schip tchip all" role="button" aria-pressed="' + !anyTrade + '" href="' + qs({ tr: 'all', t: '0' }) + '">All trades<span class="n">' + base.length + '</span></a>' + slugs.map(tchip).join('') + '</div>';
    var sizeRow = '<div class="schips tchips zchips" id="zchips" role="group" aria-label="Job size"><a class="schip" role="button" aria-pressed="' + (!size && !useS) + '" href="' + qs({ z: own ? 'any' : '' }) + '">Any size</a>' +
      SIZES.concat(own && own[0] === 'own' ? [own] : []).map(function (z) { var isOwn = own && own[0] === z[0], on = size ? size[0] === z[0] : useS && isOwn; return '<a class="schip" role="button" aria-pressed="' + on + '" data-size="' + z[0] + '" href="' + qs({ z: on ? (own ? 'any' : '') : isOwn ? 'mine' : z[0] }) + '">' + (on ? I('check', 'ico-s') : '') + esc(z[1]) + '</a>'; }).join('') + '</div>';
    var lockChip = function (label) { return '<button type="button" class="schip locked" data-lock="mine">' + I('user', 'ico-s') + esc(label) + '</button>'; };
    var html = '<h1 class="s-h1">Find work</h1>' +
      '<form class="sfind" role="search" id="sfind"><label class="sr" for="fq">Search tenders</label><div class="search">' + I('search') + '<input class="field big" id="fq" name="ask" type="search" maxlength="200" autocomplete="off" placeholder="Search tenders" value="' + esc(ask) + '"></div><button class="btn y big" type="submit">Search</button></form>' + tradeRow + sizeRow +
      '<div class="schips" aria-label="Filters">' + (open ? chip(mineT, 'My trades', qs({ t: mineT ? '0' : '1', tr: '' }), !p.trades.length) + chip(mineA, 'My area', qs({ a: mineA ? '0' : '1' }), !p.areas.length) : lockChip('My trades') + lockChip('My area')) + chip(soon, 'Closing in 2 weeks', qs({ s: soon ? '0' : '1' })) + (reg ? chip(true, reg === 'none' ? 'No region named' : reg, qs({ r: '', tg: '' })) : '') + (ask || soon || chose || size || reg ? '<a class="schip clear" href="#/find?t=0&a=0' + (own ? '&z=any' : '') + '">Clear</a>' : '') + '</div>';
    if (parsed) {
      var bits = N.readAs(parsed);
      html += '<div class="readas" id="readas">' + nmark() + '<div><p><b>' + (useAsk && (!fell || fell.unfound) ? 'Nudge read this as:' : 'Nudge searched the words:') + '</b> ' + esc(fell && !fell.unfound ? N.quoted(fell.words) : useAsk ? bits.join(' \u00b7 ') || 'every open tender' : '\u201c' + ask + '\u201d') + '</p>' +
        (fell ? '<p class="small" id="fellback">' + esc(N.fellBack(parsed, fell)) + '</p>' : parsed.notes.map(function (n) { return '<p class="tiny muted">' + esc(n) + '</p>'; }).join('')) +
        (parsed.unknown.length ? '<p class="tiny muted">Not used: ' + esc(parsed.unknown.join('; ')) + '.</p>' : '') +
        (!useAsk ? '<p class="tiny muted">' + N.SMARTER + ': for now Nudge turns trades, places, sizes and dates into filters, and searches any other words in the notice text.</p>' : '') +
        ((mineT || mineA) && useAsk ? '<p class="tiny muted">Your own trades or area are also applied. Tap them above to turn them off.</p>' : '') +
        (chose && useAsk && !fell && parsed.f.trades.length ? '<p class="tiny muted">The trades picked above are used in place of the trade typed.</p>' : '') +
        (size && useAsk && (parsed.f.min || parsed.f.max) ? '<p class="tiny muted">The job size picked above is used in place of the size typed.</p>' : '') + '</div></div>';
    }
    if (!open && !ask) html += '<p class="small muted">Searching is free without an account. <a class="link y" href="#/signup?next=' + encodeURIComponent('#/find') + '">Sign up free</a> and Nudge puts the work that fits you first.</p>';
    else if (!p.trades.length && !p.areas.length && !ask) html += '<p class="small muted">Tip: <a class="link y" href="#/start?s=1">tell Nudge your trade and area</a> to see what fits first.</p>';
    // the filters that are on, in words (batch C2: "Closing in 2 weeks" says it is on here as well as on its chip)
    var on = [mineT ? 'in your trades' : '', pk.list.length ? 'in ' + orWords(pk.list.map(N.lowTrade)) : '', mineA ? 'in your area' : '', reg ? (reg === 'none' ? 'naming no region' : 'in ' + N.place(reg)) : '', reg && q.tg === '1' ? 'with a trade tag' : '', size ? size[1].replace(/^Up/, 'up').replace(/^Over/, 'over') : '', soon ? 'closing in the next 2 weeks' : ''].filter(Boolean);
    var typed = !!ask, totalOpen = U.openList().length;   // batch P: a typed search is a filter too ("1 open tender in all, every trade and area" stood under "Roofing, Yorkshire")
      // batch F: say which count this is
    html += '<p class="count" id="count" role="status">' + N.plural(rows.length, 'open tender') + (on.length ? ' ' + N.list(on) + (rows.length !== totalOpen ? ' (of ' + totalOpen + ' open in all)' : '') : typed ? ' for this search (of ' + totalOpen + ' open in all)' : ' in all, every trade and area') + (rows.length > 1 ? (open ? ', best fit first' : ', closing soonest first (closing in a day or two, then Skip, come last)') : '') + '</p>';
    /* batch M: an area filter takes only notices that name the area; say how many name no region at all */
    if (useA || (f.regions.length && !reg)) {
      var noReg = N.mine(N.filter(all(), Object.assign({}, f, { regions: [] }), p), p, { trades: useT, areas: false }).filter(BS.noRegion).length;
      if (noReg) html += '<p class="small muted" id="noregion">' + N.plural(noReg, 'more open tender names', 'more open tenders name') + ' no region, so ' + (useA ? 'My area' : 'a region search') + ' leaves ' + (noReg === 1 ? 'it' : 'them') + ' out.' + (useA ? ' <a class="link y" href="' + qs({ a: '0' }) + '">Turn off My area</a>' : '') + '</p>';
    }
    if (own && !size && open) {
      var oname = own[1].replace(/^Up/, 'up').replace(/^Over/, 'over'), nout = rows.filter(function (x) { return N.sizeFit(x.t, N.cardOf(x.t, BS.data['bid-cards']), p) === 'out'; }).length;
      html += '<p class="small muted" id="mysize">' + (useS ? 'Your job size (' + esc(oname) + ') is on: ' + (nout ? nout + ' outside it ' + (nout === 1 ? 'is a Skip and comes' : 'are Skips and come') + ' last.' : 'none here is outside it.') : 'The verdicts still use your job size (' + esc(oname) + ').') +
        ' <a class="link y" href="#/start?s=3">Change it</a></p>';
    }
    if (size) {
      var noVal = N.mine(N.filter(all(), Object.assign({}, f, { min: '', max: '' }), p), p, { trades: useT, areas: useA }).filter(function (t) { return !t.value; }).length;
      if (noVal) html += '<p class="small muted" id="novalue">' + N.plural(noVal, 'more open tender publishes', 'more open tenders publish') + ' no value, so a job size leaves ' + (noVal === 1 ? 'it' : 'them') + ' out.</p>';
    }
    html += rows.length ? rows.slice(0, lim).map(function (x) { return U.card(x.t); }).join('') : '<div class="empty" id="noresults"><b>Nothing open matches.</b><br>Try fewer words, or turn off a filter.' + (pk.list.length ? '<br><a class="link y" href="' + qs({ tr: 'all', t: '0' }) + '">Show every trade</a>' : '') + '</div>';
    if (rows.length > lim) html += '<a class="btn line-y big block more" href="' + qs({ n: lim + 20 }) + '">Show more</a>';
    return html + BS.usedBonus();
  }, mount: function (el) {
    /* A tapped filter chip shows its new state at once, before the list is drawn again (batch C2) */
    el.querySelectorAll('.schips a.schip[aria-pressed]:not(.all)').forEach(function (a) {
      a.addEventListener('click', function () { a.setAttribute('aria-pressed', String(a.getAttribute('aria-pressed') !== 'true')); });
    });
    var row = el.querySelector('#tchips'), first = row && row.querySelector('.tchip:not(.all)[aria-pressed="true"]');
    if (row) {   // batch K: with no trade picked the row starts at All; with one picked it stays where it was scrolled to, and a
      // link with a trade picked past the edge shows that chip
      var x = first ? first.offsetLeft - row.offsetLeft : 0;
      rowX = row.scrollLeft = !first ? 0 : rowX || (x + first.offsetWidth > row.clientWidth ? x - parseFloat(getComputedStyle(row).paddingLeft) : 0);
      row.addEventListener('scroll', function () { rowX = row.scrollLeft; }, { passive: true });
    }
    el.querySelector('#sfind').addEventListener('submit', function (e) { e.preventDefault(); var v = el.querySelector('#fq').value.trim(); BS.go('/find' + (v ? '?ask=' + encodeURIComponent(v) : '')); });
  } });
})();
