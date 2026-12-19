/* Bidly unit tests. Plain Node, no browser, no network.
   Run: node app/tests/unit.test.js
   1. Nudge (js/nudge/*.js), the data layer's dedupe (js/data.js), the Ask reader (js/reader.js) and the AI client (js/ai.js)
      with a stand-in gateway.
   2. The one codebase: colours only in css/tokens.css, one build version, every file in app/ used, no old trees or flags. */
'use strict';
const path = require('path'), fs = require('fs');
const store = {};
global.window = globalThis;
global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
global.I = () => '';
let fetches = 0, gateway = null;   // gateway: a test's stand-in for the Nudge AI gateway (no real network)
global.fetch = (url, opts) => { fetches++; return gateway ? gateway(url, opts) : Promise.reject(new Error('no network in tests')); };
const APP = path.join(__dirname, '..');
require(path.join(APP, 'js', 'core.js'));
require(path.join(APP, 'js', 'data.js'));
['fit', 'text', 'market', 'ask'].forEach(f => require(path.join(APP, 'js', 'nudge', f + '.js')));
require(path.join(APP, 'js', 'reader.js'));
let AI = require(path.join(APP, 'js', 'ai.js'));
const BS = window.BS, N = BS.nudge;
BS.data.meta = { trades: [['roofing', 'Roofing'], ['repairs-maintenance', 'Repairs & maintenance'], ['fit-out', 'Fit-out & refurbishment'], ['building', 'General building & new build'], ['electrical', 'Electrical']],
  regions: ['North East', 'North West', 'Yorkshire and the Humber', 'East Midlands', 'West Midlands', 'East of England', 'London', 'South East', 'South West', 'Wales', 'Scotland', 'Northern Ireland'], updated: '2026-12-18' };

/* Every file of the app (tests/ and data/ left out) and its JavaScript. */
function allFiles(dir) {
  dir = dir || APP; let out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (!['tests', 'data'].includes(e.name) || dir !== APP) out = out.concat(allFiles(p)); } else out.push(p);
  }
  return out;
}
function allJs() { return allFiles().filter(f => /\.js$/.test(f)); }

let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS ' + name); } else { fail++; console.log('FAIL ' + name + (extra ? ' :: ' + extra : '')); } };
const at = d => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10) + 'T12:00:00Z';
const T = (o) => Object.assign({ id: 'x', title: 'X', buyer: 'Some Council', buyer_kind: 'Councils', regions: ['Scotland'], trades: ['roofing'], value: 100000, deadline: at(20), published: BS.today(), method: 'Open procedure', sme: null, lots: null, description: '', url: 'https://www.find-tender.service.gov.uk/Notice/1' }, o);
const P = (o) => Object.assign({ trades: ['roofing'], areas: ['Scotland'], home: 'Scotland', reach: 'region', min: '50000', max: '250000' }, o);
store['bs:prefs'] = JSON.stringify(P());

// ── Card names: sentence titles become buyer + a short plain name ──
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
ok('calendar file has an alarm 3 days before', /TRIGGER:-P3D/.test(BS.reader.ics([tr], 3)));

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
ok('ask: a judgement goes to the AI route', p.route === 'ai');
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

