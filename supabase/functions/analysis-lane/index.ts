// The way from Bidly's GitHub workflow "analysis" to Nudge's AI lane, with no secret in GitHub (28 Dec 2026).
//
//   POST /analysis-lane/v1/jobs  {input, data, format:'json', schema, client_id}   GET /analysis-lane/v1/jobs/<id>?wait=25
//   POST /analysis-lane/v1/ping
//
// - The caller proves who it is with GitHub's own short-lived identity token (Actions OIDC, Authorization: Bearer). It is
//   checked here in full: RS256 signature against GitHub's published keys, issuer, this function's own audience, times,
//   and that it is the analysis workflow, on main, of this repository, started by its schedule or by hand. Nothing else gets in.
// - The lane key and the account's email come from Supabase Vault (_shared/lane-secrets.ts) and are added here. The caller
//   can send neither, and neither is in any answer or log. This function writes no log line at all.
// - Only the three calls above, only the analysis job's own kind of request, and only named fields of the lane's answers.
//
// Deploy with verify_jwt = false: the token is GitHub's, not Supabase's. Env: NUDGE_AI_URL (already set), SUPABASE_* (provided).
import { laneReader } from '../_shared/lane-secrets.ts';

// deno-lint-ignore no-explicit-any
declare const Deno: any;
type Json = Record<string, unknown>;
export interface Deps { env: (name: string) => string | undefined; fetch: typeof fetch; now?: () => number }

export const AUDIENCE = 'bidly-analysis-lane';
const ISSUER = 'https://token.actions.githubusercontent.com';
const JWKS_URL = ISSUER + '/.well-known/jwks';
const REPO = 'Szarapka1/tenderpilot-site';
const WORKFLOW = REPO + '/.github/workflows/analysis.yml@refs/heads/main';
const WANT: Record<string, string> = { iss: ISSUER, repository: REPO, ref: 'refs/heads/main', ref_type: 'branch', workflow_ref: WORKFLOW, job_workflow_ref: WORKFLOW };
const EVENTS = ['schedule', 'workflow_dispatch'];
const SKEW_S = 60, KEYS_KEEP_MS = 3_600_000, KEYS_AGAIN_MS = 30_000;
const MAX_BODY = 900_000, PER_MIN = 60;
const OUT = ['ok', 'id', 'status', 'code', 'format', 'json', 'model', 'latency_ms', 'queue_ms', 'usage', 'poll_after_ms'];

const isObj = (x: unknown): x is Json => !!x && typeof x === 'object' && !Array.isArray(x);
function bytes(s: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]+$/.test(s)) throw new Error('not base64url');
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/')), out = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
}
const part = (s: string): Json => { const o = JSON.parse(new TextDecoder().decode(bytes(s))); if (!isObj(o)) throw new Error('not an object'); return o; };

