/* Screens: the Intelligence hub (who wins, who buys, what it was worth, from published award notices) and the
   design-system catalogue. Everything on the hub is counted from the award data; nothing is estimated or invented. */
(function () {
  'use strict';
  var BS = window.BS, esc = BS.esc, EX = window.EX;

  BS.intelTabs = function (cur) { return BS.topTabs([['/intel', 'Overview'], ['/awards', 'Awards'], ['/companies', 'Winners'], ['/buyers', 'Buyers'], ['/awards/compare', 'Compare']], cur); };
  var DETAIL = [/^\/award\/[^/]+$/, /^\/company\/[^/]+$/, /^\/buyer\/[^/]+$/];

  function topBy(list, keyFn, nameFn) {
    var m = {};
    list.forEach(function (a) { keyFn(a).forEach(function (k, i) { if (!k) return; var x = m[k] || (m[k] = { id: k, name: nameFn(a, i), n: 0, v: 0 }); x.n++; if (a.counted && a.value) x.v += a.value; }); });
    return Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return b.n - a.n || b.v - a.v; });
  }
  function median(vals) { var s = vals.slice().sort(function (a, b) { return a - b; }), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; }
  function row(href, title, sub, right) { return '<a href="#' + href + '"><span class="grow"><b class="clip">' + esc(title) + '</b><span class="sub clip">' + esc(sub) + '</span></span>' + (right ? '<b class="nowrap small">' + esc(right) + '</b>' : '') + I('chev', 'chev') + '</a>'; }

  BS.route('/intelligence', { redirect: '/intel' });
  BS.route('/intel', {
    title: 'Intelligence', tab: 'intel', tabs: function () { return BS.intelTabs('/intel'); }, needs: ['awards', 'buyers', 'suppliers'], cls: 'intel', wide: true,
    split: { allow: DETAIL, needs: ['awards', 'buyers', 'suppliers'], empty: 'Choose an award, winner or buyer on the left.' },
    view: function () {
      var head = BS.head('Intelligence', BS.dataTag()) + '<p class="lede">Who wins public construction work, who buys it and what it was worth, from published contract award notices.</p>';
      if (BS.ex) {
        return head + '<section class="card"><div class="sechead" style="margin-top:0"><h2>Recent awards</h2><span class="tag">Example data</span></div><div class="list flat">' +
          EX.awards.map(function (a) { return row('/award/example', a[0], a[1] + ' · Value: View notice', ''); }).join('') + '</div></section>' +
          '<section class="card"><div class="sechead" style="margin-top:0"><h2>Who wins this work</h2><span class="tag">Example data</span></div><div class="list flat">' +
          EX.companies.map(function (c) { return row('/company/example', c.name, c.loc, c.n + ' awards'); }).join('') + '</div></section>' +
          '<section class="card"><div class="sechead" style="margin-top:0"><h2>Who buys it</h2><span class="tag">Example data</span></div><div class="list flat">' +
          EX.buyers.map(function (b) { return row('/buyer/example', b.name, b.meta, ''); }).join('') + '</div></section>';
      }
      var p = BS.prefs(), today = BS.today();
      var scoped = BS.data.awards.filter(function (a) {
        return (!p.trades.length || a.trades.some(function (x) { return p.trades.indexOf(x) >= 0; })) && (!p.areas.length || p.areas.some(function (r) { return BS.inRegion(a, r); }));
      });
      var scope = BS.hasProfile(p) && (p.trades.length || p.areas.length) ? '<div class="card tight profline"><span class="grow"><span class="small muted">Showing your trades and area ' + BS.prov('you') + '</span><b class="clip">' + esc((p.trades.map(BS.shortTrade).join(', ') || 'All trades') + ' \u00b7 ' + (p.areas.join(', ') || 'Anywhere in the UK')) + '</b></span><a class="btn thin s" href="#/start">Edit</a></div>'
        : '<a class="inforow hl" href="#/start" style="margin:0 0 10px">' + I('wrench', 'ico y') + '<span class="grow"><b>Showing all UK construction awards</b><span class="sub">Save your trades and area to narrow this to your market.</span></span>' + I('chev', 'chev') + '</a>';
      if (!scoped.length) return head + scope + '<div class="empty"><b>No award notices for your trades and area yet.</b><br>Widen your area, or <a class="link" href="#/awards">browse every award</a>.</div>';
      var vals = scoped.filter(function (a) { return a.counted && a.value && !a.overseas; }).map(function (a) { return a.value; }), med = vals.length >= 5 ? median(vals) : null;
      var recent = scoped.filter(function (a) { return a.date && a.date <= today; }).sort(function (a, b) { return b.date.localeCompare(a.date); }).slice(0, 6);
      var winners = topBy(scoped, function (a) { return a.supplier_ids || []; }, function (a, i) { return a.suppliers[i]; }).slice(0, 6);
      var buyers = topBy(scoped, function (a) { return [a.buyer_id]; }, function (a) { return a.buyer; }).slice(0, 6);
      var follow = (BS.get('follow', []) || []).map(function (id) { return BS.byId('buyers', id); }).filter(Boolean);
      var stats = '<div class="istats"><div class="stat"><span><span class="l">Award notices</span><b>' + scoped.length.toLocaleString('en-GB') + '</b></span></div>' +
        '<div class="stat"><span><span class="l">With a published value</span><b>' + vals.length.toLocaleString('en-GB') + '</b></span></div>' +
        '<div class="stat"><span><span class="l">Middle award value</span><b>' + (med != null ? BS.moneyShort(med) : '£—') + '</b></span></div></div>' +
        '<p class="tiny muted" style="margin:6px 0 12px">Counted by Bidly from published notices ' + BS.prov('calc') + '. ' + (med != null ? 'The middle value is the median of ' + vals.length + ' published award values; framework ceilings, one-off very large awards and work outside the UK are left out.' : 'Fewer than 5 published values, so no middle value is shown.') + '</p>';
      var sec = function (title, tag, body) { return '<section class="card isec"><div class="sechead" style="margin-top:0"><h2>' + title + '</h2>' + tag + '</div>' + body + '</section>'; };
      return head + scope + stats + '<div class="igrid">' +
        sec('Recent awards', BS.prov('pub'), recent.length ? '<div class="list flat">' + recent.map(function (a) { return row('/award/' + BS.id(a.id), a.title, BS.date(a.date) + ' · ' + (a.suppliers[0] || 'Winner not named') + ' · ' + BS.regionsLabel(a.regions, a), a.value ? (a.framework ? 'Ceiling ' : '') + BS.awardMoney(a, true) : '£—'); }).join('') + '</div>' : '<div class="empty small">No dated awards yet.</div>') +
        sec('Who wins this work', BS.prov('calc', 'Counted from notices'), winners.length ? '<div class="list flat">' + winners.map(function (w) { return row('/company/' + BS.id(w.id), w.name, w.n + ' award' + (w.n === 1 ? '' : 's') + (w.v ? ' · ' + BS.moneyShort(w.v) + ' published value' : ''), ''); }).join('') + '</div>' : '<div class="empty small">No winners named in these notices.</div>') +
        sec('Who buys it', BS.prov('calc', 'Counted from notices'), '<div class="list flat">' + buyers.map(function (b) { return row('/buyer/' + BS.id(b.id), b.name, b.n + ' award' + (b.n === 1 ? '' : 's') + (b.v ? ' · ' + BS.moneyShort(b.v) + ' published value' : ''), ''); }).join('') + '</div>') +
        (follow.length ? sec('Buyers you follow', BS.prov('you'), '<div class="list flat">' + follow.map(function (b) { return row('/buyer/' + BS.id(b.id), b.name, b.awards + ' awards · ' + BS.buyerOpen(b.id) + ' open now', ''); }).join('') + '</div>') : '') +
        '</div><p class="small" style="margin-top:12px"><a class="link" href="#/awards/compare">Compare past awards side by side</a> · <a class="link" href="#/sources">Where the data comes from</a></p>';
    }
  });

  // ── the design system, as a live catalogue ──
  BS.route('/design', {
    title: 'Design system', tab: '', cls: 'design', wide: true,
    view: function () {
      var sw = function (name, v, ink) { return '<div class="swatch"><i style="background:' + v + (ink ? ';border-color:#ffffff55' : '') + '"></i><b>' + name + '</b><span class="tiny muted">' + v + '</span></div>'; };
      var sample = 'data-example="Sample on the design page: it shows the style only"';
      var sec = function (t, body) { return '<section class="card dsec"><h2>' + t + '</h2>' + body + '</section>'; };
      return BS.head('Design system', '<span class="tag outline">Reference</span>') + '<p class="lede">The tokens and components every Bidly screen is built from. Source: css/system.css.</p>' +
        '<div class="dgrid2">' +
        sec('Colour', '<div class="swatches">' + sw('--bg navy', '#0b1d33') + sw('--card', '#0f2b47') + sw('--line', '#2c4f70') + sw('--yellow safety', '#ffc907') + sw('--ink', '#0b1b2e') + sw('--muted', '#b8c7d9') + sw('--ok', '#b9e3a8') + sw('--check', '#ffd970') + sw('--no', '#ffb4a8') + '</div><p class="small muted">Yellow marks the one main action on a screen, and the active destination.</p>') +
        sec('Type scale', '<div class="t-hero">Hero 44</div><div class="t-3xl">3XL 34</div><div class="t-2xl">2XL 26 page title</div><div class="t-xl">XL 22</div><div class="t-l">L 18 section</div><div class="t-m">M 15 body text</div><div class="t-s">S 13 secondary</div><div class="t-xs">XS 11.5 labels</div>') +
        sec('Spacing', '<div class="spaces">' + [4, 8, 12, 16, 24, 32, 48].map(function (n, i) { return '<div><i style="width:' + n + 'px"></i><span class="tiny">--sp-' + (i + 1) + ' ' + n + 'px</span></div>'; }).join('') + '</div>') +
        sec('Buttons', '<div class="row wrap"><button class="btn y" ' + sample + '>Primary</button><button class="btn" ' + sample + '>Secondary</button><button class="btn line-y" ' + sample + '>Outline</button><button class="btn thin s" ' + sample + '>Small</button><span class="btn off">Unavailable</span></div><p class="small muted">An action that cannot work is shown as unavailable with the reason, never as a button that does nothing.</p>') +
        sec('Chips', '<div class="row wrap"><span class="chip yellow">Roofing<button type="button" ' + sample + ' aria-label="Remove">' + I('x') + '</button></span><span class="chip outline">London<button type="button" ' + sample + ' aria-label="Remove">' + I('x') + '</button></span></div>') +
        sec('Badges', '<div class="row wrap"><span class="tag">Default</span><span class="tag live">Live data</span><span class="tag outline">Outline</span><span class="tag yellow">Open tender</span><span class="tag green">Open</span><span class="tag new">NEW</span></div>') +
        sec('What a figure is', '<div class="row wrap">' + BS.prov('pub') + BS.prov('you') + BS.prov('calc') + BS.prov('inf') + '</div><p class="small muted">Published: from an official notice or statistic. You entered: from your profile or your own notes. Calculated: worked out by Bidly from published figures. Inferred: Bidly\u2019s reading of notice text, to be checked.</p>') +
        sec('Eligibility', '<div class="stack">' + BS.eligBadge('ok') + '<br>' + BS.eligBadge('check') + '<br>' + BS.eligBadge('no') + '</div><p class="small muted">Worked out only from fields the notice publishes and the visitor\u2019s saved profile; anything else is \u201cNeeds checking\u201d.</p>') +
        sec('Cards', '<div class="card tight"><b>Card, tight</b><p class="small muted" style="margin:4px 0 0">Content group on the navy page.</p></div><div class="card hl" style="margin-top:10px"><b>Card, highlighted</b></div>') +
        sec('Inputs', '<label class="flabel" for="d-text">Text field</label><input class="field" id="d-text" placeholder="Placeholder"><div class="search" style="margin-top:10px">' + I('search') + '<input class="field" placeholder="Search field" aria-label="Search sample"></div>' +
          '<label class="fsel" style="margin-top:10px"><span>Select with label</span><select aria-label="Select sample"><option>Option</option></select></label><div class="row" style="margin-top:10px"><label class="tgl0 row">' + BS.toggle('d-sw', true) + '<span class="small">Switch</span></label><label class="radio"><input type="radio" name="d-r" checked>Radio</label></div>') +
        sec('Toast', '<button class="btn thin s" id="d-toast">Show a toast</button><p class="small muted">A short confirmation of what really happened. Never shown for something that did not happen.</p>') +
        sec('Nav item', '<nav class="nav5 demo" aria-label="Sample"><a href="#/" aria-current="page"><span class="in">' + I('home') + '<span>Home</span></span></a><a href="#/find"><span class="in">' + I('search') + '<span>Find work</span></span></a></nav><p class="small muted">Five destinations: Home, Find work, My bids, Intelligence, Costs. A bottom bar under 700px wide, a rail of icons on a tablet, a labelled rail on a desktop. Account, notifications, plans and billing, and help are in the header menu.</p>') +
        sec('Split pane', '<div class="split demo"><div class="pane-list"><div class="card tight is-sel">Selected item</div><div class="card tight">Item</div></div><div class="pane-detail"><b>Detail of the selected item</b><p class="small muted">On a desktop (1024px and wider), Find work and Intelligence show the list at left and the chosen item at right.</p></div></div>') +
        '</div>';
    },
    mount: function (el) { el.querySelector('#d-toast').addEventListener('click', function () { BS.toast('This is a toast'); }); }
  });
  // ── Ask Bidly: a typed request, answered by plain code (js/router.js) or handed to the Worker (js/worker.js, off) ──
  BS.askBox = function (where) {
    if (BS.ex) return '';
    return '<section class="card askbox" id="ask" aria-labelledby="ask-h"><div class="askhead"><h2 id="ask-h">' + I('search', 'ico-s') + 'Ask Bidly</h2><span class="tiny muted">Searches, counts, sums and reminders. No AI.</span></div>' +
      '<form id="ask-form" class="askrow" autocomplete="off"><input class="field grow" id="ask-q" type="text" maxlength="300" enterkeyhint="go" placeholder="e.g. ' + esc(where === 'home' ? 'median award for electrical' : 'roofing tenders in Scotland over £100k closing this week') + '" aria-label="Ask Bidly a question">' +
      '<button class="btn y s" type="submit">Ask</button></form><div id="ask-out" class="askout" aria-live="polite"></div></section>';
  };
  function list(items) {
    return items.length ? '<div class="list flat askl">' + items.map(function (x) { return '<a href="' + x.href + '"><span class="grow"><b class="clip">' + esc(x.title) + '</b><span class="sub clip">' + esc(x.sub) + '</span></span>' + (x.right ? '<b class="nowrap small">' + esc(x.right) + '</b>' : '') + I('chev', 'chev') + '</a>'; }).join('') + '</div>' : '';
  }
  BS.askHtml = function (A) {
    if (A.route === 'worker') {
      return '<div class="askans worker" data-route="worker"><p class="askoff"><b>' + esc(A.worker.text) + '</b></p>' +
        '<p class="small muted">' + esc(A.why || '') + ' ' + esc(A.worker.why || '') + '</p>' +
        '<p class="tiny muted">Bidly can answer these in plain code: ' + BS.router.HELP.slice(0, 4).map(function (h) { return '<button type="button" class="link" data-ask="' + esc(h) + '">' + esc(h) + '</button>'; }).join(' \u00b7 ') + '</p></div>';
    }
    var notes = A.unknown.map(function (u) { return '<li class="warnn">Not used: ' + esc(u) + '</li>'; }).concat(A.notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }));
    return '<div class="askans code" data-route="code" data-intent="' + esc(A.intent) + '"><p class="askmeta">' + BS.prov(A.prov || 'calc', A.prov === 'you' ? 'Your entries' : 'Calculated') + '<span class="tiny muted">Worked out in plain code on Bidly\u2019s data. No AI was used.</span></p>' +
      '<p class="askhl"><b>' + esc(A.headline || '') + '</b></p>' +
      (A.read.length ? '<p class="small muted askread">' + (A.intent === 'calc' ? 'Sum: ' : 'Read as: ') + esc(A.read.join(' \u00b7 ')) + '</p>' : '') +
      (notes.length ? '<ul class="tiny muted asknotes">' + notes.join('') + '</ul>' : '') + list(A.items) +
      (A.examples ? '<p class="small">' + A.examples.map(function (h) { return '<button type="button" class="link" data-ask="' + esc(h) + '">' + esc(h) + '</button>'; }).join(' \u00b7 ') + '</p>' : '') +
      '<div class="row askbtns">' + (A.ics ? '<button type="button" class="btn s y" id="ask-ics">' + I('cal', 'ico-s') + 'Download calendar reminders</button>' : '') +
      (A.find ? '<button type="button" class="btn s thin" id="ask-find">Show all in Find work</button>' : A.more ? '<a class="btn s thin" href="' + A.more.href + '">' + esc(A.more.label) + '</a>' : '') + '</div></div>';
  };
  BS.mountAsk = function (el) {
    var form = el.querySelector('#ask-form'); if (!form) return;
    var out = el.querySelector('#ask-out'), input = el.querySelector('#ask-q');
    function run(q) {
      input.value = q; out.innerHTML = '<p class="tiny muted">Working it out\u2026</p>';
      return BS.router.answer(q).then(function (A) {
        out.innerHTML = BS.askHtml(A);
        var f = out.querySelector('#ask-find'); if (f) f.addEventListener('click', function () { BS.set('filters', A.find); if (/^\/find/.test(location.hash.slice(1))) BS.redraw(); else BS.go('/find'); });
        var c = out.querySelector('#ask-ics'); if (c) c.addEventListener('click', function () { BS.download('bidly-deadlines.ics', BS.router.ics(A.ics.tenders, A.ics.daysBefore), 'text/calendar'); BS.toast('Calendar file downloaded. Open it to add the reminders.'); });
        return A;
      }, function (e) { out.innerHTML = '<p class="small">This could not be worked out: ' + esc(e.message) + '</p>'; });
    }
    form.addEventListener('submit', function (e) { e.preventDefault(); run(input.value); });
    out.addEventListener('click', function (e) { var b = e.target.closest('[data-ask]'); if (b) run(b.getAttribute('data-ask')); });
    el.querySelector('#ask').askRun = run;
  };
})();
