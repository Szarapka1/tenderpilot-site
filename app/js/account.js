/* Bidly accounts: sign in with Google or by a link sent to the member's email, and keep what they set across devices.
   Talks to the Bidly database service directly. The key in config.json is the public one, made for browsers:
   every table behind it is closed except to the signed-in member's own rows. */
(function () {
  'use strict';
  var BS = window.BS;
  var SYNCED = ['prefs', 'saved', 'briefs', 'follow', 'watch', 'labour', 'estimate', 'compare', 'pro'];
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
        if (!r.ok) { var err = new Error((data && (data.msg || data.message || data.error_description || data.error)) || ('Request failed (' + r.status + ')')); err.status = r.status; throw err; }
        return data;
      });
    });
  }
  function keep(s) { BS.set('session', { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: Math.floor(Date.now() / 1000) + (+s.expires_in || 3600), user: s.user || (A.session() || {}).user || null }); }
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

  /* Sends the sign-in link. The same link makes the account the first time. */
  A.sendLink = function (email) {
    var back = location.origin + location.pathname;
    return call('/auth/v1/otp?redirect_to=' + encodeURIComponent(back), { method: 'POST', body: { email: email, create_user: true } }).then(function () { return { ok: true, state: 'link' }; },
      function (e) { return { ok: false, error: e.status === 429 ? 'Too many sign-in emails just now. Wait a few minutes and try again.' : e.message }; });
  };

  /* Sign in with Google, through the same account service. Google sends the member back here with the
     session in the address, which boot() below reads exactly as it reads a sign-in link. */
  A.google = function () {
    if (!A.ready()) return false;
    var back = location.origin + location.pathname;
    location.href = base() + '/auth/v1/authorize?provider=google&redirect_to=' + encodeURIComponent(back);
    return true;
  };

  A.signOut = function () {
    var s = A.session(); drop();
    if (!s) return Promise.resolve();
    return call('/auth/v1/logout', { method: 'POST' }, s.access_token).catch(function () { /* the device is signed out either way */ });
  };
  A.deleteAccount = function () { return A.token().then(function (t) { return call('/rest/v1/rpc/delete_my_account', { method: 'POST', body: {} }, t); }).then(drop); };

  // ── keeping things across devices ──
  function push(name) {
    if (!A.signedIn() || SYNCED.indexOf(name) < 0) return Promise.resolve();
    var value = BS.get(name, null), s = A.session();
    if (value == null || !s.user) return Promise.resolve();
    return A.token().then(function (t) {
      return call('/rest/v1/user_state?on_conflict=user_id,key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: { user_id: s.user.id, key: name, value: value, updated_at: new Date().toISOString() } }, t);
    }).catch(function () { /* kept on the device; sent again at the next change */ });
  }
  /* Called by BS.set after every change. Waits a moment so a run of taps is one save. */
  A.changed = function (name) {
    if (quiet || SYNCED.indexOf(name) < 0 || !A.signedIn()) return;
    clearTimeout(timers[name]); timers[name] = setTimeout(function () { push(name); }, 600);
  };
  /* What the account holds wins; anything only this device holds is sent up, so nothing set before joining is lost. */
  A.pull = function () {
    if (!A.signedIn()) return Promise.resolve();
    return A.token().then(function (t) { return call('/rest/v1/user_state?select=key,value', {}, t); }).then(function (rows) {
      var have = {};
      quiet = true;
      (rows || []).forEach(function (r) { if (SYNCED.indexOf(r.key) >= 0) { have[r.key] = 1; BS.set(r.key, r.value); } });
      quiet = false;
      return Promise.all(SYNCED.filter(function (k) { return !have[k]; }).map(push));
    }).catch(function () { quiet = false; });
  };

  /* Runs before the first page is drawn. A sign-in link lands here with the session in the address. */
  A.boot = function () {
    if (!A.ready()) return Promise.resolve();
    var h = location.hash || '';
    if (h.indexOf('access_token=') >= 0 || h.indexOf('error_description=') >= 0) {
      var q = {}; h.replace(/^#\/?/, '').split('&').forEach(function (kv) { var p = kv.split('='); q[p[0]] = decodeURIComponent((p[1] || '').replace(/\+/g, ' ')); });
      history.replaceState(null, '', location.pathname + '#/');
      if (q.error_description) { BS.note = q.error_description; history.replaceState(null, '', location.pathname + '#/join'); return Promise.resolve(); }
      keep(q);
      return call('/auth/v1/user', {}, q.access_token).then(function (u) {
        var s = A.session(); s.user = { id: u.id, email: u.email }; BS.set('session', s);
        BS.set('email', u.email); BS.set('seen', true); BS.note = 'You are signed in as ' + u.email;
        return A.pull();
      }).catch(function () { drop(); BS.note = 'That sign-in link did not work. Ask for a new one.'; history.replaceState(null, '', location.pathname + '#/join'); });
    }
    return A.signedIn() ? A.pull() : Promise.resolve();
  };
})();
