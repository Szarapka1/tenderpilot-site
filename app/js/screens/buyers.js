/* Public-sector buyers and one buyer's profile (More > Buyers): awards by year, trade mix, open tenders, what they pay. */
(function () {
  'use strict';
  var BS = window.BS, esc = BS.esc;
  var state = BS.awardState, winner = BS.winner, BUYER_RE = /^\/buyer\/[^/]+$/;

  // ── buyers ──
  var KIND_ICON = { Councils: 'bank', NHS: 'cross', Education: 'school', Housing: 'house', Other: 'building' };
  var KIND_WORD = { Councils: 'Council', NHS: 'NHS', Education: 'Education', Housing: 'Housing', Other: 'Public body' };
  function buyerCard(m) {
    return '<article class="card bcard"' + (m.go ? ' data-go="' + m.go + '"' : '') + '><div class="row top-align"><span class="itile round">' + I(m.icon) + '</span><div class="grow"><div class="row top-align"><h3 class="grow">' + esc(m.name) + '</h3>' + (m.tag || '') + '</div>' +
      '<p class="small" style="margin:3px 0">' + m.meta + '</p><p class="small" style="margin:3px 0 10px"><b>Project categories:</b> ' + esc(m.cats) + '</p><a class="btn y s" href="#' + m.go + '">View buyer ' + I('chev') + '</a></div>' + I('chev', 'chev mid') + '</div></article>';
  }
  BS.route('/buyers', {
    title: 'Buyers', tab: 'more', tabs: function () { return BS.intelTabs('/buyers'); }, needs: ['buyers'], cls: 'buyers',
    wide: true, split: { allow: [BUYER_RE], needs: ['awards'], empty: 'Choose a buyer on the left to see it here.' },
    view: function (ctx) {
      var f = state('buyerFilters');
      if (ctx.query.q != null) { f = { q: ctx.query.q, kind: '' }; BS.set('buyerFilters', f); BS.go('/buyers'); return null; }
      if (f.kind == null) f.kind = '';   // 28 Dec 2026: every kind to start with (Councils was on, so searching "NHS" found no one)
      var head = BS.head('Buyers', BS.dataTag()) + '<p class="lede">Find and analyse public-sector buyers of construction and trade work.</p>' +
        '<form id="bs" class="srow" role="search"><div class="search grow">' + I('search') + '<input class="field" id="q" type="search" placeholder="Search buyers (e.g. council, NHS, school)" value="' + esc(f.q || '') + '" aria-label="Search buyers"></div><button class="btn y" type="submit">Search</button></form>' +
        '<div class="kinds">' + ['Councils', 'NHS', 'Education', 'Housing'].map(function (k) { return '<button type="button" data-kind="' + k + '" aria-pressed="' + (f.kind === k) + '">' + k + '</button>'; }).join('') + '</div>' +
        '<div class="grid-2 bfil"><div><label class="f">Region</label><select class="field' + (f.area ? ' set' : '') + '" data-f="area">' + BS.regionOptions(f.area, 'All regions') + '</select></div><div><label class="f">Trade</label><select class="field' + (f.trade ? ' set' : '') + '" data-f="trade">' + BS.tradeOptions(f.trade, 'All trades') + '</select></div></div>';
      var q = (f.q || '').trim().toLowerCase(), follow = BS.get('follow', []) || [];
      var rows = BS.data.buyers.filter(function (b) {
        if (q && b.name.toLowerCase().indexOf(q) < 0) return false;
        if (f.kind && b.kind !== f.kind) return false;
        if (f.trade && !b.trades.some(function (t) { return t[0] === f.trade; })) return false;
        if (f.area && !b.regions.some(function (r) { return r[0] === f.area; })) return false;
        return true;
      });
      var p = BS.prefs(), areas = p.areas || [], trades = p.trades || [];
      /* Relevance (batch C3): buyers in the profile's area first (by how many of their notices name it), then those
         buying the profile's trades, then the busiest. A Scotland profile no longer starts with an English council. */
      var rel = function (b) {
        var inArea = areas.length ? b.regions.reduce(function (s, r) { return s + (areas.indexOf(r[0]) >= 0 ? r[1] : 0); }, 0) : 0;
        var inTrade = trades.length ? b.trades.reduce(function (s, t) { return s + (trades.indexOf(t[0]) >= 0 ? t[1] : 0); }, 0) : 0;
        return [inArea > 0 ? 1 : 0, inTrade > 0 ? 1 : 0, inArea + inTrade, b.awards + BS.buyerOpen(b.id)];
      };
      var byRel = function (a, b) { var x = rel(a), y = rel(b); for (var i = 0; i < x.length; i++) if (x[i] !== y[i]) return y[i] - x[i]; return 0; };
      var sorts = { '': byRel, awards: function (a, b) { return b.awards - a.awards; }, open: function (a, b) { return BS.buyerOpen(b.id) - BS.buyerOpen(a.id); }, name: function (a, b) { return a.name.localeCompare(b.name); } };
      rows = rows.slice().sort(function (a, b) { return BS.follows(follow, b) - BS.follows(follow, a) || (sorts[f.sort || ''] || byRel)(a, b); });
      var pg = BS.page(rows, ctx, 25);
      var all = BS.data.buyers.length, filtered = rows.length < all;
      return head + '<div class="row metar"><span class="grow" id="bcount">' + rows.length.toLocaleString('en-GB') + ' buyer' + (rows.length === 1 ? '' : 's') + (filtered ? ' of ' + all.toLocaleString('en-GB') + (f.kind ? ' (' + esc(f.kind) + ' only: tap it again for all kinds)' : ' (filtered)') : '') + '</span><select class="field slim sortsel" data-f="sort" aria-label="Sort">' + BS.options([['', areas.length || trades.length ? 'Sort: Your trade and area first' : 'Sort: Most awards and open tenders'], ['awards', 'Sort: Most awards'], ['open', 'Sort: Open tenders'], ['name', 'Sort: Name (A–Z)']], f.sort) + '</select></div>' +
        (rows.length ? pg.rows.map(function (b) {
          return buyerCard({ go: '/buyer/' + BS.id(b.id), icon: KIND_ICON[b.kind], name: b.name, tag: BS.follows(follow, b) ? '<span class="tag yellow">Following</span>' : '',
            meta: 'Public sector • ' + KIND_WORD[b.kind] + ' • ' + b.awards + ' award' + (b.awards === 1 ? '' : 's') + (BS.buyerOpen(b.id) ? ' • <b>' + BS.buyerOpen(b.id) + ' open</b>' : ''), cats: b.trades.slice(0, 3).map(function (t) { return BS.shortTrade(t[0]); }).join(', ') || 'Not classified' });
        }).join('') + BS.pager(pg, '/buyers') : '<div class="empty"><b>No buyer matches.</b></div>');
    },
    mount: function (el) {
      function keep(extra) { var f = state('buyerFilters'), was = f.q || ''; f.kind = f.kind || ''; f.q = el.querySelector('#q').value; if (f.q.trim() && f.q !== was) f.kind = '';   // new words search every kind
        el.querySelectorAll('[data-f]').forEach(function (s) { f[s.getAttribute('data-f')] = s.value; }); if (extra) extra(f); BS.set('buyerFilters', f); BS.refilter('/buyers'); }
      el.addEventListener('change', function (e) { if (e.target.hasAttribute('data-f')) keep(); });
      el.addEventListener('click', function (e) { var k = e.target.closest('[data-kind]'); if (k) keep(function (f) { var v = k.getAttribute('data-kind'); f.kind = f.kind === v ? '' : v; }); });
      el.querySelector('#bs').addEventListener('submit', function (e) { e.preventDefault(); keep(); });
    }
  });

  // ── buyer profile ──
  BS.route('/buyer/:id', {
    title: function (ctx) { var b = BS.byId('buyers', ctx.params.id); return b ? b.name : 'Buyer'; }, tab: 'more', needs: ['buyers', 'awards'], cls: 'buyer',   // the older awards follow (BS.addOlder)
    view: function (ctx) {
      var b = BS.byId('buyers', ctx.params.id);
      if (!b) return BS.back('/buyers', 'Buyers') + '<div class="empty"><b>This buyer is not in the list.</b></div>';
      var view = /^(tenders|awards|costs)$/.test(ctx.query.v || '') ? ctx.query.v : 'overview', base = '/buyer/' + BS.id(ctx.params.id), follow = BS.get('follow', []) || [], on = BS.follows(follow, b);
      var title = function (icon, name, tag, sub) { return '<div class="byhead"><span class="itile round big">' + I(icon) + '</span><div class="grow"><div class="row top-align"><h1 class="grow">' + esc(name) + '</h1>' + tag + '</div><p class="small" style="margin:4px 0 10px">' + sub + '</p>' +
        '<button class="btn ' + (on ? 'line-y' : 'y') + ' s" id="follow" aria-pressed="' + on + '">' + I(on ? 'check' : 'plus') + (on ? 'Following' : 'Follow buyer') + '</button></div></div>'; };
      var tabs = '<div class="seg four ptabs">' + [['overview', 'Overview'], ['tenders', 'Tenders'], ['awards', 'Awards'], ['costs', 'Costs']].map(function (t) { return '<a data-replace href="#' + base + '?v=' + t[0] + '"' + (view === t[0] ? ' aria-current="page"' : '') + '>' + t[1] + '</a>'; }).join('') + '</div>';
      // batch M2: the tabs and these two links stay on this buyer's page, so they replace its history entry (one Back leaves)
      var links = function (a, o) { return '<div class="grid-2 blinks"><a class="card tight" data-replace href="#' + base + '?v=awards">' + I('trophy', 'ico') + '<span class="grow"><b>Public award history</b><span class="sub">' + a + '</span></span>' + I('chev', 'chev') + '</a>' +
        '<a class="card tight" data-replace href="#' + base + '?v=tenders">' + I('doc', 'ico') + '<span class="grow"><b>Open tender opportunities</b><span class="sub">' + o + '</span></span>' + I('chev', 'chev') + '</a></div>'; };
      var trend = function (chart, tag) { return '<section class="card trendc"><div class="row"><h3 class="grow">Award trend</h3>' + tag + '</div>' + chart + '</section>'; };
      var mix = function (d) { return '<section class="card mixc"><h3>Trade mix (by value)</h3>' + d + '</section>'; };
      var recent = function (rows, tag) { return '<section class="card recc"><div class="row"><h3 class="grow">Recent awards</h3>' + tag + '</div><table class="rtab"><thead><tr><th>Award (description)</th><th>Supplier</th><th>Value</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></section>'; };
      var rrow = function (href, t, d, sup, v, src) { return '<tr data-go="' + href + '"><td><a class="plain" href="#' + href + '"><b>' + esc(t) + '</b></a><span class="sub">' + esc(d) + '</span><a class="mini" href="' + BS.href(src) + '"' + (BS.isExt(src) ? ' target="_blank" rel="noopener"' : '') + '>Source notice</a></td><td>' + esc(sup) + '</td><td><b>' + esc(v) + '</b></td><td>' + I('chev', 'chev') + '</td></tr>'; };
      var awards = BS.data.awards.filter(function (a) { return a.buyer_id === b.id; }), open = BS.openTenders().filter(function (t) { return t.buyer_id === b.id; });
      var out = BS.back('/buyers', 'Buyers') + title(KIND_ICON[b.kind], b.name, BS.dataTag(), 'Public sector • ' + KIND_WORD[b.kind]) + tabs + (/^(overview|awards)$/.test(view) ? BS.olderLine() : '');
      var linksH = links(b.awards + ' past contract' + (b.awards === 1 ? '' : 's') + ' in public award notices.', open.length + ' open now' + (open.length ? '.' : '. Follow to see new ones first.'));
      var yNow = BS.today().slice(0, 4), futureY = b.by_year.filter(function (p) { return p[0] > yNow; }); if (futureY.length) b = Object.assign({}, b, { by_year: b.by_year.filter(function (p) { return p[0] <= yNow; }), futureNote: 'Left out: ' + futureY.map(function (p) { return BS.moneyShort(p[1]) + ' dated ' + p[0]; }).join(', ') + ' (a date in the future, so not reliable).' });
      var chart = b.by_year.length >= 2 ? BS.lineChart(b.by_year, { h: 200, w: 340, dots: true, id: 'b', zero: true, ylabel: 'Value (GBP)', xlabels: b.by_year.map(function (p, i, a) { return a.length > 6 && (a.length - 1 - i) % 2 ? '' : p[0]; }), label: 'Award value by year' }) + '<p class="tiny muted" style="margin:4px 0 0">' + b.by_year.map(function (p) { return p[0] + ': ' + BS.moneyShort(p[1]); }).join(' · ') + '</p>'
        : '<div class="empty small">' + (b.by_year.length ? 'One year of values so far: ' + BS.moneyShort(b.by_year[0][1]) + ' in ' + b.by_year[0][0] + '.' : 'No award values published.') + '</div>';
      if (b.futureNote) chart += '<p class="tiny muted fut-note" style="margin:4px 0 0">' + esc(b.futureNote) + '</p>';
      var charts = trend(chart, '<span class="tag live">By year</span>') + mix(BS.donut(b.trade_value.slice(0, 4).map(function (t) { return [BS.shortTrade(t[0]), t[1]]; })));
      /* Batch N: the Awards tab is the award record itself (how many, how many with a value and a named winner, who wins most,
         then the list, 25 at a time), and nothing Overview shows. It opened with Overview's links and charts, so on a phone the
         two tabs looked the same. Overview (now what a buyer opens on) has the links, the charts, the latest 3 and what is open. */
      var arow = function (a) { return rrow('/award/' + BS.id(a.id), a.title, BS.awardDate(a), winner(a), BS.awardValueText(a, true), a.url); };
      var none = '<section class="card recc"><h3>Recent awards</h3><div class="empty small" style="margin-top:8px">No award notices from this buyer yet.</div></section>';
      var latest = awards.length ? recent(awards.slice(0, 3).map(arow).join(''), '<a class="link small" data-replace href="#' + base + '?v=awards">All ' + awards.length + '</a>') : none;
      var lim = Math.max(25, +ctx.query.n || 25), wins = {}, withV = 0, namedW = 0;
      awards.forEach(function (a) { if (a.value) withV++; var w = (a.suppliers || [])[0]; if (w) { namedW++; wins[w] = (wins[w] || 0) + 1; } });
      var topW = Object.keys(wins).sort(function (x, y) { return wins[y] - wins[x] || x.localeCompare(y); }).filter(function (w) { return wins[w] > 1; }).slice(0, 3);
      var awardTab = !awards.length ? none : '<section class="card" id="awardrec"><h3>Award record</h3><table class="kv2"><tr><th>Award notices</th><td>' + awards.length + '</td></tr><tr><th>With a published value</th><td>' + withV + '</td></tr><tr><th>Naming a winner</th><td>' + namedW + '</td></tr>' +
        (topW.length ? '<tr><th>Wins most often</th><td>' + topW.map(function (w) { return esc(w) + ' (' + wins[w] + ')'; }).join('<br>') + '</td></tr>' : '') + '</table></section>' +
        '<section class="card recc" id="awardall"><div class="row"><h3 class="grow">Every award, newest first</h3>' + BS.dataTag() + '</div><table class="rtab"><thead><tr><th>Award (description)</th><th>Supplier</th><th>Value</th><th></th></tr></thead><tbody>' + awards.slice(0, lim).map(arow).join('') + '</tbody></table></section>' +
        (awards.length > lim ? '<p class="tiny muted">Showing the latest ' + lim + ' of ' + awards.length + '.</p><a class="btn line-y big block more" data-replace href="#' + base + '?v=awards&n=' + (lim + 25) + '">Show more</a>' : '');
      var tenderList = '<section class="card"><h3>Open tenders</h3>' + (open.length ? '<div class="list flat" style="margin-top:8px">' + open.map(function (t) { return '<a href="#/t/' + BS.id(t.id) + '"><span class="grow"><b class="clip">' + esc(t.title) + '</b><span class="sub">' + esc(t.deadline ? 'Closes ' + BS.closesOn(t.deadline) : BS.NO_CLOSING) + '</span></span><b>' + (t.value ? BS.moneyShort(t.value) : 'See notice') + '</b>' + I('chev', 'chev') + '</a>'; }).join('') + '</div>' : '<div class="empty small" style="margin-top:8px">Nothing open from this buyer today. Follow them to see it here first.</div>') + '</section>';
      var avg = b.counted ? b.total / b.counted : null;
      var costs = '<section class="card"><h3>What this buyer awards</h3><table class="kv2"><tr><th>Awards with a value</th><td>' + b.counted + ' of ' + b.awards + '</td></tr><tr><th>Total awarded</th><td>' + (b.counted ? BS.money(b.total) : 'No published value') + '</td></tr><tr><th>Average award</th><td>' + (avg ? BS.money(avg) : 'No published value') + '</td></tr></table>' +
        '<p class="tiny muted">Framework ceilings and one-off very large awards are left out of the totals.</p></section>';
      if (view === 'overview') out += linksH + charts + latest + tenderList;
      else if (view === 'tenders') out += tenderList;
      else if (view === 'costs') out += costs + charts;
      else out += awardTab;
      return out;
    },
    mount: function (el, ctx) {
      if (el.querySelector('#olderwait')) BS.addOlder(el);
      var b = el.querySelector('#follow'); if (!b) return;
      b.addEventListener('click', function () {
        var f = BS.get('follow', []) || [], by = BS.byId('buyers', ctx.params.id), ids = by ? BS.buyerIds(by) : [ctx.params.id], i = BS.follows(f, by || { id: ctx.params.id }) ? 0 : -1;
        if (i < 0 && !BS.billing.isPro()) { BS.ui.lock('follow'); return; }   // batch J: following a buyer is Pro (unfollowing never is)
        if (i >= 0) f = f.filter(function (x) { return ids.indexOf(x) < 0; }); else f.push(ids[0]);
        BS.set('follow', f); BS.toast(i >= 0 ? 'No longer following' : 'Following. They show first in Buyers.'); BS.redraw();
      });
    }
  });
})();
