/* Plain-code tests for Nudge (js/nudge.js) on top of the full app's core.js and router.js. No browser, no network.
   Run: node app/simple/tests/nudge.test.js */
'use strict';
const path = require('path'), fs = require('fs');
const store = {};
global.window = globalThis;
global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
global.I = () => '';
let fetches = 0, gateway = null;   // gateway: a test's stand-in for the Nudge AI gateway (no real network)
global.fetch = (url, opts) => { fetches++; return gateway ? gateway(url, opts) : Promise.reject(new Error('no network in tests')); };
const APP = path.join(__dirname, '..', '..');
require(path.join(APP, 'js', 'core.js'));
require(path.join(APP, 'js', 'router.js'));
let AI = require(path.join(APP, 'simple', 'js', 'ai-client.js'));
const N = require(path.join(APP, 'simple', 'js', 'nudge.js'));
const BS = window.BS;
BS.data.meta = { trades: [['roofing', 'Roofing'], ['repairs-maintenance', 'Repairs & maintenance'], ['fit-out', 'Fit-out & refurbishment'], ['building', 'General building & new build'], ['electrical', 'Electrical']],
  regions: ['North East', 'North West', 'Yorkshire and the Humber', 'East Midlands', 'West Midlands', 'East of England', 'London', 'South East', 'South West', 'Wales', 'Scotland', 'Northern Ireland'], updated: '2026-12-18' };

let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS ' + name); } else { fail++; console.log('FAIL ' + name + (extra ? ' :: ' + extra : '')); } };
const at = d => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10) + 'T12:00:00Z';
const T = (o) => Object.assign({ id: 'x', title: 'X', buyer: 'Some Council', buyer_kind: 'Councils', regions: ['Scotland'], trades: ['roofing'], value: 100000, deadline: at(20), published: BS.today(), method: 'Open procedure', sme: null, lots: null, description: '', url: 'https://www.find-tender.service.gov.uk/Notice/1' }, o);
const P = (o) => Object.assign({ trades: ['roofing'], areas: ['Scotland'], home: 'Scotland', reach: 'region', min: '50000', max: '250000' }, o);
store['bs:prefs'] = JSON.stringify(P());

// ── Card names (simple5): sentence titles become buyer + a short plain name ──
{
  const nm = (title, o) => N.cardName(T(Object.assign({ title, trades: [], description: '' }, o || {})));
  const cases = [
    ['The object of the contract is to plant trees on land at Hill Park, Glasgow and maintain them for 5 years', 'Plant trees'],
    ['The Council wishes to upgrade the central heating systems in its sheltered housing stock', 'Upgrade central heating systems'],
    ['The Authority intends to appoint contractors for the replacement of windows and doors at various schools across the borough.', 'Windows and doors replacement'],
    ['The Trust is seeking a contractor to refurbish the ward kitchen at the main hospital site', 'Refurbish ward kitchen'],
    ['This contract is for the supply and installation of fire doors in council properties', 'Fire doors installation'],
    ['The Council wishes to resurface the car park at Civic Centre and erect new fencing', 'Resurface car park']
  ];
  cases.forEach(([title, want]) => { const r = nm(title); ok('sentence title -> "' + want + '"', r.name === want && r.derived && r.name.length <= 60, JSON.stringify(r)); });
  ok('sentence title never shown as the name', cases.every(([t]) => nm(t).name !== t && !/^The /.test(nm(t).name)));
  let r = nm('The object of the contract is the delivery of a managed service', { buyer: 'Y Council' });
  ok('sentence with no readable work and no trade: no name, "Trade not stated"', r.name === '' && r.notStated && r.buyer === 'Y Council', JSON.stringify(r));
  r = nm('The College requires a company to provide general services', { trades: ['roofing'], buyer: 'College' });
  ok('sentence with no readable work but a tagged trade: uses the trade', r.name === 'Roofing work' && !r.notStated, JSON.stringify(r));
  r = nm('Tenders are invited for the refurbishment of, public toilets, Back Lane car park', {});
  ok('sentence name is read from the description when the title has none', N.cardName(T({ title: 'The Council wishes to appoint a contractor for the works described below', trades: [], description: 'Works include the replacement of boilers at three depots.' })).name === 'Boilers replacement');
  r = nm('A name that is long enough to need cutting because it keeps going on and on and on past seventy characters in total');
  ok('long plain title is cut at a whole word with one ellipsis', r.name.length <= 71 && /\u2026$/.test(r.name) && !/\s\u2026/.test(r.name) && /^[A-Za-z ]+\u2026$/.test(r.name) && r.name.slice(0, -1).split(' ').every(w => /^(A|name|that|is|long|enough|to|need|cutting|because|it|keeps|going|on|and|past|seventy|characters|in|total)$/.test(w)), r.name);
  ok('a normal short name is untouched', nm('Public Toilet Refurbishment').name === 'Public Toilet Refurbishment' && nm('The Old Mill Refurbishment').name === 'The Old Mill Refurbishment');
  ok('"GB-Town:" prefix and code are not shown', nm('GB-Colchester: 0488-PA - Natural History Museum Tower Repairs and Re-Roof').name === 'Natural History Museum Tower Repairs and Re-Roof');
  r = nm('Boiler replacement at Whitehill Primary School and Nurs...', { description: 'Boiler replacement at Whitehill Primary School and Nursery. The works include new flues.' });
  ok('title ending in "..." is completed from the description, no dots left', r.name === 'Boiler replacement at Whitehill Primary School and Nursery' && !/\.\.\./.test(r.name), r.name);
  r = nm('Supply and installation of replacement boilers and heating controls at Northern Housing Est...');
  ok('title ending in "..." with no help: cut at a whole word, one clean ellipsis', /\u2026$/.test(r.name) && !/\.\.\./.test(r.name) && !/ Est\u2026$/.test(r.name), r.name);
  ok('N.what says "Trade not stated" when no trade', /Trade not stated/.test(N.what(T({ trades: [] }))) && !/not clear/.test(N.what(T({ trades: [] }))));
  ok('sentence detector: names are not sentences', !N.isSentenceTitle('Provision of Roofing Services') && !N.isSentenceTitle('The Old Mill Refurbishment') && N.isSentenceTitle('The Council wishes to plant trees at the park'));
}

