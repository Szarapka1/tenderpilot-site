/* One tender (#/t/<id>): the published facts, Nudge's verdict at the top (batch M: Bid, Maybe or Skip and why, free for
   everyone, from N.verdict like every other screen), Nudge says, Can I bid? (the checklist behind the verdict), the price
   band and similar awards (Pro's layer of the bid suggester's card from data/bid-cards.json and bid-cards/<f>.json:
   BS.ui.fillSuggest), the four helpers (explain requirements, bid checklist, reminder, who won similar jobs: the card's
   own comparable awards, Pro), Save and the official notice. The bid brief is its own route (brief.js).
   28 Dec 2026: "What the full notice says": the shared AI reading of the notice's whole text (tools/analysis.py, published as
   data/analysis/index.json and <f>.json), only for a tender that has one and only while config.json analysis_enabled is
   true. No reading, or a file that does not load: nothing is drawn. The AI's own bid / maybe / skip is not shown: a tender
   has one verdict (N.verdict). Points resting on similar awards are Pro's, like the card they come from. */
(function () {
  'use strict';
  var BS = window.BS, N = BS.nudge, R = BS.reader, U = BS.ui, esc = BS.esc;
  var nmark = U.nmark, isSaved = U.isSaved, saveBtn = U.saveBtn, unlocked = U.unlocked, lockHtml = U.lockHtml, whereText = U.whereText, urgent = U.urgent, cap = U.cap;

  BS.route('/t/:id', { cls: 'tender', tab: 'find', title: 'Tender', needs: ['bid-cards'], view: function (ctx) {
    var t = BS.byId('tenders', ctx.params.id);
    if (!t) return '<a class="back" href="#/find">' + I('chevl') + '<span>Find work</span></a><div class="empty"><b>This tender is not in Bidly\u2019s data any more.</b><br>It may have closed or been withdrawn.</div>';
    var open = unlocked(), c = N.canBid(t), rec = open ? BS.saved()[t.id] : null, rem = open ? N.reminders()[t.id] : null;
    var html = '<a class="back" href="#/find" data-back>' + I('chevl') + '<span>Back</span></a>' +
      '<div class="sc-top">' + (BS.isNew(t) ? '<span class="tag new">NEW</span>' : '') + (BS.ex ? '<span class="tag grey">Example</span>' : '') + '</div>' +
      '<h1 class="t-title">' + esc(t.title) + '</h1><p class="muted">' + esc(t.buyer || 'Buyer not published') + '</p>' +
      '<dl class="facts big"><div><dt>Where</dt><dd>' + esc(whereText(t)) + '</dd></div><div><dt>' + U.valueLabel(t) + '</dt><dd>' + esc(t.value ? BS.money(t.value) : 'Not published') + '</dd></div><div><dt>' + (t.deadline_kind === 'take_part' ? 'Ask to take part by' : 'Closes') + '</dt><dd' + (urgent(t) ? ' class="urgent"' : '') + '>' + esc(t.deadline ? BS.dateTime(t.deadline) : BS.NO_CLOSING) + '</dd></div></dl>' + (N.placeNote(t) ? '<p class="tiny muted" id="placenote">' + esc(N.placeNote(t)) + '</p>' : '') + U.verdictBlock(t) + U.noticeWords(t);
    // Nudge card
    html += '<section class="ncard" aria-labelledby="nsay"><div class="bhead">' + nmark() + '<h2 id="nsay">Nudge says</h2></div><p class="nline" id="nsummary">' + esc(N.summary(t)) + '</p>' +
      '<h3 class="s-h3">Can I bid?</h3>' + (open ? '<div id="canbid"><ul class="crows">' + c.rows.map(function (r) {
        return '<li class="' + r.s + '"><span class="ci">' + I(r.s === 'ok' ? 'check' : r.s === 'no' ? 'x' : 'info') + '</span><span><b>' + esc(r.k) + ':</b> ' + esc(r.why) + '</span></li>'; }).join('') + '</ul>' +
      '<p class="small muted">' + esc(c.compared) + '</p><p class="small muted" id="unknown">' + esc(c.unknownText) + '</p></div>' +
      '<p class="next" id="nextstep"><b>Next step:</b> ' + esc(N.nextStep(t, c, rec)) + '</p>' : lockHtml('canbid')) + '</section>';
    html += '<section class="sbid aread" id="aread" aria-labelledby="areadh" hidden></section>';
    html += '<section class="sbid" id="sbid" aria-labelledby="sbidh">' + U.suggestWait() + '</section>';
    // helpers
    html += '<div class="helpers" role="group" aria-label="Nudge helpers">' +
      '<button type="button" class="hbtn" data-panel="explain" aria-expanded="false" aria-controls="p-explain">' + I('doclines') + '<span>Explain requirements</span></button>' +
      '<button type="button" class="hbtn" data-panel="check" aria-expanded="false" aria-controls="p-check">' + I('clipboard') + '<span>Bid checklist</span></button>' +
      (open ? '<button type="button" class="hbtn" data-panel="remind" aria-expanded="false" aria-controls="p-remind">' + I('bell') + '<span>' + (rem ? 'Reminder set' : 'Set reminder') + '</span></button>'
        : '<button type="button" class="hbtn" data-lock="remind">' + I('bell') + '<span>Set reminder</span></button>') +
      '<button type="button" class="hbtn" data-panel="won" aria-expanded="false" aria-controls="p-won">' + I('trophy') + '<span>Who won similar jobs</span></button></div>' +
      '<section class="panel" id="p-explain" hidden>' + explainPanel(t) + '</section>' +
      '<section class="panel" id="p-check" hidden>' + checkPanel(t) + '</section>' +
      '<section class="panel" id="p-remind" hidden>' + remindPanel(t) + '</section>' +
      '<section class="panel" id="p-won" hidden>' + U.skeleton(4) + '</section>';
    html += '<div class="row2 tacts">' + saveBtn(t, true) + (t.url ? '<a class="btn big" href="' + BS.href(t.url) + '" target="_blank" rel="noopener">' + I('ext') + 'Official notice</a>' : '') + '</div>' + (!t.url && BS.ex ? '<p class="small muted" id="nonotice">This tender is made up, so it has no official notice. Every real tender links to its own.</p>' : '') +
      '<div class="mlist tmore"><a class="mrow" href="' + U.tlink(t) + '/brief" id="tobrief"><span class="pi">' + I('coins') + '</span><span class="pt"><b>Bid brief</b><span>The verdict, price band, similar wins and Bidly\u2019s read</span></span>' + I('chev', 'chev') + '</a>' +
      '<a class="mrow" href="#/costs/estimate?t=' + encodeURIComponent(t.id) + '" id="toestimate"><span class="pi">' + I('calc') + '</span><span class="pt"><b>Price it up</b><span>Start an estimate for this job</span></span>' + I('chev', 'chev') + '</a></div>';
    return html;
  }, mount: function (el, ctx) {
    var t = BS.byId('tenders', ctx.params.id); if (!t) return;
    U.fillSuggest(el.querySelector('#sbid'), t);
    BS.fillReading(el.querySelector('#aread'), t);
    el.querySelectorAll('[data-panel]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = 'p-' + b.getAttribute('data-panel'), pn = el.querySelector('#' + id), open = pn.hidden;
        el.querySelectorAll('.panel').forEach(function (x) { x.hidden = true; }); el.querySelectorAll('[data-panel]').forEach(function (x) { x.setAttribute('aria-expanded', 'false'); });
        pn.hidden = !open; b.setAttribute('aria-expanded', String(open));
        if (open && id === 'p-won') wonPanel(t, pn);
        if (open && id === 'p-explain') U.aiInto(pn.querySelector('.aibox'), 'explain', t.id, '');
        if (open && id === 'p-check') U.aiInto(pn.querySelector('.aibox'), 'checklist', t.id, '');
        if (open) pn.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      });
    });
    el.addEventListener('change', function (e) {
      var cb = e.target.closest('input[data-check]'); if (!cb) return;
      var all2 = BS.get('checks', {}) || {}, done = all2[t.id] || [], k = cb.getAttribute('data-check'), i = done.indexOf(k);
      if (cb.checked && i < 0) done.push(k); if (!cb.checked && i >= 0) done.splice(i, 1);
      all2[t.id] = done; BS.set('checks', all2);
      var n = el.querySelector('#checkn'); if (n) n.textContent = done.length + ' of ' + el.querySelectorAll('input[data-check]').length + ' done';
    });
    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-remind]');
      if (b) {
        if (BS.ex) { BS.toast('Example: nothing is saved. Use real data to keep it.'); return; }
        var days = +b.getAttribute('data-remind'); N.setReminder(t, days);
        if (!isSaved(t.id)) { BS.toggleSaved(t.id); var sb = el.querySelector('.tacts .ssave'); if (sb) sb.outerHTML = saveBtn(t, true); }
        el.querySelector('#p-remind').innerHTML = remindPanel(t); el.querySelector('[data-panel=remind] span').textContent = 'Reminder set';
        BS.toast('Reminder saved on this phone'); return;
      }
      if (e.target.closest('[data-ics]')) { var r = N.reminders()[t.id]; BS.download('bidly-' + String(t.id).replace(/[^a-z0-9]+/gi, '-').slice(-40) + '.ics', R.ics([t], r ? r.days : 2), 'text/calendar'); return; }
      if (e.target.closest('[data-unremind]')) { N.clearReminder(t.id); el.querySelector('#p-remind').innerHTML = remindPanel(t); el.querySelector('[data-panel=remind] span').textContent = 'Set reminder'; BS.toast('Reminder removed'); }
    });
  } });
  /* The reading for a tender, or null. The notice read may be a copy the app merged into this one (BS.aliases). */
  BS.reading = function (t) {
    if (!BS.analysisOn() || BS.ex) return Promise.resolve(null);
    return BS.load('analysis/index').then(function (ix) {
      var items = (ix && ix.items) || {}, ids = [t.id].concat(Object.keys(BS.aliases || {}).filter(function (k) { return BS.aliases[k] === t.id; }));
      var id = ids.filter(function (x) { return items[x] && /^[0-9a-f]{2}$/.test(items[x].f || ''); })[0];
      return id ? BS.load('analysis/' + items[id].f).then(function (d) { var e = d && d.items && d.items[id]; return e && e.read && e.read.summary ? e : null; }) : null;
    }).catch(function () { return null; });
  };
  BS.fillReading = function (box, t) {
    return BS.reading(t).then(function (e) { if (e && box) { box.innerHTML = readingHtml(e, t); box.hidden = false; } return e; });
  };
  function readingHtml(e, t) {
    var r = e.read, f = e.facts || {}, ev = e.evidence || {}, pro = BS.billing.isPro(), held = 0, on = BS.date(e.at);
    var txt = function (x) { return typeof x === 'string' ? x.trim() : ''; }, list = function (x) { return Array.isArray(x) ? x : []; };
    var needs = list(r.requirements).map(txt).filter(Boolean).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('');
    var why = list(r.why).map(function (b) {
      var refs = list(b && b.refs), awards = refs.filter(function (x) { return /^[ei]\d+$/.test(x); });
      // the time left is worked out afresh above, and what the rules card alone says is the verdict's to say
      if (!txt(b && b.text) || refs.indexOf('s:days_left') >= 0 || (refs.indexOf('card') >= 0 && refs.length === 1)) return '';
      if (!pro && (awards.length || refs.indexOf('card') >= 0)) { held++; return ''; }
      var src = awards.map(function (x) { var a = ev[x] || {}, u = /^https:\/\//.test(a.url || '') ? a.url : '';
        return u ? '<a class="link y" href="' + BS.href(u) + '" target="_blank" rel="noopener">' + esc(N.clip(a.title || 'Award notice', 60)) + '</a>' : esc(N.clip(a.title || '', 60)); }).filter(Boolean);
      return '<li>' + esc(b.text) + (src.length ? ' <span class="tiny muted">(' + src.join('; ') + ')</span>' : '') + '</li>';
    }).join('');
    var c = f.contract || {}, facts = [];
    if (c.months > 0) facts.push(['Contract length', c.months === 1 ? 'About 1 month' : 'About ' + c.months + ' months']);
    if (f.lots && f.lots.n > 1) facts.push(['Lots', String(f.lots.n)]);
    // a weight is a percentage only when they add up to 100; otherwise (an order of importance, some lots' own) the names alone
    var ac = list(f.award_criteria), whole = Math.abs(ac.reduce(function (m, x) { return m + (+(x && x.weight) || 0); }, 0) - 100) < 0.01;
    var crit = ac.map(function (x) { var n = txt(x && x.name) || cap(txt(x && x.type)); return n && whole && x.weight ? n + ' ' + x.weight + '%' : n; }).filter(function (n, i, all) { return n && all.indexOf(n) === i; }).slice(0, 8);
    if (crit.length) facts.push(['How bids are scored', crit.join(', ')]);
    if (f.documents) facts.push(['Tender documents', f.documents === 'yes' ? 'Linked from the notice. Not read by AI.' : f.documents === 'unknown' ? 'Probably on the buyer\u2019s portal. Not read by AI.' : 'None in the notice']);
    return '<div class="sbhead"><span class="ovi" aria-hidden="true">' + I('doclines') + '</span><h2 id="areadh">What the full notice says</h2><span class="tag yellow">Written by AI</span></div>' +
      '<p class="sbadv" id="areadsum">' + esc(r.summary) + '</p>' +
      (needs ? '<h3 class="sbh">What you would need</h3><ul class="dots sbl" id="areadneeds">' + needs + '</ul>' : '') +
      (why ? '<h3 class="sbh">Worth knowing</h3><ul class="dots sbl" id="areadwhy">' + why + '</ul>' : '') +
      (held ? '<p class="small muted" id="areadpro">' + (held === 1 ? 'One more point rests' : held + ' more points rest') + ' on similar awards: part of Pro.</p>' : '') +
      (facts.length ? '<h3 class="sbh">From the notice\u2019s own data</h3><dl class="exp" id="areadfacts">' + facts.map(function (x) { return '<div><dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd></div>'; }).join('') + '</dl>' : '') +
      '<p class="tiny muted sbcav" id="areadby">Written by AI (Claude, by Anthropic) from the notice\u2019s text' + (on ? ' on ' + esc(on) : '') + ' and checked by code. It can be wrong: the official notice is the authority. It does not decide Bid, Maybe or Skip.</p>';
  }
  function explainPanel(t) {
    var x = N.explain(t);
    return '<h3 class="s-h3">What the notice asks for</h3><dl class="exp">' + x.items.map(function (i) { return '<div><dt>' + esc(i.k) + '</dt><dd>' + esc(i.text) + '</dd></div>'; }).join('') + '</dl>' +
      (x.missing ? '<p class="warnline" id="notext">' + esc(x.missing) + '</p>' : x.flags.length ? '<h4 class="s-h4">Mentioned in the notice text</h4><ul class="flags">' + x.flags.map(function (f) { return '<li><b>' + esc(cap(f.what)) + '.</b> <q>' + esc(f.quote) + '</q></li>'; }).join('') + '</ul>' : '<p class="small">' + esc(x.noFlags) + '</p>') +
      '<p class="small muted">' + esc(x.never) + '</p><div class="aibox" aria-live="polite"></div>';
  }
  function checkPanel(t) {
    var items = N.checklist(t), done = (BS.get('checks', {}) || {})[t.id] || [];
    return '<h3 class="s-h3">Bid checklist</h3><p class="small muted" id="checkn">' + done.filter(function (d) { return items.some(function (i) { return i.id === d; }); }).length + ' of ' + items.length + ' done</p><ul class="checklist">' + items.map(function (i) {
      return '<li><label><input type="checkbox" data-check="' + i.id + '"' + (done.indexOf(i.id) >= 0 ? ' checked' : '') + '><span>' + esc(i.text) + (i.link ? ' <a class="link y" href="' + BS.href(i.link) + '">' + esc(i.linkText) + '</a>' : '') + '</span></label></li>'; }).join('') + '</ul><p class="tiny muted">Ticks are kept on this phone.</p><div class="aibox" aria-live="polite"></div>';
  }
  function remindPanel(t) {
    if (!t.deadline) return '<p>Bidly has found no closing date, so it cannot set a reminder.</p>';
    if (!BS.isOpen(t)) return '<p>It has closed, so there is nothing to remind you of.</p>';
    var r = N.reminders()[t.id], d = N.days(t);
    var opts = [1, 3, 7].filter(function (n) { return n < d; });
    var html = '<h3 class="s-h3">Remind me before it closes</h3>';
    if (r) html += '<p class="okline" id="remset">' + I('check', 'ico-s') + ' Reminder set for ' + esc(BS.date(N.remindAt(t, r.days))) + ', ' + N.plural(r.days, 'day') + ' before it closes. Nudge will show it on Home.</p>';
    html += opts.length ? '<div class="rbtns">' + opts.map(function (n) { return '<button type="button" class="btn big' + (r && r.days === n ? ' y' : '') + '" data-remind="' + n + '">' + N.plural(n, 'day') + ' before</button>'; }).join('') + '</div>' : '<p class="small">It closes ' + N.daysText(d) + ', too soon for a reminder. Add it to your calendar instead.</p>';
    html += '<p class="small muted">Bidly does not send reminder emails or texts yet. The reminder is kept on this phone and shown on Home. For an alert on your phone, add it to your calendar:</p>' +
      '<button type="button" class="btn line-y big block" data-ics>' + I('cal') + 'Add to my calendar</button>' + (r ? '<button type="button" class="link center-link" data-unremind>Remove the reminder</button>' : '');
    return html;
  }
  /* 28 Dec 2026: without Pro this button only repeated the Pro card above it. It now lists what is free on Home: the latest published winners in the
     notice's trade and region (awards-summary.json), and says what Pro adds to that. */
  function wonFree(t, pn) {
    BS.need(['awards-summary']).then(function () {
      var reg = (t.regions || []).filter(function (r) { return r !== 'UK-wide'; }), w = N.recentWins(BS.data['awards-summary'], { trades: t.trades || [], areas: reg.length > N.AWARD_REGIONS_MOST ? [] : reg }, 5);
      pn.innerHTML = '<h3 class="s-h3">Who won similar jobs</h3><p class="small muted" id="wonbasis">Latest published awards: ' + esc(w.scope.label) + '. The same kind of work, not matched on size.</p>' +
        (w.list.length ? '<ul class="won" id="wonlist">' + w.list.map(U.wonItem).join('') + '</ul>' : '<p id="wonnone">No published award there names a winner.</p>') +
        '<p class="small"><a class="link y" href="#/awards">Search past awards</a></p><p class="small muted" id="wonpro">Pro picks the awards most like this job, by work, place and size, and says who wins them most. <a class="link y" href="#/plan">' + (BS.billing.on() ? 'See the plans' : 'See what Pro adds') + '</a>.</p>';
    }, function () { pn.innerHTML = '<p>The award notices could not load. Check your connection.</p>'; });
  }
  /* Who won similar jobs: the SAME awards the price band used (the card's evidence), so the two never disagree. Only
     awards naming a winner and a value are listed; how many were left out for having neither is said. */
  function wonPanel(t, pn) {
    if (BS.ex) { pn.innerHTML = '<p class="small">This tender is made up, so it has no similar awards. Home shows real awards and prices for the trade you picked.</p>'; return; }
    if (!BS.billing.isPro()) { wonFree(t, pn); return; }   // the awards most like this job are Pro's layer
    U.cardFor(t).then(function (r) {
      if (r.state === 'no-data') { pn.innerHTML = '<p>The award notices could not load. Check your connection.</p>'; return; }
      var d = r.card, rows = d ? d.evidence.used : [], f = {};
      (d ? d.fields : []).forEach(function (k, i) { f[k] = i; });
      var named = rows.filter(function (a) { return a[f.winner] && a[f.value]; }), dropped = rows.length - named.length, fw = d && d.tier === 'framework';
      var basis = !d ? 'Bidly has no similar awards for this tender yet.' : fw ? 'Single jobs of the same work in the same area. A framework\u2019s own value is a ceiling, so frameworks and term contracts are listed apart and never counted as similar.'
        : 'The same ' + N.plural(d.evidence.used_n, 'award') + ' the price band used: the same work' + (d.tier === 'range' || d.tier === 'median' ? ', place and size, as far as there were enough' : '') + '. Newest first.';
      pn.innerHTML = '<h3 class="s-h3">Who won similar jobs</h3><p class="small muted" id="wonbasis">' + esc(basis) + '</p>' +
        (named.length ? '<ul class="won" id="wonlist">' + named.slice(0, 8).map(function (a) {
          return '<li><a href="' + BS.href(a[f.url]) + '"' + (BS.isExt(a[f.url]) ? ' target="_blank" rel="noopener"' : '') + '><b>' + esc(a[f.winner]) + '</b><span>' + esc(a[f.title]) + '</span><span class="small muted">' +
            esc(BS.money(a[f.value]) + ' \u00b7 ' + a[f.buyer] + ' \u00b7 ' + BS.date(a[f.date])) + '</span></a></li>'; }).join('') + '</ul>'
          : '<p id="wonnone">No similar award in Bidly\u2019s data names both a winner and a value.</p>') +
        (named.length > 8 ? '<p class="small muted">The 8 newest of ' + named.length + '. The price band card lists them all.</p>' : '') +
        (dropped ? '<p class="small muted" id="wondropped">' + esc(N.plural(dropped, 'similar award') + (dropped === 1 ? ' is' : ' are') + ' not listed because the notice names no winner or gives no value.') + '</p>' : '') +
        '<p class="tiny muted">Counted from published award notices. Many contracts are never published.</p>';
    });
  }

})();
