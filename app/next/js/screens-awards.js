/* Screens: award history, award details, compare past awards, companies, supplier profile, buyers, buyer profile.
   Laid out as drawn. Values a notice does not publish stay masked; the pictures' examples show only in the example view. */
(function () {
  'use strict';
  var BS = window.BS, esc = BS.esc, EX = window.EX;
  function winner(a) { return a.suppliers.length ? a.suppliers[0] + (a.suppliers.length > 1 ? ' +' + (a.suppliers.length - 1) + ' more' : '') : 'Not named in the notice'; }
  function valueText(a) { return a.value ? BS.awardMoney(a) + (a.framework ? ' (framework ceiling)' : '') : 'View notice'; }
  function state(name) { return BS.get(name, {}) || {}; }
  function fsel(label, attrs, options, set, caret) { return '<label class="fsel' + (caret ? ' caret' : '') + (set ? ' set' : '') + '"><span>' + label + '</span><select ' + attrs + ' aria-label="' + label + '">' + options + '</select></label>'; }
  var awardsFrame = { tab: 'intel', tabs: function () { return BS.intelTabs('/awards'); } };
  var AWARD_RE = /^\/award\/[^/]+$/, COMPANY_RE = /^\/company\/[^/]+$/, BUYER_RE = /^\/buyer\/[^/]+$/;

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
    else if (f.sort === 'oldest') rows.sort(function (a, b) { return (a.date || '9999').localeCompare(b.date || '9999'); });
    return rows;
  }
  var kinds;
  BS.buyerKind = function (id) {
    if (!kinds) { kinds = {}; (BS.data.buyers || []).forEach(function (b) { kinds[b.id] = b.kind; }); }
    return kinds[id] || 'Other';
  };
  function awardCard(m) {
    return '<article class="card acard"' + (m.go ? ' data-go="' + m.go + '"' : '') + '><div class="row top-align"><h3 class="grow"><a class="plain" href="#' + m.go + '">' + esc(m.title) + '</a></h3>' + (m.tag || '') + '</div>' +
      '<div class="meta">' + I('building') + '<span>Winner: <b>' + esc(m.winner) + '</b></span></div><div class="meta">' + I('coins') + '<span>Award value: <b>' + esc(m.value) + '</b></span></div>' +
      '<div class="meta">' + I('cal') + '<span>Awarded: ' + esc(m.date) + '</span></div><hr class="rule">' +
      '<div class="row afoot">' + I('pin', 'ico-s') + '<span class="grow">Trade: ' + esc(m.trade) + ' | Area: ' + esc(m.area) + '</span><a class="u nowrap" href="' + esc(m.src) + '"' + (/^http/.test(m.src) ? ' target="_blank" rel="noopener"' : '') + '>Source notice</a>' + I('chev', 'ico-s') + '</div></article>';
  }
  BS.route('/awards', Object.assign({
    title: 'Award history', needs: ['awards', 'buyers'], cls: 'awards',
    split: { allow: [AWARD_RE], needs: ['awards'], empty: 'No award matches these filters.', first: function (ctx) { if (BS.ex) return '/award/example'; var r = BS.page(awardRows(state('awardFilters')), ctx, 25).rows[0]; return r ? '/award/' + BS.id(r.id) : ''; } },
    view: function (ctx) {
      var ex = BS.ex, f = ex ? {} : state('awardFilters'), rows = ex ? [] : awardRows(f), pg = BS.page(rows, ctx, 25);
      var o = function (opts, cur, first) { return ex ? '<option>' + first + '</option>' : BS.options(opts, cur, first); };
      var out = BS.head('Award history', BS.dataTag({ example: 'Example layout', cls: 'outline' })) + '<p class="lede">' + (ex ? 'Past contract award notices for scaffolding and related works across the UK.' : 'Past public contract award notices for construction and trade work, as published.') + '</p>' +
        '<form id="as" role="search"><div class="search">' + I('search') + '<input class="field" id="q" type="search" placeholder="Search awards (e.g. school, roof, scaffold)" value="' + esc(f.q || '') + '" aria-label="Search awards"></div></form>' +
        '<div class="grid-3 afil">' + fsel('Trade', 'data-f="trade"', o(BS.data.meta.trades, f.trade, 'All trades'), f.trade, 1) + fsel('Area', 'data-f="area"', o(BS.data.meta.regions, f.area, 'All areas'), f.area, 1) +
        fsel('Buyer', 'data-f="kind"', o([['Councils', 'Councils'], ['NHS', 'NHS'], ['Education', 'Education'], ['Housing', 'Housing'], ['Other', 'Other']], f.kind, 'All buyers'), f.kind, 1) + '</div>' +
        '<div class="grid-2 afil">' + fsel('Date', 'data-f="date"', o([['90', 'Last 3 months'], ['365', 'Last 12 months'], ['730', 'Last 2 years']], f.date, 'Any time'), f.date, 1) +
        fsel('Contract value', 'data-f="value"', o([['1-50000', 'Up to £50k'], ['50000-250000', '£50k to £250k'], ['250000-1000000', '£250k to £1m'], ['1000000-', 'Over £1m']], f.value, 'Any value'), f.value, 1) + '</div>' +
        '<div class="row asort"><select class="field slim caret sortsel" data-f="sort" aria-label="Sort">' + BS.options([['', 'Sort: Latest first'], ['oldest', 'Sort: Oldest first'], ['value', 'Sort: Highest value']], f.sort) + '</select><button class="link right" type="button" id="clear">Clear filters</button></div>';
      if (ex) return out + EX.awards.map(function (a) {
        return awardCard({ go: '/award/example', title: a[0], tag: '<span class="tag">Example data</span>', winner: 'Supplier name from notice', value: 'View notice', date: 'DD MMM YYYY', trade: 'Scaffolding', area: a[1], src: '#/sources' });
      }).join('');
      return out + '<div class="row small acount"><span class="grow">' + rows.length.toLocaleString('en-GB') + ' award' + (rows.length === 1 ? '' : 's') + '</span><a class="link" href="#/awards/compare">' + I('scales', 'ico-xs') + 'Compare</a><button class="link" type="button" id="csv">' + I('download', 'ico-xs') + 'Export</button></div>' +
        (rows.length ? pg.rows.map(function (a) {
          return awardCard({ go: '/award/' + BS.id(a.id), title: a.title, tag: a.framework ? '<span class="tag outline">Framework</span>' : '', winner: winner(a), value: valueText(a), date: BS.awardDate(a), trade: a.trades.map(BS.shortTrade).join(', ') || '—', area: BS.regionsLabel(a.regions, a), src: a.url });
        }).join('') + BS.pager(pg, '/awards') : '<div class="empty"><b>No awards match.</b><br>Loosen a filter or clear them.</div>');
    },
    mount: function (el) {
      if (BS.ex) { el.addEventListener('change', function () { BS.toast('Example layout: the filters work on the real awards'); }); el.querySelector('#as').addEventListener('submit', function (e) { e.preventDefault(); }); return; }
      function keep() { var f = state('awardFilters'); f.q = el.querySelector('#q').value; el.querySelectorAll('[data-f]').forEach(function (s) { f[s.getAttribute('data-f')] = s.value; }); BS.set('awardFilters', f); BS.refilter('/awards'); }
      el.addEventListener('change', function (e) { if (e.target.hasAttribute('data-f')) keep(); });
      el.querySelector('#as').addEventListener('submit', function (e) { e.preventDefault(); keep(); });
      el.querySelector('#clear').addEventListener('click', function () { BS.set('awardFilters', {}); BS.refilter('/awards'); });
      el.querySelector('#csv').addEventListener('click', function () {
        var rows = awardRows(state('awardFilters')).slice(0, 2000), out = [['Title', 'Buyer', 'Winner', 'Value (GBP)', 'Framework ceiling', 'Awarded', 'Region', 'Trades', 'Source notice']];
        rows.forEach(function (a) { out.push([a.title, a.buyer, a.suppliers.join('; '), a.value || '', a.framework ? 'Yes' : 'No', a.date, a.regions.join('; '), a.trades.map(BS.shortTrade).join('; '), a.url]); });
        BS.download('bidly-awards.csv', BS.csv(out)); BS.toast('Exported ' + rows.length + ' awards');
      });
    }
  }, awardsFrame));

  // ── award details ──
  BS.route('/award/:id', Object.assign({
    title: 'Award details', needs: ['awards'], cls: 'award',
    view: function (ctx) {
      var isEx = ctx.params.id === 'example', a = BS.byId('awards', ctx.params.id);
      if (!a && !isEx) return BS.back('/awards', 'Award history', '', 'chevl') + '<div class="empty"><b>This award is not in the list.</b></div>';
      var kv = function (icon, k, v) { return '<div class="kvr">' + I(icon) + '<span class="k">' + k + '</span><span class="v">' + v + '</span></div>'; };
      var top = BS.back('/awards', 'Award history', BS.dataTag({ example: 'Example layout', cls: 'outline' }), 'chevl') + '<h1>Award details</h1><p class="lede">Contract award notice information as published.</p>';
      if (isEx) {
        return top + '<article class="card adet"><div class="row top-align"><h2 class="grow">School roof works</h2><span class="tag">Example data</span></div><div class="kvs">' +
          kv('building', 'Buyer', 'Buyer from notice') + kv('people', 'Winning supplier', 'Supplier name from notice') + kv('coins', 'Award value', '£—') + kv('cal', 'Awarded date', 'DD MMM YYYY') +
          kv('wrench', 'Trade', 'Scaffolding') + kv('pin', 'Region', 'South East, UK') + kv('cal', 'Contract duration', 'DD MMM YYYY – DD MMM YYYY') + '</div>' +
          '<a class="btn y block srcbtn" href="#/sources">' + I('ext') + 'View source notice</a></article>' +
          '<h2 class="rel">Related awards</h2><p class="small muted" style="margin:2px 0 10px">Other award notices with similar works, trade or area.</p>' +
          EX.related.map(function (r) { return '<a class="inforow rrow" href="#/award/example"><span class="grow"><b>' + r[0] + '</b><span class="sub">' + r[1] + '</span></span>' + I('chev', 'chev') + '</a>'; }).join('') +
          '<a class="srcdet" href="#/sources">' + I('info') + '<span class="u">Source details</span>' + I('chev', 'ico-s') + '</a>';
      }
      var related = BS.data.awards.filter(function (x) { return x.id !== a.id && x.trades.some(function (t) { return a.trades.indexOf(t) >= 0; }) && x.regions.some(function (r) { return a.regions.indexOf(r) >= 0; }); }).slice(0, 3);
      var cmp = BS.get('compare', []) || [], inCmp = cmp.indexOf(a.id) >= 0;
      return top + '<article class="card adet"><div class="row top-align"><h2 class="grow">' + esc(a.title) + '</h2>' + BS.dataTag({ live: 'From the notice' }) + '</div><div class="kvs">' +
        kv('building', 'Buyer', '<a class="link" href="#/buyer/' + BS.id(a.buyer_id) + '">' + esc(a.buyer) + '</a>') +
        kv('people', 'Winning supplier', a.suppliers.length ? a.suppliers.map(function (s, i) { return '<a class="link" href="#/company/' + BS.id(a.supplier_ids[i]) + '">' + esc(s) + '</a>'; }).join(', ') : 'Not named in the notice') +
        kv('coins', 'Award value', a.value ? BS.awardMoney(a) + (a.framework ? ' (framework ceiling)' : '') + '<span class="tiny muted cur-note" style="display:block">' + esc(a.foreign ? 'In ' + a.foreign + ', as published; left out of every £ figure.' : BS.CURRENCY_NOTE) + '</span>' : '£—') + kv('cal', 'Awarded date', esc(BS.awardDate(a)) + (a.dateGiven ? ' ' + BS.prov('inf', 'Checked by Bidly') : '')) +
        kv('wrench', 'Trade', esc(a.trades.map(BS.shortTrade).join(', ') || '—')) + kv('pin', 'Region', a.overseas ? esc(BS.OUTSIDE + ' (' + a.overseas + '): the notice text mentions \u201c' + a.overseasWhy + '\u201d') + ' ' + BS.prov('inf') : esc(a.regions.join(', ')) + (a.regions[0] === 'UK-wide' ? '' : ', UK')) +
        kv('cal', 'Contract duration', 'See notice') + kv('doc', 'Procedure', esc(a.method || 'Not given')) + '</div>' +
        (a.description ? '<p class="small muted" style="margin:10px 0 0">' + esc(a.description) + '</p>' : '') +
        '<a class="btn y block srcbtn" href="' + esc(a.url) + '" target="_blank" rel="noopener">' + I('ext') + 'View source notice</a>' +
        '<button class="btn block thin" id="cmp" style="margin-top:10px">' + I('scales') + (inCmp ? 'In your comparison' : 'Add to comparison') + '</button></article>' +
        '<h2 class="rel">Related awards</h2><p class="small muted" style="margin:2px 0 10px">Other award notices with similar works, trade or area.</p>' +
        (related.length ? related.map(function (x) { return '<a class="inforow rrow" href="#/award/' + BS.id(x.id) + '"><span class="grow"><b class="clip">' + esc(x.title) + '</b><span class="sub">' + esc(x.trades.map(BS.shortTrade).join(', ')) + ' | ' + esc(x.regions.join(', ')) + ' | Awarded: ' + BS.awardDate(x) + '</span></span>' + I('chev', 'chev') + '</a>'; }).join('') : '<div class="empty small">No similar award found.</div>') +
        '<a class="srcdet" href="#/sources">' + I('info') + '<span class="u">Source details</span>' + I('chev', 'ico-s') + '</a>';
    },
    mount: function (el, ctx) {
      var b = el.querySelector('#cmp'); if (!b) return;
      b.addEventListener('click', function () {
        var c = BS.get('compare', []) || [], id = ctx.params.id;
        if (c.indexOf(id) < 0) { c.push(id); c = c.slice(-3); BS.set('compare', c); }
        BS.go('/awards/compare');
      });
    }
  }, awardsFrame));

  // ── compare past awards ──
  BS.route('/awards/compare', {
    title: 'Compare past awards', tab: 'intel', tabs: function () { return BS.intelTabs('/awards/compare'); }, needs: ['awards'], cls: 'compare',
    view: function () {
      var ex = BS.ex, X = EX.compare;
      var top = BS.back('/awards', 'Awards', '', 'chevl') + BS.head('Compare past awards', BS.dataTag()) + '<p class="lede">Compare 2–3 comparable awarded projects to inform your bid approach and cost positioning.</p>';
      var card = function (selects) { return '<section class="card cmpsel"><h3>Select comparable awarded projects (2–3)</h3>' + selects + '<div class="row cbtns"><button class="btn line-y s2" type="button" id="add">' + I('plus') + 'Add comparable</button><button class="btn thin s2" type="button" data-srcs aria-controls="notices">' + I('doc') + 'View source notices</button></div></section>'; };
      var table = function (cols, rows) { return '<section class="card cmptab"><h3>Comparison (awarded projects)</h3><div class="scroll-x"><table class="grid"><thead><tr><th>Item</th>' + cols.map(function (c) { return '<th>' + c + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.map(function (r) { return '<tr><th>' + r[0] + '</th>' + r.slice(1).map(function (v) { return '<td>' + v + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div></section>'; };
      var strip = function (text, href) { return '<section class="istrip" id="notices">' + I('info') + '<span class="grow">' + text + '</span><a class="btn thin s" href="' + href + '"' + (/^http/.test(href) ? ' target="_blank" rel="noopener"' : '') + '>' + I('doc') + 'Source details</a></section>'; };
      if (ex) return top + card(X.picks.map(function (p, i) { return '<div><label class="f">Project ' + 'ABC'[i] + ' (awarded)</label><select class="field" data-example><option>' + p + '</option></select></div>'; }).join('')) +
        table(['Project A', 'Project B', 'Project C'], X.rows) + strip('Example data for illustration only. Check the relevant source notices for full contract details.', '#/sources');
      var st = state('compareState'), trade = BS.prefs().trades[0] || '';
      var pool = BS.data.awards.filter(function (a) { return a.value && a.counted && !a.overseas && (!trade || a.trades.indexOf(trade) >= 0); }).slice(0, 150);
      var picks = (BS.get('compare', null) || pool.slice(0, 3).map(function (a) { return a.id; })).slice(0, 3);
      var slots = Math.max(2, Math.min(3, st.slots || picks.length || 3));
      var chosen = picks.slice(0, slots).map(function (id) { return BS.byId('awards', id); }).filter(Boolean);
      function picker(i) {
        var cur = picks[i] || '', list = pool.slice(), have = BS.byId('awards', cur);
        if (have && list.indexOf(have) < 0) list.unshift(have);
        return '<div><label class="f" for="p' + i + '">Project ' + 'ABC'[i] + ' (awarded)</label><select class="field" id="p' + i + '" data-slot="' + i + '">' + BS.options(list.map(function (a) { return [a.id, a.title.slice(0, 60) + ' – ' + BS.moneyShort(a.value)]; }), cur, 'Choose an award') + '</select></div>';
      }
      var sel = ''; for (var i = 0; i < slots; i++) sel += picker(i);
      var rowsDef = [['Scope', function (a) { return esc(a.title); }], ['Trade', function (a) { return esc(a.trades.map(BS.shortTrade).join(', ') || '—'); }], ['Region', function (a) { return esc(a.regions.join(', ')); }],
        ['Award value (£, as published)', function (a) { return BS.awardMoney(a); }], ['Year', function (a) { return a.date ? a.date.slice(0, 4) : (a.dateGiven ? 'Not reliable' : '—'); }], ['Buyer', function (a) { return esc(a.buyer); }], ['Winner', function (a) { return esc(winner(a)); }]];
      var out = top + card(sel).replace('id="add">' + I('plus') + 'Add comparable', slots < 3 ? 'id="add">' + I('plus') + 'Add comparable' : 'id="less">' + I('x') + 'Remove Project C');
      if (chosen.length < 2) out += '<section class="card cmptab"><h3>Comparison (awarded projects)</h3><div class="empty small">Choose at least two awards above to compare them.</div></section>';
      else {
        out += table(chosen.map(function (a, i) { return 'Project ' + 'ABC'[i]; }), rowsDef.map(function (r) { return [r[0]].concat(chosen.map(r[1])); }));
        var vals = chosen.filter(function (a) { return a.value && !a.framework; }).map(function (a) { return a.value; });
        if (vals.length >= 2) out += '<p class="small" style="margin:10px 2px 0">Spread: <b>' + BS.money(Math.min.apply(null, vals)) + '</b> to <b>' + BS.money(Math.max.apply(null, vals)) + '</b>. Average: <b>' + BS.money(vals.reduce(function (s, v) { return s + v; }, 0) / vals.length) + '</b>.</p>';
      }
      out += strip('Figures as published in each award notice. Check the relevant source notices for full contract details.', chosen[0] ? chosen[0].url : '#/sources');
      if (chosen.length) out += '<div class="small cmp-srcs" id="cmp-srcs" style="margin-top:6px">' + chosen.map(function (a, i) { return '<a class="link" style="display:inline-block;margin:4px 12px 0 0" href="' + esc(a.url) + '" target="_blank" rel="noopener">Project ' + 'ABC'[i] + ': source notice</a>'; }).join('') + '</div>';
      return out;
    },
    mount: function (el) {
      /* "View source notices": go to the strip with each project's own notice link. */
      el.addEventListener('click', function (e) {
        if (!e.target.closest('[data-srcs]')) return;
        e.preventDefault(); e.stopPropagation();
        var to = el.querySelector('#cmp-srcs') || el.querySelector('#notices'); to.scrollIntoView({ block: 'center' });
        var first = to.querySelector('a'); if (first) first.focus();
      }, true);
      if (BS.ex) return;
      var st = state('compareState');
      el.addEventListener('change', function (e) {
        var slot = e.target.getAttribute('data-slot'); if (slot == null) return;
        var picks = Array.prototype.map.call(el.querySelectorAll('[data-slot]'), function (s) { return s.value; });
        picks[+slot] = e.target.value; BS.set('compare', picks.filter(Boolean)); BS.redraw(true);
      });
      var add = el.querySelector('#add'), less = el.querySelector('#less');
      if (add) add.addEventListener('click', function () { st.slots = 3; BS.set('compareState', st); BS.redraw(true); });
      if (less) less.addEventListener('click', function () { st.slots = 2; BS.set('compareState', st); var picks = Array.prototype.map.call(el.querySelectorAll('[data-slot]'), function (s) { return s.value; }).slice(0, 2); BS.set('compare', picks.filter(Boolean)); BS.redraw(true); });
    }
  });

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
    title: 'Companies', tab: 'intel', tabs: compTabs, needs: ['suppliers'], cls: 'companies',
    split: { allow: [COMPANY_RE], needs: ['awards'], empty: 'No supplier matches.' },
    view: function (ctx) {
      var ex = BS.ex, f = ex ? {} : state('companyFilters'), q = (f.q || '').trim().toLowerCase();
      var head = BS.head('Companies', BS.dataTag()) + '<p class="lede">Directory of contract-winning suppliers from public award notices.</p>' +
        '<form id="cs" role="search"><div class="search">' + I('search') + '<input class="field" id="q" type="search" placeholder="Search suppliers, trades or regions" value="' + esc(f.q || '') + '" aria-label="Search suppliers"></div></form>' +
        '<div class="grid-3 cfil"><select class="field slim' + (f.trade ? ' set' : '') + '" data-f="trade" aria-label="Trade">' + (ex ? '<option>Trade</option>' : BS.tradeOptions(f.trade, 'Trade')) + '</select><select class="field slim' + (f.area ? ' set' : '') + '" data-f="area" aria-label="Region">' + (ex ? '<option>Region</option>' : BS.regionOptions(f.area, 'Region')) + '</select>' +
        '<select class="field slim' + (f.min ? ' set' : '') + '" data-f="min" aria-label="Awards count">' + (ex ? '<option>Awards count</option>' : BS.options([['2', '2 or more'], ['5', '5 or more'], ['10', '10 or more']], f.min, 'Awards count')) + '</select></div>';
      if (ex) return head + '<div class="row metar"><span class="grow">24 supplier profiles (example data)</span><span class="sortl">Sort: Awards (high–low) ' + I('down', 'ico-s') + '</span></div>' +
        EX.companies.map(function (c) { return compCard({ name: c.name, tag: '<span class="tag">Example data</span>', chips: c.chips, loc: c.loc, value: '£[VALUE]', n: c.n, href: '#/company/example' }); }).join('');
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
      if (BS.ex) { el.querySelector('#cs').addEventListener('submit', function (e) { e.preventDefault(); }); return; }
      function keep() { var f = state('companyFilters'); f.q = el.querySelector('#q').value; el.querySelectorAll('[data-f]').forEach(function (s) { f[s.getAttribute('data-f')] = s.value; }); BS.set('companyFilters', f); BS.refilter('/companies'); }
      el.addEventListener('change', function (e) { if (e.target.hasAttribute('data-f')) keep(); });
      el.querySelector('#cs').addEventListener('submit', function (e) { e.preventDefault(); keep(); });
    }
  });

  // ── supplier profile ──
  BS.route('/company/:id', {
    title: function (ctx) { var s = BS.byId('suppliers', ctx.params.id); return s ? s.name : 'Supplier profile'; }, tab: 'intel', needs: ['suppliers', 'awards'], cls: 'supplier',
    view: function (ctx) {
      var isEx = ctx.params.id === 'example', s = BS.byId('suppliers', ctx.params.id);
      if (!s && !isEx) return BS.back('/companies', 'Companies') + '<div class="empty"><b>This supplier is not in the directory.</b></div>';
      var view = ctx.query.v || 'awards', base = '/company/' + BS.id(ctx.params.id), f = isEx ? {} : state('profileFilters');
      var tabs = '<div class="seg four ptabs">' + [['overview', 'Overview'], ['awards', 'Awards'], ['buyers', 'Buyers'], ['trades', 'Trades & regions']].map(function (t) { return '<a href="#' + base + '?v=' + t[0] + '"' + (view === t[0] ? ' aria-current="page"' : '') + '>' + t[1] + '</a>'; }).join('') + '</div>';
      var stats = function (v, n, first) { return '<div class="stats"><div><span class="l">Awarded value (total)</span><b class="n">' + v + '</b></div><div><span class="l">Awards count</span><b class="n">' + n + '</b></div><div><span class="l">First award</span><b class="n">' + first + '</b></div></div>'; };
      var arow = function (href, t, meta, v, src) { return '<div class="arow">' + I('doc') + '<a class="grow plain" href="' + href + '"><b class="clip">' + esc(t) + '</b><span class="sub">' + esc(meta) + '</span></a><span class="aval"><b>' + esc(v) + '</b><a class="u" href="' + esc(src) + '"' + (/^http/.test(src) ? ' target="_blank" rel="noopener"' : '') + '>Source details ' + I('chev', 'ico-xs') + '</a></span></div>'; };
      var two = function (buyersLine, trades, regions) { return '<div class="grid-2 two"><section class="card tight">' + I('people', 'ico') + '<b>Buyers worked with</b><span class="small">' + buyersLine + '</span></section><section class="card tight">' + I('pin', 'ico') + '<b>Trades &amp; regions</b><span class="small"><b>Trades:</b> ' + trades + '</span><span class="small"><b>Regions:</b> ' + regions + '</span></section></div>'; };
      var basis = 'Based on similar public awards; not a prediction of who will bid.';
      var rivalsCard = function (chips, tag) { return '<section class="card hl rivals"><div class="row top-align">' + I('barchart', 'ico y') + '<div class="grow"><div class="row"><b class="grow">Likely competitors</b>' + tag + '</div><p class="small" style="margin:4px 0 8px">' + basis + '</p><div class="cchips">' + chips + '</div></div></div></section>'; };
      if (isEx) {
        return BS.back('/companies', 'Companies') + BS.head('Example supplier profile', '<span class="tag">Example data</span>') + '<p class="lede">Verified award data from public award notices.</p>' +
          stats('£[VALUE]', '12', '[MMM YYYY]') + tabs +
          '<section class="card ahist"><h2>Award history</h2><p class="small muted" style="margin:2px 0 10px">Contract awards found in public award notices.</p><div class="grid-2"><select class="field slim" data-example><option>Trade: All</option></select><select class="field slim" data-example><option>Region: All</option></select></div>' +
          '<p class="rtitle"><b>Recent awards</b> <span class="muted">(example data)</span></p><div class="alist">' + EX.supplierAwards.map(function (a) { return arow('#/award/example', a[0], 'Awarded: [MMM YYYY] | Region: ' + a[1], '£[VALUE]', '#/sources'); }).join('') + '</div></section>' +
          two('3 buyers (example data)', 'Scaffolding, Access', 'London, South East, North West') +
          rivalsCard('<span class="chip outline sm">Supplier from award notice</span><span class="chip outline sm">Contractor profile</span><span class="chip outline sm">+1 more</span>', '<span class="tag">Example data</span>') +
          '<a class="btn y block big srcbtn" href="#/sources">' + I('doc') + 'View source notice</a>';
      }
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
        (shown.length ? '<div class="alist">' + shown.slice(0, 12).map(function (a) { return arow('#/award/' + BS.id(a.id), a.title, 'Awarded: ' + BS.awardDate(a) + ' | Region: ' + a.regions.join(', '), a.value ? BS.moneyShort(a.value) : '£—', a.url); }).join('') + '</div>' : '<div class="empty small">No award matches these filters.</div>') + '</section>';
      var buyersList = '<section class="card"><h3>Buyers worked with</h3><div class="list flat" style="margin-top:8px">' + s.buyers.map(function (b) { return '<a href="#/buyers?q=' + encodeURIComponent(b[0]) + '"><span class="grow"><b class="clip">' + esc(b[0]) + '</b></span><span class="small">' + b[1] + ' award' + (b[1] === 1 ? '' : 's') + '</span>' + I('chev', 'chev') + '</a>'; }).join('') + '</div></section>';
      var twoCards = two(s.buyers.length + (s.buyers.length >= 8 ? ' or more' : '') + ' buyer' + (s.buyers.length === 1 ? '' : 's'), esc(s.trades.slice(0, 4).map(function (t) { return BS.shortTrade(t[0]); }).join(', ') || '—'), esc(myRegions.slice(0, 4).join(', ') || '—'));
      var rc = rivalsCard(rivals.length ? rivals.slice(0, 2).map(function (r) { return '<a class="chip outline sm" href="#/company/' + BS.id(r.id) + '">' + esc(r.name) + '</a>'; }).join('') + (rivals.length > 2 ? '<span class="chip outline sm" title="' + esc(rivals.slice(2).map(function (r) { return r.name; }).join(', ')) + '">+' + (rivals.length - 2) + ' more</span>' : '') : '<span class="small muted">None found in the award notices.</span>', BS.prov('inf'));
      var tradesCard = '<section class="card"><h3>Trades &amp; regions</h3><p class="small" style="margin:6px 0"><b>Trades:</b> ' + esc(s.trades.map(function (t) { return BS.shortTrade(t[0]) + ' (' + t[1] + ')'; }).join(', ') || '—') + '</p><p class="small" style="margin:0"><b>Regions:</b> ' + esc(s.regions.map(function (r) { return r[0] + ' (' + r[1] + ')'; }).join(', ') || '—') + '</p></section>';
      if (view === 'overview') out += twoCards + rc + tradesCard;
      else if (view === 'buyers') out += buyersList;
      else if (view === 'trades') out += tradesCard;
      else out += awardsCard + twoCards + rc;
      return out + (won[0] ? '<a class="btn y block big srcbtn" href="' + esc(won[0].url) + '" target="_blank" rel="noopener">' + I('doc') + 'View source notice</a>' : '');
    },
    mount: function (el) {
      if (BS.ex) return;
      el.addEventListener('change', function (e) { var k = e.target.getAttribute('data-f'); if (!k) return; var f = state('profileFilters'); f[k] = e.target.value; BS.set('profileFilters', f); BS.redraw(true); });
    }
  });

  // ── buyers ──
  var KIND_ICON = { Councils: 'bank', NHS: 'cross', Education: 'school', Housing: 'house', Other: 'building' };
  var KIND_WORD = { Councils: 'Council', NHS: 'NHS', Education: 'Education', Housing: 'Housing', Other: 'Public body' };
  function buyerCard(m) {
    return '<article class="card bcard"' + (m.go ? ' data-go="' + m.go + '"' : '') + '><div class="row top-align"><span class="itile round">' + I(m.icon) + '</span><div class="grow"><div class="row top-align"><h3 class="grow">' + esc(m.name) + '</h3>' + (m.tag || '') + '</div>' +
      '<p class="small" style="margin:3px 0">' + m.meta + '</p><p class="small" style="margin:3px 0 10px"><b>Project categories:</b> ' + esc(m.cats) + '</p><a class="btn y s" href="#' + m.go + '">View buyer ' + I('chev') + '</a></div>' + I('chev', 'chev mid') + '</div></article>';
  }
  BS.route('/buyers', {
    title: 'Buyers', tab: 'intel', tabs: function () { return BS.intelTabs('/buyers'); }, needs: ['buyers'], cls: 'buyers',
    split: { allow: [BUYER_RE], needs: ['awards'], empty: 'Choose a buyer on the left to see it here.' },
    view: function (ctx) {
      var ex = BS.ex, f = ex ? { kind: 'Councils' } : state('buyerFilters');
      if (ctx.query.q != null) { f = { q: ctx.query.q, kind: '' }; BS.set('buyerFilters', f); BS.go('/buyers'); return null; }
      if (f.kind == null) f.kind = 'Councils';
      var head = BS.head('Buyers', BS.dataTag()) + '<p class="lede">' + (ex ? 'Find and analyse public sector buyers for scaffolding work.' : 'Find and analyse public-sector buyers of construction and trade work.') + '</p>' +
        '<form id="bs" role="search"><div class="search">' + I('search') + '<input class="field" id="q" type="search" placeholder="Search buyers (e.g. council, NHS, school)" value="' + esc(f.q || '') + '" aria-label="Search buyers"></div></form>' +
        '<div class="kinds">' + ['Councils', 'NHS', 'Education', 'Housing'].map(function (k) { return '<button type="button" data-kind="' + k + '" aria-pressed="' + (f.kind === k) + '">' + k + '</button>'; }).join('') + '</div>' +
        '<div class="grid-2 bfil"><div><label class="f">Region</label><select class="field' + (f.area ? ' set' : '') + '" data-f="area">' + (ex ? '<option>All regions</option>' : BS.regionOptions(f.area, 'All regions')) + '</select></div><div><label class="f">Trade</label><select class="field' + (f.trade ? ' set' : '') + '" data-f="trade">' + (ex ? '<option>All trades</option>' : BS.tradeOptions(f.trade, 'All trades')) + '</select></div></div>';
      if (ex) return head + '<div class="row metar"><span class="grow">3 buyers (example data)</span><span class="sortl">Sort: Relevance ' + I('down', 'ico-s') + '</span></div>' +
        EX.buyers.map(function (b) { return buyerCard({ go: '/buyer/example', icon: b.icon, name: b.name, tag: '<span class="tag">Example data</span>', meta: b.meta, cats: b.cats }); }).join('');
      var q = (f.q || '').trim().toLowerCase(), follow = BS.get('follow', []) || [];
      var rows = BS.data.buyers.filter(function (b) {
        if (q && b.name.toLowerCase().indexOf(q) < 0) return false;
        if (f.kind && b.kind !== f.kind) return false;
        if (f.trade && !b.trades.some(function (t) { return t[0] === f.trade; })) return false;
        if (f.area && !b.regions.some(function (r) { return r[0] === f.area; })) return false;
        return true;
      });
      var sorts = { awards: function (a, b) { return b.awards - a.awards; }, open: function (a, b) { return BS.buyerOpen(b.id) - BS.buyerOpen(a.id); }, name: function (a, b) { return a.name.localeCompare(b.name); } };
      rows = rows.slice().sort(function (a, b) { return (follow.indexOf(b.id) >= 0) - (follow.indexOf(a.id) >= 0) || (sorts[f.sort] || function () { return 0; })(a, b); });
      var pg = BS.page(rows, ctx, 25);
      return head + '<div class="row metar"><span class="grow">' + rows.length.toLocaleString('en-GB') + ' buyer' + (rows.length === 1 ? '' : 's') + '</span><select class="field slim sortsel" data-f="sort" aria-label="Sort">' + BS.options([['', 'Sort: Relevance'], ['awards', 'Sort: Most awards'], ['open', 'Sort: Open tenders'], ['name', 'Sort: Name (A–Z)']], f.sort) + '</select></div>' +
        (rows.length ? pg.rows.map(function (b) {
          return buyerCard({ go: '/buyer/' + BS.id(b.id), icon: KIND_ICON[b.kind], name: b.name, tag: follow.indexOf(b.id) >= 0 ? '<span class="tag yellow">Following</span>' : '',
            meta: 'Public sector • ' + KIND_WORD[b.kind] + ' • ' + b.awards + ' award' + (b.awards === 1 ? '' : 's') + (BS.buyerOpen(b.id) ? ' • <b>' + BS.buyerOpen(b.id) + ' open</b>' : ''), cats: b.trades.slice(0, 3).map(function (t) { return BS.shortTrade(t[0]); }).join(', ') || 'Not classified' });
        }).join('') + BS.pager(pg, '/buyers') : '<div class="empty"><b>No buyer matches.</b></div>');
    },
    mount: function (el) {
      if (BS.ex) { el.addEventListener('click', function (e) { if (e.target.closest('[data-kind]')) BS.toast('Example data: the filters work on the real buyers'); }); el.querySelector('#bs').addEventListener('submit', function (e) { e.preventDefault(); }); return; }
      function keep(extra) { var f = state('buyerFilters'); if (f.kind == null) f.kind = 'Councils'; f.q = el.querySelector('#q').value; el.querySelectorAll('[data-f]').forEach(function (s) { f[s.getAttribute('data-f')] = s.value; }); if (extra) extra(f); BS.set('buyerFilters', f); BS.refilter('/buyers'); }
      el.addEventListener('change', function (e) { if (e.target.hasAttribute('data-f')) keep(); });
      el.addEventListener('click', function (e) { var k = e.target.closest('[data-kind]'); if (k) keep(function (f) { var v = k.getAttribute('data-kind'); f.kind = f.kind === v ? '' : v; }); });
      el.querySelector('#bs').addEventListener('submit', function (e) { e.preventDefault(); keep(); });
    }
  });

  // ── buyer profile ──
  BS.route('/buyer/:id', {
    title: function (ctx) { var b = BS.byId('buyers', ctx.params.id); return b ? b.name : 'Buyer'; }, tab: 'intel', needs: ['buyers', 'awards'], cls: 'buyer',
    view: function (ctx) {
      var isEx = ctx.params.id === 'example', b = BS.byId('buyers', ctx.params.id);
      if (!b && !isEx) return BS.back('/buyers', 'Buyers') + '<div class="empty"><b>This buyer is not in the list.</b></div>';
      var view = ctx.query.v || 'awards', base = '/buyer/' + BS.id(ctx.params.id), follow = BS.get('follow', []) || [], on = !isEx && follow.indexOf(b.id) >= 0;
      var title = function (icon, name, tag, sub) { return '<div class="bhead"><span class="itile round big">' + I(icon) + '</span><div class="grow"><div class="row top-align"><h1 class="grow">' + esc(name) + '</h1>' + tag + '</div><p class="small" style="margin:4px 0 10px">' + sub + '</p>' +
        '<button class="btn ' + (on ? 'line-y' : 'y') + ' s" id="follow" aria-pressed="' + on + '">' + I(on ? 'check' : 'plus') + (on ? 'Following' : 'Follow buyer') + '</button></div></div>'; };
      var tabs = '<div class="seg four ptabs">' + [['overview', 'Overview'], ['tenders', 'Tenders'], ['awards', 'Awards'], ['costs', 'Costs']].map(function (t) { return '<a href="#' + base + '?v=' + t[0] + '"' + (view === t[0] ? ' aria-current="page"' : '') + '>' + t[1] + '</a>'; }).join('') + '</div>';
      var links = function (a, o) { return '<div class="grid-2 blinks"><a class="card tight" href="#' + base + '?v=awards">' + I('trophy', 'ico') + '<span class="grow"><b>Public award history</b><span class="sub">' + a + '</span></span>' + I('chev', 'chev') + '</a>' +
        '<a class="card tight" href="#' + base + '?v=tenders">' + I('doc', 'ico') + '<span class="grow"><b>Open tender opportunities</b><span class="sub">' + o + '</span></span>' + I('chev', 'chev') + '</a></div>'; };
      var trend = function (chart, tag) { return '<section class="card trendc"><div class="row"><h3 class="grow">Award trend</h3>' + tag + '</div>' + chart + '</section>'; };
      var mix = function (d) { return '<section class="card mixc"><h3>Trade mix (by value)</h3>' + d + '</section>'; };
      var recent = function (rows, tag) { return '<section class="card recc"><div class="row"><h3 class="grow">Recent awards</h3>' + tag + '</div><table class="rtab"><thead><tr><th>Award (description)</th><th>Supplier</th><th>Value</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></section>'; };
      var rrow = function (href, t, d, sup, v, src) { return '<tr data-go="' + href + '"><td><a class="plain" href="#' + href + '"><b>' + esc(t) + '</b></a><span class="sub">' + esc(d) + '</span><a class="mini" href="' + esc(src) + '"' + (/^http/.test(src) ? ' target="_blank" rel="noopener"' : '') + '>Source notice</a></td><td>' + esc(sup) + '</td><td><b>' + esc(v) + '</b></td><td>' + I('chev', 'chev') + '</td></tr>'; };
      if (isEx) {
        return BS.back('/buyers', 'Buyers') + title('bank', 'Example local council', '<span class="tag">Example data</span>', 'Public sector • Council') + tabs +
          links('Past contracts for scaffolding and related works.', 'Current tenders that may include scaffolding.') +
          trend(BS.lineChart(EX.trend, { h: 200, w: 340, dots: true, id: 'bt', ylabel: 'Value (GBP)', xlabels: EX.trend.map(function (p) { return p[0]; }), label: 'Award trend (illustration)', loPad: 0.5 }), '<span class="tag">Illustration</span>') +
          mix(BS.donut(EX.mix)) + recent(EX.buyerAwards.map(function (r) { return rrow('/award/example', r[0], r[1], 'Supplier (example)', r[2], '#/sources'); }).join(''), '<span class="tag">Example data</span>');
      }
      var awards = BS.data.awards.filter(function (a) { return a.buyer_id === b.id; }), open = BS.openTenders().filter(function (t) { return t.buyer_id === b.id; });
      var out = BS.back('/buyers', 'Buyers') + title(KIND_ICON[b.kind], b.name, BS.dataTag(), 'Public sector • ' + KIND_WORD[b.kind]) + tabs;
      var linksH = links(b.awards + ' past contract' + (b.awards === 1 ? '' : 's') + ' in public award notices.', open.length + ' open now' + (open.length ? '.' : '. Follow to see new ones first.'));
      var yNow = BS.today().slice(0, 4), futureY = b.by_year.filter(function (p) { return p[0] > yNow; }); if (futureY.length) b = Object.assign({}, b, { by_year: b.by_year.filter(function (p) { return p[0] <= yNow; }), futureNote: 'Left out: ' + futureY.map(function (p) { return BS.moneyShort(p[1]) + ' dated ' + p[0]; }).join(', ') + ' (a date in the future, so not reliable).' });
      var chart = b.by_year.length >= 2 ? BS.lineChart(b.by_year, { h: 200, w: 340, dots: true, id: 'b', ylabel: 'Value (GBP)', xlabels: b.by_year.map(function (p) { return p[0]; }), label: 'Award value by year', loPad: 0.5 }) + '<p class="tiny muted" style="margin:4px 0 0">' + b.by_year.map(function (p) { return p[0] + ': ' + BS.moneyShort(p[1]); }).join(' · ') + '</p>'
        : '<div class="empty small">' + (b.by_year.length ? 'One year of values so far: ' + BS.moneyShort(b.by_year[0][1]) + ' in ' + b.by_year[0][0] + '.' : 'No award values published.') + '</div>';
      if (b.futureNote) chart += '<p class="tiny muted fut-note" style="margin:4px 0 0">' + esc(b.futureNote) + '</p>';
      var charts = trend(chart, '<span class="tag live">By year</span>') + mix(BS.donut(b.trade_value.slice(0, 4).map(function (t) { return [BS.shortTrade(t[0]), t[1]]; })));
      var awardTable = awards.length ? recent(awards.slice(0, 8).map(function (a) { return rrow('/award/' + BS.id(a.id), a.title, BS.awardDate(a), winner(a), BS.awardMoney(a, true), a.url); }).join(''), BS.dataTag()) + (awards.length > 8 ? '<p class="tiny muted">Showing the latest 8 of ' + awards.length + '.</p>' : '')
        : '<section class="card recc"><h3>Recent awards</h3><div class="empty small" style="margin-top:8px">No award notices from this buyer yet.</div></section>';
      var tenderList = '<section class="card"><h3>Open tenders</h3>' + (open.length ? '<div class="list flat" style="margin-top:8px">' + open.map(function (t) { return '<a href="#/tender/' + BS.id(t.id) + '"><span class="grow"><b class="clip">' + esc(t.title) + '</b><span class="sub">' + (t.deadline ? 'Closes ' + BS.date(t.deadline) : 'No closing date given') + '</span></span><b>' + (t.value ? BS.moneyShort(t.value) : 'See notice') + '</b>' + I('chev', 'chev') + '</a>'; }).join('') + '</div>' : '<div class="empty small" style="margin-top:8px">Nothing open from this buyer today. Follow them to see it here first.</div>') + '</section>';
      var avg = b.counted ? b.total / b.counted : null;
      var costs = '<section class="card"><h3>What this buyer pays</h3><table class="kv2"><tr><th>Awards with a value</th><td>' + b.counted + ' of ' + b.awards + '</td></tr><tr><th>Total awarded</th><td>' + (b.counted ? BS.money(b.total) : '£—') + '</td></tr><tr><th>Average award</th><td>' + BS.money(avg) + '</td></tr></table>' +
        '<p class="tiny muted">Framework ceilings and one-off very large awards are left out of the totals.</p></section>';
      if (view === 'overview') out += linksH + charts + tenderList;
      else if (view === 'tenders') out += tenderList;
      else if (view === 'costs') out += costs + charts;
      else out += linksH + charts + awardTable;
      return out;
    },
    mount: function (el, ctx) {
      var b = el.querySelector('#follow'); if (!b) return;
      b.addEventListener('click', function () {
        if (ctx.params.id === 'example') { BS.toast('Example buyer: follow a real one from Buyers'); return; }
        var f = BS.get('follow', []) || [], i = f.indexOf(ctx.params.id);
        if (i >= 0) f.splice(i, 1); else f.push(ctx.params.id);
        BS.set('follow', f); BS.toast(i >= 0 ? 'No longer following' : 'Following. They show first in Buyers.'); BS.redraw(true);
      });
    }
  });
})();
