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
  function exampleTender() {
    var real = openList().filter(function (t) { var d = N.days(t); return t.source !== 'fixture' && !/^fixture:/i.test(t.id) && !/^Fixture:/i.test(t.title || '') && t.value && (t.regions || []).some(function (r) { return r !== 'UK-wide'; }) && (d == null || d >= 3); });
    return real.sort(function (a, b) { return (b.published || '').localeCompare(a.published || '') || (a.deadline || '9999').localeCompare(b.deadline || '9999'); })[0] || null;
  }
  function srcName(url) { return N.portal({ url: url }) || 'the official'; }   // batch O: always followed by "notice" or "award notice"
  /* Batch M2: what Bidly costs, on the first page a visitor sees: free to use; Pro's price from config.json (its currency
     in words, and that it is not on sale while payments are off), with a link to the Plan page. No price in pounds: Bidly
     has no exchange rate source. */
  function priceLine() {
    var B = BS.billing, p = B.price();
    return '<p class="small sp-price" id="sppriceline">Free to use.' + (p ? ' Pro is planned at ' + esc(B.priceText()) + ', ' + esc(B.billedIn()) + (B.on() ? '.' : '; it is not on sale yet.') : '') +
      ' <a class="link y" href="#/plan">See the plans</a>.</p>' +
      (p && p.currency === 'CAD' ? '<p class="tiny muted" id="spwhycad">Bidly is run from Canada, so its price is in Canadian dollars. It shows no figure in pounds: that would need an exchange rate, and Bidly has no source for one.</p>' : '');   // batch O
  }
  BS.route('/welcome', { cls: 'splash', bare: true, wide: true, splash: true, title: 'Win the work, not the paperwork', view: function () {
    var ready = BS.auth && BS.auth.ready(), inn = signedIn(), t = BS.ex ? null : exampleTender();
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
    html += '<section class="sp-sec" aria-labelledby="realh"><h2 class="sp-h2" id="realh">Real examples from Bidly\u2019s data</h2><p class="small muted">Taken from published notices today. Nothing here is made up.</p><div class="sp-ex">';
    html += '<article class="sp-card lt" id="ex-tender"><p class="sp-k">An open tender</p>' + (t ? '<h3><a href="' + tlink(t) + '">' + esc(cardHead(t).name) + '</a></h3><p class="small">' + esc(t.buyer || 'Buyer not published') + '</p>' +
      '<dl class="facts"><div><dt>Where</dt><dd>' + esc(whereText(t)) + '</dd></div><div><dt>Value</dt><dd>' + esc(valueText(t)) + '</dd></div><div><dt>Closes</dt><dd>' + esc(closes(t)) + '</dd></div></dl>' +
      '<p class="tiny muted sp-src">Source: ' + esc(srcName(t.url)) + ' notice' + (t.published ? ', published ' + esc(BS.date(t.published, true)) : '') + '. Value is the buyer\u2019s estimate.</p>'
      : '<p class="small">' + (BS.ex ? 'Example mode shows no real tenders.' : 'No open tender with a published value is in Bidly\u2019s data just now.') + '</p>') + '</article>';
    // "wait": the two award cards keep about their filled-in height while they load, so nothing below them (the sign-up
    // and Google buttons) jumps down when they fill in (batch C2: a tap aimed at Google landed on what moved in)
    html += '<article class="sp-card wait" id="ex-award"><p class="sp-k">A recent award</p>' + U.skeleton(5) + '</article>';
    html += '<article class="sp-card lt wait" id="ex-price"><p class="sp-k">What the work is worth</p>' + U.skeleton(5) + '</article></div></section>';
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
    var aw = el.querySelector('#ex-award'), pr = el.querySelector('#ex-price');
    var put = function (box, html) { var k = box.querySelector('.sp-k'); box.innerHTML = k.outerHTML + html; box.classList.remove('wait'); };
    U.whenSeen(aw, function () { BS.need(['awards-summary']).then(function () {   // the award tiles' small file: on screen, or ~2 s after opening
      if (!document.body.contains(aw)) return;
      var w = N.recentWins(BS.data['awards-summary'] || [], null, 1), a = w.list[0];
      put(aw, a ? '<h3><a href="#/award/' + encodeURIComponent(a.id) + '">' + esc(N.clip(a.title || 'Award', 70)) + '</a></h3><p class="sp-win">Won by <b>' + esc(a.suppliers[0]) + '</b></p>' +
        '<dl class="facts two"><div><dt>Value</dt><dd>' + esc(a.value ? BS.awardMoney(a, true) : 'Not published') + '</dd></div><div><dt>Awarded</dt><dd>' + esc(BS.date(N.awardDay(a), true)) + '</dd></div><div><dt>Buyer</dt><dd>' + esc(a.buyer || 'Not named') + '</dd></div></dl>' +
        '<p class="tiny muted sp-src">Source: ' + esc(srcName(a.url)) + ' award notice.</p>' : '<p class="small">No published award with a named winner is in Bidly\u2019s data just now.</p>');
      put(pr, BS.priceHtml(N.priceScope(BS.data['awards-summary'] || [], null), true));
    }).catch(function () {
      if (!document.body.contains(aw)) return;
      put(aw, '<p class="small">The award notices could not load just now.</p>'); put(pr, '<p class="small">The award notices could not load just now.</p>');
    }); }, U.IDLE_LOAD_MS);
  } });
})();
