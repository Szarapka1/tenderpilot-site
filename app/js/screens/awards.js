/* Award history, award details and compare past awards (More > Past awards). Values a notice does not publish stay
   masked. Shared by companies.js and buyers.js: BS.winner, BS.awardState, BS.buyerKind. */
(function () {
  'use strict';
  var BS = window.BS, esc = BS.esc;
  var winner = BS.winner = function (a) { return a.suppliers.length ? a.suppliers[0] + (a.suppliers.length > 1 ? ' +' + (a.suppliers.length - 1) + ' more' : '') : 'Not named in the notice'; };
  var state = BS.awardState = function (name) { return BS.get(name, {}) || {}; };
  function fsel(label, attrs, options, set, caret) { return '<label class="fsel' + (caret ? ' caret' : '') + (set ? ' set' : '') + '"><span>' + label + '</span><select ' + attrs + ' aria-label="' + label + '">' + options + '</select></label>'; }
  /* The award list's filters. Until the visitor changes them, they start at the profile's first trade and area (batch C3);
     "Clear filters" shows every award. .auto marks filters Bidly chose, so the screen can say so. */
  BS.awardFilters = function () {
    var f = BS.get('awardFilters', null);
    if (f) return f;
    var p = BS.prefs(), area = p.areas.length === 1 ? p.areas[0] : p.home && p.areas.indexOf(p.home) >= 0 ? p.home : p.areas[0] || '';
    return p.trades.length || area ? { trade: p.trades[0] || '', area: area, auto: true } : {};
  };
  var awardsFrame = { tab: 'more', tabs: function () { return BS.intelTabs('/awards'); } };
  BS.AWARD_SEARCH_MS = 350;
  var liveTimer, typing = false;
  var AWARD_RE = /^\/award\/[^/]+$/;

  // ── award history ──
  function awardRows(f) {
    var q = (f.q || '').trim().toLowerCase(), since = f.date ? new Date(Date.now() - (+f.date) * 864e5).toISOString().slice(0, 10) : '';
    var band = (f.value || '').split('-'), free = BS.billing.awardSince();   // batch J: Free searches the last months only (config.json)
    var rows = BS.data.awards.filter(function (a) {
      if (free && !(a.date >= free)) return false;
      if (q && !BS.wordsMatch(a.title + ' ' + a.buyer + ' ' + a.suppliers.join(' '), q)) return false;   // batch M2: whole words or their start
      if (f.trade && a.trades.indexOf(f.trade) < 0) return false;
      if (f.area && !BS.awardInRegion(a, f.area)) return false;
      if (f.kind && BS.buyerKind(a.buyer_id) !== f.kind) return false;
      if (since && a.date < since) return false;
      if (f.value && (!awardValue(a) || a.value < +band[0] || (band[1] && a.value > +band[1]))) return false;
      return true;
    });
    return rows.sort(SORTS[f.sort] || SORTS['']);
  }
  /* Batch M3: what a value filter or the value sort reads. A framework's ceiling is not what a contract is worth, so it
     is never sorted or filtered as a value (it is still shown, called a ceiling). */
  function awardValue(a) { return a.framework ? 0 : a.value || 0; }
  /* The list's order is always set here (batch M3: it was the load order, so a first visit and a reload could differ).
     Latest first is the default; ties keep a fixed order by id. */
  var byId = function (a, b) { return a.id < b.id ? -1 : a.id > b.id ? 1 : 0; };
  var SORTS = {
    '': function (a, b) { return (b.date || '').localeCompare(a.date || '') || byId(a, b); },
    oldest: function (a, b) { return (a.date || '9999').localeCompare(b.date || '9999') || byId(a, b); },
    value: function (a, b) { return awardValue(b) - awardValue(a) || (b.date || '').localeCompare(a.date || '') || byId(a, b); }
  };
  BS.awardSorts = SORTS;
  var kinds;
  BS.buyerKind = function (id) {
    if (!kinds) { kinds = {}; (BS.data.buyers || []).forEach(function (b) { kinds[b.id] = b.kind; }); }
    return kinds[id] || 'Other';
  };
  function awardCard(m) {
    return '<article class="card acard"' + (m.go ? ' data-go="' + m.go + '"' : '') + '><div class="row top-align"><h3 class="grow"><a class="plain" href="#' + m.go + '">' + esc(m.title) + '</a></h3>' + (m.tag || '') + '</div>' +
      '<div class="meta">' + I('building') + '<span>Winner: <b>' + esc(m.winner) + '</b></span></div><div class="meta">' + I('coins') + '<span>Award value: <b>' + esc(m.value) + '</b></span></div>' +
      '<div class="meta">' + I('cal') + '<span>Awarded: ' + esc(m.date) + '</span></div><hr class="rule">' +
      '<div class="row afoot">' + I('pin', 'ico-s') + '<span class="grow">Trade: ' + esc(m.trade) + ' | Area: ' + esc(m.area) + '</span><a class="u nowrap" href="' + BS.href(m.src) + '"' + (BS.isExt(m.src) ? ' target="_blank" rel="noopener"' : '') + '>Source notice</a>' + I('chev', 'ico-s') + '</div></article>';
  }
  BS.route('/awards', Object.assign({
    title: 'Award history', needs: ['awards', 'buyers'], cls: 'awards',
    wide: true, split: { allow: [AWARD_RE], needs: ['awards'], empty: 'No award matches these filters.', first: function (ctx) { var r = BS.page(awardRows(BS.awardFilters()), ctx, 25).rows[0]; return r ? '/award/' + BS.id(r.id) : ''; } },
    view: function (ctx) {
      var f = BS.awardFilters(), rows = awardRows(f), pg = BS.page(rows, ctx, 25), since = BS.billing.awardSince();
      var o = BS.options;
      var out = BS.head('Award history', BS.dataTag({ cls: 'outline' })) + '<p class="lede">Past public contract award notices for construction and trade work, as published.</p>' +
        '<form id="as" class="srow" role="search"><div class="search grow">' + I('search') + '<input class="field" id="q" type="search" placeholder="Search awards (e.g. school, roof, scaffold)" value="' + esc(f.q || '') + '" aria-label="Search awards" autocomplete="off"></div><button class="btn y" type="submit" id="asgo">Search</button></form>' +
        '<div class="grid-3 afil">' + fsel('Trade', 'data-f="trade"', o(BS.data.meta.trades, f.trade, 'All trades'), f.trade, 1) + fsel('Area', 'data-f="area"', o(BS.data.meta.regions.concat([['UK-wide', 'No region named']]), f.area, 'All areas'), f.area, 1) +
        fsel('Buyer', 'data-f="kind"', o([['Councils', 'Councils'], ['NHS', 'NHS'], ['Education', 'Education'], ['Housing', 'Housing'], ['Other', 'Other']], f.kind, 'All buyers'), f.kind, 1) + '</div>' +
        '<div class="grid-2 afil">' + fsel('Date', 'data-f="date"', o([['90', 'Last 3 months'], ['365', 'Last 12 months'], ['730', 'Last 2 years']], f.date, 'Any time'), f.date, 1) +
        fsel('Contract value', 'data-f="value"', o([['1-50000', 'Up to £50k'], ['50000-250000', '£50k to £250k'], ['250000-1000000', '£250k to £1m'], ['1000000-', 'Over £1m']], f.value, 'Any value'), f.value, 1) + '</div>' +
        '<div class="row asort"><select class="field slim caret sortsel" data-f="sort" aria-label="Sort">' + BS.options([['', 'Sort: Latest first'], ['oldest', 'Sort: Oldest first'], ['value', 'Sort: Highest value (ceilings last)']], f.sort || '') + '</select><button class="link right" type="button" id="clear">Clear filters</button></div>' +
        '<p class="tiny muted" id="histnote">' + esc(BS.historyNote(BS.data.awards)) + '</p>' +
        (f.auto ? '<p class="tiny muted" id="autof">Showing your trade and area from your profile. Clear filters to see every award.</p>' : '') +
        (since ? '<p class="small" id="freehist">Free plan: awards from ' + esc(BS.date(since)) + ' on (the last ' + BS.billing.limits().months + ' months). The Pro plan searches every award Bidly holds. <a class="link y" href="#/plan">See the plans</a>.</p>' : BS.olderLine());
      /* Batch O: an area filter takes only awards that name the area; how many name none is said, as Find work says it. */
      if (f.area && f.area !== 'UK-wide') {
        var none = awardRows(Object.assign({}, f, { area: '' })).filter(BS.noRegion).length;
        if (none) out += '<p class="tiny muted" id="anoregion">' + none.toLocaleString('en-GB') + (none === 1 ? ' more award that fits the other filters names' : ' more awards that fit the other filters name') + ' no region, so ' + (none === 1 ? 'it is' : 'they are') + ' not shown under ' + esc(f.area) + '. <button class="link y" type="button" id="seenoregion">Show ' + (none === 1 ? 'it' : 'them') + '</button></p>';
      }
      return out + '<div class="row small acount"><span class="grow">' + rows.length.toLocaleString('en-GB') + ' award' + (rows.length === 1 ? '' : 's') + '</span><a class="link" href="#/awards/compare">' + I('scales', 'ico-xs') + 'Compare</a><button class="link" type="button" id="csv">' + I('download', 'ico-xs') + 'Export</button></div>' +
        (rows.length ? pg.rows.map(function (a) {
          return awardCard({ go: '/award/' + BS.id(a.id), title: a.title, tag: a.framework ? '<span class="tag outline">Framework</span>' : '', winner: winner(a), value: BS.awardValueText(a), date: BS.awardDate(a), trade: a.trades.map(BS.shortTrade).join(', ') || '—', area: BS.regionsLabel(a.regions, a), src: a.url });
        }).join('') + BS.pager(pg, '/awards') : '<div class="empty"><b>No awards match.</b><br>Loosen a filter or clear them.</div>') + (since ? BS.ui.lockHtml('awards') : '');
    },
    mount: function (el) {
      if (el.querySelector('#olderwait')) BS.addOlder(el);   // the whole record is Pro's (Free searches the last months, all in the first files)
      function keep() { var f = BS.awardFilters(); delete f.auto; f.q = el.querySelector('#q').value; el.querySelectorAll('[data-f]').forEach(function (s) { f[s.getAttribute('data-f')] = s.value; }); BS.set('awardFilters', f); BS.refilter('/awards'); }
      el.addEventListener('change', function (e) { if (e.target.hasAttribute('data-f')) keep(); });
      el.querySelector('#as').addEventListener('submit', function (e) { e.preventDefault(); keep(); });
      /* Batch M3: the list follows the words as they are typed (a short pause), as well as on Search or Enter; the box
         keeps the focus and the caret through the redraw. */
      var q = el.querySelector('#q');
      if (typing) { typing = false; q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
      q.addEventListener('input', function () { clearTimeout(liveTimer); liveTimer = setTimeout(function () { if (!document.body.contains(q)) return; typing = document.activeElement === q; keep(); }, BS.AWARD_SEARCH_MS); });
      el.querySelector('#clear').addEventListener('click', function () { BS.set('awardFilters', {}); BS.refilter('/awards'); });
      var nr = el.querySelector('#seenoregion');   // review of batch O: what an area filter leaves out can be opened
      if (nr) nr.addEventListener('click', function () { var f = Object.assign({}, BS.awardFilters(), { area: 'UK-wide' }); delete f.auto; BS.set('awardFilters', f); BS.refilter('/awards'); });
      el.querySelector('#csv').addEventListener('click', function () {
        var rows = awardRows(BS.awardFilters()), out = [['Title', 'Buyer', 'Winner', 'Award value (GBP)', 'Framework ceiling (GBP)', 'Awarded', 'Region', 'Trades', 'Source notice']];
        rows.forEach(function (a) { out.push([a.title, a.buyer, a.suppliers.join('; '), a.framework ? '' : a.value || '', a.framework ? a.value || '' : '', a.date, a.regions.join('; '), a.trades.map(BS.shortTrade).join('; '), a.url]); });
        BS.download('bidly-awards.csv', BS.csv(out)); BS.toast('Exported all ' + rows.length.toLocaleString('en-GB') + ' award' + (rows.length === 1 ? '' : 's') + ' in this list');
      });
    }
  }, awardsFrame));

  // ── award details ──
  /* Batch G: the description, the procedure and any published value too small to be a contract total come from the
     award's text file (data/awards/text/NN.json, BS.awardText), fetched when the award opens; until then they say Loading. */
  function detailValue(a) {
    var note = function (t, id) { return '<span class="tiny muted cur-note"' + (id ? ' id="' + id + '"' : '') + ' style="display:block">' + esc(t) + '</span>'; };
    if (a.value) return esc(BS.awardValueText(a)) + (a.framework ? note('The most all the framework\u2019s contracts together may be worth, shared by every winner: not what any one firm was paid, so Bidly adds it to no total.', 'aceil') : '') + (a.currency === 'GBP' ? '' : note(a.foreign ? 'In ' + a.foreign + ', as published; left out of every £ figure.' : BS.CURRENCY_NOTE));
    if (a.value_published) return 'Value not published' + note('The notice gives \u00a3' + (a.value_published % 1 ? a.value_published.toFixed(2) : a.value_published.toLocaleString('en-GB')) + ', too small to be what the contract is worth (probably a rate, a score or a placeholder), so Bidly leaves it out of every figure.', 'avalnote');
    return 'Value not published';
  }
  /* Batch M3: "Related awards" share a trade with this award, its size and an area: a framework only with frameworks,
     a value only within RELATED_SIZE times of it, an award with no value only with others that have none. Latest first. */
  BS.RELATED_SIZE = 3;
  BS.relatedAwards = function (a, all, most) {
    var size = function (x) { return x.framework ? 'f' : x.value && !x.foreign ? 'v' : 'n'; }, k = size(a);
    var near = function (x) { return k !== 'v' || (x.value <= a.value * BS.RELATED_SIZE && x.value * BS.RELATED_SIZE >= a.value); };
    return all.filter(function (x) {
      return x.id !== a.id && x.url !== a.url && size(x) === k && near(x) && x.trades.some(function (t) { return a.trades.indexOf(t) >= 0; }) && x.regions.some(function (r) { return a.regions.indexOf(r) >= 0; });
    }).sort(SORTS['']).slice(0, most || 3);
  };
  function relatedWhy(a) {
    var k = a.framework ? 'other frameworks' : a.value && !a.foreign ? 'awards worth ' + BS.moneyShort(a.value / BS.RELATED_SIZE) + ' to ' + BS.moneyShort(a.value * BS.RELATED_SIZE) : 'awards with no published value';
    return 'Latest ' + k + ' in the same trade (' + (a.trades.map(BS.shortTrade).join(', ') || 'none tagged') + ') and area.';
  }
  /* Batch O: where the region comes from when it is not simply the notice's own list (tools/places.py). */
  function placeWords(a) {
    return a.overseas ? '' : a.place_from === 'buyer' ? 'The notice names no one place: this is the region of its buyer.' : a.place_from === 'client' ? 'The notice names no region: the body its text says the work is for works here, by its other notices.' : a.place_from === 'project' ? 'The notice names no region: another notice of the same project is here.' : a.place_from === 'title' ? 'Read from this award\u2019s own title.' : a.place_from === 'portal' ? 'The notice names no region; it is on this country\u2019s own notice service.' : '';
  }
  function fillText(el, a) {
    var pl = el.querySelector('#aplace');
    if (pl) { pl.textContent = placeWords(a); pl.hidden = !placeWords(a); }
    var v = el.querySelector('#aval'), p = el.querySelector('#aproc'), d = el.querySelector('#adesc');
    if (v) v.innerHTML = detailValue(a);
    if (p) p.textContent = a.method || 'Not given';
    if (d) { d.textContent = a.description || ''; d.hidden = !a.description; }
  }
  BS.route('/award/:id', Object.assign({
    title: 'Award details', needs: ['awards'], cls: 'award',
    view: function (ctx) {
      var a = BS.withText(BS.byId('awards', ctx.params.id));
      if (!a && BS.olderCount()) return BS.back('/awards', 'Award history', '', 'chevl') + '<p class="small muted" id="olderwait" role="status">Looking in the older awards\u2026</p>' + BS.ui.skeleton(4);   // from before 2025: its file is on its way
      if (!a) return BS.back('/awards', 'Award history', '', 'chevl') + '<div class="empty"><b>This award is not in the list.</b></div>';
      var kv = function (icon, k, v) { return '<div class="kvr">' + I(icon) + '<span class="k">' + k + '</span><span class="v">' + v + '</span></div>'; };
      var top = BS.back('/awards', 'Award history', BS.dataTag({ cls: 'outline' }), 'chevl') + '<h1>Award details</h1><p class="lede">Contract award notice information as published.</p>';
      var related = BS.relatedAwards(a, BS.data.awards);
      var cmp = BS.get('compare', []) || [], inCmp = cmp.indexOf(a.id) >= 0;
      return top + '<article class="card adet"><div class="row top-align"><h2 class="grow">' + esc(a.title) + '</h2>' + BS.dataTag({ live: 'From the notice' }) + '</div><div class="kvs">' +
        kv('building', 'Buyer', '<a class="link" href="#/buyer/' + BS.id(a.buyer_id) + '">' + esc(a.buyer) + '</a>') +
        kv('people', 'Winning supplier', a.suppliers.length ? a.suppliers.map(function (s, i) { return '<a class="link" href="#/company/' + BS.id(a.supplier_ids[i]) + '">' + esc(s) + '</a>'; }).join(', ') : 'Not named in the notice') +
        kv('coins', 'Award value', '<span id="aval">' + detailValue(a) + '</span>') + kv('cal', 'Awarded date', esc(BS.awardDate(a))) +
        kv('wrench', 'Trade', esc(a.trades.map(BS.shortTrade).join(', ') || '—')) + kv('pin', 'Region', a.overseas ? esc(BS.OUTSIDE + ' (' + a.overseas + '): the notice text mentions \u201c' + a.overseasWhy + '\u201d') + ' ' + BS.prov('inf') : (a.regions[0] === 'UK-wide' ? 'No region named' : esc(a.regions.join(', ')) + ', UK') + '<span class="tiny muted cur-note" id="aplace" style="display:block"' + (placeWords(a) ? '' : ' hidden') + '>' + esc(placeWords(a)) + '</span>') +
        kv('cal', 'Contract duration', 'See notice') + kv('doc', 'Procedure', '<span id="aproc">' + (a.textIn ? esc(a.method || 'Not given') : 'Loading\u2026') + '</span>') + '</div>' +
        '<p class="small muted" id="adesc" style="margin:10px 0 0"' + (a.textIn && a.description ? '' : ' hidden') + '>' + (a.textIn ? esc(a.description || '') : '') + '</p>' +
        '<a class="btn y block srcbtn" href="' + BS.href(a.url) + '" target="_blank" rel="noopener">' + I('ext') + 'View source notice</a>' +
        '<button class="btn block thin" id="cmp" style="margin-top:10px">' + I('scales') + (inCmp ? 'In your comparison' : 'Add to comparison') + '</button></article>' +
        '<h2 class="rel">Related awards</h2><p class="small muted" id="relwhy" style="margin:2px 0 10px">' + esc(relatedWhy(a)) + '</p>' +
        (related.length ? related.map(function (x) { return '<a class="inforow rrow" href="#/award/' + BS.id(x.id) + '"><span class="grow"><b class="clip">' + esc(x.title) + '</b><span class="sub">' + esc(x.trades.map(BS.shortTrade).join(', ')) + ' | ' + esc(BS.awardValueText(x, true)) + ' | ' + esc(x.regions.join(', ')) + ' | Awarded: ' + BS.awardDate(x) + '</span></span>' + I('chev', 'chev') + '</a>'; }).join('') : '<div class="empty small">No award of the same trade, size and area found.</div>') +
        '<a class="srcdet" href="#/sources">' + I('info') + '<span class="u">Source details</span>' + I('chev', 'ico-s') + '</a>';
    },
    mount: function (el, ctx) {
      var a = BS.byId('awards', ctx.params.id);
      if (!a) { BS.addOlder(el); return; }
      if (a && !a.textIn) BS.awardText([a]).then(function () { if (document.body.contains(el)) fillText(el, a); }, function () { var p = el.querySelector('#aproc'); if (p) p.textContent = 'Could not load: see the notice'; });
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
    title: 'Compare past awards', tab: 'more', tabs: function () { return BS.intelTabs('/awards/compare'); }, needs: ['awards'], cls: 'compare',
    view: function () {
      var top = BS.back('/awards', 'Awards', '', 'chevl') + BS.head('Compare past awards', BS.dataTag()) + '<p class="lede">Compare 2–3 awarded projects you choose to inform your bid approach and cost positioning.</p>';
      var card = function (selects) { return '<section class="card cmpsel"><h3>Select comparable awarded projects (2–3)</h3>' + selects + '<div class="row cbtns"><button class="btn line-y s2" type="button" id="add">' + I('plus') + 'Add comparable</button><button class="btn thin s2" type="button" data-srcs aria-controls="notices">' + I('doc') + 'View source notices</button></div></section>'; };
      var table = function (cols, rows) { return '<section class="card cmptab"><h3>Comparison (awarded projects)</h3><div class="scroll-x"><table class="grid"><thead><tr><th>Item</th>' + cols.map(function (c) { return '<th>' + c + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.map(function (r) { return '<tr><th>' + r[0] + '</th>' + r.slice(1).map(function (v) { return '<td>' + v + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div></section>'; };
      var strip = function (text, href) { return '<section class="istrip" id="notices">' + I('info') + '<span class="grow">' + text + '</span><a class="btn thin s" href="' + BS.href(href) + '"' + (BS.isExt(href) ? ' target="_blank" rel="noopener"' : '') + '>' + I('doc') + 'Source details</a></section>'; };
      var st = state('compareState'), trade = BS.prefs().trades[0] || '';
      var pool = BS.data.awards.filter(function (a) { return a.value && a.counted && !a.overseas && (!trade || a.trades.indexOf(trade) >= 0); }).slice(0, 150);
      var picks = (BS.get('compare', null) || []).slice(0, 3);   // only awards the visitor chose (batch C3: no automatic picks)
      var slots = Math.max(2, Math.min(3, st.slots || picks.length || 3));
      var chosen = picks.slice(0, slots).map(function (id) { return BS.byId('awards', id); }).filter(Boolean);
      function picker(i) {
        var cur = picks[i] || '', list = pool.slice(), have = BS.byId('awards', cur);
        if (have && list.indexOf(have) < 0) list.unshift(have);
        return '<div><label class="f" for="p' + i + '">Project ' + 'ABC'[i] + ' (awarded)</label><select class="field" id="p' + i + '" data-slot="' + i + '">' + BS.options(list.map(function (a) { return [a.id, a.title.slice(0, 60) + ' – ' + BS.moneyShort(a.value)]; }), cur, 'Choose an award') + '</select></div>';
      }
      var sel = ''; for (var i = 0; i < slots; i++) sel += picker(i);
      var rowsDef = [['Scope', function (a) { return esc(a.title); }], ['Trade', function (a) { return esc(a.trades.map(BS.shortTrade).join(', ') || '—'); }], ['Region', function (a) { return esc(a.regions.join(', ')); }],
        ['Award value (£, as published)', function (a) { return esc(BS.awardValueText(a)); }], ['Year', function (a) { return a.date ? a.date.slice(0, 4) : '—'; }], ['Buyer', function (a) { return esc(a.buyer); }], ['Winner', function (a) { return esc(winner(a)); }]];
      var out = top + card(sel).replace('id="add">' + I('plus') + 'Add comparable', slots < 3 ? 'id="add">' + I('plus') + 'Add comparable' : 'id="less">' + I('x') + 'Remove Project C');
      if (chosen.length < 2) out += '<section class="card cmptab"><h3>Comparison (awarded projects)</h3><div class="empty small" id="cmpempty">Choose at least two awards above to compare them, or open an award and tap \u201cAdd to comparison\u201d.</div></section>';
      else {
        out += table(chosen.map(function (a, i) { return 'Project ' + 'ABC'[i]; }), rowsDef.map(function (r) { return [r[0]].concat(chosen.map(r[1])); }));
        var vals = chosen.filter(function (a) { return a.value && !a.framework; }).map(function (a) { return a.value; });
        if (vals.length >= 2) out += '<p class="small" style="margin:10px 2px 0">Spread: <b>' + BS.money(Math.min.apply(null, vals)) + '</b> to <b>' + BS.money(Math.max.apply(null, vals)) + '</b>. Average: <b>' + BS.money(vals.reduce(function (s, v) { return s + v; }, 0) / vals.length) + '</b>.</p>';
      }
      if (chosen.length < picks.slice(0, slots).length) out += BS.olderLine();   // one picked is from before 2025
      out += strip('Figures as published in each award notice. Check the relevant source notices for full contract details.', chosen[0] ? chosen[0].url : '#/sources');
      if (chosen.length) out += '<div class="small cmp-srcs" id="cmp-srcs" style="margin-top:6px">' + chosen.map(function (a, i) { return '<a class="link" style="display:inline-block;margin:4px 12px 0 0" href="' + BS.href(a.url) + '" target="_blank" rel="noopener">Project ' + 'ABC'[i] + ': source notice</a>'; }).join('') + '</div>';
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
      var st = state('compareState');
      if (el.querySelector('#olderwait')) BS.addOlder(el);
      el.addEventListener('change', function (e) {
        var slot = e.target.getAttribute('data-slot'); if (slot == null) return;
        var picks = Array.prototype.map.call(el.querySelectorAll('[data-slot]'), function (s) { return s.value; });
        picks[+slot] = e.target.value; BS.set('compare', picks.filter(Boolean)); BS.redraw();
      });
      var add = el.querySelector('#add'), less = el.querySelector('#less');
      if (add) add.addEventListener('click', function () { st.slots = 3; BS.set('compareState', st); BS.redraw(); });
      if (less) less.addEventListener('click', function () { st.slots = 2; BS.set('compareState', st); var picks = Array.prototype.map.call(el.querySelectorAll('[data-slot]'), function (s) { return s.value; }).slice(0, 2); BS.set('compare', picks.filter(Boolean)); BS.redraw(); });
    }
  });
})();