// ── Can I bid? ──
let c = N.canBid(T(), P());
ok('full fit = Matches', c.state === 'ok' && c.label === 'Matches', JSON.stringify(c.rows));
ok('compared line names what was compared', /your trades \(Roofing\)/.test(c.compared) && /your area \(Scotland\)/.test(c.compared) && /£50k to £250k/.test(c.compared));
ok('unknown lists insurance and accreditations', /insurance/.test(c.unknownText) && /accreditations/.test(c.unknownText));
c = N.canBid(T({ value: null }), P());
ok('no value = Needs checking', c.state === 'check' && c.label === 'Needs checking');
ok('no value: unknown says value not published', /contract value \(not published\)/.test(c.unknownText));
c = N.canBid(T({ regions: ['London'] }), P());
ok('other region = Doesn\'t look like a fit', c.state === 'no' && /look like a fit/.test(c.label));
c = N.canBid(T({ value: 900000 }), P());
ok('value outside range = no', c.state === 'no' && c.rows.some(r => r.k === 'Job size' && r.s === 'no'));
c = N.canBid(T({ method: 'Call-off from a framework agreement' }), P());
ok('framework call-off = no, with reason', c.state === 'no' && c.rows.some(r => r.k === 'How to bid' && /already on a framework/.test(r.why)));
c = N.canBid(T({ method: 'Restricted procedure' }), P());
ok('restricted = Needs checking (shortlist first)', c.state === 'check' && c.rows.some(r => r.k === 'How to bid' && /shortlists/.test(r.why)));
c = N.canBid(T({ method: '' }), P());
ok('no procedure published = Needs checking', c.state === 'check' && c.rows.some(r => /not published/.test(r.why)));
c = N.canBid(T({ deadline: at(2) }), P());
ok('closes in 2 days = Needs checking (time)', c.state === 'check' && c.rows.some(r => r.k === 'Time to prepare'));
c = N.canBid(T(), P({ trades: [], areas: [], min: '', max: '', home: '', reach: 'region' }));
ok('no profile = Needs checking', c.state === 'check');
c = N.canBid(T({ trades: ['electrical'] }), P());
ok('other trade = Needs checking (trade tags are read from text)', c.state === 'check');
c = N.canBid(T({ deadline: at(-1) }), P());
ok('closed = no', c.state === 'no');

// ── summary and next step: from fields only ──
let s = N.summary(T({ buyer: 'UHI', trades: ['roofing', 'repairs-maintenance'], value: 240000, regions: ['Scotland'] }));
ok('summary from fields', /^UHI wants roofing and repairs work in Scotland, worth about £240k by the buyer’s estimate\. Closes \d\d \w{3}, in \d+ days\.$/.test(s), s);
s = N.summary(T({ value: null, regions: ['UK-wide'], trades: [] }));
ok('summary says not published and no region', /value not published/.test(s) && /with no region named/.test(s) && /Trade not stated/.test(s) && !/not clear/.test(s), s);
s = N.summary(T({ regions: ['East of England'] }));
ok('summary says "the East of England"', /in the East of England/.test(s), s);
ok('next step for a fit', /Save it to My bids/.test(N.nextStep(T(), null, null)));
ok('next step for a non-fit says skip', /^Skip it/.test(N.nextStep(T({ regions: ['London'] }), null, null)));
ok('next step when preparing', /checklist/.test(N.nextStep(T(), null, { status: 'preparing' })));

