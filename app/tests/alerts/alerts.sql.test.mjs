/* The alert emails' SQL (supabase/001, 002, 003) on a throwaway Postgres made in a temporary folder, and the real sender run
   against it with a stand-in site and relay. Nothing leaves the computer.
     node --experimental-strip-types app/tests/alerts/alerts.sql.test.mjs        (needs Postgres; as root it runs it as "postgres")
   Stand-ins, since they exist only on Supabase: auth.users, auth.uid(), the roles with Supabase's default grants, vault, pg_net's
   http_post and pg_cron's schedule. The two "create extension" lines of 003 are left out here. */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makeHandler } from '../../../supabase/functions/alerts/index.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const BIN = process.env.PG_BIN || (() => { const d = '/usr/lib/postgresql'; return fs.existsSync(d) ? path.join(d, fs.readdirSync(d).sort((a, b) => b - a)[0], 'bin') : ''; })();
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bidly-pg-')), port = String(20000 + (process.pid % 20000)), root = process.getuid && process.getuid() === 0;
if (root) execFileSync('chown', ['postgres', dir]);
const as = (cmd, args) => (root ? execFileSync('runuser', ['-u', 'postgres', '--', cmd, ...args], { cwd: dir, stdio: 'pipe' }) : execFileSync(cmd, args, { cwd: dir, stdio: 'pipe' }));
as(path.join(BIN, 'initdb'), ['-D', dir + '/d', '-U', 'postgres', '-A', 'trust', '-E', 'UTF8']);
as(path.join(BIN, 'pg_ctl'), ['-D', dir + '/d', '-o', `-p ${port} -k ${dir} -c listen_addresses=`, '-w', '-l', dir + '/log', 'start']);
after(() => { try { as(path.join(BIN, 'pg_ctl'), ['-D', dir + '/d', '-m', 'immediate', 'stop']); } catch { /* gone */ } fs.rmSync(dir, { recursive: true, force: true }); });

