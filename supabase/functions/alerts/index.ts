// Bidly's alert emails: the sender. A Supabase edge function (Deno) the database starts every 15 minutes in the day
// (supabase/003_alerts_schedule.sql). It emails each member who switched alerts on the open tenders that are new since their last
// email and match their trades and area, at most once a day, and nothing when there is nothing new.
//
//   POST {}                                        a real run (still only a dry one unless sending is on, see below)
//   POST {"dry": true}                             sends nothing, writes nothing; answers with every email it would send
//   POST {"dry": true, "sample": {"trades": ["roofing"], "areas": ["Scotland"], "since": "2026-12-20"}}
//                                                  the email a member with these settings would get, with no member needed
//
// Who may call it: only the database. The header x-alerts-key is checked against the project's vault (alerts_key_ok).
// verify_jwt is off for this function because of that.
//
// It reads the same public files as the app (data/tenders.json, data/meta.json, config.json on bidly.guru) and matches with the
// app's own code (_shared/match.js). It sends through the company's Gmail relay (Google Apps Script: actions ping and send).
//
// Never twice: the member's row for the day is written before the email goes out (alerts_claim; one row per member per day). If the
// relay gives no clear answer the email may have gone, so it counts as sent. The limit: Gmail lets the account email about 100
// people a day. The relay says how many are left with every answer; sending stops while RESERVE are left (for the company's other
// mail) or at DAILY_CAP, and whoever was not reached is first in line the next day.
//
// Really sends only when ALL are true: ALERTS_SEND is "on"; and config.json on the site has alerts_enabled true (what the app and
// the Privacy Notice then say) or ALERTS_ONLY names the only addresses that may be emailed (a test).
//
// Secrets: RELAY_URL, RELAY_TOKEN, ALERTS_SEND. Optional: ALERTS_ONLY (comma list), ALERTS_DAILY_CAP (70), ALERTS_RESERVE (20),
// BIDLY_SITE (https://bidly.guru). From Supabase itself: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_SECRET_KEYS).
import '../_shared/match.js';

// deno-lint-ignore no-explicit-any
type Any = any;
declare const Deno: Any;
const BS: Any = (globalThis as Any).BS;

export type Env = (name: string) => string | undefined;
export interface Deps { env: Env; fetch: typeof fetch; now?: () => number }

const LIST_MAX = 15;              // tenders written out in one email; the rest are counted, with a link to Find work
const RUN_MS = 100_000;           // stop starting new emails after this (the free plan ends a function at 150 s)
const RELAY_MS = 45_000;
const WAIT_UNTIL_HOUR = 16;       // UTC: until then a run waits for the day's notices
const EMAIL_RE = /^[^\s@,;<>"]{1,64}@[^\s@,;<>"]+\.[^\s@,;<>"]{2,}$/;   // one address only (the relay would take a list)

const line = (s: unknown, max = 200): string => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > max ? t.slice(0, max - 1).trimEnd() + '\u2026' : t; };
const plural = (n: number, w: string): string => n + ' ' + w + (n === 1 ? '' : 's');
const list = (w: string[]): string => w.length < 2 ? (w[0] || '') : w.slice(0, -1).join(', ') + ' and ' + w[w.length - 1];

export interface Data { tenders: Any[]; groups: Map<string, { first: string; keys: string[] }>; config: Any; day: string }

/* The site's files, made ready as the app does it (work abroad marked, one card per tender). A tender's "first" is the first day
   Bidly had any of its notices, and its keys are those of all of them, so an amended notice is not new again. */
export function prepare(raw: Any[], meta: Any, config: Any): Data {
  BS.data.meta = meta;
  const keysOf = new Map<string, string[]>(), firstOf = new Map<string, string>();
  for (const t of raw) {
    BS.markAbroad(t);
    keysOf.set(t.id, BS.tenderKeys(t));
    firstOf.set(t.id, String(t.first_seen || t.published || '').slice(0, 10));
  }
  const tenders = BS.dedupe(raw), groups = new Map();
  for (const t of tenders) groups.set(t.id, { first: firstOf.get(t.id) || '', keys: keysOf.get(t.id)!.slice() });
  for (const id of Object.keys(tenders.aliases)) {
    const g = groups.get(tenders.aliases[id]), f = firstOf.get(id) || '';
    if (!g) continue;
    if (f && (!g.first || f < g.first)) g.first = f;
    for (const k of keysOf.get(id)!) if (!g.keys.includes(k)) g.keys.push(k);
  }
  return { tenders, groups, config, day: String(meta.updated || '').slice(0, 10) };
}

