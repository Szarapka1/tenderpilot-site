/* Sign up (Google, or email and password) and sign in (Google, password, or a link by email). No tick-box; one plain
   line links the Terms and Privacy pages. After signing in: set-up if Nudge does not know the trade yet, else back. */
(function () {
  'use strict';
  var BS = window.BS, U = BS.ui, esc = BS.esc;
  var signedIn = U.signedIn;

  function authTop(back) { return '<a class="back" href="' + back + '">' + I('chevl') + '<span>Back</span></a>'; }
  /* No tick-box (Shane's choice): one plain line under the button. Making an account is a contract; it is not consent to
     marketing, and Bidly sends none (see the Privacy Notice). */
  var LEGAL = '<p class="small muted legal" id="legal">By signing up you agree to the <a class="link y" href="#/terms">Terms</a> and <a class="link y" href="#/privacy">Privacy Notice</a>. We only email you what you ask for.</p>';
  var LEGAL_IN = '<p class="small muted legal" id="legal">New to Bidly? Continuing with Google makes a free account, and you agree to the <a class="link y" href="#/terms">Terms</a> and <a class="link y" href="#/privacy">Privacy Notice</a>.</p>';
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
      '<button class="btn block big gbtn" type="button" data-google>' + GOOGLE_G + '<span>Sign up with Google</span></button>' +
      '<div class="or"><i></i><span>or with your email</span><i></i></div>' +
      '<form id="upf" novalidate><label class="flabel" for="em">Your email</label><input class="field big" id="em" type="email" autocomplete="email" inputmode="email" placeholder="you@example.co.uk">' +
      '<label class="flabel" for="pw">Choose a password</label><input class="field big" id="pw" type="password" autocomplete="new-password" minlength="8" placeholder="At least 8 characters">' +
      '<p class="err" id="err" role="alert"></p><button class="btn y big block" type="submit" id="upgo">Sign up</button></form>' + LEGAL +
      '<p class="center">Already have an account? <a class="link y" href="#/signin">Sign in</a></p></section>';
  }, mount: function (el, ctx) {
    if (BS.auth) BS.auth.rememberPlace(ctx.query.next || '#/');
    var f = el.querySelector('#upf'); if (!f) return;
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = el.querySelector('#em').value.trim(), pw = el.querySelector('#pw').value, err = el.querySelector('#err'), go = el.querySelector('#upgo');
      if (!emailOk(v)) { err.textContent = 'Enter a valid email address.'; return; }
      if (pw.length < 8) { err.textContent = 'Choose a password of at least 8 characters.'; return; }
      err.textContent = ''; go.disabled = true;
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
})();
