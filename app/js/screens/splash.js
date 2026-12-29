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
  BS.route('/welcome', { cls: 'splash', bare: true, wide: true, splash: true, title: 'Win the work, not the paperwork', view: function () {
    var ready = BS.auth && BS.auth.ready(), inn = signedIn();
    var html = '<section class="sp-hero"><div class="sp-copy"><h1 class="sp-h1">Win the work, not the <span class="ul">paperwork.' + SWOOSH + '</span></h1>' +
      '<p class="sp-lead">Find construction contracts that fit your business, see who won similar jobs and know what the work is worth.</p>' +
      '<div class="sp-btns"><a class="btn y big" href="#/" id="findwork">' + I('search') + '<span>Find work</span></a>' +
      (inn ? '<a class="btn big" href="#/bids" id="getalerts">' + I('clipboard') + '<span>My bids</span></a>' : '<a class="btn big" href="#/signup?from=alerts" id="getalerts">' + I('user') + '<span>Sign up free</span></a>') + '</div>' +
      '<p class="small muted sp-note">Free to search. No card needed.</p>' + priceLine() + '</div>' +
      '<div class="sp-art">' + (window.ART ? ART.hero() : '') + '</div></section>';
    html += '<section class="sp-sec" aria-labelledby="benh"><h2 class="sp-h2" id="benh">What Bidly does for you</h2><div class="sp-bens">' + BENEFITS.map(function (x, i) {
      return '<div class="sp-ben' + (i === 1 ? '' : ' lt') + '"><span class="pi" aria-hidden="true">' + I(x[0]) + '</span><span class="pt"><b>' + x[1] + '</b><span>' + x[2] + '</span></span></div>'; }).join('') + '</div></section>';
    html += '<section class="sp-sec" aria-labelledby="steph"><h2 class="sp-h2" id="steph">How it works</h2><ol class="sp-steps">' + STEPS.map(function (x, i) {
      return '<li><span class="sp-num" aria-hidden="true">' + (i + 1) + '</span><span><b>' + x[0] + '</b><span class="small muted">' + x[1] + '</span></span></li>'; }).join('') + '</ol>' +
      '<p class="small sp-nudge" id="nudgeis">' + esc(BS.nudgeIs()) + '</p></section>';
    html += '<section class="sp-sec" aria-labelledby="realh"><h2 class="sp-h2" id="realh">Open tenders you could look at today</h2><p class="small muted">Real notices and real past awards, with their sources. Nothing here is made up.</p>' +
      '<div class="sp-ex" id="spex">' + [0, 1, 2].map(function () { return '<article class="sp-card wait">' + U.skeleton(7) + '</article>'; }).join('') + '</div>' +
      '<a class="btn line-y big block more" href="#/find?t=0&a=0">See all open tenders</a></section>';
    html += '<section class="sp-close"><h2 class="sp-h2">Built for UK builders and subcontractors.</h2>' +
      (inn ? '<a class="btn y big block" href="#/" id="tooverview">Go to my overview</a>'
        : (ready ? '<a class="btn y big block" href="#/signup?from=alerts" id="getstarted">Sign up free</a><button class="btn block big gbtn" type="button" data-google>' + GOOGLE_G + '<span>Continue with Google</span></button><p class="tiny muted legal">Before an account is made you are asked to tick that you agree to the <a class="link y" href="#/terms">Terms</a> and the <a class="link y" href="#/privacy">Privacy Notice</a>. We only email you what you ask for.</p>' : '') +
          '<p class="small muted" id="noalerts">' + esc(BS.alertsLine()) + ' With a free account, Nudge picks the new work that fits you on your overview every day.</p>' +
          (ready ? '<p class="center small">Already have an account? <a class="link y" href="#/signin" id="wsignin">Sign in</a></p>' : '')) +
      '<p class="center"><a class="link y" href="?example=1#/start?s=1" id="seeexample">See an example first</a></p></section>';
    html += '<footer class="sp-foot"><nav aria-label="Legal"><a class="link" href="#/privacy">Privacy</a><a class="link" href="#/terms">Terms</a><a class="link" href="#/help">Help</a></nav><p class="tiny muted" id="spsrc">Source-linked data from ' + esc(BS.sourceNames()) + '. Prices are guides, not quotes.</p></footer>';
    return html;
  }, mount: function (el) {
    if (BS.auth) BS.auth.rememberPlace('#/');
    el.addEventListener('click', function (e) { if (!BS.ex && e.target.closest('#findwork, #getalerts, #getstarted')) BS.set('seen', true); });
    var box = el.querySelector('#spex');
    if (BS.ex) { box.innerHTML = '<p class="small">Example mode shows no real tenders.</p>'; return; }
    U.whenSeen(box, function () { BS.need(['bid-cards']).then(function () { return pickExamples(BS.data['bid-cards']); }).then(function (picks) {
      if (!document.body.contains(box)) return;
      box.innerHTML = picks.length ? picks.map(function (x, i) { return U.richCard(x.t, { light: i % 2 === 0, id: 'ex-' + (i + 1) }); }).join('') : '<p class="small">No tender stands out today. See all open tenders below.</p>';
      U.fillComps(box);
    }).catch(function () { if (document.body.contains(box)) box.innerHTML = '<p class="small">The examples could not load just now.</p>'; }); }, U.IDLE_LOAD_MS);
  } });
})();
