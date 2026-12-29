// Bidly's "Our read" AI proxy: a Supabase edge function (Deno) between the app and Nudge's AI lane.
//
//   POST  {card, tender, retry?, attempt?}   start a job  -> the lane's 202 {ok, id, status, poll}  (id is a signed handle)
//   GET   ?may=1                            may this signed-in account use it?  200 {ok:true, may:true|false}  (no AI call)
//   GET   ?id=<handle>&wait=20               poll it      -> the lane's answer: 200 {ok:true, status:'done', json} or a refusal
//
// What it does, and why:
// - Verifies the Supabase user from the caller's access token (GET /auth/v1/user) and sends that user's email as the
//   lane's `account`. Nothing else about the user is sent: no profile, no saved bids, no other field.
// - Builds the lane request itself with advisor.js buildRequest() from the rules card (its ledger, wording and evidence)
//   and the tender notice's own published fields. The caller cannot send free instructions. With BIDLY_CARDS_URL set,
//   the card is read from Bidly's own published data/bid-cards/<f>.json, not from the caller.
// - Reads the lane key and the allowed accounts from Supabase Vault (_shared/lane-secrets.ts) and the lane's address
//   (NUDGE_AI_URL) from the function's secrets; none is ever put in a response. No account list: nobody is allowed. A job id is handed out signed for the user who started it, so nobody can poll another user's job.
// - Rate-limits per user (starts a minute, starts a day, polls a minute). In memory per instance: a fuse against a
//   runaway page, not a billing control (the lane has its own rpm fuse and allowlist).
// - Passes the lane's own status codes through. Anything not JSON from the lane becomes 502 {ok:false, code:'not_json'}.
//   The app treats everything except HTTP 200 ok:true status 'done' as "show the rules version".
//
// Secrets / env: NUDGE_AI_URL, SUPABASE_URL, SUPABASE_ANON_KEY and the server keys (provided by Supabase). Optional: BIDLY_ORIGINS (comma list, default https://bidly.guru), BIDLY_CARDS_URL,
// NUDGE_AI_KEY and AI_ACCOUNTS (used instead of Vault's), RATE_START_PER_MIN (6), RATE_START_PER_DAY (60),
// RATE_POLL_PER_MIN (40).
import '../_shared/advisor.js';
import { laneReader } from '../_shared/lane-secrets.ts';

// deno-lint-ignore no-explicit-any
const A: any = (globalThis as any).BidlyAdvisor;
// deno-lint-ignore no-explicit-any
declare const Deno: any;

export type Env = (name: string) => string | undefined;
export interface Deps { env: Env; fetch: typeof fetch; now?: () => number }

const MAX_BODY = 400_000;
const START_TIMEOUT_MS = 25_000;
const POLL_TIMEOUT_MS = 28_000;
const HANDLE_RE = /^([A-Za-z0-9-]{1,64})\.([A-Za-z0-9_-]{22})$/;
const CARD_KEYS = ['id', 'v', 'today', 'tier', 'rung', 'method', 'range', 'mid', 'n', 'confidence', 'confidence_why', 'class', 'shape', 'core', 'est', 'left_out', 'verdict', 'say', 'ledger', 'fields'];
const TENDER_KEYS = ['id', 'title', 'buyer', 'buyer_kind', 'regions', 'trades', 'method', 'lots', 'cpv', 'deadline', 'published', 'description'];
const OUT_KEYS = ['ok', 'status', 'code', 'error', 'format', 'json', 'poll_after_ms', 'escalated', 'provisional'];

const enc = new TextEncoder();
function b64url(buf: ArrayBuffer): string {
  let s = '';
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function hmac(key: string, msg: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}
async function sha1hex(s: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-1', enc.encode(s)));
  return Array.from(d).map((b) => b.toString(16).padStart(2, '0')).join('');
}
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let x = 0;
  for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}
