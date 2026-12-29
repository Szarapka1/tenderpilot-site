/* The splash page (#/welcome): where a signed-out visitor lands. Real examples only: an open tender, a recent award
   and a small price trend, each from the data files and labelled with its source. */
(function () {
  'use strict';
  var BS = window.BS, N = BS.nudge, U = BS.ui, esc = BS.esc;
  var openList = U.openList, tlink = U.tlink, signedIn = U.signedIn, closes = U.closes, whereText = U.whereText, valueText = U.valueText, cardHead = U.cardHead;

  /* Real examples only: an open tender, a recent award and a small price trend, each from the data files and labelled with
     its source. When a file is missing or has nothing suitable, the card says so. */
  var SWOOSH = '<svg class="uline" viewBox="0 0 160 12" preserveAspectRatio="none" aria-hidden="true"><path d="M2 9.5C40 7.2 90 5.4 158 2.6" stroke="var(--accent)" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M14 10.6C60 8.6 104 7 150 5.4" stroke="var(--accent)" stroke-width="2" fill="none" stroke-linecap="round" opacity=".7"/></svg>';
  var BENEFITS = [['search', 'Find the right work', 'Public construction jobs matched to your trade, area and job size, with the reasons they fit.'],
    ['trophy', 'Understand the competition', 'See who won similar jobs, which buyers they won with and the contract values published.'],
    ['clipboard', 'Price and prepare your bid', 'What the work is worth from past awards, a bid checklist, reminders and an estimator.']];
  var STEPS = [['Tell us what work you do', 'Your trade, where you work and the size of job you go for. Three short steps, about a minute.'],
    ['Get matched', 'Nudge picks the open tenders that fit and says why, in plain words.'],
    ['Research and prepare your bid', 'See past winners and prices, then work through the bid checklist before the deadline.']];
  /* Of the candidates, the first three of different trades whose bid card names winners of the same work; then, if fewer
     than three, the next candidates. */
  function pickExamples(index) {
    var list = U.strong(index), trades = {}, first = [], rest = [];
    list.forEach(function (t) { var k = t.trades[0]; if (!trades[k]) { trades[k] = 1; first.push(t); } else rest.push(t); });
    var queue = first.concat(rest).slice(0, 14);
    return Promise.all(queue.map(function (t) { return U.cardFor(t).then(function (r) { return { t: t, rows: r.state === 'ok' ? U.similarWins(r.card) : [] }; }); })).then(function (all) {
      var two = all.filter(function (x) { return x.rows.length > 1; }), one = all.filter(function (x) { return x.rows.length === 1; });
      return two.concat(one).slice(0, 3);
    });
  }
  function srcName(url) { return N.portal({ url: url }) || 'the official'; }   // batch O: always followed by "notice" or "award notice"
  /* Batch M2: what Bidly costs, on the first page a visitor sees: free to use; Pro's price from config.json (and that it
     is not on sale while payments are off), with a link to the Plan page. */
  function priceLine() {
    var B = BS.billing, p = B.price();
    return '<p class="small sp-price" id="sppriceline">Free to use.' + (p ? ' Pro is planned at ' + esc(B.priceText()) + (B.on() ? '.' : '; it is not on sale yet.') : '') +
      ' <a class="link y" href="#/plan">See the plans</a>.</p>';
  }
  function startFree() { return signedIn() ? '' : '<a class="btn y big block more" href="#/signup?from=alerts">Start free, no card</a>'; }
  /* Live counts and a trade and area picker, before sign-up: counted with Find work's own filter, so its list matches. */
  function counted(trade, region) {
    return N.filter(U.all(), { trades: trade ? [trade] : [], regions: region ? [region] : [] }, { trades: [], areas: [] }).length;
  }
  function pickerHtml() {
    var meta = BS.data.meta || {};
    if (BS.ex || !U.all().length) return '';
    var open = counted(), soon = N.filter(U.all(), { trades: [], regions: [], days: 14 }, { trades: [], areas: [] }).length;
    return '<section class="sp-sec" aria-labelledby="pickh"><h2 class="sp-h2" id="pickh">How much work is there for you?</h2>' +
      '<p class="small" id="livecounts"><b>' + open + '</b> tenders open now, <b>' + soon + '</b> closing within 14 days' + (meta.updated ? ', counted ' + esc(BS.date(meta.updated, true)) : '') + '.</p>' +
      '<div class="sp-pick"><label><span class="small">Your trade</span><select id="ptrade">' + BS.tradeOptions('', 'All trades') + '</select></label>' +
      '<label><span class="small">Your area</span><select id="parea">' + BS.options(meta.regions || [], '', 'All of the UK') + '</select></label></div>' +
      '<p class="sp-pcount" id="pcount" aria-live="polite"><b>' + open + '</b> open tenders</p><a class="btn y big block" id="pgo" href="#/find?t=0&a=0">See them</a></section>';
  }
  function wirePicker(el) {
    var t = el.querySelector('#ptrade'), a = el.querySelector('#parea');
    if (!t || !a) return;
    var draw = function () {
      var n = counted(t.value, a.value);
      el.querySelector('#pcount').innerHTML = '<b>' + n + '</b> open ' + (n === 1 ? 'tender' : 'tenders');
      el.querySelector('#pgo').setAttribute('href', '#/find?t=0&a=0' + (t.value ? '&tr=' + encodeURIComponent(t.value) : '') + (a.value ? '&r=' + encodeURIComponent(a.value) : ''));
    };
    t.addEventListener('change', draw); a.addEventListener('change', draw);
  }
  function plansHtml() {
    var B = BS.billing, p = B.price(), m = B.limits().months;
    return '<section class="sp-sec" aria-labelledby="plansh"><h2 class="sp-h2" id="plansh">Free and Pro</h2><div class="sp-plans">' +
      '<div class="sp-card"><p class="sp-k">Free</p><p class="sp-amt"><b>\u00a30</b></p><ul class="small"><li>Bid, Maybe or Skip on every tender</li><li>Search, save, reminders and estimator</li><li>Past awards' + (m ? ' from the last ' + m + ' months' : '') + '</li></ul></div>' +
      (p ? '<div class="sp-card"><p class="sp-k">Pro' + (B.on() ? '' : ' (not on sale yet)') + '</p><p class="sp-amt"><b>' + esc(B.amountText()) + '</b> a ' + esc(p.interval) + '</p><ul class="small"><li>Price band where enough similar awards exist (about 1 tender in 10 today)</li><li>The whole award record and likely incumbent</li><li>Saved bid briefs and followed buyers</li></ul></div>' : '') +
      '</div><p class="small muted" id="spterms">No card is needed for Free. If Pro goes on sale it renews monthly and you can cancel at any time; it stays on to the end of the period you paid for. Any VAT will be shown in the price before you pay. <a class="link y" href="#/terms">Terms</a>.</p></section>';
  }
  function aboutHtml() {
    var meta = BS.data.meta || {};
    return '<section class="sp-sec" aria-labelledby="abouth"><h2 class="sp-h2" id="abouth">Where it comes from</h2>' +
      '<p class="small">Public notices from ' + esc(BS.sourceNames()) + (meta.updated ? ', last checked ' + esc(BS.date(meta.updated, true)) : '') + '.</p>' +
      '<p class="small" id="notcovered">Not covered: private work, subcontract offers from main contractors, and notices published only on a buyer\u2019s own site, Sell2Wales or eTendersNI.</p>' +
      '<p class="small" id="whoruns">' + esc(BS.operatorLine()) + ' Questions: <a class="link y" href="mailto:' + esc(BS.contact()) + '">' + esc(BS.contact()) + '</a></p></section>';
  }
  BS.route('/welcome', { cls: 'splash', bare: true, wide: true, splash: true, title: 'Win the work, not the paperwork', view: function () {
    var ready = BS.auth && BS.auth.ready(), inn = signedIn();
    var html = '<section class="sp-hero"><div class="sp-copy"><h1 class="sp-h1">Public building jobs for small trades. Know which to <span class="ul">bid.' + SWOOSH + '</span></h1>' +
      '<p class="sp-lead">Every open tender gets a plain Bid, Maybe or Skip, with the reason, its value, days left and who won similar work.</p>' +
      '<div class="sp-btns"><a class="btn y big" href="#/" id="findwork">' + I('search') + '<span>Find work</span></a>' +
      (inn ? '<a class="btn big" href="#/bids" id="getalerts">' + I('clipboard') + '<span>My bids</span></a>' : '<a class="btn big" href="#/signup?from=alerts" id="getalerts">' + I('user') + '<span>Start free, no card</span></a>') + '</div>' +
      priceLine() + '</div>' +
      '<div class="sp-art">' + (window.ART ? ART.hero() : '') + '</div></section>';
    html += '<section class="sp-sec" aria-labelledby="benh"><h2 class="sp-h2" id="benh">What Bidly does for you</h2><div class="sp-bens">' + BENEFITS.map(function (x, i) {
      return '<div class="sp-ben' + (i === 1 ? '' : ' lt') + '"><span class="pi" aria-hidden="true">' + I(x[0]) + '</span><span class="pt"><b>' + x[1] + '</b><span>' + x[2] + '</span></span></div>'; }).join('') + '</div></section>';
    html += '<section class="sp-sec" aria-labelledby="steph"><h2 class="sp-h2" id="steph">How it works</h2><ol class="sp-steps">' + STEPS.map(function (x, i) {
      return '<li><span class="sp-num" aria-hidden="true">' + (i + 1) + '</span><span><b>' + x[0] + '</b><span class="small muted">' + x[1] + '</span></span></li>'; }).join('') + '</ol>' +
      '<p class="small" id="howverdict">Bid, Maybe or Skip comes from plain rules on four facts: the trade, the place, the job size and the time left. Bid means all four fit what you set; Skip means one rules it out; Maybe means something needs checking.</p>' +
      '<p class="small sp-nudge" id="nudgeis">' + esc(BS.nudgeIs()) + '</p></section>';
    html += pickerHtml();
    html += '<section class="sp-sec" aria-labelledby="realh"><h2 class="sp-h2" id="realh">Open tenders you could look at today</h2><p class="small muted">Real notices and real past awards, with their sources. Nothing here is made up.</p>' +
      '<div class="sp-ex" id="spex">' + [0, 1, 2].map(function () { return '<article class="sp-card wait">' + U.skeleton(7) + '</article>'; }).join('') + '</div>' +
      '<a class="btn line-y big block more" href="#/find?t=0&a=0">See all open tenders</a>' + startFree() + '</section>';
    html += plansHtml() + aboutHtml();
    html += '<section class="sp-close"><h2 class="sp-h2">Built for UK builders and subcontractors.</h2>' +
      (inn ? '<a class="btn y big block" href="#/" id="tooverview">Go to my overview</a>'
        : (ready ? '<a class="btn y big block" href="#/signup?from=alerts" id="getstarted">Start free, no card</a><button class="btn block big gbtn" type="button" data-google>' + GOOGLE_G + '<span>Continue with Google</span></button><p class="tiny muted legal">Before an account is made you are asked to tick that you agree to the <a class="link y" href="#/terms">Terms</a> and the <a class="link y" href="#/privacy">Privacy Notice</a>. We only email you what you ask for.</p>' : '') +
          '<p class="small muted" id="noalerts">' + esc(BS.alertsLine()) + ' With a free account, Nudge picks the new work that fits you on your overview every day.</p>' +
          (ready ? '<p class="center small">Already have an account? <a class="link y" href="#/signin" id="wsignin">Sign in</a></p>' : '')) +
      '<p class="center"><a class="link y" href="?example=1#/start?s=1" id="seeexample">See an example first</a></p></section>';
    html += '<footer class="sp-foot"><nav aria-label="Legal"><a class="link" href="#/privacy">Privacy</a><a class="link" href="#/terms">Terms</a><a class="link" href="#/help">Help</a></nav><p class="tiny muted" id="spsrc">Source-linked data from ' + esc(BS.sourceNames()) + '. Prices are guides, not quotes.</p></footer>';
    return html;
  }, mount: function (el) {
    if (BS.auth) BS.auth.rememberPlace('#/');
    el.addEventListener('click', function (e) { if (!BS.ex && e.target.closest('#findwork, #getalerts, #getstarted')) BS.set('seen', true); });
    wirePicker(el);
    var box = el.querySelector('#spex');
    if (BS.ex) { box.innerHTML = '<p class="small">Example mode shows no real tenders.</p>'; return; }
    U.whenSeen(box, function () { BS.need(['bid-cards']).then(function () { return pickExamples(BS.data['bid-cards']); }).then(function (picks) {
      if (!document.body.contains(box)) return;
      box.innerHTML = picks.length ? picks.map(function (x, i) { return U.richCard(x.t, { light: i % 2 === 0, id: 'ex-' + (i + 1) }); }).join('') : '<p class="small">No tender stands out today. See all open tenders below.</p>';
      U.fillComps(box);
    }).catch(function () { if (document.body.contains(box)) box.innerHTML = '<p class="small">The examples could not load just now.</p>'; }); }, U.IDLE_LOAD_MS);
  } });
})();
