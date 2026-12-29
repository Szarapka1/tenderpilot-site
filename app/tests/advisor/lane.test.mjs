/* Tests for the edge function supabase/functions/analysis-lane/index.ts and for _shared/lane-secrets.ts, run in node (type
   stripping) with a stand-in for GitHub's keys, Supabase Vault and the AI lane. Nothing leaves the computer. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { makeHandler, AUDIENCE } from '../../../supabase/functions/analysis-lane/index.ts';
import { makeHandler as makeAsk } from '../../../supabase/functions/ask/index.ts';

const KEY = 'SENTINEL-LANE-KEY-7f3a9c', ACCOUNT = 'owner@example.test', LANE = 'https://lane.example.test', SB = 'https://proj.supabase.example.test';
const FN = 'https://edge.example.test/analysis-lane', ISS = 'https://token.actions.githubusercontent.com', REPO = 'Szarapka1/tenderpilot-site';
const pair = () => crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const GH = pair(), OTHER = pair();
const b64 = (x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
const T0 = 1_798_000_000_000;
const claims = (over = {}) => {
  const wf = REPO + '/.github/workflows/analysis.yml@refs/heads/main', t = T0 / 1000;
  return { iss: ISS, aud: AUDIENCE, repository: REPO, ref: 'refs/heads/main', ref_type: 'branch', workflow_ref: wf, job_workflow_ref: wf, event_name: 'schedule', iat: t - 5, nbf: t - 305, exp: t + 295, ...over };
};
const jwt = (c = claims(), { key = GH.privateKey, kid = 'k1', alg = 'RS256' } = {}) => {
  const head = b64({ typ: 'JWT', alg, kid }) + '.' + b64(c);
  return head + '.' + crypto.sign('RSA-SHA256', Buffer.from(head), key).toString('base64url');
};
const JOB = { input: 'read', data: { notice: {} }, format: 'json', schema: { type: 'object' }, client_id: 'bidly-analysis-abc-def-2026122806-1' };

function setup(over = {}) {
  const clock = { t: T0 }, calls = [], st = { jwks: [{ kid: 'k1', key: GH.publicKey }], jwksStatus: 200, vault: { key: KEY, account: ACCOUNT, accounts: 'owner@example.test, tester@example.test' }, lane: () => [202, { ok: true, id: 'job-1', status: 'queued', account: ACCOUNT, error: 'for ' + ACCOUNT }] };
  const env = { NUDGE_AI_URL: LANE, SUPABASE_URL: SB, SUPABASE_ANON_KEY: 'anon', SUPABASE_SECRET_KEYS: '{"default":"sb_secret_test"}', SUPABASE_SERVICE_ROLE_KEY: 'old-role', ...over };
  const fetchFn = async (url, init = {}) => {
    url = String(url); calls.push({ url, init, body: init.body ? JSON.parse(init.body) : null });
    if (url === ISS + '/.well-known/jwks') return new Response(JSON.stringify({ keys: st.jwks.map((k) => ({ ...k.key.export({ format: 'jwk' }), kid: k.kid, use: 'sig', alg: 'RS256' })) }), { status: st.jwksStatus });
    if (url === SB + '/rest/v1/rpc/bidly_lane_get') return (st.only && init.headers.apikey !== st.only) ? new Response('{}', { status: 401 }) : new Response(JSON.stringify(st.vault), { status: 200 });
    if (url === SB + '/auth/v1/user') return new Response(JSON.stringify({ email: init.headers.Authorization.slice(7) + '@example.test', email_confirmed_at: 'x' }), { status: 200 });
    if (url.startsWith(LANE)) { const [s, b] = st.lane(url, init); return new Response(typeof b === 'string' ? b : JSON.stringify(b), { status: s }); }
    throw new Error('no such stand-in ' + url);
  };
  const deps = { env: (k) => env[k], fetch: fetchFn, now: () => clock.t }, h = makeHandler(deps);
  const ask = (path, { token = jwt(), method = 'GET', body, headers = {} } = {}) => h(new Request(FN + path, { method, headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...headers }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }));
  return { ask, calls, st, clock, deps, lane: () => calls.filter((c) => c.url.startsWith(LANE)), keysAsked: () => calls.filter((c) => c.url.endsWith('/jwks')).length };
}
const start = (s, o = {}) => s.ask('/v1/jobs', { method: 'POST', body: JOB, ...o });

test('the analysis workflow gets in: key and account are added here, and the answer holds neither', async () => {
  const s = setup(), r = await start(s), text = await r.text();
  assert.equal(r.status, 202);
  assert.deepEqual(JSON.parse(text), { ok: true, id: 'job-1', status: 'queued' });
  const c = s.lane()[0];
  assert.equal(c.url, LANE + '/v1/jobs'); assert.equal(c.init.headers['x-ai-key'], KEY);
  assert.deepEqual(c.body, { account: ACCOUNT, ...JOB, functions: [] });
  assert.ok(!text.includes(KEY) && !text.includes('@') && !JSON.stringify([...r.headers]).includes(KEY));
  const v = s.calls.find((x) => x.url.includes('bidly_lane_get'));
  assert.equal(v.init.headers.apikey, 'sb_secret_test'); assert.ok(!('Authorization' in v.init.headers));
});
test('poll and ping pass through; the wait is at most 25', async () => {
  const s = setup(); s.st.lane = () => [200, { ok: true, id: 'job-1', status: 'done', format: 'json', json: { a: 1 }, model: 'm', latency_ms: 5 }];
  assert.deepEqual((await (await s.ask('/v1/jobs/job-1?wait=99')).json()).json, { a: 1 });
  assert.equal(s.lane()[0].url, LANE + '/v1/jobs/job-1?wait=25');
  assert.equal((await s.ask('/v1/ping', { method: 'POST', body: {} })).status, 200);
  assert.deepEqual(s.lane()[1].body, { account: ACCOUNT });
  assert.equal(s.keysAsked(), 1, 'GitHub is asked for its keys once');
});
test('a dispatch by hand gets in too; every other caller is refused and the lane never called', async () => {
  const wrong = [['repository', 'evil/tenderpilot-site'], ['ref', 'refs/heads/other'], ['ref', 'refs/pull/3/merge'], ['ref_type', 'tag'], ['event_name', 'pull_request'], ['event_name', 'push'], ['workflow_ref', REPO + '/.github/workflows/service.yml@refs/heads/main'], ['workflow_ref', REPO + '/.github/workflows/analysis.yml@refs/heads/other'], ['job_workflow_ref', 'evil/x/.github/workflows/analysis.yml@refs/heads/main'], ['repository', undefined]];
  assert.equal((await start(setup(), { token: jwt(claims({ event_name: 'workflow_dispatch' })) })).status, 202);
  for (const [k, v] of wrong) {
    const s = setup(), r = await start(s, { token: jwt(claims({ [k]: v })) });
    assert.deepEqual([r.status, (await r.json()).code, s.lane().length], [403, 'wrong_caller', 0], k + ' ' + v);
  }
});
test('a token that is not GitHub\u2019s, not for us or out of date is refused', async () => {
  const t = T0 / 1000, good = jwt(), [h, c] = good.split('.');
  const none = b64({ alg: 'none', kid: 'k1' }) + '.' + c + '.';
  const hs = b64({ alg: 'HS256', kid: 'k1' }) + '.' + c, hmac = hs + '.' + crypto.createHmac('sha256', GH.publicKey.export({ type: 'spki', format: 'pem' })).update(hs).digest('base64url');
  const bad = { 'another key': jwt(claims(), { key: OTHER.privateKey }), 'unknown key id': jwt(claims(), { kid: 'k9' }), 'changed after signing': h + '.' + b64(claims({ actor: 'x' })) + '.' + good.split('.')[2],
    'alg none': none, 'HS256 with the public key': hmac, 'other audience': jwt(claims({ aud: 'https://github.com/Szarapka1' })), 'several audiences': jwt(claims({ aud: [AUDIENCE, 'x'] })), 'other issuer': jwt(claims({ iss: 'https://evil.example.test' })),
    expired: jwt(claims({ exp: t - 61 })), 'no end': jwt(claims({ exp: undefined })), 'from the future': jwt(claims({ iat: t + 120 })), 'not yet': jwt(claims({ nbf: t + 120 })), 'not a token': 'abc', empty: '' };
  for (const [name, token] of Object.entries(bad)) {
    const s = setup(), r = await start(s, { token });
    assert.deepEqual([r.status, (await r.json()).code, s.lane().length], [401, 'bad_token', 0], name);
  }
});
test('GitHub changes its keys: asked again at once for a new key id, not more than every 30 s for an unknown one', async () => {
  const s = setup(); await start(s);
  s.clock.t += 31_000; s.st.jwks = [{ kid: 'k2', key: OTHER.publicKey }];
  assert.equal((await start(s, { token: jwt(claims(), { key: OTHER.privateKey, kid: 'k2' }) })).status, 202);
  for (let i = 0; i < 5; i++) await start(s, { token: jwt(claims(), { kid: 'nope' }) });
  assert.equal(s.keysAsked(), 2);
});
test('GitHub\u2019s keys cannot be read: 503, nobody gets in', async () => {
  const s = setup(); s.st.jwksStatus = 500;
  assert.deepEqual([(await start(s)).status, s.lane().length], [503, 0]);
});
test('only the three calls, only the analysis job\u2019s kind of request, never from a page', async () => {
  const s = setup();
  for (const [p, o] of [['/v1/ask', { method: 'POST', body: JOB }], ['/v1/jobs/job-1/continue', { method: 'POST', body: {} }], ['/v1/jobs', {}], ['/v1/ping', {}], ['/v1/jobs/..%2Fx', {}]]) assert.equal((await s.ask(p, o)).status, 404, p);
  for (const b of ['nope', {}, { ...JOB, client_id: 'mine' }, { ...JOB, format: 'text' }, { ...JOB, input: 5 }, { ...JOB, data: null }]) assert.equal((await start(s, { body: b })).status, 400);
  assert.equal((await start(s, { body: { ...JOB, input: 'x'.repeat(900_001) } })).status, 413);
  assert.equal((await start(s, { headers: { Origin: 'https://bidly.guru' } })).status, 403);
  assert.equal(s.lane().length, 0);
  await start(s, { body: { ...JOB, account: 'someone@example.test', functions: ['x'] } });
  assert.deepEqual([s.lane()[0].body.account, s.lane()[0].body.functions], [ACCOUNT, []]);
});
test('the lane\u2019s refusals keep their status and code, without its words; a page or no answer is 502', async () => {
  const s = setup();
  for (const [st, code] of [[429, 'rate_limited'], [503, 'busy'], [503, 'home_offline'], [404, 'not_found'], [413, 'too_large'], [504, 'timeout']]) {
    s.st.lane = () => [st, { ok: false, code, error: 'about ' + ACCOUNT, detail: ACCOUNT }];
    const r = await start(s); assert.equal(r.status, st); assert.deepEqual(await r.json(), { ok: false, code });
  }
  s.st.lane = () => [502, 'error code: 1102']; assert.deepEqual(await (await start(s)).json(), { ok: false, code: 'not_json' });
  s.st.lane = () => { throw new Error('down ' + KEY); }; assert.deepEqual(await (await start(s)).json(), { ok: false, code: 'lane_unreachable' });
});
test('nothing stored yet: 503 not_configured; the older server key is tried when the new one is refused', async () => {
  let s = setup(); s.st.vault = { key: null, account: null, accounts: null };
  assert.deepEqual(await (await start(s)).json(), { ok: false, code: 'not_configured' });
  s = setup(); s.st.vault.account = null; assert.equal((await start(s)).status, 503);
  s = setup(); s.st.only = 'old-role'; assert.equal((await start(s)).status, 202);
});
test('Vault is read once in 10 minutes, and again after the lane refuses the key', async () => {
  const s = setup(), reads = () => s.calls.filter((c) => c.url.includes('bidly_lane_get')).length;
  await start(s); await start(s); assert.equal(reads(), 1);
  s.st.lane = () => [401, { ok: false, code: 'bad_key' }]; await start(s);
  s.st.vault.key = 'NEW-LANE-KEY'; s.st.lane = () => [202, { ok: true, id: 'j', status: 'queued' }];
  await start(s); assert.deepEqual([reads(), s.lane().at(-1).init.headers['x-ai-key']], [2, 'NEW-LANE-KEY']);
});
test('at most 60 calls a minute', async () => {
  const s = setup(); let r;
  for (let i = 0; i < 61; i++) r = await start(s);
  assert.equal(r.status, 429); s.clock.t += 61_000; assert.equal((await start(s)).status, 202);
});
test('ask reads the same key from Vault, and ?may=1 says only whether this account may use it', async () => {
  const s = setup(), h = makeAsk(s.deps), may = (who) => h(new Request('https://edge.example.test/ask?may=1', { headers: { Authorization: 'Bearer ' + who } }));
  assert.deepEqual(await (await may('tester')).json(), { ok: true, may: true });
  assert.deepEqual(await (await may('stranger')).json(), { ok: true, may: false });
  assert.equal((await h(new Request('https://edge.example.test/ask?may=1'))).status, 401);
  assert.equal(s.lane().length, 0, 'no AI call');
  s.st.vault.accounts = null; assert.deepEqual(await (await makeAsk(s.deps)(new Request('https://e.test/ask?may=1', { headers: { Authorization: 'Bearer tester' } }))).json(), { ok: true, may: false }, 'no list: nobody');
});
test('no key, lane address or email in the functions or the SQL; the analysis function logs nothing', () => {
  const root = new URL('../../../supabase/', import.meta.url);
  for (const f of ['functions/analysis-lane/index.ts', 'functions/_shared/lane-secrets.ts', '004_ai_lane.sql']) {
    const src = fs.readFileSync(new URL(f, root), 'utf8');
    assert.ok(!/workers\.dev|[a-z0-9._-]+@[a-z0-9-]+\.[a-z]{2,}|sk-|sb_secret_[A-Za-z0-9]|eyJ/i.test(src) && !/console\./.test(src), f);
  }
});
