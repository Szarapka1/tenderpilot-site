/* Batch R: small by default. What decides it stands open: the verdict and its why, the closing time, the value, the place and
   everything that limits who may bid (whoCanBid). The rest is in sections (<details>: no script, keyboard and screen reader
   too) that open on a tap; "Open all" opens every one. What is open stays open over a redraw and Back, for this tender.
   The bid brief for one tender (#/t/<id>/brief, from the tender page): Nudge's verdict at the top (batch M: N.verdict, the
   same label and reason as the card, the notice page and Home), the price band (the same card as the tender page:
   BS.ui.fillSuggest, Pro), similar wins from Bidly's own brief, the pricing assumptions, what to prepare, and Bidly's own
   read where a brief exists (labelled Inferred, with its date). Our read carries the one verdict's label, never its own.
   Batch E: the AI advisor (js/advisor.js, out/ai-advisor/INTEGRATION.md) may write Our read, ONLY when config.json has
   ai_enabled true and ai_advisor_url set, the member is signed in and the function says the account may use it. Otherwise nothing new is drawn and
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
  /* ── the AI advisor's Our read (batch E) ── */
  BS.AI_READ_LABEL = 'Written by AI from Bidly\u2019s figures and checked by code. It can be wrong; the figures come from the card above.';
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
        var v = BS.ui.verdict(t).v;   // batch M: Our read shows the one verdict; the AI's words may explain it, never change it
        return { html: BS.aiReadHtml(res.answer, v), verdict: v };
      });
    }).catch(function () { return null; });
  };

  /* ── batch R: the sections that open on a tap ── */
  var opened = { id: '', secs: {} };   // the sections open now, for one tender
  function sec(key, title, sub, body, hidden) {
    return '<details class="bsec" id="bs-' + key + '" data-sec="' + key + '"' + (opened.secs[key] ? ' open' : '') + (hidden ? ' hidden' : '') + '><summary><span class="bst"><b>' + esc(title) + '</b><span class="bss">' + esc(sub) + '</span></span>' + I('chev', 'chev') + '</summary><div class="bsin">' + body + '</div></details>';
  }
  /* Who can bid, always in view: the notice's own limit in its words, then how the buyer chooses. Where Bidly has not read
     the whole notice (N.unread, batch Q) it says so and never that anyone can bid. */
  BS.whoCanBid = function (t) {
    var N = BS.nudge, lim = N.limit(t), m = N.method(t), out = [];
    if (lim) out.push(lim.full);
    // review: a limit does not hide a shortlist, a purchasing system or a single supplier
    var how = m.limit ? N.method(Object.assign({}, t, { reserved: null })) : m;
    if (!m.limit || (t.method && how.s !== 'ok' && !how.unread)) out.push(how.why);
    if (!lim && !m.unread && N.unread && N.unread(t)) out.push(N.UNREAD + ': check the official notice.');
    return out.join(' ');
  };
  /* One line under "Price band and similar awards" once its card is in: the range itself when there is one. */
  function bandLine(r) {
    if (!r || r.state === 'pro') return 'What similar work was won for. Part of Pro';
    var d = r.card;
    if (!d) return r.state === 'example' ? 'Made-up tender: no price band' : r.state === 'none' ? 'No bid card yet' : 'Could not load';
    if (d.tier === 'range') return 'Likely winning range ' + BS.moneyShort(d.range[0]) + ' to ' + BS.moneyShort(d.range[1]) + ', ' + BS.nudge.CONF[d.confidence].toLowerCase();
    return d.tier === 'framework' ? 'A framework: no single price' : d.tier === 'abroad' ? 'Outside the UK: no price' : 'No range: open to see why';
  }

  /* Remembers what is open, and "Open all" / "Close all". */
  function sections(el, t) {
    var all = [].slice.call(el.querySelectorAll('details.bsec') || []), btn = el.querySelector('#ballopen');
    var label = function () { var on = all.every(function (x) { return x.open || x.hidden; }); if (btn) { btn.textContent = on ? 'Close all' : 'Open all'; btn.setAttribute('aria-pressed', String(on)); } };
    all.forEach(function (x) { x.addEventListener('toggle', function () { if (opened.id === t.id) opened.secs[x.getAttribute('data-sec')] = x.open; label(); }); });
    if (btn) btn.addEventListener('click', function () { var open = !all.every(function (x) { return x.open || x.hidden; }); all.forEach(function (x) { x.open = open; }); });
    label();
  }

  BS.route('/t/:id/brief', {
    title: 'Bid brief', tab: 'find', cls: 'brief', needs: ['bid-cards'],
    view: function (ctx) {
      var t = BS.byId('tenders', ctx.params.id), m;
      if (!t) return missing();
      var b = t.brief;
      var kept = (BS.get('briefs', []) || []).indexOf(t.id) >= 0, prep = b && b.prepare ? BS.prepareLines(b.prepare) : [];
      var wins = b && b.similar_wins && b.similar_wins.length ? b.similar_wins.map(function (w) { return { title: w.title, sub: w.firm, value: w.value, href: w.link, ext: true }; }) : [];
      if (opened.id !== t.id) opened = { id: t.id, secs: {} };
      var one = BS.ui.verdict(t);
      var U = BS.ui, N = BS.nudge, when = b && b.researched ? ', researched ' + BS.date(b.researched) : '';
      var basis = '<p class="tiny muted ourread-basis" style="margin:4px 0 6px">' + BS.prov('inf') + ' Bidly\u2019s read' + (b && b.researched ? ', written ' + BS.date(b.researched) : '') + ', from the notice and past public awards. It is an opinion, not from the notice: check the tender pack.</p>';
      // Our read, and who else may bid (both Bidly's own inference). With no brief the box is empty and its section hidden: the AI advisor (when switched on) may fill it.
      var read = b ? '<div id="ourread"><div class="row"><h3 class="grow sec">Our read</h3><span class="tag ' + (one.v === 'go' ? 'green' : 'outline') + '" id="ourtag">' + esc(one.label) + '</span></div>' + basis +
        '<p style="margin:6px 0"><b>' + esc(b.summary || '') + '</b></p><p class="muted small" style="margin:0">' + esc(b.reason || '') + '</p>' + (b.angle ? '<p class="small" style="margin:8px 0 0"><b>Angle:</b> ' + esc(b.angle) + '</p>' : '') + '</div>' : '<div id="ourread"></div>';
      var rivals = b && b.likely_bidders && b.likely_bidders.length ? '<h3 class="sec">Who you may be up against ' + BS.prov('inf') + '</h3>' + '<ul class="dots">' + b.likely_bidders.map(function (x) { return '<li><b>' + esc(x.firm) + '</b>: ' + esc(x.why || '') + '</li>'; }).join('') + '</ul><p class="tiny muted">Inferred by Bidly from past public awards for similar work. Not a prediction of who will bid.</p>' : '';
      m = { region: t.regions.map(regionWords).join(', '),
        comps: wins.length ? wins.map(function (w) { return '<a href="' + BS.href(w.href) + '"' + (BS.isExt(w.href) ? ' target="_blank" rel="noopener"' : '') + '>' + I('building') + '<span class="grow"><b class="clip2">' + esc(w.title) + '</b><span class="sub clip">' + esc(w.sub || '') + '</span></span><span class="aw">Award: ' + BS.moneyShort(w.value) + '</span>' + I('chev', 'chev') + '</a>'; }).join('') : '',
        assumptions: ['The suggested bid compares this tender with published awards for the same work (the same CPV class, or a trade the award\u2019s own code or title confirms), widening step by step from the same region, size and buyer to the whole UK until there are at least 8. It shows a range only from the buyer\u2019s estimate times how similar awards compared with their own estimates.',
          'Land purchases, consultancy, surveys and supplies are never compared with building work. Framework ceilings, term contracts and awards for several lots are set apart, because they are not what one job pays.', 'Scope, specification, access and programme can vary. Price from the tender pack.',
          !t.value ? 'The buyer gives no estimate for this tender.' : BS.nudge.isFramework(t) ? BS.money(t.value) + ' is the ceiling for all the work under this framework, not the price of one job.' : 'The buyer\u2019s own estimate for this tender is ' + BS.money(t.value) + (t.lots > 1 ? ' for all ' + t.lots + ' lots together.' : '.')] };
      var d = N.days(t), left = t.deadline ? (BS.isOpen(t) ? N.daysText(d) : 'closed') : '', place = N.placeNote(t);
      return BS.back('/t/' + BS.id(ctx.params.id), 'Tender') + '<div class="btop"><h1 class="ptitle">Bid brief</h1><span class="tag yellow">Guide, not a quote</span></div><article class="card bbrief">' +
        '<h2 id="btitle">' + esc(t.title) + '</h2>' + '<p class="small muted bbuyer">' + esc([t.buyer, BS.buyerTypeLong(t.buyer_kind)].filter(Boolean).join(' \u00b7 ')) + '</p>' + U.verdictBlock(t, true) +
        '<dl class="bfacts" id="bfacts"><div><dt>' + (t.deadline_kind === 'take_part' ? 'Ask to take part by' : 'Closes') + '</dt><dd' + (U.urgent(t) ? ' class="urgent"' : '') + '>' + esc(t.deadline ? BS.dateTime(t.deadline) + (left ? ' (' + left + ')' : '') : BS.NO_CLOSING) + '</dd></div>' +
        '<div><dt>' + U.valueLabel(t) + '</dt><dd>' + esc(t.value ? BS.money(t.value) + (t.lots > 1 ? ' for all ' + t.lots + ' lots' : '') : 'Not published') + '</dd></div>' +
        '<div><dt>Where</dt><dd>' + esc(t.overseas || !m.region ? U.whereText(t) : m.region) + (place ? '<p class="bnote" id="placenote">' + esc(place.replace(/^Place: /, '').replace(/^./, function (c) { return c.toUpperCase(); })) + '</p>' : '') + '</dd></div>' +
        '<div id="bwho"><dt>Who can bid</dt><dd>' + esc(BS.whoCanBid(t)) + '</dd></div></dl>' +
        '<div class="' + (t.url ? 'row2' : '') + ' bacts">' + '<button class="btn block savebrief' + (kept ? ' line-y' : '') + '" id="keep">' + I('bookmark') + (kept ? 'Brief saved' : 'Save brief') + '</button>' +
        (t.url ? '<a class="btn block" id="bsource" href="' + BS.href(t.url) + '" target="_blank" rel="noopener">' + I('ext') + 'Official notice</a>' : '') + '</div>' +
        '<div class="bmore"><h2>More in this brief</h2><button type="button" class="link" id="ballopen" aria-pressed="false">Open all</button></div><div class="bsecs">' +
        sec('basis', 'How the verdict is decided', 'What it checks and what it cannot say', U.verdictBasis(t)) +
        sec('price', 'Price band and similar awards', 'Working it out', '<section class="sbid" id="sbid" aria-labelledby="sbidh">' + U.suggestWait() + '</section>') +
        (m.comps ? sec('wins', 'Similar wins Bidly found', wins.length === 1 ? '1 published award' : wins.length + ' published awards', '<p class="cap">' + BS.prov('inf') + ' From Bidly\u2019s brief' + when + ': published awards it read as similar work.</p><div class="list comps">' + m.comps + '</div>') : '') +
        sec('read', 'Our read', rivals ? 'Bidly\u2019s opinion, and who you may be up against' : 'Bidly\u2019s opinion, not from the notice', read + rivals, !b) +
        (prep.length ? sec('prep', 'What to prepare', prep.length === 1 ? '1 thing' : prep.length + ' things', '<p class="tiny muted" id="prep">' + BS.prov('inf') + ' From Bidly\u2019s brief' + when + '. Check the tender pack: it is the authority.</p>' + bullets(prep)) : '') +
        sec('assume', 'Pricing assumptions and costs', 'How prices are compared; materials and labour', bullets(m.assumptions) +
          '<div class="grid-2 navt"><a class="card tight" href="#/costs">' + I('layers') + '<span class="grow"><b>Materials</b><span class="sub">(indicative)</span></span>' + I('chev', 'chev') + '</a>' +
          '<a class="card tight" href="#/costs/labour">' + I('hat') + '<span class="grow"><b>Labour</b><span class="sub">(indicative)</span></span>' + I('chev', 'chev') + '</a></div>') +
        '</div></article>';
    },
    mount: function (el, ctx) {
      var t = BS.byId('tenders', ctx.params.id);
      if (t) sections(el, t);
      if (t) BS.ui.fillSuggest(el.querySelector('#sbid'), t).then(function (r) {
        var box = el.querySelector('#ourread'), before = box ? box.innerHTML : '', line = el.querySelector('#bs-price .bss'), rs = el.querySelector('#bs-read');
        if (line) line.textContent = bandLine(r);
        if (box && r && r.card) BS.aiRead(t, r.card, function () {
          if (rs) rs.hidden = false;
          var w = document.createElement('p'); w.className = 'tiny muted'; w.id = 'aiwait'; w.setAttribute('role', 'status'); w.textContent = 'Checking\u2026'; box.appendChild(w);
        }).then(function (got) {
          if (!box.isConnected) return;
          if (got) box.innerHTML = got.html; else { var w = box.querySelector('#aiwait'); if (w) w.remove(); }
          if (rs && !before && !got) rs.hidden = true;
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
