/* Bidly's two plans, Free and Pro (batch J): BS.billing. The only file that talks to the billing functions.
   - Settings, all in config.json: "payments" (off | test | live; anything else is off), "pro_price" (the ONE place the Pro
     price lives: { amount, currency, interval }) and "free_limits" (award_history_months). Batch M: Nudge's verdict (Bid,
     Maybe or Skip, and why) is free on every tender for everyone; Pro adds the deeper layer (the price band, the awards
     behind it, who wins this kind of work, the likely incumbent, saved briefs, following buyers). There is no monthly
     allowance any more: free_limits.bid_suggestions_per_month is read by nothing (it goes from config.json with the next
     change to that file).
   - The plan comes from the member's own subscriptions row, read with the bidly_my_billing() call (own row only). Pro is
     shown only when that says entitled: never because a button was tapped or the address says checkout=done.
   - Gating here is soft: it is done in the browser, so it only decides what is shown. Every figure behind a Pro feature
     is in the public data files today; data that must stay paid has to be served by a function that checks the row.
   - Upgrade calls create-checkout only while payments is test or live; with it off the button says "Not on sale yet" and
     nothing is called. Stripe's pages are full-page visits, only to https://checkout.stripe.com/ or billing.stripe.com/. */
(function () {
  'use strict';
  var BS = window.BS, esc = BS.esc;
  var B = BS.billing = {};
  B.PLAN = 'pro';             // the plan key create-checkout knows (the functions' price list uses the same key)
  B.MAX_AGE_MS = 60000;       // the plan read is used for a minute before it is read again
  B.BUSY_MS = 15000;          // an Upgrade or Manage tap that went nowhere is ready again after this

  function cfg() { return BS.config || {}; }
  /* off unless config.json says test or live */
  B.payments = function () { var p = String(cfg().payments || '').toLowerCase(); return p === 'test' || p === 'live' ? p : 'off'; };
  B.on = function () { return B.payments() !== 'off'; };
  /* config.json pro_price, or null when it is missing or not a real price */
  B.price = function () {
    var p = cfg().pro_price;
    if (!p || typeof p.amount !== 'number' || !(p.amount > 0) || !/^[A-Z]{3}$/.test(String(p.currency || '')) || !/^(month|year)$/.test(String(p.interval || ''))) return null;
    return { amount: p.amount, currency: p.currency, interval: p.interval };
  };
  /* "<currency> <amount> a <interval>", from config.json pro_price (the Terms quote it as it is) */
  B.priceText = function () { var p = B.price(); return p ? p.currency + ' ' + p.amount.toFixed(2) + ' a ' + p.interval : ''; };
  /* The price where Pro is offered (the Plan page, every Pro gate): while payments are off it says so in the same breath
     (the price, then ", not on sale yet"), so a price in Canadian dollars is never read as something on offer (batch M). */
  /* Batch M2: the currency in words beside the code, so a UK builder is not left to guess what "CAD" is. No price in
     another currency is shown: Bidly has no exchange rate source (a rate and its date would be needed first). */
  var MONEY_NAME = { CAD: 'Canadian dollars', GBP: 'pounds sterling', USD: 'US dollars', EUR: 'euros' };
  B.billedIn = function () { var p = B.price(); return p ? 'billed in ' + (MONEY_NAME[p.currency] || p.currency) : ''; };
  B.priceLabel = function () { var t = B.priceText(); return t ? t + ', ' + B.billedIn() + (B.on() ? '' : ', not on sale yet') : t; };
  function whole(n) { return typeof n === 'number' && n > 0 && Math.floor(n) === n ? n : null; }
  /* config.json free_limits. A missing limit is no limit (the gate is soft either way). */
  B.limits = function () { var l = cfg().free_limits || {}; return { months: whole(l.award_history_months) }; };

  // ── the member's plan ──
  function uid() { var s = BS.auth && BS.auth.signedIn() ? BS.auth.session() : null; return s && s.user ? s.user.id : ''; }
  function kept() { var k = BS.get('plan', null), u = uid(); return k && u && k.uid === u && k.s ? k : null; }
  /* The last plan read for whoever is signed in now (null signed out, or not read yet) */
  B.cached = function () { var k = kept(); return k ? k.s : null; };
  B.isPro = function () { var s = B.cached(); return !!(s && s.entitled === true); };
  /* Reads the plan again (at most once a minute for the same member unless forced; app.js asks on every screen). Resolves
     the plan, or null signed out; a failed read keeps the last one (B.failed). When Pro turns on or off, the screen is
     drawn again. */
  var tried = { uid: '', at: 0 };
  B.refresh = function (force) {
    var u = uid();
    if (!u) return Promise.resolve(null);
    var k = kept();
    if (!force && tried.uid === u && Date.now() - tried.at < B.MAX_AGE_MS) return Promise.resolve(k ? k.s : null);
    tried = { uid: u, at: Date.now() }; B.failed = false;
    var was = B.isPro();
    return BS.auth.rpc('bidly_my_billing', {}).then(function (s) {
      if (!s || typeof s !== 'object' || uid() !== u) return B.cached();
      BS.set('plan', { uid: u, at: Date.now(), s: { plan_key: s.plan_key || null, status: String(s.status || 'none'), entitled: s.entitled === true, current_period_end: s.current_period_end || null, cancel_at_period_end: s.cancel_at_period_end === true, has_customer: s.has_customer === true } });
      if (B.isPro() !== was && BS.redraw) BS.redraw();
      return B.cached();
    }, function () { B.failed = true; return B.cached(); });
  };

  // ── Upgrade and Manage billing ──
  B.go = function (url) { location.assign(url); };   // a full-page visit to Stripe (replaced in the tests)
  /* What a refusal from the functions means, in the words the Plan page uses */
  B.why = function (e) {
    var s = e && e.status, c = e && e.data && e.data.error;
    if (s === 401) return 'signin';
    if (s === 409 && c === 'already_subscribed') return 'already';
    if (s === 409 && c === 'no_customer') return 'nocustomer';
    if (s === 403 && c === 'not_available_for_this_account') return 'closed';
    if (s === 503 && /^(no_prices_yet|payments_off|payments_misconfigured)$/.test(String(c))) return 'off';
    return 'error';
  };
  function open(fn, body, host) {
    if (!B.on()) return Promise.resolve({ state: 'off' });
    if (!uid()) return Promise.resolve({ state: 'signin' });
    return BS.auth.fn(fn, body).then(function (d) {
      var u = d && d.url;
      if (typeof u === 'string' && u.indexOf(host) === 0) { B.go(u); return { state: 'away' }; }
      return { state: 'error' };
    }, function (e) { return { state: B.why(e) }; });
  }
  /* Only {"plan": "pro"} is sent: no price, address, customer or member id (the function refuses them). */
  B.upgrade = function () { return open('create-checkout', { plan: B.PLAN }, 'https://checkout.stripe.com/'); };
  B.manage = function () { return open('create-portal', {}, 'https://billing.stripe.com/'); };

  // ── Free's limits (on this device: soft) ──
  /* The awards a Free search covers: from this date on (null: the whole record). */
  B.awardSince = function () {
    var m = B.limits().months;
    if (B.isPro() || !m) return null;
    var d = new Date(BS.today() + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() - m);
    return d.toISOString().slice(0, 10);
  };

  // ── the Pro gate on a locked feature ──
  var GATES = {
    suggest: ['The price band and the awards behind it', function () { return 'Nudge\u2019s verdict above is free on every tender. Pro adds what similar work was won for, the awards behind it, who wins this kind of work and the likely incumbent.'; }],
    brief: ['Save bid briefs', function () { return 'Pro keeps the bid briefs you save with the tender in My bids, on every device you sign in on.'; }],
    follow: ['Follow buyers', function () { return 'Pro puts the buyers you follow first in Buyers and lists them on Intelligence.'; }],
    awards: ['The whole award record', function () { return 'Free searches awards from the last ' + B.limits().months + ' months. Pro searches every award notice Bidly holds.'; }]
  };
  B.isGate = function (why) { return GATES.hasOwnProperty(why); };
  /* The gate: what Pro adds here, its price (from config.json), and Upgrade, which opens the Plan page. */
  B.gateHtml = function (why, inSheet) {
    var g = GATES[why] || GATES.suggest, pt = B.priceLabel();
    return '<div class="lock progate" data-lockbox="' + esc(why) + '" data-progate="' + esc(why) + '"><span class="tag yellow">Part of Pro</span>' +
      '<h2 class="s-h3"' + (inSheet ? ' id="lockh"' : '') + '>' + esc(g[0]) + '</h2><p class="small">' + esc(g[1]()) + '</p>' +
      (pt ? '<p class="small muted gateprice">Pro: ' + esc(pt) + '.</p>' : '') +
      '<a class="btn y big block" href="#/plan" data-lock-go>' + (B.on() ? 'Upgrade' : 'See what Pro adds') + '</a></div>';
  };
})();