/* The member's settings as the app reads them. A member can write anything in their own row, so only known trades and regions are
   taken from it: nothing odd in one row can stop the run or get into an email. */
export function profile(prefs: Any): Any {
  const o = prefs && typeof prefs === 'object' ? prefs : {}, arr = (v: Any): Any[] => Array.isArray(v) ? v : [], meta = BS.data.meta;
  const trades = arr(meta.trades).map((t: Any) => t[0]), regions = arr(meta.regions).concat(['England']), one = (v: Any) => regions.includes(v) ? v : '';
  const pick = (v: Any, known: string[]) => [...new Set(arr(v))].filter((x) => known.includes(x as string));
  const area = pick(o.areas, regions);
  if (!area.length && arr(o.areas).length) return { trades: [], areas: [] };   // areas Bidly does not know: never read as "anywhere"
  BS.raw = { trades: pick(o.trades, trades), areas: area, home: one(o.home), reach: ['uk', 'near', 'region'].includes(o.reach) ? o.reach : '', min: Number(o.min) > 0 ? o.min : '', max: Number(o.max) > 0 ? o.max : '' };
  return BS.prefs();
}

/* New for this member: open, in the UK, in their trades and area (the app's N.isMine), first seen on or after `since`, and not told
   about before. Soonest to close first; no closing date last. */
export function fresh(d: Data, p: Any, since: string, told: string[]): Any[] {
  const seen = new Set(told || []);
  return d.tenders.filter((t) => {
    const g = d.groups.get(t.id)!;
    return g.first >= since && BS.nudge.isMine(t, p) && !g.keys.some((k) => seen.has(k));
  }).sort((a, b) => String(a.deadline || '9999').localeCompare(String(b.deadline || '9999')) || String(a.id).localeCompare(String(b.id)));
}

