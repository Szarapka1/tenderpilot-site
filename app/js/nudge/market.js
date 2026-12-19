/* Nudge part 3 of 4 (see nudge/fit.js): the overview's award tiles and price graph, from published award notices only. */
(function (root) {
  'use strict';
  var BS = root.BS, N = BS.nudge;
  // ── the overview: recent awards and the price graph, from published award notices only ──
  /* An award notice that can be shown as a UK award: not abroad, not in another currency. */
  N.awardUK = function (a) { return !!a && !a.overseas && !a.foreign && !(a.currency && a.currency !== 'GBP'); };
  /* A usable award date (YYYY-MM-DD, not in the future: a future "award date" is not reliable). */
  N.awardDay = function (a) { var d = String((a && a.date) || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= BS.today() ? d : ''; };
  N.median = function (xs) {
    var s = xs.slice().sort(function (a, b) { return a - b; }), n = s.length;
    return !n ? null : n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
  };
  /* The scopes tried, narrowest first: my trade in my area, my area, my trade, all UK. Each names itself in words. */
  N.awardScopes = function (p) {
    var tr = (p && p.trades) || [], ar = (p && p.areas) || [], out = [];
    var tw = tr.map(BS.shortTrade).join(' or '), aw = ar.length > 3 ? 'your area' : ar.join(', ');
    if (tr.length && ar.length) out.push({ key: 'trade-area', trades: tr, regions: ar, label: tw + ' in ' + aw });
    if (ar.length) out.push({ key: 'area', trades: [], regions: ar, label: aw + ', all trades' });
    if (tr.length) out.push({ key: 'trade', trades: tr, regions: [], label: tw + ', all of the UK' });
    out.push({ key: 'uk', trades: [], regions: [], label: 'all UK construction awards' });
    return out;
  };
  N.awardsIn = function (awards, scope) {
    return (awards || []).filter(function (a) {
      if (!N.awardUK(a)) return false;
      if (scope.trades.length && !(a.trades || []).some(function (x) { return scope.trades.indexOf(x) >= 0; })) return false;
      if (scope.regions.length && !scope.regions.some(function (r) { return BS.inRegion(a, r); })) return false;
      return true;
    });
  };
  /* The latest published awards with a named winner, newest first. The narrowest scope with at least `want` of them is used;
     when it widens, .widened says so (the screen says it too). */
  N.recentWins = function (awards, p, want) {
    want = want || 3;
    var scopes = N.awardScopes(p), pick = null;
    for (var i = 0; i < scopes.length; i++) {
      var list = N.awardsIn(awards, scopes[i]).filter(function (a) { return N.awardDay(a) && (a.suppliers || []).length && a.suppliers[0]; })
        .sort(function (a, b) { return N.awardDay(b).localeCompare(N.awardDay(a)); });
      pick = { scope: scopes[i], list: list.slice(0, want), total: list.length, widened: i > 0 };
      if (list.length >= want) break;
    }
    return pick;
  };
  /* Median published award value by month, for one scope, over the 12 calendar months that end with the latest month that
     has an award. Only awards counted by the data (a value, not a framework ceiling), with a usable date, in £, in the UK.
     A month with no award has no point: nothing is filled in. */
  N.priceSeries = function (awards, scope, months) {
    months = months || 12;
    var by = {}, used = [];
    N.awardsIn(awards, scope).forEach(function (a) {
      var d = N.awardDay(a);
      if (!d || !(a.counted === true) || !(+a.value > 0)) return;
      (by[d.slice(0, 7)] = by[d.slice(0, 7)] || []).push(+a.value); used.push(a);
    });
    var keys = Object.keys(by).sort(), last = keys[keys.length - 1];
    if (!last) return { scope: scope, slots: [], points: [], awards: 0 };
    var y = +last.slice(0, 4), m = +last.slice(5, 7), slots = [];
    for (var i = months - 1; i >= 0; i--) { var mm = m - i, yy = y; while (mm < 1) { mm += 12; yy--; } slots.push(yy + '-' + (mm < 10 ? '0' : '') + mm); }
    var points = slots.filter(function (k) { return by[k]; }).map(function (k) { return { month: k, median: N.median(by[k]), n: by[k].length }; });
    var n = points.reduce(function (s, x) { return s + x.n; }, 0);
    var srcs = {}; used.forEach(function (a) { if (slots.indexOf(N.awardDay(a).slice(0, 7)) >= 0) { var s = N.portal({ url: a.url }); if (s) srcs[s] = 1; } });
    return { scope: scope, slots: slots, points: points, awards: n, sources: Object.keys(srcs) };
  };
  N.MIN_POINTS = 4;
  /* The narrowest scope with enough months to draw (N.MIN_POINTS); otherwise the widest, which the screen shows as "not enough". */
  N.priceScope = function (awards, p) {
    var scopes = N.awardScopes(p), s = null;
    for (var i = 0; i < scopes.length; i++) { s = N.priceSeries(awards, scopes[i]); s.widened = i > 0; if (s.points.length >= N.MIN_POINTS) { s.enough = true; return s; } }
    s.enough = false; return s;
  };

})(typeof window !== 'undefined' ? window : globalThis);
