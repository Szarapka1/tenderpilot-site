/* One tender (#/t/<id>): the published facts, Nudge says, Can I bid?, the four helpers (explain requirements, bid
   checklist, reminder, who won similar jobs), Save and the official notice. The bid brief is its own route (brief.js). */
(function () {
  'use strict';
  var BS = window.BS, N = BS.nudge, R = BS.reader, U = BS.ui, esc = BS.esc;
  var badge = U.badge, nmark = U.nmark, isSaved = U.isSaved, saveBtn = U.saveBtn, unlocked = U.unlocked, lockHtml = U.lockHtml, whereText = U.whereText, urgent = U.urgent, cap = U.cap;

  BS.route('/t/:id', { cls: 'tender', tab: 'find', title: 'Tender', view: function (ctx) {
    var t = BS.byId('tenders', ctx.params.id);
    if (!t) return '<a class="back" href="#/find">' + I('chevl') + '<span>Find work</span></a><div class="empty"><b>This tender is not in Bidly\u2019s data any more.</b><br>It may have closed or been withdrawn.</div>';
    var open = unlocked(), c = N.canBid(t), rec = open ? BS.saved()[t.id] : null, rem = open ? N.reminders()[t.id] : null;
    var html = '<a class="back" href="#/find" data-back>' + I('chevl') + '<span>Back</span></a>' +
      '<div class="sc-top">' + (BS.isNew(t) ? '<span class="tag new">NEW</span>' : '') + (BS.ex ? '<span class="tag grey">Example</span>' : '') + '</div>' +
      '<h1 class="t-title">' + esc(t.title) + '</h1><p class="muted">' + esc(t.buyer || 'Buyer not published') + '</p>' +
      '<dl class="facts big"><div><dt>Where</dt><dd>' + esc(whereText(t)) + '</dd></div><div><dt>Value</dt><dd>' + esc(t.value ? BS.money(t.value) : 'Not published') + '</dd></div><div><dt>Closes</dt><dd' + (urgent(t) ? ' class="urgent"' : '') + '>' + esc(t.deadline ? BS.dateTime(t.deadline) : 'Not published') + '</dd></div></dl>';
    // Nudge card
    html += '<section class="ncard" aria-labelledby="nsay"><div class="bhead">' + nmark() + '<h2 id="nsay">Nudge says</h2></div><p class="nline" id="nsummary">' + esc(N.summary(t)) + '</p>' +
      '<h3 class="s-h3">Can I bid?</h3>' + (open ? '<div id="canbid">' + badge(c.state, true) + '<ul class="crows">' + c.rows.map(function (r) {
        return '<li class="' + r.s + '"><span class="ci">' + I(r.s === 'ok' ? 'check' : r.s === 'no' ? 'x' : 'info') + '</span><span><b>' + esc(r.k) + ':</b> ' + esc(r.why) + '</span></li>'; }).join('') + '</ul>' +
      '<p class="small muted">' + esc(c.compared) + '</p><p class="small muted" id="unknown">' + esc(c.unknownText) + '</p></div>' +
      '<p class="next" id="nextstep"><b>Next step:</b> ' + esc(N.nextStep(t, c, rec)) + '</p>' : lockHtml('canbid')) + '</section>';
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
      '<section class="panel" id="p-won" hidden><p class="small muted">Loading published awards\u2026</p></section>';
    html += '<div class="row2 tacts">' + saveBtn(t, true) + (t.url ? '<a class="btn big" href="' + BS.href(t.url) + '" target="_blank" rel="noopener">' + I('ext') + 'Official notice</a>' : '') + '</div>' +
      '<div class="mlist tmore"><a class="mrow" href="' + U.tlink(t) + '/brief" id="tobrief"><span class="pi">' + I('coins') + '</span><span class="pt"><b>Bid brief</b><span>Guide price from past awards, and Bidly\u2019s read</span></span>' + I('chev', 'chev') + '</a>' +
      '<a class="mrow" href="#/costs/estimate?t=' + encodeURIComponent(t.id) + '" id="toestimate"><span class="pi">' + I('calc') + '</span><span class="pt"><b>Price it up</b><span>Start an estimate for this job</span></span>' + I('chev', 'chev') + '</a></div>';
    return html;
  }, mount: function (el, ctx) {
    var t = BS.byId('tenders', ctx.params.id); if (!t) return;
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
  function explainPanel(t) {
    var x = N.explain(t);
    return '<h3 class="s-h3">What the notice asks for</h3><dl class="exp">' + x.items.map(function (i) { return '<div><dt>' + esc(i.k) + '</dt><dd>' + esc(i.text) + '</dd></div>'; }).join('') + '</dl>' +
      (x.missing ? '<p class="warnline" id="notext">' + esc(x.missing) + '</p>' : x.flags.length ? '<h4 class="s-h4">Mentioned in the notice text</h4><ul class="flags">' + x.flags.map(function (f) { return '<li><b>' + esc(cap(f.what)) + '.</b> <q>' + esc(f.quote) + '</q></li>'; }).join('') + '</ul>' : '<p class="small">The notice text names no certificates, insurance or questionnaires. The tender pack may still ask for them.</p>') +
      '<p class="small muted">' + esc(x.never) + '</p><div class="aibox" aria-live="polite"></div>';
  }
  function checkPanel(t) {
    var items = N.checklist(t), done = (BS.get('checks', {}) || {})[t.id] || [];
    return '<h3 class="s-h3">Bid checklist</h3><p class="small muted" id="checkn">' + done.filter(function (d) { return items.some(function (i) { return i.id === d; }); }).length + ' of ' + items.length + ' done</p><ul class="checklist">' + items.map(function (i) {
      return '<li><label><input type="checkbox" data-check="' + i.id + '"' + (done.indexOf(i.id) >= 0 ? ' checked' : '') + '><span>' + esc(i.text) + (i.link ? ' <a class="link y" href="' + BS.href(i.link) + '">' + esc(i.linkText) + '</a>' : '') + '</span></label></li>'; }).join('') + '</ul><p class="tiny muted">Ticks are kept on this phone.</p><div class="aibox" aria-live="polite"></div>';
  }
  function remindPanel(t) {
    if (!t.deadline) return '<p>No closing date is published, so I cannot set a reminder.</p>';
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
  function wonPanel(t, pn) {
    if (BS.ex) { pn.innerHTML = '<p class="small">Example mode has no award notices. Use real data to see who won similar jobs.</p>'; return; }
    BS.need(['awards']).then(function () {
      var named = (t.regions || []).filter(function (r) { return r !== 'UK-wide'; });
      var list = (BS.data.awards || []).filter(function (a) {
        if (a.overseas || !t.trades.length) return false;
        if (!(a.trades || []).some(function (x) { return t.trades.indexOf(x) >= 0; })) return false;
        return !named.length || named.some(function (r) { return BS.inRegion(a, r); });
      }).slice(0, 5);
      pn.innerHTML = '<h3 class="s-h3">Who won similar jobs</h3><p class="small muted">Published awards for ' + esc(N.list(t.trades.map(BS.shortTrade))) + (named.length ? ' in ' + esc(named.join(', ')) : '') + ', newest first.</p>' +
        (list.length ? '<ul class="won">' + list.map(function (a) { return '<li><a href="#/award/' + encodeURIComponent(a.id) + '"><b>' + esc(a.suppliers && a.suppliers[0] || 'Winner not named') + '</b><span>' + esc(a.title) + '</span><span class="small muted">' + esc(a.value ? (a.framework ? 'Ceiling ' : '') + BS.awardMoney(a, true) : 'Value not published') + ' \u00b7 ' + esc(BS.awardDate(a, true)) + '</span></a></li>'; }).join('') + '</ul>'
          : '<p>No published award for the same trade and region in Bidly\u2019s data.</p>') +
        '<p class="tiny muted">Counted from published award notices. Many contracts are never published.</p>';
    }).catch(function () { pn.innerHTML = '<p>The award notices could not load. Check your connection.</p>'; });
  }

})();
