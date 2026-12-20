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

  // ── Suggested bid: the bid suggester's card (data/bid-cards.json + bid-cards/<f>.json, written by tools/bid_cards.py) ──
  /* Every figure, the verdict, the confidence, the ladder rung and the wording are worked out by the export, in one place
     (tools/bid_cards.py). This file never computes a price: it fills the card's placeholders ({stat:id}) from the card's
     own ledger, and may only LOWER the verdict for the visitor's own profile (Can I bid?), never raise it. */
  N.MAX_REGIONS = 2;   // a tender or award naming more regions is national (tools/bid_cards.py MAX_REGIONS; Intelligence uses it too)
  N.VERDICT = { go: 'Worth a bid', maybe: 'Maybe', 'no-go': 'Probably skip' };
  N.CONF = { high: 'High confidence', medium: 'Medium confidence', low: 'Low confidence' };
  var ORDER = { go: 0, maybe: 1, 'no-go': 2 };
  /* The short card for a tender from bid-cards.json, or null (not in the file: example tenders, a file that did not load). */
  N.cardOf = function (t, index) { return t && index && index.cards ? index.cards[t.id] || null : null; };
  N.cardFile = function (c) { return 'bid-cards/' + c.f; };
  /* One ledger value in words, by its unit: gbp -> £240k, pct -> 80%, times -> 2.9 times, date -> 06 Nov 2026, count -> 12. */
  N.statWords = function (x) {
    if (!x) return '';
    var v = x.v;
    if (x.unit === 'gbp') return BS.moneyShort(v);
    if (x.unit === 'pct') return Math.round(v) + '%';
    if (x.unit === 'times') return (Math.round(v * 10) / 10) + ' times';
    if (x.unit === 'date') return BS.date(v);
    if (x.unit === 'count') return String(Math.round(v * 10) / 10);
    return String(v);
  };
  /* "{stat:range_low}" -> "£86k", from the card's ledger. A placeholder the ledger does not hold makes the whole text
     unusable (null): words are never shown with a number missing. */
  N.fillStat = function (text, ledger) {
    var by = {}, bad = false;
    (ledger || []).forEach(function (x) { by[x.id] = x; });
    var out = String(text || '').replace(/\{stat:([a-z0-9_]+)\}/g, function (_m, id) { if (!by[id]) { bad = true; return ''; } return N.statWords(by[id]); });
    return bad ? null : out;
  };
  /* The check an AI-written card must pass before it is shown (design E): every number comes from a placeholder (no
     literal digit) and every placeholder is in the ledger. The rules version's own wording passes it too. */
  N.wordingOk = function (text, ledger) { return N.fillStat(text, ledger) != null && !/\d/.test(String(text || '').replace(/\{stat:[a-z0-9_]+\}/g, '')); };
  /* The verdict shown: the card's (from the notice and the awards), lowered when the visitor's own profile says the
     tender does not fit (Can I bid? 'no': Probably skip; 'check': at most Maybe). Never raised. */
  N.verdictFor = function (card, c) {
    var v = card ? card.verdict : 'maybe', why = [];
    if (c && c.state === 'no' && ORDER[v] < 2) { v = 'no-go'; why.push('It does not fit your profile (see Can I bid?).'); }
    else if (c && c.state === 'check' && ORDER[v] < 1) { v = 'maybe'; why.push('Some of Can I bid? needs checking first.'); }
    return { v: v, label: N.VERDICT[v], lowered: why };
  };
  /* How many days old the data is, when that is more than the export's own limit (stale_days): the card then says when
     it was last refreshed. */
  N.staleDays = function (index) {
    var d = index && String(index.updated || index.today || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d || '')) return 0;
    var n = Math.floor((Date.parse(BS.today()) - Date.parse(d)) / 864e5);
    return n > (index.stale_days || 3) ? n : 0;
  };
  /* The visitor's own trade in this tender (design G, subcontract caveat). 'main': the price is for their kind of work
     (the tender's main CPV code is their trade's); 'share': their trade is only part of a bigger job, and no public
     notice says what that part is worth, so the visitor may enter a rough share; '' otherwise. */
  N.tradeShare = function (t, card, p) {
    var mine = ((p && p.trades) || []).filter(function (x) { return (t.trades || []).indexOf(x) >= 0; });
    if (!mine.length || !card) return { kind: '', trades: [] };
    var core = card.core || [];
    if (mine.some(function (x) { return core.indexOf(x) >= 0; })) return { kind: 'main', trades: mine.filter(function (x) { return core.indexOf(x) >= 0; }) };
    return { kind: 'share', trades: mine };
  };
  /* Coverage: which services' award history Bidly has read completely, when that is less than the 36 months used. */
  N.coverageNote = function (index) {
    var cov = (index && index.coverage) || {}, parts = [], days = (index && index.rules && index.rules.window_days) || 1095;
    var from = index && index.today ? new Date(Date.parse(index.today) - days * 864e5).toISOString().slice(0, 7) : '';
    var name = { fts: 'Find a Tender (larger contracts)', cf: 'Contracts Finder (smaller contracts)' };
    ['cf', 'fts'].forEach(function (s) {
      if (!(s in cov)) return;
      if (!cov[s]) parts.push(name[s] + ' is not complete for any month yet');
      else if (cov[s] > from) parts.push(name[s] + ' is complete only from ' + BS.date(cov[s]));
    });
    return parts.length ? 'Bidly is still reading older award notices: ' + N.list(parts) + '.' : '';
  };
  /* A short line for a list (Home's Suggested bids), from the short card; label: the verdict shown (N.verdictFor). */
  N.suggestShort = function (c, index, label) {
    if (!c) return { main: 'Not available', sub: 'no bid card for this tender yet' };
    var verdict = label || N.VERDICT[c.verdict];
    if (c.tier === 'range') return { main: BS.moneyShort(c.range[0]) + ' to ' + BS.moneyShort(c.range[1]), sub: verdict + ' \u00b7 ' + N.CONF[c.confidence].toLowerCase() + ' \u00b7 ' + N.plural(c.n, 'similar award') };
    if (c.tier === 'framework') return { main: 'Framework: no single price', sub: verdict + ' \u00b7 jobs come later as orders' };
    if (c.tier === 'median') return { main: 'Low confidence', sub: verdict + ' \u00b7 no range \u00b7 middle ' + BS.moneyShort(c.mid) };
    if (c.tier === 'few') return { main: 'Too few similar awards', sub: verdict + ' \u00b7 ' + N.plural(c.n, 'similar award') + ', a range needs ' + ((index && index.rules && index.rules.min_n) || 8) };
    if (c.tier === 'abroad') return { main: 'No UK comparison', sub: 'the work appears to be outside the UK' };
    return { main: 'No price', sub: verdict + ' \u00b7 almost no similar award' };
  };

})(typeof window !== 'undefined' ? window : globalThis);
