/* Sign up (Google, or email and password) and sign in (Google, password, or a link by email). Batch E: sign-up has a
   tick-box for the Terms and Privacy Notice (never ticked for the visitor) and a separate, optional one for news and alert
   emails; a signed-in member who has not agreed yet is asked once at #/consent. After signing in: set-up if Nudge does not
   know the trade yet, else back. */
(function () {
  'use strict';
  var BS = window.BS, U = BS.ui, esc = BS.esc;
  var signedIn = U.signedIn;

  function authTop(back) { return '<a class="back" href="' + back + '">' + I('chevl') + '<span>Back</span></a>'; }
  /* Batch E (Shane, 20 Dec 2026): the agreement is a tick-box, never ticked for the visitor, in plain words, linking the
     Terms and the Privacy Notice. News and alert emails are a second tick-box of their own, also never ticked for them and
     not needed to sign up (CASL: express consent is asked for separately; Bidly sends no such emails yet). */
  var TICK_TERMS = 'I agree to the <a class="link y" href="#/terms">Terms</a> and the <a class="link y" href="#/privacy">Privacy Notice</a>.';
  var TICK_NEWS = 'Optional: email me news about Bidly, and tender alerts once Bidly sends them. I can stop them at any time.';
  BS.consentBoxes = function () {
    return '<fieldset class="consent" id="consent"><legend class="sr">Your agreement</legend>' +
      '<label class="cbig tick" for="ok-terms"><input type="checkbox" id="ok-terms"><span>' + TICK_TERMS + '</span></label>' +
      '<label class="cbig tick" for="ok-news"><input type="checkbox" id="ok-news"><span>' + TICK_NEWS + '</span></label>' +
      '<p class="err" id="tickerr" role="alert"></p></fieldset>';
  };
  BS.CONSENT_NEED = 'Tick the box to agree to the Terms and Privacy Notice first.';
  function legal() { return '<p class="small muted legal" id="legal">We only email you what you ask for. Questions: <a class="link y" href="mailto:' + esc(BS.contact()) + '">' + esc(BS.contact()) + '</a>.</p>'; }
  var LEGAL_IN = '<p class="small muted legal" id="legal">New to Bidly? Continuing with Google makes a free account. We will ask you to agree to the <a class="link y" href="#/terms">Terms</a> and <a class="link y" href="#/privacy">Privacy Notice</a> first.</p>';
  /* The terms tick: true when ticked; otherwise says so next to it and moves focus to it. */
  function ticked(el) {
    var t = el.querySelector('#ok-terms'), e = el.querySelector('#tickerr');
    if (t && t.checked) { if (e) e.textContent = ''; return true; }
    if (e) e.textContent = BS.CONSENT_NEED;
    if (t) t.focus();
    return false;
  }
  function noAuth(title) { return '<h1 class="w-h1">' + title + '</h1><div class="empty"><b>Accounts are not available just now.</b><br>You can still search open tenders.</div><a class="btn y big block" href="#/find">Find work</a>'; }
  /* After signing up or in: set-up first if Nudge does not know the trade yet, then back to where they were. */
  function afterSignIn() {
    if (!BS.hasProfile()) { BS.go('/start?s=1'); return; }
    var pl = BS.auth.takePlace(); location.hash = pl || '#/';
  }
  function emailOk(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v); }
  BS.route('/signup', { cls: 'auth', bare: true, title: 'Sign up', view: function (ctx) {
    if (!(BS.auth && BS.auth.ready())) return '<section class="auth">' + noAuth('Sign up') + '</section>';
    if (signedIn()) return '<section class="auth"><h1 class="w-h1">You are signed in</h1><p>' + esc(BS.auth.email()) + '</p><a class="btn y big block" href="#/">Go to Home</a></section>';
    return '<section class="auth">' + authTop('#/welcome') + '<h1 class="w-h1">Sign up free</h1><p class="lead">Save tenders, get Nudge\u2019s picks for your trade and set reminders. <span class="freepill">Free</span></p>' +
      (ctx.query.from === 'alerts' ? '<p class="small alertnote" id="alertnote">' + I('info', 'ico-s') + '<span>Bidly does not send alert emails yet. Your free account keeps your trade and area, and Nudge shows the new work that fits you on your overview every day.</span></p>' : '') +
      BS.consentBoxes() +
      '<button class="btn block big gbtn" type="button" data-google>' + GOOGLE_G + '<span>Sign up with Google</span></button>' +
      '<div class="or"><i></i><span>or with your email</span><i></i></div>' +
      '<form id="upf" novalidate><label class="flabel" for="em">Your email</label><input class="field big" id="em" type="email" autocomplete="email" inputmode="email" placeholder="you@example.co.uk">' +
      '<label class="flabel" for="pw">Choose a password</label><input class="field big" id="pw" type="password" autocomplete="new-password" minlength="8" placeholder="At least 8 characters">' +
      '<p class="err" id="err" role="alert"></p><button class="btn y big block" type="submit" id="upgo">Sign up</button></form>' + legal() +
      '<p class="center">Already have an account? <a class="link y" href="#/signin">Sign in</a></p></section>';
  }, mount: function (el, ctx) {
    if (BS.auth) BS.auth.rememberPlace(ctx.query.next || '#/');
    var f = el.querySelector('#upf'); if (!f) return;
    var news = function () { return el.querySelector('#ok-news').checked; };
    /* Google: not until the terms box is ticked (this runs before the page-wide Google handler in app.js). */
    var gb = el.querySelector('[data-google]');
    gb.addEventListener('click', function (e) {
      if (!ticked(el)) { e.preventDefault(); e.stopPropagation(); return; }
      BS.auth.holdConsent(news());
    });
    el.querySelector('#ok-terms').addEventListener('change', function () { if (this.checked) el.querySelector('#tickerr').textContent = ''; });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = el.querySelector('#em').value.trim(), pw = el.querySelector('#pw').value, err = el.querySelector('#err'), go = el.querySelector('#upgo');
      if (!emailOk(v)) { err.textContent = 'Enter a valid email address.'; return; }
      if (pw.length < 8) { err.textContent = 'Choose a password of at least 8 characters.'; return; }
      if (!ticked(el)) { err.textContent = ''; return; }
      err.textContent = ''; go.disabled = true;
      BS.auth.holdConsent(news());
      BS.auth.signUpPassword(v, pw).then(function (r) {
        go.disabled = false;
        if (!r.ok) { err.textContent = r.error; return; }
        if (r.state === 'confirm') { BS.set('email', v); f.outerHTML = '<div class="okline" id="sent">' + I('mailcheck', 'ico-s') + '<span>Nearly there. Open the link we emailed to ' + esc(v) + ' to confirm it, and you will come back here signed in. Look in junk if it is not there.</span></div>'; return; }
        BS.toast('Welcome to Bidly'); afterSignIn();
      });
    });
  } });
  BS.route('/signin', { cls: 'auth', bare: true, title: 'Sign in', view: function () {
    if (!(BS.auth && BS.auth.ready())) return '<section class="auth">' + noAuth('Sign in') + '</section>';
    if (signedIn()) return '<section class="auth"><h1 class="w-h1">You are signed in</h1><p>' + esc(BS.auth.email()) + '</p><a class="btn y big block" href="#/">Go to Home</a></section>';
    return '<section class="auth">' + authTop('#/welcome') + '<h1 class="w-h1">Sign in</h1><p class="lead">Welcome back. Your trades, saved bids and settings are in your account.</p>' +
      '<button class="btn block big gbtn" type="button" data-google>' + GOOGLE_G + '<span>Continue with Google</span></button>' +
      '<div class="or"><i></i><span>or with your email</span><i></i></div>' +
      '<form id="inf" novalidate><label class="flabel" for="em">Your email</label><input class="field big" id="em" type="email" autocomplete="email" inputmode="email" placeholder="you@example.co.uk" value="' + esc(BS.get('email', '')) + '">' +
      '<label class="flabel" for="pw">Password</label><input class="field big" id="pw" type="password" autocomplete="current-password" placeholder="Your password">' +
      '<p class="err" id="err" role="alert"></p><button class="btn y big block" type="submit" id="ingo">Sign in</button>' +
      '<button class="link center-link" type="button" id="maillink">Forgot your password? Email me a sign-in link</button></form>' +
      LEGAL_IN + '<p class="center">New to Bidly? <a class="link y" href="#/signup">Sign up free</a></p></section>';
  }, mount: function (el, ctx) {
    if (BS.auth && ctx.query.next) BS.auth.rememberPlace(ctx.query.next);
    var f = el.querySelector('#inf'); if (!f) return;
    var err = el.querySelector('#err');
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = el.querySelector('#em').value.trim(), pw = el.querySelector('#pw').value, go = el.querySelector('#ingo');
      if (!emailOk(v)) { err.textContent = 'Enter a valid email address.'; return; }
      if (!pw) { err.textContent = 'Enter your password, or get a sign-in link by email below.'; return; }
      err.textContent = ''; go.disabled = true;
      BS.auth.signInPassword(v, pw).then(function (r) {
        go.disabled = false;
        if (!r.ok) { err.textContent = r.error; return; }
        BS.toast('Signed in as ' + v); afterSignIn();
      });
    });
    el.querySelector('#maillink').addEventListener('click', function () {
      var v = el.querySelector('#em').value.trim();
      if (!emailOk(v)) { err.textContent = 'Enter your email above first.'; return; }
      err.textContent = '';
      BS.auth.sendLink(v).then(function (r) {
        if (!r.ok) { err.textContent = r.error || 'That did not work. Try again.'; return; }
        BS.set('email', v); BS.set('seen', true);
        f.outerHTML = '<div class="okline" id="sent">' + I('mailcheck', 'ico-s') + '<span>Check your inbox for the sign-in link. Look in junk if it is not there.</span></div>';
      });
    });
  } });

  /* First use (batch E): a signed-in member who has not agreed to the current Terms and Privacy Notice. Nothing else in
     the app opens until they do; they can read the pages, sign out or delete the account (More > Settings) instead. */
  BS.route('/consent', { cls: 'auth', bare: true, title: 'Before you start', view: function () {
    if (!signedIn()) { BS.go('/signin'); return null; }
    if (!BS.auth.needsConsent()) { location.replace(BS.auth.takePlace() || '#/'); return null; }
    var again = !!BS.auth.consent();
    return '<section class="auth"><h1 class="w-h1">' + (again ? 'Our Terms have changed' : 'Before you start') + '</h1>' +
      '<p class="lead">' + (again ? 'We updated the Terms and Privacy Notice on ' + esc(BS.LEGAL.date) + '. Please read and agree to them to keep using your account.' : 'Bidly needs you to agree to its Terms and Privacy Notice to keep your account. They are short and in plain words.') + '</p>' +
      BS.consentBoxes() + '<button class="btn y big block" type="button" id="agree">Continue</button>' +
      '<p class="small muted legal" id="legal">Signed in as ' + esc(BS.auth.email()) + '. Not now? <a class="link y" href="#/settings">Sign out or delete the account</a> in Settings. Questions: <a class="link y" href="mailto:' + esc(BS.contact()) + '">' + esc(BS.contact()) + '</a>.</p></section>';
  }, mount: function (el) {
    var b = el.querySelector('#agree'); if (!b) return;
    el.querySelector('#ok-terms').addEventListener('change', function () { if (this.checked) el.querySelector('#tickerr').textContent = ''; });
    b.addEventListener('click', function () {
      if (!ticked(el)) return;
      BS.auth.recordConsent(el.querySelector('#ok-news').checked);
      BS.toast('Thank you. You can change the email choice in Settings.');
      location.hash = BS.auth.takePlace() || (BS.hasProfile() ? '#/' : '#/start?s=1');
    });
  } });
})();
