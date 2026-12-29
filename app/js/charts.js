/* Bidly charts, drawn here as inline SVG (no library). Colours are design tokens (css/tokens.css).
   - BS.lineChart(points, opts): a yellow line over a fading area (Costs, buyers);
   - BS.donut(parts): shares of a whole (a buyer's trade mix);
   - BS.priceChart / BS.priceHtml: median award value by month as bars from zero (overview, splash). */
(function () {
  'use strict';
  var BS = window.BS, N = BS.nudge, U = BS.ui, esc = BS.esc;
  /* Says what the figures cover, and when Bidly had to widen it (too few awards for the visitor's own trade and area). */
  BS.scopeNote = function (x, what) {
    if ((x.noneIn || []).length) return '<p class="small muted ovscope" id="nonehere">' + esc('None in ' + (x.noneIn.length > 3 ? 'your area' : N.list(x.noneIn.map(N.place))) + ': Bidly has no published award there that names a winner. From elsewhere: ' + x.scope.label + '.') + '</p>';   // batch N: say so before showing others
    if (!x.widened) return '<p class="small muted ovscope">' + esc(U.cap(x.scope.label)) + '</p>';
    return '<p class="small muted ovscope">' + esc(U.cap(x.scope.label)) + '. <span>Too few published ' + what + ' for your own trade and area, so this is wider.</span></p>';
  };

  /* A round number at or a little over v (1, 1.5, 2, 3, 4, 5, 6 or 8 times a power of ten), for the top of a scale. */
  function roundUp(v) { var p = Math.pow(10, Math.floor(Math.log(v) / Math.LN10)); return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map(function (x) { return x * p; }).filter(function (x) { return x >= v * 0.999; })[0]; }
  /* A yellow line over a fading yellow area. opts: h, w, dots, xlabels (array), ylabel, id, label, pad, flat (no axes), zero (starts
     at nothing, with a money scale of three lines: 28 Dec 2026, a buyer's chart had no scale and started part way up). */
  BS.lineChart = function (points, opts) {
    opts = opts || {};
    var w = opts.w || 460, h = opts.h || 170, padL = opts.zero ? 66 : opts.ylabel ? 30 : 6, padB = opts.xlabels ? 24 : 6, padT = opts.padT || 12, padR = opts.padR || 10;
    if (!points.length) return '<div class="empty small">No figures to draw yet.</div>';
    var ys = points.map(function (p) { return p[1]; }), lo = Math.min.apply(null, ys), hi = Math.max.apply(null, ys);
    if (hi === lo) { hi += 1; lo -= 1; }
    var span = hi - lo; lo -= span * (opts.loPad != null ? opts.loPad : 0.15); hi += span * 0.1;
    if (opts.zero) { lo = 0; hi = roundUp(Math.max.apply(null, ys)) || 1; }
    var X = function (i) { return padL + 8 + (points.length === 1 ? 0 : i * (w - padL - 8 - padR - 8) / (points.length - 1)); };
    var Yf = function (v) { return padT + (hi - v) * (h - padT - padB) / (hi - lo); };
    var line;
    if (opts.smooth && points.length > 2) {
      line = 'M' + X(0).toFixed(1) + ' ' + Yf(ys[0]).toFixed(1);
      for (var i = 0; i < points.length - 1; i++) {
        var x0 = X(i), y0 = Yf(ys[i]), x1 = X(i + 1), y1 = Yf(ys[i + 1]), mx = (x0 + x1) / 2;
        line += ' C' + mx.toFixed(1) + ' ' + y0.toFixed(1) + ' ' + mx.toFixed(1) + ' ' + y1.toFixed(1) + ' ' + x1.toFixed(1) + ' ' + y1.toFixed(1);
      }
    } else line = points.map(function (p, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Yf(p[1]).toFixed(1); }).join(' ');
    var base = h - padB;
    var area = line + ' L' + X(points.length - 1).toFixed(1) + ' ' + base + ' L' + X(0).toFixed(1) + ' ' + base + ' Z';
    var gid = 'g' + (opts.id || Math.random().toString(36).slice(2, 7));
    var out = '<svg class="chart" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" role="img" aria-label="' + esc(opts.label || 'Chart') + '">' +
      '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity="' + (opts.areaTop || '.42') + '"/><stop offset="1" stop-color="var(--accent)" stop-opacity=".03"/></linearGradient></defs>';
    if (opts.ylabel) out += '<path d="M' + padL + ' ' + padT + 'V' + base + 'H' + (w - 4) + '" stroke="var(--axis)" fill="none" stroke-width="1"/><text x="12" y="' + ((padT + base) / 2) + '" fill="var(--muted)" font-size="12" text-anchor="middle" transform="rotate(-90 12 ' + ((padT + base) / 2) + ')">' + esc(opts.ylabel) + '</text>';
    else out += '<path d="M0 ' + (base + .5) + 'H' + w + '" stroke="var(--line-2)" stroke-width="1"/>';
    if (opts.zero) [0, .5, 1].forEach(function (k) { var y = Yf(hi * k); out += (k ? '<path d="M' + padL + ' ' + y.toFixed(1) + 'H' + (w - 4) + '" stroke="var(--line-2)" stroke-dasharray="3 4" stroke-width="1"/>' : '') + '<text class="yt" x="' + (padL - 5) + '" y="' + (y + 4).toFixed(1) + '" fill="var(--muted)" font-size="11" text-anchor="end">' + (k ? esc(BS.moneyShort(hi * k)) : '\u00a30') + '</text>'; });
    if (opts.xlabels) opts.xlabels.forEach(function (l, i) { out += '<text x="' + X(i).toFixed(1) + '" y="' + (h - 6) + '" fill="var(--muted)" font-size="12" text-anchor="middle">' + esc(l) + '</text>'; });
    out += '<path d="' + area + '" fill="url(#' + gid + ')"/><path d="' + line + '" fill="none" stroke="var(--accent)" stroke-width="' + (opts.stroke || 2.6) + '" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>';
    if (opts.dots) points.forEach(function (p, i) { out += '<circle cx="' + X(i).toFixed(1) + '" cy="' + Yf(p[1]).toFixed(1) + '" r="5" fill="var(--accent)"/>'; });
    return out + '</svg>';
  };
  var DONUT = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)'];   // the accent first, then a deeper amber, a light and a grey (a buyer's mix has at most 4 parts)
  BS.donut = function (parts) {
    var total = parts.reduce(function (s, p) { return s + p[1]; }, 0);
    if (!total) return '<div class="empty small">No values published.</div>';
    var r = 30, c = 2 * Math.PI * r, off = 0;
    var rings = parts.map(function (p, i) {
      var len = c * p[1] / total, seg = '<circle cx="50" cy="50" r="' + r + '" fill="none" stroke="' + DONUT[i % DONUT.length] + '" stroke-width="20" stroke-dasharray="' + len.toFixed(2) + ' ' + (c - len).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 50 50)"/>';
      off += len; return seg;
    }).join('');
    var legend = parts.map(function (p, i) { return '<li><i style="background:' + DONUT[i % DONUT.length] + '"></i>' + esc(p[0]) + ' (' + Math.round(100 * p[1] / total) + '%)</li>'; }).join('');
    return '<div class="donut"><svg viewBox="0 0 100 100" role="img" aria-label="Share by trade">' + rings + '</svg><ul>' + legend + '</ul></div>';
  };

  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function monthName(k, yr) { return MON[+k.slice(5, 7) - 1] + (yr ? ' ' + k.slice(0, 4) : ''); }
  /* Bars of the median award value per month, from zero. A month with no award has no bar; nothing is drawn between months. */
  BS.priceChart = function (s, small) {
    var W = 340, H = small ? 112 : 168, pl = 6, pr = 6, pt = 20, pb = 20;
    var max = Math.max.apply(null, s.points.map(function (x) { return x.median; })), slot = (W - pl - pr) / s.slots.length, bw = Math.min(18, slot * 0.62), base = H - pb;
    var Y = function (v) { return pt + (base - pt) * (1 - v / max); };
    var out = '<svg class="pchart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc('Median award value by month, ' + s.scope.label + ', ' + monthName(s.slots[0], true) + ' to ' + monthName(s.slots[s.slots.length - 1], true) + '. Highest month ' + BS.moneyShort(max) + '.') + '">' +
      '<path class="pgrid" d="M' + pl + ' ' + pt + 'H' + (W - pr) + '" stroke="var(--line-2)" stroke-dasharray="3 4" stroke-width="1"/><text x="' + pl + '" y="' + (pt - 6) + '" fill="var(--muted)" font-size="11">' + esc(BS.moneyShort(max)) + '</text>' +
      '<path class="pbase" d="M' + pl + ' ' + (base + .5) + 'H' + (W - pr) + '" stroke="var(--axis)" stroke-width="1"/>';
    s.slots.forEach(function (k, i) {
      var cx = pl + slot * (i + .5), pt0 = s.points.filter(function (x) { return x.month === k; })[0];
      if (pt0) out += '<rect class="pbar" x="' + (cx - bw / 2).toFixed(1) + '" y="' + Y(pt0.median).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(1, base - Y(pt0.median)).toFixed(1) + '" rx="2" fill="var(--accent)" data-month="' + k + '" data-median="' + pt0.median + '" data-n="' + pt0.n + '"><title>' + esc(monthName(k, true) + ': ' + BS.moneyShort(pt0.median) + ' median of ' + N.plural(pt0.n, 'award')) + '</title></rect>';
      if (!small || i % 2 === 0) out += '<text x="' + cx.toFixed(1) + '" y="' + (H - 6) + '" fill="var(--muted)" font-size="' + (small ? 10 : 10.5) + '" text-anchor="middle">' + monthName(k) + '</text>';
    });
    return out + '</svg>';
  };
  /* The price graph with its words: scope, the median by month, the latest month and the source. Shown on the overview
     and the splash page; under 4 months with an award it says so instead of drawing. */
  BS.priceHtml = function (s, small) {
    var src = s.sources && s.sources.length ? ' (' + s.sources.join(', ') + ')' : '';
    if (!s.enough) {
      return '<p class="small">Not enough published awards to draw a fair trend yet: ' + N.plural(s.points.length, 'month') + ' of the last 12 ' + (s.points.length === 1 ? 'has' : 'have') + ' an award with a value' + (s.slots.length ? ' (' + esc(U.cap(s.scope.label)) + ')' : '') + ', and the graph needs ' + N.MIN_POINTS + '.</p>' +
        '<p class="tiny muted" id="pricesrc">Calculated from published notices. Nothing is drawn for months without an award.</p>';
    }
    var last = s.points[s.points.length - 1];
    var html = (small ? '' : BS.scopeNote(s, 'awards with values')) + '<p class="small' + (small ? ' muted' : '') + '">Median award value by month' + (small ? ', ' + esc(s.scope.label) : '') + '</p>' + BS.priceChart(s, small) +
      '<table class="sr"><caption>Median award value by month</caption><tr><th>Month</th><th>Median</th><th>Awards</th></tr>' + s.points.map(function (x) { return '<tr><td>' + monthName(x.month, true) + '</td><td>' + esc(BS.moneyShort(x.median)) + '</td><td>' + x.n + '</td></tr>'; }).join('') + '</table>';
    if (!small) html += '<p class="small">Latest: <b>' + esc(BS.moneyShort(last.median)) + '</b> median in ' + monthName(last.month, true) + ' (' + N.plural(last.n, 'award') + ').</p>';
    html += '<p class="tiny muted" id="pricesrc">Source: published award notices' + esc(src) + '. Calculated from published notices: ' + s.awards.toLocaleString('en-GB') + (s.awards === 1 ? ' award that gives' : ' awards that give') + ' a contract value, 12 months to ' + monthName(s.slots[s.slots.length - 1], true) + '. Awards with no value, framework ceilings and far outliers are left out, so there are more awards than this in the award history. What buyers published, not quotes. Months with no bar had no award.</p>';
    if (!small && !U.unlocked()) html += '<p class="small ovsign"><a class="link y" href="#/signup?next=' + encodeURIComponent('#/') + '">Sign up free</a> to see prices for your own trade and area.</p>';
    return html;
  };
})();
