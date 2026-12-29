/* Nudge AI client for Bidly. Tunnelled through Nudge's gateway (contract DRAFT, pending the real one).
   See design/bidly/NUDGE-AI-SPEC.md.

   BS.ai.nudgeAI(kind, tenderId, payload) -> Promise (never rejects) of
     { state, ok, text, cached, extra, why }
       state 'ok'          the gateway answered: text is "Nudge's note" (an opinion, never a fact about the tender)
       state 'off'         ai_enabled false or no gateway address: plain code only, nothing extra shown
       state 'signed-out'  not signed in: plain code only, nothing extra shown
       state 'not-allowed' signed in but not one of the accounts it is open to: plain code + extra "Smarter answers coming"
       state 'busy'        gateway error, timeout, 429 or 503: show "Nudge is busy, try again" + Retry; plain code stays
       state 'refused'     not an AI job (counts, filters, matching, reminders, sums): nothing is sent

   Router rule: only three kinds ever reach the gateway:
     'understand' free text the plain-code reader could not turn into a search, count, reminder or sum
     'explain'    a plain-English explanation of one tender's requirements
     'checklist'  wording for one tender's bid checklist
   Counts, filters, matching, reminders and calculations are answered in plain code (nudge/*.js, reader.js).

   What is sent: { app:'bidly', kind, tender_id, payload:{ text (the visitor's own typed words, max 500 chars),
   tender (that tender's published fields only) }, user_text_is_untrusted:true } with the visitor's Supabase access
   token as Authorization: Bearer. Never the profile, saved bids, email, other visitors' data or any other key.

   Config (config.json): ai_enabled (default false), ai_gateway_url (default ''), ai_advisor_url.
   Who may use it is never in config.json, which anyone can read (28 Dec 2026: the ai_allowlist field is gone, and one put
   back is ignored). The app asks Bidly's own function (ai_advisor_url?may=1, with the member's token), which holds the
   list on the server and answers yes or no. That only decides what the screen offers: every request is checked there again. */