// ── explain and checklist ──
let x = N.explain(T({ description: 'Roof works. Bidders must hold CHAS. Public liability insurance of £5m is required.' }));
ok('explain quotes CHAS and insurance from the text', x.flags.some(f => f.what === 'CHAS' && /must hold CHAS/.test(f.quote)) && x.flags.some(f => /insurance/.test(f.what) && /£5m/.test(f.quote)));
x = N.explain(T({ description: '' }));
ok('explain with no text says so', x.noText && /not published/.test(x.missing));
ok('explain: sme unknown = Not published', x.items.some(i => i.k === 'Small firms' && i.text === 'Not published.'));
let cl = N.checklist(T({ deadline: '2027-01-11T12:00:00Z', description: 'Bidders must hold CHAS.' }));
ok('checklist submit line uses the real deadline', cl.some(i => i.id === 'submit' && /Mon 11 Jan 2027, 12:00/.test(i.text) && /Aim for 09 Jan 2027/.test(i.text)), JSON.stringify(cl.map(i => i.text)));
ok('checklist names the portal', /Find a Tender/.test(cl[0].text));
ok('checklist adds CHAS from the text', cl.some(i => /CHAS/.test(i.text)));
cl = N.checklist(T({ deadline: null }));
ok('checklist without a deadline says not published', cl.some(i => i.id === 'submit' && /not published/.test(i.text)));
cl = N.checklist(T({ method: 'Restricted procedure', lots: 3 }));
ok('checklist: restricted adds the questionnaire, lots adds a choice', cl.some(i => i.id === 'sq') && cl.some(i => i.id === 'lots' && /3 lots/.test(i.text)));

// ── reminders ──
const tr = T({ id: 'r1', deadline: at(5) });
N.setReminder(tr, 3);
ok('reminder kept on the device', JSON.parse(store['bs:reminders']).r1.days === 3);
ok('reminder date is 3 days before', N.remindAt(tr, 3) === new Date(Date.parse(tr.deadline) - 3 * 864e5).toISOString().slice(0, 10));
ok('reminder due only when its day has come', N.dueReminders([T({ id: 'r1', deadline: at(2) })]).length === 1 && N.dueReminders([tr]).length === 0);
N.clearReminder('r1');
ok('reminder removed', !JSON.parse(store['bs:reminders']).r1);
ok('calendar file has an alarm 3 days before', /TRIGGER:-P3D/.test(BS.router.ics([tr], 3)));

// ── briefing ──
const list = [T({ id: 'a', title: 'Best', deadline: at(20) }), T({ id: 'b', title: 'Soon', deadline: at(2) }), T({ id: 'c', title: 'Far away', regions: ['London'] }), T({ id: 'd', title: 'Old', published: '2026-01-01', value: null })];
let b = N.briefing(list, P(), {});
ok('briefing counts new matches and closing soon', /^2 new matches this week, 1 closing in 2 days\. 3 open tenders fit your work in all\.$/.test(b.lines[0]), b.lines[0]);
ok('briefing pick is the best fit with time to prepare', b.pick && b.pick.t.id === 'a', b.pick && b.pick.t.id);
ok('briefing why comes from fields', b.pick.why.because.some(w => /roofing is your trade/.test(w)) && b.pick.why.because.some(w => /Scotland is in your area/.test(w)) && b.pick.why.because.some(w => /£100k is in your range/.test(w)), JSON.stringify(b.pick.why));
ok('briefing leaves out a non-fit', !b.matches.some(m => m.t.id === 'c'));
b = N.briefing(list, P({ trades: [], areas: [], min: '', max: '', home: '' }), {});
ok('briefing without a profile asks for one', b.noProfile && /Tell me your trade/.test(b.lines[1]));
b = N.briefing(list, P(), { b: { at: BS.today() } });
ok('briefing mentions a saved bid closing soon', b.lines.some(l => /1 of your saved bids closes within 3 days/.test(l)));

