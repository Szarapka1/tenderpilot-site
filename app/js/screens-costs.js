/* Screens: materials costs, labour rates, bid cost estimate.
   Cost figures are the Office for National Statistics' construction output price indices. No trade day
   rates are published under an open licence, so the labour page holds the visitor's own rates. */
(function () {
  'use strict';
  var BS = window.BS, esc = BS.esc;
  var seg = function (cur) { return BS.seg([['/costs', 'Materials costs'], ['/costs/labour', 'Labour rates']], cur); };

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
  var TILES = [['Timber', 'layers', 'M:GHLN'], ['Steel', 'scaffold', 'M:FSS'], ['Cement', 'building', 'M:HMOJ'], ['Bricks', 'house', 'M:HMOP'], ['Insulation', 'layers', 'M:HMRX']];
  /* The tiles point at single materials by the bulletin's own code; a code that is not in this month's file is looked up by name. */
  var TILE_NAMES = { Timber: /sawn or planed wood/i, Steel: /structural steel/i, Cement: /^cement$/i, Bricks: /blocks, bricks/i, Insulation: /insulating/i };
  function tile(i) { var t = TILES[i]; return BS.seriesById(t[2]) || BS.costSeries().filter(function (s) { return s.id.charAt(0) === 'M' && TILE_NAMES[t[0]].test(s.name); })[0]; }
  function watch() { return BS.get('watch', ['W:All Work']) || []; }
  function change(s, back) { var p = s.points, a = p[p.length - 1], b = p[Math.max(0, p.length - 1 - back)]; return b && b[1] ? (a[1] - b[1]) / b[1] * 100 : 0; }
  function pct(v) { return (v > 0 ? '+' : '') + v.toFixed(1) + '%'; }

  BS.route('/costs', {
    title: 'Materials costs', tab: 'costs', needs: ['series', 'materials'],
    view: function (ctx) {
      var list = BS.costSeries(), q = (ctx.query.q || '').toLowerCase(), w = watch();
      var cur = BS.seriesById(ctx.query.s) || BS.seriesById('W:All Work') || list[0];
      if (!cur) return BS.head('Materials costs') + '<div class="empty">No cost index is loaded yet.</div>';
      var spans = cur.points.length > 40 ? [12, 36, cur.points.length - 1] : [3, 6, 12], range = +(ctx.query.m || spans[spans.length - 1]);
      if (spans.indexOf(range) < 0) range = spans[spans.length - 1];
      var pts = cur.points.slice(-(range + 1)), last = pts[pts.length - 1], first = pts[0], ch = first ? (last[1] - first[1]) / first[1] * 100 : 0;
      var found = q ? list.filter(function (s) { return (s.name + ' ' + s.group).toLowerCase().indexOf(q) >= 0; }) : [];
      var link = function (x) { return '#/costs?s=' + BS.id(x.s || cur.id) + (x.m ? '&m=' + x.m : ''); };
      var groups = {}; list.forEach(function (s) { (groups[s.group] = groups[s.group] || []).push(s); });
      return '<p class="eyebrow">Costs</p>' + BS.head('Materials costs', BS.liveTag(), { caps: true }) + '<p class="lede">Track material cost trends for UK construction, from the government\u2019s monthly figures.</p>' + seg('/costs') +
        '<form id="cq" role="search" style="margin-top:12px"><div class="search">' + I('search') + '<input class="field" id="q" type="search" placeholder="Search materials (e.g. timber, steel)" value="' + esc(ctx.query.q || '') + '" aria-label="Search materials"></div></form>' +
        (q ? '<div class="list" style="margin-top:8px">' + (found.length ? found.map(function (s) { return '<a href="' + link({ s: s.id }) + '"><span class="grow"><b>' + esc(s.name) + '</b><span class="sub">' + esc(s.group) + '</span></span>' + I('chev', 'chev') + '</a>'; }).join('') : '<span class="muted">No material matches \u201c' + esc(ctx.query.q) + '\u201d.</span>') + '</div>' : '') +
        '<div class="tiles" style="margin-top:12px">' + TILES.map(function (t, i) { var s = tile(i); return s ? '<a href="' + link({ s: s.id }) + '"' + (s.id === cur.id ? ' aria-current="page"' : '') + '>' + I(t[1]) + '<span>' + t[0] + '</span></a>' : ''; }).join('') + '</div>' +
        '<section class="card" style="margin-top:12px"><div class="row"><h3 class="grow caps">Cost index history \u2013 ' + esc(cur.name) + '</h3><div class="seg mini">' + spans.map(function (r, i) { return '<a href="' + link({ m: r }) + '"' + (range === r ? ' aria-current="page"' : '') + '>' + (cur.points.length > 40 && i === 2 ? 'All' : r + 'm') + '</a>'; }).join('') + '</div></div>' +
        BS.lineChart(pts, { h: 190, axis: true, id: 'c', label: cur.name + ' index', tick: function (m) { return BS.date(m).replace(' 20', ' \u2019'); } }) +
        '<p style="margin:6px 0">Latest: <b>' + last[1] + '</b> in ' + BS.date(last[0]) + (last[2] ? ' (provisional)' : '') + ', where ' + esc(cur.base || '2015=100') + '. <b class="' + (ch > 0 ? 'up' : ch < 0 ? 'dn' : '') + '">' + (ch > 0 ? 'Up ' : ch < 0 ? 'Down ' : 'No change, ') + Math.abs(ch).toFixed(1) + '%</b> since ' + BS.date(first[0]) + '.</p>' +
        '<p class="small muted" style="margin:0">An index shows how the price has moved, not the price in pounds.' + (cur.rating && cur.rating !== 'A' ? ' The publisher rates this month\u2019s figure \u201c' + esc(cur.rating) + '\u201d, below its top quality grade.' : '') + '</p>' +
        '<hr class="rule"><div class="row">' + I('info') + '<span class="grow small">Data: ' + esc(cur.source) + (cur.published ? '. Published ' + BS.date(cur.published) : '') + '. ' + esc(cur.licence || '') + '</span><a class="link y" href="' + esc(cur.url || '#/sources') + '" target="_blank" rel="noopener">Source details ' + I('chev', 'ico-s') + '</a></div>' +
        '<button class="btn block" id="w" data-id="' + esc(cur.id) + '" style="margin-top:10px">' + I('bookmark') + (w.indexOf(cur.id) >= 0 ? 'On your watchlist' : 'Add to watchlist') + '</button></section>' +
        '<section class="card" style="margin-top:10px"><div class="row"><h3 class="grow caps">Watchlist</h3></div>' + (w.filter(BS.seriesById).length ? '<div class="list flat">' + w.map(function (id) {
          var s = BS.seriesById(id); if (!s) return '';
          var c = change(s, 1);
          return '<a href="' + link({ s: s.id }) + '">' + I('bookmark') + '<span class="grow"><b>' + esc(s.name) + '</b><span class="sub">Index ' + s.points[s.points.length - 1][1] + ' \u00b7 ' + BS.date(s.points[s.points.length - 1][0]) + ' \u00b7 ' + pct(c) + ' on the month</span></span><span class="spark">' + BS.lineChart(s.points.slice(-13), { h: 60, id: 's' + id.replace(/\W/g, '') }) + '</span><button class="icon-btn" data-unwatch="' + esc(id) + '" aria-label="Remove from watchlist">' + I('x') + '</button></a>';
        }).join('') + '</div>' : '<p class="muted">Nothing on your watchlist. Add the materials you buy.</p>') + '</section>' +
        '<label class="sr" for="addm">Add a material to your watchlist</label><select class="field addm" id="addm"><option value="">+  ADD MATERIAL</option>' + Object.keys(groups).map(function (g) { return '<optgroup label="' + esc(g) + '">' + BS.options(groups[g].filter(function (s) { return w.indexOf(s.id) < 0; }).map(function (s) { return [s.id, s.name]; }), '') + '</optgroup>'; }).join('') + '</select>' +
        '<h2>All materials</h2>' + Object.keys(groups).map(function (g) {
          return '<section class="card tight" style="margin-top:8px"><h3>' + esc(g) + '</h3><div class="list flat">' + groups[g].map(function (s) {
            var back = Math.min(12, s.points.length - 1), c = change(s, back);
            return '<a href="' + link({ s: s.id }) + '"><span class="grow"><b class="clip">' + esc(s.name) + '</b><span class="sub">' + BS.date(s.points[s.points.length - 1][0]) + '</span></span><span style="text-align:right"><b>' + s.points[s.points.length - 1][1] + '</b><span class="small ' + (c > 0 ? 'up' : c < 0 ? 'dn' : '') + '" style="display:block">' + pct(c) + ' in ' + back + ' mo</span></span>' + I('chev', 'chev') + '</a>';
          }).join('') + '</div></section>';
        }).join('') +
        '<a class="card tight row" style="margin-top:10px" href="#/costs/estimate">' + I('calc') + '<span class="grow"><b>Bid cost estimate</b><span class="small" style="display:block">Build a planning estimate from your own figures.</span></span>' + I('chev', 'chev') + '</a>';
    },
    mount: function (el, ctx) {
      el.querySelector('#cq').addEventListener('submit', function (e) { e.preventDefault(); BS.go('/costs?q=' + encodeURIComponent(el.querySelector('#q').value) + (ctx.query.s ? '&s=' + encodeURIComponent(ctx.query.s) : '')); });
      function toggle(id, on) { var w = watch().filter(function (x) { return x !== id; }); if (on) w.push(id); BS.set('watch', w); BS.redraw(true); }
      var b = el.querySelector('#w');
      if (b) b.addEventListener('click', function () { var id = b.getAttribute('data-id'); toggle(id, watch().indexOf(id) < 0); });
      el.addEventListener('click', function (e) { var u = e.target.closest('[data-unwatch]'); if (u) { e.preventDefault(); toggle(u.getAttribute('data-unwatch'), false); } });
      el.querySelector('#addm').addEventListener('change', function (e) { if (e.target.value) toggle(e.target.value, true); });
    }
  });

  // ── labour rates: official employee earnings beside the visitor's own rates ──
  var HOURS = 8;
  function shortJob(n) { return n.split(/,| and | &/)[0].replace(/ n\.e\.c\.?$/, ''); }
  BS.route('/costs/labour', {
    title: 'Labour rates', tab: 'costs', needs: ['labour'],
    view: function (ctx) {
      var L = BS.data.labour, st = BS.get('labour', {}) || {}, rates = st.rates || {}, type = st.type || 'day', trade = ctx.query.t || '', cmp = ctx.query.cmp;
      var jobs = L.rows.filter(function (r) { return r.code; }), all = L.rows.filter(function (r) { return !r.code; })[0];
      var rows = jobs.filter(function (r) { return !trade || r.code === trade; });
      var per = type === 'day' ? HOURS : 1, unit = type === 'day' ? 'day' : 'hour';
      var money = function (v) { return v == null ? '\u00a3\u2014' : '\u00a3' + (v * per).toFixed(type === 'day' ? 0 : 2); };
      var mine = function (name) { var d = rates[name]; if (!d) return ''; return type === 'day' ? d : Math.round(d / HOURS * 100) / 100; };
      var out = '<p class="eyebrow">Costs</p>' + BS.head('Labour rates', BS.liveTag(), { caps: true }) + '<p class="lede">See what UK construction trades are paid, from the official earnings survey, and keep your own rates beside them.</p>' + seg('/costs/labour') +
        '<div class="grid-2" style="margin-top:12px"><div><label class="f" for="lt">Trade</label><select class="field" id="lt">' + BS.options(jobs.map(function (r) { return [r.code, shortJob(r.name)]; }), trade, 'All trades') + '</select></div>' +
        '<div><label class="f">Rate type</label><div class="seg"><button type="button" data-type="day" aria-pressed="' + (type === 'day') + '">Day rate</button><button type="button" data-type="hour" aria-pressed="' + (type === 'hour') + '">Hourly rate</button></div></div></div>' +
        '<p class="note" style="margin-top:10px">' + I('info') + '<span><b>Employee pay, not a charge-out rate.</b> These are the gross earnings of full-time employees, before overtime. A firm\u2019s or a self-employed day rate is higher: it also carries overheads, travel, tools and profit.' + (type === 'day' ? ' A day here is 8 hours of that pay.' : '') + '</span></p>' +
        '<div class="stack" style="margin-top:10px">' + rows.map(function (r) {
          return '<div class="card tight"><div class="row top-align">' + I('hat', 'ico boxed') + '<span class="grow"><b>' + esc(r.name) + '</b><span class="small muted" style="display:block">' + (r.jobs_thousand ? Math.round(r.jobs_thousand) + ',000 full-time jobs in the survey\u2019s estimate' : 'Job count withheld by ONS') + '</span></span></div>' +
            '<div class="row" style="margin-top:8px"><span class="grow"><span class="small muted" style="display:block">Benchmark (median)</span><b class="big-n">' + money(r.median) + ' / ' + unit + '</b><span class="small" style="display:block">' + (r.p25 != null && r.p75 != null ? 'Middle half: ' + money(r.p25) + ' to ' + money(r.p75) : 'Range withheld by ONS') + '</span></span>' +
            '<label class="rate"><span class="small muted">Your rate</span><span class="row" style="gap:4px"><b>\u00a3</b><input class="field" inputmode="decimal" data-rate="' + esc(r.name) + '" value="' + esc(mine(r.name)) + '" placeholder="\u2014" aria-label="Your ' + unit + ' rate for ' + esc(r.name) + '"><span>/ ' + unit + '</span></span></label></div></div>';
        }).join('') + '</div>' +
        (all ? '<p class="note" style="margin-top:10px">' + I('info') + '<span>For comparison, all full-time employees in the UK: ' + money(all.median) + ' / ' + unit + '.</span></p>' : '') +
        '<p class="note">' + I('info') + '<span>UK figures. ONS does not publish these by region at this level of trade.</span></p>' +
        '<p class="note">' + I('cal') + '<span>Edition: ' + esc(L.edition) + '. Your rates last changed: ' + (st.at ? BS.date(st.at) : '\u2014') + '</span></p>' +
        '<a class="btn y big block caps" href="#/costs/labour?cmp=1">' + I('scales') + 'Compare trades</a>';
      if (cmp) {
        var sorted = jobs.filter(function (r) { return r.median != null; }).sort(function (a, b) { return b.median - a.median; }), max = sorted[0].median;
        out += '<section class="card" id="cmp" style="margin-top:10px"><h3>Trades compared (median ' + unit + ' pay)</h3>' + sorted.map(function (r) {
          return '<div class="bar-row"><span class="clip">' + esc(shortJob(r.name)) + '</span><i style="width:' + Math.round(r.median / max * 100) + '%"></i><b>' + money(r.median) + '</b></div>' + (rates[r.name] ? '<div class="bar-row mine"><span class="small muted">your rate</span><i style="width:' + Math.min(100, Math.round(rates[r.name] / HOURS / max * 100)) + '%"></i><b>\u00a3' + mine(r.name) + '</b></div>' : '');
        }).join('') + '</section>';
      }
      return out + '<div class="card tight row" style="margin-top:10px">' + I('info') + '<span class="grow small">Sources: ' + esc(L.source) + '. ' + esc(L.licence) + '</span><a class="link y" href="' + esc(L.url) + '" target="_blank" rel="noopener">Source notice ' + I('chev', 'ico-s') + '</a></div>';
    },
    mount: function (el, ctx) {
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
  });

  // ── bid cost estimate ──
  function blank() { return { project: '', region: '', weeks: '', items: [{ name: 'Scaffold tube (m)', qty: '', cost: '' }, { name: 'Boards (no.)', qty: '', cost: '' }, { name: 'Fittings (no.)', qty: '', cost: '' }], hours: '', rate: '', overhead: '', contingency: '' }; }
  function num(v) { var n = parseFloat(String(v == null ? '' : v).replace(/[^\d.]/g, '')); return isNaN(n) ? 0 : n; }
  BS.estimateTotals = function (e) {
    var materials = e.items.reduce(function (s, i) { return s + num(i.qty) * num(i.cost); }, 0), labour = num(e.hours) * num(e.rate), base = materials + labour;
    var overhead = base * num(e.overhead) / 100, contingency = (base + overhead) * num(e.contingency) / 100;
    return { materials: materials, labour: labour, overhead: overhead, contingency: contingency, total: base + overhead + contingency };
  };
  BS.route('/costs/estimate', {
    title: 'Bid cost estimate', tab: 'costs',
    view: function (ctx) {
      var e = BS.get('estimate', null) || blank(), t = ctx.query.t ? BS.byId('tenders', ctx.query.t) : null;
      if (t && !e.project) { e.project = t.title; e.region = t.regions[0] === 'UK-wide' ? '' : t.regions[0]; BS.set('estimate', e); }
      var tot = BS.estimateTotals(e), done = !!e.done && tot.total > 0, rates = (BS.get('labour', {}) || {}).rates || {}, mine = Object.keys(rates);
      var f = function (id, ph, val, mode) { return '<input class="field" id="' + id + '" inputmode="' + (mode || 'decimal') + '" placeholder="' + ph + '" value="' + esc(val) + '">'; };
      return BS.back('/costs', 'Costs') + BS.head('Bid cost estimate', I('info', 'ico-s') + ' Your figures') + '<p class="lede">Build a planning estimate for a project from your own figures.</p><form id="ef">' +
        '<section class="card stack"><h3>Project input</h3><div><label class="f" for="project">Project (required)</label><input class="field" id="project" placeholder="e.g. Building refurbishment – scaffolding" value="' + esc(e.project) + '"></div>' +
        '<div class="grid-2"><div><label class="f" for="region">Location / region</label><select class="field" id="region">' + BS.regionOptions(e.region, 'Select region') + '</select></div><div><label class="f" for="weeks">Project duration</label>' + f('weeks', 'e.g. 8 weeks', e.weeks, 'text') + '</div></div></section>' +
        '<section class="card" style="margin-top:10px"><h3>Materials <span class="small" style="font-weight:400">(edit quantity and unit cost)</span></h3><table class="est"><thead><tr><th>Item</th><th>Quantity</th><th>Unit cost (GBP)</th><th>Total (GBP)</th></tr></thead><tbody>' +
        e.items.map(function (it, i) {
          var line = num(it.qty) * num(it.cost);
          return '<tr><td><input class="field name" data-i="' + i + '" data-k="name" value="' + esc(it.name) + '" aria-label="Item name"></td><td><input class="field" data-i="' + i + '" data-k="qty" inputmode="decimal" placeholder="e.g. 0" value="' + esc(it.qty) + '" aria-label="Quantity"></td>' +
            '<td><input class="field" data-i="' + i + '" data-k="cost" inputmode="decimal" placeholder="e.g. 0.00" value="' + esc(it.cost) + '" aria-label="Unit cost"></td><td class="t">' + (line ? BS.money(line) : '£—') + (e.items.length > 1 ? ' <button type="button" class="link" data-del="' + i + '" aria-label="Remove ' + esc(it.name) + '">×</button>' : '') + '</td></tr>';
        }).join('') + '</tbody></table><button type="button" class="btn s" id="addrow">' + I('plus', 'ico-s') + 'Add material</button></section>' +
        '<section class="card" style="margin-top:10px"><h3>Labour</h3><div class="grid-2"><div><label class="f" for="hours">Labour hours (total)</label>' + f('hours', 'e.g. 0', e.hours) + '</div><div><label class="f" for="rate">Labour rate (GBP/hour)</label>' + f('rate', 'e.g. 0.00', e.rate) + '</div></div>' +
        (mine.length ? '<p class="small" style="margin:8px 0 0">Use your saved rate: ' + mine.map(function (n) { return '<button type="button" class="link" data-userate="' + (Math.round(rates[n] / HOURS * 100) / 100) + '">' + esc(n.split(/,| and /)[0]) + ' £' + (Math.round(rates[n] / HOURS * 100) / 100) + '/h</button>'; }).join(' · ') + '</p>' : '<p class="small muted" style="margin:8px 0 0">Tip: save your trade rates under <a class="link" href="#/costs/labour">Labour rates</a> to fill this in one tap.</p>') + '</section>' +
        '<section class="card" style="margin-top:10px"><h3>Overheads &amp; contingency</h3><div class="grid-2"><div><label class="f" for="overhead">Overhead (%)</label>' + f('overhead', 'e.g. 0.0', e.overhead) + '</div><div><label class="f" for="contingency">Contingency (%)</label>' + f('contingency', 'e.g. 0.0', e.contingency) + '</div></div></section>' +
        '<section class="card" style="margin-top:10px" aria-live="polite"><div class="row"><h3 class="grow" style="margin:0">Total (GBP)</h3><b class="total">' + (done ? BS.money(tot.total) : '£—') + '</b></div>' +
        (done ? '<table class="kv small" style="margin-top:8px"><tr><th>Materials</th><td>' + BS.money(tot.materials) + '</td></tr><tr><th>Labour</th><td>' + BS.money(tot.labour) + '</td></tr><tr><th>Overhead (' + num(e.overhead) + '% of materials and labour)</th><td>' + BS.money(tot.overhead) + '</td></tr><tr><th>Contingency (' + num(e.contingency) + '% of all the above)</th><td>' + BS.money(tot.contingency) + '</td></tr>' +
          (num(e.weeks) ? '<tr><th>Per week over ' + num(e.weeks) + ' weeks</th><td>' + BS.money(tot.total / num(e.weeks)) + '</td></tr>' : '') + '</table>' : '') + '</section>' +
        '<p class="err" id="err" role="alert"></p><button class="btn y big block" type="submit" style="margin-top:10px">' + I('calc') + 'Calculate estimate</button>' +
        '<p class="center"><i>Planning estimate, not a quote.</i></p><p class="center"><button type="button" class="link" id="reset">Start a new estimate</button></p></form>';
    },
    mount: function (el) {
      var $ = function (s) { return el.querySelector(s); };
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
