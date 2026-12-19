/* Screens: materials costs, labour rates, bid cost estimate.
   Materials are the government's building materials price indices and the ONS construction output price
   indices. Labour is the ONS earnings survey for each trade. No trade charge-out rates are published under an
   open licence, so those stay masked and the visitor can keep their own beside them. */
(function () {
  'use strict';
  var BS = window.BS, esc = BS.esc, EX = window.EX;
  var costsFrame = { tab: 'costs', nav: 'plain', tools: ['search', 'bell'] };
  var seg = function (cur) { return BS.seg([['/costs', 'Materials costs'], ['/costs/labour', 'Labour rates']], cur, 'two big'); };

  function cleanName(s) {
    if (s.id.indexOf('CPI') === 0) return 'Consumer prices (all items)';
    return String(s.title).replace(/\s+/g, ' ').replace(/^Construction output price indices:\s*/i, '').replace(/,?\s*\(?index,?\s*\(?2015\s*=\s*100\)?\)?/i, '').replace(/\s*index$/i, '').trim();
  }
  /* Every cost series the app holds, in one shape: government materials indices first, then the ONS output price indices. */
  var all;
  BS.costSeries = function () {
    if (all) return all;
    all = [];
    var m = BS.data.materials;
    if (m) {
      var src = { source: m.source, url: m.url, licence: m.licence, base: m.base.replace(/^Base year:\s*/, ''), published: m.published };
      m.work.forEach(function (w) { all.push(Object.assign({ id: 'W:' + w.name, name: 'Materials: ' + w.name.toLowerCase(), group: 'Materials by type of work', points: w.points }, src)); });
      m.items.forEach(function (i) { if (i.points.length) all.push(Object.assign({ id: 'M:' + i.code, name: i.name, group: i.category.replace('Metal Products', 'Metal products'), points: i.points, rating: i.rating }, src)); });
    }
    var seen = {};
    (BS.data.series || []).forEach(function (s) {
      if (/percentage/i.test(s.title)) return;
      var n = cleanName(s); if (seen[n]) return; seen[n] = 1;
      all.push({ id: s.id, name: n, group: s.id.indexOf('CPI') === 0 ? 'General prices' : 'Construction output prices', points: s.points, source: 'Office for National Statistics', url: s.url, licence: s.licence, base: s.base, published: s.retrieved });
    });
    return all;
  };
  BS.seriesName = function (s) { return s.name || cleanName(s); };
  BS.seriesById = function (id) { return BS.costSeries().filter(function (s) { return s.id === id; })[0]; };
  var TILES = [['Timber', 'plank', 'M:GHLN'], ['Steel', 'ibeam', 'M:FSS'], ['Cement', 'bag', 'M:HMOJ'], ['Bricks', 'bricks', 'M:HMOP'], ['Insulation', 'slab', 'M:HMRX']];
  /* The tiles point at single materials by the bulletin's own code; a code that is not in this month's file is looked up by name. */
  var TILE_NAMES = { Timber: /sawn or planed wood|timber/i, Steel: /structural steel/i, Cement: /^cement$/i, Bricks: /bricks/i, Insulation: /insulating/i };
  function tile(i) { var t = TILES[i]; return BS.seriesById(t[2]) || BS.costSeries().filter(function (s) { return s.id.charAt(0) === 'M' && TILE_NAMES[t[0]].test(s.name); })[0]; }
  BS.timberSeries = function () { return tile(0); };
  function tileName(s) { for (var i = 0; i < TILES.length; i++) { var x = tile(i); if (x && x.id === s.id) return TILES[i][0]; } return s.name; }
  function watch() { return BS.get('watch', null) || (BS.timberSeries() ? [BS.timberSeries().id] : ['W:All Work']); }
  function change(s, back) { var p = s.points, a = p[p.length - 1], b = p[Math.max(0, p.length - 1 - back)]; return b && b[1] ? (a[1] - b[1]) / b[1] * 100 : 0; }
  function pct(v) { return (v > 0 ? '+' : '') + v.toFixed(1) + '%'; }
  var head = function (title, tag) { return '<p class="eyebrow">Costs</p>' + BS.head(title, tag, { caps: true }); };

  BS.route('/costs', Object.assign({
    title: 'Materials costs', needs: ['series', 'materials'], cls: 'materials', wide: true,
    view: function (ctx) {
      var ex = BS.ex, list = BS.costSeries(), q = (ctx.query.q || '').toLowerCase(), w = watch();
      var cur = BS.seriesById(ctx.query.s) || BS.timberSeries() || BS.seriesById('W:All Work') || list[0];
      var range = +(ctx.query.m || 12); if ([1, 3, 12].indexOf(range) < 0) range = 12;
      var tiles = '<div class="tiles">' + TILES.map(function (t, i) { var s = tile(i), on = ex ? i === 0 : s && cur && s.id === cur.id; return '<a href="' + (s && !ex ? '#/costs?s=' + BS.id(s.id) : '#/costs') + '"' + (on ? ' aria-current="page"' : '') + '>' + I(t[1]) + '<span>' + t[0] + '</span></a>'; }).join('') + '</div>';
      var spans = function (link) { return '<div class="seg mini">' + [1, 3, 12].map(function (r) { return '<a href="' + link(r) + '"' + (range === r ? ' aria-current="page"' : '') + '>' + r + 'm</a>'; }).join('') + '</div>'; };
      var top = head('Materials costs', BS.dataTag({ i: true })) + '<p class="lede">' + (ex ? 'Track indicative material cost trends for UK construction and scaffolding projects.' : 'Official price indices for UK construction materials and work: how prices have moved, not prices in pounds.') + '</p>' + seg('/costs') + (ex ? '' : BS.usedBonus()) +
        '<form id="cq" role="search" class="msearch"><div class="search">' + I('search') + '<input class="field it" id="q" type="search" placeholder="Search materials (e.g. timber, steel)" value="' + esc(ctx.query.q || '') + '" aria-label="Search materials"></div></form>';
      if (ex) {
        return top + tiles + '<section class="card chartc"><div class="row"><h3 class="grow caps">Cost index history – Timber</h3>' + spans(function () { return '#/costs'; }) + '</div>' +
          '<div class="chartbox"><span class="tag">Illustrative index</span>' + BS.lineChart(EX.index, { h: 105, w: 330, id: 'ex', smooth: true, label: 'Timber cost index (illustrative)', loPad: .25 }) + '</div>' +
          '<div class="row cfootr">' + I('info', 'ico-s') + '<span class="grow tiny">Data coverage: Indicative UK construction material cost index (selected materials).</span><i class="vsep"></i><a class="link y small nowrap" href="#/sources">Source details ' + I('chev', 'ico-xs') + '</a></div></section>' +
          '<section class="card watchc"><div class="row"><h3 class="grow caps">Watchlist</h3><button class="link y small" type="button" data-example="Example data: manage the watchlist on the real materials">Manage ' + I('chev', 'ico-xs') + '</button></div>' +
          '<a class="wrow" href="#/costs">' + I('bookmark') + '<span class="wl"><b>Timber</b><span class="sub">Cost index (12m)</span></span><span class="spark">' + BS.lineChart(EX.spark, { h: 34, w: 100, id: 'exs', stroke: 2 }) + '</span>' + I('chev', 'chev') + '</a></section>' +
          '<button class="btn y block addm caps" type="button" data-example="Example data: add a material from the real list">' + I('plus') + 'Add material</button>';
      }
      if (!cur) return top + '<div class="empty">No cost index is loaded yet.</div>';
      var found = q ? list.filter(function (s) { return (s.name + ' ' + s.group).toLowerCase().indexOf(q) >= 0; }) : [];
      var link = function (x) { return '#/costs?s=' + BS.id(x.s || cur.id) + (x.m ? '&m=' + x.m : ''); };
      var groups = {}; list.forEach(function (s) { (groups[s.group] = groups[s.group] || []).push(s); });
      var pts = cur.points.slice(-(range + 1)), last = pts[pts.length - 1], first = pts[0], ch = first ? (last[1] - first[1]) / first[1] * 100 : 0;
      return top + '<div class="cgrid"><div class="cmain">' + (q ? '<div class="list" style="margin-top:8px">' + (found.length ? found.slice(0, 12).map(function (s) { return '<a href="' + link({ s: s.id }) + '"><span class="grow"><b>' + esc(s.name) + '</b><span class="sub">' + esc(s.group) + '</span></span>' + I('chev', 'chev') + '</a>'; }).join('') : '<div class="li muted">No material matches \u201c' + esc(ctx.query.q) + '\u201d.</div>') + '</div>' : '') + tiles +
        '<section class="card chartc"><div class="row"><h3 class="grow caps">Cost index history – ' + esc(tileName(cur)) + '</h3>' + spans(function (r) { return link({ m: r }); }) + '</div>' +
        '<div class="chartbox"><span class="tag live">Official index</span>' + BS.lineChart(pts, { h: 105, w: 330, id: 'c', smooth: true, label: cur.name + ' index', loPad: .25 }) + '</div>' +
        '<p class="small" style="margin:8px 0 0">' + esc(cur.name) + ': <b>' + last[1] + '</b> in ' + BS.date(last[0]) + (last[2] ? ' (provisional)' : '') + ', where ' + esc(cur.base || '2015=100') + '. <b class="' + (ch > 0 ? 'up' : ch < 0 ? 'dn' : '') + '">' + (ch > 0 ? 'Up ' : ch < 0 ? 'Down ' : 'No change, ') + Math.abs(ch).toFixed(1) + '%</b> since ' + BS.date(first[0]) + '.</p>' +
        '<p class="tiny muted" style="margin:4px 0 0">An index shows how the price has moved, not the price in pounds.' + (cur.rating && cur.rating !== 'A' ? ' The publisher rates this month\u2019s figure \u201c' + esc(cur.rating) + '\u201d, below its top quality grade.' : '') + '</p>' +
        '<div class="row cfootr">' + I('info', 'ico-s') + '<span class="grow tiny">Data coverage: ' + esc(cur.source) + (cur.published ? ', published ' + BS.date(cur.published) : '') + '. ' + esc(cur.licence || '') + '</span><i class="vsep"></i><a class="link y small nowrap" href="' + esc(cur.url || '#/sources') + '" target="_blank" rel="noopener">Source details ' + I('chev', 'ico-xs') + '</a></div>' +
        '<button class="btn block thin" id="w" data-id="' + esc(cur.id) + '" style="margin-top:10px">' + I('bookmark') + (w.indexOf(cur.id) >= 0 ? 'On your watchlist' : 'Add to watchlist') + '</button></section>' +
        '<section class="card watchc"><div class="row"><h3 class="grow caps">Watchlist</h3><button class="link y small" type="button" id="manage" aria-controls="addm">Manage ' + I('chev', 'ico-xs') + '</button></div>' + (w.filter(BS.seriesById).length ? w.map(function (id) {
          var s = BS.seriesById(id); if (!s) return '';
          return '<a class="wrow" href="' + link({ s: s.id }) + '">' + I('bookmark') + '<span class="wl"><b class="clip">' + esc(tileName(s)) + '</b><span class="sub">Cost index (12m) ' + pct(change(s, 12)) + '</span></span><span class="spark">' + BS.lineChart(s.points.slice(-13), { h: 34, w: 100, id: 's' + id.replace(/\W/g, ''), stroke: 2 }) + '</span><button class="icon-btn sm" data-unwatch="' + esc(id) + '" aria-label="Remove from watchlist">' + I('x') + '</button></a>';
        }).join('') : '<p class="muted small" style="margin:8px 0 0">Nothing on your watchlist. Add the materials you buy.</p>') + '</section>' +
        '<label class="sr" for="addm">Add a material to your watchlist</label><div class="addwrap">' + I('plus') + '<span class="caps">Add material</span><select id="addm"><option value="">Add material</option>' + Object.keys(groups).map(function (g) { return '<optgroup label="' + esc(g) + '">' + BS.options(groups[g].filter(function (s) { return w.indexOf(s.id) < 0; }).map(function (s) { return [s.id, s.name]; }), '') + '</optgroup>'; }).join('') + '</select></div>' +
        '<a class="inforow estlink" href="#/costs/estimate">' + I('calc') + '<span class="grow"><b>Bid cost estimate</b><span class="sub">Build a planning estimate from your own figures.</span></span>' + I('chev', 'chev') + '</a></div>' +
        '<aside class="cside"><h2 class="caps allh" id="all">All materials</h2>' + Object.keys(groups).map(function (g) {
          return '<section class="card tight" style="margin-top:8px"><h3>' + esc(g) + '</h3><div class="list flat">' + groups[g].map(function (s) {
            var back = Math.min(12, s.points.length - 1), c = change(s, back);
            return '<a href="' + link({ s: s.id }) + '"><span class="grow"><b class="clip">' + esc(s.name) + '</b><span class="sub">' + BS.date(s.points[s.points.length - 1][0]) + '</span></span><span style="text-align:right"><b>' + s.points[s.points.length - 1][1] + '</b><span class="tiny ' + (c > 0 ? 'up' : c < 0 ? 'dn' : '') + '" style="display:block">' + pct(c) + ' in ' + back + ' mo</span></span>' + I('chev', 'chev') + '</a>';
          }).join('') + '</div></section>';
        }).join('') + '</aside></div>';
    },
    mount: function (el, ctx) {
      el.querySelector('#cq').addEventListener('submit', function (e) { e.preventDefault(); if (BS.ex) { BS.toast('Example data: search works on the real list'); return; } BS.go('/costs?q=' + encodeURIComponent(el.querySelector('#q').value) + (ctx.query.s ? '&s=' + encodeURIComponent(ctx.query.s) : '')); });
      if (BS.ex) return;
      function toggle(id, on) { var w = watch().filter(function (x) { return x !== id; }); if (on) w.push(id); BS.set('watch', w); BS.redraw(true); }
      var b = el.querySelector('#w');
      if (b) b.addEventListener('click', function () { var id = b.getAttribute('data-id'); toggle(id, watch().indexOf(id) < 0); });
      el.addEventListener('click', function (e) { var u = e.target.closest('[data-unwatch]'); if (u) { e.preventDefault(); toggle(u.getAttribute('data-unwatch'), false); } });
      var a = el.querySelector('#addm'); if (a) a.addEventListener('change', function (e) { if (e.target.value) toggle(e.target.value, true); });
      /* Manage: remove with the cross on each row, add with the list below it. */
      var mg = el.querySelector('#manage'); if (mg && a) mg.addEventListener('click', function () { a.closest('.addwrap').scrollIntoView({ block: 'center' }); a.focus(); BS.toast('Remove with \u00d7 on a row, or add a material from this list'); });
    }
  }, costsFrame));

  // ── labour rates: official employee earnings beside the visitor's own rates ──
  var HOURS = 8;
  function shortJob(n) { return n.split(/,| and | &/)[0].replace(/ n\.e\.c\.?$/, ''); }
  var JOB_ICON = { roofing: 'roof', electrical: 'bolt', groundworks: 'digger', bricklaying: 'bricks', joinery: 'plank', scaffolding: 'frame', glazing: 'building', mechanical: 'wrench', plastering: 'layers', painting: 'layers' };
  /* label: what the figure is. The example view keeps the pictured "Benchmark rate"; the real figure is median employee pay. */
  function rateCard(icon, title, desc, rate, mine, label) {
    return '<div class="card rcard"><div class="row"><span class="itile dark">' + I(icon) + '</span><span class="grow rt"><b>' + esc(title) + '</b><span class="sub">' + esc(desc) + '</span></span><i class="vsep tall"></i><span class="rv"><span class="l">' + esc(label || 'Benchmark rate') + '</span><b>' + rate + '</b></span></div>' + (mine || '') + '</div>';
  }
  BS.route('/costs/labour', Object.assign({
    title: 'Labour rates', needs: ['labour'], cls: 'labour', wide: true,
    view: function (ctx) {
      var ex = BS.ex, L = BS.data.labour, st = BS.get('labour', {}) || {}, rates = st.rates || {}, type = ex ? 'day' : st.type || 'day', trade = ctx.query.t || '', cmp = ctx.query.cmp;
      var per = type === 'day' ? HOURS : 1, unit = type === 'day' ? 'day' : 'hour';
      var jobs = L.rows.filter(function (r) { return r.code; }), allRow = L.rows.filter(function (r) { return !r.code; })[0];
      var top = head('Labour rates', BS.dataTag()) + '<p class="lede">' + (ex ? 'View indicative UK trade labour rates to support bidding, planning and cost benchmarking.' : 'Median employee pay by trade from the ONS, beside the rates you charge. Employee pay is not a charge-out rate.') + '</p>' + seg('/costs/labour') +
        '<div class="grid-2 lsel"><div><label class="f" for="lt">Trade</label><select class="field" id="lt">' + (ex ? '<option>All trades</option>' : BS.options(jobs.map(function (r) { return [r.code, shortJob(r.name)]; }), trade, 'All trades')) + '</select></div>' +
        (ex ? '<div><label class="f" for="lr">Region</label><select class="field" id="lr" data-example="Example data"><option>All regions (UK)</option></select></div></div>' : '<div><span class="f">Region</span><p class="small fixed" id="lr-note">UK only. ONS does not publish these by region at this level of trade.</p></div></div>') +
        '<label class="f" style="margin-top:12px">Rate type</label><div class="pillseg"><button type="button" data-type="day" aria-pressed="' + (type === 'day') + '">Day rate</button><button type="button" data-type="hour" aria-pressed="' + (type === 'hour') + '">Hourly rate</button></div>';
      if (ex) return top + '<div class="rcards">' + EX.labour.map(function (r) { return rateCard(r[0], r[1], r[2], '£— / day'); }).join('') + '</div>' +
        '<p class="note">' + I('info', 'ico-s') + 'Rates depend on location and source coverage.</p><p class="note">' + I('cal', 'ico-s') + 'Last updated: —</p>' +
        '<button class="btn y block caps cmpbtn" type="button" data-example="Example data: compare the real trades">' + I('scales') + 'Compare trades</button>' +
        '<div class="row lfoot"><span class="grow tiny">Sources: UK construction labour rate data (indicative, licensed).</span><i class="vsep"></i><a class="link y small nowrap" href="#/sources">Source notice ' + I('chev', 'ico-xs') + '</a></div>';
      var money = function (v) { return v == null ? '£—' : '£' + (v * per).toFixed(type === 'day' ? 0 : 2); };
      var mine = function (name) { var d = rates[name]; if (!d) return ''; return type === 'day' ? d : Math.round(d / HOURS * 100) / 100; };
      var FIRST = ['roofing', 'electrical', 'groundworks'], rank = function (r) { var i = FIRST.indexOf(r.trade); return i < 0 ? 9 : i; };
      var rows = jobs.filter(function (r) { return !trade || r.code === trade; }).sort(function (a, b) { return rank(a) - rank(b); });
      var out = top + '<div class="rcards grid">' + rows.map(function (r) {
        return rateCard(JOB_ICON[r.trade] || 'hat', shortJob(r.name), r.name + (r.jobs_thousand ? ' · ' + Math.round(r.jobs_thousand) + 'k jobs' : ''), money(r.median) + ' / ' + unit,
          '<div class="row myrate"><span class="small muted grow">' + (r.p25 != null && r.p75 != null ? 'Middle half: ' + money(r.p25) + ' to ' + money(r.p75) : 'Range withheld by ONS') + '</span><label class="rate"><span class="small muted">Your rate</span><b>£</b><input class="field" inputmode="decimal" data-rate="' + esc(r.name) + '" value="' + esc(mine(r.name)) + '" placeholder="—" aria-label="Your ' + unit + ' rate for ' + esc(r.name) + '"></label></div>', 'Median employee pay');
      }).join('') + '</div>' +
        '<p class="note">' + I('info', 'ico-s') + '<span><b>Employee pay, not a charge-out rate.</b> These are the median gross earnings of full-time employees, before overtime. A firm\u2019s or a self-employed day rate is higher: it also carries overheads, travel, tools and profit.' + (type === 'day' ? ' A day here is 8 hours of that pay.' : '') + '</span></p>' +
        (allRow ? '<p class="note">' + I('info', 'ico-s') + '<span>All full-time employees in the UK, for comparison: ' + money(allRow.median) + ' / ' + unit + '.</span></p>' : '') +
        '<p class="note">' + I('info', 'ico-s') + '<span>Rates depend on location and source coverage. ONS does not publish these by region at this level of trade.</span></p>' +
        '<p class="note" id="l-ed">' + I('cal', 'ico-s') + '<span>Official figures: ' + esc(BS.labourEdition(L).editionText) + '. ' + esc(L.editionWarn) + ' <a class="link" href="' + esc(L.url) + '" target="_blank" rel="noopener">ONS page</a>. Your rates last changed: ' + (st.at ? BS.date(st.at) : '\u2014') + '</span></p>' +
        '<a class="btn y block caps cmpbtn" href="#/costs/labour?cmp=1">' + I('scales') + 'Compare trades</a>';
      if (cmp) {
        var sorted = jobs.filter(function (r) { return r.median != null; }).sort(function (a, b) { return b.median - a.median; }), max = sorted[0].median;
        out += '<section class="card" id="cmp" style="margin-top:10px"><h3>Trades compared (median ' + unit + ' pay)</h3>' + sorted.map(function (r) {
          return '<div class="bar-row"><span class="clip">' + esc(shortJob(r.name)) + '</span><i style="width:' + Math.round(r.median / max * 100) + '%"></i><b>' + money(r.median) + '</b></div>' + (rates[r.name] ? '<div class="bar-row mine"><span class="small muted">your rate</span><i style="width:' + Math.min(100, Math.round(rates[r.name] / HOURS / max * 100)) + '%"></i><b>\u00a3' + mine(r.name) + '</b></div>' : '');
        }).join('') + '</section>';
      }
      return out + '<div class="row lfoot"><span class="grow tiny">Sources: ' + esc(L.source) + ' (' + esc(L.licence) + ').</span><i class="vsep"></i><a class="link y small nowrap" href="' + esc(L.url) + '" target="_blank" rel="noopener">Source ' + I('chev', 'ico-xs') + '</a></div>';
    },
    mount: function (el, ctx) {
      if (BS.ex) { el.addEventListener('click', function (e) { if (e.target.closest('[data-type]')) BS.toast('Example data: rate type works on the real rates'); }); return; }
      var st = BS.get('labour', {}) || {}; st.rates = st.rates || {};
      el.querySelector('#lt').addEventListener('change', function (e) { BS.go('/costs/labour' + (e.target.value ? '?t=' + e.target.value : '')); });
      el.addEventListener('click', function (e) { var t = e.target.closest('[data-type]'); if (t) { st.type = t.getAttribute('data-type'); BS.set('labour', st); BS.redraw(true); } });
      el.addEventListener('change', function (e) {
        var name = e.target.getAttribute('data-rate'); if (!name) return;
        var v = parseFloat(String(e.target.value).replace(/[^\d.]/g, ''));
        if (isNaN(v) || v <= 0) delete st.rates[name]; else st.rates[name] = (st.type || 'day') === 'day' ? v : Math.round(v * HOURS * 100) / 100;
        st.at = BS.today(); BS.set('labour', st); BS.toast('Rate saved'); BS.redraw(true);
      });
      if (ctx.query.cmp) { var c = el.querySelector('#cmp'); if (c) c.scrollIntoView({ block: 'start' }); ctx.keepScroll = true; }
    }
  }, costsFrame));

  // ── bid cost estimate ──
  /* The pictured example keeps its scaffold rows; a real estimate starts with neutral rows the visitor names. */
  function blank() { var ex = BS.ex; return { project: '', region: '', weeks: '', items: ex ? [{ name: 'Scaffold tube (m)', qty: '', cost: '' }, { name: 'Boards (no.)', qty: '', cost: '' }, { name: 'Fittings (no.)', qty: '', cost: '' }] : [{ name: 'Material 1', qty: '', cost: '' }, { name: 'Material 2', qty: '', cost: '' }, { name: 'Material 3', qty: '', cost: '' }], hours: '', rate: '', overhead: '', contingency: '' }; }
  function num(v) { var n = parseFloat(String(v == null ? '' : v).replace(/[^\d.]/g, '')); return isNaN(n) ? 0 : n; }
  BS.estimateTotals = function (e) {
    var materials = e.items.reduce(function (s, i) { return s + num(i.qty) * num(i.cost); }, 0), labour = num(e.hours) * num(e.rate), base = materials + labour;
    var overhead = base * num(e.overhead) / 100, contingency = (base + overhead) * num(e.contingency) / 100;
    return { materials: materials, labour: labour, overhead: overhead, contingency: contingency, total: base + overhead + contingency };
  };
  BS.route('/costs/estimate', {
    title: 'Bid cost estimate', tab: 'costs', nav: 'pill', tools: ['search', 'user'], cls: 'estimate', wide: true,
    view: function (ctx) {
      var ex = BS.ex, e = ex ? blank() : BS.get('estimate', null) || blank(), t = !ex && ctx.query.t ? BS.byId('tenders', ctx.query.t) : null;
      if (t && !e.project) { e.project = t.title; e.region = t.regions[0] === 'UK-wide' ? '' : t.regions[0]; BS.set('estimate', e); }
      var tot = BS.estimateTotals(e), done = !!e.done && tot.total > 0, rates = (BS.get('labour', {}) || {}).rates || {}, mine = ex ? [] : Object.keys(rates);
      var f = function (id, ph, val, mode) { return '<input class="field" id="' + id + '" inputmode="' + (mode || 'decimal') + '" placeholder="' + ph + '" value="' + esc(val) + '">'; };
      return BS.back('/costs', 'Costs', '', 'chevl') + BS.head('Bid cost estimate', BS.dataTag({ live: 'Your figures' })) + '<p class="lede">' + (ex ? 'User-entered estimator to build a planning estimate for a scaffolding project.' : 'Build a planning estimate for any job from your own quantities, costs and rates.') + '</p>' + (ex ? '' : BS.usedCard()) + '<form id="ef" class="egrid"><div class="emain">' +
        '<section class="card estc"><h3>Project input</h3><label class="f" for="project">Project (required)</label><input class="field" id="project" placeholder="' + (ex ? 'e.g. Building refurbishment – scaffolding' : 'e.g. School roof repairs') + '" value="' + esc(e.project) + '">' +
        '<div class="grid-2" style="margin-top:10px"><div><label class="f" for="region">Location / region</label><select class="field" id="region">' + BS.regionOptions(e.region, 'Select region') + '</select></div><div><label class="f" for="weeks">Project duration</label>' + f('weeks', 'e.g. 8 weeks', e.weeks, 'text') + '</div></div></section>' +
        '<section class="card estc"><h3>Materials <span class="nb">(edit quantity and unit cost)</span></h3><table class="est"><thead><tr><th>Item</th><th>Quantity</th><th>Unit cost (GBP)</th><th>Total (GBP)</th></tr></thead><tbody>' +
        e.items.map(function (it, i) {
          var line = num(it.qty) * num(it.cost);
          return '<tr><td><input class="field name" data-i="' + i + '" data-k="name" value="' + esc(it.name) + '" aria-label="Item name">' + (BS.ex ? '' : '<a class="link tiny usedlk" target="_blank" rel="noopener noreferrer" data-used-row="' + i + '" href="' + esc(BS.usedUrl(it.name) || '#/costs/used') + '">Search EarlyBurd</a>') + '</td><td><input class="field" data-i="' + i + '" data-k="qty" inputmode="decimal" placeholder="e.g. 0" value="' + esc(it.qty) + '" aria-label="Quantity"></td>' +
            '<td><input class="field" data-i="' + i + '" data-k="cost" inputmode="decimal" placeholder="e.g. 0.00" value="' + esc(it.cost) + '" aria-label="Unit cost"></td><td class="t">' + (line ? BS.money(line) : '£—') + (e.items.length > 3 ? '<button type="button" class="link del" data-del="' + i + '" aria-label="Remove ' + esc(it.name) + '">×</button>' : '') + '</td></tr>';
        }).join('') + '</tbody></table><button type="button" class="btn thin s addrow" id="addrow">' + I('plus') + 'Add material</button></section>' +
        '<section class="card estc"><h3>Labour</h3><div class="grid-2"><div><label class="f" for="hours">Labour hours (total)</label>' + f('hours', 'e.g. 0', e.hours) + '</div><div><label class="f" for="rate">Labour rate (GBP/hour)</label>' + f('rate', 'e.g. 0.00', e.rate) + '</div></div>' +
        (mine.length ? '<p class="tiny" style="margin:8px 0 0">Use your saved rate: ' + mine.map(function (n) { return '<button type="button" class="link" data-userate="' + (Math.round(rates[n] / HOURS * 100) / 100) + '">' + esc(n.split(/,| and /)[0]) + ' £' + (Math.round(rates[n] / HOURS * 100) / 100) + '/h</button>'; }).join(' · ') + '</p>' : '') + '</section>' +
        '<section class="card estc"><h3>Overheads &amp; contingency</h3><div class="grid-2"><div><label class="f" for="overhead">Overhead (%)</label>' + f('overhead', 'e.g. 0.0', e.overhead) + '</div><div><label class="f" for="contingency">Contingency (%)</label>' + f('contingency', 'e.g. 0.0', e.contingency) + '</div></div></section>' +
        '</div><aside class="eside"><div class="totbar" aria-live="polite"><b class="grow">Total (GBP)</b><b class="total">' + (done ? BS.money(tot.total) : '£—') + '</b></div>' +
        (done ? '<table class="kv2 small brk"><tr><th>Materials</th><td>' + BS.money(tot.materials) + '</td></tr><tr><th>Labour</th><td>' + BS.money(tot.labour) + '</td></tr><tr><th>Overhead (' + num(e.overhead) + '% of materials and labour)</th><td>' + BS.money(tot.overhead) + '</td></tr><tr><th>Contingency (' + num(e.contingency) + '% of all the above)</th><td>' + BS.money(tot.contingency) + '</td></tr>' +
          (num(e.weeks) ? '<tr><th>Per week over ' + num(e.weeks) + ' weeks</th><td>' + BS.money(tot.total / num(e.weeks)) + '</td></tr>' : '') + '</table>' : '') +
        '<p class="err" id="err" role="alert"></p><button class="btn y big block calcb" type="submit">' + I('calc') + 'Calculate estimate</button>' +
        '<p class="center foot"><i>Planning estimate, not a quote.</i></p>' + (ex ? '' : '<p class="tiny muted center">Search EarlyBurd opens EarlyBurd and sends only the item name. Buying used can lower the cost, but check condition and safety standards yourself.</p>') + (ex ? '' : '<p class="center"><button type="button" class="link small" id="reset">Start a new estimate</button></p>') + '</aside></form>';
    },
    mount: function (el) {
      var $ = function (s) { return el.querySelector(s); };
      if (BS.ex) { $('#ef').addEventListener('submit', function (e) { e.preventDefault(); var x = BS.estimateTotals({ items: Array.prototype.map.call(el.querySelectorAll('[data-k=qty]'), function (q, i) { return { qty: q.value, cost: el.querySelectorAll('[data-k=cost]')[i].value }; }), hours: $('#hours').value, rate: $('#rate').value, overhead: $('#overhead').value, contingency: $('#contingency').value }); $('.total').textContent = x.total ? BS.money(x.total) : '£—'; }); return; }
      function read() {
        var e = BS.get('estimate', null) || blank();
        ['project', 'region', 'weeks', 'hours', 'rate', 'overhead', 'contingency'].forEach(function (k) { e[k] = $('#' + k).value; });
        el.querySelectorAll('[data-i]').forEach(function (inp) { e.items[+inp.getAttribute('data-i')][inp.getAttribute('data-k')] = inp.value; });
        return e;
      }
      el.addEventListener('change', function () { var e = read(); BS.set('estimate', e); if (e.done) BS.redraw(true); });
      el.addEventListener('click', function (ev) {
        var e, b;
        if (ev.target.closest('#addrow')) { e = read(); e.items.push({ name: 'New item', qty: '', cost: '' }); }
        else if ((b = ev.target.closest('[data-del]'))) { e = read(); e.items.splice(+b.getAttribute('data-del'), 1); }
        else if ((b = ev.target.closest('[data-userate]'))) { e = read(); e.rate = b.getAttribute('data-userate'); }
        else if (ev.target.closest('#reset')) { e = blank(); }
        else return;
        BS.set('estimate', e); BS.redraw(true);
      });
      $('#ef').addEventListener('submit', function (ev) {
        ev.preventDefault();
        var e = read();
        if (!e.project.trim()) { $('#err').textContent = 'Give the project a name first.'; $('#project').focus(); return; }
        if (BS.estimateTotals(e).total <= 0) { $('#err').textContent = 'Enter at least one quantity with a unit cost, or labour hours with a rate.'; return; }
        e.done = true; BS.set('estimate', e); BS.toast('Estimate calculated and saved'); BS.redraw(true);
      });
    }
  });
})();
