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
  function supplierLoc(s) {
    var r = s.regions.map(function (x) { return x[0]; }).filter(function (x) { return x !== 'UK-wide'; });
    if (!r.length) return 'UK-wide';
    if (r.length === 1) return r[0];
    return r.every(function (x) { return BS.ENGLAND.indexOf(x) >= 0; }) ? 'England (Multiple regions)' : 'UK (Multiple regions)';
  }
  BS.route('/companies', {
    title: 'Companies', tab: 'more', tabs: compTabs, needs: ['suppliers'], cls: 'companies',
    wide: true, split: { allow: [COMPANY_RE], needs: ['awards'], empty: 'No supplier matches.' },
    view: function (ctx) {
      var f = state('companyFilters'), q = (f.q || '').trim().toLowerCase();
      var head = BS.head('Companies', BS.dataTag()) + '<p class="lede">Directory of contract-winning suppliers from public award notices.</p>' +
        '<form id="cs" role="search"><div class="search">' + I('search') + '<input class="field" id="q" type="search" placeholder="Search suppliers, trades or regions" value="' + esc(f.q || '') + '" aria-label="Search suppliers"></div></form>' +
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
      if (f.sort === 'value') rows = rows.slice().sort(function (a, b) { return b.total - a.total; });
      else if (f.sort === 'name') rows = rows.slice().sort(function (a, b) { return a.name.localeCompare(b.name); });
      var pg = BS.page(rows, ctx, 25);
      return head + '<div class="row metar"><span class="grow">' + rows.length.toLocaleString('en-GB') + ' supplier profile' + (rows.length === 1 ? '' : 's') + '</span><select class="field slim sortsel" data-f="sort" aria-label="Sort">' + BS.options([['', 'Sort: Awards (high–low)'], ['value', 'Sort: Value (high–low)'], ['name', 'Sort: Name (A–Z)']], f.sort) + '</select></div>' +
        (rows.length ? pg.rows.map(function (s) {
          return compCard({ name: s.name, chips: s.trades.slice(0, 2).map(function (t) { return BS.shortTrade(t[0]); }), loc: supplierLoc(s), value: s.counted ? BS.money(s.total) : '£—', n: s.awards, href: '#/company/' + BS.id(s.id) });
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
      var tabs = '<div class="seg four ptabs">' + [['overview', 'Overview'], ['awards', 'Awards'], ['buyers', 'Buyers'], ['trades', 'Trades & regions']].map(function (t) { return '<a href="#' + base + '?v=' + t[0] + '"' + (view === t[0] ? ' aria-current="page"' : '') + '>' + t[1] + '</a>'; }).join('') + '</div>';
      var stats = function (v, n, first) { return '<div class="stats"><div><span class="l">Awarded value (total)</span><b class="n">' + v + '</b></div><div><span class="l">Awards count</span><b class="n">' + n + '</b></div><div><span class="l">First award</span><b class="n">' + first + '</b></div></div>'; };
      var arow = function (href, t, meta, v, src) { return '<div class="arow">' + I('doc') + '<a class="grow plain" href="' + href + '"><b class="clip">' + esc(t) + '</b><span class="sub">' + esc(meta) + '</span></a><span class="aval"><b>' + esc(v) + '</b><a class="u" href="' + BS.href(src) + '"' + (BS.isExt(src) ? ' target="_blank" rel="noopener"' : '') + '>Source details ' + I('chev', 'ico-xs') + '</a></span></div>'; };
      var two = function (buyersLine, trades, regions) { return '<div class="grid-2 two"><section class="card tight">' + I('people', 'ico') + '<b>Buyers worked with</b><span class="small">' + buyersLine + '</span></section><section class="card tight">' + I('pin', 'ico') + '<b>Trades &amp; regions</b><span class="small"><b>Trades:</b> ' + trades + '</span><span class="small"><b>Regions:</b> ' + regions + '</span></section></div>'; };
      var basis = 'Based on similar public awards; not a prediction of who will bid.';
      var rivalsCard = function (chips, tag) { return '<section class="card hl rivals"><div class="row top-align">' + I('barchart', 'ico y') + '<div class="grow"><div class="row"><b class="grow">Likely competitors</b>' + tag + '</div><p class="small" style="margin:4px 0 8px">' + basis + '</p><div class="cchips">' + chips + '</div></div></div></section>'; };
      var won = BS.data.awards.filter(function (a) { return a.supplier_ids.indexOf(s.id) >= 0; });
      var shown = won.filter(function (a) { return (!f.trade || a.trades.indexOf(f.trade) >= 0) && (!f.area || a.regions.indexOf(f.area) >= 0); });
      var myTrades = s.trades.map(function (t) { return t[0]; }), myRegions = s.regions.map(function (r) { return r[0]; });
      var rivals = BS.data.suppliers.filter(function (x) { return x.id !== s.id && x.trades.some(function (t) { return t[0] === myTrades[0]; }) && x.regions.some(function (r) { return r[0] === myRegions[0]; }); }).slice(0, 6);
      basis = 'Inferred by Bidly: other suppliers in the award notices that share this supplier\u2019s main trade (' + (myTrades[0] ? BS.shortTrade(myTrades[0]) : 'not tagged') + ') and main region (' + (myRegions[0] || 'not stated') + '). Not a prediction of who will bid.';
      var out = BS.back('/companies', 'Companies') + BS.head(s.name, BS.dataTag({ live: 'As published' })) + '<p class="lede">Award data as published in public award notices.</p>' +
        stats(s.counted ? BS.moneyShort(s.total) : '£—', s.awards, BS.date((s.first || '').slice(0, 7))) + tabs;
      var awardsCard = '<section class="card ahist"><h2>Award history</h2><p class="small muted" style="margin:2px 0 10px">Contract awards found in public award notices.</p>' +
        '<div class="grid-2"><select class="field slim" data-f="trade" aria-label="Trade">' + BS.options(myTrades.map(function (t) { return [t, 'Trade: ' + BS.shortTrade(t)]; }), f.trade, 'Trade: All') + '</select><select class="field slim" data-f="area" aria-label="Region">' + BS.options(myRegions.map(function (r) { return [r, 'Region: ' + r]; }), f.area, 'Region: All') + '</select></div>' +
        '<p class="rtitle"><b>Recent awards</b> <span class="muted">(' + shown.length + ')</span></p>' +
        (shown.length ? '<div class="awlist">' + shown.slice(0, 12).map(function (a) { return arow('#/award/' + BS.id(a.id), a.title, 'Awarded: ' + BS.awardDate(a) + ' | Region: ' + a.regions.join(', '), a.value ? BS.moneyShort(a.value) : '£—', a.url); }).join('') + '</div>' : '<div class="empty small">No award matches these filters.</div>') + '</section>';
      var buyersList = '<section class="card"><h3>Buyers worked with</h3><div class="list flat" style="margin-top:8px">' + s.buyers.map(function (b) { return '<a href="#/buyers?q=' + encodeURIComponent(b[0]) + '"><span class="grow"><b class="clip">' + esc(b[0]) + '</b></span><span class="small">' + b[1] + ' award' + (b[1] === 1 ? '' : 's') + '</span>' + I('chev', 'chev') + '</a>'; }).join('') + '</div></section>';
      var twoCards = two(s.buyers.length + (s.buyers.length >= 8 ? ' or more' : '') + ' buyer' + (s.buyers.length === 1 ? '' : 's'), esc(s.trades.slice(0, 4).map(function (t) { return BS.shortTrade(t[0]); }).join(', ') || '—'), esc(myRegions.slice(0, 4).join(', ') || '—'));
      var rc = rivalsCard(rivals.length ? rivals.slice(0, 2).map(function (r) { return '<a class="chip outline sm" href="#/company/' + BS.id(r.id) + '">' + esc(r.name) + '</a>'; }).join('') + (rivals.length > 2 ? '<span class="chip outline sm" title="' + esc(rivals.slice(2).map(function (r) { return r.name; }).join(', ')) + '">+' + (rivals.length - 2) + ' more</span>' : '') : '<span class="small muted">None found in the award notices.</span>', BS.prov('inf'));
      var tradesCard = '<section class="card"><h3>Trades &amp; regions</h3><p class="small" style="margin:6px 0"><b>Trades:</b> ' + esc(s.trades.map(function (t) { return BS.shortTrade(t[0]) + ' (' + t[1] + ')'; }).join(', ') || '—') + '</p><p class="small" style="margin:0"><b>Regions:</b> ' + esc(s.regions.map(function (r) { return r[0] + ' (' + r[1] + ')'; }).join(', ') || '—') + '</p></section>';
      if (view === 'overview') out += twoCards + rc + tradesCard;
      else if (view === 'buyers') out += buyersList;
      else if (view === 'trades') out += tradesCard;
      else out += awardsCard + twoCards + rc;
      return out + (won[0] ? '<a class="btn y block big srcbtn" href="' + BS.href(won[0].url) + '" target="_blank" rel="noopener">' + I('doc') + 'View source notice</a>' : '');
    },
    mount: function (el) {
      el.addEventListener('change', function (e) { var k = e.target.getAttribute('data-f'); if (!k) return; var f = state('profileFilters'); f[k] = e.target.value; BS.set('profileFilters', f); BS.redraw(); });
    }
  });
})();