(function (root) {
  'use strict';
  var BS = root.BS = root.BS || {};
  var AI = {};
  AI.KINDS = ['understand', 'explain', 'checklist'];
  AI.TIMEOUT_MS = 20000;
  AI.MAX_TEXT = 500;
  AI.SMARTER = 'Smarter answers coming';
  AI.BUSY = 'Nudge is busy, try again';
  AI.LABEL = 'Nudge\u2019s note';
  /* The published fields of a tender that may be sent. */
  AI.TENDER_FIELDS = ['id', 'title', 'buyer', 'buyer_kind', 'regions', 'trades', 'value', 'deadline', 'published', 'method', 'sme', 'lots', 'description', 'url', 'overseas'];
  var CACHE_KEY = 'nudge-ai-cache', USAGE_KEY = 'nudge-ai-usage', CACHE_MAX = 60;

  // ── config ──
  var cfg = { enabled: false, url: '', advisor: '' };
  var https = function (u) { return typeof u === 'string' && /^https:\/\//.test(u.trim()) ? u.trim() : ''; };
  AI.configure = function (c) {
    c = c || {};
    cfg = {
      enabled: c.ai_enabled === true,
      url: typeof c.ai_gateway_url === 'string' && /^https:\/\//.test(c.ai_gateway_url.trim()) ? c.ai_gateway_url.trim() : '',
      advisor: https(c.ai_advisor_url)   // batch E: Bidly's own edge function for "Our read" (out/ai-advisor), https only
    };
    may = { who: '', at: 0, p: null };
    return AI.config();
  };
  AI.config = function () { return { enabled: cfg.enabled, url: cfg.url, advisorUrl: cfg.advisor }; };
  AI.switchedOn = function () { return !!(cfg.enabled && cfg.url); };
  /* Batch E: the "Our read" advisor is on only when ai_enabled is true AND ai_advisor_url is set (https). The shipped
     config has ai_enabled false: then nothing about it is drawn and nothing is sent. */
  AI.advisorOn = function () { return !!(cfg.enabled && cfg.advisor); };
  AI.advisorUrl = function () { return AI.advisorOn() ? cfg.advisor : ''; };

  // ── who is asking ──
  function auth() { return BS.auth || null; }
  function signedIn() { var a = auth(); return !!(a && a.signedIn && a.signedIn()); }
  function email() {
    var a = auth(), s = a && a.session ? a.session() : null;
    return String((s && s.user && s.user.email) || (BS.get ? BS.get('email', '') : '') || '').trim().toLowerCase();
  }
  /* May this signed-in account use it? Asked of Bidly's function once in 10 minutes. Resolves true or false; no answer is false. */
  var may = { who: '', at: 0, p: null };
  AI.MAY_MS = 600000;
  AI.allowed = function () {
    var e = email();
    if (!cfg.enabled || !cfg.advisor || !e || !signedIn()) return Promise.resolve(false);
    if (may.p && may.who === e && Date.now() - may.at < AI.MAY_MS) return may.p;
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, timer = ctl ? setTimeout(function () { ctl.abort(); }, 10000) : null, mine = { who: e, at: Date.now(), p: null };
    mine.p = auth().token().then(function (tok) {
      return fetch(cfg.advisor + '?may=1', { method: 'GET', headers: { Authorization: 'Bearer ' + tok }, credentials: 'omit', signal: ctl ? ctl.signal : undefined });
    }).then(function (r) { if (r.status !== 200) throw new Error(r.status); return r.json(); }).then(function (j) { return !!j && j.ok === true && j.may === true; })
      .catch(function () { if (may === mine) may = { who: '', at: 0, p: null }; return false; }).then(function (y) { clearTimeout(timer); return y; });
    may = mine;
    return mine.p;
  };
  /* What the screen should offer right now: 'off' | 'signed-out' | 'not-allowed' | 'on'. */
  AI.status = function () {
    if (!AI.switchedOn()) return Promise.resolve('off');
    if (!signedIn()) return Promise.resolve('signed-out');
    return AI.allowed().then(function (y) { return y ? 'on' : 'not-allowed'; });
  };

  /* The same for the advisor: 'off' | 'signed-out' | 'not-allowed' | 'on'. The edge function checks the account again. */
  AI.advisorStatus = function () {
    if (!AI.advisorOn()) return Promise.resolve('off');
    if (!signedIn()) return Promise.resolve('signed-out');
    return AI.allowed().then(function (y) { return y ? 'on' : 'not-allowed'; });
  };

  // ── cache: memory, then this device ──
  AI.hash = function (s) {   // FNV-1a 32 bit
    var h = 0x811c9dc5; s = String(s);
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return ('0000000' + h.toString(16)).slice(-8);
  };
  AI.normText = function (s) { return String(s || '').toLowerCase().replace(/[^a-z0-9£%.\s]/g, ' ').replace(/\s+/g, ' ').trim(); };
  AI.key = function (kind, tenderId, text) { return 'n2|' + kind + '|' + (tenderId || '-') + '|' + AI.hash(AI.normText(text)); };
  var mem = {};
  function stored() { try { return (BS.get && BS.get(CACHE_KEY, {})) || {}; } catch (e) { return {}; } }
  function cacheGet(k) {
    if (mem[k]) return mem[k];
    var s = stored()[k]; if (s && typeof s.text === 'string') { mem[k] = s; return s; }
    return null;
  }
  function cachePut(k, v) {
    mem[k] = v;
    var s = stored(); s[k] = v;
    var keys = Object.keys(s).sort(function (a, b) { return (s[a].at || '').localeCompare(s[b].at || ''); });
    while (keys.length > CACHE_MAX) delete s[keys.shift()];
    if (BS.set) BS.set(CACHE_KEY, s);
  }
  AI.clearCache = function () { mem = {}; try { localStorage.removeItem('bs:' + CACHE_KEY); } catch (e) { /* nothing kept */ } };

  // ── usage counter: numbers only (no text, no email, no tender), kept on this device ──
  var USAGE_FIELDS = ['sent', 'ok', 'cached', 'busy', 'timeout', 'refused', 'off', 'signed_out', 'not_allowed'];
  function today() { return new Date().toISOString().slice(0, 10); }
  AI.count = function (what) {
    if (USAGE_FIELDS.indexOf(what) < 0) return;
    var u = (BS.get && BS.get(USAGE_KEY, {})) || {}, d = today();
    u[d] = u[d] || {}; u[d][what] = (u[d][what] || 0) + 1;
    var days = Object.keys(u).sort(); while (days.length > 14) delete u[days.shift()];
    if (BS.set) BS.set(USAGE_KEY, u);
  };
  /* { day: { sent, ok, cached, busy, timeout, refused, off, signed_out, not_allowed } } for the last 14 days. */
  AI.usage = function () { return JSON.parse(JSON.stringify((BS.get && BS.get(USAGE_KEY, {})) || {})); };
  AI.usageToday = function () { var u = AI.usage()[today()] || {}; var o = {}; USAGE_FIELDS.forEach(function (f) { o[f] = u[f] || 0; }); return o; };

  // ── what may be sent ──
  function tenderFields(tenderId) {
    if (!tenderId) return null;
    var t = ((BS.data && BS.data.tenders) || []).filter(function (x) { return x.id === tenderId; })[0];
    if (!t) return null;
    var o = {}; AI.TENDER_FIELDS.forEach(function (f) { if (t[f] !== undefined) o[f] = t[f]; });
    return o;
  }
  /* Only the visitor's typed words and the tender's published fields; anything else in payload is dropped. */
  AI.body = function (kind, tenderId, payload) {
    var text = String((payload && payload.text) || '').slice(0, AI.MAX_TEXT);
    return { app: 'bidly', kind: kind, tender_id: tenderId || null, payload: { text: text, tender: tenderFields(tenderId) }, user_text_is_untrusted: true };
  };

  function result(state, o) { return Object.assign({ state: state, ok: state === 'ok', text: '', cached: false, extra: '', why: '' }, o || {}); }
  AI.sent = 0;   // requests actually sent in this page (tests read it)

  AI.nudgeAI = function (kind, tenderId, payload) {
    if (AI.KINDS.indexOf(kind) < 0) { AI.count('refused'); return Promise.resolve(result('refused', { why: 'Not an AI job: plain code answers this.' })); }
    if (!AI.switchedOn()) { AI.count('off'); return Promise.resolve(result('off')); }
    if (!signedIn()) { AI.count('signed_out'); return Promise.resolve(result('signed-out')); }
    return AI.allowed().then(function (yes) {
      if (!yes) { AI.count('not_allowed'); return result('not-allowed', { extra: AI.SMARTER }); }
      var body = AI.body(kind, tenderId, payload), key = AI.key(kind, tenderId, body.payload.text);
      var hit = cacheGet(key);
      if (hit) { AI.count('cached'); return result('ok', { text: hit.text, cached: true, at: hit.at }); }
      return send(body).then(function (j) {
        cachePut(key, { text: j.text, at: new Date().toISOString() });
        AI.count('ok');
        return result('ok', { text: j.text, cached: !!j.cached });
      }, function (e) {
        AI.count(e && e.timeout ? 'timeout' : 'busy');
        return result('busy', { extra: AI.BUSY, why: (e && e.message) || 'error', status: (e && e.status) || 0 });
      });
    }).catch(function (e) { AI.count('busy'); return result('busy', { extra: AI.BUSY, why: (e && e.message) || 'error' }); });
  };

  function send(body) {
    return auth().token().then(function (tok) {
      var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, timer, timedOut = false;
      var timeout = new Promise(function (res, rej) { timer = setTimeout(function () { timedOut = true; if (ctl) ctl.abort(); var e = new Error('timeout'); e.timeout = true; rej(e); }, AI.TIMEOUT_MS); });
      AI.sent++; AI.count('sent');
      var req = fetch(cfg.url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify(body), credentials: 'omit', signal: ctl ? ctl.signal : undefined })
        .then(function (r) {
          if (!r.ok) { var e = new Error(r.status === 429 || r.status === 503 ? 'busy (' + r.status + ')' : 'gateway error (' + r.status + ')'); e.status = r.status; throw e; }
          return r.json();
        }).then(function (j) {
          if (!j || j.ok !== true || typeof j.text !== 'string' || !j.text.trim()) throw new Error('no answer');
          return { text: j.text.trim().slice(0, 4000), cached: j.cached === true };
        }, function (e) { if (timedOut) { var t = new Error('timeout'); t.timeout = true; throw t; } throw e; });
      return Promise.race([req, timeout]).then(function (v) { clearTimeout(timer); return v; }, function (e) { clearTimeout(timer); throw e; });
    });
  }

  BS.ai = AI;
  if (typeof module !== 'undefined' && module.exports) module.exports = AI;
})(typeof window !== 'undefined' ? window : globalThis);
