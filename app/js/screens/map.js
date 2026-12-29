/* The map (More > Map): open UK tenders counted by region on the official region outlines. Notices name regions, not
   sites, so there are no pins; work that names no single region and work abroad are listed beside the map. */
(function () {
  'use strict';
  var BS = window.BS, esc = BS.esc;

  // ── the map: regional totals on the official region outlines. Notices name regions, not sites, so there are no pins. ──
  var SHORT = { 'Yorkshire and the Humber': 'Yorkshire', 'East of England': 'East', 'Northern Ireland': 'N. Ireland', 'East Midlands': 'E. Midlands' };
  /* Where each region's total sits [x, y] in map units, and its label [dx, dy, anchor], so neighbours never collide. */
  var POS = { 'Scotland': [176, 290, 0, 30, 'middle'], 'Northern Ireland': [72, 415, 0, 30, 'middle'], 'North East': [262, 382, 22, 5, 'start'], 'North West': [222, 458, -22, 5, 'end'],
    'Yorkshire and the Humber': [292, 452, 22, 5, 'start'], 'East Midlands': [305, 516, 0, 30, 'middle'], 'West Midlands': [240, 558, 0, 30, 'middle'], 'Wales': [178, 538, -22, 5, 'end'],
    'East of England': [362, 550, 0, 30, 'middle'], 'London': [330, 620, 0, 30, 'middle'], 'South East': [275, 662, 0, 30, 'middle'], 'South West': [192, 662, -22, 5, 'end'] };
  /* counts: region -> number. Each region is shaded by its total; the total sits in a badge. */
  function drawMap(counts, region, trade) {
    var viewOnly = false, tq = trade ? '&trade=' + encodeURIComponent(trade) : '';
    var g = BS.data.regions, nums = Object.keys(counts).map(function (k) { return +counts[k] || 0; }), max = Math.max.apply(null, nums.concat([1]));
    var shade = function (n) { return viewOnly || !n ? 0 : Math.min(4, 1 + Math.floor(3 * (+n) / max)); };
    var out = '<svg class="ukmap" viewBox="0 92 412 652" role="group" aria-label="Map of the UK: open tenders counted by region"><g class="land">' + g.regions.map(function (r) { return '<path class="sh' + shade(counts[r.name]) + (r.name === region ? ' on' : '') + '" d="' + r.d + '"/>'; }).join('') + '</g>';
    out += g.regions.map(function (r) {
      var P = POS[r.name]; if (!P || counts[r.name] == null) return '';
      var x = P[0], y = P[1], on = r.name === region, n = String(counts[r.name]), w = Math.max(30, 12 + n.length * 10);
      var body = '<rect class="rb" x="' + (x - w / 2) + '" y="' + (y - 13) + '" width="' + w + '" height="26" rx="13"/><text class="rn" x="' + x + '" y="' + (y + 5.5) + '" text-anchor="middle">' + esc(n) + '</text>' +
        '<text class="lbl" x="' + (x + P[2]) + '" y="' + (y + P[3]) + '" text-anchor="' + P[4] + '">' + esc(SHORT[r.name] || r.name) + '</text>';
      var label = r.name + ': ' + n + (viewOnly ? '' : ' open tender' + (n === '1' ? '' : 's') + ' (regional total)');
      return viewOnly ? '<g class="rbadge' + (on ? ' on' : '') + '" aria-label="' + esc(label) + '">' + body + '</g>' : '<a class="rbadge' + (on ? ' on' : '') + '" href="#/find/map?r=' + encodeURIComponent(r.name) + tq + '" aria-label="' + esc(label) + '">' + body + '</a>';
    }).join('');
    return out + '</svg>';
  }
  /* Towns, cities and counties people type, to their UK region: Ask Nudge's list (js/nudge/ask.js N.PLACES) and the words only this box can
     take, since here a place is all that is typed. */
  var HERE = { 'Scotland': 'highland borders lewis', 'Northern Ireland': 'antrim down bangor ni', 'South East': 'reading wight', 'South West': 'bath', 'London': 'richmond kingston', 'Yorkshire and the Humber': 'humber' };
  function places(r) { return (BS.nudge.PLACES[r] || '').split('|').concat((HERE[r] || '').split(' ')); }
  /* The region a typed place is in: a region's own name first, then a town, city or county; '' when none. */
  BS.placeRegion = function (text) {
    var q = String(text || '').trim().toLowerCase(); if (!q) return '';
    var hit = BS.data.meta.regions.filter(function (r) { return r.toLowerCase().indexOf(q) >= 0 || (SHORT[r] || '').toLowerCase().indexOf(q) >= 0; })[0];
    if (hit) return hit;
    var words = q.replace(/[^a-z ]+/g, ' ').trim();
    return Object.keys(BS.nudge.PLACES).filter(function (r) { var l = places(r); return l.indexOf(words) >= 0 || words.split(' ').some(function (w) { return w.length > 3 && l.indexOf(w) >= 0; }); })[0] || '';
  };
  /* The Find work address for what the map counts: the trade picked, and a region (or 'none'). With every trade, the map counts only notices
     with a trade tag, so the list does too (tg=1): the link opens the number it promised. */
  BS.mapList = function (sc, region) {
    return '#/find?a=0&' + (sc.trade === 'mine' ? 't=1' : 't=0&tr=' + (sc.trade === 'all' ? 'all' : encodeURIComponent(sc.trade))) + (region ? '&r=' + encodeURIComponent(region) + (sc.trade === 'all' ? '&tg=1' : '') : '');
  };
  var NOTE = '<div class="mapnote">' + I('info') + '<span><b>Regional totals, not sites</b>Each number counts open tenders naming that region. Notices give regions, not exact sites.</span></div>';
  /* Batch M3: what the map shows when the address does not say. A trade: the profile's trades ("mine"), else every
     tender with a trade tag ("all": a notice Bidly could tag with no trade, such as training or IT, is left out and
     counted). A region: the profile's own area, else the busiest region. */
  BS.mapScope = function (q) {
    var p = BS.prefs(), trade = q.trade || (p.trades.length ? 'mine' : 'all');
    var trades = trade === 'mine' ? p.trades.slice() : trade === 'all' ? [] : [trade];
    var area = p.home && p.areas.indexOf(p.home) >= 0 ? p.home : p.areas[0] || '';
    return { trade: trade, trades: trades, region: q.r || (BS.data.meta.regions.indexOf(area) >= 0 ? area : '') };
  };
  /* The line beside the totals: the region numbers add up to more than the open tenders, and why. Batch M2: it names
     what the count is of (the phone check read "63 open tenders in all", the roofing count, against 623 open in all):
     scope is { trade: 'mine' | 'all' | a trade slug, trades: [...] } (BS.mapScope); all = every open UK tender. */
  BS.mapTotalNote = function (sum, open, untagged, scope, all) {
    var n = function (x) { return x.toLocaleString('en-GB'); }, pl = function (x, one, many) { return n(x) + ' ' + (x === 1 ? one : many); };
    var sc = scope || { trade: 'all', trades: [] }, names = (sc.trades || []).map(BS.tradeName).join(', ');
    var what = sc.trade === 'mine' ? (open === 1 ? ' is' : ' are') + ' in your trades' + (names ? ' (' + names + ')' : '')
      : sc.trade !== 'all' ? (open === 1 ? ' is ' : ' are ') + names + ' work'
      : (open === 1 ? ' has' : ' have') + ' a trade tag';
    var tail = all != null && all !== open ? pl(open, 'open tender', 'open tenders') + what + ', of ' + n(all) + ' open in all.' : pl(open, 'open tender', 'open tenders') + ' in all.';
    return 'The region numbers add up to ' + n(sum) + ' because a tender that names several regions is counted in each; ' + tail +
      (untagged ? ' ' + pl(untagged, 'open notice', 'open notices') + ' whose trade Bidly could not tell ' + (untagged === 1 ? 'is' : 'are') + ' left out: some are not building work, some give too little to tell. They are in Find work.' : '');
  };
  var MAP = {
    title: 'Tender map', tab: 'more', needs: ['regions'], cls: 'tmap', wide: true,
    view: function (ctx) {
      var sc = BS.mapScope(ctx.query), trade = sc.trade, all = BS.applyTenderFilters({ trades: sc.trades, regions: [], deadline: '' }), counts = {}, region, here;
      var rows = all.filter(function (t) { return t.trades.length; }), untagged = all.length - rows.length;
      var head = BS.head('Open tenders by region', BS.dataTag({ i: true })) + '<p class="lede">Regional totals, not sites. A tender that names several regions is counted in each of them.</p>' +
        '<form id="ms" class="srow" role="search"><div class="search grow">' + I('pin') + '<input class="field" id="mq" type="search" placeholder="Search a region, town or county (e.g. Glasgow)" aria-label="Search area"></div><button class="btn y" type="submit">Search</button></form><p class="small" id="mqmsg" role="status" aria-live="polite"></p>' +
        '<div class="row mtool"><select class="field slim" id="m-trade" aria-label="Trade">' + BS.options((BS.prefs().trades.length ? [['mine', 'Your trades']] : []).concat([['all', 'All trades']], BS.data.meta.trades), trade) + '</select><a class="btn thin s right" id="maplist" href="' + BS.mapList(sc) + '">' + I('list') + 'List view</a></div>';
      var count = function (r) { return rows.filter(function (t) { return t.regions.indexOf(r) >= 0; }).length; };
      BS.data.meta.regions.forEach(function (r) { counts[r] = count(r); });
      region = sc.region || BS.data.meta.regions.slice().sort(function (a, b) { return count(b) - count(a); })[0];
      var sum = BS.data.meta.regions.reduce(function (s, r) { return s + counts[r]; }, 0);
      here = rows.filter(function (t) { return t.regions.indexOf(region) >= 0; });
      var wide = rows.filter(function (t) { return BS.noRegion(t); });
      /* Batch O: the trade picked narrows this list too (it listed every one whatever was picked); a UK region cannot, and it says so. */
      var abroad = BS.data.tenders.filter(function (t) { return BS.isOpen(t) && t.overseas && (!sc.trades.length || BS.nudge.inTrades(t, sc.trades)); });
      var item = function (t, where) { return '<a class="sitem" href="#/t/' + BS.id(t.id) + '">' + (BS.isNew(t) ? '<span class="tag new">NEW</span>' : '') + '<span class="grow"><b class="clip">' + esc(t.title) + '</b><span class="sub clip">' + esc(BS.buyerType(t.buyer_kind)) + ' \u2022 ' + esc(where) + ' \u2022 ' + esc(t.deadline ? 'Closes ' + BS.closesOn(t.deadline, true) : BS.NO_CLOSING) + '</span></span><b class="see">See notice ' + I('chev', 'ico-s') + '</b></a>'; };
      var off = '<section class="card offmap" id="offmap"><h3>Not on the map</h3>' +
        '<p class="small" style="margin:6px 0 0"><b>' + wide.length + '</b> open tender' + (wide.length === 1 ? ' names' : 's name') + ' no single region (listed as UK-wide, or the notice does not say). <a class="link" id="mapnone" href="' + BS.mapList(sc, 'none') + '">See them in the list</a>.</p>' +
        '<h4 class="small" style="margin:12px 0 0">Outside the UK (' + abroad.length + ') ' + BS.prov('inf') + '</h4>' +
        (abroad.length ? '<p class="tiny muted" style="margin:4px 0 0">The notice text names a place or post abroad. These are left out of the UK map, the UK counts and the price guides' + (sc.trades.length ? ', and only those of the trade picked are listed' : '') + '. They are in no UK region, so a region does not change this list.</p>' + abroad.map(function (t) { return item(t, BS.OUTSIDE + ' (' + t.overseas + ')'); }).join('')
          : '<p class="tiny muted" style="margin:4px 0 0">None open today' + (sc.trades.length ? ' for the trade picked' : '') + '.</p>') + '</section>';
      return head + '<div class="mapgrid"><div><div class="mapbox">' + drawMap(counts, region, trade) + '</div>' + NOTE +
        '<p class="small" id="mtotal" style="margin:8px 0 0">' + esc(BS.mapTotalNote(sum, rows.length, sc.trade === 'all' ? untagged : 0, sc, BS.ui.openList().length)) + '</p>' +
        '<p class="tiny dim" style="margin:6px 0 0">' + esc(BS.data.regions.credit) + '</p></div><div>' +
        '<section class="sheet" id="sheet"><i class="handle"></i><div class="row shead"><b class="grow">Selected region: ' + esc(BS.regionLabel(region)) + '</b><span class="tiny muted">' + here.length + ' open tender' + (here.length === 1 ? '' : 's') + '</span></div>' +
        (here.length ? here.slice(0, 12).map(function (t) { return item(t, region); }).join('') + (here.length > 12 ? '<p class="tiny muted" style="margin:8px 0 0">Showing 12 of ' + here.length + '. <a class="link" id="mapall" href="' + BS.mapList(sc, region) + '">Open the list</a> for all of them.</p>' : '')
          : '<p class="muted small" style="margin:10px 0 0">No open tenders here with the current filters.</p>') + '</section>' + off + '</div></div>';
    },
    mount: function (el, ctx) {
      var trade = ctx.query.trade || '';
      el.querySelector('#ms').addEventListener('submit', function (e) {
        e.preventDefault();
        var box = el.querySelector('#mq'), q = box.value.trim(); if (!q) return;
        var hit = BS.placeRegion(q), msg = el.querySelector('#mqmsg');
        if (!hit) { msg.textContent = 'Bidly does not know where \u201c' + q + '\u201d is. Try a region (e.g. Scotland, North West) or a nearby city.'; box.focus(); box.select(); return; }   // the box stays usable
        BS.go('/find/map?r=' + encodeURIComponent(hit) + (trade ? '&trade=' + encodeURIComponent(trade) : ''));
      });
      el.querySelector('#m-trade').addEventListener('change', function (e) { BS.go('/find/map?' + (ctx.query.r ? 'r=' + encodeURIComponent(ctx.query.r) + '&' : '') + 'trade=' + encodeURIComponent(e.target.value)); });
    }
  };
  BS.route('/find/map', MAP);
  BS.route('/map', MAP);   // batch N: the address people type opens the same screen
})();
