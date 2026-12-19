/* Screens: more, pricing, account and preferences, help, privacy, terms, contact, sources. */
(function () {
  'use strict';
  var BS = window.BS, esc = BS.esc, EX = window.EX;
  function row(href, icon, title, sub, cls) { return '<a href="#' + href + '">' + I(icon, 'ico' + (cls ? ' ' + cls : '')) + '<span class="grow"><b>' + title + '</b><span class="sub">' + sub + '</span></span>' + I('chev', 'chev') + '</a>'; }
  function summary() { var p = BS.prefs(); return esc((p.trades.map(BS.shortTrade).join(', ') || 'All trades') + ' | ' + (p.areas[0] ? p.areas[0] + ' (UK)' : 'All of the UK')); }
  function logout() {
    if (BS.ex) { BS.toast('Example data: you are not signed in'); return; }
    var done = function () { ['email', 'signup'].forEach(function (k) { try { localStorage.removeItem('bs:' + k); } catch (e) { /* nothing kept */ } }); BS.toast('Signed out on this device'); BS.go('/welcome'); };
    (BS.auth ? BS.auth.signOut() : Promise.resolve()).then(done, done);
  }
  function signedIn() { return !!(BS.auth && BS.auth.signedIn()); }

  BS.route('/more', {
    title: 'All tools', tab: '', cls: 'more',
    view: function () {
      var ex = BS.ex, email = BS.get('email', ''), e = function (s) { return ex ? s + ' (examples)' : s; };
      return '<h1>All tools</h1><p class="lede">Everything in Bidly in one list, with your account and settings.</p>' +
        '<a class="card prow" href="#/account">' + I('usercircle', 'ico avatar') + '<span class="grow"><b>' + (ex || !email ? 'Trade member' : esc(email)) + '</b><span class="sub">' + (ex ? 'Scaffolding &amp; access | South East (UK)' : summary()) + '</span></span>' + I('chev', 'chev') + '</a>' +
        '<a class="inforow" href="#/costs/used" style="margin-bottom:10px">' + I('search') + '<span class="grow"><b>Find used equipment</b><span class="sub">Cut your costs: search used equipment. Opens EarlyBurd.</span></span>' + I('chev', 'chev') + '</a>' + '<div class="list mgroup">' + row('/alerts', 'bell', 'Tender alerts', ex ? 'Manage your tender notifications' : 'What counts as a match (emails not available yet)', 'y') + row('/bids', 'clipboard', 'My bids', 'Tenders you track, with the status you set', 'y') +
        row('/start', 'wrench', 'Your work profile', 'Trades, where you work and your usual job size', 'y') + '</div>' +
        '<div class="list mgroup">' + row('/intel', 'barchart', 'Intelligence', 'Who wins, who buys and what it was worth', 'y') + row('/awards', 'trophy', 'Award history', e('Review past awards'), 'y') + '</div>' +
        '<div class="list mgroup">' + row('/companies', 'building', 'Companies', e('Search and manage companies'), 'y') + row('/buyers', 'people', 'Buyers', 'View buyer profiles and typical requirements', 'y') + '</div>' +
        '<div class="list mgroup">' + row('/costs', 'bricks', 'Materials costs', ex ? 'Check indicative materials prices (examples)' : 'Check indicative materials price trends', 'y') + row('/costs/labour', 'hat', 'Labour rates', ex ? 'See indicative labour rates (examples)' : 'Median employee pay by trade (ONS), beside your own rates', 'y') + row('/costs/estimate', 'calc', 'Pricing', 'Build and save pricing calculations', 'y') + '</div>' +
        '<div class="list mgroup">' + row('/account', 'gear', 'Account &amp; preferences', 'Your details, trade, region and alert settings', 'y') + '</div>' +
        '<button type="button" class="btn block thin logoutb" id="out">' + I('logout') + '<span class="grow">Log out</span></button>';
    },
    mount: function (el) { el.querySelector('#out').addEventListener('click', logout); }
  });

  BS.route('/pricing', {
    title: 'Plans & billing', tab: '', cls: 'pricing', wide: true,
    view: function () {
      var li = function (on, a, b) { return '<li class="' + on + '">' + (on === 'soon' ? '<span class="clk">' + I('clock') + '</span>' : I('check')) + '<span><b>' + a + '</b>' + (b ? '<span class="sub">' + b + '</span>' : '') + '</span></li>'; };
      if (BS.ex) {
        return BS.head('Pricing', '<span class="tag">Example data</span>') + '<p class="lede body">Choose the plan that fits your tendering needs. Access scaffolding tenders, award insights, and cost intelligence for the UK trade industry.</p>' +
          '<div class="plans"><section class="card plan"><h2>Free</h2><button type="button" class="ppill" data-example="Example data: plans are not final">See plan pricing</button><ul>' +
          li('ck-y', 'Weekly matching alerts (email)') + li('ck-y', 'Tender previews (key details)') + li('ck-w', 'Browse example data and insights') + li('ck-w', 'Upgrade anytime to unlock full access') + '</ul>' +
          '<a class="btn y block" href="#/join">Get free alerts</a></section>' +
          '<section class="card plan pro"><span class="rec">Recommended</span><h2>Pro</h2><button type="button" class="ppill" data-example="Example data: plans are not final">See plan pricing</button><ul>' +
          li('ck-y', 'Full tender details', '(with documents where available)') + li('ck-y', 'Award history', '(past contract outcomes)') + li('ck-y', 'Bid briefs', '(key requirements, dates and considerations)') +
          li('ck-y', 'Cost intelligence', '(scaffolding cost insights and benchmarks)') + li('soon', 'Tender questions — planned', '(ask and track questions when available)') + '</ul>' +
          '<button class="btn y block" type="button" data-example="Example data: Pro is not on sale and nothing is charged">Choose Pro</button></section></div>' +
          '<section class="card notice">' + I('info') + '<div><b>Important to know</b><p>Access and features are provided on a best-efforts basis. We do not guarantee contract awards, bid success or any specific business outcome.</p></div></section>' +
          BS.infoRow('#/sources', 'Source notice', '', { icon: 'doc' });
      }
      return BS.head('Plans & billing', '<span class="tag outline">Not on sale</span>') + '<p class="lede body">Free: everything you see in Bidly today. Paid plans are not on sale, and nothing is charged.</p>' +
        '<div class="plans"><section class="card plan"><h2>Free</h2><p class="small muted" style="margin:4px 0 8px">£0. What works today:</p><ul>' +
        li('ck-y', 'Find work', '(open UK public-sector tenders, with an eligibility check)') + li('ck-y', 'Bid briefs and guide prices', '(where enough published awards exist)') + li('ck-y', 'Intelligence', '(past awards, winners and buyers)') +
        li('ck-y', 'Costs', '(official materials indices, ONS employee pay, your own estimate)') + li('ck-y', 'My bids', '(track tenders and set your own status)') + li('soon', 'Email alerts — not available yet') + '</ul>' +
        '<a class="btn y block" href="#/join">Create free account</a></section>' +
        '<section class="card plan pro off" id="pro-plan"><h2>Pro</h2><p class="small muted" style="margin:4px 0 8px">Not available yet. No price is set and there is no waiting list.</p><ul>' +
        li('soon', 'Tender questions — planned', '(typed questions about a tender)') + li('soon', 'Email alerts — planned') + '</ul>' +
        '<button class="btn block" type="button" id="pro" disabled aria-describedby="pro-why">Pro is not available yet</button><p class="tiny muted" id="pro-why" style="margin:6px 0 0">There is nothing to buy or join yet, so this button is switched off. Nothing is recorded and nothing is charged.</p></section></div>' +
        '<section class="card notice">' + I('info') + '<div><b>Important to know</b><p>No payment details are taken anywhere in Bidly. Features are provided on a best-efforts basis. We do not guarantee contract awards, bid success or any specific business outcome.</p></div></section>' +
        BS.infoRow('#/sources', 'Where the data comes from', '', { icon: 'doc' });
    }
  });

  BS.route('/account', {
    title: 'Account & preferences', tab: '', cls: 'account', wide: true,
    view: function () {
      var ex = BS.ex, X = EX.account, p = BS.prefs(), email = BS.get('email', ''), saved = Object.keys(BS.saved()).length, briefs = (BS.get('briefs', []) || []).length, n = ex ? { match: true, awards: false, product: true } : p.notify;
      /* No email of any kind is sent from the app yet, so in the real view the switches are off and say so. */
      var sw = function (k, label) { return ex ? '<label class="row swr"><span class="grow">' + label + '</span>' + BS.toggle('', n[k], ' data-n="' + k + '"') + '</label>'
        : '<label class="row swr off"><span class="grow">' + label + '<span class="sub na">Not available yet</span></span>' + BS.toggle('', false, ' data-n="' + k + '" disabled aria-describedby="n-why"') + '</label>'; };
      var r = function (href, icon, title, sub) { return '<a class="arow2" href="#' + href + '">' + I(icon) + '<span class="grow"><b>' + title + '</b><span class="sub">' + sub + '</span></span>' + I('chev', 'chev') + '</a>'; };
      var out = BS.head('Account & preferences', BS.dataTag()) + '<p class="lede">Manage your account, alerts, subscription and app settings.</p><div class="accgrid"><div class="acc">' +
        r('/join', 'user', 'Email', ex ? X.email : signedIn() ? esc(email) + ' · signed in' : email ? esc(email) + ' · not signed in here' : 'Not added yet. Sign in to keep your tenders on every device.') +
        r('/start', 'building', 'Company / Trades', ex ? esc(X.trades) : esc(p.trades.map(BS.tradeName).join(', ') || 'All trades')) +
        r('/start?s=2', 'pin', 'Areas', ex ? X.areas : esc(p.areas.join(', ') || 'All of the UK')) +
        '<div class="arow2 tall" id="notify"><a class="row plain" href="#/alerts">' + I('bell') + '<span class="grow"><b>Notification settings</b><span class="sub">' + (ex ? 'Choose what alerts you receive' : 'What counts as a match') + '</span></span>' + I('chev', 'chev') + '</a>' +
        '<div class="sws">' + sw('match', ex ? 'Matching tender alerts (weekly)' : 'Matching tender alerts') + sw('awards', 'Award alerts') + sw('product', 'Product &amp; feature updates') + (ex ? '' : '<p class="tiny muted" id="n-why" style="margin:4px 0 0">Bidly does not send any email from the app yet, so these are switched off. Matches show on Home.</p>') + '</div></div>' +
        r('/pricing', 'layers', 'Subscription', ex ? 'Pro • See plan pricing • Manage' : 'Free • Paid plans are not on sale') +
        r('/bids', 'bookmark', 'Saved data', ex ? 'Saved tenders, awards and briefs' : saved + ' saved tender' + (saved === 1 ? '' : 's') + ', ' + briefs + ' brief' + (briefs === 1 ? '' : 's')) +
        r('/help', 'help', 'Help', 'FAQs and app support') + r('/privacy', 'shield', 'Privacy', 'How we use your data') +
        '<button type="button" class="arow2" id="out">' + I('logout') + '<span class="grow"><b>Log out</b><span class="sub">Sign out of your Bidly account</span></span>' + I('chev', 'chev') + '</button></div>';
      if (!ex) out += '<section class="accside"><h2 class="sec">More options</h2><div class="list" style="margin-top:8px">' + row('/contact', 'mail', 'Contact', 'Get in touch with us') + row('/terms', 'doc', 'Terms', 'The terms for using Bidly') +
        '<button type="button" id="exp">' + I('download') + '<span class="grow"><b>Download my data</b><span class="sub">Everything Bidly keeps on this device, as one file</span></span></button><button type="button" id="wipe">' + I('trash') + '<span class="grow"><b>Delete my ' + (signedIn() ? 'account' : 'data') + '</b><span class="sub">' + (signedIn() ? 'Remove your account and everything kept for it, here and on our servers' : 'Remove everything Bidly keeps on this device') + '</span></span></button></div></section>';
      return out + '</div>';
    },
    mount: function (el, ctx) {
      if (ctx.query.n) setTimeout(function () { var n = el.querySelector('#notify'); if (n) n.scrollIntoView({ block: 'center' }); }, 0);
      el.querySelector('#out').addEventListener('click', logout);
      if (BS.ex) { el.addEventListener('change', function () { BS.toast('Example data: nothing is saved'); }); return; }
      var mine = function () { var o = {}; Object.keys(localStorage).forEach(function (k) { if (k.indexOf('bs:') === 0) o[k.slice(3)] = BS.get(k.slice(3), null); }); delete o.session; return o; };
      el.querySelector('#exp').addEventListener('click', function () { BS.download('bidly-my-data.json', JSON.stringify(mine(), null, 2), 'application/json'); BS.toast('Downloaded'); });
      var armed = false;
      el.querySelector('#wipe').addEventListener('click', function (e) {
        if (!armed) { armed = true; e.currentTarget.querySelector('.sub').textContent = 'Tap again to delete it all. This cannot be undone.'; return; }
        var wipe = function () { Object.keys(mine()).forEach(function (k) { localStorage.removeItem('bs:' + k); }); BS.toast('Deleted'); BS.go('/welcome'); };
        if (signedIn()) BS.auth.deleteAccount().then(wipe, function () { BS.toast('Could not delete the account just now. Nothing was removed.'); armed = false; }); else wipe();
      });
    }
  });

  function page(path, title, body, needs) { BS.route(path, { title: title, needs: needs || [], tab: '', cls: 'textpage', view: function () { return BS.back('/account', 'Account') + '<h1>' + esc(title) + '</h1><div style="height:12px"></div>' + (typeof body === 'function' ? body() : body); } }); }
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
      '<p class="small muted">Pages opened with ?example=1 show the design\u2019s example content, labelled as examples. Guide prices are guides, not quotes. Check the source notice before you bid.</p></section>';
  }, ['materials']);
})();
