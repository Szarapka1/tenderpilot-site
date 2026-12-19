/* Bidly Simple: email + password accounts and "come back to the same place", on top of the full app's ../js/account.js
   (BS.auth: Google sign-in, email links, session renewal, user_state sync, delete_my_account). Same Supabase project and
   same public key from config.json; the session is kept in the same 'session' entry, so everything in account.js
   (sync, sign out, delete) works for these accounts too. Nothing here changes the full app. */
(function () {
  'use strict';
  var BS = window.BS, A = BS.auth;
  if (!A) return;
  function base() { return String(BS.config.supabase_url || '').replace(/\/+$/, ''); }
  function key() { return BS.config.supabase_key || ''; }
  function call(path, body, token) {
    var h = { apikey: key(), 'Content-Type': 'application/json' };
    if (token) h.Authorization = 'Bearer ' + token;
    return fetch(base() + path, { method: body ? 'POST' : 'GET', headers: h, body: body ? JSON.stringify(body) : undefined, credentials: 'omit' }).then(function (r) {
      return r.text().then(function (t) {
        var d = null; try { d = t ? JSON.parse(t) : null; } catch (e) { d = null; }
        if (!r.ok) { var err = new Error((d && (d.msg || d.message || d.error_description || d.error)) || ('Request failed (' + r.status + ')')); err.status = r.status; err.code = d && (d.error_code || d.code); throw err; }
        return d;
      });
    });
  }
  function back() { return location.origin + location.pathname; }
  /* Same shape account.js keeps. */
  function keep(s) {
    var u = s.user || {};
    BS.set('session', { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: Math.floor(Date.now() / 1000) + (+s.expires_in || 3600), user: u.id ? { id: u.id, email: u.email } : null });
    if (u.email) BS.set('email', u.email);
    BS.set('seen', true);
  }
  function plain(e, fallback) {
    var m = String((e && e.message) || '');
    if (e && e.status === 429) return 'Too many tries just now. Wait a few minutes and try again.';
    if (/already registered|already been registered|user_already_exists/i.test(m + ' ' + (e && e.code))) return 'That email already has an account. Sign in instead.';
    if (/invalid login credentials|invalid_credentials/i.test(m + ' ' + (e && e.code))) return 'That email and password do not match. Try again, or get a sign-in link by email.';
    if (/email not confirmed|email_not_confirmed/i.test(m + ' ' + (e && e.code))) return 'Confirm your email first: open the link we sent you, then sign in.';
    if (/password/i.test(m) && /(short|least|weak)/i.test(m)) return 'Choose a longer password: at least 8 characters.';
    if (/fetch|network|failed/i.test(m) && !e.status) return 'Bidly could not reach the account service. Check your connection and try again.';
    return m || fallback;
  }

  /* Make an account with email and password. Resolves { ok, state: 'in' | 'confirm', error }.
     'confirm': the account service wants the email confirmed first (the link brings them back here, signed in). */
  A.signUpPassword = function (email, password) {
    if (!A.ready()) return Promise.resolve({ ok: false, error: 'Sign-up is not available just now.' });
    return call('/auth/v1/signup?redirect_to=' + encodeURIComponent(back()), { email: email, password: password }).then(function (d) {
      if (d && d.access_token) { keep(d); return A.pull().then(function () { return { ok: true, state: 'in' }; }); }
      return { ok: true, state: 'confirm' };
    }, function (e) { return { ok: false, error: plain(e, 'That did not work. Try again.') }; });
  };
  /* Sign in with email and password. Resolves { ok, error }. */
  A.signInPassword = function (email, password) {
    if (!A.ready()) return Promise.resolve({ ok: false, error: 'Sign-in is not available just now.' });
    return call('/auth/v1/token?grant_type=password', { email: email, password: password }).then(function (d) {
      if (!d || !d.access_token) throw new Error('No session came back.');
      keep(d); return A.pull().then(function () { return { ok: true }; });
    }).catch(function (e) { return { ok: false, error: plain(e, 'That did not work. Try again.') }; });
  };
  A.email = function () { var s = A.session(); return (s && s.user && s.user.email) || BS.get('email', ''); };

  // ── coming back to the same place after Google or an emailed link ──
  /* Before leaving for Google (or sending a link), remember where the visitor was. After the account service sends
     them back to /simple/ (account.js reads the session and sets the address to #/), Simple goes back there. */
  var NEXT = 'bs:simple-next';
  A.rememberPlace = function (hash) {
    try { localStorage.setItem(NEXT, JSON.stringify({ h: String(hash || '#/'), at: Date.now() })); } catch (e) { /* nothing kept */ }
  };
  A.takePlace = function () {
    try {
      var v = JSON.parse(localStorage.getItem(NEXT) || 'null'); localStorage.removeItem(NEXT);
      if (v && v.h && Date.now() - v.at < 30 * 60 * 1000 && /^#\//.test(v.h) && !/^#\/(signup|signin|welcome)/.test(v.h)) return v.h;
    } catch (e) { /* nothing kept */ }
    return '';
  };
  var google = A.google;
  A.google = function (hash) {
    var h = hash || location.hash || '#/';
    if (!/^#\/(signup|signin|welcome)/.test(h)) A.rememberPlace(h);   // on those screens the place was kept when they opened
    return google();
  };
})();
