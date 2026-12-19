/* Screens: more, pricing, account and preferences, help, privacy, sources. */
(function () {
  'use strict';
  var BS = window.BS, esc = BS.esc;
  function row(href, icon, title, sub, yellow) { return '<a href="#' + href + '">' + I(icon, 'ico' + (yellow ? ' y' : '')) + '<span class="grow"><b>' + title + '</b><span class="sub">' + sub + '</span></span>' + I('chev', 'chev') + '</a>'; }
  function summary() { var p = BS.prefs(); return esc((p.trades.map(BS.shortTrade).join(', ') || 'All trades') + '  |  ' + (p.areas[0] || 'All of the UK')); }
  function logout() {
    var done = function () { ['email', 'signup'].forEach(function (k) { try { localStorage.removeItem('bs:' + k); } catch (e) { /* nothing kept */ } }); BS.toast('Signed out on this device'); BS.go('/welcome'); };
    (BS.auth ? BS.auth.signOut() : Promise.resolve()).then(done, done);
  }
  function signedIn() { return !!(BS.auth && BS.auth.signedIn()); }

  BS.route('/more', {
    title: 'More', tab: 'more',
    view: function () {
      var email = BS.get('email', '');
      return BS.head('More') + '<p class="lede">Tools, data and account settings for your work on Bidly.</p>' +
        '<div class="list"><a href="#/account">' + I('user', 'ico avatar') + '<span class="grow"><b>' + (email ? esc(email) : 'Trade member') + '</b><span class="sub">' + summary() + '</span></span>' + I('chev', 'chev') + '</a></div>' +
        '<div class="list" style="margin-top:12px">' + row('/alerts', 'bell', 'Tender alerts', 'Manage your tender notifications', 1) + row('/saved', 'bookmark', 'Saved tenders', 'View and organise your saved opportunities', 1) +
        row('/saved?v=all', 'doc', 'Bid briefs', 'Open the brief for any tender you saved', 1) + row('/awards', 'trophy', 'Award history', 'Review past awards', 1) + '</div>' +
        '<div class="list" style="margin-top:12px">' + row('/companies', 'building', 'Companies', 'Search firms that won public contracts', 1) + row('/buyers', 'people', 'Buyers', 'View buyer profiles and what they award', 1) + '</div>' +
        '<div class="list" style="margin-top:12px">' + row('/costs', 'layers', 'Materials costs', 'Check official construction cost indices', 1) + row('/costs/labour', 'hat', 'Labour rates', 'Keep and compare your trade rates', 1) + row('/costs/estimate', 'calc', 'Pricing', 'Build and save pricing calculations', 1) + '</div>' +
        '<div class="list" style="margin-top:12px">' + row('/account', 'gear', 'Account &amp; preferences', 'Your details, trade, region and alert settings', 1) + row('/pricing', 'coins', 'Plans', 'Free and Pro', 1) + '</div>' +
        '<div class="list" style="margin-top:12px"><button type="button" id="out">' + I('logout') + '<span class="grow"><b>Log out</b></span></button></div>';
    },
    mount: function (el) { el.querySelector('#out').addEventListener('click', logout); }
  });

  BS.route('/pricing', {
    title: 'Pricing', tab: 'more', tabs: function () { return BS.topTabs([['/', 'Home'], ['/tenders', 'Tenders'], ['/awards', 'Awards'], ['/costs', 'Costs'], ['/pricing', 'Pricing']], '/pricing'); },
    view: function () {
      var asked = BS.get('pro', false);
      var li = function (on, a, b) { return '<li class="' + (on ? 'on' : '') + '">' + I(on === 'soon' ? 'clock' : 'check') + '<span><b>' + a + '</b>' + (b ? '<span class="small" style="display:block">' + b + '</span>' : '') + '</span></li>'; };
      return BS.head('Pricing', BS.liveTag()) + '<p class="lede">Choose the plan that fits your tendering needs. Access tenders, award insights and cost intelligence for the UK trade industry.</p>' +
        '<div class="plans"><section class="card plan"><h2>Free</h2><span class="tag grey">£0</span><ul>' + li(1, 'Weekly matching alerts (email)') + li(1, 'Tender search, filters and map') + li(1, 'Award history, companies and buyers') + li(1, 'Cost indices and your own estimate') + '</ul>' +
        '<a class="btn y block" href="#/join">Get free alerts</a></section>' +
        '<section class="card plan hl"><span class="rec">Recommended</span><h2>Pro</h2><span class="tag grey">Price to be set</span><ul>' + li(1, 'Daily alerts', '(as tenders are published)') + li(1, 'Bid briefs on every tender', '(similar wins, who may bid, what to prepare)') + li(1, 'Followed buyers by email') + li('soon', 'Tender questions — planned', '(answers from the tender documents)') + '</ul>' +
        '<button class="btn y block" id="pro">' + (asked ? 'On the Pro list' : 'Choose Pro') + '</button></section></div>' +
        '<section class="card row top-align" style="margin-top:12px">' + I('info') + '<div><h3>Important to know</h3><p class="small" style="margin:0">Pro is not on sale yet and nothing is charged. Choosing it puts you on the list to hear first. Access and features are provided on a best-efforts basis. We do not guarantee contract awards, bid success or any specific business outcome.</p></div></section>' +
        '<div style="margin-top:10px">' + BS.sourceRow('Source notice') + '</div>';
    },
    mount: function (el) {
      el.querySelector('#pro').addEventListener('click', function () {
        BS.set('pro', true);
        if (!BS.get('email', '')) { BS.toast('Add your email so we can tell you'); BS.go('/join'); return; }
        BS.toast('You are on the Pro list'); BS.redraw(true);
      });
    }
  });

  BS.route('/account', {
    title: 'Account & preferences', tab: 'more',
    view: function () {
      var p = BS.prefs(), email = BS.get('email', ''), saved = Object.keys(BS.saved()).length, n = p.notify;
      var sw = function (k, label) { return '<label class="row sw"><span class="grow">' + label + '</span><span class="switch"><input type="checkbox" data-n="' + k + '"' + (n[k] ? ' checked' : '') + '><i></i></span></label>'; };
      return BS.head('Account & preferences', BS.liveTag()) + '<p class="lede">Manage your account, alerts, subscription and app settings.</p>' +
        '<div class="stack"><div class="list">' + row('/join', 'user', 'Email', signedIn() ? esc(email) + ' \u00b7 signed in, saved to your account' : email ? esc(email) + ' \u00b7 not signed in on this device' : 'Not added yet. Sign in to keep your tenders on every device.') + '</div>' +
        '<div class="list">' + row('/alerts', 'building', 'Company / Trades', esc(p.trades.map(BS.tradeName).join(', ') || 'All trades')) + '</div>' +
        '<div class="list">' + row('/alerts', 'pin', 'Areas', esc(p.areas.join(', ') || 'All of the UK')) + '</div>' +
        '<section class="card"><a class="row plain" href="#/alerts">' + I('bell') + '<span class="grow"><b class="lt">Notification settings</b><span class="small" style="display:block">Choose what alerts you receive</span></span>' + I('chev', 'chev') + '</a>' +
        '<div class="sws">' + sw('match', 'Matching tender alerts (' + p.frequency + ')') + sw('awards', 'Award alerts') + sw('product', 'Product &amp; feature updates') + '</div></section>' +
        '<div class="list">' + row('/pricing', 'layers', 'Subscription', (BS.get('pro', false) ? 'Free · on the Pro list' : 'Free') + ' · See plans') + '</div>' +
        '<div class="list">' + row('/saved', 'bookmark', 'Saved data', saved + ' saved tender' + (saved === 1 ? '' : 's') + ', kept on this device') + '</div>' +
        '<div class="list">' + row('/help', 'help', 'Help', 'FAQs and app support') + row('/contact', 'mail', 'Contact', 'Get in touch with us') + '</div><div class="list">' + row('/privacy', 'shield', 'Privacy', 'How we use your data') + row('/terms', 'doc', 'Terms', 'The terms for using Bidly') + '</div>' +
        '<div class="list"><button type="button" id="exp">' + I('save') + '<span class="grow"><b>Download my data</b><span class="sub">Everything Bidly keeps on this device, as one file</span></span></button><button type="button" id="wipe">' + I('trash') + '<span class="grow"><b>Delete my ' + (signedIn() ? 'account' : 'data') + '</b><span class="sub">' + (signedIn() ? 'Remove your account and everything kept for it, here and on our servers' : 'Remove everything Bidly keeps on this device') + '</span></span></button></div>' +
        '<div class="list"><button type="button" id="out">' + I('logout') + '<span class="grow"><b>Log out</b><span class="sub">' + (signedIn() ? 'Sign out of your Bidly account on this device' : 'You are not signed in on this device') + '</span></span>' + I('chev', 'chev') + '</button></div></div>';
    },
    mount: function (el) {
      el.addEventListener('change', function (e) { var k = e.target.getAttribute('data-n'); if (!k) return; var p = BS.prefs(); p.notify[k] = e.target.checked; BS.savePrefs(p); BS.toast('Saved'); });
      el.querySelector('#out').addEventListener('click', logout);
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

  function page(path, title, body) { BS.route(path, { title: title, tab: 'more', view: function () { return BS.back('/account', 'Account') + BS.head(title) + (typeof body === 'function' ? body() : body); } }); }
  var qa = function (q, a) { return '<details class="card"><summary><b>' + q + '</b></summary><p>' + a + '</p></details>'; };
  page('/help', 'Help', function () {
    return qa('Where do the tenders come from?', 'From the two official UK notice services, Find a Tender and Contracts Finder. Every tender and award links to its source notice.') +
      qa('Why does a value show as a dash?', 'The buyer did not publish it. We never fill in a figure the notice does not give.') +
      qa('What is the guide price range?', 'The middle half of past award values for similar work. It shows only when there are at least 8 past awards to draw on. It is a guide, not a quote.') +
      qa('Where are my saved tenders kept?', 'On this device, in this browser. Clearing your browser data removes them.') +
      qa('How do I stop the emails?', 'Every alert email has a link to stop them at once.') +
      '<p class="center" style="margin-top:14px"><a class="btn" href="mailto:' + esc(BS.config.contact || '') + '?subject=Bidly%20help">' + I('mail') + 'Email support</a></p>';
  });
  page('/privacy', 'Privacy', '<section class="card"><ul class="bullets"><li>Until you sign in, your trades, areas, saved tenders, rates and estimates are kept on this device only.</li><li>When you sign in, they are also kept in your Bidly account so they follow you to other devices. Only you can read them.</li><li>Your email address is used to sign you in and to send the alerts you asked for.</li><li>You can download or delete everything from Account at any time. Deleting your account removes it from our servers.</li><li>There are no advertising trackers.</li><li>You can stop the emails from any alert, and ask us to delete your address.</li></ul></section>');
  page('/contact', 'Contact', function () {
    var c = esc(BS.config.contact || '');
    return '<section class="card"><p>Questions, a wrong figure, or a tender we missed: tell us and a person will answer.</p><p><a class="btn y block" href="mailto:' + c + '?subject=Bidly">' + I('mail') + 'Email ' + c + '</a></p><p class="small muted">To have your email address removed from our list, say so in the email and we will delete it.</p></section>';
  });
  page('/terms', 'Terms', '<section class="card"><ul class="bullets"><li>Bidly shows public procurement notices and official statistics. Each links to its source, and the source is the authority.</li><li>Guide prices, comparisons and estimates are aids to your own judgment. They are not quotes or advice, and we do not guarantee a contract award or any business outcome.</li><li>Check the source notice and the tender pack before you bid. Deadlines and details can change after we read them.</li><li>Possible competitors are firms that won similar public work. It is not a statement that they will bid.</li><li>The free plan is free. Paid plans are not on sale yet and nothing is charged.</li><li>Public sector information is used under the Open Government Licence v3.0.</li></ul></section>');
  page('/sources', 'Source notice', function () {
    var m = BS.data.meta;
    return '<section class="card"><p>Tenders and awards are taken from the official UK public notice services. Each one links back to its own notice.</p><div class="list flat">' +
      m.sources.map(function (s) { return '<a href="' + esc(s[1]) + '" target="_blank" rel="noopener"><span class="grow"><b>' + esc(s[0]) + '</b></span>' + I('ext', 'chev') + '</a>'; }).join('') +
      '<a href="https://www.ons.gov.uk/" target="_blank" rel="noopener"><span class="grow"><b>Office for National Statistics</b><span class="sub">Construction output price indices</span></span>' + I('ext', 'chev') + '</a></div>' +
      '<p class="small muted">' + esc(m.licence) + '</p><table class="kv"><tr><th>Open and recent tenders</th><td>' + m.counts.tenders + '</td></tr><tr><th>Award notices</th><td>' + m.counts.awards.toLocaleString('en-GB') + '</td></tr><tr><th>Buyers</th><td>' + m.counts.buyers.toLocaleString('en-GB') + '</td></tr><tr><th>Suppliers</th><td>' + m.counts.suppliers.toLocaleString('en-GB') + '</td></tr><tr><th>Last updated</th><td>' + esc(BS.date(String(m.updated).slice(0, 10))) + '</td></tr></table>' +
      '<p class="small muted">Guide prices are guides, not quotes. Check the source notice before you bid.</p></section>';
  });
})();
