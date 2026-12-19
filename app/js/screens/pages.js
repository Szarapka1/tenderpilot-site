/* Plans and pricing, Help, Privacy, Contact, Terms and Where the data comes from (all reached from More). */
(function () {
  'use strict';
  var BS = window.BS, esc = BS.esc;

  BS.route('/pricing', {
    title: 'Plans & billing', tab: 'more', cls: 'pricing', wide: true,
    view: function () {
      var li = function (on, a, b) { return '<li class="' + on + '">' + (on === 'soon' ? '<span class="clk">' + I('clock') + '</span>' : I('check')) + '<span><b>' + a + '</b>' + (b ? '<span class="sub">' + b + '</span>' : '') + '</span></li>'; };
      return BS.head('Plans & billing', '<span class="tag outline">Not on sale</span>') + '<p class="lede body">Free: everything you see in Bidly today. Paid plans are not on sale, and nothing is charged.</p>' +
        '<div class="plans"><section class="card plan"><h2>Free</h2><p class="small muted" style="margin:4px 0 8px">£0. What works today:</p><ul>' +
        li('ck-y', 'Find work', '(open UK public-sector tenders, with an eligibility check)') + li('ck-y', 'Bid briefs and guide prices', '(where enough published awards exist)') + li('ck-y', 'Intelligence', '(past awards, winners and buyers)') +
        li('ck-y', 'Costs', '(official materials indices, ONS employee pay, your own estimate)') + li('ck-y', 'My bids', '(track tenders and set your own status)') + li('soon', 'Email alerts — not available yet') + '</ul>' +
        '<a class="btn y block" href="#/signup">Create free account</a></section>' +
        '<section class="card plan pro off" id="pro-plan"><h2>Pro</h2><p class="small muted" style="margin:4px 0 8px">Not available yet. No price is set and there is no waiting list.</p><ul>' +
        li('soon', 'Tender questions — planned', '(typed questions about a tender)') + li('soon', 'Email alerts — planned') + '</ul>' +
        '<button class="btn block" type="button" id="pro" disabled aria-describedby="pro-why">Pro is not available yet</button><p class="tiny muted" id="pro-why" style="margin:6px 0 0">There is nothing to buy or join yet, so this button is switched off. Nothing is recorded and nothing is charged.</p></section></div>' +
        '<section class="card notice">' + I('info') + '<div><b>Important to know</b><p>No payment details are taken anywhere in Bidly. Features are provided on a best-efforts basis. We do not guarantee contract awards, bid success or any specific business outcome.</p></div></section>' +
        BS.infoRow('#/sources', 'Where the data comes from', '', { icon: 'doc' });
    }
  });

  function page(path, title, body, needs) { BS.route(path, { title: title, needs: needs || [], tab: 'more', cls: 'textpage', view: function () { return BS.back('/more', 'More') + '<h1>' + esc(title) + '</h1><div style="height:12px"></div>' + (typeof body === 'function' ? body() : body); } }); }
  var qa = function (q, a) { return '<details class="card qa"><summary><b>' + q + '</b></summary><p>' + a + '</p></details>'; };
  page('/help', 'Help', function () {
    return qa('Where do the tenders come from?', 'From the two official UK notice services, Find a Tender and Contracts Finder. Every tender and award links to its source notice.') +
      qa('Why does a value show as a dash?', 'The buyer did not publish it. We never fill in a figure the notice does not give.') +
      qa('What is the guide price range?', 'The middle half of past award values for similar work. It shows only when there are at least 8 past awards to draw on. It is a guide, not a quote.') +
      qa('Where are my saved tenders kept?', 'On this device, in this browser. When you sign in they are also kept in your account, so they follow you.') +
      qa('Does Bidly email me alerts?', 'Not yet. Bidly does not send alert emails from the app. Your matches show on Home and in Find work. If you joined the older email list, every email from it has a link to stop them at once.') +
      '<p class="center" style="margin-top:14px"><a class="btn" href="mailto:' + esc(BS.config.contact || '') + '?subject=Bidly%20help">' + I('mail') + 'Email support</a></p>';
  });
  page('/privacy', 'Privacy', '<section class="card"><ul class="dots"><li>Until you sign in, your trades, areas, saved tenders, rates and estimates are kept on this device only.</li><li>When you sign in (with Google or an email link), they are also kept in your Bidly account so they follow you to other devices. Only you can read them.</li><li>Your email address is used to sign you in. Bidly does not send alert emails from the app yet. Signing in with Google shares only your name and email address with us.</li><li>You can download or delete everything from Account at any time. Deleting your account removes it from our servers.</li><li>There are no advertising trackers.</li><li>You can stop the emails from any alert, and ask us to delete your address.</li></ul></section>');
  page('/contact', 'Contact', function () {
    var c = esc(BS.config.contact || '');
    return '<section class="card"><p style="margin-top:0">Questions, a wrong figure, or a tender we missed: tell us and a person will answer.</p><p><a class="btn y block" href="mailto:' + c + '?subject=Bidly">' + I('mail') + 'Email us</a></p><p class="small muted">To have your email address removed from our list, say so in the email and we will delete it.</p></section>';
  });
  page('/terms', 'Terms', '<section class="card"><ul class="dots"><li>Bidly shows public procurement notices and official statistics. Each links to its source, and the source is the authority.</li><li>Guide prices, comparisons and estimates are aids to your own judgment. They are not quotes or advice, and we do not guarantee a contract award or any business outcome.</li><li>Check the source notice and the tender pack before you bid. Deadlines and details can change after we read them.</li><li>Possible competitors are firms that won similar public work. It is not a statement that they will bid.</li><li>The free plan is free. Paid plans are not on sale yet and nothing is charged.</li><li>Public sector information is used under the Open Government Licence v3.0.</li></ul></section>');
  page('/sources', 'Source notice', function () {
    var m = BS.data.meta;
    return '<section class="card"><p style="margin-top:0">Tenders and awards are taken from the official UK public notice services. Each one links back to its own notice.</p><div class="list flat">' +
      m.sources.map(function (s) { return '<a href="' + esc(s[1]) + '" target="_blank" rel="noopener"><span class="grow"><b>' + esc(s[0]) + '</b></span>' + I('ext', 'chev') + '</a>'; }).join('') +
      '<a href="https://www.ons.gov.uk/" target="_blank" rel="noopener"><span class="grow"><b>Office for National Statistics</b><span class="sub">Construction output price indices, earnings by trade</span></span>' + I('ext', 'chev') + '</a>' +
      (BS.data.materials ? '<a href="' + esc(BS.data.materials.url) + '" target="_blank" rel="noopener"><span class="grow"><b>Department for Business and Trade</b><span class="sub">' + esc(BS.data.materials.release) + '</span></span>' + I('ext', 'chev') + '</a>' : '') + '</div>' +
      '<p class="small muted">' + esc(m.licence) + '</p><table class="kv2"><tr><th>Open UK tenders</th><td>' + BS.openTenders().length + '</td></tr><tr><th>Closed tender notices (not listed)</th><td>' + BS.data.tenders.filter(function (t) { return !BS.isOpen(t); }).length + '</td></tr><tr><th>Open tenders outside the UK</th><td>' + BS.data.tenders.filter(function (t) { return BS.isOpen(t) && t.overseas; }).length + '</td></tr><tr><th>Award notices</th><td>' + m.counts.awards.toLocaleString('en-GB') + '</td></tr><tr><th>Buyers</th><td>' + m.counts.buyers.toLocaleString('en-GB') + '</td></tr><tr><th>Suppliers</th><td>' + m.counts.suppliers.toLocaleString('en-GB') + '</td></tr><tr><th>Last updated</th><td>' + esc(BS.date(String(m.updated).slice(0, 10))) + '</td></tr></table>' +
      '<p class="small muted">Guide prices are guides, not quotes. Check the source notice before you bid.</p></section>';
  }, ['materials']);
})();