// deno-lint-ignore no-explicit-any
function isObj(x: any): boolean { return !!x && typeof x === 'object' && !Array.isArray(x); }
// deno-lint-ignore no-explicit-any
function pick(o: any, keys: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of keys) if (o && Object.prototype.hasOwnProperty.call(o, k)) out[k] = o[k];
  return out;
}
// deno-lint-ignore no-explicit-any
function cleanCard(c: any): Record<string, unknown> | null {
  if (!isObj(c) || typeof c.id !== 'string' || !Array.isArray(c.ledger) || !isObj(c.say) || !isObj(c.evidence)) return null;
  const out = pick(c, CARD_KEYS);
  out.ledger = c.ledger.slice(0, 80);
  out.evidence = {
    used: Array.isArray(c.evidence.used) ? c.evidence.used.slice(0, A.MAX_USED) : [],
    apart: Array.isArray(c.evidence.apart) ? c.evidence.apart.slice(0, A.MAX_APART) : [],
    used_n: Number(c.evidence.used_n) || 0, apart_n: Number(c.evidence.apart_n) || 0,
  };
  return out;
}
// deno-lint-ignore no-explicit-any
function cleanRetry(r: any): Array<Record<string, string>> {
  if (!Array.isArray(r)) return [];
  return r.filter((e) => isObj(e) && A.CODES.includes(e.code)).slice(0, 8)
    .map((e) => ({ code: String(e.code), where: A.clean(e.where, 40), detail: A.clean(e.detail, 160) }));
}

