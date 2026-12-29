/* Sign up and sign in, both with Google only (28 Dec 2026). Batch E: sign-up has a
   tick-box for the Terms and Privacy Notice (never ticked for the visitor) and a separate, optional one for news
   emails; a signed-in member who has not agreed yet is asked once at #/consent. After signing in: set-up if Nudge does not
   know the trade yet, else back. */
(function () {
  'use strict';
  var BS = window.BS, U = BS.ui, esc = BS.esc;
  var signedIn = U.signedIn;

  function authTop(back) { return '<a class="back" href="' + back + '">' + I('chevl') + '<span>Back</span></a>'; }
  /* Batch E (Shane, 20 Dec 2026): the agreement is a tick-box, never ticked for the visitor, in plain words, linking the
     Terms and the Privacy Notice. News emails are a second tick-box of their own, also never ticked for them and
     not needed to sign up (CASL: express consent is asked for separately; Bidly sends no news yet). Alert emails are switched on in Settings, never here. */
  var TICK_TERMS = 'I agree to the <a class="link y" href="#/terms">Terms</a> and the <a class="link y" href="#/privacy">Privacy Notice</a>.';
  var TICK_NEWS = 'Optional: email me news about Bidly. I can stop it at any time.';
  BS.consentBoxes = function () {
    return '<fieldset class="consent" id="consent"><legend class="sr">Your agreement</legend>' +
      '<label class="cbig tick" for="ok-terms"><input type="checkbox" id="ok-terms"><span>' + TICK_TERMS + '</span></label>' +
      '<label class="cbig tick" for="ok-news"><input type="checkbox" id="ok-news"><span>' + TICK_NEWS + '</span></label>' +
      '<p class="err" id="tickerr" role="alert"></p></fieldset>';
  };
  BS.CONSENT_NEED = 'Tick the box to agree to the Terms and Privacy Notice first.';
  function legal() { return '<p class="small muted legal" id="legal">We only email you what you ask for. Questions: <a class="link y" href="mailto:' + esc(BS.contact()) + '">' + esc(BS.contact()) + '</a>.</p>'; }
  /* Google is the one way in: said on both screens, for a visitor who looks for an email and password box. */
  var GOOGLE_ONLY = '<p class="small" id="googleonly">Bidly uses Google to sign you in, so there is no Bidly password to remember. Any Google account works, with a Gmail address or your work one.</p>';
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
  BS.route('/signup', { cls: 'auth', bare: true, title: 'Sign up', view: function (ctx) {
    if (!(BS.auth && BS.auth.ready())) return '<section class="auth">' + noAuth('Sign up') + '</section>';
    if (signedIn()) return '<section class="auth"><h1 class="w-h1">You are signed in</h1><p>' + esc(BS.auth.email()) + '</p><a class="btn y big block" href="#/">Go to Home</a></section>';
    return '<section class="auth">' + authTop('#/welcome') + '<h1 class="w-h1">Sign up free</h1><p class="lead">Save tenders, get Nudge\u2019s picks for your trade and set reminders. <span class="freepill">Free</span></p>' +
      (ctx.query.from === 'alerts' ? '<p class="small alertnote" id="alertnote">' + I('info', 'ico-s') + '<span>' + (BS.alertsOn() ? 'Want new tenders by email? After you sign up and pick your trade and area, switch on alert emails in More &gt; Settings. They are free.' : 'Bidly does not send alert emails yet. Your free account keeps your trade and area, and Nudge shows the new work that fits you on your overview every day.') + '</span></p>' : '') +
      BS.consentBoxes() +
      '<button class="btn block big gbtn" type="button" data-google>' + GOOGLE_G + '<span>Sign up with Google</span></button>' +
      GOOGLE_ONLY + legal() +
      '<p class="center">Already have an account? <a class="link y" href="#/signin">Sign in</a></p></section>';
  }, mount: function (el, ctx) {
    if (BS.auth) BS.auth.rememberPlace(ctx.query.next || '#/');
    var gb = el.querySelector('[data-google]'); if (!gb) return;
    var news = function () { return el.querySelector('#ok-news').checked; };
    /* Google: not until the terms box is ticked (this runs before the page-wide Google handler in app.js). */
    gb.addEventListener('click', function (e) {
      if (!ticked(el)) { e.preventDefault(); e.stopPropagation(); return; }
      BS.auth.holdConsent(news());
    });
    el.querySelector('#ok-terms').addEventListener('change', function () { if (this.checked) el.querySelector('#tickerr').textContent = ''; });
  } });
  BS.route('/signin', { cls: 'auth', bare: true, title: 'Sign in', view: function () {
    if (!(BS.auth && BS.auth.ready())) return '<section class="auth">' + noAuth('Sign in') + '</section>';
    if (signedIn()) return '<section class="auth"><h1 class="w-h1">You are signed in</h1><p>' + esc(BS.auth.email()) + '</p><a class="btn y big block" href="#/">Go to Home</a></section>';
    return '<section class="auth">' + authTop('#/welcome') + '<h1 class="w-h1">Sign in</h1><p class="lead">Welcome back. Your trades, saved bids and settings are in your account.</p>' +
      '<button class="btn block big gbtn" type="button" data-google>' + GOOGLE_G + '<span>Continue with Google</span></button>' +
      GOOGLE_ONLY +
      LEGAL_IN + '<p class="center">New to Bidly? <a class="link y" href="#/signup">Sign up free</a></p></section>';
  }, mount: function (el, ctx) {
    if (BS.auth && ctx.query.next) BS.auth.rememberPlace(ctx.query.next);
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

  /* The stop link in every alert email (#/stopalerts?c=CODE): opening it is the one tap, signed in or not. The code is taken out of the
     address at once, so it is not left in the browser's history or in a copied link. */
  BS.route('/stopalerts', { cls: 'auth', bare: true, title: 'Stop alert emails', view: function () {
    return '<section class="auth"><h1 class="w-h1">Stop alert emails</h1><p class="lead" id="stopmsg" role="status">Stopping your alert emails\u2026</p><div id="stopmore"></div></section>';
  }, mount: function (el, ctx) {
    var msg = el.querySelector('#stopmsg'), more = el.querySelector('#stopmore'), code = ctx.query.c || '';
    var mail = '<a class="link y" href="mailto:' + esc(BS.contact()) + '?subject=' + encodeURIComponent('Stop my alert emails') + '">' + esc(BS.contact()) + '</a>';
    var home = '<a class="btn y big block" href="#/">Go to Bidly</a>';
    function stop() {
      msg.textContent = 'Stopping your alert emails\u2026'; more.innerHTML = '';
      BS.auth.stopAlerts(code).then(function (known) {
        if (known) {
          try { history.replaceState(history.state, '', location.pathname + '#/stopalerts'); } catch (e) { /* not writable */ }
          msg.innerHTML = '<b>Done. Your alert emails are off.</b> If one was already on its way it may still arrive today.';
          more.innerHTML = '<p>Your account and saved tenders are as they were. You can switch the emails on again in <a class="link y" href="#/settings?to=alerts">More &gt; Settings</a>.</p>' + home;
        } else {
          msg.innerHTML = '<b>We did not recognise this link,</b> so nothing was changed. Open the link in your newest alert email, or email ' + mail + ' and we will stop them for you.';
          more.innerHTML = home;
        }
      }, function () {
        msg.innerHTML = '<b>That did not work just now, so your alert emails are still on.</b> Try again, or email ' + mail + ' and we will stop them for you.';
        more.innerHTML = '<button type="button" class="btn y big block" id="stopagain">Try again</button>';
        more.querySelector('#stopagain').addEventListener('click', stop);
      });
    }
    if (code && BS.auth) stop();
    else { msg.innerHTML = 'Open the \u201cStop these emails\u201d link in an alert email, or switch them off in <a class="link y" href="#/settings?to=alerts">More &gt; Settings</a>.'; more.innerHTML = home; }
  } });
})();
