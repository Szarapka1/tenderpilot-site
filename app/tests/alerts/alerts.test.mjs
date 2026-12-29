/* Tests for the alert emails' sender, supabase/functions/alerts/index.ts, run in node (type stripping) with a stand-in site, a
   stand-in database (the SQL itself is tested on a real Postgres: alerts.sql.test.mjs) and a stand-in relay. Nothing is sent.
     node --experimental-strip-types app/tests/alerts/alerts.test.mjs
   With BIDLY_DATA=<a folder with the real tenders.json and meta.json> the matching is also compared with the app's on that data. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { makeHandler, reading, prepare, fresh, profile } from '../../../supabase/functions/alerts/index.ts';
import { matchJs, bundle } from '../../../tools/build_alerts.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '../../..');
const KEY = 'a1'.repeat(32), TOKEN = 'SENTINEL-RELAY-TOKEN', SB_KEY = 'SENTINEL-SERVICE-KEY', RELAY = 'https://script.google.com/macros/s/TEST/exec', SITE = 'https://bidly.guru';
const NOW = Date.parse('2026-12-29T15:00:00Z');   // a Tuesday
Date.now = () => NOW;                             // the app's own "open" test reads the clock
const TRADES = [['roofing', 'Roofing'], ['electrical', 'Electrical'], ['m-and-e', 'M&E (mechanical & electrical)'], ['building', 'General building & new build']];
const REGIONS = ['Scotland', 'Wales', 'London', 'North West'];
const T = (id, o) => ({ id, title: 'Job ' + id, buyer: 'Buyer ' + id, regions: ['Scotland'], trades: ['roofing'], value: 50000, deadline: '2027-01-20T12:00:00Z', published: '2026-12-28', first_seen: '2026-12-29', description: '', ...o });
const CONFIG = { contact: 'info@example.com', address: 'Vancouver, BC V6B 1C5, Canada', alerts_enabled: true };
const member = (n, o) => ({ user_id: 'u' + n, email: `member${n}@example.com`, prefs: { trades: ['roofing'], areas: ['Scotland'], home: 'Scotland', reach: 'region' }, frequency: 'daily', since: '2026-12-29', first_email: false, stop_code: String(n).repeat(64).slice(0, 64), told: [], ...o });

function world(over = {}) {
  const w = { env: { SUPABASE_URL: 'https://p.supabase.co', SUPABASE_SERVICE_ROLE_KEY: SB_KEY, RELAY_URL: RELAY, RELAY_TOKEN: TOKEN, ALERTS_SEND: 'on' }, due: [member(1)], tenders: [T('a')], meta: { updated: '2026-12-29T12:30:00Z', trades: TRADES, regions: REGIONS },
    config: CONFIG, remaining: 100, today: 0, sends: [], pings: 0, rpcs: [], results: [], claims: {}, nothing: [], logs: [], relayAnswer: null, files: 0, now: NOW, step: 0, ...over };
  let id = 0;
  const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s });
  const f = async (url, init = {}) => {
    url = String(url); const b = init.body ? JSON.parse(init.body) : null;
    if (url.startsWith(SITE + '/')) { w.files++; const n = url.split('?')[0]; return n.endsWith('meta.json') ? json(w.meta) : n.endsWith('config.json') ? json(w.config) : n.endsWith('tenders.json') ? json(w.tenders) : json({}, 404); }
    if (url === RELAY) {
      assert.equal(b.token, TOKEN); assert.equal(init.headers['Content-Type'], 'text/plain;charset=utf-8'); assert.equal(init.redirect, 'follow');
      if (b.action === 'ping') { w.pings++; return w.pingAnswer ? w.pingAnswer() : json({ ok: true, remaining: w.remaining }); }
      assert.equal(b.action, 'send'); w.now += w.step;
      const a = w.relayAnswer && w.relayAnswer(b, w.sends.length);
      if (a === 'refuse') return json({ ok: false, error: 'daily quota used' });
      w.sends.push(b);
      if (a) return a;
      w.remaining--; return json({ ok: true, remaining: w.remaining });
    }
    const m = url.startsWith('https://p.supabase.co/rest/v1/rpc/') ? url.split('/').pop() : ''; assert.ok(m, 'unexpected request to ' + url);
    assert.equal(init.headers.apikey, SB_KEY); w.rpcs.push(m);
    switch (m) {
      case 'alerts_key_ok': return json(b.p_key === KEY);
      case 'alerts_due': return json(w.due);
      case 'alerts_count': return json(w.today);
      case 'alerts_claim': if (w.claims[b.p_user] || (w.stopped || []).includes(b.p_user)) return json(null); w.claims[b.p_user] = b; return json(++id);
      case 'alerts_result': w.results.push(b); return new Response(null, { status: 204 });
      case 'alerts_nothing': w.nothing.push(b); return new Response(null, { status: 204 });
      case 'alerts_log': w.logs.push(b.p_summary); return new Response(null, { status: 204 });
    }
    throw new Error('unexpected rpc ' + m);
  };
  const h = makeHandler({ env: (k) => w.env[k], fetch: f, now: () => w.now });
  w.call = async (body = {}, key = KEY, method = 'POST') => {
    const r = await h(new Request('https://p.supabase.co/functions/v1/alerts', { method, headers: key ? { 'x-alerts-key': key } : {}, body: method === 'POST' ? JSON.stringify(body) : undefined }));
    const text = await r.text(); assert.ok(!text.includes(TOKEN) && !text.includes(SB_KEY), 'no secret in an answer');
    return { status: r.status, ...JSON.parse(text) };
  };
  return w;
}

test('only the database may call it: no key, a wrong key and GET do nothing', async () => {
  const w = world();
  assert.equal((await w.call({}, '')).status, 401);
  assert.equal((await w.call({}, 'b2'.repeat(32))).status, 401);
  assert.equal((await w.call({}, KEY, 'GET')).status, 405);
  assert.deepEqual([w.sends.length, w.files], [0, 0]);
});
test('a due member gets one email with their new tender, claimed before it is sent and recorded after', async () => {
  const w = world({ tenders: [T('a'), T('old', { first_seen: '2026-12-20' }), T('wales', { regions: ['Wales'] }), T('elec', { trades: ['electrical'] }), T('closed', { deadline: '2026-12-29T14:00:00Z' }), T('uk', { regions: ['UK-wide'] }), T('abroad', { title: 'British Embassy roof, Tokyo' })] });
  const claimsAtSend = []; w.relayAnswer = () => { claimsAtSend.push(Object.keys(w.claims).length); return null; };
  const r = await w.call();
  assert.equal(r.sent, 1); assert.equal(w.sends.length, 1); assert.deepEqual(claimsAtSend, [1]);
  const m = w.sends[0];
  assert.equal(m.to, 'member1@example.com'); assert.equal(m.from_name, 'Bidly'); assert.equal(m.reply_to, 'info@example.com');
  assert.equal(m.subject, '1 new tender for you on Bidly: Roofing, Scotland');
  for (const b of [m.text, m.html]) {
    assert.match(b, /Job a/); assert.doesNotMatch(b, /Job (old|wales|elec|closed|uk)|Tokyo/);
    for (const s of [SITE + '/#/t/a', SITE + '/#/stopalerts?c=' + '1'.repeat(64), 'Sent by earlyburd Corp, Vancouver, BC V6B 1C5, Canada (Bidly)', 'at most one a day']) assert.ok(b.includes(s), s);
  }
  assert.deepEqual(w.results.map((x) => [x.p_status, x.p_covered]), [['sent', '2026-12-29']]);
  assert.equal(w.claims.u1.p_tenders, 1); assert.ok(w.claims.u1.p_keys.some((k) => k.startsWith('t:')));
  assert.ok(!JSON.stringify(w.logs).includes('@'), 'no address in the run log');
});
test('nothing new: nothing sent, the relay is not even asked, and the day is marked done', async () => {
  const w = world({ tenders: [T('a', { first_seen: '2026-12-20' })] });
  const r = await w.call();
  assert.deepEqual([r.sent, r.nothing_new, w.sends.length, w.pings], [0, 1, 0, 0]); assert.deepEqual(w.nothing[0].p_users, ['u1']);
});
test('nobody due: ends before reading the site', async () => { const w = world({ due: [] }); const r = await w.call(); assert.equal(r.ok, true); assert.deepEqual([w.files, w.logs.length], [0, 0]); });
test('a tender told before is not told again: the same notice, or a copy from the other service', async () => {
  const a = T('fts:tender:ocds-h6vhtk-000001'), keys = prepare([structuredClone(a)], { trades: TRADES, regions: REGIONS, updated: '2026-12-29' }, CONFIG).groups.get(a.id).keys;
  const copy = T('cf:tender:ocds-b5fd17-zzz', { title: a.title, buyer: a.buyer, published: '2026-12-29' });
  assert.equal((await world({ due: [member(1, { told: keys })], tenders: [a, copy] }).call()).nothing_new, 1);
  // and a member who joined today is not shown an old tender because a new copy of it came in
  assert.equal((await world({ tenders: [{ ...a, first_seen: '2026-12-10' }, copy] }).call()).nothing_new, 1);
});
test('no trade picked, or areas Bidly does not know: no email (never every tender in the UK)', async () => {
  const w = world({ due: [member(1, { prefs: {} }), member(2, { prefs: { trades: ['nonsense'], areas: ['Scotland'] } }), member(3, { prefs: { trades: ['roofing'], areas: ['Atlantis'] } })] });
  const r = await w.call(); assert.deepEqual([r.no_trades, r.sent], [3, 0]);
});
test('odd settings in one member\u2019s row never stop the others or reach an email', async () => {
  const w = world({ due: [member(1, { prefs: { trades: 'roofing', areas: { x: 1 } } }), member(2, { prefs: 'x' }), member(3, { prefs: { trades: ['roofing', { a: 1 }, '<script>'], areas: ['Scotland'], home: '<img>', reach: 'near', min: 'x' } }), member(4)] });
  const r = await w.call(); assert.equal(r.sent, 2); assert.ok(!w.sends.some((m) => /<script|<img|object/.test(m.html)));
});
test('words from a notice are escaped and kept to one line', async () => {
  const w = world({ tenders: [T('a', { title: 'Roof <script>alert(1)</script>\r\nBcc: x@y.z "q"', buyer: '<b>Council</b>' })] });
  await w.call(); const m = w.sends[0];
  assert.ok(!/<script>|<b>Council/.test(m.html)); assert.match(m.html, /&lt;script&gt;/); assert.ok(!/\n ?Bcc/.test(m.text)); assert.ok(!/[\r\n]/.test(m.subject));
});
test('an address that is really a list is never given to the relay', async () => { const w = world({ due: [member(1, { email: 'a@example.com,b@example.com' })] }); const r = await w.call(); assert.deepEqual([r.failed, w.sends.length], [1, 0]); });
test('more than 15: 15 written out, the rest counted; all of them count as told', async () => {
  const w = world({ tenders: Array.from({ length: 20 }, (_, i) => T('n' + i)) }); await w.call();
  assert.match(w.sends[0].text, /^20 open tenders are new/); assert.match(w.sends[0].text, /And 5 more, in Find work/); assert.equal((w.sends[0].text.match(/#\/t\/n/g) || []).length, 15);
  assert.equal(w.claims.u1.p_tenders, 20); assert.equal(w.claims.u1.p_keys.filter((k) => /\|job n/.test(k)).length, 20);
});

const crowd = (n) => Array.from({ length: n }, (_, i) => member(i + 1));
test('Gmail\u2019s limit: stops while 20 are left for other mail', async () => { const w = world({ due: crowd(9), remaining: 24 }); const r = await w.call(); assert.deepEqual([r.sent, r.left_for_later, r.stopped, r.ok], [4, 5, 'the daily limit', true]); });
test('Bidly\u2019s own daily cap counts what earlier runs sent today', async () => { const w = world({ due: crowd(9), today: 67 }); const r = await w.call(); assert.deepEqual([r.sent, r.left_for_later], [3, 6]); });
test('no emails left at all: none tried, nobody claimed', async () => { const w = world({ remaining: 20 }); const r = await w.call(); assert.deepEqual([r.sent, Object.keys(w.claims).length, r.left_for_later], [0, 0, 1]); });
test('the relay refuses for its limit part-way: that claim is taken back and the run stops', async () => {
  const w = world({ due: crowd(5), relayAnswer: (_b, n) => (n === 2 ? 'refuse' : null) }); const r = await w.call();
  assert.equal(r.sent, 2); assert.equal(w.results.at(-1).p_status, 'released'); assert.equal(r.left_for_later, 3); assert.match(r.stopped, /daily quota used/); assert.equal(r.ok, true);
});
test('one address refused: recorded as failed, the others go on', async () => {
  const w = world({ due: crowd(3), relayAnswer: (_b, n) => (n === 1 ? new Response(JSON.stringify({ ok: false, error: 'Exception: Invalid email: member2@example.com' })) : null) });
  const r = await w.call(); assert.deepEqual([r.sent, r.failed], [2, 1]); assert.equal(w.results[1].p_status, 'failed'); assert.ok(!/@/.test(w.results[1].p_error));
});
test('no clear answer: counted as sent (it may have gone), never tried again; two in a row stop the run', async () => {
  const w = world({ due: crowd(5), relayAnswer: () => new Response('<html>Error</html>', { status: 500 }) }); const r = await w.call();
  assert.deepEqual([r.unknown, w.sends.length, r.left_for_later, r.ok], [2, 2, 3, false]); assert.deepEqual(w.results.map((x) => x.p_status), ['unknown', 'unknown']);
});
test('the relay is down or the token is wrong: nobody is claimed', async () => {
  for (const a of [() => new Response('<html>'), () => new Response('{"ok":false,"error":"bad token"}'), () => { throw new TypeError('network'); }]) {
    const w = world({ pingAnswer: a }); const r = await w.call(); assert.equal(r.status, 500); assert.deepEqual([w.sends.length, Object.keys(w.claims).length], [0, 0]);
  }
});
test('two runs at once, or a member who has just stopped: no claim, no email', async () => { const w = world({ due: crowd(2), stopped: ['u1'] }); w.claims.u2 = {}; const r = await w.call(); assert.deepEqual([r.sent, w.sends.length], [0, 0]); });
test('time runs out: the rest wait for the next run', async () => { const w = world({ due: crowd(9), step: 30_000 }); const r = await w.call(); assert.equal(r.sent, 4); assert.equal(r.left_for_later, 5); assert.match(r.stopped, /^time/); });
test('waits for the day\u2019s notices until 16:00 UTC, then goes on with what there is', async () => {
  const meta = { updated: '2026-12-28T14:41:40Z', trades: TRADES, regions: REGIONS };
  const w = world({ meta }); const r = await w.call(); assert.match(r.stopped, /waiting/); assert.deepEqual([w.sends.length, w.nothing.length], [0, 0]);
  const w2 = world({ meta, now: Date.parse('2026-12-29T16:05:00Z') }); assert.equal((await w2.call()).sent, 1); assert.equal(w2.results[0].p_covered, '2026-12-28');
});
test('really sends only when everything is switched on', async () => {
  const cases = [[{ ALERTS_SEND: undefined }, {}, /ALERTS_SEND/], [{ ALERTS_SEND: 'true' }, {}, /ALERTS_SEND/], [{}, { alerts_enabled: false }, /alerts_enabled/], [{ RELAY_TOKEN: '' }, {}, /RELAY/], [{ RELAY_URL: 'https://evil.example/exec' }, {}, /RELAY/]];
  for (const [env, cfg, why] of cases) {
    const w = world(); Object.assign(w.env, env); w.config = { ...CONFIG, ...cfg }; const r = await w.call();
    assert.equal(r.dry, true); assert.match(r.why_dry, why); assert.equal(r.would_send_total, 1); assert.deepEqual([w.sends.length, w.pings, w.results.length, w.nothing.length], [0, 0, 0, 0]);
  }
});
test('test list: only those addresses, even while the site says alerts are off; the others are left as they are', async () => {
  const w = world({ due: crowd(3) }); w.env.ALERTS_ONLY = 'Member2@example.com'; w.config = { ...CONFIG, alerts_enabled: false }; const r = await w.call();
  assert.deepEqual([r.sent, r.not_on_test_list, w.nothing.length], [1, 2, 0]); assert.equal(w.sends[0].to, 'member2@example.com');
});
test('dry run: the full emails, addresses masked, no stop code, nothing written or sent', async () => {
  const w = world(); const r = await w.call({ dry: true });
  assert.equal(r.would_send[0].to, 'm***@example.com'); assert.match(r.would_send[0].text, /Job a/); assert.ok(!JSON.stringify(r).includes('1'.repeat(64)));
  assert.deepEqual(w.rpcs, ['alerts_key_ok', 'alerts_due']); assert.deepEqual([w.sends.length, w.pings], [0, 0]);
});
test('dry run with a sample: no member needed; a sample without dry is ignored', async () => {
  const w = world({ due: [], tenders: [T('a'), T('b', { first_seen: '2026-12-25', regions: ['Wales'] })] });
  const r = await w.call({ dry: true, sample: { trades: ['roofing'], areas: [], since: '2026-12-24' } }); assert.deepEqual(r.would_send[0].tenders.sort(), ['a', 'b']); assert.ok(!w.rpcs.includes('alerts_due'));
  const r2 = await w.call({ sample: { trades: ['roofing'] } }); assert.deepEqual([r2.due, w.sends.length], [0, 0]);
});
test('no postal address in config.json: nothing may be sent', async () => { const w = world({ config: { ...CONFIG, address: '' } }); const r = await w.call(); assert.equal(r.status, 500); assert.match(r.error, /postal address/); assert.equal(w.sends.length, 0); });
test('broken tender data: nothing sent and nobody marked done', async () => { const w = world({ tenders: [] }); assert.equal((await w.call()).status, 500); assert.equal(w.nothing.length, 0); });
test('the newer kind of Supabase key is sent without a Bearer header', async () => {
  let seen; const h = makeHandler({ env: (k) => ({ SUPABASE_URL: 'https://p.supabase.co', SUPABASE_SECRET_KEYS: '{"default":"sb_secret_x"}', SUPABASE_SERVICE_ROLE_KEY: 'old' })[k], fetch: async (_u, i) => { seen = i.headers; return new Response('false'); } });
  await h(new Request('https://x.co', { method: 'POST', headers: { 'x-alerts-key': KEY } })); assert.equal(seen.apikey, 'sb_secret_x'); assert.ok(!seen.Authorization);
});
test('what the relay\u2019s answers mean', () => {
  const k = (s, b) => reading(s, typeof b === 'string' ? b : JSON.stringify(b)).kind;
  assert.equal(k(200, { ok: true, remaining: 5 }), 'sent'); assert.equal(k(200, { ok: false, error: 'Exception: Service invoked too many times for one day: email.' }), 'stop'); assert.equal(k(200, { ok: false, error: 'bad token' }), 'stop');
  assert.equal(k(200, 'x'), 'unknown'); assert.equal(k(200, 'null'), 'unknown'); assert.equal(k(429, '<html>'), 'unknown');
});

// ── the same matching as the app ──
test('_shared/match.js is what tools/build_alerts.mjs cuts out of the app today', () => { assert.equal(fs.readFileSync(path.join(ROOT, 'supabase/functions/_shared/match.js'), 'utf8'), matchJs()); });
test('the one-file bundle for the upload runs and holds no import', async () => {
  const b = bundle(); assert.ok(!/^import /m.test(b));
  const { stripTypeScriptTypes } = await import('node:module'); const m = await import('data:text/javascript;base64,' + Buffer.from(stripTypeScriptTypes(b)).toString('base64'));
  const r = await m.makeHandler({ env: () => '', fetch })(new Request('https://x.co', { method: 'POST' })); assert.equal(r.status, 401);
});
function theApp(kept) {   // the app's own files, in a room of their own
  const c = vm.createContext({ localStorage: { getItem: (k) => (k === 'bs:prefs' ? JSON.stringify(kept.p) : null), setItem() {}, removeItem() {} }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, location: { search: '', hash: '' }, Intl, console });
  vm.runInContext('var window = globalThis; Date.now = function () { return ' + NOW + '; };', c);
  for (const f of ['core', 'data', 'nudge/fit']) vm.runInContext(fs.readFileSync(path.join(ROOT, 'app/js', f + '.js'), 'utf8'), c);
  return c.BS;
}
test('the same tenders as the app\u2019s N.mine, for many members' + (process.env.BIDLY_DATA ? ' (real data)' : ' (made-up data)'), () => {
  const dir = process.env.BIDLY_DATA, meta = dir ? JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8')) : { trades: TRADES, regions: REGIONS, updated: '2026-12-29' };
  const src = dir ? fs.readFileSync(path.join(dir, 'tenders.json'), 'utf8') : JSON.stringify([T('a'), T('a2', { title: 'Job a', buyer: 'Buyer a', published: '2026-12-29' }), T('w', { regions: ['Wales', 'London'] }), T('u', { regions: ['UK-wide'] }), T('x', { title: 'Embassy in Cyprus' }), T('m', { trades: ['m-and-e', 'electrical'], regions: ['North West'] }), T('d', { deadline: '2026-12-28' }), T('n', { deadline: null })]);
  const kept = { p: {} }, app = theApp(kept), d = prepare(JSON.parse(src), meta, CONFIG); app.data.meta = meta;
  const inApp = JSON.parse(src); inApp.forEach(app.markAbroad); const open = app.dedupe(inApp);
  let checked = 0, some = 0;
  for (const [t] of meta.trades) for (const [home, reach] of [['', 'uk'], ...meta.regions.flatMap((r) => [[r, 'region'], [r, 'near']])]) {
    kept.p = { trades: [t, meta.trades[0][0]], home, reach, areas: app.areasFor(home, reach) };
    const want = Array.from(app.nudge.mine(open, app.prefs())).map((x) => x.id).sort(), got = fresh(d, profile(JSON.parse(JSON.stringify(kept.p))), '2000-01-01', []).map((x) => x.id).sort();
    assert.deepEqual(got, want); checked++; some += want.length ? 1 : 0;
  }
  console.log('compared ' + checked + ' members, ' + some + ' with a match');
  assert.ok(checked > 30 && some > 5);
});
