/* Screens: award history, award details, compare past awards, companies, supplier profile, buyers, buyer profile. */
(function () {
  'use strict';
  var BS = window.BS, esc = BS.esc;
  var topTabs = function (cur) { return function () { return BS.topTabs([['/tenders', 'Tenders'], ['/companies', 'Companies'], ['/awards', 'Awards'], ['/buyers', 'Buyers'], ['/costs', 'Costs']], cur); }; };
  function winner(a) { return a.suppliers.length ? a.suppliers[0] + (a.suppliers.length > 1 ? ' +' + (a.suppliers.length - 1) + ' more' : '') : 'Not named in the notice'; }
  function valueText(a) { return a.value ? BS.money(a.value) + (a.framework ? ' (framework ceiling)' : '') : 'Not published'; }
  function state(name) { return BS.get(name, {}) || {}; }

  // ── award history ──
  function awardRows(f) {
    var q = (f.q || '').trim().toLowerCase(), since = f.date ? new Date(Date.now() - (+f.date) * 864e5).toISOString().slice(0, 10) : '';
    var band = (f.value || '').split('-');
    var rows = BS.data.awards.filter(function (a) {
      if (q && (a.title + ' ' + a.buyer + ' ' + a.suppliers.join(' ')).toLowerCase().indexOf(q) < 0) return false;
      if (f.trade && a.trades.indexOf(f.trade) < 0) return false;
      if (f.area && !BS.inRegion(a, f.area)) return false;
      if (f.kind && BS.buyerKind(a.buyer_id) !== f.kind) return false;
      if (since && a.date < since) return false;
      if (f.value && (!a.value || a.value < +band[0] || (band[1] && a.value > +band[1]))) return false;
      return true;
    });
    if (f.sort === 'value') rows.sort(function (a, b) { return (b.value || 0) - (a.value || 0); });
    else if (f.sort === 'oldest') rows.sort(function (a, b) { return a.date.localeCompare(b.date); });
    return rows;
  }
  var kinds;
  BS.buyerKind = function (id) {
    if (!kinds) { kinds = {}; (BS.data.buyers || []).forEach(function (b) { kinds[b.id] = b.kind; }); }
    return kinds[id] || 'Other';
  };
  BS.route('/awards', {
    title: 'Award history', tab: 'awards', needs: ['awards', 'buyers'],
    view: function (ctx) {
      var f = state('awardFilters'), rows = awardRows(f), any = Object.keys(f).some(function (k) { return f[k] && k !== 'sort'; });
      var pg = BS.page(rows, ctx, 25);
      return BS.head('Award history', BS.liveTag()) + '<p class="lede">Past contract award notices for construction and related works across the UK.</p>' +
        '<form id="as" role="search"><div class="search">' + I('search') + '<input class="field" id="q" type="search" placeholder="Search awards (e.g. school, roof, scaffold)" value="' + esc(f.q || '') + '" aria-label="Search awards"></div></form>' +
        '<div class="grid-3" style="margin-top:10px"><label class="fl"><span>Trade</span><select class="field labelled" data-f="trade">' + BS.tradeOptions(f.trade, 'All trades') + '</select></label>' +
        '<label class="fl"><span>Area</span><select class="field labelled" data-f="area">' + BS.regionOptions(f.area, 'All areas') + '</select></label>' +
        '<label class="fl"><span>Buyer</span><select class="field labelled" data-f="kind">' + BS.options(['Councils', 'NHS', 'Education', 'Housing', 'Other'], f.kind, 'All buyers') + '</select></label></div>' +
        '<div class="grid-2" style="margin-top:8px"><label class="fl"><span>Date</span><select class="field labelled" data-f="date">' + BS.options([['90', 'Last 3 months'], ['365', 'Last 12 months'], ['730', 'Last 2 years']], f.date, 'Any time') + '</select></label>' +
        '<label class="fl"><span>Contract value</span><select class="field labelled" data-f="value">' + BS.options([['1-50000', 'Up to £50k'], ['50000-250000', '£50k to £250k'], ['250000-1000000', '£250k to £1m'], ['1000000-', 'Over £1m']], f.value, 'Any value') + '</select></label></div>' +
        '<div class="row" style="margin:10px 0"><select class="field" style="width:auto" data-f="sort" aria-label="Sort">' + BS.options([['', 'Sort: Latest first'], ['oldest', 'Sort: Oldest first'], ['value', 'Sort: Highest value']], f.sort) + '</select>' +
        '<a class="btn s" href="#/awards/compare">' + I('scales', 'ico-s') + 'Compare</a><button class="btn s" id="csv">' + I('save', 'ico-s') + 'Export</button>' + (any ? '<button class="link right" id="clear">Clear filters</button>' : '') + '</div>' +
        '<p style="margin:0 0 8px">' + rows.length.toLocaleString('en-GB') + ' award' + (rows.length === 1 ? '' : 's') + '</p>' +
        (rows.length ? pg.rows.map(function (a) {
          return '<article class="card" data-go="/award/' + BS.id(a.id) + '"><h3><a class="plain" href="#/award/' + BS.id(a.id) + '">' + esc(a.title) + '</a></h3>' +
            '<div class="meta-line">' + I('building') + '<span>Winner: <b>' + esc(winner(a)) + '</b></span></div><div class="meta-line">' + I('coins') + '<span>Award value: <b>' + valueText(a) + '</b></span></div>' +
            '<div class="meta-line">' + I('cal') + '<span>Awarded: ' + BS.date(a.date) + '</span></div><hr class="rule">' +
            '<div class="row small">' + I('pin', 'ico-s') + '<span class="grow">Trade: ' + esc(a.trades.map(BS.shortTrade).join(', ') || '—') + ' &nbsp;|&nbsp; Area: ' + esc(a.regions.join(', ')) + '</span><a class="link" href="' + esc(a.url) + '" target="_blank" rel="noopener">Source notice</a></div></article>';
        }).join('') + BS.pager(pg, '/awards')
          : '<div class="empty"><b>No awards match.</b><br>Loosen a filter or clear them.</div>');
    },
    mount: function (el) {
      function keep() { var f = state('awardFilters'); f.q = el.querySelector('#q').value; el.querySelectorAll('[data-f]').forEach(function (s) { f[s.getAttribute('data-f')] = s.value; }); BS.set('awardFilters', f); BS.refilter('/awards'); }
      el.addEventListener('change', function (e) { if (e.target.hasAttribute('data-f')) keep(); });
      el.querySelector('#as').addEventListener('submit', function (e) { e.preventDefault(); keep(); });
      var c = el.querySelector('#clear'); if (c) c.addEventListener('click', function () { BS.set('awardFilters', {}); BS.refilter('/awards'); });
      el.querySelector('#csv').addEventListener('click', function () {
        var rows = awardRows(state('awardFilters')).slice(0, 2000), out = [['Title', 'Buyer', 'Winner', 'Value (GBP)', 'Framework ceiling', 'Awarded', 'Region', 'Trades', 'Source notice']];
        rows.forEach(function (a) { out.push([a.title, a.buyer, a.suppliers.join('; '), a.value || '', a.framework ? 'Yes' : 'No', a.date, a.regions.join('; '), a.trades.map(BS.shortTrade).join('; '), a.url]); });
        BS.download('bidly-awards.csv', BS.csv(out)); BS.toast('Exported ' + rows.length + ' awards');
      });
    }
  });

  // ── award details ──
  BS.route('/award/:id', {
    title: 'Award details', tab: 'awards', needs: ['awards'],
    view: function (ctx) {
      var a = BS.byId('awards', ctx.params.id);
      if (!a) return BS.back('/awards', 'Award history') + '<div class="empty"><b>This award is not in the list.</b></div>';
      var related = BS.data.awards.filter(function (x) { return x.id !== a.id && x.trades.some(function (t) { return a.trades.indexOf(t) >= 0; }) && x.regions.some(function (r) { return a.regions.indexOf(r) >= 0; }); }).slice(0, 3);
      var cmp = BS.get('compare', []) || [], inCmp = cmp.indexOf(a.id) >= 0;
      return BS.back('/awards', 'Award history') + BS.head('Award details', BS.liveTag()) + '<p class="lede">Contract award notice information as published.</p>' +
        '<article class="card"><h2 style="margin-top:0">' + esc(a.title) + '</h2><table class="kv">' +
        '<tr><th>' + I('building', 'ico-s') + ' Buyer</th><td><a class="link" href="#/buyer/' + BS.id(a.buyer_id) + '">' + esc(a.buyer) + '</a></td></tr>' +
        '<tr><th>' + I('people', 'ico-s') + ' Winning supplier</th><td>' + (a.suppliers.length ? a.suppliers.map(function (s, i) { return '<a class="link" href="#/company/' + BS.id(a.supplier_ids[i]) + '">' + esc(s) + '</a>'; }).join(', ') : 'Not named in the notice') + '</td></tr>' +
        '<tr><th>' + I('coins', 'ico-s') + ' Award value</th><td>' + valueText(a) + '</td></tr><tr><th>' + I('cal', 'ico-s') + ' Awarded date</th><td>' + BS.date(a.date) + '</td></tr>' +
        '<tr><th>' + I('wrench', 'ico-s') + ' Trade</th><td>' + esc(a.trades.map(BS.shortTrade).join(', ') || '—') + '</td></tr><tr><th>' + I('pin', 'ico-s') + ' Region</th><td>' + esc(a.regions.join(', ')) + '</td></tr>' +
        '<tr><th>' + I('doc', 'ico-s') + ' Procedure</th><td>' + esc(a.method || 'Not given') + '</td></tr></table>' +
        (a.description ? '<p class="muted small">' + esc(a.description) + '</p>' : '') +
        '<a class="btn y big block" href="' + esc(a.url) + '" target="_blank" rel="noopener">' + I('ext') + 'View source notice</a>' +
        '<button class="btn block" id="cmp" style="margin-top:10px">' + I('scales') + (inCmp ? 'In your comparison' : 'Add to comparison') + '</button></article>' +
        '<h2>Related awards</h2><p class="muted" style="margin-top:0">Other award notices with similar works, trade or area.</p>' +
        (related.length ? '<div class="stack">' + related.map(function (x) { return '<a class="card tight row" href="#/award/' + BS.id(x.id) + '"><span class="grow"><b class="clip">' + esc(x.title) + '</b><span class="small" style="display:block">' + esc(x.trades.map(BS.shortTrade).join(', ')) + ' &nbsp;|&nbsp; ' + esc(x.regions.join(', ')) + ' &nbsp;|&nbsp; Awarded: ' + BS.date(x.date) + '</span></span>' + I('chev', 'chev') + '</a>'; }).join('') + '</div>' : '<div class="empty small">No similar award found.</div>') +
        '<p style="margin-top:14px"><a class="link row" style="gap:8px" href="#/sources">' + I('info', 'ico-s') + 'Source details ' + I('chev', 'ico-s') + '</a></p>';
    },
    mount: function (el, ctx) {
      var b = el.querySelector('#cmp'); if (!b) return;
      b.addEventListener('click', function () {
        var c = BS.get('compare', []) || [], id = ctx.params.id;
        if (c.indexOf(id) < 0) { c.push(id); c = c.slice(-3); BS.set('compare', c); }
        BS.go('/awards/compare');
      });
    }
  });

  // ── compare past awards ──
  BS.route('/awards/compare', {
    title: 'Compare past awards', tab: 'awards', needs: ['awards'],
    view: function () {
      var st = state('compareState'), trade = st.trade != null ? st.trade : (BS.prefs().trades[0] || ''), picks = (BS.get('compare', []) || []).slice(0, 3), slots = Math.max(2, Math.min(3, st.slots || picks.length || 2));
      var pool = BS.data.awards.filter(function (a) { return a.value && (!trade || a.trades.indexOf(trade) >= 0); }).slice(0, 150);
      var chosen = picks.map(function (id) { return BS.byId('awards', id); }).filter(Boolean);
      function picker(i) {
        var cur = picks[i] || '', list = pool.slice(), have = BS.byId('awards', cur);
        if (have && list.indexOf(have) < 0) list.unshift(have);
        return '<label class="f" for="p' + i + '">Project ' + 'ABC'[i] + ' (awarded)</label><select class="field" id="p' + i + '" data-slot="' + i + '">' + BS.options(list.map(function (a) { return [a.id, a.title.slice(0, 70) + ' – ' + BS.moneyShort(a.value)]; }), cur, 'Choose an award') + '</select>';
      }
      var rowsDef = [['Scope', function (a) { return esc(a.title); }], ['Trade', function (a) { return esc(a.trades.map(BS.shortTrade).join(', ') || '—'); }], ['Region', function (a) { return esc(a.regions.join(', ')); }],
        ['Award value (GBP)', function (a) { return valueText(a); }], ['Year', function (a) { return a.date.slice(0, 4) || '—'; }], ['Buyer', function (a) { return esc(a.buyer); }], ['Winner', function (a) { return esc(winner(a)); }]];
      var out = BS.back('/awards', 'Awards') + BS.head('Compare past awards', BS.liveTag()) + '<p class="lede">Compare 2–3 comparable awarded projects to inform your bid approach and cost positioning.</p>' +
        '<section class="card stack"><h3>Select comparable awarded projects (2–3)</h3><div><label class="f" for="ct">Trade</label><select class="field" id="ct">' + BS.tradeOptions(trade, 'All trades') + '</select></div>';
      for (var i = 0; i < slots; i++) out += '<div>' + picker(i) + '</div>';
      out += '<div class="row">' + (slots < 3 ? '<button class="btn line-y" id="add">' + I('plus') + 'Add comparable</button>' : '<button class="btn" id="less">' + I('x') + 'Remove Project C</button>') + '<a class="btn right" href="#notices">' + I('doc') + 'View source notices</a></div></section>';
      out += '<section class="card" style="margin-top:10px"><h3>Comparison (awarded projects)</h3>';
      if (chosen.length < 2) out += '<div class="empty small">Choose at least two awards above to compare them.</div>';
      else {
        out += '<div class="scroll-x"><table class="grid"><thead><tr><th>Item</th>' + chosen.map(function (a, i) { return '<th>Project ' + 'ABC'[i] + '</th>'; }).join('') + '</tr></thead><tbody>' +
          rowsDef.map(function (r) { return '<tr><th>' + r[0] + '</th>' + chosen.map(function (a) { return '<td>' + r[1](a) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
        var vals = chosen.filter(function (a) { return a.value && !a.framework; }).map(function (a) { return a.value; });
        if (vals.length >= 2) out += '<p style="margin:10px 0 0">Spread: <b>' + BS.money(Math.min.apply(null, vals)) + '</b> to <b>' + BS.money(Math.max.apply(null, vals)) + '</b>. Average: <b>' + BS.money(vals.reduce(function (s, v) { return s + v; }, 0) / vals.length) + '</b>.</p>';
      }
      out += '</section><section class="card tight" id="notices" style="margin-top:10px"><div class="note">' + I('info') + '<span>Figures are as published in each award notice. Check the source notice for full contract details.</span></div>' +
        chosen.map(function (a, i) { return '<a class="link small" style="display:block;margin-top:6px" href="' + esc(a.url) + '" target="_blank" rel="noopener">Project ' + 'ABC'[i] + ': source notice</a>'; }).join('') + '</section>';
      return out;
    },
    mount: function (el) {
      var st = state('compareState');
      el.addEventListener('change', function (e) {
        if (e.target.id === 'ct') { st.trade = e.target.value; BS.set('compareState', st); BS.redraw(true); return; }
        var slot = e.target.getAttribute('data-slot'); if (slot == null) return;
        var picks = BS.get('compare', []) || []; picks[+slot] = e.target.value; BS.set('compare', picks.filter(Boolean)); BS.redraw(true);
      });
      var add = el.querySelector('#add'), less = el.querySelector('#less');
      if (add) add.addEventListener('click', function () { st.slots = 3; BS.set('compareState', st); BS.redraw(true); });
      if (less) less.addEventListener('click', function () { st.slots = 2; BS.set('compareState', st); BS.set('compare', (BS.get('compare', []) || []).slice(0, 2)); BS.redraw(true); });
    }
  });

  // ── companies ──
  BS.route('/companies', {
    title: 'Companies', tab: 'awards', tabs: topTabs('/companies'), needs: ['suppliers'],
    view: function (ctx) {
      var f = state('companyFilters'), q = (f.q || '').trim().toLowerCase();
      var rows = BS.data.suppliers.filter(function (s) {
        if (q && s.name.toLowerCase().indexOf(q) < 0) return false;
        if (f.trade && !s.trades.some(function (t) { return t[0] === f.trade; })) return false;
        if (f.area && !s.regions.some(function (r) { return r[0] === f.area; })) return false;
        if (f.min && s.awards < +f.min) return false;
        return true;
      });
      if (f.sort === 'value') rows = rows.slice().sort(function (a, b) { return b.total - a.total; });
      else if (f.sort === 'name') rows = rows.slice().sort(function (a, b) { return a.name.localeCompare(b.name); });
      var pg = BS.page(rows, ctx, 25);
      return BS.head('Companies', BS.liveTag()) + '<p class="lede">Directory of contract-winning suppliers from public award notices.</p>' +
        '<form id="cs" role="search"><div class="search">' + I('search') + '<input class="field" id="q" type="search" placeholder="Search suppliers by name" value="' + esc(f.q || '') + '" aria-label="Search suppliers"></div></form>' +
        '<div class="grid-3" style="margin-top:10px"><select class="field" data-f="trade" aria-label="Trade">' + BS.tradeOptions(f.trade, 'Trade') + '</select><select class="field" data-f="area" aria-label="Region">' + BS.regionOptions(f.area, 'Region') + '</select>' +
        '<select class="field" data-f="min" aria-label="Awards count">' + BS.options([['2', '2 or more'], ['5', '5 or more'], ['10', '10 or more']], f.min, 'Awards count') + '</select></div>' +
        '<div class="row small" style="margin:10px 0"><span class="grow">' + rows.length.toLocaleString('en-GB') + ' supplier profile' + (rows.length === 1 ? '' : 's') + '</span><select class="field" style="width:auto;min-height:38px" data-f="sort" aria-label="Sort">' + BS.options([['', 'Sort: Awards (high–low)'], ['value', 'Sort: Value (high–low)'], ['name', 'Sort: Name (A–Z)']], f.sort) + '</select></div>' +
        (rows.length ? pg.rows.map(function (s) {
          return '<article class="card"><div class="row top-align">' + I('scaffold', 'ico boxed') + '<div class="grow"><h3>' + esc(s.name) + '</h3><div class="pills tiny">' + s.trades.slice(0, 3).map(function (t) { return '<span class="tag">' + esc(BS.shortTrade(t[0])) + '</span>'; }).join('') + '</div>' +
            '<div class="meta-line">' + I('pin') + '<span>' + esc(s.regions.map(function (r) { return r[0]; }).slice(0, 3).join(', ') || 'Region not given') + '</span></div></div></div><hr class="rule">' +
            '<div class="row"><span class="grow"><span class="small muted" style="display:block">Awarded value (total)</span><b class="big-n">' + (s.counted ? BS.moneyShort(s.total) : '£—') + '</b></span>' +
            '<span class="grow" style="border-left:1px solid var(--line);padding-left:12px"><span class="small muted" style="display:block">Awards count</span><b class="big-n">' + s.awards + '</b></span>' +
            '<a class="btn y s" href="#/company/' + BS.id(s.id) + '">View profile ' + I('chev', 'ico-s') + '</a></div></article>';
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
    title: function (ctx) { var s = BS.byId('suppliers', ctx.params.id); return s ? s.name : 'Supplier'; }, tab: 'awards', needs: ['suppliers', 'awards'],
    view: function (ctx) {
      var s = BS.byId('suppliers', ctx.params.id);
      if (!s) return BS.back('/companies', 'Companies') + '<div class="empty"><b>This supplier is not in the directory.</b></div>';
      var view = ctx.query.v || 'awards', f = state('profileFilters'), base = '/company/' + BS.id(s.id);
      var won = BS.data.awards.filter(function (a) { return a.supplier_ids.indexOf(s.id) >= 0; });
      var shown = won.filter(function (a) { return (!f.trade || a.trades.indexOf(f.trade) >= 0) && (!f.area || a.regions.indexOf(f.area) >= 0); });
      var myTrades = s.trades.map(function (t) { return t[0]; }), myRegions = s.regions.map(function (r) { return r[0]; });
      var rivals = BS.data.suppliers.filter(function (x) { return x.id !== s.id && x.trades.some(function (t) { return t[0] === myTrades[0]; }) && x.regions.some(function (r) { return r[0] === myRegions[0]; }); }).slice(0, 6);
      var tabs = '<div class="seg four">' + [['overview', 'Overview'], ['awards', 'Awards'], ['buyers', 'Buyers'], ['trades', 'Trades & regions']].map(function (t) { return '<a href="#' + base + '?v=' + t[0] + '"' + (view === t[0] ? ' aria-current="page"' : '') + '>' + t[1] + '</a>'; }).join('') + '</div>';
      var out = BS.back('/companies', 'Companies') + BS.head(s.name, BS.liveTag()) + '<p class="lede">Award data from public award notices.</p>' +
        '<div class="stats"><div><span class="l">Awarded value (total)</span><span class="n">' + (s.counted ? BS.moneyShort(s.total) : '£—') + '</span></div><div><span class="l">Awards count</span><span class="n">' + s.awards + '</span></div><div><span class="l">First award</span><span class="n">' + BS.date((s.first || '').slice(0, 7)) + '</span></div></div>' +
        '<div style="margin:10px 0">' + tabs + '</div>';
      var buyersCard = '<section class="card"><h3>' + I('people', 'ico-s') + ' Buyers worked with</h3><p class="small muted" style="margin:2px 0 8px">' + s.buyers.length + (s.buyers.length >= 8 ? ' or more' : '') + ' buyer' + (s.buyers.length === 1 ? '' : 's') + ' in the award notices.</p><div class="list">' +
        s.buyers.map(function (b) { return '<a href="#/buyers?q=' + encodeURIComponent(b[0]) + '"><span class="grow"><b class="clip">' + esc(b[0]) + '</b></span><span class="small">' + b[1] + ' award' + (b[1] === 1 ? '' : 's') + '</span>' + I('chev', 'chev') + '</a>'; }).join('') + '</div></section>';
      var tradesCard = '<section class="card"><h3>' + I('pin', 'ico-s') + ' Trades &amp; regions</h3><p style="margin:6px 0"><b>Trades:</b> ' + esc(s.trades.map(function (t) { return BS.shortTrade(t[0]) + ' (' + t[1] + ')'; }).join(', ') || '—') + '</p><p style="margin:0"><b>Regions:</b> ' + esc(s.regions.map(function (r) { return r[0] + ' (' + r[1] + ')'; }).join(', ') || '—') + '</p></section>';
      var awardsCard = '<section class="card"><h2 style="margin-top:0">Award history</h2><p class="muted" style="margin-top:0">Contract awards found in public award notices.</p>' +
        '<div class="grid-2"><select class="field" data-f="trade" aria-label="Trade">' + BS.options(myTrades.map(function (t) { return [t, 'Trade: ' + BS.shortTrade(t)]; }), f.trade, 'Trade: All') + '</select><select class="field" data-f="area" aria-label="Region">' + BS.options(myRegions.map(function (r) { return [r, 'Region: ' + r]; }), f.area, 'Region: All') + '</select></div>' +
        '<h3 style="margin-top:12px">Recent awards <span class="small muted" style="font-weight:400">(' + shown.length + ')</span></h3>' +
        (shown.length ? '<div class="list">' + shown.slice(0, 12).map(function (a) { return '<a href="#/award/' + BS.id(a.id) + '">' + I('doc') + '<span class="grow"><b class="clip">' + esc(a.title) + '</b><span class="sub">Awarded: ' + BS.date(a.date) + ' &nbsp;|&nbsp; Region: ' + esc(a.regions.join(', ')) + '</span></span><span class="small" style="text-align:right"><b>' + (a.value ? BS.moneyShort(a.value) : '£—') + '</b><span class="link" style="display:block">Source details</span></span></a>'; }).join('') + '</div>' : '<div class="empty small">No award matches these filters.</div>') + '</section>';
      var rivalsCard = '<section class="card hl"><div class="row">' + I('chart', 'ico y') + '<h3 class="grow">Likely competitors</h3></div><p class="small" style="margin:4px 0 8px">Firms that won similar public awards in the same region. Not a prediction of who will bid.</p>' +
        (rivals.length ? '<div class="pills tiny">' + rivals.map(function (r) { return '<a class="tag" href="#/company/' + BS.id(r.id) + '">' + esc(r.name) + '</a>'; }).join('') + '</div>' : '<p class="muted small">None found in the award notices.</p>') + '</section>';
      if (view === 'overview') out += tradesCard + buyersCard + rivalsCard;
      else if (view === 'buyers') out += buyersCard;
      else if (view === 'trades') out += tradesCard;
      else out += awardsCard + '<div class="grid-2" style="margin-top:10px">' + buyersCard.replace('<section class="card">', '<section class="card" style="margin:0">') + tradesCard.replace('<section class="card">', '<section class="card" style="margin:0">') + '</div>' + rivalsCard;
      return out + (won[0] ? '<a class="btn y big block" style="margin-top:12px" href="' + esc(won[0].url) + '" target="_blank" rel="noopener">' + I('doc') + 'View source notice</a>' : '');
    },
    mount: function (el) {
      el.addEventListener('change', function (e) { var k = e.target.getAttribute('data-f'); if (!k) return; var f = state('profileFilters'); f[k] = e.target.value; BS.set('profileFilters', f); BS.redraw(true); });
    }
  });

  // ── buyers ──
  var KIND_ICON = { Councils: 'bank', NHS: 'plusmed', Education: 'school', Housing: 'house', Other: 'building' };
  var KIND_WORD = { Councils: 'Council', NHS: 'NHS', Education: 'Education', Housing: 'Housing', Other: 'Public body' };
  BS.route('/buyers', {
    title: 'Buyers', tab: 'awards', tabs: topTabs('/buyers'), needs: ['buyers'],
    view: function (ctx) {
      var f = state('buyerFilters');
      if (ctx.query.q != null) { f = { q: ctx.query.q }; BS.set('buyerFilters', f); BS.go('/buyers'); return null; }
      var q = (f.q || '').trim().toLowerCase(), follow = BS.get('follow', []) || [];
      var rows = BS.data.buyers.filter(function (b) {
        if (q && b.name.toLowerCase().indexOf(q) < 0) return false;
        if (f.kind && b.kind !== f.kind) return false;
        if (f.trade && !b.trades.some(function (t) { return t[0] === f.trade; })) return false;
        if (f.area && !b.regions.some(function (r) { return r[0] === f.area; })) return false;
        return true;
      });
      var sorts = { awards: function (a, b) { return b.awards - a.awards; }, open: function (a, b) { return b.open_tenders - a.open_tenders; }, name: function (a, b) { return a.name.localeCompare(b.name); } };
      rows = rows.slice().sort(function (a, b) { return (follow.indexOf(b.id) >= 0) - (follow.indexOf(a.id) >= 0) || (sorts[f.sort] || function () { return 0; })(a, b); });
      var pg = BS.page(rows, ctx, 25);
      return BS.head('Buyers', BS.liveTag()) + '<p class="lede">Find and analyse public sector buyers of construction work.</p>' +
        '<form id="bs" role="search"><div class="search">' + I('search') + '<input class="field tall" id="q" type="search" placeholder="Search buyers (e.g. council, NHS, school)" value="' + esc(f.q || '') + '" aria-label="Search buyers"></div></form>' +
        '<div class="pills" style="margin-top:12px">' + ['Councils', 'NHS', 'Education', 'Housing'].map(function (k) { return '<button type="button" data-kind="' + k + '" aria-pressed="' + (f.kind === k) + '">' + k + '</button>'; }).join('') + '</div>' +
        '<div class="grid-2" style="margin-top:12px"><div><label class="f">Region</label><select class="field" data-f="area">' + BS.regionOptions(f.area, 'All regions') + '</select></div><div><label class="f">Trade</label><select class="field" data-f="trade">' + BS.tradeOptions(f.trade, 'All trades') + '</select></div></div>' +
        '<div class="row" style="margin:12px 0 8px"><span class="grow">' + rows.length.toLocaleString('en-GB') + ' buyer' + (rows.length === 1 ? '' : 's') + '</span><select class="field" style="width:auto;min-height:38px" data-f="sort" aria-label="Sort">' + BS.options([['', 'Sort: Relevance'], ['awards', 'Sort: Most awards'], ['open', 'Sort: Open tenders'], ['name', 'Sort: Name (A–Z)']], f.sort) + '</select></div>' +
        (rows.length ? pg.rows.map(function (b) {
          return '<article class="card" data-go="/buyer/' + BS.id(b.id) + '"><div class="row top-align">' + I(KIND_ICON[b.kind], 'ico boxed') + '<div class="grow"><h3>' + esc(b.name) + (follow.indexOf(b.id) >= 0 ? ' <span class="tag yellow">Following</span>' : '') + '</h3>' +
            '<p class="small" style="margin:2px 0">Public sector · ' + KIND_WORD[b.kind] + ' · ' + b.awards + ' award' + (b.awards === 1 ? '' : 's') + (b.open_tenders ? ' · <b>' + b.open_tenders + ' open tender' + (b.open_tenders === 1 ? '' : 's') + '</b>' : '') + '</p>' +
            '<p class="small" style="margin:2px 0 8px"><b>Project categories:</b> ' + esc(b.trades.slice(0, 3).map(function (t) { return BS.shortTrade(t[0]); }).join(', ') || 'Not classified') + '</p>' +
            '<a class="btn y s" href="#/buyer/' + BS.id(b.id) + '">View buyer ' + I('chev', 'ico-s') + '</a></div>' + I('chev', 'chev') + '</div></article>';
        }).join('') + BS.pager(pg, '/buyers') : '<div class="empty"><b>No buyer matches.</b></div>');
    },
    mount: function (el) {
      function keep(extra) { var f = state('buyerFilters'); f.q = el.querySelector('#q').value; el.querySelectorAll('[data-f]').forEach(function (s) { f[s.getAttribute('data-f')] = s.value; }); if (extra) extra(f); BS.set('buyerFilters', f); BS.refilter('/buyers'); }
      el.addEventListener('change', function (e) { if (e.target.hasAttribute('data-f')) keep(); });
      el.addEventListener('click', function (e) { var k = e.target.closest('[data-kind]'); if (k) keep(function (f) { var v = k.getAttribute('data-kind'); f.kind = f.kind === v ? '' : v; }); });
      el.querySelector('#bs').addEventListener('submit', function (e) { e.preventDefault(); keep(); });
    }
  });

  // ── buyer profile ──
  BS.route('/buyer/:id', {
    title: function (ctx) { var b = BS.byId('buyers', ctx.params.id); return b ? b.name : 'Buyer'; }, tab: 'awards', needs: ['buyers', 'awards'],
    view: function (ctx) {
      var b = BS.byId('buyers', ctx.params.id);
      if (!b) return BS.back('/buyers', 'Buyers') + '<div class="empty"><b>This buyer is not in the list.</b></div>';
      var view = ctx.query.v || 'awards', base = '/buyer/' + BS.id(b.id), follow = BS.get('follow', []) || [], on = follow.indexOf(b.id) >= 0;
      var awards = BS.data.awards.filter(function (a) { return a.buyer_id === b.id; }), open = BS.data.tenders.filter(function (t) { return t.buyer_id === b.id && BS.isOpen(t); });
      var out = BS.back('/buyers', 'Buyers') + '<div class="row top-align">' + I(KIND_ICON[b.kind], 'ico boxed big') + '<div class="grow"><h1 class="h1s">' + esc(b.name) + '</h1><p style="margin:2px 0">Public sector · ' + KIND_WORD[b.kind] + '</p></div></div>' +
        '<div class="row" style="margin:8px 0"><button class="btn s right ' + (on ? 'line-y' : 'y') + '" id="follow" aria-pressed="' + on + '">' + I(on ? 'check' : 'plus', 'ico-s') + (on ? 'Following' : 'Follow buyer') + '</button></div>' +
        '<div class="seg four">' + [['overview', 'Overview'], ['tenders', 'Tenders'], ['awards', 'Awards'], ['costs', 'Costs']].map(function (t) { return '<a href="#' + base + '?v=' + t[0] + '"' + (view === t[0] ? ' aria-current="page"' : '') + '>' + t[1] + '</a>'; }).join('') + '</div><div style="margin-top:10px">';
      var links = '<div class="grid-2"><a class="card tight row" href="#' + base + '?v=awards">' + I('trophy') + '<span class="grow"><b>Public award history</b><span class="small" style="display:block">' + b.awards + ' past contract' + (b.awards === 1 ? '' : 's') + '.</span></span>' + I('chev', 'chev') + '</a>' +
        '<a class="card tight row" style="margin:0" href="#' + base + '?v=tenders">' + I('doc') + '<span class="grow"><b>Open tender opportunities</b><span class="small" style="display:block">' + open.length + ' open now.</span></span>' + I('chev', 'chev') + '</a></div>';
      var charts = '<div class="grid-2" style="margin-top:10px"><section class="card tight"><div class="row"><h3 class="grow">Award trend</h3><span class="tag small">By year</span></div>' +
        (b.by_year.length >= 2 ? BS.lineChart(b.by_year, { h: 190, axis: true, dots: true, id: 'b', label: 'Award value by year', fmt: BS.moneyShort }) : '<div class="empty small">' + (b.by_year.length ? 'One year of values so far: ' + BS.moneyShort(b.by_year[0][1]) + ' in ' + b.by_year[0][0] + '.' : 'No award values published.') + '</div>') + '</section>' +
        '<section class="card tight" style="margin:0"><h3>Trade mix (by value)</h3>' + BS.donut(b.trade_value.slice(0, 4).map(function (t) { return [BS.shortTrade(t[0]), t[1]]; })) + '</section></div>';
      var awardList = '<section class="card" style="margin-top:10px"><h3>Recent awards</h3>' + (awards.length ? '<div class="list flat">' + awards.slice(0, 15).map(function (a) {
        return '<a href="#/award/' + BS.id(a.id) + '"><span class="grow"><b class="clip">' + esc(a.title) + '</b><span class="sub clip">' + esc(winner(a)) + ' · ' + BS.date(a.date) + '</span></span><b>' + (a.value ? BS.moneyShort(a.value) : '£—') + '</b>' + I('chev', 'chev') + '</a>';
      }).join('') + '</div>' + (awards.length > 15 ? '<p class="small muted">Showing the latest 15 of ' + awards.length + '.</p>' : '') : '<div class="empty small">No award notices from this buyer yet.</div>') + '</section>';
      var tenderList = '<section class="card"><h3>Open tenders</h3>' + (open.length ? '<div class="list flat">' + open.map(function (t) { return '<a href="#/tender/' + BS.id(t.id) + '"><span class="grow"><b class="clip">' + esc(t.title) + '</b><span class="sub">' + (t.deadline ? 'Closes ' + BS.date(t.deadline) : 'No closing date given') + '</span></span><b>' + (t.value ? BS.moneyShort(t.value) : 'See notice') + '</b>' + I('chev', 'chev') + '</a>'; }).join('') + '</div>' : '<div class="empty small">Nothing open from this buyer today. Follow them to see it here first.</div>') + '</section>';
      var avg = b.counted ? b.total / b.counted : null;
      var costs = '<section class="card"><h3>What this buyer pays</h3><table class="kv"><tr><th>Awards with a value</th><td>' + b.counted + ' of ' + b.awards + '</td></tr><tr><th>Total awarded</th><td>' + (b.counted ? BS.money(b.total) : '£—') + '</td></tr><tr><th>Average award</th><td>' + BS.money(avg) + '</td></tr></table>' +
        '<p class="small muted">Framework ceilings and one-off very large awards are left out of the totals.</p></section>' + charts;
      if (view === 'overview') out += links + charts + tenderList.replace('<section class="card">', '<section class="card" style="margin-top:10px">');
      else if (view === 'tenders') out += tenderList;
      else if (view === 'costs') out += costs;
      else out += links + charts + awardList;
      return out + '</div>';
    },
    mount: function (el, ctx) {
      var b = el.querySelector('#follow'); if (!b) return;
      b.addEventListener('click', function () {
        var f = BS.get('follow', []) || [], i = f.indexOf(ctx.params.id);
        if (i >= 0) f.splice(i, 1); else f.push(ctx.params.id);
        BS.set('follow', f); BS.toast(i >= 0 ? 'No longer following' : 'Following. They show first in Buyers.'); BS.redraw(true);
      });
    }
  });
})();
