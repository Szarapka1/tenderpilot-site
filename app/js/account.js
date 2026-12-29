/* Bidly accounts (Supabase): sign up or in with Google, the only way in (28 Dec 2026: passwords and emailed links are gone, the
   account service could not email customers); keep what the member sets across devices (user_state); come back to the same
   place after Google; alert emails on or off; delete the account.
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
    return fetch(base() + path, { method: opts.method || 'GET', headers: headers, body: opts.body ? JSON.stringify(opts.body) : undefined, credentials: 'omit', keepalive: opts.keepalive === true }).then(function (r) {
      return r.text().then(function (t) {
        var data = null; try { data = t ? JSON.parse(t) : null; } catch (e) { data = null; }
        if (!r.ok) { var err = new Error((data && (data.msg || data.message || data.error_description || data.error)) || ('Request failed (' + r.status + ')')); err.status = r.status; err.code = data && (data.error_code || data.code); err.data = data; throw err; }
        return data;
      });
    });
  }
  function keep(s) { BS.set('session', { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: Math.floor(Date.now() / 1000) + (+s.expires_in || 3600), user: s.user || (A.session() || {}).user || null }); }
  /* Google sends the member back to this same page. */
  function back() { return location.origin + location.pathname; }
  function drop() { try { localStorage.removeItem('bs:session'); } catch (e) { /* nothing kept */ } }

  /* A token that is still good, renewed when it is about to run out. A session that can no longer be renewed is dropped. */
  var renewing = null;
  A.token = function () {
    var s = A.session();
    if (!s) return Promise.reject(new Error('not signed in'));
    if (s.expires_at - 60 > Date.now() / 1000) return Promise.resolve(s.access_token);
    if (!renewing) {
      renewing = call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.refresh_token } }).then(function (n) { if (A.session()) keep(n); renewing = null; return n.access_token; },
        function (e) { renewing = null; if (e.status === 400 || e.status === 401) { drop(); BS.toast('Your sign-in ran out. Sign in again to keep saving.'); } throw e; });
    }
    return renewing;
  };

  /* Sign in with Google, through the same account service. Google sends the member back here with the
     session in the address, which boot() below reads. */
  A.google = function (hash) {
    if (!A.ready()) return false;
    var h = hash || location.hash || '#/';
    if (!/^#\/(signup|signin|welcome)/.test(h)) A.rememberPlace(h);   // on those screens the place was kept when they opened
    location.href = base() + '/auth/v1/authorize?provider=google&redirect_to=' + encodeURIComponent(back());
    return true;
  };

  A.signOut = function () {
    var s = A.session();
    if (!s) { forget([]); return Promise.resolve(); }
    /* What is not in the account yet goes up first (5 s at most); then the device is cleared, whatever happened. .left: some of it was not sent. */
    return Promise.race([flush(), new Promise(function (r) { setTimeout(r, A.SIGNOUT_MS); })]).then(function () {
      var left = Object.keys(unsent()).some(syncs), tok = (A.session() || s).access_token;
      forget([]);
      return call('/auth/v1/logout', { method: 'POST' }, tok).catch(function () { /* the device is signed out either way */ }).then(function () { return { left: left }; });
    });
  };
  A.email = function () { var s = A.session(); return (s && s.user && s.user.email) || BS.get('email', ''); };

  // ── coming back to the same place after Google ──
  /* Before leaving for Google, remember where the visitor was. After the account service sends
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
  /* Making an account needs a tick: "I agree to the Terms and the Privacy Notice" (never ticked for them). News
     emails are a second, separate tick, also never ticked for them, and can be changed in Settings. What is kept is
     prefs.consent in the member's account (user_state "prefs", where their settings already are):
       { terms: the version agreed to (BS.LEGAL.version), at: when they ticked it, marketing: true or false,
         marketing_at: when that choice was made, how: 'signup' or 'first-use' }
     Before the account exists (sign-up page) the ticks wait on this device (consent_pending) and are written to the
     account as soon as it is signed in. A signed-in member without an agreement to the current version is asked on
     their first use (app.js sends them to #/consent). The news tick sends nothing: Bidly sends no news emails yet, and alert emails have
     their own switch in Settings (alerts, below). */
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
  /* Settings: news emails on or off. Only the choice and its time change. */
  A.setMarketing = function (on) {
    var c = A.consent(); if (!c) return null;
    var p = BS.get('prefs', {}) || {};
    p = Object.assign({}, p, { consent: Object.assign({}, c, { marketing: on === true, marketing_at: new Date().toISOString() }) });
    BS.set('prefs', p);
    return p.consent;
  };

  A.deleteAccount = function () { return A.token().then(function (t) { return call('/rest/v1/rpc/delete_my_account', { method: 'POST', body: {} }, t); }).then(drop); };

  /* Alert emails (supabase/002_alerts.sql): { on, frequency: 'daily' | 'weekly', last_sent_on }. The stop link in every email works
     signed out: the code in it is the only thing sent. Resolves true when the code is a real one. */
  A.alerts = function () { return A.rpc('my_alerts'); };
  A.setAlerts = function (on, frequency) { return A.rpc('set_my_alerts', { p_on: on === true, p_frequency: frequency === 'daily' ? 'daily' : 'weekly' }); };
  A.stopAlerts = function (code) { return A.ready() ? call('/rest/v1/rpc/stop_alerts', { method: 'POST', body: { p_code: String(code || '') } }).then(function (r) { return r === true; }) : Promise.reject(new Error('not available')); };

  /* Batch J: the member's own plan (a database call) and the billing functions, with a token that is still good. */
  A.rpc = function (name, body) { return A.token().then(function (t) { return call('/rest/v1/rpc/' + name, { method: 'POST', body: body || {} }, t); }); };
  A.fn = function (name, body) { return A.token().then(function (t) { return call('/functions/v1/' + name, { method: 'POST', body: body || {} }, t); }); };

  // ── keeping things across devices ──
  /* 28 Dec 2026. Two rules, both from faults the audit found:
     1. What is kept on a device belongs to one member ("owner", their user id). Signing out clears it, and a different member
        signing in clears what an earlier one left (their saved tenders, trades and agreement to the Terms went to the next
        person's account). What a visitor set before any account existed has no owner and is still sent up.
     2. A change stays marked "unsent" until the account has it. Every start sends marked items first and never overwrites one
        with the account's older copy (a save made just before a reload, or while the service was down, was lost). */
  A.SIGNOUT_MS = 5000;
  function unsent() { return BS.get('unsent', null) || {}; }
  function mark(name) { var u = unsent(); u[name] = Date.now() + '-' + Math.random().toString(36).slice(2, 8); BS.set('unsent', u); }
  function sent(name, was) { var u = unsent(); if (u[name] === was) { delete u[name]; BS.set('unsent', u); } }   // changed again while it was on its way: still unsent
  function flush(now) { return Promise.all(Object.keys(unsent()).map(function (n) { clearTimeout(timers[n]); return push(n, now); })); }
  /* Clears what this browser keeps for a member (all but "seen", the welcome page), and the chat with Nudge. */
  function forget(but) {
    var stay = ['seen'].concat(but);
    Object.keys(timers).forEach(function (n) { clearTimeout(timers[n]); });
    try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf('bs:') === 0 && stay.indexOf(k.slice(3)) < 0) localStorage.removeItem(k); }); } catch (e) { /* nothing kept */ }
    try { sessionStorage.removeItem('bs:chat'); } catch (e) { /* nothing kept */ }
  }
  /* The member signed in owns what is on this device; anything an earlier member left is cleared first. With no owner written
     (before 28 Dec 2026), an agreement to the Terms on the device means a member left it: only a signed-in member has one. */
  function own() {
    var s = A.session(), id = s && s.user && s.user.id, was = BS.get('owner', '');
    if (!id || was === id) return;
    if (was || A.consent()) forget(['session', 'email', 'next', 'consent_pending']);
    BS.set('owner', id);
  }
  function push(name, now) {
    if (!A.signedIn() || !syncs(name)) return Promise.resolve();
    var value = BS.get(name, null), s = A.session(), was = unsent()[name], who = BS.get('owner', '');
    if (value == null || !s.user || (who && who !== s.user.id)) return Promise.resolve();
    return A.token().then(function (t) {
      return call('/rest/v1/user_state?on_conflict=user_id,key', { method: 'POST', keepalive: now === true, headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: { user_id: s.user.id, key: name, value: value, updated_at: new Date().toISOString() } }, t);
    }).then(function () { sent(name, was); }, function () { /* kept on the device and still marked unsent: sent again at the next change or start */ });
  }
  /* Called by BS.set after every change. Waits a moment so a run of taps is one save. */
  A.changed = function (name) {
    if (quiet || !syncs(name) || !A.signedIn()) return;
    mark(name);
    clearTimeout(timers[name]); timers[name] = setTimeout(function () { push(name); }, 600);
  };
  /* The page is going away (closed, reloaded, left for another app): what is unsent goes now, not after the wait. */
  window.addEventListener('pagehide', function () { flush(true); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(true); });
  window.addEventListener('online', function () { flush(); });
  /* What the account holds wins, except what is still unsent here; anything only this device holds is sent up, so nothing set before joining is lost. */
  A.pull = function () {
    if (!A.signedIn()) return Promise.resolve();
    own();
    return flush().then(A.token).then(function (t) { return call('/rest/v1/user_state?select=key,value', {}, t); }).then(function (rows) {
      var have = {}, mine = unsent();
      quiet = true;
      (rows || []).forEach(function (r) { if (syncs(r.key)) { have[r.key] = 1; if (!mine[r.key]) BS.set(r.key, r.value); } });
      quiet = false;
      return Promise.all(SYNCED.filter(function (k) { return syncs(k) && !have[k]; }).map(push));
    }).catch(function () { quiet = false; });
  };

  /* Runs before the first page is drawn. Google sends the member here with the session in the address. */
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
      }).catch(function () { drop(); BS.note = 'Google sign-in did not finish. Try again.'; history.replaceState(null, '', location.pathname + '#/signin'); });
    }
    var ses = A.session();   // signed in before owners were written: this member's own things
    if (A.signedIn() && ses.user && !BS.get('owner', '')) BS.set('owner', ses.user.id);
    return A.signedIn() ? A.pull().then(function () { A.applyConsent(); }) : Promise.resolve();
  };
})();
