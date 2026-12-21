/* Bidly accounts (Supabase): sign up or in with Google, with email and password, or by a link sent to the email; keep
   what the member sets across devices (user_state); come back to the same place after Google; delete the account.
   Talks to the Bidly database service directly. The key in config.json is the public one, made for browsers:
   every table behind it is closed except to the signed-in member's own rows. */
(function () {
  'use strict';
  var BS = window.BS;
  var SYNCED = ['prefs', 'saved', 'briefs', 'follow', 'watch', 'labour', 'estimate', 'compare'];
  /* Batch J: the estimate is kept in the account on Pro only; on Free it stays on this device (js/billing.js). */
  var PRO_SYNCED = ['estimate'];
  function syncs(name) { return SYNCED.indexOf(name) >= 0 && (PRO_SYNCED.indexOf(name) < 0 || !!(BS.billing && BS.billing.isPro())); }
  var A = BS.auth = {};
  var timers = {}, quiet = false;

  function base() { return String(BS.config.supabase_url || '').replace(/\/+$/, ''); }
  function key() { return BS.config.supabase_key || ''; }
  A.ready = function () { return !!(base() && key()); };
  A.session = function () { return BS.get('session', null); };
  A.signedIn = function () { return A.ready() && !!A.session(); };

  function call(path, opts, token) {
    opts = opts || {};
    var headers = Object.assign({ apikey: key(), 'Content-Type': 'application/json' }, opts.headers || {});
    if (token) headers.Authorization = 'Bearer ' + token;
    return fetch(base() + path, { method: opts.method || 'GET', headers: headers, body: opts.body ? JSON.stringify(opts.body) : undefined, credentials: 'omit' }).then(function (r) {
      return r.text().then(function (t) {
        var data = null; try { data = t ? JSON.parse(t) : null; } catch (e) { data = null; }
        if (!r.ok) { var err = new Error((data && (data.msg || data.message || data.error_description || data.error)) || ('Request failed (' + r.status + ')')); err.status = r.status; err.code = data && (data.error_code || data.code); err.data = data; throw err; }
        return data;
      });
    });
  }
  function keep(s) { BS.set('session', { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: Math.floor(Date.now() / 1000) + (+s.expires_in || 3600), user: s.user || (A.session() || {}).user || null }); }
  /* Sign-in links and Google send the member back to this same page. */
  function back() { return location.origin + location.pathname; }
  function drop() { try { localStorage.removeItem('bs:session'); } catch (e) { /* nothing kept */ } }

  /* A token that is still good, renewed when it is about to run out. A session that can no longer be renewed is dropped. */
  var renewing = null;
  A.token = function () {
    var s = A.session();
    if (!s) return Promise.reject(new Error('not signed in'));
    if (s.expires_at - 60 > Date.now() / 1000) return Promise.resolve(s.access_token);
    if (!renewing) {
      renewing = call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.refresh_token } }).then(function (n) { keep(n); renewing = null; return n.access_token; },
        function (e) { renewing = null; if (e.status === 400 || e.status === 401) { drop(); BS.toast('Your sign-in ran out. Sign in again to keep saving.'); } throw e; });
    }
    return renewing;
  };

  /* Sends a sign-in link to an existing account. It never makes an account: sign-up is its own screen, with the Terms line. */
  A.sendLink = function (email) {
    return call('/auth/v1/otp?redirect_to=' + encodeURIComponent(back()), { method: 'POST', body: { email: email, create_user: false } }).then(function () { return { ok: true, state: 'link' }; },
      function (e) {
        var m = String((e && e.message) || '') + ' ' + String((e && e.code) || '');
        if (e.status === 429) return { ok: false, error: 'Too many sign-in emails just now. Wait a few minutes and try again.' };
        if (/signups? not allowed|otp_disabled|user not found|not found/i.test(m)) return { ok: false, error: 'No Bidly account uses that email. Sign up free first.' };
        return { ok: false, error: plain(e, 'That did not work. Try again.') };
      });
  };

  /* Sign in with Google, through the same account service. Google sends the member back here with the
     session in the address, which boot() below reads exactly as it reads a sign-in link. */
  A.google = function (hash) {
    if (!A.ready()) return false;
    var h = hash || location.hash || '#/';
    if (!/^#\/(signup|signin|welcome)/.test(h)) A.rememberPlace(h);   // on those screens the place was kept when they opened
    location.href = base() + '/auth/v1/authorize?provider=google&redirect_to=' + encodeURIComponent(back());
    return true;
  };

  A.signOut = function () {
    var s = A.session(); drop();
    if (!s) return Promise.resolve();
    return call('/auth/v1/logout', { method: 'POST' }, s.access_token).catch(function () { /* the device is signed out either way */ });
  };
  /* A session from email + password: kept the same way, with the email remembered. */
  function keepPassword(s) {
    var u = s.user || {};
    keep(Object.assign({}, s, { user: u.id ? { id: u.id, email: u.email } : null }));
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
    return call('/auth/v1/signup?redirect_to=' + encodeURIComponent(back()), { method: 'POST', body: { email: email, password: password } }).then(function (d) {
      if (d && d.access_token) { keepPassword(d); return A.pull().then(function () { A.applyConsent(); return { ok: true, state: 'in' }; }); }
      return { ok: true, state: 'confirm' };
    }, function (e) { return { ok: false, error: plain(e, 'That did not work. Try again.') }; });
  };
  /* Sign in with email and password. Resolves { ok, error }. */
  A.signInPassword = function (email, password) {
    if (!A.ready()) return Promise.resolve({ ok: false, error: 'Sign-in is not available just now.' });
    return call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email: email, password: password } }).then(function (d) {
      if (!d || !d.access_token) throw new Error('No session came back.');
      keepPassword(d); return A.pull().then(function () { A.applyConsent(); return { ok: true }; });
    }).catch(function (e) { return { ok: false, error: plain(e, 'That did not work. Try again.') }; });
  };
  A.email = function () { var s = A.session(); return (s && s.user && s.user.email) || BS.get('email', ''); };

  // ── coming back to the same place after Google or an emailed link ──
  /* Before leaving for Google (or sending a link), remember where the visitor was. After the account service sends
     them back (boot() reads the session and sets the address to #/), the app goes back there (app.js start). */
  var NEXT = 'bs:next';
  A.rememberPlace = function (hash) {
    try { localStorage.setItem(NEXT, JSON.stringify({ h: String(hash || '#/'), at: Date.now() })); } catch (e) { /* nothing kept */ }
  };
  /* Batch E: is a place already waiting (made in the last 30 minutes)? The first-use question keeps the first one. */
  A.hasPlace = function () {
    try { var v = JSON.parse(localStorage.getItem(NEXT) || 'null'); return !!(v && v.h && Date.now() - v.at < 30 * 60 * 1000); } catch (e) { return false; }
  };
  A.takePlace = function () {
    try {
      var v = JSON.parse(localStorage.getItem(NEXT) || 'null'); localStorage.removeItem(NEXT);
      if (v && v.h && Date.now() - v.at < 30 * 60 * 1000 && /^#\//.test(v.h) && !/^#\/(signup|signin|welcome)/.test(v.h)) return v.h;
    } catch (e) { /* nothing kept */ }
    return '';
  };

  // ── the member's agreement (batch E: CASL, PIPEDA, UK GDPR) ──
  /* Making an account needs a tick: "I agree to the Terms and the Privacy Notice" (never ticked for them). News and alert
     emails are a second, separate tick, also never ticked for them, and can be changed in Settings. What is kept is
     prefs.consent in the member's account (user_state "prefs", where their settings already are):
       { terms: the version agreed to (BS.LEGAL.version), at: when they ticked it, marketing: true or false,
         marketing_at: when that choice was made, how: 'signup' or 'first-use' }
     Before the account exists (sign-up page) the ticks wait on this device (consent_pending) and are written to the
     account as soon as it is signed in. A signed-in member without an agreement to the current version is asked on
     their first use (app.js sends them to #/consent). The news tick sends nothing: Bidly sends no news or alert emails. */
  var PENDING = 'consent_pending', PENDING_MS = 24 * 3600 * 1000;
  A.consent = function () { var p = BS.get('prefs', {}) || {}; return p.consent && typeof p.consent === 'object' ? p.consent : null; };
  A.consentOk = function () { var c = A.consent(); return !!(c && c.terms === BS.LEGAL.version && c.at); };
  A.needsConsent = function () { return A.signedIn() && !BS.ex && !A.consentOk(); };
  function write(marketing, at, how) {
    var p = BS.get('prefs', {}) || {}, old = p.consent || {}, m = marketing === true;
    p = Object.assign({}, p, { consent: { terms: BS.LEGAL.version, at: at, marketing: m, marketing_at: old.marketing === m && old.marketing_at ? old.marketing_at : at, how: how } });
    BS.set('prefs', p);   // goes to the account with the rest of prefs
    return p.consent;
  }
  /* Ticked on the sign-up page, before the account exists: kept on this device until the account is signed in. */
  A.holdConsent = function (marketing) { BS.set(PENDING, { terms: BS.LEGAL.version, at: new Date().toISOString(), marketing: marketing === true }); };
  /* Signed in: a tick waiting on this device (made in the last day, for the current version) is written to the account. */
  A.applyConsent = function () {
    var w = BS.get(PENDING, null);
    if (!w || !A.signedIn()) return false;
    try { localStorage.removeItem('bs:' + PENDING); } catch (e) { /* nothing kept */ }
    if (w.terms !== BS.LEGAL.version || !(Date.now() - Date.parse(w.at) < PENDING_MS) || A.consentOk()) return false;
    write(w.marketing, w.at, 'signup');
    return true;
  };
  /* Ticked on the first-use screen (#/consent), signed in. */
  A.recordConsent = function (marketing) { return write(marketing, new Date().toISOString(), 'first-use'); };
  /* Settings: news and alert emails on or off. Only the choice and its time change. */
  A.setMarketing = function (on) {
    var c = A.consent(); if (!c) return null;
    var p = BS.get('prefs', {}) || {};
    p = Object.assign({}, p, { consent: Object.assign({}, c, { marketing: on === true, marketing_at: new Date().toISOString() }) });
    BS.set('prefs', p);
    return p.consent;
  };

  A.deleteAccount = function () { return A.token().then(function (t) { return call('/rest/v1/rpc/delete_my_account', { method: 'POST', body: {} }, t); }).then(drop); };

  /* Batch J: the member's own plan (a database call) and the billing functions, with a token that is still good. */
  A.rpc = function (name, body) { return A.token().then(function (t) { return call('/rest/v1/rpc/' + name, { method: 'POST', body: body || {} }, t); }); };
  A.fn = function (name, body) { return A.token().then(function (t) { return call('/functions/v1/' + name, { method: 'POST', body: body || {} }, t); }); };

  // ── keeping things across devices ──
  function push(name) {
    if (!A.signedIn() || !syncs(name)) return Promise.resolve();
    var value = BS.get(name, null), s = A.session();
    if (value == null || !s.user) return Promise.resolve();
    return A.token().then(function (t) {
      return call('/rest/v1/user_state?on_conflict=user_id,key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: { user_id: s.user.id, key: name, value: value, updated_at: new Date().toISOString() } }, t);
    }).catch(function () { /* kept on the device; sent again at the next change */ });
  }
  /* Called by BS.set after every change. Waits a moment so a run of taps is one save. */
  A.changed = function (name) {
    if (quiet || !syncs(name) || !A.signedIn()) return;
    clearTimeout(timers[name]); timers[name] = setTimeout(function () { push(name); }, 600);
  };
  /* What the account holds wins; anything only this device holds is sent up, so nothing set before joining is lost. */
  A.pull = function () {
    if (!A.signedIn()) return Promise.resolve();
    return A.token().then(function (t) { return call('/rest/v1/user_state?select=key,value', {}, t); }).then(function (rows) {
      var have = {};
      quiet = true;
      (rows || []).forEach(function (r) { if (syncs(r.key)) { have[r.key] = 1; BS.set(r.key, r.value); } });
      quiet = false;
      return Promise.all(SYNCED.filter(function (k) { return syncs(k) && !have[k]; }).map(push));
    }).catch(function () { quiet = false; });
  };

  /* Runs before the first page is drawn. A sign-in link lands here with the session in the address. */
  A.boot = function () {
    if (!A.ready()) return Promise.resolve();
    var h = location.hash || '';
    if (h.indexOf('access_token=') >= 0 || h.indexOf('error_description=') >= 0) {
      var q = {}; h.replace(/^#\/?/, '').split('&').forEach(function (kv) { var p = kv.split('='); q[p[0]] = decodeURIComponent((p[1] || '').replace(/\+/g, ' ')); });
      history.replaceState(null, '', location.pathname + '#/');
      if (q.error_description) { BS.note = q.error_description; history.replaceState(null, '', location.pathname + '#/signin'); return Promise.resolve(); }
      keep(q);
      return call('/auth/v1/user', {}, q.access_token).then(function (u) {
        var s = A.session(); s.user = { id: u.id, email: u.email }; BS.set('session', s);
        BS.set('email', u.email); BS.set('seen', true); BS.note = 'You are signed in as ' + u.email;
        return A.pull().then(function () { A.applyConsent(); });
      }).catch(function () { drop(); BS.note = 'That sign-in link did not work. Ask for a new one.'; history.replaceState(null, '', location.pathname + '#/signin'); });
    }
    return A.signedIn() ? A.pull().then(function () { A.applyConsent(); }) : Promise.resolve();
  };
})();
