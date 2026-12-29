/* Intelligence (More > Intelligence): who wins public construction work, who buys it and what it was worth, counted
   from published contract award notices. Nothing is estimated or invented. */
(function () {
  'use strict';
  var BS = window.BS, esc = BS.esc;


  /* The section bar over Intelligence, Awards, Companies, Buyers and Compare. */
  BS.intelTabs = function (cur) { return BS.topTabs([['/intel', 'Overview'], ['/awards', 'Awards'], ['/companies', 'Companies'], ['/buyers', 'Buyers'], ['/awards/compare', 'Compare']], cur); };
  var DETAIL = [/^\/award\/[^/]+$/, /^\/company\/[^/]+$/, /^\/buyer\/[^/]+$/];

  function topBy(list, keyFn, nameFn) {
    var m = {};
    list.forEach(function (a) { keyFn(a).forEach(function (k, i) { if (!k) return; var x = m[k] || (m[k] = { id: k, name: nameFn(a, i), n: 0, v: 0, ceil: 0 }); x.n++; if (a.counted && a.value) x.v += a.value; else if (a.value) x.ceil++; }); });
    return Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return b.n - a.n || b.v - a.v; });
  }
  /* Batch C2: with an area in the profile, only awards whose notice names that area count here. A notice with no region
     is listed as UK-wide and would otherwise show in every area (a Hampshire council or a Somerset firm on a Scotland
     profile), and a notice naming more than N.MAX_REGIONS regions is a national or multi-region contract (a 9-region
     housing framework put a Yeovil firm top of Scotland's roofing winners), so both are left out and the scope line
     says so. The same rule as the Suggested bid's (js/nudge/market.js). */
  function namesArea(a, r) {
    if (a.overseas || a.regions.length > BS.nudge.MAX_REGIONS) return false;
    if (r === 'England') return a.regions.some(function (x) { return BS.ENGLAND.indexOf(x) >= 0; });
    return a.regions.indexOf(r) >= 0;
  }
  function areas(list) { return BS.nudge.list(list); }
  function unnamedWords(n) { return n === 1 ? '1 of these award notices names no winner, so it is not listed here.' : n.toLocaleString('en-GB') + ' of these award notices name no winner, so they are not listed here.'; }
  function named(s) { return !!(s && String(s).trim()); }
  function median(vals) { var s = vals.slice().sort(function (a, b) { return a - b; }), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; }
  function row(href, title, sub, right) { return '<a href="#' + href + '"><span class="grow"><b class="clip">' + esc(title) + '</b><span class="sub clip">' + esc(sub) + '</span></span>' + (right ? '<b class="nowrap small">' + esc(right) + '</b>' : '') + I('chev', 'chev') + '</a>'; }

  BS.route('/intel', {
    title: 'Intelligence', tab: 'more', tabs: function () { return BS.intelTabs('/intel'); }, needs: ['awards', 'buyers'], cls: 'intel', wide: true,   // suppliers only for a desktop's right-hand pane (split)
    split: { allow: DETAIL, needs: ['awards', 'buyers', 'suppliers'], empty: 'Choose an award, winner or buyer on the left.' },
    view: function () {
      var head = BS.head('Intelligence', BS.dataTag()) + '<p class="lede">Who wins public construction work, who buys it and what it was worth, from published contract award notices.</p>';
      var p = BS.prefs(), today = BS.today();
      /* 28 Dec 2026: counted from 2025 on, always: the record is full from there, and the older half of the download is not fetched for it. */
      var scoped = BS.data.awards.filter(function (a) {
        return a.date >= BS.DENSE_FROM && (!p.trades.length || a.trades.some(function (x) { return p.trades.indexOf(x) >= 0; })) && (!p.areas.length || p.areas.some(function (r) { return namesArea(a, r); }));
      });
      var nationwide = p.areas.length ? '<p class="tiny muted" id="iscope" style="margin:-4px 0 10px">Only notices that name ' + esc(areas(p.areas)) + '. Notices with no region (listed as UK-wide) or for more than ' + BS.nudge.MAX_REGIONS + ' regions at once are left out.</p>' : '';
      var scope = BS.hasProfile(p) && (p.trades.length || p.areas.length) ? '<div class="card tight profline"><span class="grow"><span class="small muted">Showing your trades and area ' + BS.prov('you') + '</span><b class="clip">' + esc((p.trades.map(BS.shortTrade).join(', ') || 'All trades') + ' \u00b7 ' + (p.areas.join(', ') || 'Anywhere in the UK')) + '</b></span><a class="btn thin s" href="#/start">Edit</a></div>'
        : '<a class="inforow hl" href="#/start" style="margin:0 0 10px">' + I('wrench', 'ico y') + '<span class="grow"><b>Showing all UK construction awards</b><span class="sub">Save your trades and area to narrow this to your market.</span></span>' + I('chev', 'chev') + '</a>';
      scope += nationwide;
      if (!scoped.length) return head + scope + '<div class="empty"><b>No award notices for your trades and area since January 2025.</b><br>Widen your area, or <a class="link" href="#/awards">browse every award</a>.</div>';
      var vals = scoped.filter(function (a) { return a.counted && a.value && !a.overseas; }).map(function (a) { return a.value; }), med = vals.length >= 5 ? median(vals) : null;
      // Recent awards name their winner: a notice that names none is counted above but not listed here (and said so)
      var dated = scoped.filter(function (a) { return a.date && a.date <= today; }), unnamed = dated.filter(function (a) { return !named(a.suppliers[0]); }).length;
      var recent = dated.filter(function (a) { return named(a.suppliers[0]); }).sort(function (a, b) { return b.date.localeCompare(a.date); }).slice(0, 6);
      var winners = topBy(scoped, function (a) { return a.supplier_ids || []; }, function (a, i) { return a.suppliers[i]; }).slice(0, 6);
      var buyers = topBy(scoped, function (a) { return [a.buyer_id]; }, function (a) { return a.buyer; }).slice(0, 6);
      // the value line in words: a total of single-contract values, or why there is none (never a dash)
      var money = function (x) { return x.v ? ' \u00b7 ' + BS.moneyShort(x.v) + ' published value' : x.ceil ? ' \u00b7 framework ceilings only' : ' \u00b7 no value published'; };
      var follow = (BS.get('follow', []) || []).map(function (id) { return BS.byId('buyers', id); }).filter(function (b, i, all) { return b && all.indexOf(b) === i; });
      var stats = '<div class="istats"><div class="stat"><span><span class="l">Award notices</span><b>' + scoped.length.toLocaleString('en-GB') + '</b></span></div>' +
        '<div class="stat"><span><span class="l">With a published value</span><b>' + vals.length.toLocaleString('en-GB') + '</b></span></div>' +
        '<div class="stat"><span><span class="l">Middle award value</span><b>' + (med != null ? BS.moneyShort(med) : 'Too few') + '</b></span></div></div>' +
        '<p class="tiny muted" style="margin:6px 0 12px">Counted by Bidly from award notices dated from ' + BS.date(BS.DENSE_FROM) + ' on ' + BS.prov('calc') + '. ' + (med != null ? 'The middle value is the median of ' + vals.length + ' published award values; framework ceilings, one-off very large awards and work outside the UK are left out.' : 'Fewer than 5 published values, so no middle value is shown.') + '</p>';
      var sec = function (title, tag, body) { return '<section class="card isec"><div class="sechead" style="margin-top:0"><h2>' + title + '</h2>' + tag + '</div>' + body + '</section>'; };
      return head + scope + stats + '<div class="igrid">' +
        sec('Recent awards', BS.prov('pub'), (recent.length ? '<div class="list flat" id="irecent">' + recent.map(function (a) { return row('/award/' + BS.id(a.id), a.title, BS.date(a.date) + ' · ' + a.suppliers[0] + ' · ' + BS.regionsLabel(a.regions, a), BS.awardValueText(a, true)); }).join('') + '</div>' : '<div class="empty small">No dated award with a named winner yet.</div>') +
          (unnamed ? '<p class="tiny muted" id="iunnamed" style="margin:6px 0 0">' + unnamedWords(unnamed) + ' <a class="link" href="#/awards">See every award</a>.</p>' : '')) +
        sec('Who wins this work', BS.prov('calc', 'Counted from notices'), winners.length ? '<div class="list flat" id="iwinners">' + winners.map(function (w) { return row('/company/' + BS.id(w.id), w.name, w.n + ' award' + (w.n === 1 ? '' : 's') + money(w), ''); }).join('') + '</div>' : '<div class="empty small">No winners named in these notices.</div>') +
        sec('Who buys it', BS.prov('calc', 'Counted from notices'), buyers.length ? '<div class="list flat" id="ibuyers">' + buyers.map(function (b) { return row('/buyer/' + BS.id(b.id), b.name, b.n + ' award' + (b.n === 1 ? '' : 's') + money(b), ''); }).join('') + '</div>' : '<div class="empty small">No buyers named in these notices.</div>') +
        (follow.length ? sec('Buyers you follow', BS.prov('you'), '<div class="list flat">' + follow.map(function (b) { return row('/buyer/' + BS.id(b.id), b.name, b.awards + ' awards · ' + BS.buyerOpen(b.id) + ' open now', ''); }).join('') + '</div>') : '') +
        '</div><p class="small" style="margin-top:12px"><a class="link" href="#/awards/compare">Compare past awards side by side</a> · <a class="link" href="#/sources">Where the data comes from</a></p>';
    }
  });
})();