// ── Ask Nudge reader ──
let p = N.parseAsk('roofing under 150k in Scotland', BS.data.meta);
ok('ask: roofing under 150k in Scotland', N.isSearch(p) && p.f.trades.join() === 'roofing' && p.f.regions.join() === 'Scotland' && p.f.max === '150000' && !p.f.min, JSON.stringify(p.f));
ok('ask: read as words', N.readAs(p).join(' · ') === 'Roofing · Scotland · up to £150k', N.readAs(p).join(' · '));
p = N.parseAsk('electrical between 50k and 2m in wales closing soon', BS.data.meta);
ok('ask: between, nation, closing soon', p.f.trades[0] === 'electrical' && p.f.regions[0] === 'Wales' && p.f.min === '50000' && p.f.max === '2000000' && p.f.days === 14, JSON.stringify(p.f));
p = N.parseAsk('roofers near Glasgow over £1.5m', BS.data.meta);
ok('ask: town to region with a note', p.f.regions[0] === 'Scotland' && p.f.min === '1500000' && p.notes.some(n => /glasgow/i.test(n) && /Scotland/.test(n)), JSON.stringify([p.f, p.notes]));
p = N.parseAsk('small jobs in northern ireland', BS.data.meta);
ok('ask: small jobs = up to £50k, Northern Ireland', p.f.max === '50000' && p.f.regions[0] === 'Northern Ireland', JSON.stringify(p.f));
p = N.parseAsk('how many open tenders', BS.data.meta);
ok('ask: a count is not a search', !N.isSearch(p) && p.intent === 'count' && p.route === 'code');
p = N.parseAsk('should I bid on this?', BS.data.meta);
ok('ask: a judgement goes to the AI route', p.route === 'worker');
p = N.parseAsk('roof bath refurbishment', BS.data.meta);
ok('ask: "bath" is not read as a town', !p.f.regions.length, JSON.stringify(p.f));
const rows = N.filter([T({ id: 'u', title: 'Job u', value: 95000 }), T({ id: 'v', title: 'Job v', value: 240000 }), T({ id: 'w', title: 'Job w', value: 95000, regions: ['London'] }), T({ id: 'n', title: 'Job n', value: null })], N.parseAsk('roofing under 150k in Scotland').f);
ok('ask filter: only the £95k Scotland roofing job', rows.map(t => t.id).join() === 'u', rows.map(t => t.id).join());

// ── router: who answers what ──
const CODE = ['how many open tenders', 'how many roofing tenders in Scotland', 'roofing under 150k in Scotland', 'what closes this week?', 'remind me 3 days before my bids close',
  'who wins most roofing work in Scotland?', 'average award value for roofing', '20% of £45,000', 'vat on 12000', 'small jobs in wales', 'help'];
const bad = CODE.filter(q => N.route(q, BS.data.meta).route === 'ai');
ok('router: counts, filters, matching, reminders, statistics and sums are never AI (' + CODE.length + ' phrasings)', !bad.length, bad.join(' | '));
ok('router: a search is a search', N.route('roofing under 150k in Scotland', BS.data.meta).route === 'search');
ok('router: a count is plain code and a simple count', N.route('how many open tenders', BS.data.meta).route === 'code' && N.isSimpleCount(N.route('how many open tenders', BS.data.meta)));
ok('router: a statistic is plain code but not a simple count', N.route('average award value for roofing', BS.data.meta).route === 'code' && !N.isSimpleCount(N.route('average award value for roofing', BS.data.meta)));
ok('router: free text the reader cannot read goes to AI (understand)', N.route('should I bid on the roofing job?', BS.data.meta).route === 'ai' && N.route('what is a dynamic purchasing system', BS.data.meta).route === 'ai');

