/* The bid brief for one tender (#/t/<id>/brief, from the tender page): a guide price from past awards for similar
   work (the middle half, shown only with at least 8 published values), comparable awards, the pricing assumptions,
   what to prepare, and Bidly's own read where a brief exists (labelled Inferred, with its date). */
(function () {
  'use strict';
  var BS = window.BS, esc = BS.esc;

  function missing() { return BS.back('/find', 'Find work') + '<div class="empty"><b>This tender is no longer listed.</b><br>It may have closed or been withdrawn.</div>'; }
  function bullets(list) { return '<ul class="dots">' + list.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul>'; }
  /* A brief's "what to prepare" can be text, a list, or a set of named lists (documents, insurance, accreditations).
     Each becomes plain lines of text, so an object is never printed as "[object Object]". */
  var PREP_LABEL = { documents: 'Documents', insurance: 'Insurance', accreditations: 'Accreditations', experience: 'Experience', other: 'Other' };
  function textOf(v) {
    if (v == null) return '';
    if (typeof v === 'string' || typeof v === 'number') return String(v).trim();
    if (Array.isArray(v)) return v.map(textOf).filter(Boolean).join('; ');
    if (typeof v === 'object') return Object.keys(v).map(function (k) { var x = textOf(v[k]); return x ? (PREP_LABEL[k] || k.charAt(0).toUpperCase() + k.slice(1).replace(/_/g, ' ')) + ': ' + x : ''; }).filter(Boolean).join('; ');
    return '';
  }
  BS.prepareLines = function (prep) {
    if (prep == null) return [];
    if (typeof prep === 'string') return prep.trim() ? [prep.trim()] : [];
    if (Array.isArray(prep)) return prep.map(textOf).filter(Boolean);
    if (typeof prep === 'object') {
      var out = [];
      Object.keys(prep).forEach(function (k) {
        var v = prep[k], label = PREP_LABEL[k] || k.charAt(0).toUpperCase() + k.slice(1).replace(/_/g, ' ');
        (Array.isArray(v) ? v : [v]).map(textOf).filter(Boolean).forEach(function (line) { out.push(k === 'documents' ? line : label + ': ' + line); });
      });
      return out;
    }
    return [textOf(prep)].filter(Boolean);
  };
  function comparable(t) {
    var all = BS.data.awards.filter(function (a) { return a.counted && !a.overseas && a.trades.some(function (x) { return t.trades.indexOf(x) >= 0; }); });
    var near = all.filter(function (a) { return a.regions.some(function (r) { return t.regions.indexOf(r) >= 0; }); });
    return { list: near.length >= 3 ? near : all, local: near.length >= 3 };
  }
  function quart(vals, q) { var s = vals.slice().sort(function (a, b) { return a - b; }), i = (s.length - 1) * q, lo = Math.floor(i); return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo); }
  function regionWords(r) { return BS.ENGLAND.indexOf(r) >= 0 ? 'England (' + r + ')' : r; }
  BS.route('/t/:id/brief', {
    title: 'Bid brief', tab: 'find', needs: ['awards'], cls: 'brief',
    view: function (ctx) {
      var t = BS.byId('tenders', ctx.params.id), m;
      if (!t) return missing();
      var b = t.brief, c = comparable(t), vals = t.overseas ? [] : c.list.map(function (a) { return a.value; }), enough = vals.length >= 8;
      var kept = (BS.get('briefs', []) || []).indexOf(t.id) >= 0, prep = b && b.prepare ? BS.prepareLines(b.prepare) : [];
      var wins = b && b.similar_wins && b.similar_wins.length ? b.similar_wins.map(function (w) { return { title: w.title, sub: w.firm, value: w.value, href: w.link, ext: true }; })
        : t.overseas ? [] : c.list.slice(0, 3).map(function (a) { return { title: a.title, sub: a.regions.map(regionWords).join(', ') + ' · ' + BS.date(a.date), value: a.value, href: '#/award/' + BS.id(a.id) }; });
      var extra = '';
      var basis = '<p class="tiny muted ourread-basis" style="margin:4px 0 6px">' + BS.prov('inf') + ' Bidly\u2019s read' + (b && b.researched ? ', written ' + BS.date(b.researched) : '') + ', from the notice and past public awards. It is an opinion, not from the notice: check the tender pack.</p>';
      if (b) extra += '<hr class="rule"><div class="row"><h3 class="grow sec">Our read</h3><span class="tag ' + (b.bid_or_skip === 'bid' ? 'green' : 'outline') + '">' + (b.bid_or_skip === 'bid' ? 'Worth a bid' : b.bid_or_skip === 'skip' ? 'Probably skip' : 'Your call') + '</span></div>' + basis +
        '<p style="margin:6px 0"><b>' + esc(b.summary || '') + '</b></p><p class="muted small" style="margin:0">' + esc(b.reason || '') + '</p>' + (b.angle ? '<p class="small" style="margin:8px 0 0"><b>Angle:</b> ' + esc(b.angle) + '</p>' : '');
      if (b && b.likely_bidders && b.likely_bidders.length) extra += '<hr class="rule"><h3 class="sec">Who you may be up against ' + BS.prov('inf') + '</h3>' + '<ul class="dots">' + b.likely_bidders.map(function (x) { return '<li><b>' + esc(x.firm) + '</b>: ' + esc(x.why || '') + '</li>'; }).join('') + '</ul><p class="tiny muted">Inferred by Bidly from past public awards for similar work. Not a prediction of who will bid.</p>';
      m = { title: t.title, type: BS.buyerTypeLong(t.buyer_kind), region: t.regions.map(regionWords).join(', '), id: t.id,
        range: enough ? BS.moneyShort(quart(vals, 0.25)) + ' to ' + BS.moneyShort(quart(vals, 0.75)) : '£— to £—', pill: t.overseas ? 'Not shown: the work is outside the UK' : enough ? 'Middle half of ' + vals.length + ' past awards' : 'Not enough published data',
        comps: wins.length ? wins.map(function (w) { return '<a href="' + BS.href(w.href) + '"' + (BS.isExt(w.href) ? ' target="_blank" rel="noopener"' : '') + '>' + I('building') + '<span class="grow"><b class="clip2">' + esc(w.title) + '</b><span class="sub clip">' + esc(w.sub || '') + '</span></span><span class="aw">Award: ' + BS.moneyShort(w.value) + '</span>' + I('chev', 'chev') + '</a>'; }).join('') : '',
        caption: t.overseas ? 'No UK comparison: the work appears to be outside the UK.' : 'Past awards for similar work' + (c.local ? ' in the same region' : ' across the UK') + ' (published figures, not a price quote). Work outside the UK is left out.',
        assumptions: ['The range is the middle half of ' + (enough ? vals.length + ' ' : '') + 'past award values for ' + (t.trades.map(BS.shortTrade).join(', ') || 'this work') + (c.local ? ' in ' + t.regions.join(', ') : ' across the UK') + '.',
          'Framework ceilings and one-off very large awards are left out, because they are not what one job pays.', 'Scope, specification, access and programme can vary. Price from the tender pack.',
          t.value ? 'The buyer\u2019s own estimate for this tender is ' + BS.money(t.value) + '.' : 'The buyer gives no estimate for this tender.'],
        src: t.url, extra: extra };
      return BS.back('/t/' + BS.id(ctx.params.id), 'Tender') + '<h1 class="ptitle">Bid brief</h1><article class="card bbrief">' +
        '<div class="row top-align"><h2 class="grow">' + esc(m.title) + '</h2><span class="tag yellow">Guide, not a quote</span></div>' +
        '<div class="bmeta">' + I('building') + '<span>' + esc(m.type) + '</span><i class="vsep"></i>' + I('pin') + '<span>' + esc(m.region) + '</span></div>' +
        '<div class="gbox"><div class="gl"><span class="gt">Guide price range ' + I('info', 'ico-s') + '</span><b class="gv">' + m.range + '</b></div><div class="gr"><span class="tag pale wrap">' + esc(m.pill) + '</span></div></div>' +
        '<h3 class="sec">Comparable awards ' + I('info', 'ico-s') + '</h3><p class="cap">' + esc(m.caption) + '</p>' + (m.comps ? '<div class="list comps">' + m.comps + '</div>' : '<div class="empty small">No comparable award with a published value yet.</div>') +
        '<h3 class="sec" style="margin-top:16px">Pricing assumptions</h3>' + bullets(m.assumptions) +
        (prep.length ? '<hr class="rule"><h3 class="sec" id="prep">What to prepare ' + BS.prov('inf') + '</h3><p class="tiny muted">From Bidly\u2019s brief' + (b.researched ? ', researched ' + BS.date(b.researched) : '') + '. Check the tender pack: it is the authority.</p>' + bullets(prep) : '') + m.extra +
        '<div class="grid-2 navt"><a class="card tight" href="#/costs">' + I('layers') + '<span class="grow"><b>Materials</b><span class="sub">(indicative)</span></span>' + I('chev', 'chev') + '</a>' +
        '<a class="card tight" href="#/costs/labour">' + I('hat') + '<span class="grow"><b>Labour</b><span class="sub">(indicative)</span></span>' + I('chev', 'chev') + '</a></div>' +
        BS.infoRow(m.src, 'View source notices', '', { u: true }) +
        '<button class="btn block savebrief' + (kept ? ' line-y' : '') + '" id="keep">' + I('bookmark') + (kept ? 'Brief saved' : 'Save brief') + '</button></article>';
    },
    mount: function (el, ctx) {
      var k = el.querySelector('#keep'); if (!k) return;
      k.addEventListener('click', function () {
        if (!BS.ex && !BS.ui.signedIn()) { BS.ui.lock('save'); return; }
        var list = BS.get('briefs', []) || [], id = ctx.params.id, i = list.indexOf(id);
        if (i >= 0) list.splice(i, 1); else { list.push(id); if (!BS.isSaved(id)) BS.toggleSaved(id); }
        BS.set('briefs', list); BS.toast(i >= 0 ? 'Brief removed' : 'Brief saved with the tender'); BS.redraw();
      });
    }
  });
})();