// ── AI client (js/ai.js) with a stand-in gateway: no real network ──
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
  r = await AI.nudgeAI('explain', 't1', { text: '' });
  ok('AI off (ai_enabled false): plain code only, nothing extra, nothing sent', r.state === 'off' && !r.ok && r.extra === '' && fetches === f0, JSON.stringify(r));
  AI.configure({ ai_enabled: true, ai_gateway_url: '', ai_allowlist: [ME] });
  r = await AI.nudgeAI('explain', 't1', { text: '' });
  ok('AI on but no gateway address: off, nothing sent', r.state === 'off' && fetches === f0);
  AI.configure({ ai_enabled: true, ai_gateway_url: 'http://plain-http.example.test/ai', ai_allowlist: [ME] });
  ok('a gateway address that is not https is ignored', !AI.switchedOn());
  // not signed in
  AI.configure({ ai_enabled: true, ai_gateway_url: URL, ai_allowlist: [ME] }); signed = false;
  r = await AI.nudgeAI('explain', 't1', { text: '' });
  ok('not signed in: plain code only, nothing extra, nothing sent', r.state === 'signed-out' && r.extra === '' && fetches === f0, JSON.stringify(r));
  // not allowlisted
  signed = true; email = 'someone@example.test';
  r = await AI.nudgeAI('explain', 't1', { text: '' });
  ok('signed in, not on the allowlist: "Smarter answers coming", nothing sent', r.state === 'not-allowed' && r.extra === 'Smarter answers coming' && fetches === f0, JSON.stringify(r));
  AI.configure({ ai_enabled: true, ai_gateway_url: URL, ai_allowlist: [] });
  email = ME; r = await AI.nudgeAI('explain', 't1', { text: '' });
  ok('an empty allowlist lets nobody in', r.state === 'not-allowed' && fetches === f0);
  // refused kinds
  AI.configure({ ai_enabled: true, ai_gateway_url: URL, ai_allowlist: [ME] });
  r = await AI.nudgeAI('count', null, { text: 'how many open tenders' });
  ok('AI refuses plain-code jobs (count), nothing sent', r.state === 'refused' && /plain code/.test(r.why) && fetches === f0);
  // allowlisted success
  gateway = reply(200, { ok: true, text: 'The buyer wants CHAS. Check the pack for insurance levels.', cached: false });
  r = await AI.nudgeAI('explain', 't1', { text: 'What do they need?', email: ME, prefs: { trades: ['roofing'] } });
  const req = calls[calls.length - 1], body = req ? JSON.parse(req.opts.body) : {};
  ok('allowlisted: the gateway answers and the text comes back as Nudge\u2019s note', r.state === 'ok' && r.ok && /CHAS/.test(r.text) && r.cached === false && fetches === f0 + 1, JSON.stringify(r));
  ok('request: POST to the configured gateway with the visitor\u2019s token as Bearer', req && req.url === URL && req.opts.method === 'POST' && req.opts.headers.Authorization === 'Bearer tok-123' && req.opts.headers['Content-Type'] === 'application/json');
  ok('request body: app, kind, tender_id, payload, user_text_is_untrusted', body.app === 'bidly' && body.kind === 'explain' && body.tender_id === 't1' && body.user_text_is_untrusted === true && body.payload.text === 'What do they need?', JSON.stringify(body).slice(0, 300));
  ok('request body: only the tender\u2019s published fields and the typed words (no email, profile, other users\u2019 data)', Object.keys(body.payload).sort().join() === 'tender,text' && !('internal_note' in body.payload.tender) && !('saved_by' in body.payload.tender) && body.payload.tender.title === 'Roof repairs' && !JSON.stringify(body).includes(ME) && !JSON.stringify(body).includes('prefs'), JSON.stringify(body.payload.tender));
  // cache hit (memory, then this device after a fresh load)
  f0 = before();
  r = await AI.nudgeAI('explain', 't1', { text: 'what do  THEY need' });
  ok('cache hit: same kind, tender and text (after normalising) is answered from memory, nothing sent', r.state === 'ok' && r.cached === true && /CHAS/.test(r.text) && fetches === f0, JSON.stringify(r));
  delete require.cache[require.resolve(path.join(APP, 'js', 'ai.js'))];
  AI = require(path.join(APP, 'js', 'ai.js')); AI.configure({ ai_enabled: true, ai_gateway_url: URL, ai_allowlist: [ME] });
  r = await AI.nudgeAI('explain', 't1', { text: 'What do they need?' });
  ok('cache hit after a reload: kept on the device (localStorage), nothing sent', r.state === 'ok' && r.cached === true && fetches === f0);
  ok('cache key is n2|kind|tender|hash of the text', /^n2\|explain\|t1\|[0-9a-f]{8}$/.test(AI.key('explain', 't1', 'x')) && AI.key('explain', 't1', 'A  b!') === AI.key('explain', 't1', 'a b') && AI.key('explain', 't1', 'a') !== AI.key('checklist', 't1', 'a'));
  // busy
  gateway = reply(503, { ok: false }); f0 = before();
  r = await AI.nudgeAI('checklist', 't1', { text: '' });
  ok('gateway 503: "Nudge is busy, try again", no note', r.state === 'busy' && r.extra === 'Nudge is busy, try again' && r.text === '' && r.status === 503 && fetches === f0 + 1, JSON.stringify(r));
  gateway = reply(429, { ok: false });
  r = await AI.nudgeAI('understand', null, { text: 'is this a good one for me' });
  ok('gateway 429: busy', r.state === 'busy' && r.status === 429);
  gateway = reply(200, { ok: false, text: '' });
  r = await AI.nudgeAI('understand', null, { text: 'another free text' });
  ok('gateway says ok:false: busy, nothing shown as an answer', r.state === 'busy' && r.text === '');
  // timeout
  AI.TIMEOUT_MS = 60;
  gateway = (url, opts) => { calls.push({ url, opts }); return new Promise((res, rej) => { opts.signal && opts.signal.addEventListener('abort', () => rej(new Error('aborted'))); }); };
  const t0 = Date.now();
  r = await AI.nudgeAI('understand', null, { text: 'slow one' });
  ok('timeout: busy after the time limit (20 s in the app; 60 ms here)', r.state === 'busy' && r.why === 'timeout' && Date.now() - t0 < 2000, JSON.stringify(r));
  ok('the app\u2019s time limit is 20 s', (() => { delete require.cache[require.resolve(path.join(APP, 'js', 'ai.js'))]; const fresh = require(path.join(APP, 'js', 'ai.js')); const v = fresh.TIMEOUT_MS; AI = fresh; AI.configure({ ai_enabled: true, ai_gateway_url: URL, ai_allowlist: [ME] }); return v === 20000; })());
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
    let r = BS.dedupe([d1, d2, d3, other]);
    ok('three notices of one tender become one card, the other tender stays', r.length === 2 && r.some(x => x.id === d2.id) && r.some(x => x.id === other.id), JSON.stringify(r.map(x => x.id)));
    ok('the latest notice (by published date) is the one kept', r.filter(x => /heating upgrade phase 6/i.test(x.title))[0].id === d2.id);
    ok('dropped ids point at the kept id (so saved tenders still open)', r.aliases[d1.id] === d2.id && r.aliases[d3.id] === d2.id && !(d2.id in r.aliases));
    ok('the same title at a different buyer is a different tender', BS.dedupe([d2, sameTitleOtherBuyer]).length === 2);
    const o1 = T({ id: 'fts:tender:ocds-h6vhtk-zzz999', title: 'Roof A', buyer: 'B1', published: '2026-11-01' }), o2 = T({ id: 'x', ocid: 'ocds-h6vhtk-zzz999', title: 'Roof A renamed', buyer: 'B1', published: '2026-12-01' });
    r = BS.dedupe([o1, o2]);
    ok('the same ocid is one tender even if the title changed', r.length === 1 && r[0].id === 'x');
    r = BS.dedupe([d2, d1]);
    ok('input order does not decide which notice is kept', r.length === 1 && r[0].id === d2.id);
    ok('nothing to merge: same list back, no aliases', BS.dedupe([other, sameTitleOtherBuyer]).length === 2 && Object.keys(BS.dedupe([other]).aliases).length === 0);
    ok('empty and missing lists are fine', BS.dedupe([]).length === 0 && BS.dedupe(null).length === 0);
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
  const src = allJs().map(f => fs.readFileSync(f, 'utf8')).join('\n');
  ok('no AI provider address, key or email address in the code', !/anthropic|openai|api\.claude|generativelanguage|sk-[a-z0-9]{8}/i.test(src) && !/[a-z0-9._-]+@[a-z0-9-]+\.[a-z]{2,}/i.test(src.replace(/you@example\.co\.uk/g, '')));

  // ── the overview's award tiles and price graph (published awards only, nothing invented) ──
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

  // ── the beige accent: no mint-teal left, one place for the colour, AA contrast ──
  {
    const css = fs.readFileSync(path.join(APP, 'css', 'tokens.css'), 'utf8'), allCss = allFiles().filter(f => /\.css$/.test(f)).map(f => fs.readFileSync(f, 'utf8')).join('\n');
    const js = allJs().map(f => fs.readFileSync(f, 'utf8')).join('\n');
    ok('no mint-teal left anywhere in the app\u2019s CSS or JS (#5ED6B5, #19856D, #1FA588, rgba(94,214,181))', !/5ed6b5|19856d|1fa588|94,\s*214,\s*181/i.test(allCss + js + fs.readFileSync(path.join(APP, 'index.html'), 'utf8')));
    const root = /:root\s*\{([^}]*)\}/.exec(css)[1];
    ok('the accent is set once, in :root: sand #F1E6D0, deeper #D9C7A3, navy ink, sand-brown on light', /--accent:\s*#F1E6D0/.test(root) && /--accent-deep:\s*#D9C7A3/.test(root) && /--accent-ink:\s*#0b1b2e/.test(root) && /--accent-dark:\s*#6B5532/.test(root) && /--paper:\s*#FBF8F2/.test(root) && /--sand:\s*#F1E6D0/.test(root));
    ok('no hard-coded beige outside tokens.css', !/#F1E6D0|#D9C7A3|#6B5532/i.test(allCss.replace(css, '') + js));
    const L = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
    const R = (a, b) => { const x = L(a), y = L(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const pairs = [['#F1E6D0', '#0c2a44', 4.5, 'sand text on the lightest navy'], ['#0b1b2e', '#F1E6D0', 4.5, 'navy text on sand'], ['#0b1b2e', '#FBF8F2', 4.5, 'navy text on paper'],
      ['#6B5532', '#FBF8F2', 4.5, 'sand-brown text on paper'], ['#6B5532', '#F1E6D0', 4.5, 'sand-brown text on sand'], ['#4a5a6e', '#F1E6D0', 4.5, 'muted text on sand'], ['#4a5a6e', '#FBF8F2', 4.5, 'muted text on paper'],
      ['#D9C7A3', '#0c2a44', 3, 'deeper sand border on navy'], ['#7a5c00', '#F1E6D0', 3, 'yellow button edge on sand'], ['#0b1d33', '#FBF8F2', 3, 'navy chart bars on paper'], ['#ffc907', '#0f2b47', 3, 'yellow chart bars on a navy card']];
    const bad = pairs.filter(x => R(x[0], x[1]) < x[2]);
    ok('beige palette meets AA: ' + pairs.map(x => x[3] + ' ' + R(x[0], x[1]).toFixed(2)).join(', '), !bad.length, bad.map(x => x[3]).join());
  }
  {
  // ── the Ask reader (js/reader.js): how typed requests are classified ──
  const META = { trades: [['building', 'General building & new build'], ['roofing', 'Roofing'], ['electrical', 'Electrical'], ['asbestos', 'Asbestos'], ['scaffolding', 'Scaffolding & access']], regions: [] };
  const P = q => BS.reader.parse(q, META), R = BS.reader;
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  // [phrase, route, intent, subject, check(parsed) or null]
  const CASES = [
    ['roofing tenders in Scotland over £100k closing this week', 'code', 'list', 'tenders', p => eq(p.f.trades, ['roofing']) && eq(p.f.regions, ['Scotland']) && p.f.min === '100000' && p.f.days === 7],
    ['how many open tenders', 'code', 'count', 'tenders', p => !p.f.trades.length && !p.f.regions.length],
    ['median award for electrical', 'code', 'stat', 'awards', p => p.stat === 'median' && eq(p.f.trades, ['electrical'])],
    ['How many roofing tenders are there in Wales?', 'code', 'count', 'tenders', p => eq(p.f.trades, ['roofing']) && eq(p.f.regions, ['Wales'])],
    ['electrical work in London under 50k', 'code', 'list', 'tenders', p => p.f.max === '50000' && eq(p.f.regions, ['London'])],
    ['scaffolding jobs between £50k and £250k', 'code', 'list', 'tenders', p => p.f.min === '50000' && p.f.max === '250000'],
    ['council tenders closing in the next 14 days', 'code', 'list', 'tenders', p => p.f.kind === 'Councils' && p.f.days === 14],
    ['NHS contracts closing today', 'code', 'list', 'tenders', p => p.f.kind === 'NHS' && p.f.today],
    ['biggest tenders in the North West', 'code', 'list', 'tenders', p => p.f.sort === 'value' && eq(p.f.regions, ['North West'])],
    ['new roofing tenders', 'code', 'list', 'tenders', p => p.f.isNew && eq(p.f.trades, ['roofing'])],
    ['tenders closing soonest in the midlands', 'code', 'list', 'tenders', p => p.f.sort === 'closing' && eq(p.f.regions, ['East Midlands', 'West Midlands'])],
    ['average award value for roofing in Scotland', 'code', 'stat', 'awards', p => p.stat === 'mean' && eq(p.f.regions, ['Scotland'])],
    ['total awarded for asbestos in 2025', 'code', 'stat', 'awards', p => p.stat === 'total' && p.f.year === '2025' && eq(p.f.trades, ['asbestos'])],
    ['largest award in Wales', 'code', 'stat', 'awards', p => p.stat === 'max'],
    ['how many awards for plastering in the last 12 months', 'code', 'count', 'awards', p => p.f.months === 12],
    ['who wins most roofing work in London', 'code', 'top', 'winners', p => eq(p.f.trades, ['roofing'])],
    ['top buyers of electrical work', 'code', 'top', 'buyers', null],
    ['tenders that match my profile', 'code', 'list', 'tenders', p => p.f.mine],
    ['how many bids am I tracking', 'code', 'count', 'bids', null],
    ['remind me 3 days before my bids close', 'code', 'remind', 'bids', p => p.daysBefore === 3],
    ['add tender deadlines to my calendar', 'code', 'remind', 'bids', p => p.daysBefore === 2],
    ['alert me when new roofing tenders come up in Wales', 'code', 'alerts', 'tenders', null],
    ['20% of £45,000', 'code', 'calc', '', p => p.calc.value === 9000],
    ['what is 1200 * 1.15?', 'code', 'calc', '', p => Math.abs(p.calc.value - 1380) < 1e-9],
    ['vat on £12,500', 'code', 'calc', '', p => p.calc.value === 15000 && p.calc.vat === 2500],
    ['add 10% overhead to £40k', 'code', 'calc', '', p => Math.abs(p.calc.value - 44000) < 1e-6],
    ['day rate 220 to hourly', 'code', 'calc', '', p => p.calc.value === 27.5],
    ['(250 + 1000) * 1.1', 'code', 'calc', '', p => Math.abs(p.calc.value - 1375) < 1e-9],
    ['SME friendly fencing tenders', 'code', 'list', 'tenders', p => p.f.sme && eq(p.f.trades, ['fencing'])],
    ['median value of open roofing tenders', 'code', 'stat', 'tenders', p => p.stat === 'median'],
    ['tenders mentioning "solar"', 'code', 'list', 'tenders', p => p.f.q === 'solar'],
    ['help', 'code', 'help', '', null],
    // needs interpretation, reasoning or a summary: the Worker (switched off)
    ['summarise the roofing tenders in Scotland', 'ai', 'reason', '', null],
    ['should I bid on the Leeds school roof?', 'ai', 'reason', '', null],
    ['explain what a dynamic purchasing system is', 'ai', 'reason', '', null],
    ['write a cover letter for this tender', 'ai', 'reason', '', null],
    ['which tender is best for a small roofing firm', 'ai', 'reason', '', null],
    ['what are my chances of winning the Glasgow contract', 'ai', 'reason', '', null],
    ['is it worth going for framework work?', 'ai', 'reason', '', null],
    ['what does social value mean in a tender', 'ai', 'reason', '', null],
    ['tell me about Kier', 'ai', 'reason', '', null],
    ['what is the weather in Leeds', 'ai', 'unknown', '', null],
    ['', 'empty', 'empty', '', null]
  ];
  for (const [q, route, intent, subject, check] of CASES) {
    const p = P(q);
    const good = p.route === route && p.intent === intent && (!subject || p.subject === subject) && (!check || !!check(p));
    ok('"' + q + '" -> ' + route + '/' + intent + (subject ? '/' + subject : ''), good);
    if (!good) console.log('     got ' + p.route + '/' + p.intent + '/' + p.subject + ' ' + JSON.stringify(p.f) + (p.calc ? ' calc=' + JSON.stringify(p.calc) : ''));
  }
  // honesty of the reading itself
  ok('a town Bidly cannot place is reported, not silently dropped', P('roofing tenders in Cornwall').unknown.some(x => /cornwall/.test(x)));
  ok('a bare amount with no over/under is reported', P('roofing tenders £100k').unknown.length === 1 && !P('roofing tenders £100k').f.min);
  ok('a year is not read as an amount of money', P('awards for roofing in 2025').f.min === '' && P('awards for roofing in 2025').f.year === '2025');
  ok('"new build" is a trade, not "new tenders"', P('new build tenders').f.trades.includes('building') && !P('new build tenders').f.isNew);
  ok('a sum never runs code: letters are refused', R.arith('alert(1)') === null && R.arith('2+2;process.exit()') === null && R.arith('1/0') === null);
  ok('money words: 1.5m, 2 million, 250,000', R.money('1.5m') === 1500000 && R.money('2 million') === 2000000 && R.money('250,000') === 250000);
  ok('the reader file never calls the network or an AI service', !/fetch\(|XMLHttpRequest|sendBeacon|WebSocket|anthropic|openai|api\.|https?:\/\/(?!www\.)/.test(require('fs').readFileSync(__dirname + '/../js/reader.js', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')));
  ok('at least 25 phrasings are checked', CASES.length >= 25);
  }

  // ── the one codebase: static checks on the files themselves ──
  {
    const rel = f => path.relative(APP, f).split(path.sep).join('/');
    const files = allFiles().map(rel), html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
    const read = f => fs.readFileSync(path.join(APP, f), 'utf8');
    // colours live in tokens.css only
    const COL = /#[0-9a-f]{6}\b|#[0-9a-f]{3}\b(?![\w-])|rgba?\(|hsla?\(/i;
    const cssOut = files.filter(f => /\.css$/.test(f) && f !== 'css/tokens.css').filter(f => COL.test(read(f).replace(/url\([^)]*\)/g, '').replace(/\/\*[\s\S]*?\*\//g, '')));
    const jsOut = files.filter(f => /\.js$/.test(f)).filter(f => { let s = read(f); if (f === 'js/icons.js') s = s.slice(0, s.indexOf('window.GOOGLE_G')); return /#[0-9a-f]{6}\b|["']#fff["']|rgba?\(/i.test(s); });
    ok('colours are set only in css/tokens.css (no colour value in any other CSS or JS file; the Google G keeps Google\u2019s own colours)', !cssOut.length && !jsOut.length, cssOut.concat(jsOut).join());
    const bg = /--bg:\s*(#[0-9a-f]{6})/i.exec(read('css/tokens.css'))[1];
    ok('the only colour in index.html is the phone theme colour, equal to --bg', (html.match(/#[0-9a-f]{6}/gi) || []).every(c => c.toLowerCase() === bg.toLowerCase()));
    // one build version
    const ver = /data-version="([^"]+)"/.exec(html)[1], vs = (html.match(/\?v=[^"]+/g) || []).map(x => x.slice(3));
    ok('one build version: every file address in index.html carries data-version (' + ver + ')', vs.length > 20 && vs.every(v => v === ver), [...new Set(vs)].join());
    ok('no other cache-busting suffix in the code (only BS.VERSION)', files.filter(f => /\.(js|css)$/.test(f)).every(f => !/\.(js|css|json)\?v=(?!' \+ BS\.VERSION)/.test(read(f))));
    // every file is used
    const linked = new Set((html.match(/(?:src|href)="([^"?#]+)/g) || []).map(x => x.replace(/^(src|href)="/, '')));
    const css = files.filter(f => /\.css$/.test(f)).map(read).join('\n'), js = files.filter(f => /\.js$/.test(f)).map(read).join('\n');
    const SITE = { '404.html': 'served by GitHub Pages for a missing address', 'robots.txt': 'read by search engines', 'sitemap.xml': 'named in robots.txt', 'config.json': 'fetched by js/app.js' };
    const unused = files.filter(f => {
      if (linked.has(f) || f === 'index.html' || SITE[f]) return false;
      if (/^fonts\/.*\.woff2$/.test(f)) return !css.includes('../' + f);
      if (/^fonts\/LICENSE-/.test(f)) return !files.some(x => x.startsWith('fonts/') && x.endsWith('.woff2'));   // a font's licence travels with it
      return true;
    });
    ok('no file in app/ is unreferenced (' + files.length + ' files; every CSS and JS file is in index.html, every font in base.css)', !unused.length, unused.join());
    ok('config.json is read by the app and robots.txt names the sitemap', /fetch\('config\.json/.test(read('js/app.js')) && /Sitemap: https:\/\/bidly\.guru\/sitemap\.xml/.test(read('robots.txt')));
    ok('the data files the app ships are the ones it loads', ['labour', 'materials', 'regions'].every(n => new RegExp("'" + n + "'").test(js)));
    // no second app, no shims, no leftover flags
    ok('no app/simple, app/next or nudge-config.json', !fs.existsSync(path.join(APP, 'simple')) && !fs.existsSync(path.join(APP, 'next')) && !files.some(f => /nudge-config/.test(f)));
    ok('index.html is the app itself: no redirect script, one BS.start()', !/location\.replace|location\.href\s*=/.test(html) && (html.match(/BS\.start\(\)/g) || []).length === 1);
    ok('no "full Bidly", "Simple", retired or legacy wording, and no ../ paths to another app', !/full Bidly|Bidly Simple|BS\.simple|retired|legacy|\.\.\/#|\.\.\/js|\.\.\/css|\.\.\/config/i.test(js) && !/body\.simple/.test(css));
    ok('no old full-app routes are linked (#/tender/, #/join, #/alerts, #/design, #/intelligence)', !/#\/(tender|join|alerts|design|intelligence|confirm|saved)\b/.test(js));
    // every in-app link has a route
    const routes = (js.match(/BS\.route\('([^']+)'/g) || []).map(x => x.slice(10, -1)).concat((read('js/screens/pages.js').match(/page\('([^']+)'/g) || []).map(x => x.slice(6, -1)));
    const res = routes.map(p => new RegExp('^' + p.replace(/:[a-z]+/g, '[^/]+') + '$'));
    const links = [...new Set((js.match(/['"]#(\/[a-z0-9/]*)/gi) || []).map(x => x.slice(2)))];
    const dead = links.filter(l => { const p = l.endsWith('/') && l !== '/' ? l + 'x' : l; return !res.some(re => re.test(p)); });
    ok('every in-app link (' + links.length + ') opens a route (' + routes.length + ' routes, one router)', !dead.length, dead.join());
    ok('one router: only js/app.js defines BS.route and listens for hashchange', (js.match(/BS\.route = /g) || []).length === 1 && (js.match(/addEventListener\('hashchange'/g) || []).length === 1);
    const more = read('js/screens/more.js'), toolLinks = (more.match(/'#\/[a-z/]+'/g) || []).map(x => x.slice(2, -1));
    ok('More links every tool route: ' + toolLinks.join(' '), ['/intel', '/awards', '/companies', '/buyers', '/costs', '/costs/labour', '/costs/estimate', '/find/map', '/costs/used', '/pricing', '/help', '/privacy', '/terms', '/contact', '/sources', '/account'].every(t => toolLinks.includes(t)));
    // sitemap: the one address (screens are #/ fragments, which are not separate pages to a search engine)
    const sm = read('sitemap.xml');
    ok('sitemap lists the one address and nothing under /simple/ or /next/', /<loc>https:\/\/bidly\.guru\/<\/loc>/.test(sm) && !/simple|next/.test(sm));
    // the 404 page: old /simple/ and /next/ addresses land on the root with the screen kept
    const page = read('404.html'), code = /<script>([\s\S]*?)<\/script>/.exec(page)[1];
    const run = (pathName, search, hash) => { let to = null; new Function('location', code)({ pathname: pathName, search, hash, replace: u => { to = u; } }); return to; };
    ok('404.html sends /simple/#/t/<id> to /#/t/<id>, /next/?example=1#/find to /?example=1#/find, and /simple/ to /', run('/simple/', '', '#/t/abc') === '/#/t/abc' && run('/next/', '?example=1', '#/find') === '/?example=1#/find' && run('/simple/', '', '') === '/');
  }

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL crashed ' + e.stack); process.exit(1); });