export function makeHandler(deps: Deps): (req: Request) => Promise<Response> {
  const env = deps.env, now = deps.now || (() => Date.now()), secrets = laneReader(env, deps.fetch, now);
  const hits = new Map<string, number[]>();
  function limited(key: string, max: number, windowMs: number): boolean {
    const t = now(), list = (hits.get(key) || []).filter((x) => x > t - windowMs);
    if (list.length >= max) { hits.set(key, list); return true; }
    list.push(t); hits.set(key, list);
    return false;
  }
  function num(name: string, dflt: number): number { const v = Number(env(name)); return v > 0 ? v : dflt; }

  return async function handler(req: Request): Promise<Response> {
    const origin = req.headers.get('origin');
    const origins = (env('BIDLY_ORIGINS') || 'https://bidly.guru').split(',').map((s) => s.trim()).filter(Boolean);
    const cors: Record<string, string> = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Vary: 'Origin' };
    if (origin && origins.includes(origin)) {
      cors['Access-Control-Allow-Origin'] = origin;
      cors['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
      cors['Access-Control-Allow-Headers'] = 'authorization, content-type, apikey, x-client-info';
    }
    const send = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), { status, headers: cors });
    if (origin && !origins.includes(origin)) return send(403, { ok: false, code: 'bad_origin' });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'GET' && req.method !== 'POST') return send(405, { ok: false, code: 'bad_request' });

    const base = (env('NUDGE_AI_URL') || '').replace(/\/+$/, ''), kept = await secrets.get(), key = kept ? kept.key : '';
    if (!/^https:\/\//.test(base) || !key) return send(503, { ok: false, code: 'lane_off' });

    // who is asking
    const auth = req.headers.get('authorization') || '';
    if (!/^Bearer\s+\S+/i.test(auth)) return send(401, { ok: false, code: 'not_signed_in' });
    let email = '';
    try {
      const u = await deps.fetch(env('SUPABASE_URL') + '/auth/v1/user', { headers: { Authorization: auth, apikey: env('SUPABASE_ANON_KEY') || '' } });
      if (u.status === 200) {
        const user = await u.json();
        if (user && typeof user.email === 'string' && (user.email_confirmed_at || user.confirmed_at)) email = user.email.trim().toLowerCase();
      }
    } catch (_e) { /* treated as not signed in */ }
    if (!email) return send(401, { ok: false, code: 'not_signed_in' });
    const may = kept!.accounts.includes(email);
    if (req.method === 'GET' && new URL(req.url).searchParams.get('may') === '1') return send(200, { ok: true, may });
    if (!may) return send(403, { ok: false, code: 'not_allowed' });
    const who = 'u:' + (await hmac(key, 'user|' + email)).slice(0, 16);   // rate-limit key: never the email itself

    const relay = async (r: Response): Promise<Response> => {
      const text = await r.text();
      // deno-lint-ignore no-explicit-any
      let body: any = null;
      try { body = JSON.parse(text); } catch (_e) { body = null; }
      if (!isObj(body)) return send(502, { ok: false, code: 'not_json' });
      if (body.code === 'bad_key') secrets.forget();   // it may have been stored again since
      const out = pick(body, OUT_KEYS);
      if (typeof body.id === 'string' && /^[A-Za-z0-9-]{1,64}$/.test(body.id)) {
        const handle = body.id + '.' + (await hmac(key, 'job|' + body.id + '|' + email)).slice(0, 22);
        out.id = handle;
        out.poll = '?id=' + encodeURIComponent(handle) + '&wait=20';
      }
      return send(r.status, out);
    };
    const lane = async (path: string, init: RequestInit, ms: number): Promise<Response> => {
      try {
        const r = await deps.fetch(base + path, { ...init, signal: AbortSignal.timeout(ms) });
        return await relay(r);
      } catch (e) {
        const timeout = e && typeof e === 'object' && ((e as Error).name === 'TimeoutError' || (e as Error).name === 'AbortError');
        return send(timeout ? 504 : 502, { ok: false, code: timeout ? 'timeout' : 'lane_unreachable' });
      }
    };
    const laneHeaders = { 'Content-Type': 'application/json', 'x-ai-key': key };

    // poll
    if (req.method === 'GET') {
      const url = new URL(req.url), m = HANDLE_RE.exec(url.searchParams.get('id') || '');
      if (!m) return send(400, { ok: false, code: 'bad_request' });
      const want = (await hmac(key, 'job|' + m[1] + '|' + email)).slice(0, 22);
      if (!safeEqual(want, m[2])) return send(404, { ok: false, code: 'not_found' });
      if (limited(who + ':poll', num('RATE_POLL_PER_MIN', 40), 60_000)) return send(429, { ok: false, code: 'rate_limited' });
      const wait = Math.max(0, Math.min(20, parseInt(url.searchParams.get('wait') || '20', 10) || 0));
      return lane('/v1/jobs/' + m[1] + '?wait=' + wait, { method: 'GET', headers: laneHeaders }, POLL_TIMEOUT_MS);
    }

    // start
    const raw = await req.text();
    if (raw.length > MAX_BODY) return send(413, { ok: false, code: 'too_large' });
    // deno-lint-ignore no-explicit-any
    let body: any = null;
    try { body = JSON.parse(raw); } catch (_e) { body = null; }
    if (!isObj(body)) return send(400, { ok: false, code: 'bad_request' });
    if (limited(who + ':min', num('RATE_START_PER_MIN', 6), 60_000) || limited(who + ':day', num('RATE_START_PER_DAY', 60), 86_400_000)) {
      return send(429, { ok: false, code: 'rate_limited' });
    }
    let card = cleanCard(body.card);
    const cardsUrl = (env('BIDLY_CARDS_URL') || '').replace(/\/+$/, '');
    if (cardsUrl) {
      const id = isObj(body.card) && typeof body.card.id === 'string' ? body.card.id : isObj(body.tender) && typeof body.tender.id === 'string' ? body.tender.id : '';
      card = null;
      if (id) {
        try {
          const r = await deps.fetch(cardsUrl + '/' + (await sha1hex(id)).slice(0, 12) + '.json', { signal: AbortSignal.timeout(8000) });
          if (r.status === 200) { const c = cleanCard(await r.json()); if (c && c.id === id) card = c; }
        } catch (_e) { card = null; }
      }
    }
    if (!card) return send(400, { ok: false, code: 'no_card' });
    const tender = pick(isObj(body.tender) ? body.tender : {}, TENDER_KEYS);
    if (typeof tender.id === 'string' && tender.id !== card.id) return send(400, { ok: false, code: 'bad_request' });
    const attempt = body.attempt === 1 ? 1 : 0;
    // deno-lint-ignore no-explicit-any
    let built: any;
    try { built = A.buildRequest(card, tender, { retry: attempt ? cleanRetry(body.retry) : [] }); } catch (_e) { return send(400, { ok: false, code: 'no_card' }); }
    const clientId = 'bidly-' + (await hmac(key, 'client|' + email + '|' + card.id + '|' + card.today + '|' + attempt + '|' + A.VERSION)).slice(0, 24);
    const payload = { account: email, input: built.input, data: built.data, format: 'json', schema: built.schema, client_id: clientId };
    return lane('/v1/jobs', { method: 'POST', headers: laneHeaders, body: JSON.stringify(payload) }, START_TIMEOUT_MS);
  };
}

if (typeof Deno !== 'undefined' && Deno && typeof Deno.serve === 'function') {
  Deno.serve(makeHandler({ env: (k: string) => Deno.env.get(k), fetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, init) }));
}
