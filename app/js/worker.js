/* The Bidly Worker: the AI part of "Ask Bidly". SWITCHED OFF.
   Only requests the router (js/router.js) cannot answer in plain code come here: interpretation, reasoning,
   summaries. In this build the Worker never sends anything anywhere. It says "The AI assistant is not switched on
   yet" and gives no answer of its own. Nothing here may be switched on until Shane has approved the cost in
   writing (design/bidly/WORKER-SPEC.md).

   Isolation: the Worker can only ever see Bidly's own public tender data (tenders, awards, buyers, as published)
   and the visitor's own saved items and profile. It has no route to anything else: not the visitor's email, not
   other keys on the device, and nothing about Nudge, Shane or his family (none of which exists in this app). */
(function (root) {
  'use strict';
  var W = {};

  /* Where the Worker would send a question: its OWN endpoint (a Bidly-only server function with its own key and
     its own spending cap), never the company agent, never Nudge. Empty = switched off. */
  W.CONFIG = Object.freeze({ endpoint: '', model: '', approvedBy: '', approvedOn: '' });

  // ── the budget (enforced again on the server; these are the client's copies) ──
  W.USER_DAILY_TOKENS = 12000;        // per signed-in visitor per UK day: about 6 typical questions
  W.GLOBAL_DAILY_TOKENS = 600000;     // the whole of Bidly per UK day: the hard ceiling on spend
  W.MAX_INPUT_TOKENS = 2500;          // per question: the question plus the data sent with it
  W.MAX_OUTPUT_TOKENS = 500;          // per answer
  W.CACHE_DAYS = 7;                   // a shared answer is reused until the data changes or this many days pass
  W.UNAVAILABLE = 'The AI assistant is not switched on yet';

  /* On only when an endpoint is set AND Shane's approval is recorded. Even then this build has no code that sends:
     switching on needs the server function in WORKER-SPEC.md, built and approved. */
  W.isOn = function () { return !!(W.CONFIG.endpoint && W.CONFIG.approvedBy && W.CONFIG.approvedOn); };

  // ── the shared cache key: the same question on the same data gets the same, already-paid-for answer ──
  var STOP = /\b(please|pls|can you|could you|would you|bidly|me|the|a|an|for|of|on|to|and|i|my|is|are|what|whats|tell|show|give)\b/g;
  W.normalise = function (q) {
    return String(q || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9£%.\s]/g, ' ').replace(STOP, ' ').replace(/\s+/g, ' ').trim();
  };
  W.dataVersion = function () { var BS = root.BS; return (BS && BS.data && BS.data.meta && BS.data.meta.updated) || 'unknown'; };
  W.cacheKey = function (q, version) { return 'w1|' + (version || W.dataVersion()) + '|' + W.normalise(q); };
  /* The shared cache lives on the server (one answer serves every visitor). This is only the browser's copy of
     answers it was given; in this build it is always empty because nothing is ever asked. */
  W.cache = new Map();

  // ── what the Worker may see: an allow-list, nothing else ──
  W.TENDER_FIELDS = ['id', 'title', 'buyer', 'buyer_kind', 'regions', 'trades', 'value', 'deadline', 'published', 'method', 'sme', 'lots', 'description', 'url', 'overseas'];
  W.AWARD_FIELDS = ['id', 'title', 'buyer', 'regions', 'trades', 'value', 'counted', 'framework', 'date', 'suppliers', 'method', 'url'];
  W.SAVED_FIELDS = ['status', 'shortlist', 'archived'];
  W.PROFILE_FIELDS = ['trades', 'areas', 'min', 'max'];
  function pick(o, keys) { var r = {}; keys.forEach(function (k) { if (o && o[k] !== undefined) r[k] = k === 'description' ? String(o[k]).slice(0, 1200) : o[k]; }); return r; }
  /* scope: { tenderId?, awardIds? }. Reads BS.data (public notices), BS.saved() and BS.prefs() and nothing else:
     no localStorage key, no email, no account, no config. */
  W.context = function (question, scope) {
    var BS = root.BS || {}, data = BS.data || {}; scope = scope || {};
    var t = scope.tenderId && (data.tenders || []).filter(function (x) { return x.id === scope.tenderId; })[0];
    var aw = (scope.awardIds || []).map(function (id) { return (data.awards || []).filter(function (x) { return x.id === id; })[0]; }).filter(Boolean).slice(0, 10);
    var saved = BS.saved ? BS.saved() : {}, prefs = BS.prefs ? BS.prefs() : {};
    return {
      question: String(question || '').slice(0, 500),
      data_version: W.dataVersion(),
      tender: t ? pick(t, W.TENDER_FIELDS) : null,
      awards: aw.map(function (a) { return pick(a, W.AWARD_FIELDS); }),
      my_saved: Object.keys(saved).slice(0, 50).map(function (id) { var r = pick(saved[id], W.SAVED_FIELDS); r.id = id; return r; }),
      my_profile: pick(prefs, W.PROFILE_FIELDS)
    };
  };
  W.estimateTokens = function (obj) { return Math.ceil(JSON.stringify(obj).length / 4); };

  // ── the visitor's own daily allowance (the server keeps the real count and the global cap) ──
  function day() { return new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/London' }); }
  W.usage = function () {
    var BS = root.BS, u = BS && BS.get ? BS.get('worker-usage', null) : null;
    return u && u.day === day() ? u : { day: day(), tokens: 0 };
  };
  W.budget = function () { var u = W.usage(); return { day: u.day, used: u.tokens, left: Math.max(0, W.USER_DAILY_TOKENS - u.tokens), userCap: W.USER_DAILY_TOKENS, globalCap: W.GLOBAL_DAILY_TOKENS }; };

  /* Ask the Worker. Always resolves; never throws; never invents. In this build it never sends anything:
     { available: false, sent: false, text: W.UNAVAILABLE, answer: null, ... } */
  W.ask = function (question, scope) {
    var key = W.cacheKey(question), ctx = W.context(question, scope), est = Math.min(W.estimateTokens(ctx), W.MAX_INPUT_TOKENS) + W.MAX_OUTPUT_TOKENS;
    var off = { available: false, sent: false, answer: null, text: W.UNAVAILABLE, cacheKey: key, estimatedTokens: est, budget: W.budget() };
    if (!W.isOn()) { off.why = 'No AI service is connected and its cost has not been approved, so nothing was sent anywhere and no AI tokens were used.'; return Promise.resolve(off); }
    if (W.cache.has(key)) return Promise.resolve(Object.assign({}, W.cache.get(key), { cached: true }));
    if (W.budget().left < est) { off.why = 'Today\u2019s allowance for the AI assistant is used up. It resets at midnight UK time.'; return Promise.resolve(off); }
    // Switching on means building the server function described in WORKER-SPEC.md. Until then: still off.
    off.why = 'The AI assistant is approved but not built into this version, so nothing was sent.';
    return Promise.resolve(off);
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = W;
  if (root.BS) root.BS.worker = W;
})(typeof window !== 'undefined' ? window : this);
