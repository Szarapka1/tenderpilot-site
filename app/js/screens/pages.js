/* Help, Privacy Notice, Contact, Terms and Where the data comes from (all reached from More; the Plan page is plan.js).
   The Privacy Notice and Terms describe only what the code does (checked by tests/unit.test.js and tests/e2e.js): what is
   kept on the device and in the account, who handles it, deletion from Settings, no download button, no marketing email,
   no AI while config.json has ai_enabled false. Change them together with the code they describe.
   Batch E: the operator's place is config.json "address" (BS.operatorLine), the contact is config.json "contact"
   (BS.contact), shown in full on Help, Contact, Privacy, Terms and Settings; the date at the top is BS.LEGAL, which is also
   the version a member agrees to with the sign-up tick-box.
   Batch J: Privacy and Terms name Stripe as the payment processor and the two plans; the price comes from config.json
   pro_price (BS.billing.priceText), and "not on sale yet" shows while config.json payments is off. */
(function () {
  'use strict';
  var BS = window.BS, esc = BS.esc;

  function page(path, title, body, needs) { BS.route(path, { title: title, needs: needs || [], tab: 'more', cls: 'textpage', view: function () { return BS.back('/more', 'More') + '<h1>' + esc(title) + '</h1><div style="height:12px"></div>' + (typeof body === 'function' ? body() : body); } }); }
  var qa = function (q, a) { return '<details class="card qa"><summary><b>' + q + '</b></summary><p>' + a + '</p></details>'; };
  /* Batch M2: the words the notices use, in one line each (BS.GLOSS, the same lines a tap shows on a notice page). */
  function glossList() { return ['cpv', 'calloff', 'open', 'framework'].map(function (k) { return '<b>' + esc(BS.GLOSS[k][0]) + ':</b> ' + esc(BS.GLOSS[k][1]); }).join('<br>'); }
  page('/help', 'Help', function () {
    // batch M2: the sources named from data/meta.json (BS.sourceNames), the one list every page takes them from
    return qa('Where do the tenders come from?', 'From the ' + esc(BS.sourceCount()) + ' official UK notice services Bidly reads: ' + esc(BS.sourceNames()) + '. Every tender and award links to its source notice.') +
      qa('What do CPV, framework call-off and open procedure mean?', glossList()) +
      qa('Why does a value say \u201cNot published\u201d?', 'The buyer did not give one, or typed a placeholder such as \u00a31. We never fill in a figure the notice does not give.') +
      qa('What are Bid, Maybe, Skip and the price band?', 'Bid, Maybe and Skip come from plain rules (no AI) on four published facts: the trade, the place, the job size and the time left. Bid means all four fit what you set. Skip means one of them rules it out: another trade, not building work, another region, a value outside your job size, or closing today. Maybe means the notice leaves a fact out or something needs reading, and it says what to check. With no trades or area set, nothing can be a Bid. A framework or call-off is never \u201cBid\u201d: its value is a ceiling, not one job. Every tender shows the verdict (Bid, Maybe or Skip) and one line of why, free for everyone, the same on its card, its page, its bid brief and Home. It never says how likely a bid is to win.<br><br>For the price band, the same rules compare a tender with published awards for the same work: the same CPV class, or a trade the award\u2019s own code or title confirms. They start with the same region, size and buyer, and widen one step at a time (region, then country, then the whole UK) until there are at least 8. Land purchases, consultancy, surveys and supplies are never compared with building work, and framework ceilings, term contracts and awards for several lots are set apart. A price range shows only from at least 8 truly similar awards and the buyer\u2019s estimate: the estimate times how similar awards compared with their own estimates, as the range where 8 in 10 of them fell (tested on past awards). With fewer awards, no estimate, or awards that vary too much, it says so and shows no range. Pro adds the price band, how confident it is, the awards behind it, who wins this kind of work, the likely incumbent and what public data cannot see.') +
      qa('How do I sign in?', 'With Google, on every device. Bidly has no password of its own and does not email sign-in links. If you used an email and password before, choose Continue with Google with the same email address and it opens the same account.') +
      qa('Where are my saved tenders kept?', 'On this device, in this browser. When you sign in they are also kept in your account, so they follow you.') +
      qa('Does Bidly email me alerts or reminders?', esc(BS.alertsLine()) + (BS.alertsOn() ? ' Every alert email has a link that stops them in one tap, without signing in. They come from our Gmail address, ' + mail() + ', usually in the afternoon (UK time).' : '') + ' Bidly does not send reminder emails' + (BS.alertsOn() ? '.' : ' either.') + ' Your matches show on Home and in Find work. A reminder you set on a tender (Set reminder) is kept on this phone and shown on Home; for an alert on your phone, add it to your calendar from the same panel. If you joined the older email list, every email from it has a link to stop them at once.') +
      (BS.analysisShown() ? qa('What is \u201cWhat the full notice says\u201d on a tender?', 'A short summary written by Nudge (AI) from the notice\u2019s full published text, for some of the newest tenders. Code checks it before it is shown: every figure must be in the notice or in published awards. It can still be wrong, so the official notice is the authority. A tender without one has not been read by AI. It never decides Bid, Maybe or Skip.') : '') +
      (BS.ai && BS.ai.advisorOn && BS.ai.advisorOn() ? qa('Is \u201cOur read\u201d written by AI?', AI_LINE) : '') +
      '<p class="center" style="margin-top:14px"><a class="btn" href="mailto:' + esc(BS.contact()) + '?subject=Bidly%20help">' + I('mail') + 'Email support</a></p>' +
      '<p class="center small" id="helpmail">Or write to us at ' + mail() + '. ' + esc(BS.operatorLine()) + '.</p>';
  });
  /* The Privacy Notice (UK GDPR and PECR; Canada's PIPEDA and CASL). Operator: BS.operatorLine() (config.json address);
     contact: BS.contact() (config.json contact). The postal code is added to config.json address when the owner gives it. */
  var sec = function (title, html) { return '<section class="card legal"><h2 class="s-h3">' + title + '</h2>' + html + '</section>'; };
  var dots = function (items) { return '<ul class="dots">' + items.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>'; };
  function mail() { var c = esc(BS.contact()); return '<a class="link y" href="mailto:' + c + '">' + c + '</a>'; }
  function UPDATED_() { return '<p class="small muted">Last updated ' + esc(BS.LEGAL.date) + '.</p>'; }
  /* Shown only while the AI advisor is switched on (config.json ai_enabled and ai_advisor_url): with it off, nothing. */
  var AI_LINE = 'For test accounts only, \u201cOur read\u201d on a bid brief may be written by an AI from Bidly\u2019s own figures, and checked by code before it is shown. What is sent: the Suggested bid card and the tender\u2019s published fields, plus the account\u2019s email address to identify the tester. Nothing else is sent.';
  /* Batch N: what the Privacy Notice says about AI follows config.json (BS.analysisOn), so it is never false on the
     day analysis is switched on. The analysis job (tools/analysis.py, run by GitHub Actions, not by the app) is given the
     published notices and past awards (titles, buyers, winners, values) only; it never reads the accounts database, and the app sends it nothing. */
  function aiNotices() {
    return !BS.analysisOn() ? '' : '<p id="aianalysis"><b>AI and the notices.</b> ' + (BS.analysisShown() ? BS.AI_READS : 'Bidly is set up for Nudge to use AI to read the full text of some of the newest public tender notices and write a short summary, marked as AI on the tender\u2019s page. None is shown yet.') + ' The AI model Nudge uses for this is Claude, by Anthropic. It is given the notices and what past award notices published about similar work (who won, and for how much). Email addresses and phone numbers are taken out first. It is never given your account, your trades, your area, what you save or what you type. What it writes is checked by code before it is shown, and can still be wrong. Whether a job is Bid, Maybe or Skip is still decided by plain rules in your browser. This paragraph shows while AI reading is switched on.</p>';
  }
  page('/privacy', 'Privacy Notice', function () {
    return UPDATED_() +
      sec('Who we are', '<p>Bidly (bidly.guru) is run by ' + esc(BS.operatorLine()) + ' (\u201cwe\u201d). We decide how the personal data in Bidly is used, so we are its controller. Contact us at ' + mail() + '.</p>') +
      sec('What we keep, and why', dots([
        '<b>If you only look around,</b> nothing about you is sent to us. Your choices stay in this browser (see \u201cOn your device\u201d below).',
        '<b>Your email address,</b> if you make an account: to make the account, know it is you and send the emails you ask for.',
        '<b>From Google,</b> which is how you sign up and sign in: Google gives our account service your email address and the basic profile Google shares (such as your name, picture link and a Google account number). Bidly uses only your email address. There is no Bidly password. If you made an account with a password before 28 December 2026, our account service (Supabase) keeps only a scrambled form of it (a hash) until you delete the account; we never see it.',
        '<b>What you set in Bidly,</b> when signed in: your trades, area and job size; the tenders you save and the status you give them; saved bid briefs; buyers you follow; your materials watchlist; your labour rates; your estimate (on Pro; on Free it stays on this device); awards you compare. They are kept in your account so they follow you to other devices. Other members cannot see them. We look only to help you or to answer a request about your data.',
        '<b>Your plan</b> (Free or Pro) and the date your account was made. If you buy Pro, we also keep the Stripe customer and subscription numbers Stripe gives us, the subscription\u2019s status and when it renews or ends. We never receive your card number.',
        '<b>Your agreement:</b> when you tick the box to agree to the Terms and this notice, we keep which version you agreed to and when, and whether you also ticked the separate box for news emails (and when). It is kept with your settings in your account.'
      ].concat(BS.alertsOn() ? ['<b>Your alert emails,</b> if you switch them on: that you asked for them and when, daily or weekly, when you stopped them, and a record of each email (the day, which tenders it listed and whether it went out). Your trades, your area and your email address are used to choose the tenders and send them.'] : [])) + '<p class="small">Why: to give you the account and features you ask for (a contract with you, under UK GDPR), to keep Bidly secure and working (our legitimate interests), ' + (BS.alertsOn() ? 'to send alert emails because you asked for them (your consent, which you can take back at any time), ' : '') + 'and to show what you agreed to (our legal obligations).</p>') +
      sec('Nudge', '<p>Nudge works out its answers in your browser, with plain code, from Bidly\u2019s published data. What you type to Nudge is not sent to us or to any AI service. ' + (BS.ai && BS.ai.advisorOn && BS.ai.advisorOn() ? '' : 'If we switch on an AI assistant, we will change this notice first and say so in the app.') + '</p>' + aiNotices() + (BS.ai && BS.ai.advisorOn && BS.ai.advisorOn() ? '<p id="airead">' + AI_LINE + '</p>' : '')) +
      sec('Emails', '<p>We only email you what you ask for. Signing up and signing in are done by Google, so Bidly sends no email for them. ' + (BS.alertsOn() ? 'Tender alert emails are off until you switch them on in <a class="link y" href="#/settings?to=alerts">More &gt; Settings</a>. We send at most one a day, and every one has a link that stops them in one tap, without signing in.' : 'Bidly does not send tender alert emails yet.') + ' We will not send you marketing or news unless you tick the separate box for it when you sign up, or later in More &gt; Settings. It is never ticked for you and you do not need it to use Bidly. You can untick it there at any time, and every such email would have a link to stop them.</p><p class="small">If you joined Bidly\u2019s earlier email list, that list is kept apart from accounts. Every email from it has a link to stop them, and you can ask us to delete your address.</p>') +
      sec('On your device: no cookies', '<p>Bidly sets no cookies and has no advertising or analytics trackers. It keeps these in your browser\u2019s storage on this device:</p>' + dots([
        'your sign-in session (so you stay signed in) and your email address;',
        'the boxes you ticked on the sign-up page, until your account is made (then they are kept in your account);',
        'your choices and saved items listed above, your reminders and bid checklist ticks (these two stay on this device only), the filters you last used, and whether you have seen the welcome page;',
        'your plan as Bidly last read it;',
        'until you close the tab: example mode and your conversation with Nudge.'
      ]) + '<p class="small">They are needed for the features you use, so Bidly asks no cookie question. Signing out clears them from this device (all but whether you have seen the welcome page); your account keeps what is listed above. If you do not sign out, they stay until you delete your account or clear this site\u2019s data in your browser.</p>') +
      sec('Who else handles your data', dots([
        '<b>Supabase</b> runs our account service: it stores the account data above.',
        '<b>GitHub Pages</b> (GitHub, part of Microsoft) hosts the website. Like any web host, it receives your IP address and browser details when you open a page.',
        '<b>Google</b> signs you in when you choose \u201cSign up with Google\u201d or \u201cContinue with Google\u201d.' + (BS.alertsOn() ? ' If you switch on alert emails, they are sent from our Gmail account through a script we run at Google, so Google handles your email address and the email itself.' : ''),
        '<b>Stripe</b> is our payment processor for Pro. If you buy Pro, you enter your card on Stripe\u2019s own pages: Stripe receives your email address and payment details and tells us only whether your plan is paid and when it renews or ends.' + (BS.billing.on() ? '' : ' Pro is not on sale yet, so nothing goes to Stripe today.'),
        '<b>earlyburd</b> (www.earlyburd.com), another site: a used-equipment search opens earlyburd with only your search words. The earlyburd logos in Bidly are served from bidly.guru, so showing them sends earlyburd nothing.'
      ]) + '<p class="small">Bidly\u2019s fonts come from bidly.guru itself, not from Google Fonts. We do not sell your data or share it for advertising.</p>') +
      sec('Where your data goes', '<p>We are based in Canada. Supabase, GitHub, Google and Stripe may process data in the United States or elsewhere. Where UK law requires it, these transfers rely on UK adequacy regulations (Canada has one) or on the providers\u2019 standard data protection contract terms.</p>') +
      sec('How long we keep it', '<p>We keep your account data until you delete your account. You can do that at any time: <a class="link y" href="#/settings">More &gt; Settings &gt; Delete my account</a>. It removes your account and everything kept with it from our account database straight away, and clears Bidly\u2019s data from this browser.' + (BS.alertsOn() ? ' The record of each alert email is deleted after 180 days, or with your account if that is sooner. Alert emails already sent stay in our Gmail account\u2019s sent mail until we delete them; ask us and we will delete yours.' : '') + ' Copies in our providers\u2019 backups or logs, if any, go when those expire.</p>' +
        '<p class="small">Accounts made on the earlier version of Bidly (before 19 December 2026) were kept in a separate database that this version does not use. If you had one, email us and we will tell you what we hold and what we can delete.</p>') +
      sec('Your rights', '<p>You can ask us for a copy of your data, to correct it, to delete it, to restrict or object to how we use it, or to have it in a form you can take elsewhere. There is no download button in the app: email ' + mail() + ' and we will answer within one month. Most of it you can also see and change in Bidly.</p>' +
        '<p class="small">If you are unhappy with how we use your data, tell us first if you can. You also have the right to complain to the UK Information Commissioner\u2019s Office (<a class="link y" href="https://ico.org.uk/make-a-complaint/" target="_blank" rel="noopener">ico.org.uk</a>) or, in Canada, the Office of the Privacy Commissioner of Canada (<a class="link y" href="https://www.priv.gc.ca/" target="_blank" rel="noopener">priv.gc.ca</a>).</p>') +
      sec('Children', '<p>Bidly is for people working in construction and the trades. It is not meant for anyone under 18.</p>') +
      sec('Changes', '<p>When this notice changes we update it here and change the date at the top. For an important change we will also tell you in the app.</p>');
  });
  page('/contact', 'Contact', function () {
    var c = esc(BS.contact());
    return '<section class="card"><p style="margin-top:0">Questions, a wrong figure, or a tender we missed: tell us and a person will answer.</p><p><a class="btn y block" href="mailto:' + c + '?subject=Bidly">' + I('mail') + 'Email us</a></p><p id="contactmail">Our email address: ' + mail() + '</p><p class="small" id="contactplace">' + esc(BS.operatorLine()) + '</p><p class="small muted">To have your email address removed from our list, say so in the email and we will delete it.</p></section>';
  });
  page('/terms', 'Terms', function () {
    return UPDATED_() +
      sec('Who we are', '<p>Bidly (bidly.guru) is run by ' + esc(BS.operatorLine()) + '. Contact us at ' + mail() + '. How we use personal data is in the <a class="link y" href="#/privacy">Privacy Notice</a>.</p>') +
      sec('What Bidly is', dots([
        'Bidly shows UK public procurement notices, past contract award notices and official statistics, with tools to sort, compare and track them.',
        'Bidly has two plans: Free, and Pro' + (BS.billing.priceText() ? ' at ' + esc(BS.billing.priceText()) : '') + '. What each includes is on the <a class="link y" href="#/plan">Plan</a> page. Features marked Coming soon are not built yet and are not part of Pro until they are.' + (BS.billing.on() ? '' : ' Pro is not on sale yet and nothing is charged.'),
        'Public sector information is used under the Open Government Licence v3.0. Each tender and award links to its source notice, and the source is the authority.'
      ])) +
      sec('Check before you bid', dots([
        'Bidly reads the notices automatically and can be wrong or out of date. Deadlines and details can change after we read them. Check the source notice and the tender pack before you bid.',
        'Guide prices, comparisons, the \u201cCan I bid?\u201d check, Nudge\u2019s answers and estimates are aids to your own judgment. They are not quotes or professional advice.',
        'Possible competitors are firms that won similar public work. That is not a statement that they will bid.',
        'We do not guarantee a contract award, bid success or any business outcome.'
      ])) +
      sec('Your account', dots([
        'You must be 18 or over and use Bidly for your work.',
        'To make an account you tick a box to agree to these terms and the Privacy Notice. We keep the date you agreed. When they change in an important way, we ask you to agree again.',
        'You sign in with your own Google account. Keep it secure: whoever can use it can open your Bidly account. One account is for one person.',
        'We only email you what you ask for.' + (BS.alertsOn() ? ' Alert emails are part of Free and are sent only while you have them switched on. They can be late, miss a tender or stop: do not rely on them for a deadline.' : ''),
        'You can delete your account at any time from More &gt; Settings.'
      ])) +
      sec('Paying for Pro' + (BS.billing.on() ? '' : ' (not on sale yet)'), (BS.billing.on() ? '' : '<p id="payfuture"><b>Pro is not on sale, so none of this applies today:</b> there is nothing to pay, renew or cancel. It is how Pro will work if it goes on sale.</p>') + dots([
        'Payments are processed by Stripe. You pay on Stripe\u2019s own pages; Bidly never sees your card number.',
        'Pro renews each ' + (BS.billing.price() ? esc(BS.billing.price().interval) : 'billing period') + ' until you cancel. You can cancel at any time from More &gt; Plan &gt; Manage billing; Pro stays on until the end of the period you have paid for.',
        'There is no free trial: the Free plan is how to try Bidly.',
        'If a payment fails, Stripe tries again for a while and Pro stays on meanwhile. The Free plan never stops working because of a payment.'
      ])) +
      sec('Fair use', '<p>Do not use Bidly to break the law, try to get into anyone else\u2019s account, or attack or overload the service. We may suspend an account that does.</p>') +
      sec('If something goes wrong', '<p>Bidly is provided as it is. We try to keep it working and accurate but cannot promise it always will be, and we may change, pause or stop features. As far as the law allows, we are not responsible for losses from relying on Bidly, such as a lost bid, profit or business. Nothing in these terms limits a liability the law does not allow us to limit, or your rights under consumer law.</p>') +
      sec('Changes', '<p>When these terms change we update them here and change the date at the top. For an important change we will also tell you in the app.</p>');
  });
  page('/sources', 'Where the data comes from', function () {
    var m = BS.data.meta;
    return '<section class="card"><p style="margin-top:0" id="srcline">Tenders and awards are taken from ' + esc(BS.sourceNames()) + ', official UK public notice services. Each one links back to its own notice.</p><div class="list flat">' +
      m.sources.map(function (s) { return '<a href="' + BS.href(s[1]) + '" target="_blank" rel="noopener"><span class="grow"><b>' + esc(s[0]) + '</b></span>' + I('ext', 'chev') + '</a>'; }).join('') +
      '<a href="https://www.ons.gov.uk/" target="_blank" rel="noopener"><span class="grow"><b>Office for National Statistics</b><span class="sub">Construction output price indices, earnings by trade</span></span>' + I('ext', 'chev') + '</a>' +
      (BS.data.materials ? '<a href="' + BS.href(BS.data.materials.url) + '" target="_blank" rel="noopener"><span class="grow"><b>Department for Business and Trade</b><span class="sub">' + esc(BS.data.materials.release) + '</span></span>' + I('ext', 'chev') + '</a>' : '') + '</div>' +
      BS.sourcesBehind().map(function (x) { return '<p class="warnline small srcbehind">' + esc(x) + '</p>'; }).join('') +
      '<p class="small muted">' + esc(m.licence) + '</p><table class="kv2"><tr><th>Open UK tenders</th><td>' + BS.openTenders().length + '</td></tr><tr><th>Closed tender notices (not listed)</th><td>' + BS.data.tenders.filter(function (t) { return !BS.isOpen(t); }).length + '</td></tr><tr><th>Open tenders outside the UK</th><td>' + BS.data.tenders.filter(function (t) { return BS.isOpen(t) && t.overseas; }).length + '</td></tr><tr><th>Award notices</th><td>' + m.counts.awards.toLocaleString('en-GB') + '</td></tr><tr><th>Buyers (all kinds: councils, NHS, education, housing and other public bodies)</th><td>' + m.counts.buyers.toLocaleString('en-GB') + '</td></tr><tr><th>Suppliers</th><td>' + m.counts.suppliers.toLocaleString('en-GB') + '</td></tr><tr><th>Last updated</th><td>' + esc(BS.date(String(m.updated).slice(0, 10))) + '</td></tr></table>' +
      '<p class="small muted">An award notice dated after today has not been awarded yet, so Bidly leaves it out of every list, count and chart of awards.</p>' +
      '<p class="small muted">Guide prices are guides, not quotes. Check the source notice before you bid.</p></section>';
  }, ['materials']);
})();
