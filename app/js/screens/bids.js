/* My bids: saved tenders, soonest deadline first, each with its next step, reminder and the status the visitor sets. */
(function () {
  'use strict';
  var BS = window.BS, N = BS.nudge, U = BS.ui, esc = BS.esc;
  var tlink = U.tlink, unlocked = U.unlocked, lockHtml = U.lockHtml, closes = U.closes, urgent = U.urgent;

  BS.route('/bids', { cls: 'mybids', tab: 'bids', title: 'My bids', needs: ['bid-cards'], view: function () {
    if (!unlocked()) return '<h1 class="s-h1">My bids</h1>' + lockHtml('bids', '#/bids');
    var s = BS.saved(), ids = Object.keys(s).filter(function (id) { return !s[id].archived; }), rem = N.reminders();
    var rows = ids.map(function (id) { return { id: id, t: BS.byId('tenders', id), m: s[id] }; }).sort(function (a, b) { return ((a.t && a.t.deadline) || '9999').localeCompare((b.t && b.t.deadline) || '9999'); });
    var html = '<h1 class="s-h1">My bids</h1>';
    if (!rows.length) return html + '<div class="empty"><b>Nothing saved yet.</b><br>Tap Save on any job and it shows here with its deadline and your next step.</div><a class="btn y big block more" href="#/find">Find work</a>';
    html += '<p class="count">' + N.plural(rows.length, 'saved tender') + ', soonest deadline first</p>';
    rows.forEach(function (x) {
      if (!x.t) { html += '<article class="scard plain"><h3>A tender no longer in Bidly\u2019s data</h3><p class="small muted">It has probably closed.</p><button class="btn" type="button" data-save-id="' + esc(x.id) + '">Remove</button></article>'; return; }
      var t = x.t, c = N.canBid(t), r = rem[t.id], v = U.verdict(t);
      html += '<article class="scard bid v-' + v.v + '" data-verdict="' + v.v + '"><div class="sc-top">' + U.vchip(v) + '<span class="vbasis tiny">' + esc(N.BASIS) + '</span></div><p class="vwhy">' + esc(v.why) + '</p><h3><a href="' + tlink(t) + '">' + esc(t.title) + '</a></h3>' +
        '<p class="deadline' + (urgent(t) ? ' urgent' : '') + '">' + I('clock', 'ico-s') + ' ' + esc(t.deadline ? (BS.isOpen(t) ? 'Closes ' : '') + closes(t) : BS.NO_CLOSING) + '</p>' +
        '<p class="next"><b>Next step:</b> ' + esc(N.nextStep(t, c, x.m)) + '</p>' +
        (r ? '<p class="small muted">' + I('bell', 'ico-s') + ' Reminder on ' + esc(BS.date(N.remindAt(t, r.days), true)) + '</p>' : '') +
        '<label class="fsel"><span>Where I am with it</span><select data-status="' + esc(t.id) + '">' + BS.options(BS.BID_STATUS, x.m.status || '') + '</select></label>' +
        '<div class="sc-act"><a class="btn y" href="' + tlink(t) + '">Open</a><button class="btn" type="button" data-save-id="' + esc(t.id) + '" aria-pressed="true">Remove</button></div></article>';
    });
    html += '<button type="button" class="btn line-y big block more" id="csv">' + I('download') + '<span>Download my bids (CSV)</span></button>';
    return html;
  }, mount: function (el) {
    if (!unlocked()) return;
    var csv = el.querySelector('#csv');
    if (csv) csv.addEventListener('click', function () {
      var s = BS.saved(), rows = [['Tender', 'Buyer', 'Closes', 'Value', 'Where I am with it', 'Official notice']];
      Object.keys(s).filter(function (id) { return !s[id].archived; }).forEach(function (id) {
        var t = BS.byId('tenders', id);
        rows.push(t ? [t.title, t.buyer, t.deadline ? BS.dateTime(t.deadline) : 'Not published', t.value ? BS.money(t.value) : 'Not published', BS.statusName(s[id].status), t.url] : [id, '', '', '', BS.statusName(s[id].status), '']);
      });
      BS.download('bidly-my-bids.csv', BS.csv(rows));
    });
    el.addEventListener('change', function (e) {
      var sel = e.target.closest('select[data-status]'); if (!sel) return;
      var s = BS.saved(), id = sel.getAttribute('data-status'); if (!s[id]) return;
      s[id].status = sel.value; BS.set('saved', s); BS.toast('Saved: ' + BS.statusName(sel.value)); BS.redraw();
    });
  } });
})();
