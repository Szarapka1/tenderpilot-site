/* More: the visitor's account and settings, every Bidly tool (Intelligence, awards, companies, buyers, costs, estimator,
   map, used equipment), example mode, help and the legal pages. Settings (#/settings): who is signed in, sign out, delete. */
(function () {
  'use strict';
  var BS = window.BS, U = BS.ui, esc = BS.esc;
  var signedIn = U.signedIn, lockHtml = U.lockHtml;

  /* 28 Dec 2026: signing out clears the phone, and what is kept only there goes with it. */
  var SIGNOUT = 'Your account stays. This device is cleared, with its reminders, checklist ticks and (on Free) your estimate.';
  function signedOut(r) { return r && r.left ? 'Signed out. Your last change could not reach your account.' : 'Signed out'; }
  var TOOLS = [
    ['barchart', 'Intelligence', 'Who wins, who buys, typical prices', '#/intel'], ['trophy', 'Past awards', 'Published awards, with winners', '#/awards'],
    ['building', 'Companies', 'Firms that win public work', '#/companies'], ['bank', 'Buyers', 'Councils, NHS, schools and housing', '#/buyers'],
    ['people', 'Labour rates', 'Typical pay by trade', '#/costs/labour'], ['coins', 'Materials prices', 'Official price trends', '#/costs'],
    ['calc', 'Estimator', 'Price a job line by line', '#/costs/estimate'], ['map', 'Map', 'Open work by region', '#/find/map'],
    ['wrench', 'Used equipment', 'Search earlyburd\u2019s listings', '#/costs/used'], ['star', 'Plan', 'Free and Pro', '#/plan']
  ];
  BS.route('/more', { cls: 'menu', tab: 'more', title: 'More', view: function () {
    var inn = signedIn(), email = BS.auth && BS.auth.email ? BS.auth.email() : BS.get('email', '');
    var row = function (icon, label, sub, h, ext, id) { return '<a class="mrow" href="' + h + '"' + (id ? ' id="' + id + '"' : '') + (ext ? ' target="_blank" rel="noopener"' : '') + '><span class="pi">' + I(icon) + '</span><span class="pt"><b>' + esc(label) + '</b>' + (sub ? '<span>' + esc(sub) + '</span>' : '') + '</span>' + I('chev', 'chev') + '</a>'; };
    return '<h1 class="s-h1">More</h1>' +
      '<h2 class="s-h2">You</h2><div class="mlist">' +
      (inn ? row('user', 'Settings', email ? 'Signed in as ' + email : 'Signed in', '#/settings', false, 'tosettings') + row('gear', 'My trade, area and job size', BS.hasProfile() ? BS.profileLine() : 'Not set yet', '#/start?s=1') + (BS.alertsOn() ? row('mail', 'Alert emails', 'New tenders by email, daily or weekly', '#/settings?to=alerts', false, 'toalerts') : '') +
          '<button type="button" class="mrow" id="signout"><span class="pi">' + I('logout') + '</span><span class="pt"><b>Sign out</b><span>' + SIGNOUT + '</span></span></button>'
        : row('user', 'Sign up free', 'Save tenders, reminders and Nudge\u2019s picks', '#/signup', false, 'tosignup') + row('logout', 'Sign in', 'I already have an account', '#/signin', false, 'tosignin')) + '</div>' +
      '<h2 class="s-h2">Bidly tools</h2><div class="mlist" id="tools">' + TOOLS.map(function (x) { return row(x[0], x[1], x[2], x[3]); }).join('') + '</div>' +
      '<h2 class="s-h2">Used equipment</h2>' + BS.usedBonus() +
      '<div class="mlist">' + (BS.ex ? row('refresh', 'Back to real data', 'Leave the example', '?example=0#/') : row('layers', 'See an example', 'Pick a trade, then tap through made-up tenders', '?example=1#/start?s=1')) +
      row('help', 'Help', '', '#/help') + row('mail', 'Contact', '', '#/contact') + row('doc', 'Where the data comes from', '', '#/sources') +
      row('shield', 'Privacy Notice', '', '#/privacy') + row('doclines', 'Terms', '', '#/terms') + '</div>';
  }, mount: function (el) {
    var so = el.querySelector('#signout');
    if (so) so.addEventListener('click', function () { so.disabled = true; BS.auth.signOut().then(function (r) { BS.toast(signedOut(r)); BS.redraw(); }); });
  } });

  /* Batch E: what the member agreed to and when, the news emails choice (a tick they can take back at any
     time: CASL), and the contact address. */
  function agreement() {
    var c = BS.auth.consent && BS.auth.consent(), m = !!(c && c.marketing);
    return '<h2 class="s-h2">Your agreement and news emails</h2><div class="card legal" id="agreement">' +
      '<p class="small" style="margin-top:0" id="agreed">' + (c && c.at ? 'You agreed to the <a class="link y" href="#/terms">Terms</a> and <a class="link y" href="#/privacy">Privacy Notice</a> on ' + esc(BS.date(String(c.at).slice(0, 10))) + '.' : 'You have not agreed to the Terms and Privacy Notice yet.') + '</p>' +
      '<label class="cbig tick" for="ok-news"><input type="checkbox" id="ok-news"' + (m ? ' checked' : '') + (c ? '' : ' disabled') + '><span>Email me news about Bidly. I can stop it at any time.</span></label>' +
      '<p class="small muted">Bidly sends no news emails yet. ' + (BS.alertsOn() ? 'Tender alerts have their own switch above. ' : esc(BS.NO_ALERTS) + ' ') + 'Questions about your data: <a class="link y" href="mailto:' + esc(BS.contact()) + '">' + esc(BS.contact()) + '</a>.</p>' +
      // batch M2: how to get a copy of your data, said where the account is (the same promise as the Privacy Notice's)
      '<p class="small" style="margin-bottom:0" id="getdata"><b>A copy of your data:</b> there is no download button yet. Email <a class="link y" href="mailto:' + esc(BS.contact()) + '?subject=' + encodeURIComponent('A copy of my Bidly data') + '">' + esc(BS.contact()) + '</a> from this address and we answer within one month.</p></div>';
  }
  /* Alert emails (28 Dec 2026): off until the member ticks the box; once a day or once a week; saved at each tap. Shown only while
     config.json has alerts_enabled true (the sender sends only then). What is on is read from the account, never guessed. */
  function alertsCard() {
    if (!BS.alertsOn()) return '';
    var p = BS.prefs();
    return '<h2 class="s-h2" id="alertsh">Alert emails</h2><div class="card legal" id="alerts">' +
      '<label class="cbig tick" for="al-on"><input type="checkbox" id="al-on" disabled><span>Email me new open tenders in my trades and area.</span></label>' +
      '<div class="seg" role="group" aria-label="How often" id="al-freq" style="margin-top:12px"><button type="button" data-f="daily" aria-pressed="false" disabled>Once a day</button><button type="button" data-f="weekly" aria-pressed="false" disabled>Once a week, Mondays</button></div>' +
      '<p class="small" id="al-state" role="status">Reading your choice\u2026</p>' +
      '<p class="small" id="al-what">' + (p.trades.length ? 'What you get: ' + esc(BS.profileLine(Object.assign({}, p, { min: '', max: '' })).replace(/ \u00b7 Any size$/, '')) + '. Your job size is not used to leave any out. <a class="link y" href="#/start?s=1">Change</a>'
        : '<b>Pick your trade first:</b> no email is sent until you have. <a class="link y" href="#/start?s=1">Pick my trade and area</a>') + '</p>' +
      '<p class="small muted" style="margin-bottom:0">Free. Sent to ' + esc(BS.auth.email()) + ' by ' + esc(BS.operatorLine()) + ', usually in the afternoon (UK time) once the day\u2019s notices are in. At most one a day, and none when nothing is new. Every email has a link that stops them in one tap.</p></div>';
  }
  function mountAlerts(el, ctx) {
    var box = el.querySelector('#alerts'); if (!box) return;
    var on = box.querySelector('#al-on'), state = box.querySelector('#al-state'), fs = [].slice.call(box.querySelectorAll('[data-f]')), now = null;
    function show() {
      on.checked = now.on; on.disabled = false;
      fs.forEach(function (b) { b.disabled = false; b.setAttribute('aria-pressed', b.getAttribute('data-f') === now.frequency); });
      state.textContent = (!now.on ? 'Alert emails are off.' : 'Alert emails are on, ' + (now.frequency === 'daily' ? 'once a day' : 'once a week on Mondays') + '.') + (now.last_sent_on ? ' Last one: ' + BS.date(now.last_sent_on) + '.' : '');
    }
    function save(want, freq) {
      on.disabled = true; fs.forEach(function (b) { b.disabled = true; }); state.textContent = 'Saving\u2026';
      BS.auth.setAlerts(want, freq).then(function (r) { now = r; show(); BS.toast(r.on ? 'Saved: alert emails on' : 'Saved: alert emails off'); },
        function () { show(); state.textContent = 'That was not saved. ' + (now.on ? 'Alert emails are still on.' : 'Alert emails are still off.') + ' Try again.'; });
    }
    on.addEventListener('change', function () { save(on.checked, now.frequency); });
    fs.forEach(function (b) { b.addEventListener('click', function () { if (b.getAttribute('data-f') !== now.frequency) save(now.on, b.getAttribute('data-f')); }); });
    BS.auth.alerts().then(function (r) { now = r; show(); }, function () { state.textContent = 'Bidly could not read your choice just now. Nothing was changed. Try again later.'; });
    if (ctx && ctx.query.to === 'alerts') setTimeout(function () { var h = el.querySelector('#alertsh'); if (h) h.scrollIntoView(); }, 0);
  }
  /* Batch J: a Pro plan that Stripe would still charge (entitled, or past due) */
  function paying() { var s = BS.billing.cached(); return !!(s && (s.entitled || s.status === 'past_due')); }
  // ── Settings (More > Settings; batch C2, was "Account"): who is signed in, sign out, delete the account ──
  BS.route('/settings', { cls: 'settings', tab: 'more', title: 'Settings', view: function () {
    if (!signedIn()) return '<a class="back" href="#/more">' + I('chevl') + '<span>More</span></a><h1 class="s-h1">Settings</h1>' + lockHtml('settings', '#/settings');
    var email = BS.auth.email();
    return '<a class="back" href="#/more">' + I('chevl') + '<span>More</span></a><h1 class="s-h1">Settings</h1>' +
      '<div class="mlist"><div class="mrow static"><span class="pi">' + I('user') + '</span><span class="pt"><b>Signed in</b><span id="acc-email">' + esc(email) + '</span></span></div>' +
      '<a class="mrow" href="#/start?s=1"><span class="pi">' + I('gear') + '</span><span class="pt"><b>My trade, area and job size</b><span>' + esc(BS.hasProfile() ? BS.profileLine() : 'Not set yet') + '</span></span>' + I('chev', 'chev') + '</a>' +
      '<a class="mrow" href="#/plan" id="toplan"><span class="pi">' + I('star') + '</span><span class="pt"><b>Plan</b><span>' + (BS.billing.isPro() ? 'Pro' : 'Free') + '</span></span>' + I('chev', 'chev') + '</a>' +
      '<button type="button" class="mrow" id="signout"><span class="pi">' + I('logout') + '</span><span class="pt"><b>Sign out</b><span>' + SIGNOUT + '</span></span></button></div>' +
      '<p class="small muted" id="aiuse"></p>' + alertsCard() + agreement() +
      '<h2 class="s-h2">Delete my account</h2><p class="small">This deletes your Bidly account and everything kept in it (trades, saved bids, settings), and clears this phone. It cannot be undone.</p>' +
      (paying() ? '<p class="small" id="delpay"><b>Cancel your plan in <a class="link y" href="#/plan">Plan &gt; Manage billing</a> first,</b> so you are not charged again. Deleting the account does not cancel it.</p>' : '') +
      '<button type="button" class="btn big block danger" id="delacc">' + I('x') + '<span>Delete my account</span></button><p class="err" id="delerr" role="alert"></p>';
  }, mount: function (el, ctx) {
    if (!signedIn()) return;
    mountAlerts(el, ctx);
    el.querySelector('#signout').addEventListener('click', function () { this.disabled = true; BS.auth.signOut().then(function (r) { BS.toast(signedOut(r)); BS.go('/more'); }); });
    var nw = el.querySelector('#ok-news');
    if (nw) nw.addEventListener('change', function () { if (BS.auth.setMarketing(nw.checked)) BS.toast(nw.checked ? 'Saved: news emails on. Bidly sends none yet.' : 'Saved: no news emails.'); });
    if (BS.ai) BS.ai.status().then(function (st) {
      if (st !== 'on') return;
      var u = BS.ai.usageToday(), x = el.querySelector('#aiuse');
      if (x) x.textContent = 'Nudge\u2019s notes on this phone today: ' + u.sent + ' asked, ' + u.cached + ' from saved answers, ' + (u.busy + u.timeout) + ' busy.';
    });
    var armed = false, btn = el.querySelector('#delacc');
    btn.addEventListener('click', function () {
      if (!armed) { armed = true; btn.querySelector('span').textContent = 'Tap again to delete it for good'; btn.classList.add('armed'); return; }
      btn.disabled = true;
      BS.auth.deleteAccount().then(function () {
        Object.keys(localStorage).forEach(function (k) { if (k.indexOf('bs:') === 0) localStorage.removeItem(k); });
        if (BS.ai) BS.ai.clearCache();
        BS.toast('Your account is deleted'); BS.go('/welcome');
      }, function () { el.querySelector('#delerr').textContent = 'Could not delete the account just now. Nothing was removed. Try again.'; btn.disabled = false; armed = false; btn.querySelector('span').textContent = 'Delete my account'; btn.classList.remove('armed'); });
    });
  } });
})();