function sql(text, who) {   // who: '' the owner, 'anon', 'service_role', or a member's id
  const role = !who ? '' : who === 'anon' || who === 'service_role' ? `set role ${who};` : `set role authenticated; set test.uid = '${who}';`;
  const r = spawnSync('psql', ['-h', dir, '-p', port, '-U', 'postgres', '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-f', '-'], { input: role + text, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr.trim());
  return r.stdout.trim();
}
const file = (f) => fs.readFileSync(path.join(ROOT, 'supabase', f), 'utf8');
const q = (v) => (v == null ? 'null' : "'" + String(v).replace(/'/g, "''") + "'"), arr = (a) => 'array[' + a.map(q).join(',') + ']::text[]';
sql(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth; create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  create schema vault; create table vault.secrets (id uuid default gen_random_uuid(), name text unique, secret text, description text);
  create view vault.decrypted_secrets as select id, name, secret as decrypted_secret from vault.secrets;
  create function vault.create_secret(s text, n text, d text) returns uuid language sql as $$ insert into vault.secrets (name, secret, description) values (n, s, d) returning id $$;
  create schema net; create table net.sent (id bigint generated always as identity, url text, headers jsonb, body jsonb, ms int);
  create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint language sql as $$ insert into net.sent (url, headers, body, ms) values (url, headers, body, timeout_milliseconds) returning id $$;
  create schema cron; create table cron.job (name text primary key, schedule text, command text);
  create function cron.schedule(n text, s text, c text) returns bigint language sql as $$ insert into cron.job values (n, s, c) on conflict (name) do update set schedule = s, command = c returning 1::bigint $$;`);
sql(file('001_accounts.sql'));
const s003 = file('003_alerts_schedule.sql').replace(/^create extension .*$/gm, '');
for (let i = 0; i < 2; i++) { sql(file('002_alerts.sql')); sql(s003); }   // twice: safe to run again

const U = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const PREFS = { trades: ['roofing'], areas: ['Scotland'], home: 'Scotland', reach: 'region' };
function person(n, prefs = PREFS, confirmed = true) { sql(`insert into auth.users values ('${U(n)}', 'm${n}@example.com', ${confirmed ? 'now()' : 'null'});` + (prefs ? `insert into public.user_state values ('${U(n)}', 'prefs', ${q(JSON.stringify(prefs))});` : '')); return U(n); }
const setAlerts = (u, on, f) => JSON.parse(sql(`select public.set_my_alerts(${on}, ${q(f)})`, u));
const row = (u, cols) => sql(`select ${cols} from public.alert_settings where user_id = '${u}'`);
const due = (day) => sql(`select string_agg(right(user_id::text, 2), ',' order by user_id) from public.alerts_due('${day}')`, 'service_role');
const wipe = () => sql('delete from auth.users');
const refused = (text, who) => assert.throws(() => sql(text, who), /permission denied/);

test('off until switched on: a new member has nothing, and my_alerts says off', () => {
  wipe(); const a = person(1);
  assert.deepEqual(JSON.parse(sql('select public.my_alerts()', a)), { on: false, frequency: 'weekly', last_sent_on: null });
  assert.equal(due('2026-12-29'), '');
});
test('nobody but the server reads or writes the tables; members and visitors have only their three functions', () => {
  wipe(); const a = person(1), b = person(2); setAlerts(a, true, 'daily');
  for (const who of [a, b, 'anon']) for (const t of ['alert_settings', 'alert_sends', 'alert_runs']) { refused(`select * from public.${t}`, who); refused(`delete from public.${t}`, who); }
  refused(`update public.alert_settings set is_on = true`, b);
  for (const who of [a, 'anon']) for (const f of [`alerts_due('2026-12-29')`, `alerts_count('2026-12-29')`, `alerts_claim('${a}', '2026-12-29', '{}', 1)`, `alerts_result(1, 'sent', '2026-12-29')`, `alerts_nothing('{}', '2026-12-29', '2026-12-29')`, `alerts_log('{}')`, `alerts_key_ok('x')`, `alerts_run()`]) refused(`select public.${f}`, who);
  refused('select public.alerts_run()', 'service_role');
  refused('select public.my_alerts()', 'anon'); refused(`select public.set_my_alerts(true, 'daily')`, 'anon');
  assert.equal(sql(`select bool_and(relrowsecurity) from pg_class where relname in ('alert_settings', 'alert_sends', 'alert_runs')`), 't');
});
test('a member changes only their own choice; a wrong frequency is refused', () => {
  wipe(); const a = person(1), b = person(2);
  assert.deepEqual(setAlerts(a, true, 'daily'), { on: true, frequency: 'daily', last_sent_on: null });
  assert.equal(JSON.parse(sql('select public.my_alerts()', b)).on, false);
  assert.throws(() => setAlerts(a, true, 'hourly'), /daily or weekly/); assert.throws(() => sql(`select public.set_my_alerts(null, 'daily')`, a), /on or off/);
  assert.equal(row(a, `turned_on_at is not null and turned_off_at is null`), 't');
  setAlerts(a, false, 'daily'); assert.equal(row(a, `is_on, turned_off_how`), 'f|settings');
});
test('the stop link: a visitor with the code stops only that member; again is fine; a wrong code does nothing', () => {
  wipe(); const a = person(1), b = person(2); setAlerts(a, true, 'daily'); setAlerts(b, true, 'daily'); const code = row(a, 'stop_code');
  assert.match(code, /^[0-9a-f]{64}$/); assert.notEqual(code, row(b, 'stop_code'));
  for (const bad of ['', 'x', '0'.repeat(64), code.slice(0, 63), code + "' or '1'='1"]) assert.equal(sql(`select public.stop_alerts(${q(bad)})`, 'anon'), 'f');
  assert.equal(sql('select public.stop_alerts(null)', 'anon'), 'f'); assert.equal(row(a, 'is_on'), 't');
  assert.equal(sql(`select public.stop_alerts('${code}')`, 'anon'), 't'); assert.equal(row(a, 'is_on, turned_off_how'), 'f|link'); assert.equal(row(b, 'is_on'), 't');
  assert.equal(sql(`select public.stop_alerts('${code}')`, 'anon'), 't'); assert.equal(due('2027-01-05'), '02');
});
const back = (u, on, checked) => sql(`update public.alert_settings set checked_on = ${q(checked)}, covered_on = ${q(on)} where user_id = '${u}'`);
test('due: daily each day, weekly from Monday once a week; an unconfirmed address never', () => {
  wipe(); for (const [n, f, ok] of [[1, 'daily', true], [2, 'weekly', true], [3, 'daily', false]]) { const u = person(n, PREFS, ok); setAlerts(u, true, f); back(u, '2026-12-30', '2026-12-30'); }   // a Wednesday
  assert.equal(due('2026-12-30'), ''); assert.equal(due('2026-12-31'), '01'); assert.equal(due('2027-01-03'), '01');   // Sunday
  assert.equal(due('2027-01-04'), '01,02'); assert.equal(due('2027-01-05'), '01,02');   // Monday; still due on Tuesday if Monday did not reach them
  back(U(2), '2027-01-04', '2027-01-04'); assert.equal(due('2027-01-10'), '01'); assert.equal(due('2027-01-11'), '01,02');
});
test('switched on: from today on; weekly on a Monday starts that day, else the next Monday', () => {
  wipe(); const a = person(1); setAlerts(a, true, 'weekly');
  assert.equal(row(a, `covered_on = public.alerts_uk_today() and checked_on = public.alerts_uk_today() - 1`), 't');
  back(a, '2026-01-01', '2026-01-01'); setAlerts(a, true, 'daily'); assert.equal(row(a, 'covered_on'), '2026-01-01', 'changing how often does not skip any tender');
  setAlerts(a, false, 'daily'); setAlerts(a, true, 'daily'); assert.equal(row(a, 'covered_on = public.alerts_uk_today()'), 't', 'off and on again: nothing from the time it was off');
});
const claim = (u, day, keys = ['k1']) => sql(`select public.alerts_claim('${u}', '${day}', ${arr(keys)}, ${keys.length})`, 'service_role');
const result = (id, s, cov, e) => sql(`select public.alerts_result(${id}, ${q(s)}, ${q(cov)}, ${q(e)})`, 'service_role');
const ready = (n, f = 'daily') => { const u = person(n); setAlerts(u, true, f); back(u, '2026-12-28', '2026-12-28'); return u; };
test('one email a day: the second claim of the day gets nothing, also after stop and start', () => {
  wipe(); const a = ready(1), id = claim(a, '2026-12-29'); assert.match(id, /^\d+$/); assert.equal(claim(a, '2026-12-29'), '');
  assert.equal(due('2026-12-29'), '', 'claimed and never finished: not tried again');
  result(id, 'sent', '2026-12-29'); setAlerts(a, false, 'daily'); setAlerts(a, true, 'daily'); assert.equal(claim(a, '2026-12-29'), '');
  assert.equal(sql(`select public.alerts_count('2026-12-29')`, 'service_role'), '1');
});
test('two senders at the same moment: only one gets the claim', async () => {
  wipe(); const a = ready(1); const { spawn } = await import('node:child_process');
  const one = () => new Promise((res) => { const p = spawn('psql', ['-h', dir, '-p', port, '-U', 'postgres', '-X', '-q', '-A', '-t', '-c', `select 'got', c from public.alerts_claim('${a}', '2026-12-29', '{k}', 1) c where c is not null`]); let o = ''; p.stdout.on('data', (d) => { o += d; }); p.on('close', () => res(o)); });
  const got = (await Promise.all(Array.from({ length: 12 }, one))).filter((x) => /got/.test(x)); assert.equal(got.length, 1);
});
test('stopped between being listed and being sent: no claim', () => { wipe(); const a = ready(1); sql(`select public.stop_alerts('${row(a, 'stop_code')}')`, 'anon'); assert.equal(claim(a, '2026-12-29'), ''); });
test('sent and unknown move the member on; failed does not; released leaves no trace', () => {
  wipe(); for (const [n, s] of [[1, 'sent'], [2, 'unknown'], [3, 'failed'], [4, 'released']]) result(claim(ready(n), '2026-12-29', ['key' + n]), s, '2026-12-29', 'x');
  for (const [n, want] of [[1, '2026-12-29|2026-12-29'], [2, '2026-12-29|2026-12-29'], [3, '2026-12-28|2026-12-28'], [4, '2026-12-28|2026-12-28']]) assert.equal(row(U(n), 'checked_on, covered_on'), want);
  assert.equal(due('2026-12-29'), '04', 'released: due again the same day; failed: not until tomorrow'); assert.equal(due('2026-12-30'), '01,02,03,04');
  const told = JSON.parse(sql(`select json_object_agg(right(user_id::text, 1), told) from public.alerts_due('2026-12-30')`, 'service_role'));
  assert.deepEqual(told, { 1: ['key1'], 2: ['key2'], 3: [], 4: [] });
  result(1, 'failed', '2026-12-29'); assert.throws(() => result(1, 'nonsense', '2026-12-29'), /unknown status/);
});
test('the longest-waiting member comes first', () => { wipe(); const a = ready(1), b = ready(2); back(b, '2026-12-20', '2026-12-20'); assert.equal(sql(`select right(user_id::text, 1) from public.alerts_due('2026-12-30', 1)`, 'service_role'), '2'); assert.ok(a); });
test('deleting the account deletes the choice and the record of emails', () => { wipe(); const a = ready(1); claim(a, '2026-12-29'); sql('select public.delete_my_account()', a); assert.equal(sql('select (select count(*) from public.alert_settings) + (select count(*) from public.alert_sends)'), '0'); });
test('the record is kept 180 days and run counts 30', () => {
  wipe(); const a = ready(1); claim(a, '2026-12-29'); claim(a, '2026-12-30'); sql(`update public.alert_sends set created_at = now() - interval '181 days' where sent_on = '2026-12-29'; insert into public.alert_runs (at, summary) values (now() - interval '31 days', '{}')`);
  sql(`select public.alerts_log('{"sent": 1}')`, 'service_role'); assert.equal(sql('select count(*) from public.alert_sends'), '1'); assert.equal(sql('select count(*) from public.alert_runs'), '1');
});
test('the schedule: one job, every 15 minutes in the day, showing the vault\u2019s own key; running the file twice keeps the key', () => {
  assert.equal(sql('select count(*), min(schedule) from cron.job'), '1|*/15 7-18 * * *'); const key = sql(`select secret from vault.secrets where name = 'alerts_key'`); assert.match(key, /^[0-9a-f]{64}$/);
  sql(sql('select command from cron.job') + ';'); const [url, k, body, ms] = sql(`select url, headers->>'x-alerts-key', body, ms from net.sent order by id desc limit 1`).split('|');
  assert.deepEqual([url, k, body, ms], ['https://yshqpizlwajqiwuozdcd.supabase.co/functions/v1/alerts', key, '{}', '140000']);
  assert.equal(sql(`select public.alerts_key_ok('${key}')`, 'service_role'), 't'); assert.equal(sql(`select public.alerts_key_ok('nope')`, 'service_role'), 'f'); assert.equal(sql(`select public.alerts_key_ok(null)`, 'service_role'), 'f');
});

test('the real sender on this database: sends once, not again in the same day, nothing the next day, a new tender the day after', async () => {
  wipe(); for (const n of [1, 2, 3]) ready(n); setAlerts(U(3), false, 'daily');
  sql(`update public.user_state set value = '{"trades":["electrical"],"areas":["Wales"]}' where user_id = '${U(2)}'`);
  const key = sql(`select secret from vault.secrets where name = 'alerts_key'`), sends = [];
  const T = (id, first) => ({ id, title: 'Roof ' + id, buyer: 'B', regions: ['Scotland'], trades: ['roofing'], value: null, deadline: '2099-01-20T12:00:00Z', published: first, first_seen: first });
  const w = { now: '', tenders: [] };
  const PARAMS = { alerts_key_ok: ['p_key'], alerts_due: ['p_day', 'p_limit'], alerts_count: ['p_day'], alerts_claim: ['p_user', 'p_day', 'p_keys', 'p_tenders'], alerts_result: ['p_id', 'p_status', 'p_covered', 'p_error'], alerts_nothing: ['p_users', 'p_day', 'p_covered'], alerts_log: ['p_summary'] };
  const f = async (url, init = {}) => {
    url = String(url); const b = init.body ? JSON.parse(init.body) : null;
    if (url.startsWith('https://script.google.com/')) { if (b.action === 'send') sends.push(b); return new Response('{"ok":true,"remaining":90}'); }
    if (url.includes('/rpc/')) {   // as PostgREST would: named arguments, as service_role
      const n = url.split('/').pop(), args = PARAMS[n].filter((p) => p in b).map((p) => `${p} => ` + (Array.isArray(b[p]) ? arr(b[p]) + (p === 'p_users' ? '::uuid[]' : '') : typeof b[p] === 'object' && b[p] ? q(JSON.stringify(b[p])) + '::jsonb' : b[p] == null ? 'null' : typeof b[p] === 'number' ? b[p] : q(b[p]))).join(', ');
      return new Response(sql(n === 'alerts_due' ? `select coalesce(json_agg(x), '[]') from public.${n}(${args}) x` : /result|nothing|log/.test(n) ? `select public.${n}(${args})` : `select coalesce(to_json(public.${n}(${args})), 'null')`, 'service_role') || null);
    }
    return new Response(JSON.stringify(url.includes('meta.json') ? { updated: w.now, trades: [['roofing', 'Roofing'], ['electrical', 'Electrical']], regions: ['Scotland', 'Wales'] } : url.includes('config.json') ? { contact: 'info@example.com', address: 'V6B 1C5', alerts_enabled: true } : w.tenders));
  };
  const env = { SUPABASE_URL: 'https://p.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'k', RELAY_URL: 'https://script.google.com/macros/s/T/exec', RELAY_TOKEN: 't', ALERTS_SEND: 'on' };
  const run = async (now, tenders) => { w.now = now; w.tenders = tenders; const r = await makeHandler({ env: (k) => env[k], fetch: f, now: () => Date.parse(now) })(new Request('https://x.co', { method: 'POST', headers: { 'x-alerts-key': key }, body: '{}' })); return r.json(); };
  const d29 = [T('old', '2026-12-10'), T('a', '2026-12-29')];
  let r = await run('2026-12-29T15:00:00Z', d29); assert.deepEqual([r.due, r.sent, r.nothing_new], [2, 1, 1]); assert.equal(sends[0].to, 'm1@example.com'); assert.match(sends[0].text, /Roof a/); assert.doesNotMatch(sends[0].text, /Roof old/); assert.ok(sends[0].text.includes('?c=' + row(U(1), 'stop_code')));
  r = await run('2026-12-29T15:15:00Z', d29); assert.deepEqual([r.due, sends.length], [0, 1]);
  r = await run('2026-12-30T15:00:00Z', d29); assert.deepEqual([r.due, r.nothing_new, sends.length], [2, 2, 1]);
  r = await run('2026-12-31T15:00:00Z', d29.concat(T('late', '2026-12-30'), T('new', '2026-12-31'))); assert.equal(r.sent, 1); assert.match(sends[1].text, /^2 open tenders/); assert.doesNotMatch(sends[1].text, /Roof a\b/);
  assert.equal(JSON.parse(sql('select public.my_alerts()', U(1))).last_sent_on, '2026-12-31'); assert.ok(!sql('select string_agg(summary::text, \' \') from public.alert_runs').includes('@example'));
});
