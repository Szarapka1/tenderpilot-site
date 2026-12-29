/* Plan (More > Plan, #/plan; batch J): Free and Pro side by side, the member's own plan, and Upgrade / Manage billing.
   Stripe sends members back here (#/plan?checkout=done or ?checkout=cancelled). Everything about money comes from
   js/billing.js and config.json: the price (pro_price), Free's limits (free_limits) and whether Pro is on sale (payments).
   Honest by rule: what is not built yet says "Coming soon"; Pro is never shown because a button was tapped or the address
   says checkout=done, only when the member's own row says entitled. */
(function () {
  'use strict';
  var BS = window.BS, U = BS.ui, B = BS.billing, esc = BS.esc;
  var NEXT = encodeURIComponent('#/plan');

  /* Free and Pro, row by row: only what is built. Free's numbers come from config.json free_limits. */
  var Y = {}, N = {};
  function rows() {
    var L = B.limits();
    return [   // what Pro changes first, then what both have, then what is not built yet
      ['Price band and similar awards', 'What similar work was won for, who wins it and the likely incumbent; a price band where enough awards are alike (about 1 tender in 10 today)', N, Y],
      ['Past awards search', '', L.months ? 'Last ' + L.months + ' months' : Y, 'Whole record'],
      ['Estimator', '', 'Kept on this device', 'Saved to your account'],
      ['Save bid briefs', 'Kept with the tender in My bids', N, Y],
      ['Follow buyers', 'They show first in Buyers and on Intelligence', N, Y],
      ['Nudge\u2019s verdict on every tender', 'Bid, Maybe or Skip, and why, from the published notice and what you set', Y, Y],
      ['Search open tenders', 'Find work, every notice page and Can I bid?', Y, Y],
      ['My bids, reminders and Nudge', '', Y, Y],
    ].concat(BS.alertsOn() ? [['Alert emails', 'New tenders in your trades and area, daily or weekly', Y, Y]] : [], [
      ['Intelligence, companies and buyers', '', Y, Y],
      ['Labour rates and materials prices', '', Y, Y],
      ['Map of open work', '', Y, Y],
      ['Used equipment from earlyburd', '', Y, Y]
    ]);
  }
  /* Batch M2: what is planned but not built is not a row of the table (the table shows only what exists); it is named
     once, under it. */
  var SOON_LIST = ['Today\u2019s shortlist', 'Follow rivals', 'Re-tender radar (contracts coming up again)'];
  function cell(v) {
    if (v === Y) return '<td class="y">' + I('check') + '<span class="sr">Included</span></td>';
    if (v === N) return '<td class="n"><span aria-hidden="true">\u2014</span><span class="sr">Not included</span></td>';
    return '<td class="t">' + esc(v) + '</td>';
  }
  function compare() {
    var pt = B.priceLabel();
    return '<div class="card pcmpw"><table class="pcmp" id="compare"><caption class="sr">Free and Pro compared</caption><thead><tr><th scope="col">What you get</th><th scope="col">Free<span>No charge</span></th>' +
      '<th scope="col" class="pro">Pro<span>' + (pt ? esc(pt) : 'Price not set') + '</span></th></tr></thead><tbody>' +
      rows().map(function (r) { return '<tr><th scope="row">' + esc(r[0]) + (r[1] ? '<span>' + esc(r[1]) + '</span>' : '') + '</th>' + cell(r[2]) + cell(r[3]) + '</tr>'; }).join('') +
      '</tbody></table><p class="tiny muted" id="soonnote"><b>Coming soon</b> (not built yet, and not part of what Pro gives today): ' + esc(SOON_LIST.slice(0, -1).join(', ') + ' and ' + SOON_LIST[SOON_LIST.length - 1]) + '.</p></div>';
  }

  /* The member's plan, from their own row (B.cached), in words. */
  function stateHtml(q) {
    if (!U.signedIn()) return '<p id="pstat"><b>Sign in to see your plan.</b> Every account starts on Free.</p><div class="row2"><a class="btn y big" href="#/signup?next=' + NEXT + '">Sign up free</a><a class="btn big" href="#/signin?next=' + NEXT + '">Sign in</a></div>';
    var s = B.cached(), on = B.on(), end = s && s.current_period_end ? BS.date(String(s.current_period_end).slice(0, 10)) : '';
    var btn = function (id, label) { return on ? '<button type="button" class="btn line-y big block" id="' + id + '" data-manage>' + esc(label) + '</button>' : ''; };
    if (q.checkout === 'done' && !(s && s.entitled)) return '<p id="pstat" class="pwait"><span class="pspin" aria-hidden="true"></span>Payment received. Updating your plan\u2026</p>';
    if (!s) return B.failed ? '<p id="pstat">Bidly could not check your plan just now. Free works as usual. Try again later.</p>' : '<p id="pstat" class="pwait"><span class="pspin" aria-hidden="true"></span>Checking your plan\u2026</p>';
    if (s.entitled && s.status === 'past_due') return '<p id="pstat"><b>Pro plan.</b> Your last payment didn\u2019t go through. Pro features stay on while Stripe retries. Update your card to keep them.</p>' + btn('manage', 'Update card');
    if (s.entitled) return '<p id="pstat"><b>Pro plan</b>' + (end ? ' \u00b7 ' + (s.cancel_at_period_end ? 'ends on ' : 'renews on ') + esc(end) : '') + '</p>' + btn('manage', 'Manage billing');
    if (s.has_customer) return '<p id="pstat"><b>Free plan.</b> Your Pro plan has ended.</p>' + btn('manage', 'Manage billing (receipts)');
    return '<p id="pstat">' + (q.checkout === 'cancelled' ? 'No payment was taken. ' : '') + '<b>You are on Free.</b> Everything in the Free column is yours now.</p>';
  }
  /* Pro's button: "Not on sale yet" while payments are off; Upgrade when they are on; nothing for a Pro member. */
  function upHtml() {
    if (B.isPro()) return '';
    if (!B.on()) return '<button type="button" class="btn big block" id="upgrade" disabled aria-disabled="true">Not on sale yet</button><p class="small muted" id="upwhy">Pro is not on sale yet. Nothing is charged and no card is asked for.</p>';
    if (!U.signedIn()) return '<a class="btn y big block" id="upgrade" href="#/signin?next=' + NEXT + '">Sign in to upgrade</a>';
    return '<button type="button" class="btn y big block" id="upgrade">Upgrade to Pro</button><p class="small" id="upmsg" role="alert"></p>';
  }
  var SAY = {
    off: 'Pro is not on sale yet. Nothing was charged.',
    closed: 'Pro isn\u2019t open to this account yet. Nothing was charged.',
    signin: 'Please sign in again, then try once more. Nothing was charged.',
    already: 'You already have Pro.',
    nocustomer: 'There is no billing record for this account yet.',
    error: 'Stripe can\u2019t be reached right now. Nothing was charged. Try again in a minute.'
  };

  /* Batch N: why a UK service is priced in Canadian dollars: the operator is in Canada (config.json address, Terms). Only
     that: no exchange rate, no pounds figure and nothing about tax is known here, so nothing is said. Another currency
     says nothing. */
  function whyMoney() {
    var p = B.price();
    return p && p.currency === 'CAD' ? '<p class="small muted" id="whycad">Why Canadian dollars? Bidly is run from Canada by ' + esc(BS.OPERATOR) + ', so its price is set in Canadian dollars.</p>' : '';
  }
  BS.route('/plan', { title: 'Plan', tab: 'more', cls: 'plan', wide: true,
    view: function (ctx) {
      var pt = B.price(), on = B.on();
      return BS.back('/more', 'More') + BS.head('Plan', on ? '' : '<span class="tag outline" id="notsale">Not on sale yet</span>') +
        '<p class="lede body">Two plans. Free has no time limit: it is how to try Bidly, so Pro has no free trial.</p>' +
        '<section class="card planstate" id="planstate" aria-live="polite">' + stateHtml(ctx.query) + '</section>' +
        compare() +
        '<section class="card plan pro" id="pro-plan"><div class="row prow"><h2 class="grow">Pro</h2><p class="pprice" id="proprice">' + (pt ? '<b>' + esc(pt.currency + ' ' + pt.amount.toFixed(2)) + '</b> a ' + esc(pt.interval) + ', ' + esc(B.billedIn()) + (on ? '' : ', not on sale yet') : 'Price not set') + '</p></div>' +
        '<p class="small muted pplus">Everything in Free, plus similar awards behind each tender, a price band where there are enough of them (about 1 tender in 10 today), the whole award record, saved bid briefs and estimates, and following buyers.</p>' + whyMoney() + '<div id="upbox">' + upHtml() + '</div></section>' +
        '<section class="card notice">' + I('info') + '<div><b>Important to know</b><p>' + (on ? 'Payments are taken by Stripe, on Stripe\u2019s own pages. Bidly never sees your card number. ' : 'No payment details are taken anywhere in Bidly. ') +
        'We do not guarantee contract awards, bid success or any specific business outcome.</p></div></section>' +
        BS.infoRow('#/sources', 'Where the data comes from', '', { icon: 'doc' });
    },
    mount: function (el, ctx) {
      var q = ctx.query, box = el.querySelector('#planstate');
      function show() { if (!box.isConnected) return; box.innerHTML = stateHtml(q); var ub = el.querySelector('#upbox'); if (ub) { ub.innerHTML = upHtml(); wire(); } }
      /* Back from Stripe: read the plan every 2 s for up to 20 s; Pro shows only when the row says so. */
      if (U.signedIn()) {
        var tries = 0, poll = function () {
          B.refresh(true).then(function (s) {
            show();
            if (q.checkout === 'done' && !(s && s.entitled) && ++tries < 10 && box.isConnected) setTimeout(poll, 2000);
            else if (q.checkout === 'done' && !(s && s.entitled) && box.isConnected) { var p = box.querySelector('#pstat'); if (p) p.textContent = 'Your payment is still being confirmed. Look again in a minute: nothing more is needed from you.'; }
          });
        };
        if (q.checkout || !B.cached()) poll(); else B.refresh().then(show);
      }
      /* Upgrade and Manage billing: busy at once, a second tap ignored, ready again on return (pageshow) or after 15 s. */
      function busy(b, on, label) {
        if (on) { b.setAttribute('data-label', b.textContent); b.textContent = 'Opening Stripe\u2026'; b.setAttribute('aria-busy', 'true'); b.disabled = true; }
        else { b.textContent = b.getAttribute('data-label') || label; b.removeAttribute('aria-busy'); b.disabled = false; }
      }
      function tap(b, action) {
        if (b.getAttribute('aria-busy') === 'true') return;
        var msg = el.querySelector('#upmsg') || box, t = setTimeout(function () { busy(b, false); }, B.BUSY_MS);
        window.addEventListener('pageshow', function () { clearTimeout(t); busy(b, false); }, { once: true });
        busy(b, true);
        action().then(function (r) {
          if (r.state === 'away') return;   // on its way to Stripe
          clearTimeout(t); busy(b, false);
          if (msg !== box) msg.textContent = SAY[r.state] || SAY.error; else BS.toast(SAY[r.state] || SAY.error);
          if (r.state === 'already') B.refresh(true).then(show);
        });
      }
      function wire() {
        var up = el.querySelector('button#upgrade:not([disabled])');
        if (up) up.addEventListener('click', function () { tap(up, B.upgrade); });
      }
      el.addEventListener('click', function (e) { var m = e.target.closest('[data-manage]'); if (m) tap(m, B.manage); });
      wire();
    }
  });
})();
