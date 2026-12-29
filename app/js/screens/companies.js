/* Companies that win public work, and one supplier's profile (More > Companies). Award data as published; likely
   competitors are Inferred and say so. */
(function () {
  'use strict';
  var BS = window.BS, esc = BS.esc;
  var state = BS.awardState, COMPANY_RE = /^\/company\/[^/]+$/;

  // ── companies ──
  var compTabs = function () { return BS.intelTabs('/companies'); };
  function compCard(m) {
    return '<article class="card ccard"><div class="row top-align"><span class="itile">' + I('scaffold') + '</span><div class="grow"><div class="row top-align"><h3 class="grow">' + esc(m.name) + '</h3>' + (m.tag || '') + '</div>' +
      '<div class="cchips">' + m.chips.map(function (c) { return '<span class="chip outline sm">' + esc(c) + '</span>'; }).join('') + '<span class="cloc">' + I('pin', 'ico-s') + esc(m.loc) + '</span></div></div></div><hr class="rule">' +
      '<div class="row cfoot"><span><span class="l">Awarded value (total)</span><b class="n">' + esc(m.value) + '</b></span><i class="vsep tall"></i><span class="grow"><span class="l">Awards count</span><b class="n">' + m.n + '</b></span>' +
      '<a class="btn y s" href="' + m.href + '">View profile ' + I('chev') + '</a></div></article>';
  }
  /* Batch M3: a supplier's total in words. Its total is the sum of the awards it won alone with a counted value (the
     export's rule, BS.shareKind "own"); with none of those, say what it has instead, never a dash. */
  BS.companyTotalText = function (s, short) {
    if (s.counted) return (short ? BS.moneyShort : BS.money)(s.total);
    return s.ceilings ? 'Framework places only' : s.shared ? 'Shared awards only' : 'Value not published';
  };
  /* The profile's figures, worked out from the award rows it lists (so the header always equals its rows): the total
     and its count, and how many rows are left out of the total and why. */
  BS.companySums = function (rows) {
    var out = { total: 0, counted: 0, ceiling: 0, shared: 0, unpublished: 0, other: 0, first: '', last: '' };
    rows.forEach(function (a) {
      var k = BS.shareKind(a);
      if (k === 'own') { out.total += a.value; out.counted++; } else out[k]++;
      if (a.date && (!out.first || a.date < out.first)) out.first = a.date;
      if (a.date > out.last) out.last = a.date;
    });
    return out;
  };
  /* Likely competitors (batch M3): the companies that won the most awards in this company's main trade and main region,
     counted from the award rows, never the company itself. */
  BS.companyRivals = function (id, trade, region, awards, most) {
    var n = {}, names = {};
    if (!trade) return [];
    awards.forEach(function (a) {
      if (a.trades.indexOf(trade) < 0 || (region && a.regions.indexOf(region) < 0)) return;
      a.supplier_ids.forEach(function (x, i) { if (x === id) return; n[x] = (n[x] || 0) + 1; names[x] = a.suppliers[i]; });
    });
    return Object.keys(n).sort(function (a, b) { return n[b] - n[a] || (a < b ? -1 : 1); }).slice(0, most || 6).map(function (x) { return { id: x, name: names[x], n: n[x] }; });
  };
  /* 28 Dec 2026: with a trade picked, or typed ("roofing" put Kier and Turner & Townsend on top, by all their awards), the firms whose main trade it
     is come first, then the most awards in that trade; the card says how many. */
  BS.inTrade = function (s, trade) { var x = s.trades.filter(function (t) { return t[0] === trade; })[0]; return x ? x[1] : 0; };
  BS.byTrade = function (trade) { return function (a, b) { var m = function (s) { return s.trades[0] && s.trades[0][0] === trade ? 1 : 0; }; return m(b) - m(a) || BS.inTrade(b, trade) - BS.inTrade(a, trade) || b.awards - a.awards; }; };
  function supplierLoc(s) {
    var r = s.regions.map(function (x) { return x[0]; }).filter(function (x) { return x !== 'UK-wide'; });
    if (!r.length) return 'No region named';
    if (r.length === 1) return r[0];
    return r.every(function (x) { return BS.ENGLAND.indexOf(x) >= 0; }) ? 'England (Multiple regions)' : 'UK (Multiple regions)';
  }
  BS.route('/companies', {
    title: 'Companies', tab: 'more', tabs: compTabs, needs: ['suppliers'], cls: 'companies',
    wide: true, split: { allow: [COMPANY_RE], needs: ['awards'], empty: 'No supplier matches.' },
    view: function (ctx) {
      var f = state('companyFilters'), q = (f.q || '').trim().toLowerCase();
      var head = BS.head('Companies', BS.dataTag()) + '<p class="lede">Directory of contract-winning suppliers from public award notices.</p>' +
        '<form id="cs" class="srow" role="search"><div class="search grow">' + I('search') + '<input class="field" id="q" type="search" placeholder="Search suppliers, trades or regions" value="' + esc(f.q || '') + '" aria-label="Search suppliers"></div><button class="btn y" type="submit">Search</button></form>' +
        '<div class="grid-3 cfil"><select class="field slim' + (f.trade ? ' set' : '') + '" data-f="trade" aria-label="Trade">' + BS.tradeOptions(f.trade, 'Trade') + '</select><select class="field slim' + (f.area ? ' set' : '') + '" data-f="area" aria-label="Region">' + BS.regionOptions(f.area, 'Region') + '</select>' +
        '<select class="field slim' + (f.min ? ' set' : '') + '" data-f="min" aria-label="Awards count">' + BS.options([['2', '2 or more'], ['5', '5 or more'], ['10', '10 or more']], f.min, 'Awards count') + '</select></div>';
      var trades = BS.data.meta.trades;
      var rows = BS.data.suppliers.filter(function (s) {
        if (q) {
          var hay = s.name + ' ' + s.trades.map(function (t) { var x = trades.filter(function (y) { return y[0] === t[0]; })[0]; return x ? x[1] : t[0]; }).join(' ') + ' ' + s.regions.map(function (r) { return r[0]; }).join(' ');
          if (hay.toLowerCase().indexOf(q) < 0) return false;
        }
        if (f.trade && !s.trades.some(function (t) { return t[0] === f.trade; })) return false;
        if (f.area && !s.regions.some(function (r) { return r[0] === f.area; })) return false;
        if (f.min && s.awards < +f.min) return false;
        return true;
      });
      var typed = q ? BS.reader.parse(q, BS.data.meta).f.trades : [], tr = f.trade || (typed.length === 1 ? typed[0] : '');
      if (!f.sort && tr) rows = rows.slice().sort(BS.byTrade(tr));
      if (f.sort === 'value') rows = rows.slice().sort(function (a, b) { return b.total - a.total; });
      else if (f.sort === 'name') rows = rows.slice().sort(function (a, b) { return a.name.localeCompare(b.name); });
      var pg = BS.page(rows, ctx, 25);
      return head + '<div class="row metar"><span class="grow">' + rows.length.toLocaleString('en-GB') + ' supplier profile' + (rows.length === 1 ? '' : 's') + '</span><select class="field slim sortsel" data-f="sort" aria-label="Sort">' + BS.options([['', tr ? 'Sort: ' + BS.shortTrade(tr) + ' firms first' : 'Sort: Awards (high–low)'], ['value', 'Sort: Value (high–low)'], ['name', 'Sort: Name (A–Z)']], f.sort) + '</select></div>' +
        (rows.length ? pg.rows.map(function (s) {
          return compCard({ name: s.name, chips: tr && BS.inTrade(s, tr) ? [BS.shortTrade(tr) + ': ' + BS.nudge.plural(BS.inTrade(s, tr), 'award')] : s.trades.slice(0, 2).map(function (t) { return BS.shortTrade(t[0]); }), loc: supplierLoc(s), value: BS.companyTotalText(s), n: s.awards, href: '#/company/' + BS.id(s.id) });
        }).join('') + BS.pager(pg, '/companies') : '<div class="empty"><b>No supplier matches.</b></div>');
    },
    mount: function (el) {
      function keep() { var f = state('companyFilters'); f.q = el.querySelector('#q').value; el.querySelectorAll('[data-f]').forEach(function (s) { f[s.getAttribute('data-f')] = s.value; }); BS.set('companyFilters', f); BS.refilter('/companies'); }
      el.addEventListener('change', function (e) { if (e.target.hasAttribute('data-f')) keep(); });
      el.querySelector('#cs').addEventListener('submit', function (e) { e.preventDefault(); keep(); });
    }
  });

  // ── supplier profile ──
  BS.route('/company/:id', {
    title: function (ctx) { var s = BS.byId('suppliers', ctx.params.id); return s ? s.name : 'Supplier profile'; }, tab: 'more', needs: ['suppliers', 'awards'], cls: 'supplier',
    view: function (ctx) {
      var s = BS.byId('suppliers', ctx.params.id);
      if (!s) return BS.back('/companies', 'Companies') + '<div class="empty"><b>This supplier is not in the directory.</b></div>';
      var view = ctx.query.v || 'awards', base = '/company/' + BS.id(ctx.params.id), f = state('profileFilters');
      var tabs = '<div class="seg four ptabs">' + [['overview', 'Overview'], ['awards', 'Awards'], ['buyers', 'Buyers'], ['trades', 'Trades & regions']].map(function (t) { return '<a data-replace href="#' + base + '?v=' + t[0] + '"' + (view === t[0] ? ' aria-current="page"' : '') + '>' + t[1] + '</a>'; }).join('') + '</div>';
      var stats = function (v, n, first) { return '<div class="stats" id="cstats"><div><span class="l">Awarded value (total)</span><b class="n" id="ctotal">' + esc(v) + '</b></div><div><span class="l">Awards count</span><b class="n">' + n + '</b></div><div><span class="l">First award</span><b class="n">' + first + '</b></div></div>'; };
      var arow = function (href, t, meta, v, why, src) { return '<div class="arow">' + I('doc') + '<a class="grow plain" href="' + href + '"><b class="clip">' + esc(t) + '</b><span class="sub">' + esc(meta) + '</span></a><span class="aval"><b>' + esc(v) + '</b>' + (why ? '<span class="tiny muted">' + esc(why) + '</span>' : '') + '<a class="u" href="' + BS.href(src) + '"' + (BS.isExt(src) ? ' target="_blank" rel="noopener"' : '') + '>Source details ' + I('chev', 'ico-xs') + '</a></span></div>'; };
      var two = function (buyersLine, trades, regions) { return '<div class="grid-2 two"><section class="card tight">' + I('people', 'ico') + '<b>Buyers worked with</b><span class="small">' + buyersLine + '</span></section><section class="card tight">' + I('pin', 'ico') + '<b>Trades &amp; regions</b><span class="small"><b>Trades:</b> ' + trades + '</span><span class="small"><b>Regions:</b> ' + regions + '</span></section></div>'; };
      var basis = 'Based on similar public awards; not a prediction of who will bid.';
      var rivalsCard = function (chips, tag) { return '<section class="card hl rivals"><div class="row top-align">' + I('barchart', 'ico y') + '<div class="grow"><div class="row"><b class="grow">Likely competitors</b>' + tag + '</div><p class="small" style="margin:4px 0 8px">' + basis + '</p><div class="cchips">' + chips + '</div></div></div></section>'; };
      var won = BS.data.awards.filter(function (a) { return a.supplier_ids.indexOf(s.id) >= 0; });
      var shown = won.filter(function (a) { return (!f.trade || a.trades.indexOf(f.trade) >= 0) && (!f.area || a.regions.indexOf(f.area) >= 0); });
      var myTrades = s.trades.map(function (t) { return t[0]; }), myRegions = s.regions.map(function (r) { return r[0]; }).filter(function (r) { return r !== 'UK-wide'; });
      var rivals = BS.companyRivals(s.id, myTrades[0], myRegions[0], BS.data.awards);
      basis = 'Inferred by Bidly: the companies that won the most ' + (myTrades[0] ? BS.shortTrade(myTrades[0]) : '') + ' awards in ' + (myRegions[0] || 'the UK') + ', this supplier\u2019s main trade and region in the award notices. Not a prediction of who will bid.';
      var sum = BS.companySums(won), since = BS.billing.awardSince();
      var left = [[sum.ceiling, 'framework ceiling'], [sum.shared, 'shared award'], [sum.unpublished, 'with no published value'], [sum.other, 'left out as far outside similar awards or not in pounds']].filter(function (x) { return x[0]; });
      var period = '<p class="small muted" id="cperiod">' + esc((sum.counted ? 'The total adds the ' + sum.counted + ' award' + (sum.counted === 1 ? '' : 's') + ' this company won alone with a published value.' : 'No award this company won alone has a published value, so there is no total.') +
        (left.length ? (sum.counted ? ' Not in it: ' : ' Its awards: ') + left.map(function (x) { return x[0] + ' ' + x[1] + (x[0] === 1 || /^with|^left/.test(x[1]) ? '' : 's'); }).join(', ') + '.' : '') +
        (BS.olderCount() ? ' These are its ' + won.length + ' awards from 2025 on' : ' These are all ' + won.length + ' awards Bidly holds for it') + (sum.first ? ', ' + BS.date(sum.first) + ' to ' + BS.date(sum.last) : '') +
        (since ? ' (the Free plan\u2019s ' + BS.billing.limits().months + '-month limit is on the Award history search only).' : '.')) + '</p>';
      var out = BS.back('/companies', 'Companies') + BS.head(s.name, BS.dataTag({ live: 'As published' })) + '<p class="lede">Award data as published in public award notices.</p>' +
        stats(sum.counted ? BS.moneyShort(sum.total) : BS.companyTotalText({ counted: 0, ceilings: sum.ceiling, shared: sum.shared }), won.length, BS.date((sum.first || '').slice(0, 7))) + BS.olderLine() + period + tabs;
      var awardsCard = '<section class="card ahist"><h2>Award history</h2><p class="small muted" style="margin:2px 0 10px">Contract awards found in public award notices.</p>' +
        '<div class="grid-2"><select class="field slim" data-f="trade" aria-label="Trade">' + BS.options(myTrades.map(function (t) { return [t, 'Trade: ' + BS.shortTrade(t)]; }), f.trade, 'Trade: All') + '</select><select class="field slim" data-f="area" aria-label="Region">' + BS.options(myRegions.map(function (r) { return [r, 'Region: ' + r]; }), f.area, 'Region: All') + '</select></div>' +
        '<p class="rtitle"><b>Recent awards</b> <span class="muted">(' + (shown.length > 12 ? 'latest 12 of ' : '') + shown.length + ')</span></p>' +
        (shown.length ? '<div class="awlist">' + shown.slice(0, 12).map(function (a) { return arow('#/award/' + BS.id(a.id), a.title, 'Awarded: ' + BS.awardDate(a) + ' | Region: ' + a.regions.join(', '), BS.awardValueText(a, true), BS.SHARE_NOTE[BS.shareKind(a)], a.url); }).join('') + '</div>' : '<div class="empty small">No award matches these filters.</div>') + '</section>';
      var buyersList = '<section class="card"><h3>Buyers worked with</h3><div class="list flat" style="margin-top:8px">' + s.buyers.map(function (b) { return '<a href="#/buyers?q=' + encodeURIComponent(b[0]) + '"><span class="grow"><b class="clip">' + esc(b[0]) + '</b></span><span class="small">' + b[1] + ' award' + (b[1] === 1 ? '' : 's') + '</span>' + I('chev', 'chev') + '</a>'; }).join('') + '</div></section>';
      var twoCards = two(s.buyers.length + (s.buyers.length >= 8 ? ' or more' : '') + ' buyer' + (s.buyers.length === 1 ? '' : 's'), esc(s.trades.slice(0, 4).map(function (t) { return BS.shortTrade(t[0]); }).join(', ') || '—'), esc(myRegions.slice(0, 4).join(', ') || '—'));
      var rc = rivalsCard(rivals.length ? rivals.slice(0, 3).map(function (r) { return '<a class="chip outline sm" href="#/company/' + BS.id(r.id) + '">' + esc(r.name) + ' (' + r.n + ')</a>'; }).join('') + (rivals.length > 3 ? '<span class="chip outline sm" title="' + esc(rivals.slice(3).map(function (r) { return r.name; }).join(', ')) + '">+' + (rivals.length - 3) + ' more</span>' : '') : '<span class="small muted">None found in the award notices.</span>', BS.prov('inf'));
      var tradesCard = '<section class="card"><h3>Trades &amp; regions</h3><p class="small" style="margin:6px 0"><b>Trades:</b> ' + esc(s.trades.map(function (t) { return BS.shortTrade(t[0]) + ' (' + t[1] + ')'; }).join(', ') || '—') + '</p><p class="small" style="margin:0"><b>Regions:</b> ' + esc(s.regions.map(function (r) { return r[0] + ' (' + r[1] + ')'; }).join(', ') || '—') + '</p></section>';
      if (view === 'overview') out += twoCards + rc + tradesCard;
      else if (view === 'buyers') out += buyersList;
      else if (view === 'trades') out += tradesCard;
      else out += awardsCard + twoCards + rc;
      return out + (won[0] ? '<a class="btn y block big srcbtn" href="' + BS.href(won[0].url) + '" target="_blank" rel="noopener">' + I('doc') + 'View source notice</a>' : '');
    },
    mount: function (el) {
      if (el.querySelector('#olderwait')) BS.addOlder(el);
      el.addEventListener('change', function (e) { var k = e.target.getAttribute('data-f'); if (!k) return; var f = state('profileFilters'); f[k] = e.target.value; BS.set('profileFilters', f); BS.redraw(); });
    }
  });
})();