export interface Mail { subject: string; text: string; html: string }
/* The email. Every word from a notice is shortened to one line and escaped. */
export function compose(d: Data, p: Any, found: Any[], m: { frequency: string; first: boolean; stop: string }, site: string): Mail {
  const e = BS.esc, n = found.length, shown = found.slice(0, LIST_MAX), more = n - shown.length;
  const trades = list(p.trades.map((x: string) => BS.shortTrade(x))), area = !p.areas.length ? 'anywhere in the UK' : p.reach === 'near' && p.areas.length > 1 ? p.home + ' and next-door regions' : list(p.areas);
  const contact = String(d.config.contact), sender = BS.OPERATOR + ', ' + String(d.config.address);
  const since = m.first ? 'since you switched alert emails on' : 'since your last alert email';
  const intro = plural(n, 'open tender') + (n === 1 ? ' is' : ' are') + ' new on Bidly ' + since + ' and ' + (n === 1 ? 'matches' : 'match') + ' your trades (' + trades + ') and your area (' + area + '). Soonest to close first.';
  const size = p.min || p.max ? 'Your job size is not used to leave any out, so some may be too big or too small for you.' : '';
  const moreText = (more ? 'And ' + more + ' more, in' : 'All open tenders are in') + ' Find work:';
  const why = 'You get this email because you switched on ' + (m.frequency === 'daily' ? 'daily' : 'weekly') + ' alert emails in Bidly. We send at most one a day, and none when nothing is new.';
  const check = 'Bidly reads the notices automatically and can be wrong or out of date. Check the official notice before you bid.';
  const licence = 'Contains public sector information licensed under the Open Government Licence v3.0.';
  const find = site + '/#/find', settings = site + '/#/settings?to=alerts', privacy = site + '/#/privacy';
  const rows = shown.map((t) => ({
    title: line(t.title, 140) || 'Untitled notice', url: site + '/#/t/' + encodeURIComponent(t.id),
    facts: [line(t.buyer, 90) || 'Buyer not named', BS.regionsLabel(t.regions, t), t.value ? BS.money(t.value) : 'Value not published', t.deadline ? (t.deadline_kind === 'take_part' ? 'Ask to take part by ' : 'Closes ') + BS.dateTime(t.deadline) : BS.NO_CLOSING],
  }));
  const subject = plural(n, 'new tender') + ' for you on Bidly: ' + line(trades, 60) + ', ' + line(area, 50);
  const text = [intro, ...(size ? [size] : []), '',
    ...rows.flatMap((r) => [r.title, r.facts.join(' | '), r.url, '']),
    moreText, find, '', check, '', '--', why, 'Stop these emails (one tap, no sign-in): ' + m.stop, 'Change how often: ' + settings,
    'Sent by ' + sender + ' (Bidly). Contact: ' + contact, 'Privacy Notice: ' + privacy, licence].join('\n');
  const small = 'font-size:13px;line-height:1.5;color:#46566a;margin:0 0 8px', a = 'color:#7a5c00';
  const html = '<div style="font-family:Arial,Helvetica,sans-serif;color:#0b1b2e;max-width:600px;line-height:1.5;font-size:16px">' +
    '<p style="background:#0b1d33;color:#ffc907;font-size:20px;font-weight:bold;margin:0 0 16px;padding:12px 16px">Bidly</p>' +
    '<p style="margin:0 0 12px">' + e(intro) + '</p>' + (size ? '<p style="' + small + '">' + e(size) + '</p>' : '') +
    rows.map((r) => '<div style="border:1px solid #d6dbe1;border-radius:10px;padding:12px 14px;margin:0 0 10px"><p style="margin:0 0 4px;font-weight:bold"><a href="' + e(r.url) + '" style="' + a + '">' + e(r.title) + '</a></p>' +
      '<p style="margin:0;font-size:14px">' + r.facts.map((f) => e(f)).join('<br>') + '</p></div>').join('') +
    '<p style="margin:16px 0">' + (more ? 'And ' + more + ' more, in Find work. ' : '') + '<a href="' + e(find) + '" style="display:inline-block;background:#ffc907;color:#0b1b2e;font-weight:bold;text-decoration:none;padding:12px 18px;border-radius:8px">Open Find work</a></p>' +
    '<p style="' + small + '">' + e(check) + '</p>' +
    '<div style="border-top:1px solid #d6dbe1;padding-top:12px;margin-top:16px"><p style="' + small + '">' + e(why) + '</p>' +
    '<p style="' + small + ';font-size:15px"><a href="' + e(m.stop) + '" style="' + a + '"><b>Stop these emails</b></a> (one tap, no sign-in) &middot; <a href="' + e(settings) + '" style="' + a + '">Change how often</a></p>' +
    '<p style="' + small + '">Sent by ' + e(sender) + ' (Bidly). Contact: <a href="mailto:' + e(contact) + '" style="' + a + '">' + e(contact) + '</a>. <a href="' + e(privacy) + '" style="' + a + '">Privacy Notice</a>.</p>' +
    '<p style="' + small + '">' + e(licence) + '</p></div></div>';
  return { subject, text, html };
}

/* What the relay's answer means: sent; stop (it clearly did not send, and nor would the next one); failed (this one was refused);
   unknown (no clear answer: it may have gone). */
export function reading(status: number, body: string): { kind: 'sent' | 'stop' | 'failed' | 'unknown'; why: string; remaining: number | null } {
  let j: Any = null;
  try { j = JSON.parse(body); } catch (_e) { j = null; }
  if (!j || typeof j !== 'object' || typeof j.ok !== 'boolean') return { kind: 'unknown', why: 'no clear answer (HTTP ' + status + ')', remaining: null };
  const remaining = typeof j.remaining === 'number' ? j.remaining : null;
  if (j.ok) return { kind: 'sent', why: '', remaining };
  const why = line(j.error || 'refused', 160).replace(/[^\s@]+@[^\s@]+/g, '[address]');
  if (/quota|too many times|limit exceeded|rate limit/i.test(why)) return { kind: 'stop', why: 'limit: ' + why, remaining };
  if (/^bad token|^bad json|^unknown action/i.test(why)) return { kind: 'stop', why, remaining };
  return { kind: 'failed', why, remaining };
}
const masked = (email: string): string => email.replace(/^(.).*(@.*)$/, '$1***$2');