export function makeHandler(deps: Deps): (req: Request) => Promise<Response> {
  const env = deps.env, now = deps.now || (() => Date.now()), lane = laneReader(env, deps.fetch, now);
  let keys = new Map<string, CryptoKey>(), keysAt = -Infinity, times: number[] = [];

  const send = (status: number, body: Json) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  const no = (status: number, code: string) => send(status, { ok: false, code });

  // GitHub's public keys: kept an hour; an unknown key id asks again, at most every 30 seconds
  async function keyFor(kid: string): Promise<CryptoKey | undefined> {
    const age = now() - keysAt;
    if (age > KEYS_KEEP_MS || (!keys.has(kid) && age > KEYS_AGAIN_MS)) {
      const r = await deps.fetch(JWKS_URL, { signal: AbortSignal.timeout(8000) });
      if (r.status !== 200) throw new Error('jwks');
      const fresh = new Map<string, CryptoKey>();
      for (const k of (await r.json()).keys || []) {
        if (k.kty === 'RSA' && k.kid && (!k.use || k.use === 'sig')) {
          fresh.set(k.kid, await crypto.subtle.importKey('jwk', { kty: 'RSA', n: k.n, e: k.e }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']));
        }
      }
      keys = fresh; keysAt = now();
    }
    return keys.get(kid);
  }
  /* '' when the token is good; else the refusal's code: jwks_unreachable, bad_token (not GitHub's, or out of date), wrong_caller. */
  async function refused(token: string): Promise<string> {
    let claims: Json;
    try {
      const p = token.split('.');
      if (p.length !== 3 || token.length > 8000) return 'bad_token';
      const head = part(p[0]);
      if (head.alg !== 'RS256' || typeof head.kid !== 'string') return 'bad_token';
      let key: CryptoKey | undefined;
      try { key = await keyFor(head.kid); } catch (_e) { return 'jwks_unreachable'; }
      if (!key || !await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, bytes(p[2]), new TextEncoder().encode(p[0] + '.' + p[1]))) return 'bad_token';
      claims = part(p[1]);
    } catch (_e) { return 'bad_token'; }
    const t = now() / 1000, at = (k: string) => (typeof claims[k] === 'number' ? claims[k] as number : NaN);
    if (!(at('exp') > t - SKEW_S) || !(at('iat') <= t + SKEW_S) || ('nbf' in claims && !(at('nbf') <= t + SKEW_S))) return 'bad_token';
    if (claims.iss !== ISSUER || claims.aud !== AUDIENCE) return 'bad_token';
    for (const k of Object.keys(WANT)) if (claims[k] !== WANT[k]) return 'wrong_caller';
    return EVENTS.includes(claims.event_name as string) ? '' : 'wrong_caller';
  }

  return async function handler(req: Request): Promise<Response> {
    if (req.headers.get('origin')) return no(403, 'bad_origin');          // never a web page
    const url = new URL(req.url), m = /\/v1\/(ping|jobs)(?:\/([A-Za-z0-9-]{1,64}))?$/.exec(url.pathname);
    if (!m || (m[1] === 'ping' && m[2]) || req.method !== (m[2] ? 'GET' : 'POST')) return no(404, 'not_found');
    const auth = /^Bearer (\S+)$/i.exec(req.headers.get('authorization') || '');
    const bad = auth ? await refused(auth[1]) : 'bad_token';
    if (bad) return no(bad === 'jwks_unreachable' ? 503 : bad === 'bad_token' ? 401 : 403, bad);
    times = times.filter((x) => x > now() - 60_000);
    if (times.length >= PER_MIN) return no(429, 'rate_limited');
    times.push(now());

    const base = (env('NUDGE_AI_URL') || '').replace(/\/+$/, ''), s = await lane.get();
    if (!/^https:\/\//.test(base) || !s || !s.account) return no(503, 'not_configured');

    let path = '/v1/' + m[1], body: string | undefined;
    if (m[2]) path += '/' + m[2] + '?wait=' + Math.max(0, Math.min(25, parseInt(url.searchParams.get('wait') || '0', 10) || 0));
    else if (m[1] === 'ping') body = JSON.stringify({ account: s.account });
    else {
      const raw = await req.text();
      if (raw.length > MAX_BODY) return no(413, 'too_large');
      let b: unknown = null;
      try { b = JSON.parse(raw); } catch (_e) { /* refused below */ }
      if (!isObj(b) || typeof b.input !== 'string' || !isObj(b.data) || b.format !== 'json' || !isObj(b.schema) || typeof b.client_id !== 'string' || !/^bidly-analysis-[\w-]{1,120}$/.test(b.client_id)) return no(400, 'bad_request');
      body = JSON.stringify({ account: s.account, input: b.input, data: b.data, format: 'json', schema: b.schema, functions: [], client_id: b.client_id });
    }
    let status = 0, text = '';
    try {
      const r = await deps.fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', 'x-ai-key': s.key }, body, signal: AbortSignal.timeout(38_000) });
      status = r.status; text = await r.text();
    } catch (_e) { return no(502, 'lane_unreachable'); }
    let a: unknown = null;
    try { a = JSON.parse(text); } catch (_e) { /* a page, not the lane */ }
    if (!isObj(a)) return no(502, 'not_json');
    if (a.code === 'bad_key' || a.code === 'not_allowed') lane.forget();   // it may have been stored again since
    const out: Json = {};
    for (const k of OUT) if (k in a) out[k] = a[k];
    return send(status, out);
  };
}

if (typeof Deno !== 'undefined' && Deno && typeof Deno.serve === 'function') {
  Deno.serve(makeHandler({ env: (k: string) => Deno.env.get(k), fetch: (i: RequestInfo | URL, o?: RequestInit) => fetch(i, o) }));
}
