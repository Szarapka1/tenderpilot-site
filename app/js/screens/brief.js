/* The bid brief for one tender (#/t/<id>/brief, from the tender page): the Suggested bid (the same card as the tender
   page: BS.ui.fillSuggest, from data/bid-cards.json, so the two never disagree), similar wins from Bidly's own brief,
   the pricing assumptions, what to prepare, and Bidly's own read where a brief exists (labelled Inferred, with its date).
   Our read's verdict is never better than the card's: a researched "bid" on a framework call-off shows the card's Maybe.
   Batch E: the AI advisor (js/advisor.js, out/ai-advisor/INTEGRATION.md) may write Our read, ONLY when config.json has
   ai_enabled true and ai_advisor_url set, the member is signed in and on ai_allowlist. Otherwise nothing new is drawn and
   nothing is sent: Our read stays exactly as before. Anything but a checked AI answer leaves the rules text as it is. */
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
  function regionWords(r) { return BS.ENGLAND.indexOf(r) >= 0 ? 'England (' + r + ')' : r; }
  /* Our read's tag: the brief's own call, lowered to the card's verdict (for this visitor) when that is lower. */
  var READ = { bid: 'go', maybe: 'maybe', skip: 'no-go' }, RANK = { go: 0, maybe: 1, 'no-go': 2 };
  function ourRead(el, t, card) {
    var tag = el.querySelector('#ourtag'); if (!tag) return;
    var mine = READ[tag.getAttribute('data-read')] || 'maybe', N = BS.nudge;
    var c = card ? N.verdictFor(card, BS.ui.signedIn() || BS.ex ? N.canBid(t) : null).v : mine, v = RANK[c] > RANK[mine] ? c : mine;
    tag.textContent = v === 'maybe' && mine === 'maybe' && !card ? 'Your call' : N.VERDICT[v];
    tag.className = 'tag ' + (v === 'go' ? 'green' : 'outline');
    if (v !== mine) tag.title = 'Lowered to the Suggested bid\u2019s verdict';
    tag.hidden = false;
  }
  /* ── the AI advisor's Our read (batch E) ── */
  BS.AI_READ_LABEL = 'Written by AI from Bidly\u2019s figures and checked by code. It can be wrong; the figures come from the card above.';
  /* The verdict shown: the worse of the AI's and the card's (for this visitor). The AI may only lower it. */
  BS.aiReadVerdict = function (aiVerdict, t, card) {
    var N = BS.nudge, c = card ? N.verdictFor(card, BS.ui.signedIn() || BS.ex ? N.canBid(t) : null).v : 'maybe';
    var a = RANK.hasOwnProperty(aiVerdict) ? aiVerdict : 'maybe';
    return RANK[a] > RANK[c] ? a : c;
  };
  function safeLink(u) { return /^https:\/\//.test(String(u || '')) ? String(u) : ''; }
  /* The AI answer as HTML: every string escaped, cites linked only to https addresses. */
  BS.aiReadHtml = function (ans, v) {
    var N = BS.nudge, li = function (x) { return '<li>' + esc(x) + '</li>'; };
    var reasons = (ans.reasons || []).map(function (r) {
      var cites = (r.cites || []).map(function (c) { var u = safeLink(c.url); return u ? '<a class="link y" href="' + BS.href(u) + '" target="_blank" rel="noopener">' + esc(c.title || 'Award notice') + '</a>' : esc(c.title || ''); }).filter(Boolean);
      return '<li>' + esc(r.text) + (cites.length ? ' <span class="tiny muted">(' + cites.join('; ') + ')</span>' : '') + '</li>';
    }).join('');
    return '<div class="row"><h3 class="grow sec">Our read</h3><span class="tag ' + (v === 'go' ? 'green' : 'outline') + '" id="ourtag">' + esc(N.VERDICT[v]) + '</span></div>' +
      '<p class="tiny muted ourread-basis" id="aibasis" style="margin:4px 0 6px">' + esc(BS.AI_READ_LABEL) + ' ' + esc(ans.confidence_label || '') + '.</p>' +
      '<p style="margin:6px 0"><b>' + esc(ans.headline || '') + '</b></p>' + (reasons ? '<ul class="dots">' + reasons + '</ul>' : '') +
      (ans.price ? '<p class="small"><b>Price:</b> ' + esc(ans.price) + '</p>' : '') + (ans.criteria ? '<p class="small"><b>Award criteria:</b> ' + esc(ans.criteria) + '</p>' : '') +
      ((ans.check || []).length ? '<p class="small" style="margin-bottom:2px"><b>Check in the documents</b></p><ul class="dots">' + ans.check.map(li).join('') + '</ul>' : '') +
      ((ans.change || []).length ? '<p class="small" style="margin-bottom:2px"><b>What would change it</b></p><ul class="dots">' + ans.change.map(li).join('') + '</ul>' : '');
  };
  /* Asks the advisor for Our read. Resolves null (draw nothing new) unless it is on, the member may use it and a checked
     AI answer came back; then { html, verdict }. While it waits, onWait() is called once (to show "Checking…"). */
  BS.aiRead = function (t, card, onWait) {
    var AI = BS.ai;
    if (!AI || !AI.advisorOn || !AI.advisorOn() || !card || !BS.advisor) return Promise.resolve(null);
    return AI.advisorStatus().then(function (st) {
      if (st !== 'on') return null;
      if (onWait) onWait();
      var pub = {}; (AI.TENDER_FIELDS || []).forEach(function (f) { if (t[f] !== undefined) pub[f] = t[f]; });
      return BS.auth.token().then(function (tok) {
        return BS.advisor.ask(window.fetch.bind(window), AI.advisorUrl(), tok, card, pub, { deadlineMs: 45000 });
      }).then(function (res) {
        if (!res || res.source !== 'ai' || !res.answer) return null;
        var v = BS.aiReadVerdict(res.answer.verdict, t, card);
        return { html: BS.aiReadHtml(res.answer, v), verdict: v };
      });
    }).catch(function () { return null; });
  };

  BS.route('/t/:id/brief', {
    title: 'Bid brief', tab: 'find', cls: 'brief',
    view: function (ctx) {
      var t = BS.byId('tenders', ctx.params.id), m;
      if (!t) return missing();
      var b = t.brief;
      var kept = (BS.get('briefs', []) || []).indexOf(t.id) >= 0, prep = b && b.prepare ? BS.prepareLines(b.prepare) : [];
      var wins = b && b.similar_wins && b.similar_wins.length ? b.similar_wins.map(function (w) { return { title: w.title, sub: w.firm, value: w.value, href: w.link, ext: true }; }) : [];
      var extra = '';
      var basis = '<p class="tiny muted ourread-basis" style="margin:4px 0 6px">' + BS.prov('inf') + ' Bidly\u2019s read' + (b && b.researched ? ', written ' + BS.date(b.researched) : '') + ', from the notice and past public awards. It is an opinion, not from the notice: check the tender pack.</p>';
      if (b) extra += '<hr class="rule"><div id="ourread"><div class="row"><h3 class="grow sec">Our read</h3><span class="tag outline" id="ourtag" data-read="' + esc(b.bid_or_skip || '') + '" hidden></span></div>' + basis +
        '<p style="margin:6px 0"><b>' + esc(b.summary || '') + '</b></p><p class="muted small" style="margin:0">' + esc(b.reason || '') + '</p>' + (b.angle ? '<p class="small" style="margin:8px 0 0"><b>Angle:</b> ' + esc(b.angle) + '</p>' : '') + '</div>';
      else extra += '<div id="ourread"></div>';   // empty: the AI advisor (when switched on) may fill it
      if (b && b.likely_bidders && b.likely_bidders.length) extra += '<hr class="rule"><h3 class="sec">Who you may be up against ' + BS.prov('inf') + '</h3>' + '<ul class="dots">' + b.likely_bidders.map(function (x) { return '<li><b>' + esc(x.firm) + '</b>: ' + esc(x.why || '') + '</li>'; }).join('') + '</ul><p class="tiny muted">Inferred by Bidly from past public awards for similar work. Not a prediction of who will bid.</p>';
      m = { title: t.title, type: BS.buyerTypeLong(t.buyer_kind), region: t.regions.map(regionWords).join(', '), id: t.id,
        comps: wins.length ? wins.map(function (w) { return '<a href="' + BS.href(w.href) + '"' + (BS.isExt(w.href) ? ' target="_blank" rel="noopener"' : '') + '>' + I('building') + '<span class="grow"><b class="clip2">' + esc(w.title) + '</b><span class="sub clip">' + esc(w.sub || '') + '</span></span><span class="aw">Award: ' + BS.moneyShort(w.value) + '</span>' + I('chev', 'chev') + '</a>'; }).join('') : '',
        assumptions: ['The suggested bid compares this tender with published awards for the same work (the same CPV class, or a trade the award\u2019s own code or title confirms), widening step by step from the same region, size and buyer to the whole UK until there are at least 8. It shows a range only from the buyer\u2019s estimate times how similar awards compared with their own estimates.',
          'Land purchases, consultancy, surveys and supplies are never compared with building work. Framework ceilings, term contracts and awards for several lots are set apart, because they are not what one job pays.', 'Scope, specification, access and programme can vary. Price from the tender pack.',
          t.value ? 'The buyer\u2019s own estimate for this tender is ' + BS.money(t.value) + '.' : 'The buyer gives no estimate for this tender.'],
        src: t.url, extra: extra };
      return BS.back('/t/' + BS.id(ctx.params.id), 'Tender') + '<h1 class="ptitle">Bid brief</h1><article class="card bbrief">' +
        '<div class="row top-align"><h2 class="grow">' + esc(m.title) + '</h2><span class="tag yellow">Guide, not a quote</span></div>' +
        '<div class="bmeta">' + I('building') + '<span>' + esc(m.type) + '</span><i class="vsep"></i>' + I('pin') + '<span>' + esc(m.region) + '</span></div>' +
        '<section class="sbid" id="sbid" aria-labelledby="sbidh">' + BS.ui.suggestWait() + '</section>' +
        (m.comps ? '<h3 class="sec">Similar wins Bidly found ' + BS.prov('inf') + '</h3><p class="cap">From Bidly\u2019s brief' + (b.researched ? ', researched ' + BS.date(b.researched) : '') + ': published awards it read as similar work.</p><div class="list comps">' + m.comps + '</div>' : '') +
        '<h3 class="sec" style="margin-top:16px">Pricing assumptions</h3>' + bullets(m.assumptions) +
        (prep.length ? '<hr class="rule"><h3 class="sec" id="prep">What to prepare ' + BS.prov('inf') + '</h3><p class="tiny muted">From Bidly\u2019s brief' + (b.researched ? ', researched ' + BS.date(b.researched) : '') + '. Check the tender pack: it is the authority.</p>' + bullets(prep) : '') + m.extra +
        '<div class="grid-2 navt"><a class="card tight" href="#/costs">' + I('layers') + '<span class="grow"><b>Materials</b><span class="sub">(indicative)</span></span>' + I('chev', 'chev') + '</a>' +
        '<a class="card tight" href="#/costs/labour">' + I('hat') + '<span class="grow"><b>Labour</b><span class="sub">(indicative)</span></span>' + I('chev', 'chev') + '</a></div>' +
        BS.infoRow(m.src, 'View source notices', '', { u: true }) +
        '<button class="btn block savebrief' + (kept ? ' line-y' : '') + '" id="keep">' + I('bookmark') + (kept ? 'Brief saved' : 'Save brief') + '</button></article>';
    },
    mount: function (el, ctx) {
      var t = BS.byId('tenders', ctx.params.id);
      if (t) BS.ui.fillSuggest(el.querySelector('#sbid'), t).then(function (r) {
        ourRead(el, t, r && r.card);
        var box = el.querySelector('#ourread'), before = box ? box.innerHTML : '';
        if (box && r && r.card) BS.aiRead(t, r.card, function () {
          var w = document.createElement('p'); w.className = 'tiny muted'; w.id = 'aiwait'; w.setAttribute('role', 'status'); w.textContent = 'Checking\u2026'; box.appendChild(w);
        }).then(function (got) {
          if (!box.isConnected) return;
          if (got) box.innerHTML = (before ? '' : '<hr class="rule">') + got.html; else { var w = box.querySelector('#aiwait'); if (w) w.remove(); }
        });
      });
      var k = el.querySelector('#keep'); if (!k) return;
      k.addEventListener('click', function () {
        var list = BS.get('briefs', []) || [], id = ctx.params.id, i = list.indexOf(id);
        if (i < 0 && !BS.billing.isPro()) { BS.ui.lock('brief'); return; }   // batch J: saving a brief is Pro (taking one off never is)
        if (i >= 0) list.splice(i, 1); else { list.push(id); if (!BS.isSaved(id)) BS.toggleSaved(id); }
        BS.set('briefs', list); BS.toast(i >= 0 ? 'Brief removed' : 'Brief saved with the tender'); BS.redraw();
      });
    }
  });
})();