export function makeHandler(deps: Deps): (req: Request) => Promise<Response> {
  const env = deps.env, now = deps.now || (() => Date.now());
  const num = (name: string, dflt: number): number => { const s = env(name), v = Number(s); return s && Number.isFinite(v) && v >= 0 ? v : dflt; };
  const send = (status: number, body: Any) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

  function serverKey(): string {
    try { const k = JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}'); if (typeof k.default === 'string' && k.default) return k.default; } catch (_e) { /* the older key */ }
    return env('SUPABASE_SERVICE_ROLE_KEY') || '';
  }
  async function rpc(name: string, args: Any): Promise<Any> {
    const key = serverKey(), headers: Record<string, string> = { apikey: key, 'Content-Type': 'application/json' };
    if (!key.startsWith('sb_')) headers.Authorization = 'Bearer ' + key;
    const r = await deps.fetch(env('SUPABASE_URL') + '/rest/v1/rpc/' + name, { method: 'POST', headers, body: JSON.stringify(args), signal: AbortSignal.timeout(20_000) });
    const t = await r.text();
    if (!r.ok) throw new Error('database: ' + name + ' answered ' + r.status);
    return t ? JSON.parse(t) : null;
  }
  async function file(site: string, name: string): Promise<Any> {
    const r = await deps.fetch(site + '/' + name + '?alerts=' + Math.floor(now() / 600_000), { signal: AbortSignal.timeout(20_000) });
    if (!r.ok) throw new Error('site: ' + name + ' answered ' + r.status);
    return r.json();
  }
  async function relay(payload: Any) {
    try {
      const r = await deps.fetch(env('RELAY_URL')!, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...payload, token: env('RELAY_TOKEN') }), signal: AbortSignal.timeout(RELAY_MS) });
      return reading(r.status, await r.text());
    } catch (e) { return { kind: 'unknown' as const, why: 'relay not reached (' + ((e as Error)?.name || 'error') + ')', remaining: null }; }
  }

  async function run(body: Any): Promise<Any> {
    const start = now(), today: string = BS.london(start).date, site = (env('BIDLY_SITE') || 'https://bidly.guru').replace(/\/+$/, '');
    const only = (env('ALERTS_ONLY') || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
    const out: Any = { ok: true, day: today, dry: true, why_dry: '', due: 0, sent: 0, nothing_new: 0, no_trades: 0, not_on_test_list: 0, failed: 0, unknown: 0, left_for_later: 0, stopped: '' };
    const sample = body.dry === true && body.sample && typeof body.sample === 'object' ? body.sample : null;
    const due: Any[] = sample ? [{ user_id: 'sample', email: 'sample@example.com', prefs: sample, frequency: sample.frequency === 'daily' ? 'daily' : 'weekly', since: String(sample.since || today).slice(0, 10), first_email: true, stop_code: '0'.repeat(64), told: [] }]
      : (await rpc('alerts_due', { p_day: today, p_limit: 200 })) || [];
    out.due = due.length;
    if (!due.length) return out;

    const [meta, config, raw] = await Promise.all([file(site, 'data/meta.json'), file(site, 'config.json'), file(site, 'data/tenders.json')]);
    if (!Array.isArray(raw) || !raw.length || !meta || !Array.isArray(meta.trades) || !/^\d{4}-\d{2}-\d{2}/.test(String(meta.updated))) throw new Error('site: the tender data is not readable');
    if (!config || !EMAIL_RE.test(String(config.contact || '')) || !/\d/.test(String(config.address || ''))) throw new Error('site: config.json has no contact or postal address, so no email may be sent');
    const d = prepare(raw, meta, config);
    out.data_of = d.day;

    // a real run, or why not
    if (body.dry === true) out.why_dry = 'asked for';
    else if (env('ALERTS_SEND') !== 'on') out.why_dry = 'ALERTS_SEND is not on';
    else if (config.alerts_enabled !== true && !only.length) out.why_dry = 'alerts_enabled is not true in config.json';
    else if (!/^https:\/\/script\.google\.com\//.test(env('RELAY_URL') || '') || !env('RELAY_TOKEN')) out.why_dry = 'RELAY_URL or RELAY_TOKEN is not set';
    else out.dry = false;
    if (!out.dry && d.day < new Date(start).toISOString().slice(0, 10) && new Date(start).getUTCHours() < WAIT_UNTIL_HOUR) {
      out.stopped = 'waiting for today\u2019s notices'; out.left_for_later = due.length; return out;
    }

    const jobs: Any[] = [], nothing: string[] = [];
    for (const m of due) {
      if (!EMAIL_RE.test(m.email)) { out.failed++; continue; }
      if (!out.dry && only.length && !only.includes(m.email.toLowerCase())) { out.not_on_test_list++; continue; }   // left as they are
      const p = profile(m.prefs);
      if (!p.trades.length) { out.no_trades++; nothing.push(m.user_id); continue; }   // Settings says: pick a trade first
      const found = fresh(d, p, m.since, m.told);
      if (!found.length) { out.nothing_new++; nothing.push(m.user_id); continue; }
      jobs.push({ m, p, found });
    }
    const mail = (j: Any): Mail => compose(d, j.p, j.found, { frequency: j.m.frequency, first: j.m.first_email, stop: site + '/#/stopalerts?c=' + j.m.stop_code }, site);
    if (out.dry) {
      out.would_send = jobs.slice(0, 20).map((j) => ({ to: masked(j.m.email), frequency: j.m.frequency, since: j.m.since, tenders: j.found.map((t: Any) => t.id), ...mail({ ...j, m: { ...j.m, stop_code: 'the-member-own-code' } }) }));
      out.would_send_total = jobs.length;
      return out;
    }
    if (nothing.length) await rpc('alerts_nothing', { p_users: nothing, p_day: today, p_covered: d.day });
    if (!jobs.length) return out;

    // how many may go now
    const reserve = num('ALERTS_RESERVE', 20), cap = num('ALERTS_DAILY_CAP', 70);
    const ping = await relay({ action: 'ping' });
    if (ping.kind !== 'sent' || ping.remaining == null) { out.ok = false; out.stopped = 'relay: ' + (ping.why || 'it does not say how many emails are left'); out.left_for_later = jobs.length; return out; }
    let left = Math.min(ping.remaining - reserve, cap - (await rpc('alerts_count', { p_day: today })));
    let unclear = 0, i = 0;
    for (; i < jobs.length; i++) {
      if (left <= 0) { out.stopped = 'the daily limit'; break; }
      if (now() - start > RUN_MS) { out.stopped = 'time: the next run goes on'; break; }
      const j = jobs[i], c = mail(j), keys = [...new Set(j.found.flatMap((t: Any) => d.groups.get(t.id)!.keys))];
      const id = await rpc('alerts_claim', { p_user: j.m.user_id, p_day: today, p_keys: keys, p_tenders: j.found.length });
      if (id == null) continue;   // another run has them, or they have just stopped
      const r = await relay({ action: 'send', to: j.m.email, subject: c.subject, text: c.text, html: c.html, from_name: 'Bidly', reply_to: String(config.contact) });
      await rpc('alerts_result', { p_id: id, p_status: r.kind === 'stop' ? 'released' : r.kind, p_covered: d.day, p_error: r.why || null });
      if (r.kind === 'stop') { out.stopped = 'relay: ' + r.why; if (!/^limit/.test(r.why)) out.ok = false; break; }
      if (r.kind === 'sent') { out.sent++; left--; unclear = 0; } else if (r.kind === 'failed') out.failed++; else { out.unknown++; left--; unclear++; }
      if (r.remaining != null) left = Math.min(left, r.remaining - reserve);
      if (unclear >= 2) { i++; out.ok = false; out.stopped = 'relay: two emails with no clear answer'; break; }
    }
    out.left_for_later = jobs.length - i;
    return out;
  }

  return async function handler(req: Request): Promise<Response> {
    if (req.method !== 'POST') return send(405, { ok: false, error: 'method not allowed' });
    const key = req.headers.get('x-alerts-key') || '';
    if (!/^[0-9a-f]{64}$/.test(key)) return send(401, { ok: false, error: 'not allowed' });
    try { if ((await rpc('alerts_key_ok', { p_key: key })) !== true) return send(401, { ok: false, error: 'not allowed' }); }
    catch (_e) { return send(503, { ok: false, error: 'the key could not be checked' }); }
    let body: Any = {};
    try { body = JSON.parse((await req.text()) || '{}') || {}; } catch (_e) { return send(400, { ok: false, error: 'bad json' }); }
    let out: Any;
    try { out = await run(body); } catch (e) { out = { ok: false, error: line((e as Error)?.message || 'error', 200) }; }
    if (body.dry !== true && (out.due || !out.ok)) {   // counts only: never an address, never an email's text
      const { would_send: _w, ...summary } = out;
      try { await rpc('alerts_log', { p_summary: summary }); } catch (_e) { /* the answer still says it */ }
    }
    return send(out.ok ? 200 : 500, out);
  };
}

if (typeof Deno !== 'undefined' && Deno && typeof Deno.serve === 'function') {
  Deno.serve(makeHandler({ env: (k: string) => Deno.env.get(k), fetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, init) }));
}