// ── AI client (js/ai-client.js) with a stand-in gateway: no real network ──
const URL = 'https://gateway.example.test/v1/ai', ME = 'tester@example.test';
let signed = false, email = ME;
BS.auth = { signedIn: () => signed, session: () => (signed ? { user: { id: 'u1', email: email } } : null), token: () => Promise.resolve('tok-123'), changed: () => {} };
BS.data.tenders = [T({ id: 't1', title: 'Roof repairs', description: 'Contractors must hold CHAS.', internal_note: 'NOT PUBLISHED', saved_by: ['someone-else'] })];
const calls = [];
const reply = (status, body) => (url, opts) => { calls.push({ url, opts }); return Promise.resolve({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) }); };
const before = () => fetches;
(async () => {
  let f0, r;
  // off
  AI.configure({ ai_enabled: false, ai_gateway_url: URL, ai_allowlist: [ME] }); signed = true; f0 = before();
  r = await N.nudgeAI('explain', 't1', { text: '' });
  ok('AI off (ai_enabled false): plain code only, nothing extra, nothing sent', r.state === 'off' && !r.ok && r.extra === '' && fetches === f0, JSON.stringify(r));
  AI.configure({ ai_enabled: true, ai_gateway_url: '', ai_allowlist: [ME] });
  r = await N.nudgeAI('explain', 't1', { text: '' });
  ok('AI on but no gateway address: off, nothing sent', r.state === 'off' && fetches === f0);
  AI.configure({ ai_enabled: true, ai_gateway_url: 'http://plain-http.example.test/ai', ai_allowlist: [ME] });
  ok('a gateway address that is not https is ignored', !AI.switchedOn());
  // not signed in
  AI.configure({ ai_enabled: true, ai_gateway_url: URL, ai_allowlist: [ME] }); signed = false;
  r = await N.nudgeAI('explain', 't1', { text: '' });
  ok('not signed in: plain code only, nothing extra, nothing sent', r.state === 'signed-out' && r.extra === '' && fetches === f0, JSON.stringify(r));
  // not allowlisted
  signed = true; email = 'someone@example.test';
  r = await N.nudgeAI('explain', 't1', { text: '' });
  ok('signed in, not on the allowlist: "Smarter answers coming", nothing sent', r.state === 'not-allowed' && r.extra === 'Smarter answers coming' && fetches === f0, JSON.stringify(r));
  AI.configure({ ai_enabled: true, ai_gateway_url: URL, ai_allowlist: [] });
  email = ME; r = await N.nudgeAI('explain', 't1', { text: '' });
  ok('an empty allowlist lets nobody in', r.state === 'not-allowed' && fetches === f0);
  // refused kinds
  AI.configure({ ai_enabled: true, ai_gateway_url: URL, ai_allowlist: [ME] });
  r = await N.nudgeAI('count', null, { text: 'how many open tenders' });
  ok('AI refuses plain-code jobs (count), nothing sent', r.state === 'refused' && /plain code/.test(r.why) && fetches === f0);
  // allowlisted success
  gateway = reply(200, { ok: true, text: 'The buyer wants CHAS. Check the pack for insurance levels.', cached: false });
  r = await N.nudgeAI('explain', 't1', { text: 'What do they need?', email: ME, prefs: { trades: ['roofing'] } });
  const req = calls[calls.length - 1], body = req ? JSON.parse(req.opts.body) : {};
  ok('allowlisted: the gateway answers and the text comes back as Nudge\u2019s note', r.state === 'ok' && r.ok && /CHAS/.test(r.text) && r.cached === false && fetches === f0 + 1, JSON.stringify(r));
  ok('request: POST to the configured gateway with the visitor\u2019s token as Bearer', req && req.url === URL && req.opts.method === 'POST' && req.opts.headers.Authorization === 'Bearer tok-123' && req.opts.headers['Content-Type'] === 'application/json');
  ok('request body: app, kind, tender_id, payload, user_text_is_untrusted', body.app === 'bidly' && body.kind === 'explain' && body.tender_id === 't1' && body.user_text_is_untrusted === true && body.payload.text === 'What do they need?', JSON.stringify(body).slice(0, 300));
  ok('request body: only the tender\u2019s published fields and the typed words (no email, profile, other users\u2019 data)', Object.keys(body.payload).sort().join() === 'tender,text' && !('internal_note' in body.payload.tender) && !('saved_by' in body.payload.tender) && body.payload.tender.title === 'Roof repairs' && !JSON.stringify(body).includes(ME) && !JSON.stringify(body).includes('prefs'), JSON.stringify(body.payload.tender));
  // cache hit (memory, then this device after a fresh load)
  f0 = before();
  r = await N.nudgeAI('explain', 't1', { text: 'what do  THEY need' });
  ok('cache hit: same kind, tender and text (after normalising) is answered from memory, nothing sent', r.state === 'ok' && r.cached === true && /CHAS/.test(r.text) && fetches === f0, JSON.stringify(r));
  delete require.cache[require.resolve(path.join(APP, 'simple', 'js', 'ai-client.js'))];
  AI = require(path.join(APP, 'simple', 'js', 'ai-client.js')); AI.configure({ ai_enabled: true, ai_gateway_url: URL, ai_allowlist: [ME] });
  r = await N.nudgeAI('explain', 't1', { text: 'What do they need?' });
  ok('cache hit after a reload: kept on the device (localStorage), nothing sent', r.state === 'ok' && r.cached === true && fetches === f0);
  ok('cache key is n2|kind|tender|hash of the text', /^n2\|explain\|t1\|[0-9a-f]{8}$/.test(AI.key('explain', 't1', 'x')) && AI.key('explain', 't1', 'A  b!') === AI.key('explain', 't1', 'a b') && AI.key('explain', 't1', 'a') !== AI.key('checklist', 't1', 'a'));
  // busy
  gateway = reply(503, { ok: false }); f0 = before();
  r = await N.nudgeAI('checklist', 't1', { text: '' });
  ok('gateway 503: "Nudge is busy, try again", no note', r.state === 'busy' && r.extra === 'Nudge is busy, try again' && r.text === '' && r.status === 503 && fetches === f0 + 1, JSON.stringify(r));
  gateway = reply(429, { ok: false });
  r = await N.nudgeAI('understand', null, { text: 'is this a good one for me' });
  ok('gateway 429: busy', r.state === 'busy' && r.status === 429);
  gateway = reply(200, { ok: false, text: '' });
  r = await N.nudgeAI('understand', null, { text: 'another free text' });
  ok('gateway says ok:false: busy, nothing shown as an answer', r.state === 'busy' && r.text === '');
  // timeout
  AI.TIMEOUT_MS = 60;
  gateway = (url, opts) => { calls.push({ url, opts }); return new Promise((res, rej) => { opts.signal && opts.signal.addEventListener('abort', () => rej(new Error('aborted'))); }); };
  const t0 = Date.now();
  r = await N.nudgeAI('understand', null, { text: 'slow one' });
  ok('timeout: busy after the time limit (20 s in the app; 60 ms here)', r.state === 'busy' && r.why === 'timeout' && Date.now() - t0 < 2000, JSON.stringify(r));
  ok('the app\u2019s time limit is 20 s', (() => { delete require.cache[require.resolve(path.join(APP, 'simple', 'js', 'ai-client.js'))]; const fresh = require(path.join(APP, 'simple', 'js', 'ai-client.js')); const v = fresh.TIMEOUT_MS; AI = fresh; AI.configure({ ai_enabled: true, ai_gateway_url: URL, ai_allowlist: [ME] }); return v === 20000; })());
  // hashed allowlist entry
  const h = require('crypto').createHash('sha256').update(ME).digest('hex');
  AI.configure({ ai_enabled: true, ai_gateway_url: URL, ai_allowlist: ['sha256:' + h] });
  ok('an allowlist entry can be sha256:<hash> so no address is published', await AI.allowed() === true);
  email = 'other@example.test';
  ok('a hashed entry does not let a different address in', await AI.allowed() === false);
  // usage counter
  const u = AI.usageToday(), raw = JSON.stringify(AI.usage());
  ok('usage counter counts sent, ok, cached, busy, timeout, refused, not-allowed', u.sent >= 5 && u.ok >= 1 && u.cached >= 2 && u.busy >= 3 && u.timeout >= 1 && u.refused >= 1 && u.not_allowed >= 2, JSON.stringify(u));
  ok('usage counter holds numbers only (no text, email or tender)', !/tester|someone|t1|CHAS|slow/.test(raw) && Object.values(AI.usage()).every(d => Object.values(d).every(v => typeof v === 'number')));
  // one tender, one card (duplicate notices of the same tender)
  {
    const title = 'PKC14238 Central Heating Upgrade Phase 6';
    const d1 = T({ id: 'fts:tender:ocds-h6vhtk-aaa111', title, buyer: 'Perth and Kinross Council', published: '2026-12-01', deadline: at(10) });
    const d2 = T({ id: 'fts:tender:ocds-h6vhtk-bbb222', title: title.toUpperCase() + '  ', buyer: 'Perth and Kinross Council', published: '2026-12-10', deadline: at(12) });
    const d3 = T({ id: 'fts:tender:ocds-h6vhtk-ccc333', title: 'GB-Perth: ' + title, buyer: 'Perth & Kinross Council', published: '2026-12-05', deadline: at(12) });
    const other = T({ id: 'fts:tender:ocds-h6vhtk-ddd444', title: 'PKC14239 Central Heating Upgrade Phase 7', buyer: 'Perth and Kinross Council', published: '2026-12-10' });
    const sameTitleOtherBuyer = T({ id: 'cf:tender:ocds-b5fd17-eee555', title, buyer: 'Another Council', published: '2026-12-10' });
    let r = N.dedupe([d1, d2, d3, other]);
    ok('three notices of one tender become one card, the other tender stays', r.length === 2 && r.some(x => x.id === d2.id) && r.some(x => x.id === other.id), JSON.stringify(r.map(x => x.id)));
    ok('the latest notice (by published date) is the one kept', r.filter(x => /heating upgrade phase 6/i.test(x.title))[0].id === d2.id);
    ok('dropped ids point at the kept id (so saved tenders still open)', r.aliases[d1.id] === d2.id && r.aliases[d3.id] === d2.id && !(d2.id in r.aliases));
    ok('the same title at a different buyer is a different tender', N.dedupe([d2, sameTitleOtherBuyer]).length === 2);
    const o1 = T({ id: 'fts:tender:ocds-h6vhtk-zzz999', title: 'Roof A', buyer: 'B1', published: '2026-11-01' }), o2 = T({ id: 'x', ocid: 'ocds-h6vhtk-zzz999', title: 'Roof A renamed', buyer: 'B1', published: '2026-12-01' });
    r = N.dedupe([o1, o2]);
    ok('the same ocid is one tender even if the title changed', r.length === 1 && r[0].id === 'x');
    r = N.dedupe([d2, d1]);
    ok('input order does not decide which notice is kept', r.length === 1 && r[0].id === d2.id);
    ok('nothing to merge: same list back, no aliases', N.dedupe([other, sameTitleOtherBuyer]).length === 2 && Object.keys(N.dedupe([other]).aliases).length === 0);
    ok('empty and missing lists are fine', N.dedupe([]).length === 0 && N.dedupe(null).length === 0);
    const bp = P({ trades: [], areas: [], min: '', max: '' });
    ok('briefing: the open count is the deduped number', N.briefing([d1, d2, d3, other], bp, {}).open === 2);
    ok('briefing: matches list the tender once', N.briefing([d1, d2, d3, other], P(), {}).matches.filter(x => /phase 6/i.test(x.t.title)).length === 1);
    ok('Find work filter: the tender is listed once', N.filter([d1, d2, d3, other], {}, P()).filter(t => /phase 6/i.test(t.title)).length === 1 && N.filter([d1, d2, d3, other], {}, P()).length === 2);
    const closed = T({ id: 'fts:tender:ocds-h6vhtk-old', title, buyer: 'Perth and Kinross Council', published: '2026-12-15', deadline: at(-3) });
    ok('a closed newer notice does not hide itself: the latest notice decides, and a closed tender is not counted', N.briefing([d1, closed], bp, {}).open === 0);
  }

  // shipped switch and code
  const cfg = JSON.parse(fs.readFileSync(path.join(APP, 'config.json'), 'utf8'));
  ok('shipped config.json: ai_enabled false, no gateway, empty allowlist', cfg.ai_enabled === false && cfg.ai_gateway_url === '' && Array.isArray(cfg.ai_allowlist) && cfg.ai_allowlist.length === 0);
  const src = ['nudge.js', 'simple.js', 'ai-client.js', 'account-simple.js'].map(f => fs.readFileSync(path.join(APP, 'simple', 'js', f), 'utf8')).join('\n');
  ok('no AI provider address, key or email address in the code', !/anthropic|openai|api\.claude|generativelanguage|sk-[a-z0-9]{8}/i.test(src) && !/[a-z0-9._-]+@[a-z0-9-]+\.[a-z]{2,}/i.test(src.replace(/you@example\.co\.uk/g, '')));

  // ── simple6: the overview's award tiles and price graph (published awards only, nothing invented) ──
  {
    const A = (o) => Object.assign({ id: 'aw:' + Math.random().toString(36).slice(2), title: 'Award', buyer: 'B Council', regions: ['Scotland'], trades: ['roofing'], value: 100000, framework: false, counted: true, date: '2026-06-10', suppliers: ['Firm Ltd'], url: 'https://www.find-tender.service.gov.uk/Notice/1' }, o);
    const aw = [
      A({ date: '2026-01-05', value: 100000 }), A({ date: '2026-01-20', value: 300000 }), A({ date: '2026-01-25', value: 200000 }),   // Jan: median 200000
      A({ date: '2026-03-02', value: 50000 }), A({ date: '2026-03-09', value: 70000 }),                                               // Mar: median 60000
      A({ date: '2026-05-01', value: 90000 }),
      A({ date: '2026-08-01', value: 120000, suppliers: ['Newest Roofing Ltd'] }),
      A({ date: '2026-08-02', value: 999999, counted: false, framework: true }),         // a framework ceiling: not a price
      A({ date: '2026-08-03', value: null, counted: false }),                            // no value
      A({ date: '', value: 500000 }),                                                    // no date
      A({ date: '2099-01-01', value: 500000 }),                                          // a future date is not reliable
      A({ date: '2026-08-04', value: 400000, overseas: 'Cyprus' }),                      // abroad
      A({ date: '2026-08-05', value: 400000, foreign: 'EUR' }),                          // another currency
      A({ date: '2026-07-01', value: 777000, trades: ['electrical'] }),                  // another trade
      A({ date: '2026-07-02', value: 666000, regions: ['London'] }),                     // another region
      A({ date: '2024-12-01', value: 1, }),                                              // outside the 12 months
    ];
    const tradeArea = N.awardScopes(P())[0];
    const ser = N.priceSeries(aw, tradeArea);
    ok('price series: 12 month slots ending with the latest month that has an award', ser.slots.length === 12 && ser.slots[11] === '2026-08' && ser.slots[0] === '2025-09', ser.slots.join());
    ok('price series: medians by month exactly (odd and even counts), months with no award have no point', JSON.stringify(ser.points) === JSON.stringify([{ month: '2026-01', median: 200000, n: 3 }, { month: '2026-03', median: 60000, n: 2 }, { month: '2026-05', median: 90000, n: 1 }, { month: '2026-08', median: 120000, n: 1 }]), JSON.stringify(ser.points));
    ok('price series leaves out framework ceilings, no value, no date, future dates, abroad, other currencies, other trades and regions', ser.awards === 7);
    ok('price series names its source portal', ser.sources.join() === 'Find a Tender');
    const sc = N.priceScope(aw, P());
    ok('price scope: 4 months is enough to draw, for my own trade and area (not widened)', sc.enough === true && sc.widened === false && sc.scope.key === 'trade-area');
    const few = N.priceScope(aw.slice(0, 5), P());
    ok('price scope: fewer than 4 months anywhere is "not enough" (the honest empty state), never padded', few.enough === false && few.points.length === 2 && few.points.every(x => x.n > 0));
    const wide = N.priceScope(aw.concat([A({ trades: ['electrical'], date: '2026-02-01', value: 10 }), A({ trades: ['electrical'], date: '2026-04-01', value: 10 })]).map(a => a.trades[0] === 'roofing' && a.date >= '2026-03' ? Object.assign({}, a, { trades: ['painting'] }) : a), P());
    ok('price scope widens to the area, all trades, and says so', wide.enough && wide.widened && wide.scope.key === 'area' && /Scotland, all trades/.test(wide.scope.label), JSON.stringify(wide.scope));
    ok('price scope without a profile is all UK', N.priceScope(aw, null).scope.key === 'uk');
    ok('median: odd, even, empty', N.median([3, 1, 2]) === 2 && N.median([1, 2, 3, 10]) === 2.5 && N.median([]) === null);
    const rw = N.recentWins(aw, P(), 3);
    ok('recent wins: newest dated award with a named winner first (a win with no value published still counts), in my trade and area', rw.list.length === 3 && rw.list.map(a => a.date).join() === '2026-08-03,2026-08-02,2026-08-01' && rw.list[2].suppliers[0] === 'Newest Roofing Ltd' && !rw.widened && rw.list.every(a => a.date && a.date <= BS.today() && !a.overseas && !a.foreign && a.regions.includes('Scotland') && a.trades.includes('roofing')));
    const rw2 = N.recentWins([A({ date: '2026-05-01' }), A({ trades: ['electrical'], date: '2026-06-01' }), A({ trades: ['electrical'], date: '2026-07-01' })], P(), 3);
    ok('recent wins widen when my trade and area have too few, and say so', rw2.widened && rw2.scope.key === 'area' && rw2.list.length === 3);
    ok('recent wins skip an award with no winner named', N.recentWins([A({ suppliers: [] }), A({ suppliers: [''] })], P(), 3).list.length === 0);
  }

  // ── simple6: the beige accent: no mint-teal left, one place for the colour, AA contrast ──
  {
    const css = fs.readFileSync(path.join(APP, 'simple', 'css', 'simple.css'), 'utf8');
    const js = ['nudge.js', 'simple.js', 'ai-client.js', 'account-simple.js', 'examples.js'].map(f => fs.readFileSync(path.join(APP, 'simple', 'js', f), 'utf8')).join('\n');
    ok('no mint-teal left in Simple\u2019s CSS or JS (#5ED6B5, #19856D, #1FA588, rgba(94,214,181))', !/5ed6b5|19856d|1fa588|94,\s*214,\s*181/i.test(css + js));
    const root = /:root\s*\{([^}]*)\}/.exec(css)[1];
    ok('the accent is set once, in :root: sand #F1E6D0, deeper #D9C7A3, navy ink, sand-brown on light', /--accent:\s*#F1E6D0/.test(root) && /--accent-deep:\s*#D9C7A3/.test(root) && /--accent-ink:\s*#0b1b2e/.test(root) && /--accent-dark:\s*#6B5532/.test(root) && /--paper:\s*#FBF8F2/.test(root) && /--sand:\s*#F1E6D0/.test(root));
    ok('no other hard-coded beige outside the variables', (css.match(/#F1E6D0|#D9C7A3/gi) || []).length === (css.slice(0, css.indexOf(':root')).match(/#F1E6D0|#D9C7A3/gi) || []).length + 3, String((css.match(/#F1E6D0|#D9C7A3/gi) || []).length));
    const L = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
    const R = (a, b) => { const x = L(a), y = L(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const pairs = [['#F1E6D0', '#0c2a44', 4.5, 'sand text on the lightest navy'], ['#0b1b2e', '#F1E6D0', 4.5, 'navy text on sand'], ['#0b1b2e', '#FBF8F2', 4.5, 'navy text on paper'],
      ['#6B5532', '#FBF8F2', 4.5, 'sand-brown text on paper'], ['#6B5532', '#F1E6D0', 4.5, 'sand-brown text on sand'], ['#4a5a6e', '#F1E6D0', 4.5, 'muted text on sand'], ['#4a5a6e', '#FBF8F2', 4.5, 'muted text on paper'],
      ['#D9C7A3', '#0c2a44', 3, 'deeper sand border on navy'], ['#7a5c00', '#F1E6D0', 3, 'yellow button edge on sand'], ['#0b1d33', '#FBF8F2', 3, 'navy chart bars on paper'], ['#ffc907', '#0f2b47', 3, 'yellow chart bars on a navy card']];
    const bad = pairs.filter(x => R(x[0], x[1]) < x[2]);
    ok('beige palette meets AA: ' + pairs.map(x => x[3] + ' ' + R(x[0], x[1]).toFixed(2)).join(', '), !bad.length, bad.map(x => x[3]).join());
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL crashed ' + e.stack); process.exit(1); });
