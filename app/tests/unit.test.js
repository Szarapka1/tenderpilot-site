/* Bidly unit tests. Plain Node, no browser, no network.
   Run: node app/tests/unit.test.js
   1. Nudge (js/nudge/*.js), the data layer's dedupe (js/data.js), the Ask reader (js/reader.js) and the AI client (js/ai.js)
      with a stand-in gateway.
   2. The one codebase: one build version, every file in app/ used, no old trees or flags.
   3. Batch A: the Content-Security-Policy, safe links from the data, awards dated after today, the labour release date,
      the Privacy Notice and Terms against the code, and tools/assemble.py (run with python3 in a temporary folder).
   4. Batch B: awards-summary.json (written by tools/export_data.py --summary, run with python3) gives Home's and the
      splash's award tiles exactly what awards.json gives them.
   5. Batch B2: the product is called Bidly in every file people get (no BidScaffold or TenderPilot), and the splash's
      sign-up button says "Sign up free" (Bidly sends no alert emails yet).
   6. Batch C3: the Suggested bid card (js/nudge/market.js fillStat, verdictFor and the rest; ui.js suggestHtml), then on the figures
      tools/export_data.py --stats writes from real award rows (tools/test_data/awards-real-slice.json). Every python3 run
      is given this test's own "today", so nothing depends on the computer's date.
   7. Batch C2: award tiles without scrolling, Google's first tap, "Low confidence" for a loose range, Intelligence in the
      profile's area, pricing signed in, the closing filter, Settings, no used-equipment row on Home (ui.js and the
      screens run against a small stand-in page).
   8. Batch E: the sign-up tick-boxes and the agreement kept in the account (js/account.js), the first-use screen, the
      contact address and the one address setting on every page that names them, and the AI advisor wired in but off.
   9. Batch H: one accent (the yellow-amber) from css/tokens.css on every page: no colour value anywhere else (CSS, JS, HTML),
      no old token, every screen's stylesheet uses the accent, the shared frame and the charts paint it, AA contrast.
   10. Batch J: Free and Pro (js/billing.js, js/screens/plan.js): the settings in config.json, the member's own plan row, the
      Plan page's states, Upgrade only while payments is on, Free's limits, the Pro gates, Stripe in Privacy and Terms.
   11. Batch K: Find work's trade chips: the data's categories only, multi-select, All, counts that agree with the list, one
      trade filter at a time (chips, My trades, a typed trade), Home's count, one row that scrolls, accent tokens only.
   12. Batch M: one verdict (N.verdict: Bid, Maybe, Skip and one line of why) on every screen for the same tender, its rules
      and reason words, frameworks never First pick, UK time, the region rule, the job-size row, typed words, no "Loading",
      the signed-in state (boot, back-forward cache, Back), the Pro price label, tokens only.
   13. Batch M3: data trust. Award values in one wording (a framework ceiling is never a value), the award list's order and
      search, related awards, company totals equal to their rows, competitors by trade, the map, labour, used equipment.
   14. Batch M2: the phone-check defects after M3 and tester 4's first visit: #/find?q=, the map's total says what it counts,
      award search by whole words, Back from a buyer or company in one press, frameworks flagged the same way, one-line
      glosses, the sources named from one list, the welcome page's price and Nudge, the Plan table, getting a copy of your
      data, no alert emails yet, the price's currency in words, example mode with the visitor's own trade and real awards.
   15. Batch N: verdicts from the published facts (Bid, Maybe, Skip and why), no reason that repeats itself, Recently won in
      the visitor's region, a buyer's Awards tab, the set-up's size on Find work, #/map, set-up in steps, why Canadian
      dollars, and the AI wording that follows config.json. */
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
/* The working names before Bidly (batch B2). Bidly is the only name people may see. */
const OLD_NAME = /bid[\s_-]?scaffold|tender[\s_-]?pilot/i;

/* Batch G: award rows as data/awards/ serves them (tools/export_data.py publish_awards: one list file here), through the
   test's fetch stand-in. The batch G block below checks the app against files the real export wrote. */
function awardPart(list) {
  const t = { buyers: [], suppliers: [], regions: [], trades: [], hosts: [] }, ix = (k, v) => { const j = JSON.stringify(v); let i = t[k].findIndex(x => JSON.stringify(x) === j); if (i < 0) { i = t[k].length; t[k].push(v); } return i; };
  const rows = list.map(a => { const u = a.url || '', h = (/^https?:\/\/[^/]+\//.exec(u) || [''])[0];
    return [a.id, a.title || '', ix('buyers', [a.buyer || '', a.buyer_id || '']), (a.regions || []).map(r => ix('regions', r)), (a.trades || []).map(x => ix('trades', x)), a.value == null ? null : a.value,
      (a.counted ? 1 : 0) | (a.framework ? 2 : 0), a.date || '', (a.suppliers || []).map((s, i) => ix('suppliers', [s, (a.supplier_ids || [])[i] || ''])), ix('hosts', h), u.slice(h.length), a.currency || '', ''];
  });
  return Object.assign({ v: 1, rows }, t);
}
function awardFiles(list, extra) {
  const files = Object.assign({ 'data/awards/index.json': { v: 1, files: [{ name: 'all', n: list.length }], text_files: 64 }, 'data/awards/all.json': awardPart(list) }, extra || {});
  return (url) => url in files ? Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(JSON.parse(JSON.stringify(files[url]))) }) : Promise.reject(new Error('no network: ' + url));
}

let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS ' + name); } else { fail++; console.log('FAIL ' + name + (extra ? ' :: ' + extra : '')); } };
const at = d => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10) + 'T12:00:00Z';
const T = (o) => Object.assign({ read_whole: true, id: 'x', title: 'X', buyer: 'Some Council', buyer_kind: 'Councils', regions: ['Scotland'], trades: ['roofing'], value: 100000, deadline: at(20), published: BS.today(), method: 'Open procedure', sme: null, lots: null, description: '', url: 'https://www.find-tender.service.gov.uk/Notice/1' }, o);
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
  r = nm('A name that is long enough to need cutting because it keeps going on and on and on and on and on and on and on, well past one hundred and forty characters in total');
  ok('long plain title is cut at a whole word with one ellipsis (batch M: at 140 characters, not 70)', r.name.length <= 141 && r.name.length > 100 && /\u2026$/.test(r.name) && !/\s\u2026/.test(r.name) && /^[A-Za-z ,]+\u2026$/.test(r.name) && r.name.slice(0, -1).split(/,? /).every(w => /^(A|name|that|is|long|enough|to|need|cutting|because|it|keeps|going|on|and|well|past|one|hundred|forty|characters|in|total)$/.test(w)), r.name);
  r = nm('A name of ninety-odd characters that used to be cut at seventy characters and lost its last words');
  ok('batch M: a title up to 140 characters is shown whole (it wraps on the card)', r.name === 'A name of ninety-odd characters that used to be cut at seventy characters and lost its last words', r.name);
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
ok('full fit = ok (batch M: Can I bid? has rows, no label of its own)', c.state === 'ok' && c.label === undefined, JSON.stringify(c.rows));
ok('compared line names what was compared', /your trades \(Roofing\)/.test(c.compared) && /your area \(Scotland\)/.test(c.compared) && /£50k to £250k/.test(c.compared));
ok('unknown lists insurance and accreditations', /insurance/.test(c.unknownText) && /accreditations/.test(c.unknownText));
c = N.canBid(T({ value: null }), P());
ok('no value = check', c.state === 'check');
ok('no value: unknown says value not published', /contract value \(not published\)/.test(c.unknownText));
c = N.canBid(T({ regions: ['London'] }), P());
ok('other region = no', c.state === 'no');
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
BS.data['bid-cards'] = { cards: { x: { verdict: 'go', why: 'clear-price', n: 12, tier: 'range', shape: 'job', 'class': 'works' } } };
ok('next step for a Bid (batch M: it follows the one verdict)', /Save it to My bids/.test(N.nextStep(T(), null, null)));
ok('next step without similar-award signals (Maybe): read the notice', (() => { delete BS.data['bid-cards']; return /^Read the full notice/.test(N.nextStep(T(), null, null)); })());
ok('next step for a non-fit says skip', /^Skip it/.test(N.nextStep(T({ regions: ['London'] }), null, null)));
ok('next step when preparing', /checklist/.test(N.nextStep(T(), null, { status: 'preparing' })));

// ── explain and checklist ──
let x = N.explain(T({ description: 'Roof works. Bidders must hold CHAS. Public liability insurance of £5m is required.' }));
ok('explain quotes CHAS and insurance from the text', x.flags.some(f => f.what === 'CHAS' && /must hold CHAS/.test(f.quote)) && x.flags.some(f => /insurance/.test(f.what) && /£5m/.test(f.quote)));
x = N.explain(T({ description: '' }));
ok('explain with no text says so', x.noText && /not published/.test(x.missing));
x = N.explain(T({ description: '', deadline: '', sme: null, lots: 0 }));
ok('explain: nothing published for small firms, lots or closing = no empty lines, named once in "Not in the notice" (batch C3)', !x.items.some(i => /^(Small firms|Lots|Closing)$/.test(i.k) || i.text === 'Not published.') && x.items.some(i => i.k === 'Not in the notice' && /closing date/.test(i.text) && /small firms/.test(i.text) && /lots/.test(i.text)), JSON.stringify(x.items));
ok('explain: published small-firm, lots and closing lines are still shown', (() => { const y = N.explain(T({ sme: true, lots: 3, deadline: '2027-01-11T12:00:00Z' })); return ['Small firms', 'Lots', 'Closing'].every(k => y.items.some(i => i.k === k)) && !y.items.some(i => i.k === 'Not in the notice'); })());
let cl = N.checklist(T({ deadline: '2027-01-11T12:00:00Z', description: 'Bidders must hold CHAS.' }));
ok('checklist submit line uses the real deadline', cl.some(i => i.id === 'submit' && /Mon 11 Jan 2027, 12:00/.test(i.text) && /Aim for 08 Jan 2027/.test(i.text)), JSON.stringify(cl.map(i => i.text)));
ok('the aim date is a working day: two days before, moved back off a weekend (Mon 11 Jan 2027 -> Fri 08, not Sat 09; Wed -> Mon; Tue -> Fri)', N.aimDate('2027-01-11T12:00:00Z') === '2027-01-08' && N.aimDate('2027-01-13T12:00:00Z') === '2027-01-11' && N.aimDate('2027-01-12') === '2027-01-08' && N.aimDate('2027-01-15') === '2027-01-13');
ok('no closing date: Can I bid? says "Closing date: not published", never "Still open: no closing date"', (() => { const r = BS.eligibility(T({ deadline: '' }), BS.prefs()).rows[0]; return r.k === 'Closing date' && /has not found one/.test(r.why); })());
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
// 'Soon' closes at noon (UTC) on the UK date two days from today, so BS.daysTo (batch M: whole UK calendar days) is 2 at any
// time of day. (Before batch M it was 47 hours from now, for days rounded up from this moment.)
const ukDay = n => BS.london(Date.now() + n * 864e5).date;
const list = [T({ id: 'a', title: 'Best', deadline: at(20) }), T({ id: 'b', title: 'Soon', deadline: ukDay(2) + 'T12:00:00Z' }), T({ id: 'c', title: 'Far away', regions: ['London'] }), T({ id: 'd', title: 'Old', published: '2026-01-01', value: null })];
let b = N.briefing(list, P(), {});
ok('briefing counts new matches and closing soon', /^2 new matches this week, 1 closing in 2 days\. 3 open tenders fit your trade and area, out of \d+ open in all\.$/.test(b.lines[0]), b.lines[0]);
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
const URL = 'https://gateway.example.test/v1/ai', ADV = 'https://project.example.test/functions/v1/ask', ME = 'tester@example.test';
/* Bidly's function answers "may this account use it?" (ask?may=1). Those questions are kept apart from the requests counted in `fetches`. */
let asks = [], nobody = false, mayDown = false;
{ const plainFetch = global.fetch; global.fetch = (url, opts) => { if (!/\?may=1$/.test(String(url))) return plainFetch(url, opts); asks.push({ url, opts }); return mayDown ? Promise.reject(new Error('down')) : Promise.resolve({ status: 200, json: () => Promise.resolve({ ok: true, may: !nobody && BS.auth.session().user.email === ME }) }); }; }
let signed = false, email = ME;
BS.auth = { signedIn: () => signed, session: () => (signed ? { user: { id: 'u1', email: email } } : null), token: () => Promise.resolve('tok-123'), changed: () => {} };
BS.data.tenders = [T({ id: 't1', title: 'Roof repairs', description: 'Contractors must hold CHAS.', internal_note: 'NOT PUBLISHED', saved_by: ['someone-else'] })];
const calls = [];
const reply = (status, body) => (url, opts) => { calls.push({ url, opts }); return Promise.resolve({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) }); };
const before = () => fetches;
(async () => {
  let f0, r;
  // off
  AI.configure({ ai_enabled: false, ai_gateway_url: URL, ai_advisor_url: ADV }); signed = true; f0 = before();
  r = await AI.nudgeAI('explain', 't1', { text: '' });
  ok('AI off (ai_enabled false): plain code only, nothing extra, nothing sent', r.state === 'off' && !r.ok && r.extra === '' && fetches === f0, JSON.stringify(r));
  AI.configure({ ai_enabled: true, ai_gateway_url: '', ai_advisor_url: ADV });
  r = await AI.nudgeAI('explain', 't1', { text: '' });
  ok('AI on but no gateway address: off, nothing sent', r.state === 'off' && fetches === f0);
  AI.configure({ ai_enabled: true, ai_gateway_url: 'http://plain-http.example.test/ai', ai_advisor_url: ADV });
  ok('a gateway address that is not https is ignored', !AI.switchedOn());
  // not signed in
  AI.configure({ ai_enabled: true, ai_gateway_url: URL, ai_advisor_url: ADV }); signed = false;
  r = await AI.nudgeAI('explain', 't1', { text: '' });
  ok('not signed in: plain code only, nothing extra, nothing sent', r.state === 'signed-out' && r.extra === '' && fetches === f0, JSON.stringify(r));
  // not allowlisted
  signed = true; email = 'someone@example.test';
  r = await AI.nudgeAI('explain', 't1', { text: '' });
  ok('signed in, not on the allowlist: "Smarter answers coming", nothing sent', r.state === 'not-allowed' && r.extra === 'Smarter answers coming' && fetches === f0, JSON.stringify(r));
  AI.configure({ ai_enabled: true, ai_gateway_url: URL, ai_advisor_url: ADV });
  nobody = true; email = ME; r = await AI.nudgeAI('explain', 't1', { text: '' }); nobody = false;
  ok('the function says no: nobody gets in', r.state === 'not-allowed' && fetches === f0);
  // refused kinds
  AI.configure({ ai_enabled: true, ai_gateway_url: URL, ai_advisor_url: ADV });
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
  AI = require(path.join(APP, 'js', 'ai.js')); AI.configure({ ai_enabled: true, ai_gateway_url: URL, ai_advisor_url: ADV });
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
  ok('the app\u2019s time limit is 20 s', (() => { delete require.cache[require.resolve(path.join(APP, 'js', 'ai.js'))]; const fresh = require(path.join(APP, 'js', 'ai.js')); const v = fresh.TIMEOUT_MS; AI = fresh; AI.configure({ ai_enabled: true, ai_gateway_url: URL, ai_advisor_url: ADV }); return v === 20000; })());
  // who may use it: asked of the function once, never read from the public config.json
  AI.configure({ ai_enabled: true, ai_gateway_url: URL, ai_advisor_url: ADV }); asks = [];
  ok('may this account use it: one GET to the function with the token, kept for the next question', await AI.allowed() === true && await AI.allowed() === true && asks.length === 1 && asks[0].url === ADV + '?may=1' && asks[0].opts.method === 'GET' && asks[0].opts.headers.Authorization === 'Bearer tok-123' && !asks[0].opts.body);
  email = 'other@example.test';
  ok('another account is asked for again, and refused', await AI.allowed() === false && asks.length === 2);
  AI.configure({ ai_enabled: true, ai_gateway_url: URL, ai_advisor_url: ADV, ai_allowlist: ['other@example.test'] });
  ok('a list of accounts put in config.json is ignored', await AI.allowed() === false);
  email = ME; mayDown = true; AI.configure({ ai_enabled: true, ai_gateway_url: URL, ai_advisor_url: ADV });
  const down = await AI.allowed(); mayDown = false;
  ok('the function does not answer: not allowed, and asked again next time', down === false && await AI.allowed() === true);
  AI.configure({ ai_enabled: false, ai_advisor_url: ADV }); asks = [];
  ok('AI off: the question is never asked', await AI.allowed() === false && asks.length === 0);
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
  ok('shipped config.json: ai_enabled false, no gateway, and no list of accounts in this public file', cfg.ai_enabled === false && cfg.ai_gateway_url === '' && !('ai_allowlist' in cfg) && JSON.stringify(cfg).match(/[\w.+-]+@[\w.-]+/g).join() === cfg.contact);
  const src = allJs().map(f => fs.readFileSync(f, 'utf8')).join('\n');
  ok('no AI provider address, key or email address in the code', !/anthropic|openai|api\.claude|generativelanguage|sk-[a-z0-9]{8}/i.test(src.replace(/AI \(Claude, by Anthropic\)/g, '')) && !/[a-z0-9._-]+@[a-z0-9-]+\.[a-z]{2,}/i.test(src.replace(/you@example\.co\.uk/g, '')));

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

  // ── batch H: ONE accent (the yellow-amber on navy) on every page, from the tokens in css/tokens.css only ──
  {
    const rel = f => path.relative(APP, f).split(path.sep).join('/'), read = f => fs.readFileSync(path.join(APP, f), 'utf8');
    const files = allFiles().map(rel), tokens = read('css/tokens.css');
    const block = sel => { const m = new RegExp(sel.replace(/[.:]/g, '\\$&') + '\\s*\\{([^}]*)\\}').exec(tokens); return m ? m[1] : ''; };
    const vars = b => { const o = {}; b.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(--[\w-]+)\s*:\s*([^;]+);/g, (_, k, v) => { o[k] = v.trim(); }); return o; };
    const ROOT = vars(block(':root')), LT = Object.assign({}, ROOT, vars(block('.lt')));
    const val = (set, k, n) => { const v = set[k]; if (!v) return null; const r = /^var\((--[\w-]+)\)$/.exec(v); return r && (n || 0) < 5 ? val(set, r[1], (n || 0) + 1) : v; };
    // 1. the accent family is set once, in :root, and is the yellow-amber with dark navy text on it
    const FAMILY = ['--accent', '--accent-ink', '--accent-text', '--accent-soft', '--accent-faint', '--accent-line', '--accent-paper', '--focus-ring'];
    ok('batch H: the accent tokens are all set in :root (' + FAMILY.join(' ') + ')', FAMILY.every(k => k in ROOT), FAMILY.filter(k => !(k in ROOT)).join());
    ok('batch H: the accent is the yellow-amber #ffc907, the text on it dark navy, the focus ring the accent', /^#ffc907$/i.test(val(ROOT, '--accent')) && /^#0b1b2e$/i.test(val(ROOT, '--accent-ink')) && val(ROOT, '--focus-ring') === val(ROOT, '--accent') && val(ROOT, '--accent-text') === val(ROOT, '--accent') && val(ROOT, '--chart-1') === val(ROOT, '--accent'));
    ok('batch H: a light card never re-points the accent fill or the text on it (amber buttons stay amber with navy text)', !/--accent\s*:|--accent-ink\s*:/.test(block('.lt')));
    // 2. no colour value outside tokens.css: hex, rgb()/hsl() and the other colour functions, colour names; in CSS, JS and HTML
    const NAMED = 'red|blue|green|yellow|orange|purple|pink|brown|black|white|gr[ae]y|navy|teal|cyan|aqua|magenta|fuchsia|lime|olive|maroon|silver|gold|beige|ivory|khaki|coral|salmon|crimson|indigo|violet|turquoise|tan|wheat|linen|snow|tomato|orchid|plum|azure|lavender|chocolate|peru|sienna|darkblue|lightblue|skyblue|steelblue|royalblue|dodgerblue|darkgreen|lightgreen|darkred|lightgr[ae]y|darkgr[ae]y|whitesmoke|ghostwhite|aliceblue|honeydew|mintcream|seashell|cornsilk|lemonchiffon|goldenrod|darkorange|orangered|hotpink|deeppink|rebeccapurple';
    const PROP = '(?:color|background(?:-color)?|fill|stroke|stop-color|flood-color|lighting-color|border(?:-[a-z]+)*|outline(?:-color)?|box-shadow|text-shadow|text-decoration(?:-color)?|caret-color|column-rule(?:-color)?|accent-color)';
    const FN = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/i;
    const NAME_CSS = new RegExp('(?:^|[;{\\s])' + PROP + '\\s*:[^;{}]*(?<![\\w-])(' + NAMED + ')\\b(?!-)', 'i');
    const NAME_JS = new RegExp(PROP + '\\s*[:=]\\s*\\\\?["\']?\\s*(' + NAMED + ')\\b(?!-)', 'i');
    const HEX_JS_SHORT = new RegExp(PROP + '\\s*[:=]\\s*\\\\?["\']?\\s*#[0-9a-f]{3,4}\\b', 'i');
    const found = [];
    files.filter(f => /\.(css|js|html)$/.test(f)).forEach(f => {
      let s = read(f);
      if (f === 'css/tokens.css') return;
      if (f === 'js/icons.js') s = s.slice(0, s.indexOf('window.GOOGLE_G'));   // Google's G keeps Google's own colours (their brand rules)
      if (/\.html$/.test(f)) { const bg = val(ROOT, '--bg'); s = s.replace(new RegExp('<meta name="theme-color" content="' + bg + '">', 'i'), ''); }   // the phone's theme colour must be --bg
      const data = []; s = s.replace(/url\(\s*["']?data:[^)]*\)/g, u => { data.push(u); return 'url()'; });
      data.forEach(u => (u.match(/%23[0-9a-f]{3,8}\b/gi) || []).forEach(c => { if (!/^%23(fff|ffffff)$/i.test(c)) found.push(f + ' data-image ' + c); }));   // a drawn image may only be white (the select arrows)
      s = s.replace(/\/\*[\s\S]*?\*\//g, '');
      const hex = /\.css$/.test(f) ? s.match(/#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b(?![\w-])/gi) : (s.match(/#(?:[0-9a-f]{8}|[0-9a-f]{6})\b/gi) || []).concat((HEX_JS_SHORT.exec(s) || []).slice(0, 1));
      (hex || []).forEach(h => found.push(f + ' ' + h));
      const fn = FN.exec(s); if (fn) found.push(f + ' ' + fn[0]);
      const nm = (/\.css$/.test(f) ? NAME_CSS : NAME_JS).exec(s); if (nm) found.push(f + ' ' + nm[0].trim().slice(0, 40));
    });
    ok('batch H: no colour value in any CSS, JS or HTML file outside css/tokens.css (hex, rgb/hsl/lab..., colour names, coloured data images)', !found.length, found.join(' | '));
    // 3. no old tokens, no old values: the beige accent, the yellow family, the blue/teal badges, charts, map and drawing
    const OLD_TOKENS = /--(?:yellow[\w-]*|sand|ink|accent-(?:deep|dark|faint-2)|pub[\w-]*|calc[\w-]*|draw[\w-]*|live-[\w-]+|bar-(?:mine|1|2)|chart-[56]|map-(?:\d|land|edge[\w-]*)|slate|grid-3)(?![\w-])/;
    const oldUse = files.filter(f => /\.(css|js|html)$/.test(f) && OLD_TOKENS.test(read(f).replace(/\/\*[\s\S]*?\*\//g, '')));
    ok('batch H: no old colour token left (--yellow*, --sand, --ink, --accent-deep/-dark, --pub, --calc, --draw, --live, --bar-mine, --map-0..4 ...)', !oldUse.length, oldUse.join());
    const OLD_VALUES = /#(?:F1E6D0|D9C7A3|6B5532|a9cdf5|4a7bb0|9fe0d2|4e9585|8ec5f0|4a86e0|5fb3a1|e58a5b|9cc6ee|a9cff2|6fa38a|17383a|33668f|2a557c|3a6d98|4a80ad|5b93c2|6ea7d6|6d9bc2|5ED6B5|19856D|1FA588)\b/i;
    ok('batch H: tokens.css holds none of the old second colours (beige, mint, the blues and teals)', !OLD_VALUES.test(tokens), (OLD_VALUES.exec(tokens) || [''])[0]);
    // 4. every colour token is used and every token used is defined (no dead or missing colours)
    const all = files.filter(f => /\.(css|js|html)$/.test(f) && f !== 'css/tokens.css').map(read).join('\n') + Object.values(ROOT).concat(Object.values(LT)).join(' ');
    const isColour = k => { const v = val(ROOT, k) || ''; return /^#|^rgba?\(/i.test(v); };
    const dead = Object.keys(ROOT).filter(k => isColour(k) && !new RegExp('var\\(' + k + '\\)').test(all));
    ok('batch H: every colour token in tokens.css is used', !dead.length, dead.join());
    const usedVars = new Set((files.filter(f => /\.(css|js)$/.test(f)).map(read).join('\n').match(/var\(--[\w-]+/g) || []).map(x => x.slice(4)));
    const missing = [...usedVars].filter(k => !(k in ROOT) && !['--name'].includes(k));
    ok('batch H: every token a stylesheet or script uses is defined in tokens.css', !missing.length, missing.join());
    // 5. every stylesheet index.html loads (the frame, the tools and each screen's) paints with the accent
    const html = read('index.html'), sheets = (html.match(/href="(css\/[^"?]+\.css)/g) || []).map(x => x.slice(6)).filter(f => f !== 'css/tokens.css');
    const noAcc = sheets.filter(f => !/var\(--(?:accent|accent-[\w-]+|focus-ring)\)/.test(read(f)));
    ok('batch H: each screen\u2019s stylesheet uses the accent token (' + sheets.length + ' sheets: ' + sheets.map(f => f.replace(/^css\/(screens\/)?/, '')).join(', ') + ')', sheets.length && files.filter(f => /\.css$/.test(f) && f !== 'css/tokens.css').every(f => sheets.includes(f)) && !noAcc.length, noAcc.join());
    // 6. the shared frame puts the accent on every page: header rule, current tab, Ask Nudge, back arrow, buttons, links, chips, focus
    const base = read('css/base.css');
    const FRAME = [['the header\u2019s rule', /\n\.top \{[^}]*border-bottom: 1px solid var\(--accent-line\)/], ['the current tab', /\.nav5 a\[aria-current\] \.in \{[^}]*background: var\(--accent\);[^}]*color: var\(--accent-ink\)/],
      ['Ask Nudge', /#app \.askfab \{[^}]*background: var\(--accent\); color: var\(--accent-ink\)/], ['the back arrow', /\.back svg \{[^}]*color: var\(--accent\)/],
      ['the main button', /\.btn\.y \{[^}]*background: var\(--accent\);[^}]*color: var\(--accent-ink\)/], ['links', /\.link\.y \{[^}]*color: var\(--accent\)/],
      ['a pressed chip', /\.schip\[aria-pressed="true"\] \{[^}]*background: var\(--accent\);[^}]*color: var\(--accent-ink\)/], ['the section tabs', /\.tabs a\[aria-current\] \{[^}]*background: var\(--accent\)/],
      ['keyboard focus', /a:focus-visible, button:focus-visible[^{]*\{[^}]*outline: 2px solid var\(--focus-ring\)/], ['Nudge\u2019s cards', /\.brief, \.ncard \{[^}]*border: 2px solid var\(--accent\)/],
      ['light cards\u2019 edge', /\n\.lt \{[^}]*border-color: var\(--accent\)/]];
    const frameBad = FRAME.filter(x => !x[1].test(base)).map(x => x[0]);
    ok('batch H: the shared frame paints the accent on every page (' + FRAME.map(x => x[0]).join(', ') + ')', !frameBad.length, frameBad.join());
    const charts = read('js/charts.js');
    ok('batch H: charts draw in the accent (line, area, price bars, the donut\u2019s first part)', /stroke="var\(--accent\)"/.test(charts) && /stop-color="var\(--accent\)"/.test(charts) && /rx="2" fill="var\(--accent\)"/.test(charts) && /var DONUT = \['var\(--chart-1\)'/.test(charts));
    // 7. one accent button: the old accent classes (.btn.a, .line-a) are gone from the CSS and the screens
    const oldBtn = files.filter(f => /\.(css|js)$/.test(f) && /\.btn\.a\b|\.line-a\b|class="btn (?:[\w-]+ )*(?:a|line-a)\b|'(?:a|line-a) '/.test(read(f)));
    ok('batch H: one accent button (.btn.y, .line-y): no .btn.a or .line-a left', !oldBtn.length, oldBtn.join());
    // 8. contrast, from the token values themselves (WCAG 2.1 AA: text 4.5:1, lines and fills 3:1)
    const L = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
    const R = (a, b) => { const x = L(a), y = L(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const P = (set, k) => { const v = val(set, k); return /^#[0-9a-f]{6}$/i.test(v || '') ? v : /^#[0-9a-f]{3}$/i.test(v || '') ? '#' + v.slice(1).split('').map(c => c + c).join('') : null; };
    const pairs = [[ROOT, '--accent', ROOT, '--bg-mid', 4.5, 'accent text on the lightest navy'], [ROOT, '--accent', ROOT, '--card-2', 4.5, 'accent text on a raised card'],
      [ROOT, '--accent-ink', ROOT, '--accent', 4.5, 'navy text on the accent'], [LT, '--accent-text', LT, '--paper', 4.5, 'accent text on a light card'], [LT, '--accent-text', ROOT, '--accent-paper', 4.5, 'accent text on the pale amber card'],
      [LT, '--accent-text', LT, '--card', 4.5, 'accent text on a light card\u2019s inner card'], [LT, '--text', ROOT, '--accent-paper', 4.5, 'navy text on the pale amber card'], [LT, '--muted', ROOT, '--accent-paper', 4.5, 'muted text on the pale amber card'],
      [LT, '--accent-text', ROOT, '--accent', 3, 'a light card\u2019s amber button edge against the button'], [ROOT, '--chart-2', ROOT, '--card', 3, 'the second chart colour on a navy card'], [ROOT, '--chart-4', ROOT, '--card', 3, 'the grey chart colour on a navy card'],
      [ROOT, '--ok', ROOT, '--ok-bg', 4.5, 'fits: text on its fill'], [LT, '--ok', LT, '--ok-bg', 4.5, 'fits on a light card'], [LT, '--ok', LT, '--paper', 4.5, 'fits text on a light card'], [LT, '--ok-line', LT, '--paper', 3, 'fits edge on a light card'],
      [ROOT, '--accent', ROOT, '--bg', 3, 'accent edges and focus ring on the page'], [LT, '--focus-ring', LT, '--paper', 3, 'focus ring on a light card']];
    const res = pairs.map(x => { const a = P(x[0], x[1]), b = P(x[2], x[3]); return { name: x[5], need: x[4], r: a && b ? R(a, b) : 0 }; });
    const low = res.filter(x => x.r < x.need);
    ok('batch H: the accent meets WCAG AA: ' + res.map(x => x.name + ' ' + x.r.toFixed(2)).join(', '), !low.length, low.map(x => x.name + ' ' + x.r.toFixed(2)).join(' | '));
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
  ok('a town Bidly cannot place is reported, not silently dropped (28 Dec: as a word looked for in the notices, which is what happens to it)', P('roofing tenders in Cornwall').notes.some(x => /cornwall.*looks for the word/.test(x)) && !P('roofing tenders in Cornwall').unknown.length && P('roofing tenders in Cornwall').f.words.join() === 'cornwall');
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
      if (/^img\/[a-z-]+\.png$/.test(f)) return !js.includes('src="' + f + '"');                              // an image is named in a screen's code
      return true;
    });
    ok('no file in app/ is unreferenced (' + files.length + ' files; every CSS and JS file is in index.html, every font in base.css)', !unused.length, unused.join());
    ok('config.json is read by the app and robots.txt names the sitemap', /fetch\('config\.json/.test(read('js/app.js')) && /Sitemap: https:\/\/bidly\.guru\/sitemap\.xml/.test(read('robots.txt')));
    ok('the data files the app ships are the ones it loads', ['labour', 'materials', 'regions'].every(n => new RegExp("'" + n + "'").test(js)));
    // no second app, no shims, no leftover flags
    ok('no app/simple, app/next or nudge-config.json', !fs.existsSync(path.join(APP, 'simple')) && !fs.existsSync(path.join(APP, 'next')) && !files.some(f => /nudge-config/.test(f)));
    ok('index.html is the app itself: no redirect script', !/location\.replace|location\.href\s*=/.test(html));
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
    ok('More links every tool route: ' + toolLinks.join(' '), ['/intel', '/awards', '/companies', '/buyers', '/costs', '/costs/labour', '/costs/estimate', '/find/map', '/costs/used', '/plan', '/help', '/privacy', '/terms', '/contact', '/sources', '/settings'].every(t => toolLinks.includes(t)));
    // sitemap: the one address (screens are #/ fragments, which are not separate pages to a search engine)
    const sm = read('sitemap.xml');
    ok('sitemap lists the one address and nothing under /simple/ or /next/', /<loc>https:\/\/bidly\.guru\/<\/loc>/.test(sm) && !/simple|next/.test(sm));
    // the 404 page: old /simple/ and /next/ addresses land on the root with the screen kept
    const page = read('404.html'), code = /<script>([\s\S]*?)<\/script>/.exec(page)[1];
    const run = (pathName, search, hash) => { let to = null; new Function('location', code)({ pathname: pathName, search, hash, replace: u => { to = u; } }); return to; };
    ok('404.html sends /simple/#/t/<id> to /#/t/<id>, /next/?example=1#/find to /?example=1#/find, and /simple/ to /', run('/simple/', '', '#/t/abc') === '/#/t/abc' && run('/next/', '?example=1', '#/find') === '/?example=1#/find' && run('/simple/', '', '') === '/');
    // batch C3 (C2 fix list item 12): the old site's pages open the app screens that replaced them, keeping ?query and an app #/ screen
    const OLD404 = { '/privacy/': '/#/privacy', '/terms/': '/#/terms', '/cookies/': '/#/privacy', '/status/': '/#/sources', '/pricing/': '/#/plan', '/join/': '/#/signup?from=alerts', '/feeds/': '/#/find', '/latest-alert/': '/#/',
      '/this-week/': '/#/find', '/tenders/': '/#/find', '/awards/': '/#/awards', '/buyers/': '/#/buyers', '/pipeline/': '/#/find', '/jobs/': '/#/find', '/nowhere/': '/#/not-found?p=%2Fnowhere', '/privacy': '/#/privacy', '/terms/index.html': '/#/terms', '/Tenders/some-old-id': '/#/find' };
    const bad404 = Object.keys(OLD404).filter(p => run(p, '', '') !== OLD404[p]);
    ok('404.html maps every old address to its app screen (14 + unknown, no slash, index.html, a deeper path)', !bad404.length, bad404.map(p => p + ' -> ' + run(p, '', '')).join(', '));
    ok('404.html keeps ?query on a mapped address, and an app screen already in the address wins', run('/join/', '?utm=x', '') === '/?utm=x#/signup?from=alerts' && run('/tenders/', '?example=1', '#/t/abc') === '/?example=1#/t/abc' && run('/privacy/', '', '#cookies') === '/#/privacy' && run('/nowhere/', '?a=1', '#/find') === '/?a=1#/find');
  }

  // ── batch A (19 Dec 2026): security, data correctness, legal text, publishing ──
  {
    const read = f => fs.readFileSync(path.join(APP, f), 'utf8');
    const html = read('index.html'), page404 = read('404.html'), cfg = JSON.parse(read('config.json'));
    const jsFiles = allJs().map(f => path.relative(APP, f).split(path.sep).join('/')), js = jsFiles.map(read).join('\n');
    // Content-Security-Policy
    const cspOf = h => { const m = /<meta http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(h); return m ? m[1] : ''; };
    const dir = (csp, name) => { const d = csp.split(';').map(x => x.trim()).filter(x => x.indexOf(name + ' ') === 0)[0]; return d ? d.split(/\s+/).slice(1) : null; };
    const csp = cspOf(html);
    ok('index.html has a Content-Security-Policy: scripts only from this site (no inline, no eval), no plugins, no <base>, no frames', !!csp && dir(csp, 'script-src').join(' ') === "'self'" &&
      dir(csp, 'object-src').join() === "'none'" && dir(csp, 'base-uri').join() === "'none'" && dir(csp, 'frame-src').join() === "'none'" && dir(csp, 'default-src').join() === "'self'", csp);
    const origin = u => { try { return new (require('url').URL)(u).origin; } catch (e) { return ''; } };
    const conn = dir(csp, 'connect-src') || [];
    ok('CSP connect-src allows the account service named in config.json (' + origin(cfg.supabase_url) + ') and nothing else off-site', conn.indexOf(origin(cfg.supabase_url)) >= 0 && conn.every(x => x === "'self'" || x === origin(cfg.supabase_url) || (cfg.ai_gateway_url && x === origin(cfg.ai_gateway_url))), conn.join(' '));
    ok('switching the AI on needs its gateway in CSP connect-src (none set today)', !cfg.ai_gateway_url || conn.indexOf(origin(cfg.ai_gateway_url)) >= 0);
    ok('CSP img-src and font-src: only this site (the earlyburd logos are Bidly\u2019s own copies, batch C4)', (dir(csp, 'img-src') || []).join(' ') === "'self' data:" && (dir(csp, 'font-src') || []).join() === "'self'" && !/https?:\/\/[^'"]*\.(png|jpe?g|webp|svg)/.test(js.replace(/\/\*[\s\S]*?\*\//g, '')), (dir(csp, 'img-src') || []).join(' '));
    ok('no inline script in index.html: every <script> has a src', !/<script(?![^>]*\ssrc=)[^>]*>/.test(html) && (html.match(/<script /g) || []).length > 20);
    ok('the app starts once, from js/app.js when the page has loaded (no BS.start() in index.html)', !/BS\.start/.test(html) && (js.match(/addEventListener\('DOMContentLoaded', BS\.start\)/g) || []).length === 1);
    ok('no inline event handler (onclick=, onerror= ...) and no javascript: address anywhere in the app', !/\son[a-z]+=["\\]/.test(js + html + page404) && !/javascript:/i.test(js.replace(/\/\*[\s\S]*?\*\//g, '') + html));
    ok('referrer policy no-referrer on index.html and 404.html', /<meta name="referrer" content="no-referrer">/.test(html) && /<meta name="referrer" content="no-referrer">/.test(page404));
    const code404 = /<script>([\s\S]*?)<\/script>/.exec(page404)[1], hash = require('crypto').createHash('sha256').update(code404, 'utf8').digest('base64'), csp404 = cspOf(page404);
    ok('404.html: its CSP allows exactly its one script, by sha256 hash', (dir(csp404, 'script-src') || []).join() === "'sha256-" + hash + "'" && dir(csp404, 'default-src').join() === "'none'", csp404);
    // links from data
    const bad = ['javascript:alert(1)', ' JavaScript:alert(1)', 'data:text/html,<script>alert(1)</script>', 'vbscript:x', '//evil.example/x', 'evil.html', 'java\nscript:alert(1)', ''];
    const good = ['https://www.find-tender.service.gov.uk/Notice/1', 'http://www.contractsfinder.service.gov.uk/x', 'mailto:a@b.co', '#/t/abc'];
    ok('BS.safeUrl keeps only http(s), mailto and #/ addresses', bad.every(u => BS.safeUrl(u) === '') && good.every(u => BS.safeUrl(u) === u.trim()));
    ok('BS.href: an unsafe address opens Sources; quotes are escaped', BS.href('javascript:alert(1)') === '#/sources' && BS.href('https://x.test/?a="b"') === 'https://x.test/?a=&quot;b&quot;' && BS.isExt('https://x.test') && !BS.isExt('javascript:x'));
    ok('every address from the data goes through BS.href (no href="\' + esc( ... left)', !/href="' \+ esc\(/.test(js) && !/href="' \+ [a-z.]*\.url\b/i.test(js), (js.match(/href="' \+ esc\([^)]*\)/g) || []).join());
    ok('every icon-only button has a name (aria-label)', (js.match(/<button[^>]*class="icon-btn[^"]*"[^>]*>/g) || []).every(b => /aria-label="[^"]+"/.test(b)) && (js.match(/<a class="icon-btn"[^>]*>/g) || []).every(b => /aria-label="[^"]+"/.test(b)));
    ok('a Skip to content control is the first thing in the header', /<header class="top"><button type="button" class="skip" id="skip">Skip to content<\/button>/.test(read('js/app.js')));
    ok('section tabs wrap (Compare stays reachable on a phone)', /\.tabs \{[^}]*flex-wrap: wrap/.test(read('css/base.css')));
    // awards dated after today, and the awards file
    const futureList = [{ id: 'f1', date: '2099-01-01', title: 'Future', regions: ['Scotland'], trades: [], suppliers: [], value: 1 }, { id: 'p1', date: '2025-05-01', title: 'Past', regions: ['Scotland'], trades: [], suppliers: [], value: 2 },
      { id: 'p2', date: BS.today(), title: 'Today', regions: ['Scotland'], trades: [], suppliers: [], value: 3 }, { id: 'n1', date: '', title: 'No date', regions: ['Scotland'], trades: [], suppliers: [], value: 4 }];
    delete BS.data.awards;
    gateway = awardFiles(futureList);   // batch G: the awards come as data/awards/ (index and list files), not awards.json
    const aw = await BS.load('awards').catch(e => [{ id: String(e.message) }]); gateway = null;
    ok('awards dated after today are left out on load (kept: today, past, undated), newest first', aw.map(a => a.id).join() === 'p2,p1,n1' && BS.data.awardsLeftOut === 1, aw.map(a => a.id).join());
    ok('BS.awardDate: no "not reliable" wording left (future awards are gone, not relabelled)', BS.awardDate({ date: '2025-05-01' }) === '01 May 2025' && BS.awardDate({ date: '' }) === 'Not given' && !/dateGiven|Not reliable/.test(js));
    delete BS.data.awards;
    const needsOf = p => { const m = new RegExp("BS\\.route\\('" + p.replace(/\//g, '\\/') + "', \\{([^}]*)").exec(js); return m ? m[1] : ''; };
    ok('Home and the splash never ask for awards.json: their award tiles load awards-summary.json, when the tiles come on screen or ~2 s after opening (batch C2)', !/needs:[^\]]*awards/.test(needsOf('/')) && !/needs:[^\]]*awards/.test(needsOf('/welcome')) &&
      /U\.whenSeen\(won, load, U\.IDLE_LOAD_MS\); U\.whenSeen\(pr, load, U\.IDLE_LOAD_MS\)/.test(read('js/screens/overview.js')) && /BS\.need\(\['awards-summary'\]\)/.test(read('js/screens/overview.js')) &&
      /U\.whenSeen\(aw, function \(\) \{ BS\.need\(\['awards-summary'\]\)/.test(read('js/screens/splash.js')) && /\}, U\.IDLE_LOAD_MS\);/.test(read('js/screens/splash.js')) && !/need\(\['awards'\]\)|data\.awards\b/.test(read('js/screens/overview.js') + read('js/screens/splash.js')) &&
      (read('js/screens/overview.js').match(/BS\.need\(/g) || []).length === 1 && (read('js/screens/splash.js').match(/BS\.need\(/g) || []).length === 1 &&
      /needs: \['bid-cards'\]/.test(needsOf('/')));   // batch M: Home needs bid-cards.json before it is drawn (the verdicts are on the first paint)
    // labour release date
    const L1 = BS.labourEdition({ edition: '2026 provisional', released: '2026-10-22', table: 'x 2026' }), L2 = BS.labourEdition({ edition: '2026 provisional', released: '2025-10-22', table: 'x 2026' });
    ok('labour: the 2026 edition shows "released 22 Oct 2026"; a release date before the edition\u2019s year is never shown', /released 22 Oct 2026/.test(L1.editionText) && !/earlier/.test(L1.editionWarn) && !/released/.test(L2.editionText), L1.editionText + ' | ' + L2.editionText);
    const lab = JSON.parse(read('data/labour.json'));
    ok('data/labour.json: release date ' + lab.released + ' is not before its edition (' + lab.edition + ')', !!lab.released && lab.released.slice(0, 4) >= ((/(20\d\d)/.exec(lab.edition) || [])[1] || '0'));
    // the Privacy Notice and Terms say what the code does
    const pages = read('js/screens/pages.js'), priv = pages.slice(pages.indexOf("page('/privacy'"), pages.indexOf("page('/contact'")), terms = pages.slice(pages.indexOf("page('/terms'"), pages.indexOf("page('/sources'"));
    ok('Privacy Notice names the operator, the contact from config.json and the processors (Supabase, GitHub Pages, Google, earlyburd)', /BS\.operatorLine\(\)/.test(priv) && /BS\.OPERATOR = 'earlyburd Corp'/.test(read('js/core.js')) && /BS\.contact\(\)/.test(pages) && /BS\.config && BS\.config\.contact/.test(read('js/core.js')) && /Supabase/.test(priv) && /GitHub Pages/.test(priv) && /Continue with Google/.test(priv) && /www\.earlyburd\.com/.test(priv));
    ok('Privacy Notice: Google sign-in and no Bidly password, no cookies, device storage, retention, rights, ICO and the Canadian regulator', /There is no Bidly password/.test(priv) && /no cookies/i.test(priv) && /storage/.test(priv) && /until you delete your account/.test(priv) && /ico\.org\.uk/.test(priv) && /priv\.gc\.ca/.test(priv) && /under 18/.test(priv));
    ok('Privacy Notice makes no download claim (there is no download button) and points deletion at Settings', !/download/i.test(priv.replace(/There is no download button in the app/g, '')) && /There is no download button in the app/.test(priv) && /#\/settings/.test(priv) && /More &gt; Settings &gt; Delete my account/.test(priv));
    ok('deletion is really wired: Settings > Delete calls delete_my_account and clears this browser', /BS\.auth\.deleteAccount\(\)/.test(read('js/screens/more.js')) && /rpc\/delete_my_account/.test(read('js/account.js')) && /localStorage\.removeItem\(k\)/.test(read('js/screens/more.js')));
    ok('no marketing email without a separate opt-in; Bidly sends only what was asked for', /unless you tick the separate box for it/.test(priv) && /never ticked for you/.test(priv) && /We only email you what you ask for/.test(priv) && /We only email you what you ask for/.test(terms));
    ok('Privacy Notice says nothing typed goes to an AI service, and the shipped config keeps AI off', /not sent to us or to any AI service/.test(priv) && cfg.ai_enabled === false && cfg.ai_gateway_url === '');
    ok('Terms: operator, OGL, not advice, 18+, delete any time, liability limited only as far as the law allows', /BS\.operatorLine\(\)/.test(terms) && /Open Government Licence/.test(terms) && /not quotes or professional advice/.test(terms) && /18 or over/.test(terms) && /As far as the law allows/.test(terms));
    const auth = read('js/screens/auth.js');
    ok('sign-up (batch E): a tick-box for the Terms and Privacy Notice, linking both, and a separate one for news emails; neither ticked for the visitor', /I agree to the <a class="link y" href="#\/terms">Terms<\/a> and the <a class="link y" href="#\/privacy">Privacy Notice<\/a>\./.test(auth) && (auth.match(/type="checkbox"/g) || []).length === 2 && !/type="checkbox"[^>]*checked/.test(auth) && /Optional: email me news about Bidly/.test(auth));
    ok('Google is the only way in (28 Dec 2026): no email or password box, no sign-in link, and account.js calls no password, sign-up or link endpoint', !/type="(password|email)"/.test(auth) && !/Email me a sign-in link|Forgot your password/.test(js) && !/auth\/v1\/(signup|otp)|grant_type=password|sendLink|signUpPassword|signInPassword/.test(js) && (auth.match(/data-google>/g) || []).length === 2 && (auth.match(/GOOGLE_ONLY \+/g) || []).length === 2);
    ok('Terms and Help say it too: your own Google account, no password; the Privacy Notice names no account emails', /You sign in with your own Google account/.test(terms) && !/password/i.test(terms) && /How do I sign in\?/.test(pages) && !/sign-in links\. Bidly|confirms your address|sends the account emails/.test(priv));
    // batch J (Shane, 20 Dec): Pro's button says "Not on sale yet" while payments are off, with the reason beside it (it replaces batch A's "no switched-off button")
    ok('Plan: while payments are off Pro\u2019s button says "Not on sale yet", switched off, with the reason beside it; no Pricing page left', /id="upgrade" disabled aria-disabled="true">Not on sale yet<\/button><p class="small muted" id="upwhy">Pro is not on sale yet\. Nothing is charged and no card is asked for\.<\/p>/.test(read('js/screens/plan.js')) && !/'\/pricing'/.test(pages));
    // tools/assemble.py (lives beside app/ in the repository): publishes the app's own 404.html, checks the real file names
    const ASM = path.join(APP, '..', 'tools', 'assemble.py');
    ok('tools/assemble.py is beside app/', fs.existsSync(ASM));
    if (fs.existsSync(ASM)) {
      const os = require('os'), cp = require('child_process');
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bidly-asm-'));
      const copy = (from, to) => { fs.mkdirSync(to, { recursive: true }); for (const e of fs.readdirSync(from, { withFileTypes: true })) { if (e.name === 'tests' || e.name === 'data') continue; const a = path.join(from, e.name), b = path.join(to, e.name); e.isDirectory() ? copy(a, b) : fs.copyFileSync(a, b); } };
      copy(APP, path.join(tmp, 'app')); fs.mkdirSync(path.join(tmp, 'tools')); fs.copyFileSync(ASM, path.join(tmp, 'tools', 'assemble.py'));
      fs.mkdirSync(path.join(tmp, 'app', 'data'));
      for (const n of ['meta', 'tenders', 'awards-summary', 'bid-cards', 'buyers', 'suppliers', 'series', 'materials', 'labour', 'regions']) fs.writeFileSync(path.join(tmp, 'app', 'data', n + '.json'), n === 'tenders' ? JSON.stringify([{ id: 'a', title: 'A tender for the test' }]) : JSON.stringify({ test: 'a stand-in data file', n }));
      fs.mkdirSync(path.join(tmp, 'app', 'data', 'awards')); fs.writeFileSync(path.join(tmp, 'app', 'data', 'awards', 'index.json'), JSON.stringify({ test: 'a stand-in award index (batch G)', files: [], text_files: 0 }));
      const svc = path.join(tmp, 'svc'); fs.mkdirSync(path.join(svc, 'confirm'), { recursive: true }); fs.mkdirSync(path.join(svc, 'unsubscribe'));
      fs.writeFileSync(path.join(svc, 'confirm', 'index.html'), 'confirm page'); fs.writeFileSync(path.join(svc, 'unsubscribe', 'index.html'), 'unsubscribe page'); fs.writeFileSync(path.join(svc, 'status.json'), '{"ok":true}');
      fs.writeFileSync(path.join(svc, '404.html'), 'the service\u2019s own 404 that must not be published');
      fs.mkdirSync(path.join(svc, 'relay')); fs.writeFileSync(path.join(svc, 'relay', 'code.txt'), 'the relay code // BIDSCAFFOLD-RELAY-END');
      const run = () => cp.spawnSync('python3', [path.join(tmp, 'tools', 'assemble.py'), '--service-site', svc, '--out', path.join(tmp, 'out')], { encoding: 'utf8' });
      let r = run();
      ok('assemble.py publishes the app with the real file names (css/tokens.css, base.css, tools.css, every file index.html loads)', r.status === 0 && /site assembled: 1 tenders/.test(r.stdout) && ['css/tokens.css', 'css/base.css', 'css/tools.css', 'js/app.js', 'js/screens/pages.js', '.nojekyll'].every(f => fs.existsSync(path.join(tmp, 'out', f))), r.stderr + r.stdout);
      ok('assemble.py keeps the app\u2019s own 404.html (never writes its own)', r.status === 0 && fs.readFileSync(path.join(tmp, 'out', '404.html'), 'utf8') === page404);
      ok('assemble.py keeps the service\u2019s /confirm/, /unsubscribe/ and status.json, and leaves tests/ out', fs.existsSync(path.join(tmp, 'out', 'confirm', 'index.html')) && fs.existsSync(path.join(tmp, 'out', 'unsubscribe', 'index.html')) && fs.existsSync(path.join(tmp, 'out', 'status.json')) && !fs.existsSync(path.join(tmp, 'out', 'tests')));
      ok('assemble.py keeps the service\u2019s relay/code.txt (the sign-up relay in Google loads its code from it)', fs.existsSync(path.join(tmp, 'out', 'relay', 'code.txt')));
      { // batch B2: nothing published from the app says an old name (the stand-in service files are checked by tools/test_brand.py)
        const bad = [];
        const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { if (!(d === path.join(tmp, 'out') && ['data', 'relay', 'confirm', 'unsubscribe'].includes(e.name))) walk(p); } else if (OLD_NAME.test(fs.readFileSync(p, 'latin1'))) bad.push(path.relative(tmp, p)); } };
        walk(path.join(tmp, 'out'));
        ok('the assembled site (the app as published) never says BidScaffold or TenderPilot', r.status === 0 && !bad.length, bad.join(', '));
      }
      fs.unlinkSync(path.join(tmp, 'app', 'css', 'tools.css')); r = run();
      ok('assemble.py refuses to publish when a file index.html loads is missing', r.status !== 0 && /missing css\/tools\.css/.test(r.stderr), r.stderr);
      fs.copyFileSync(path.join(APP, 'css', 'tools.css'), path.join(tmp, 'app', 'css', 'tools.css')); fs.unlinkSync(path.join(tmp, 'app', '404.html')); r = run();
      ok('assemble.py refuses to publish without the app\u2019s 404.html', r.status !== 0 && /missing 404\.html/.test(r.stderr), r.stderr);
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }

  // ── batch B (19 Dec 2026): Home's and the splash's award tiles from awards-summary.json ──
  {
    const EXP = path.join(APP, '..', 'tools', 'export_data.py');
    ok('tools/export_data.py is beside app/', fs.existsSync(EXP));
    if (fs.existsSync(EXP)) {
      const os = require('os'), cp = require('child_process');
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bidly-sum-'));
      const ago = m => { const d = new Date(); d.setUTCDate(10); d.setUTCMonth(d.getUTCMonth() - m); return d.toISOString().slice(0, 10); };
      const TR = ['roofing', 'electrical', 'building', 'fit-out'], RG = ['Scotland', 'London', 'South East', 'Wales', 'UK-wide', 'North West'];
      const list = [];
      for (let i = 0; i < 160; i++) {
        const m = i % 15, tr = i % 7 === 0 ? [] : [TR[i % 4]].concat(i % 5 === 0 ? [TR[(i + 1) % 4]] : []);
        const a = { id: 'aw' + i, title: i === 11 ? 'British Embassy refurbishment' : 'Works package ' + i, buyer: 'Buyer ' + (i % 9), buyer_id: 'b' + (i % 9),
          regions: [RG[i % 6]].concat(i % 13 === 0 ? [RG[(i + 2) % 6]] : []), trades: tr, value: i % 6 === 0 ? null : 20000 + (i * 7919) % 400000,
          counted: i % 6 !== 0 && i % 10 !== 3, framework: i % 10 === 3, date: i === 5 ? '2099-01-01' : i === 7 ? '' : ago(m), suppliers: i % 4 === 1 ? [] : ['Firm ' + (i % 11)],
          supplier_ids: [], url: i % 3 ? 'https://www.find-tender.service.gov.uk/Notice/0000' + i + '-2026' : 'https://www.contractsfinder.service.gov.uk/Notice/x' + i,
          method: '', description: '', source: 'fts' };
        if (i === 17) a.currency = 'EUR';
        list.push(a);
      }
      list.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      fs.writeFileSync(path.join(tmp, 'awards.json'), JSON.stringify(list));
      fs.writeFileSync(path.join(tmp, 'meta.json'), JSON.stringify({ regions: BS.data.meta.regions, updated: BS.today() }));
      const r = cp.spawnSync('python3', ['-I', EXP, '--summary', tmp, '--today', BS.today()], { encoding: 'utf8' });   // the same "today" as this test's clock (batch C)
      ok('export_data.py --summary writes awards-summary.json', r.status === 0 && fs.existsSync(path.join(tmp, 'awards-summary.json')), r.stderr);
      if (r.status === 0) {
        const files = { 'awards.json': fs.readFileSync(path.join(tmp, 'awards.json'), 'utf8'), 'awards-summary.json': fs.readFileSync(path.join(tmp, 'awards-summary.json'), 'utf8') };
        delete BS.data.awards; delete BS.data['awards-summary'];
        gateway = (url) => { const f = /data\/(awards(?:-summary)?\.json)$/.exec(url); return f ? Promise.resolve({ ok: true, json: () => Promise.resolve(JSON.parse(files[f[1]])) }) : Promise.reject(new Error('no network')); };
        const small = await BS.load('awards-summary'); gateway = null;
        // awards.json as data.js prepares it on load (an earlier test already used BS.load('awards') in this run)
        const full = JSON.parse(files['awards.json']).filter(a => !BS.futureAward(a));
        full.forEach(BS.markAbroad); full.forEach(BS.fixAward); full.sort((x, y) => (y.date || '0').localeCompare(x.date || '0'));
        const sum = JSON.parse(files['awards-summary.json']);
        ok('awards-summary.json is much smaller than awards.json and leaves out abroad, other-currency and future awards', files['awards-summary.json'].length < files['awards.json'].length / 2 &&
          !small.some(a => a.id === 'aw11' || a.id === 'aw17' || a.id === 'aw5' || a.date === '2099-01-01'), files['awards-summary.json'].length + ' vs ' + files['awards.json'].length);
        const wins = w => JSON.stringify({ key: w.scope.key, label: w.scope.label, widened: w.widened, list: w.list.map(a => [a.id, a.title, a.buyer, a.suppliers[0], a.value, a.framework, N.awardDay(a), a.url]) });
        const price = s => JSON.stringify({ key: s.scope.key, widened: s.widened, enough: s.enough, slots: s.slots, points: s.points, awards: s.awards, sources: s.sources });
        const profiles = [null, P(), P({ trades: ['roofing', 'electrical'], areas: ['London', 'South East'] }), P({ trades: [], areas: ['Wales'] }), P({ trades: ['building'], areas: [] }),
          P({ trades: ['roofing'], areas: ['England'] }), P({ trades: ['fit-out'], areas: ['Northern Ireland'] }), P({ trades: ['electrical'], areas: ['Scotland', 'North West', 'Wales', 'London'] })];
        const same = profiles.map(p => [1, 3].every(n => wins(N.recentWins(full, p, n)) === wins(N.recentWins(small, p, n))) && price(N.priceScope(full, p)) === price(N.priceScope(small, p)));
        ok('Home\u2019s "Recently won" and price graph, and the splash\u2019s example, are the same from the summary as from awards.json for 8 profiles', same.every(Boolean), same.join());
        ok('the summary only carries display fields for possible "recently won" items', sum.rows.filter(x => x.length > 6).length < sum.rows.length && sum.rows.every(x => x.length === 6 || x.length === 12));
        delete BS.data.awards; delete BS.data['awards-summary'];
      }
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }

  // ── batch B2 (19 Dec 2026): one name, Bidly; the splash's sign-up button promises no alert emails ──
  {
    const read = f => fs.readFileSync(path.join(APP, f), 'utf8');
    const files = allFiles().concat(['labour', 'materials', 'regions'].map(n => path.join(APP, 'data', n + '.json')));
    const bad = files.filter(f => OLD_NAME.test(fs.readFileSync(f, 'latin1'))).map(f => path.relative(APP, f));
    ok('no file people get from the app (' + files.length + ' files: pages, scripts, styles, fonts, config, 404, robots, sitemap, the data kept in git) says BidScaffold or TenderPilot', files.length > 50 && !bad.length, bad.join(', '));
    ok('the old-name check catches every spelling', ['BidScaffold', 'bid scaffold', 'BIDSCAFFOLD', 'Bid-Scaffold', 'TenderPilot', 'tender pilot', 'Tender_Pilot'].every(w => OLD_NAME.test(w)) && !OLD_NAME.test('Bidly scaffolding tender'));
    const idx = read('index.html');
    ok('the page title and share preview say Bidly', /<title>Bidly<\/title>/.test(idx) && /property="og:title" content="Bidly[:"]/.test(idx));
    const sp = read('js/screens/splash.js');
    ok('splash: both sign-up buttons say "Sign up free"; "Get free tender alerts" and "Get free alerts" are gone from the app', (sp.match(/<span>Sign up free<\/span><\/a>|id="getstarted">Sign up free<\/a>/g) || []).length === 2 &&
      !allJs().some(f => /Get free (tender )?alerts/i.test(fs.readFileSync(f, 'utf8'))));
  }

  // ── batch C3 (19 Dec 2026): the bid suggester's card (data/bid-cards.json, tools/bid_cards.py). The app only fills the
  //    card's placeholders from its ledger and may lower the verdict for the visitor's profile; it never prices. ──
  {
    const read = f => fs.readFileSync(path.join(APP, f), 'utf8');
    const L = [{ id: 'range_low', v: 86181.4, unit: 'gbp', label: 'x' }, { id: 'pc', v: 92.4, unit: 'pct', label: 'y' }, { id: 'sx', v: 2.94, unit: 'times', label: 'z' }, { id: 'since', v: '2025-09-14', unit: 'date', label: 'd' }, { id: 'n', v: 17, unit: 'count', label: 'n' }, { id: 'b', v: 6.5, unit: 'count', label: 'b' }];
    ok('fillStat: each unit in words (£86k, 92%, 2.9 times, 14 Sep 2025, 17, 6.5)', N.fillStat('{stat:range_low}|{stat:pc}|{stat:sx}|{stat:since}|{stat:n}|{stat:b}', L) === '£86k|92%|2.9 times|14 Sep 2025|17|6.5', N.fillStat('{stat:range_low}|{stat:pc}|{stat:sx}|{stat:since}|{stat:n}|{stat:b}', L));
    ok('fillStat: a placeholder the ledger does not hold makes the line unusable (null), never a gap', N.fillStat('From {stat:nope} awards', L) === null && N.fillStat('No numbers here.', L) === 'No numbers here.');
    ok('wording check (design E): a literal number is refused, placeholders from the ledger pass', N.wordingOk('Won at {stat:range_low}, {stat:n} awards.', L) && !N.wordingOk('Won at £86k.', L) && !N.wordingOk('From 17 awards', L) && !N.wordingOk('{stat:missing}', L));
    const card = (o) => Object.assign({ verdict: 'go', confidence: 'medium', tier: 'range', range: [88000, 186000], mid: 128000, n: 17, core: ['roofing'], est: 130000 }, o || {});
    const VT = T({ id: 'vt' }), vcard = o => Object.assign({ verdict: 'go', why: 'clear-price', n: 17, tier: 'range', shape: 'job', 'class': 'works' }, o || {});
    // batch N: the card's price check no longer decides it, and signed out (no trade or area known) there is no Bid
    ok('verdict (batch M, N.verdict; batch N): outside the area or job size, not the trade: Skip; Bid when the published facts fit; signed out never a Bid; a thin price check alone is no Maybe', N.verdict(VT, vcard(), null).v === 'maybe' && N.verdict(VT, vcard(), P()).v === 'go' &&
      N.verdict(T({ regions: ['London'] }), vcard(), P()).v === 'no-go' && N.verdict(T({ value: 900000 }), vcard(), P()).v === 'no-go' && N.verdict(T({ trades: ['electrical'] }), vcard(), P()).v === 'no-go' &&
      N.verdict(VT, vcard({ verdict: 'maybe', why: 'few-awards', n: 3, tier: 'few' }), P()).v === 'go' && N.verdict(VT, vcard({ verdict: 'no-go', why: 'abroad' }), P()).v === 'no-go' && N.verdict(T({ regions: ['London'] }), vcard(), null).v === 'maybe');
    ok('verdict words: Bid / Maybe / Skip', N.VERDICT.go === 'Bid' && N.VERDICT.maybe === 'Maybe' && N.VERDICT['no-go'] === 'Skip');
    const realToday = BS.today; BS.today = () => '2026-12-28';
    ok('stale data: the card says when it was last refreshed once the file is older than its stale_days', N.staleDays({ updated: '2026-12-20T00:27:18Z', stale_days: 3 }) === 8 && N.staleDays({ updated: '2026-12-26T00:00:00Z', stale_days: 3 }) === 0 && N.staleDays({}) === 0);
    BS.today = realToday;
    const TT = T({ trades: ['building', 'roofing'] });
    ok('subcontract caveat: the price is for your work only when the tender\u2019s main code is your trade; otherwise your share cannot be read from public data', N.tradeShare(TT, card({ core: ['roofing'] }), P({ trades: ['roofing'] })).kind === 'main' &&
      N.tradeShare(TT, card({ core: ['building'] }), P({ trades: ['roofing'] })).kind === 'share' && N.tradeShare(TT, card(), P({ trades: ['electrical'] })).kind === '');
    ok('Home\u2019s verdict tile, Pro: the price band in a few words only when the card has a range', N.bandShort(card()) === 'Similar work won for £88k to £186k' && N.bandShort(card({ tier: 'framework', range: null })) === '' && N.bandShort(null) === '');
    ok('coverage note: Find a Tender complete only from Dec 2026', N.coverageNote({ today: '2026-12-20', rules: { window_days: 1095 }, coverage: { fts: '2026-12', cf: '2026-05' } }) === 'Bidly is still reading older award notices: Contracts Finder (smaller contracts) is complete only from May 2026 and Find a Tender (larger contracts) is complete only from Dec 2026.');
    ok('the app never prices: market.js and ui.js have no quantile, median or ratio of their own for the card (only the visitor\u2019s typed share)', !/quantile|log\(|Math\.exp|p75|p25/.test(read('js/nudge/market.js').split('// ── Suggested bid')[1]) && !/Math\.exp|log\(/.test(read('js/ui.js')));
    ok('the tender page, the bid brief and Who won similar jobs read the same card (one file, one set of awards); no award-stats file is left', /U\.fillSuggest\(el\.querySelector\('#sbid'\), t\)/.test(read('js/screens/tender.js')) && /BS\.ui\.fillSuggest\(el\.querySelector\('#sbid'\), t\)/.test(read('js/screens/brief.js')) &&
      /U\.cardFor\(t\)\.then/.test(read('js/screens/tender.js').split('function wonPanel')[1]) && !/BS\.need\(\['awards'\]\)/.test(read('js/screens/tender.js')) && !allJs().some(f => /award-stats/.test(fs.readFileSync(f, 'utf8'))));
    ok('Our read in the bid brief carries the one verdict (batch M: N.verdict through BS.ui.verdict), never its own call', /var one = BS\.ui\.verdict\(t\);/.test(read('js/screens/brief.js')) && /id="ourtag">' \+ esc\(one\.label\)/.test(read('js/screens/brief.js')) && !/bid_or_skip/.test(read('js/screens/brief.js')));
    ok('Help says the rules: same work, widening ladder, 8 truly similar, works only, set apart, framework never Bid', /at least 8/.test(read('js/screens/pages.js')) && /never compared with building work/.test(read('js/screens/pages.js')) && /never \\u201cBid\\u201d/.test(read('js/screens/pages.js')));
    ok('AI stays off (config ai_enabled false; the card calls nothing)', JSON.parse(read('config.json')).ai_enabled === false && !/BS\.ai|nudgeAI|fetch\(/.test(read('js/nudge/market.js').split('// ── Suggested bid')[1]));
    // the real export on real rows (tools/test_data/bid-cards-real-slice.json: the three tenders Shane saw and a few more)
    const EXP = path.join(APP, '..', 'tools', 'export_data.py'), SLICE = path.join(APP, '..', 'tools', 'test_data', 'bid-cards-real-slice.json');
    if (fs.existsSync(EXP) && fs.existsSync(SLICE)) {
      const os = require('os'), cp = require('child_process');
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bidly-cards-'));
      const sl = JSON.parse(fs.readFileSync(SLICE, 'utf8'));
      fs.writeFileSync(path.join(tmp, 'awards.json'), JSON.stringify(sl.awards)); fs.writeFileSync(path.join(tmp, 'tenders.json'), JSON.stringify(sl.tenders));
      fs.writeFileSync(path.join(tmp, 'meta.json'), JSON.stringify({ coverage: sl.coverage, updated: sl.today + 'T00:27:18Z' }));
      const rr = cp.spawnSync('python3', ['-I', EXP, '--cards', tmp, '--today', sl.today], { encoding: 'utf8', env: process.env });
      ok('export_data.py --cards writes bid-cards.json and one card per tender from real rows', rr.status === 0 && fs.existsSync(path.join(tmp, 'bid-cards.json')), rr.stderr);
      if (rr.status === 0) {
        const idx = JSON.parse(fs.readFileSync(path.join(tmp, 'bid-cards.json'), 'utf8')), get = id => JSON.parse(fs.readFileSync(path.join(tmp, 'bid-cards', idx.cards[id].f + '.json'), 'utf8'));
        const uhi = get('fts:tender:ocds-h6vhtk-07b602'), hhp = get('fts:tender:ocds-h6vhtk-07d3e5'), sba = get('fts:tender:ocds-h6vhtk-07ca9d');
        ok('real: "Provision of Roofing Services" (UHI, £240k, jobs up to £15k, no guaranteed work) is a framework: Maybe, no range, says the £15k cap and the £70k to £80k a year', uhi.tier === 'framework' && uhi.verdict === 'maybe' && uhi.range === null &&
          /jobs are up to £15k each, no work is guaranteed, the buyer expects to spend £70k to £80k a year/.test(N.fillStat(uhi.say.reasons[0], uhi.ledger)), N.fillStat(uhi.say.reasons[0], uhi.ledger));
        ok('real: the HHP Investment Works Framework is a framework: Maybe, no range (was £282k to £6.3m from 221 awards)', hhp.tier === 'framework' && hhp.verdict === 'maybe' && hhp.range === null);
        ok('real: "Single Building Assessments" (Dundee) reads as consultancy, compared with consultancy only, no range (was £144k to £750k)', sba.class === 'consultancy' && sba.range === null && sba.verdict !== 'go' && sba.evidence.used.every(r => r[8] === 'same work'));
        const all = Object.keys(idx.cards).map(get);
        ok('real: every line of every card passes the wording check (numbers only from the ledger)', all.every(c => [].concat(c.say.price || [], c.say.reasons, c.say.proves, c.say.suggests, c.say.cannot, c.say.check, c.say.change).every(x => N.wordingOk(x, c.ledger))),
          all.map(c => [].concat(c.say.price || [], c.say.reasons, c.say.proves).filter(x => !N.wordingOk(x, c.ledger))).flat().slice(0, 3).join(' | '));
        ok('real: a range only from at least 8 truly similar awards, with the buyer\u2019s estimate, a true rung and a tight spread', all.every(c => !c.range || (c.n >= 8 && c.est > 0 && ['1', '2', '3a', '3b'].includes(c.rung) && c.method === 'ratio' && c.ledger.find(x => x.id === 'spread_x').v <= 3)));
        /* batch P: the slice's one range card (public toilets at Upton, against hospital theatres and wards that share its code) has none now: its similar awards are toilets.
           tools/test_batch_p.py holds that alike awards still make a range. */
        const loo = get('fts:tender:ocds-h6vhtk-07d0c6');
        ok('batch P: real: public toilets are compared with toilets and washrooms only, never with wards and theatres of the same code', !process.env.SERVICE_DIR || (loo.range === null && loo.evidence.used.length >= 8 && loo.evidence.used.every(r => /toilet|\bWC\b|bathroom|shower|washroom|convenience/i.test(r[1]))), loo.evidence.used.map(r => r[1]).slice(0, 4).join(' | '));
        ok('real: no framework or call-off card says Bid', all.every(c => c.tier !== 'framework' || c.verdict !== 'go'));
      }
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }

  // ── batch C2 (19 Dec 2026): Shane's phone tests. Award tiles without scrolling, Google's first tap, a firm range only
  //    when it is tight, Intelligence in the profile's area, pricing signed in, the closing filter, Settings, no
  //    used-equipment row on Home. ui.js and the screens run here against a small stand-in page (no browser). ──
  {
    const read = f => fs.readFileSync(path.join(APP, f), 'utf8');
    const EXP_SRC = fs.readFileSync(path.join(APP, '..', 'tools', 'export_data.py'), 'utf8');
    // a stand-in page: elements with attributes, classes and text; timers and IntersectionObserver driven by the test
    const timers = []; let ioLast = null;
    const el = (tag) => { const e = { tag, attrs: {}, cls: new Set(), kids: [], textContent: '', parent: null,
      setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }, removeAttribute(k) { delete this.attrs[k]; },
      classList: null, appendChild(c) { c.parent = this; this.kids.push(c); return c; }, remove() { if (this.parent) this.parent.kids = this.parent.kids.filter(k => k !== this); this.parent = null; },
      querySelector(sel) { return sel === 'span' ? this.kids.find(k => k.tag === 'span') || null : null; } };
      e.classList = { add: c => e.cls.add(c), remove: c => e.cls.delete(c), contains: c => e.cls.has(c) }; return e; };
    const onPage = new Set();
    global.document = { addEventListener() {}, body: { contains: e => onPage.has(e) }, createElement: el, querySelector: () => null, querySelectorAll: () => [] };
    const listeners = {};
    window.addEventListener = (k, f) => { (listeners[k] = listeners[k] || []).push(f); };
    const realST = global.setTimeout, realCT = global.clearTimeout;
    global.setTimeout = (f, ms) => { const t = { f, ms, on: true }; timers.push(t); return t; };
    global.clearTimeout = t => { if (t) t.on = false; };
    const tick = ms => timers.filter(t => t.on && t.ms <= ms).forEach(t => { t.on = false; t.f(); });
    global.IntersectionObserver = function (cb) { ioLast = this; this.cb = cb; this.off = false; this.observe = () => {}; this.disconnect = () => { this.off = true; }; };
    window.IntersectionObserver = global.IntersectionObserver;
    const toasts = []; BS.toast = t => toasts.push(t);
    require(path.join(APP, 'js', 'billing.js'));   // batch J: ui.js draws the Pro gate from it
    require(path.join(APP, 'js', 'ui.js'));
    const U = BS.ui;

    // 1. award tiles: on screen, or about 2 s after the page opens, never twice; awards.json never on Home or the splash
    let runs = 0; const box = el('section'); onPage.add(box);
    U.whenSeen(box, () => runs++, U.IDLE_LOAD_MS);
    tick(U.IDLE_LOAD_MS - 1);
    const before = runs; tick(U.IDLE_LOAD_MS); ioLast.cb([{ isIntersecting: true }]);
    ok('award tiles load ~2 s after the page opens without scrolling (U.IDLE_LOAD_MS = 2000), once', U.IDLE_LOAD_MS === 2000 && before === 0 && runs === 1 && ioLast.off, before + ' then ' + runs);
    runs = 0; timers.length = 0; const box2 = el('section'); onPage.add(box2);
    U.whenSeen(box2, () => runs++, U.IDLE_LOAD_MS); ioLast.cb([{ isIntersecting: true }]); tick(U.IDLE_LOAD_MS);
    ok('scrolled into view first: loads at once, and the 2 s timer does not load it again', runs === 1);
    runs = 0; timers.length = 0; const box3 = el('section');
    U.whenSeen(box3, () => runs++, U.IDLE_LOAD_MS); tick(U.IDLE_LOAD_MS);
    ok('a screen left before 2 s loads nothing (the tile is no longer on the page)', runs === 0 && ioLast.off);
    runs = 0; timers.length = 0; const box4 = el('section'); onPage.add(box4);
    U.whenSeen(box4, () => runs++); tick(60000);
    ok('without the idle time (signed-in Suggested bids) it still waits for the tile to come on screen', runs === 0);
    ok('Home and the splash pass U.IDLE_LOAD_MS for their award tiles and still never name awards.json', /U\.whenSeen\(won, load, U\.IDLE_LOAD_MS\)/.test(read('js/screens/overview.js')) && /\}, U\.IDLE_LOAD_MS\);/.test(read('js/screens/splash.js')) &&
      !/'awards'\]|data\.awards\b|awards\.json/.test(read('js/screens/overview.js').replace(/\/\*[\s\S]*?\*\//g, '') + read('js/screens/splash.js').replace(/\/\*[\s\S]*?\*\//g, '')));

    // 2. Continue with Google: a visible busy state at once, no second start, ready again after Back or a timeout
    timers.length = 0; toasts.length = 0;
    const gb = el('button'); onPage.add(gb); const lab = gb.appendChild(el('span')); lab.textContent = 'Continue with Google';
    U.googleBusy(gb);
    ok('Google button: "Opening Google…", busy, spinner, on the first tap', gb.getAttribute('aria-busy') === 'true' && gb.getAttribute('aria-disabled') === 'true' && gb.cls.has('busy') && lab.textContent === 'Opening Google\u2026' && gb.kids.some(k => k.className === 'gspin'));
    (listeners.pageshow || []).forEach(f => f({ persisted: true }));
    ok('Google button: back from Google (page restored) it is ready again, quietly', gb.getAttribute('aria-busy') === null && lab.textContent === 'Continue with Google' && !gb.kids.some(k => k.className === 'gspin') && !toasts.length);
    U.googleBusy(gb); tick(U.GOOGLE_WAIT_MS);
    ok('Google button: still here after 15 s (no connection), ready again with a plain message', gb.getAttribute('aria-busy') === null && /Google did not open/.test(toasts[0] || ''));
    const app = read('js/app.js');
    ok('a tap on a busy Google button is ignored (one trip to Google), and every Google button goes through BS.auth.google then U.googleBusy', /if \(gb\.getAttribute\('aria-busy'\) === 'true'\) return;/.test(app) && /BS\.auth\.google\(\)[\s\S]{0,200}U\.googleBusy\(gb\)/.test(app) &&
      ['js/screens/splash.js', 'js/screens/auth.js'].every(f => /data-google/.test(read(f))) && /\.gspin \{/.test(read('css/screens/auth.css')));
    // the splash's Google button sits below the award tiles: they now fill in before a visitor scrolls down to it

    // 3. batch C3: the card as drawn (U.suggestHtml): verdict, confidence, the range only when the export gave one, the
    //    reasons, the visitor's share, how it was worked out (the ledger), and never "Worth a bid" on a framework
    const LED = [{ id: 'estimate', v: 240000, unit: 'gbp', label: 'the buyer\u2019s estimate' }, { id: 'job_cap', v: 15000, unit: 'gbp', label: 'per-job cap' }];
    const CD = o => Object.assign({ id: 't1', v: 1, today: '2026-12-20', tier: 'framework', verdict: 'maybe', confidence: 'low', confidence_why: ['a framework or call-off: no single price'], rung: null, range: null, mid: null, n: 0, core: ['roofing'], est: 240000,
      say: { price: 'No price range: each job is up to {stat:job_cap}.', reasons: ['A framework: jobs are up to {stat:job_cap} each.'], proves: ['The buyer\u2019s estimate is {stat:estimate}.'], suggests: [], cannot: ['Losing bids are never published.'], check: [], change: [] },
      ledger: LED, evidence: { used: [], used_n: 0, apart: [], apart_n: 0 }, fields: ['id', 'title', 'buyer', 'winner', 'value', 'estimate', 'date', 'url', 'tag'] }, o || {});
    const IDX = { today: '2026-12-20', updated: '2026-12-20T00:27:18Z', stale_days: 3, coverage: {}, rules: { window_days: 1095, min_n: 8 } };
    const realTd = BS.today; BS.today = () => '2026-12-20';
    let html = U.suggestHtml({ state: 'ok', index: IDX, card: CD() }, T());
    ok('framework card (Pro layer): "No single price", the £15k cap, no range, and no verdict of its own (batch M: the one verdict is at the top of the page)', !/id="sbverdict"|Worth a bid|Probably skip/.test(html) && /id="sbconf">No single price</.test(html) && !/id="sbconfwhy"/.test(html) && /each job is up to £15k/.test(html) && !/id="sbrange"/.test(html), html.slice(0, 400));
    const RL = LED.concat([{ id: 'range_low', v: 88000, unit: 'gbp', label: 'low' }, { id: 'range_high', v: 186000, unit: 'gbp', label: 'high' }, { id: 'mid', v: 128000, unit: 'gbp', label: 'middle' }]);
    const rc = CD({ tier: 'range', verdict: 'go', confidence: 'medium', confidence_why: ['thin data (under twenty similar awards)'], range: [88000, 186000], mid: 128000, n: 17, rung: '3a', ledger: RL,
      say: { price: 'Similar work was usually won at {stat:range_low} to {stat:range_high}.', reasons: ['Open, building work, one job to price.'], proves: ['From the awards.'], suggests: [], cannot: [], check: [], change: [] },
      evidence: { used: [['a1', 'Roof repairs', 'Council', 'Roof Co', 120000, 130000, '2026-10-01', 'https://www.find-tender.service.gov.uk/Notice/1', 'same work']], used_n: 1, apart: [], apart_n: 0 } });
    html = U.suggestHtml({ state: 'ok', index: IDX, card: rc }, T({ trades: ['roofing'] }));
    ok('range card (Pro layer): medium confidence and why, the 8-in-10 range £88k to £186k and the middle, the ledger, the awards behind it; the card\u2019s own reasons only under How Bidly worked this out', !/id="sbverdict"/.test(html) && /id="sbrange">£88k to £186k</.test(html) && /On the notice and the awards alone<\/h3><ul class="dots sbl"><li>Open, building work, one job to price\./.test(html) && /Middle <b id="sbmid">£128k/.test(html) &&
      /Medium confidence: thin data/.test(html) && /id="sbledger"/.test(html) && /See the award behind it/.test(html) && !/id="sbprice"/.test(html), html.slice(0, 600));
    BS.today = () => '2026-12-30';
    ok('stale data: "Data last refreshed 20 Dec 2026 (10 days ago)"', /Data last refreshed 20 Dec 2026 \(10 days ago\)/.test(U.suggestHtml({ state: 'ok', index: IDX, card: rc }, T())));
    BS.today = realTd;
    ok('a card that could not load says so; no card yet says so; example mode says so (batch M2: the tender is made up)', /could not load/.test(U.suggestHtml({ state: 'no-data' })) && /no bid card for this tender yet/.test(U.suggestHtml({ state: 'none' })) && /This tender is made up, so it has no price band/.test(U.suggestHtml({ state: 'example' })));


    // screens run here: BS.route is a stand-in that keeps each screen's definition
    const R = {}; BS.route = (p, d) => { R[p] = d; }; BS.id = encodeURIComponent;   // js/app.js's two, as it defines them
    const page = (f) => require(path.join(APP, 'js', 'screens', f + '.js'));
    ['used', 'intel', 'pages', 'plan', 'find', 'more'].forEach(page);
    let signed = false; BS.auth = { ready: () => true, signedIn: () => signed, email: () => 'tester@example.test' };

    // 4. Intelligence in the profile's area: notices naming no region (UK-wide) are left out; no nameless winner or buyer rows
    const A = (id, o) => Object.assign({ id, title: 'Award ' + id, buyer: 'Buyer ' + id, buyer_id: 'b-' + id, regions: ['Scotland'], trades: ['roofing'], value: 100000, counted: true, framework: false, date: '2026-11-0' + (id.length % 9 + 1), suppliers: ['Firm ' + id], supplier_ids: ['f-' + id], url: 'https://www.find-tender.service.gov.uk/Notice/' + id }, o);
    BS.data.awards = [A('s1'), A('s2', { suppliers: [], supplier_ids: [] }), A('s3', { value: null, counted: false }),
      A('uk1', { regions: ['UK-wide'], buyer: 'Hampshire County Council', buyer_id: 'hampshire', suppliers: ['Yeovil Builders Ltd'], supplier_ids: ['yeovil'] }),
      A('se1', { regions: ['South East'], buyer: 'Southampton City Council', buyer_id: 'soton' }), A('nb', { buyer: '', buyer_id: '' }),
      A('fw', { value: 5000000, counted: false, framework: true, suppliers: ['Frame Co'], supplier_ids: ['frame'] }),
      A('nine', { regions: ['Scotland', 'Yorkshire and the Humber', 'North West', 'North East', 'East Midlands', 'South West', 'East of England', 'South East', 'West Midlands'], suppliers: ['D R Jones Yeovil Ltd'], supplier_ids: ['drj'], buyer: 'Places for People', buyer_id: 'pfp' })];
    BS.data.buyers = []; BS.data.suppliers = []; BS.data.tenders = [];
    store['bs:prefs'] = JSON.stringify(P({ trades: ['roofing'], areas: ['Scotland'] }));
    const iv = R['/intel'].view({ params: {}, query: {} });
    const sect = (h) => iv.split('<h2>' + h + '</h2>')[1].split('</section>')[0];
    ok('Intelligence on a Scotland profile: no UK-wide (Hampshire, Yeovil), 9-region (Places for People) or other-region (Southampton) notice', !/Hampshire|Yeovil|Southampton|Places for People/.test(iv) && /Firm s1/.test(iv) && /Notices with no region \(listed as UK-wide\) or for more than 2 regions at once are left out/.test(iv), iv.slice(0, 200));
    ok('Who wins lists named winners only; Recent awards lists named winners only and says how many name none', !/>\s*<\/b>/.test(sect('Who wins this work')) && !/Award s2/.test(sect('Recent awards')) && /Award s1/.test(sect('Recent awards')) && !/Winner not named|undefined/.test(iv) && /1 of these award notices names no winner, so it is not listed here/.test(iv));
    ok('Who buys lists named buyers only; a winner or buyer with no published value says so in words, never a dash', !/class="clip"><\/b>/.test(sect('Who buys it')) && /no value published/.test(iv) && !/£—/.test(iv));
    ok('a winner with only a framework ceiling says so, not a total', /Frame Co<\/b><span class="sub clip">1 award · framework ceilings only/.test(sect('Who wins this work')));
    store['bs:prefs'] = JSON.stringify(P({ trades: [], areas: [], min: '', max: '' }));
    const iv2 = R['/intel'].view({ params: {}, query: {} });
    ok('Intelligence with no area set: all UK construction awards, UK-wide notices included', /Hampshire County Council/.test(iv2) && !/Notices with no region/.test(iv2));
    store['bs:prefs'] = JSON.stringify(P());

    // 5. the Plan page (batch J, was Plans and pricing): sign-up offered signed out only; signed in, Free, it says you are on Free; no payment screen
    BS.auth.session = () => ({ user: { id: 'u-test' } }); BS.config = JSON.parse(read('config.json'));
    store['bs:plan'] = JSON.stringify({ uid: 'u-test', at: Date.now(), s: { status: 'none', entitled: false, has_customer: false } });
    signed = false; const pOut = R['/plan'].view({ params: {}, query: {} });
    signed = true; const pIn = R['/plan'].view({ params: {}, query: {} });
    ok('Plan: "Sign up free" signed out only; signed in on Free it says so; no payment screen', /Sign up free/.test(pOut) && !/Sign up free/.test(pIn) && /You are on Free/.test(pIn) && !/checkout\.stripe|card number:|Pay now|Buy now/i.test(pIn + pOut));
    delete store['bs:plan'];

    // 6. the closing filter says it is on: on its chip and in the count
    BS.data.tenders = [T({ id: 'soon1', title: 'Roof repairs soon', deadline: at(5), url: 'https://www.find-tender.service.gov.uk/Notice/s1' }), T({ id: 'later1', title: 'Roof repairs later', deadline: at(40), url: 'https://www.find-tender.service.gov.uk/Notice/l1' })];
    signed = false;
    const f0 = R['/find'].view({ params: {}, query: {} }), f1 = R['/find'].view({ params: {}, query: { s: '1', t: '0', a: '0' } });
    ok('Closing in 2 weeks off: chip not pressed, both tenders', /aria-pressed="false" href="[^"]*s=1[^"]*">Closing in 2 weeks/.test(f0) && /2 open tenders in all, every trade and area,/.test(f0), f0.slice(f0.indexOf('schips'), f0.indexOf('schips') + 400));
    ok('Closing in 2 weeks on: chip pressed with a tick, and the count says "closing in the next 2 weeks"', /aria-pressed="true" href="[^"]*s=0[^"]*">Closing in 2 weeks/.test(f1) && /1 open tender closing in the next 2 weeks/.test(f1));
    ok('a tapped chip shows its new state at once (before the list is drawn again)', /a\.setAttribute\('aria-pressed', String\(a\.getAttribute\('aria-pressed'\) !== 'true'\)\)/.test(read('js/screens/find.js')) && /\.schip\[aria-pressed="true"\] \{ background: var\(--accent\)/.test(read('css/base.css')));

    // 7. Account is now Settings
    signed = true; const mv = R['/more'].view({ params: {}, query: {} }), sv = R['/settings'].view({ params: {}, query: {} });
    const shipped = allFiles().filter(f => /\.(js|html|css)$/.test(f)).map(f => fs.readFileSync(f, 'utf8')).join('\n');
    ok('More > Settings (#/settings) with the email; the screen is titled Settings and still deletes the account', /<b>Settings<\/b><span>Signed in as tester@example\.test/.test(mv) && /href="#\/settings"/.test(mv) && R['/settings'].title === 'Settings' && /<h1 class="s-h1">Settings<\/h1>/.test(sv) && /id="delacc"/.test(sv) && !R['/account']);
    ok('no screen, link or label says Account any more: no #/account, no "Account and more", Privacy and Terms say More > Settings', !/#\/account|'\/account'|Account and more|&gt; Account|>Account</.test(shipped) && /More &gt; Settings &gt; Delete my account/.test(read('js/screens/pages.js')) && /from More &gt; Settings\./.test(read('js/screens/pages.js')));

    // 8. (batch C4: Shane's order) Home keeps the slim used-equipment row at the bottom, with earlyburd's eb logo and its label
    ok('Home ends with the slim used-equipment row (also on Find work and More), and /costs/used is there', /return html \+ BS\.usedBonus\(\);/.test(read('js/screens/overview.js')) && /BS\.usedBonus\(\)/.test(read('js/screens/more.js')) && /BS\.usedBonus\(\)/.test(read('js/screens/find.js')) && !!R['/costs/used']);

    // ── batch C3 fix list items 3 to 11 (screens run on the stand-in page) ──
    ['costs', 'awards', 'buyers', 'map'].forEach(page);
    // 3. estimator: the duration's unit is read; "Price it up" starts from the current tender only
    ok('estimator: "5 days" is 5 days (per day), "8 weeks" or a bare 8 is weeks, "3 months" is months', BS.duration('5 days').unit === 'day' && BS.duration('5 days').words === '5 days' && BS.duration('8 weeks').unit === 'week' && BS.duration('8').unit === 'week' && BS.duration('3 months').unit === 'month' && BS.duration('') === null && BS.duration('soon') === null);
    const old = { project: 'Old school roof', region: 'Wales', weeks: '', tid: 'old', items: [{ name: 'ladder', qty: '1', cost: '90' }], hours: '', rate: '', overhead: '', contingency: '' };
    const fresh = BS.estimateFor(old, T({ id: 'new1', title: 'Provision of Roofing Services', regions: ['Scotland'] }));
    ok('Price it up from a tender: project and region from that tender only, no leftover item names ("ladder"), the earlier estimate kept one step back', fresh.project === 'Provision of Roofing Services' && fresh.region === 'Scotland' && fresh.tid === 'new1' &&
      fresh.items.every(i => /^Material \d$/.test(i.name)) && fresh.prev.project === 'Old school roof' && BS.estimateFor(fresh, T({ id: 'new1' })) === fresh);
    ok('the per-line uses the unit typed ("Per day over 5 days"), never "Per week over 5 weeks" for days', /Per ' \+ dur\.unit \+ ' over ' \+ esc\(dur\.words\)/.test(read('js/screens/costs.js')) && !/Per week over ' \+ num\(e\.weeks\)/.test(read('js/screens/costs.js')));
    // 4. labour rates: where your rate sits, shown as soon as it is saved (Enter saves, as leaving the box does)
    const money0 = v => '£' + Math.round(v);
    ok('labour: £220 a day against a £135 median (middle half £115 to £158): 63% above the median and above the middle half', BS.rateWhere(220, 135, 115, 158, money0, 'day') === 'Your charge-out rate of £220 / day is 63% above the median employee pay (£135) and above the middle half (£115 to £158). That compares a charge-out rate with employee pay: a firm\u2019s rate is usually higher, as it also carries overheads, travel, tools and profit.', BS.rateWhere(220, 135, 115, 158, money0, 'day'));
    ok('labour: inside, below, the same, and no line without a rate', /inside the middle half/.test(BS.rateWhere(140, 135, 115, 158, money0, 'day')) && /19% below the median employee pay \(£135\) and below the middle half/.test(BS.rateWhere(110, 135, 115, 158, money0, 'day')) && /is the same as the median employee pay/.test(BS.rateWhere(135, 135, 115, 158, money0, 'day')) && BS.rateWhere(0, 135, 1, 2, money0, 'day') === '');
    ok('labour: Enter in a rate box saves it (blur, then the change handler)', /e\.key === 'Enter' && e\.target\.getAttribute\('data-rate'\) != null\) \{ e\.preventDefault\(\); e\.target\.blur\(\);/.test(read('js/screens/costs.js')));
    // 5. used-equipment links say the results are from another site and may not be in the UK
    ok('used equipment: every earlyburd link and search says its results are from another site and may not be in the UK', /may be overseas/.test(BS.USED_NOT_UK) && /BS\.USED_NOT_UK/.test(BS.usedCard()) === false && BS.usedCard().indexOf(BS.USED_NOT_UK) > 0 && BS.usedBonus().indexOf(BS.USED_NOT_UK) > 0 &&
      /Search earlyburd \(other site\)/.test(read('js/screens/costs.js')) && /' \+ BS\.USED_NOT_UK \+ ' Buying used/.test(read('js/screens/costs.js')));
    // 6. past awards: the profile's trade and area first; Compare only what was chosen; Export all
    delete store['bs:awardFilters']; store['bs:prefs'] = JSON.stringify(P({ trades: ['roofing'], areas: ['Scotland'] }));
    ok('past awards start at the profile\u2019s trade and area (marked as chosen by Bidly); a visitor\u2019s own filters win', JSON.stringify(BS.awardFilters()) === JSON.stringify({ trade: 'roofing', area: 'Scotland', auto: true }) &&
      (store['bs:awardFilters'] = JSON.stringify({ trade: '' }), BS.awardFilters().trade === '' && !BS.awardFilters().auto));
    delete store['bs:awardFilters'];
    ok('Compare starts empty (no automatic picks) and Export writes every award in the list (no 2,000 cap)', /var picks = \(BS\.get\('compare', null\) \|\| \[\]\)\.slice\(0, 3\)/.test(read('js/screens/awards.js')) && !/slice\(0, 2000\)/.test(read('js/screens/awards.js')) && /Exported all /.test(read('js/screens/awards.js')));
    // 7. map: towns and cities find their region; a miss leaves the box usable with a message
    BS.data.meta = Object.assign({}, BS.data.meta, { regions: ['North East', 'North West', 'Yorkshire and the Humber', 'East Midlands', 'West Midlands', 'East of England', 'London', 'South East', 'South West', 'Wales', 'Scotland', 'Northern Ireland'] });
    ok('map search: Glasgow -> Scotland, Leeds -> Yorkshire, Milton Keynes -> South East, Cardiff -> Wales, "north west" -> North West, nonsense -> nothing', BS.placeRegion('Glasgow') === 'Scotland' && BS.placeRegion('leeds') === 'Yorkshire and the Humber' && BS.placeRegion('Milton Keynes') === 'South East' &&
      BS.placeRegion('Cardiff') === 'Wales' && BS.placeRegion('north west') === 'North West' && BS.placeRegion('Glasgow city centre') === 'Scotland' && BS.placeRegion('zzzz') === '');
    ok('map search: a miss says so on the page and gives the box back (focus, text selected), no toast over it', /box\.focus\(\); box\.select\(\); return;/.test(read('js/screens/map.js')) && !/BS\.toast\('No UK region/.test(read('js/screens/map.js')));
    // 8. buyers: relevance puts the profile's area first; the count says it is one kind of all
    BS.data.buyers = [{ id: 'hants', name: 'Hampshire County Council', kind: 'Councils', awards: 90, open_tenders: 3, trades: [['roofing', 20]], regions: [['South East', 90]] },
      { id: 'fife', name: 'Fife Council', kind: 'Councils', awards: 12, open_tenders: 0, trades: [['roofing', 2]], regions: [['Scotland', 12]] }, { id: 'nhs', name: 'NHS Tayside', kind: 'NHS', awards: 4, open_tenders: 0, trades: [], regions: [['Scotland', 4]] }];
    BS.buyerOpen = () => 0; delete store['bs:buyerFilters'];
    const bAll = R['/buyers'].view({ params: {}, query: {} });
    ok('28 Dec: Buyers opens on every kind (a search for "NHS" found none with Councils switched on)', /id="bcount">3 buyers</.test(bAll) && !/data-kind="[A-Za-z]+" aria-pressed="true"/.test(bAll));
    store['bs:buyerFilters'] = JSON.stringify({ kind: 'Councils' });
    const bv = R['/buyers'].view({ params: {}, query: {} });
    ok('buyers by relevance on a Scotland roofing profile: Fife Council before Hampshire County Council', bv.indexOf('Fife Council') > 0 && bv.indexOf('Fife Council') < bv.indexOf('Hampshire County Council'));
    ok('buyers count says it is the councils of all buyers (the 535 vs 1,806 puzzle)', /2 buyers of 3 \(Councils only: tap it again for all kinds\)/.test(bv), (bv.match(/id="bcount">[^<]*/) || [''])[0]);
    // 11. Help and Set reminder say the same thing about emails
    ok('Help and Set reminder agree: no alert or reminder emails; the reminder is kept on this phone and shown on Home', /' Bidly does not send reminder emails' \+ \(BS\.alertsOn\(\) \? '\.' : ' either\.'\)/.test(read('js/screens/pages.js')) && /BS\.NO_ALERTS = 'No alert emails yet/.test(read('js/core.js')) && /Bidly does not send reminder emails or texts yet/.test(read('js/screens/tender.js')) && !/does not send alert emails from the app/.test(read('js/screens/pages.js')));
    // 10. the Privacy Notice's sentences end whole (the reported "...to other dev" is not in the text)
    ok('Privacy: the account-data sentence is whole, and true (28 Dec: whoever runs the database can read it, so not "Only you can read them")', !/Only you can read them/.test(read('js/screens/pages.js')) && /follow you to other devices\. Other members cannot see them\. We look only to help you or to answer a request about your data\./.test(read('js/screens/pages.js')));
    // ── batch C4 ──
    {
      const C4 = 'batch C4: ';
      const row = BS.usedBonus(), card = BS.usedCard(), page = R['/costs/used'].view({ params: {}, query: {} });
      // 1. the slim earlyburd row: small, the eb logo (Bidly's copy), says what it is, links out only
      ok(C4 + 'the slim row shows the eb logo from img/ and says: used equipment, earlyburd\u2019s own results, not UK-specific', /class="usedc tidy slim" id="used-promo"/.test(row) && /<img class="eblogo" src="img\/earlyburd-eb\.png" alt="" width="28" height="28"/.test(row) &&
        /Used equipment from earlyburd\./.test(row) && /earlyburd\u2019s own/.test(row) && /not UK-specific/.test(row) && /may be overseas/.test(row), row);
      ok(C4 + 'the used-equipment page shows the bird-bell mark (img/earlyburd-bird.png, 64 px from a 128 px file); the Costs line shows the eb logo', /<img class="ebbird" src="img\/earlyburd-bird\.png" alt="earlyburd logo" width="64" height="64"/.test(page) && /img\/earlyburd-eb\.png/.test(card));
      const png = f => { const b = fs.readFileSync(path.join(APP, f)); return b.slice(1, 4).toString() === 'PNG' ? [b.readUInt32BE(16), b.readUInt32BE(20), b[25]] : null; };
      ok(C4 + 'the logo files are real PNGs at 2x their shown size, with transparency (eb 56 px for 28, bird-bell 128 px for 64)', JSON.stringify(png('img/earlyburd-eb.png')) === '[56,56,6]' && JSON.stringify(png('img/earlyburd-bird.png')) === '[128,128,6]', JSON.stringify([png('img/earlyburd-eb.png'), png('img/earlyburd-bird.png')]));
      const jsText = allJs().map(f => fs.readFileSync(f, 'utf8')).join('\n');
      ok(C4 + 'earlyburd stays read only: Bidly only links to www.earlyburd.com (app?q=words); no fetch, beacon or request to it, not in connect-src', BS.usedUrl('ladder') === 'https://www.earlyburd.com/app?q=ladder' &&
        !/fetch\([^)]*earlyburd|XMLHttpRequest[^;]*earlyburd|sendBeacon[^;]*earlyburd/.test(jsText) && !/earlyburd/.test(/connect-src[^;]*/.exec(read('index.html'))[0]));
      // 2. the tender search box says it searches tenders
      const fv = R['/find'].view({ params: {}, query: {} });
      ok(C4 + 'Find work: the tender box\u2019s placeholder and label say it searches tenders', /<label class="sr" for="fq">Search tenders<\/label>/.test(fv) && /id="fq"[^>]*placeholder="Search tenders"/.test(fv), (fv.match(/id="fq"[^>]*/) || [''])[0]);
      ok(C4 + 'the Ask sheet box says it searches tenders too; every search box placeholder says what it searches', /placeholder="Search tenders or ask a question"/.test(read('js/ui.js')) &&
        (jsText.match(/type="search"[^>]*placeholder="[^"]*"/g) || []).every(m => /placeholder="(Search |e\.g\.)/.test(m)), (jsText.match(/type="search"[^>]*placeholder="[^"]*"/g) || []).join(' | '));
      // 3. earlyburd is always lower case in everything people can read in the app (code names and addresses are lower case already)
      const wrong = allFiles().filter(f => /\.(js|css|html|json|txt|xml)$/.test(f) && !/[\/\\](tests|data)[\/\\]/.test(f)).map(f => [f.slice(APP.length + 1), (fs.readFileSync(f, 'utf8').match(/early[\s_-]?burd/gi) || []).filter(m => m !== 'earlyburd')]).filter(x => x[1].length);
      ok(C4 + 'earlyburd is spelled in lower case in every app file (no other spelling anywhere)', !wrong.length, JSON.stringify(wrong));
      // 4. CASL: the place on the Privacy Notice (and Terms); no street. Batch I: with the shipped config.json, the postal code V6B 1C5
      const cfgC4 = BS.config; BS.config = JSON.parse(read('config.json'));
      const priv = R['/privacy'].view({ params: {}, query: {} }), terms = R['/terms'].view({ params: {}, query: {} });
      BS.config = cfgC4;
      ok(C4 + 'Privacy and Terms: run by earlyburd Corp, Vancouver, BC V6B 1C5, Canada; no street', /run by earlyburd Corp, Vancouver, BC V6B 1C5, Canada \(\u201cwe\u201d\)/.test(priv) && /run by earlyburd Corp, Vancouver, BC V6B 1C5, Canada\./.test(terms) && !/Street|Avenue/.test(priv + terms));
      ok(C4 + 'Privacy: earlyburd is named as another site that gets only the search words, and its logos are served from bidly.guru', /<b>earlyburd<\/b> \(www\.earlyburd\.com\), another site: a used-equipment search opens earlyburd with only your search words\. The earlyburd logos in Bidly are served from bidly\.guru/.test(priv));
    }
    // ── batch E (20 Dec 2026): consent tick-boxes, the contact address, one address setting, the AI advisor wired in but off ──
    {
      const E = 'batch E: ', cfgE = JSON.parse(read('config.json')), stub = BS.auth, cfgBefore = BS.config;
      BS.config = Object.assign({}, cfgE); global.GOOGLE_G = '';
      page('auth');
      // 1. sign-up: two tick-boxes, never ticked for the visitor; Google and the email form wait for the terms tick
      BS.auth = Object.assign({}, stub, { ready: () => true, signedIn: () => false, rememberPlace() {} });
      const up = R['/signup'].view({ params: {}, query: {} });
      ok(E + 'sign-up shows the terms tick-box (links to Terms and Privacy Notice) and the separate news tick-box, both unticked, before the Google button', /id="ok-terms"/.test(up) && /id="ok-news"/.test(up) && !/checked/.test(up) &&
        /href="#\/terms">Terms<\/a> and the <a class="link y" href="#\/privacy">Privacy Notice/.test(up) && up.indexOf('id="ok-terms"') < up.indexOf('data-google') && up.indexOf('id="ok-news"') < up.indexOf('data-google'), up.slice(0, 300));
      const authSrc = read('js/screens/auth.js');
      ok(E + 'Google sign-up is stopped until the terms box is ticked, with a plain message; the ticks are kept for the account', /gb\.addEventListener\('click', function \(e\) \{\s*if \(!ticked\(el\)\) \{ e\.preventDefault\(\); e\.stopPropagation\(\); return; \}\s*BS\.auth\.holdConsent\(news\(\)\);/.test(authSrc)  && BS.CONSENT_NEED === 'Tick the box to agree to the Terms and Privacy Notice first.');
      // 2. the agreement kept in the account (js/account.js, for real: prefs.consent, synced with prefs)
      delete require.cache[require.resolve(path.join(APP, 'js', 'account.js'))];
      require(path.join(APP, 'js', 'account.js'));
      const A2 = BS.auth;
      const clear = () => { ['bs:session', 'bs:consent_pending'].forEach(k => delete store[k]); store['bs:prefs'] = JSON.stringify(P()); };
      const sess = () => { store['bs:session'] = JSON.stringify({ access_token: 'a', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'u1', email: 'tester@example.test' } }); };
      clear();
      A2.holdConsent(false);
      const held = JSON.parse(store['bs:consent_pending']);
      ok(E + 'ticked before the account exists: kept on this device only (nothing in prefs yet)', held.terms === BS.LEGAL.version && !JSON.parse(store['bs:prefs']).consent && A2.applyConsent() === false && !!store['bs:consent_pending']);
      sess();
      ok(E + 'signed in: the tick is written to prefs.consent (version, time, news no) and the waiting copy removed', A2.applyConsent() === true && !store['bs:consent_pending'] && (c => c.terms === '2026-12-28' && c.at === held.at && c.marketing === false && c.marketing_at === held.at && c.how === 'signup')(JSON.parse(store['bs:prefs']).consent) && A2.consentOk() && !A2.needsConsent());
      BS.savePrefs(BS.prefs());
      ok(E + 'saving the trade, area or size keeps the agreement (BS.prefs() leaves it out; BS.savePrefs puts it back)', !!JSON.parse(store['bs:prefs']).consent && !('consent' in BS.prefs()));
      store['bs:prefs'] = JSON.stringify(Object.assign(JSON.parse(store['bs:prefs']), { consent: Object.assign(A2.consent(), { at: '2026-12-20T08:00:00.000Z', marketing_at: '2026-12-20T08:00:00.000Z' }) }));
      const at0 = A2.consent().at; A2.setMarketing(true);
      ok(E + 'Settings: news emails on, then off; only that choice and its time change', A2.consent().marketing === true && A2.consent().at === at0 && A2.consent().marketing_at !== at0 && (A2.setMarketing(false), A2.consent().marketing === false && A2.consent().at === at0));
      A2.holdConsent(); A2.holdConsent(undefined);
      ok(E + 'the news tick is never yes unless it was ticked (no value means no)', JSON.parse(store['bs:consent_pending']).marketing === false && (A2.holdConsent('yes'), JSON.parse(store['bs:consent_pending']).marketing === false) && (A2.holdConsent(true), JSON.parse(store['bs:consent_pending']).marketing === true));
      delete store['bs:consent_pending'];
      clear(); sess();
      ok(E + 'signed in with no agreement (Google from Sign in, or an older account): asked on first use', A2.needsConsent() === true && A2.consentOk() === false);
      store['bs:consent_pending'] = JSON.stringify({ terms: BS.LEGAL.version, at: new Date(Date.now() - 25 * 3600e3).toISOString(), marketing: true });
      ok(E + 'a tick left waiting for over a day is not used (asked again)', A2.applyConsent() === false && A2.needsConsent() && !store['bs:consent_pending']);
      store['bs:prefs'] = JSON.stringify(Object.assign(P(), { consent: { terms: '2026-12-19', at: '2026-12-19T10:00:00Z', marketing: false } }));
      ok(E + 'an agreement to an older version of the Terms is asked again; example mode is never asked', A2.needsConsent() === true && (BS.ex = true, !A2.needsConsent()) && (BS.ex = false, true));
      A2.recordConsent(true);
      ok(E + 'first-use screen: the tick is kept with the current version, news yes, how "first-use"', (c => c.terms === BS.LEGAL.version && c.marketing === true && c.how === 'first-use' && !!Date.parse(c.at))(A2.consent()) && !A2.needsConsent());
      const consentCode = read('js/account.js').split("// ── the member's agreement")[1].split('A.deleteAccount')[0];
      ok(E + 'news emails stay OFF: the agreement code makes no request at all (it only writes prefs, which sync as before)', !!consentCode && !/call\(|fetch\(|XMLHttpRequest|sendBeacon/.test(consentCode));
      // 3. the first-use gate (app.js) and the /consent screen
      const appSrc = read('js/app.js');
      ok(E + 'app.js asks a signed-in member without an agreement before any screen except the legal pages, Help, Contact, More and Settings', appSrc.indexOf("var CONSENT_FREE = /^\\/(consent|privacy|terms|help|contact|sources|more|settings|welcome|signin|signup|stopalerts)$/;") >= 0 && /BS\.auth\.needsConsent\(\) && !CONSENT_FREE\.test\(loc\.path\)\) \{\s*if \(!BS\.auth\.hasPlace\(\)\) BS\.auth\.rememberPlace\(location\.hash \|\| '#\/'\);[^\n]*\n\s*location\.replace\('#\/consent'\); return;/.test(appSrc), (appSrc.match(/CONSENT_FREE[^\n]*/) || [''])[0]);
      clear(); sess();
      const cv = R['/consent'].view({ params: {}, query: {} });
      ok(E + '#/consent: "Before you start", both tick-boxes unticked, Continue, sign out or delete in Settings, the contact address', /Before you start/.test(cv) && /id="ok-terms"/.test(cv) && /id="ok-news"/.test(cv) && !/checked/.test(cv) && /id="agree"/.test(cv) && /#\/settings/.test(cv) && /info\.earlyburd@gmail\.com/.test(cv));
      store['bs:prefs'] = JSON.stringify(Object.assign(P(), { consent: { terms: '2026-12-19', at: '2026-12-19T10:00:00Z', marketing: false } }));
      ok(E + '#/consent after a change of Terms says they changed and when', /Our Terms have changed/.test(R['/consent'].view({ params: {}, query: {} })) && /28 December 2026/.test(R['/consent'].view({ params: {}, query: {} })));
      // 4. Settings: the agreement, the news tick (its real state), the contact address
      A2.recordConsent(false);
      const sv2 = R['/settings'].view({ params: {}, query: {} });
      ok(E + 'Settings shows when the member agreed, the news tick as it is (off), and info.earlyburd@gmail.com', /You agreed to the <a class="link y" href="#\/terms">Terms<\/a>/.test(sv2) && /id="ok-news"(?![^>]*checked)/.test(sv2) && /mailto:info\.earlyburd@gmail\.com/.test(sv2) && /Bidly sends no news emails yet\. No alert emails yet/.test(sv2) && !/id="alerts"/.test(sv2));
      A2.setMarketing(true);
      ok(E + 'Settings: the news tick shows ticked once the member chose it', /id="ok-news" checked/.test(R['/settings'].view({ params: {}, query: {} })));
      clear(); BS.auth = stub;
      // 4b. alert emails (28 Dec 2026): shipped off; what every page says follows config.json alerts_enabled, both ways
      {
        const AL = 'alert emails: ', sg = { params: {}, query: { from: 'alerts' } }, v = r => R[r].view({ params: {}, query: {} });
        const pagesNow = () => { const inn = [v('/settings'), v('/privacy'), v('/terms'), v('/help')]; const keep = BS.auth; BS.auth = Object.assign({}, stub, { ready: () => true, signedIn: () => false, rememberPlace() {} }); const out = R['/signup'].view(sg); BS.auth = keep; return inn.concat(out); };
        BS.auth = A2; clear(); sess(); A2.recordConsent(false);
        const off = pagesNow(); BS.config = Object.assign({}, BS.config, { alerts_enabled: true }); const on = pagesNow(); BS.config = Object.assign({}, cfgE);
        ok(AL + 'shipped off in config.json', cfgE.alerts_enabled === false);
        ok(AL + 'off: no switch in Settings, and Settings, Privacy, Help and sign-up each say none are sent', !/id="al-on"/.test(off[0]) && /No alert emails yet/.test(off[0]) && /does not send tender alert emails yet/.test(off[1]) && !/alert emails,<\/b>|Gmail/.test(off[1]) && !/Alert emails/.test(off[2]) && /No alert emails yet/.test(off[3]) && /does not send alert emails yet/.test(off[4]));
        ok(AL + 'on: nothing still says they are not sent', !on.some(h => /No alert emails yet|does not send (tender )?alert emails yet|does not send reminder emails either/.test(h)));
        ok(AL + 'on: Settings has the switch, never ticked before the account is read, daily or weekly, what is sent, to whom, who sends it and from where', /id="al-on" disabled>/.test(on[0]) && /data-f="daily" aria-pressed="false" disabled/.test(on[0]) && /data-f="weekly"/.test(on[0]) && /Sent to tester@example\.test by earlyburd Corp, Vancouver, BC V6B 1C5, Canada/.test(on[0]) && /At most one a day, and none when nothing is new/.test(on[0]));
        ok(AL + 'on: the Privacy Notice says what is kept, on what ground, how long, that Google sends it, and the one-tap stop link', /<b>Your alert emails,<\/b> if you switch them on/.test(on[1]) && /your consent, which you can take back at any time/.test(on[1]) && /deleted after 180 days/.test(on[1]) && /sent from our Gmail account through a script we run at Google/.test(on[1]) && /stops them in one tap, without signing in/.test(on[1]));
        ok(AL + 'on: Terms say part of Free, only while switched on, not to be relied on for a deadline; Help and sign-up say where the switch is', /Alert emails are part of Free/.test(on[2]) && /do not rely on them for a deadline/.test(on[2]) && /More > Settings|More &gt; Settings/.test(on[3]) && /switch on alert emails in More &gt; Settings/.test(on[4]));
        BS.config = Object.assign({}, cfgE, { alerts_enabled: true }); const p0 = store['bs:prefs']; store['bs:prefs'] = JSON.stringify(Object.assign(JSON.parse(p0), { trades: [] }));
        ok(AL + 'with no trade picked Settings says no email is sent until one is', /Pick your trade first:<\/b> no email is sent until you have/.test(v('/settings')));
        store['bs:prefs'] = p0; BS.config = Object.assign({}, cfgE);
        const calls = [], realFetch = global.fetch; global.fetch = (u, o) => { calls.push([String(u), o]); return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve('true') }); };
        const code = 'ab'.repeat(32); clear(); A2.stopAlerts(code); global.fetch = realFetch;
        ok(AL + 'the stop link works signed out: one call to stop_alerts with the code and the public key, no session', calls.length === 1 && /\/rest\/v1\/rpc\/stop_alerts$/.test(calls[0][0]) && calls[0][1].body === JSON.stringify({ p_code: code }) && !!calls[0][1].headers.apikey && !calls[0][1].headers.Authorization, JSON.stringify(calls).slice(0, 300));
        clear(); BS.auth = stub;
      }
      // 5. the contact address on Privacy, Terms, Help, Contact and Settings; it is written only in config.json
      const pv = R['/privacy'].view({ params: {}, query: {} }), tv = R['/terms'].view({ params: {}, query: {} }), hv = R['/help'].view({ params: {}, query: {} }), ctv = R['/contact'].view({ params: {}, query: {} });
      const shown = v => /<a class="link y" href="mailto:info\.earlyburd@gmail\.com">info\.earlyburd@gmail\.com<\/a>/.test(v);
      ok(E + 'info.earlyburd@gmail.com is shown in full on Privacy, Terms, Help and Contact', cfgE.contact === 'info.earlyburd@gmail.com' && shown(pv) && shown(tv) && shown(hv) && shown(ctv) && /id="helpmail"/.test(hv) && /id="contactmail"/.test(ctv));
      ok(E + 'the contact address is in config.json only (no copy of it in the code), lower case', !/info\.earlyburd@/.test(allJs().map(f => fs.readFileSync(f, 'utf8')).join('\n')) && cfgE.contact === cfgE.contact.toLowerCase());
      ok(E + 'Privacy and Terms say "Last updated 28 December 2026" (= BS.LEGAL, the version members agree to) and describe the tick-boxes and what is kept', /Last updated 28 December 2026\./.test(pv) && /Last updated 28 December 2026\./.test(tv) && BS.LEGAL.version === '2026-12-28' &&
        /<b>Your agreement:<\/b> when you tick the box/.test(pv) && /whether you also ticked the separate box for news emails/.test(pv) && /To make an account you tick a box to agree to these terms and the Privacy Notice/.test(tv));
      // 6. the address is ONE setting: config.json "address"
      const place = 'earlyburd Corp, Vancouver, BC V6B 1C5, Canada';   // batch I: the postal code Shane gave
      ok(E + 'the place shown on Privacy, Terms, Help and Contact is config.json address ("Vancouver, BC V6B 1C5, Canada"), with no other postal code', cfgE.address === 'Vancouver, BC V6B 1C5, Canada' && [pv, tv, hv, ctv].every(v => v.indexOf(place) >= 0) && (pv + tv + hv + ctv).match(/[A-Z]\d[A-Z] ?\d[A-Z]\d/g).every(p => p === 'V6B 1C5'));
      BS.config.address = 'Vancouver, BC V6B 1A1, Canada';
      const moved = ['/privacy', '/terms', '/help', '/contact'].map(r => R[r].view({ params: {}, query: {} }));
      ok(E + 'changing only config.json address changes every page that shows it (postal code test value)', moved.every(v => v.indexOf('earlyburd Corp, Vancouver, BC V6B 1A1, Canada') >= 0 && v.indexOf(place) < 0));
      BS.config.address = cfgE.address;
      ok(E + 'no other place in the app code writes the town (only core.js\u2019s fallback)', allJs().filter(f => /Vancouver/.test(fs.readFileSync(f, 'utf8'))).map(f => path.relative(APP, f)).join() === path.join('js', 'core.js'));
      // ── batch I (20 Dec 2026): the postal address, from the one setting (config.json "address"); no street ──
      {
        const I = 'batch I: ', LINE = 'earlyburd Corp, Vancouver, BC V6B 1C5, Canada';
        ok(I + 'config.json address is "Vancouver, BC V6B 1C5, Canada" and the operator line reads "' + LINE + '"', cfgE.address === 'Vancouver, BC V6B 1C5, Canada' && BS.operatorLine() === LINE, BS.operatorLine());
        const views = { Privacy: R['/privacy'].view({ params: {}, query: {} }), Terms: R['/terms'].view({ params: {}, query: {} }), Help: R['/help'].view({ params: {}, query: {} }), Contact: R['/contact'].view({ params: {}, query: {} }) };
        const missing = Object.keys(views).filter(k => views[k].indexOf(LINE) < 0);
        ok(I + 'Privacy, Terms, Help and Contact each show "' + LINE + '"', !missing.length, missing.join());
        ok(I + 'Privacy and Terms: "run by ' + LINE + '"; Contact\u2019s place line is exactly it; Help ends its contact line with it', views.Privacy.indexOf('run by ' + LINE + ' (\u201cwe\u201d)') >= 0 && views.Terms.indexOf('run by ' + LINE + '.') >= 0 &&
          views.Contact.indexOf('<p class="small" id="contactplace">' + LINE + '</p>') >= 0 && /id="helpmail">[^<]*<a [^>]*>[^<]*<\/a>\. earlyburd Corp, Vancouver, BC V6B 1C5, Canada\.<\/p>/.test(views.Help));
        const all = Object.values(views).join('\n'), codes = all.match(/[A-Za-z]\d[A-Za-z] ?\d[A-Za-z]\d/g) || [];
        ok(I + 'no street and no other postal code on those pages (the only one is V6B 1C5)', codes.length >= 4 && codes.every(p => p === 'V6B 1C5') && !/\d+\s+\w+\s+(Street|St|Avenue|Ave|Road|Rd|Way|Drive|Blvd)\b|Suite|P\.?O\.? Box/i.test(all), codes.join());
        const writes = allFiles().filter(f => /\.(js|css|html|txt|xml)$/.test(f) && !/[\/\\](tests|data)[\/\\]/.test(f) && /V6B|1C5/.test(fs.readFileSync(f, 'utf8'))).map(f => path.relative(APP, f));
        ok(I + 'the postal code is written only in config.json (no copy in any page, script or style)', !writes.length, writes.join());
      }
      // 7. the AI advisor: wired in, switched off
      const html = read('index.html');
      ok(E + 'config.json: ai_enabled false, ai_advisor_url is the ask function (https), no gateway, no list of accounts', cfgE.ai_enabled === false && cfgE.ai_advisor_url === 'https://yshqpizlwajqiwuozdcd.supabase.co/functions/v1/ask' && cfgE.ai_gateway_url === '' && !('ai_allowlist' in cfgE));
      ok(E + 'CSP connect-src already allows the advisor\u2019s host (the account service host), nothing new', html.indexOf("connect-src 'self' " + new (require('url').URL)(cfgE.ai_advisor_url).origin + ';') >= 0);
      ok(E + 'js/advisor.js is loaded after nudge/market.js and before ui.js, and is byte-identical to the edge function\u2019s shared copy', html.indexOf('js/nudge/market.js') < html.indexOf('js/advisor.js') && html.indexOf('js/advisor.js') < html.indexOf('js/ui.js') &&
        fs.readFileSync(path.join(APP, 'js', 'advisor.js')).equals(fs.readFileSync(path.join(APP, '..', 'supabase', 'functions', '_shared', 'advisor.js'))));
      require(path.join(APP, 'js', 'advisor.js'));
      page('brief');
      const FXA = path.join(APP, 'tests', 'advisor', 'fixtures'), uhiCard = JSON.parse(fs.readFileSync(path.join(FXA, 'cards', 'uhi-framework.json'), 'utf8')), uhiT = JSON.parse(fs.readFileSync(path.join(FXA, 'tenders.json'), 'utf8'))['uhi-framework'];
      const good = JSON.parse(fs.readFileSync(path.join(FXA, 'answers', 'cases.json'), 'utf8')).good['uhi-framework'];
      const AIm = BS.ai; let waited = 0;
      AIm.configure(cfgE); signed = true; BS.auth = Object.assign({}, stub, { signedIn: () => true, session: () => ({ user: { email: 'tester@example.test' } }), token: () => Promise.resolve('tok') });
      let f1 = fetches, got = await BS.aiRead(uhiT, uhiCard, () => waited++);
      ok(E + 'ai_enabled false (as shipped): Our read gets nothing new, no "Checking…", nothing is sent', got === null && fetches === f1 && waited === 0 && AIm.advisorOn() === false && AIm.advisorUrl() === '');
      ok(E + 'ai_enabled false: Privacy and Help say nothing about AI writing Our read', !/written by an AI/.test(R['/privacy'].view({ params: {}, query: {} })) && !/\u201cOur read\u201d written by AI/.test(R['/help'].view({ params: {}, query: {} })));
      AIm.configure(Object.assign({}, cfgE, { ai_enabled: true })); nobody = true;
      f1 = fetches; got = await BS.aiRead(uhiT, uhiCard, () => waited++); nobody = false;
      ok(E + 'switched on but the account is not on the allowlist: nothing is sent, nothing new drawn', got === null && fetches === f1 && waited === 0);
      AIm.configure(Object.assign({}, cfgE, { ai_enabled: true, ai_advisor_url: 'http://plain.example.test/ask' }));
      ok(E + 'an advisor address that is not https is ignored (off)', AIm.advisorOn() === false);
      AIm.configure(Object.assign({}, cfgE, { ai_enabled: true }));
      ok(E + 'switched on: Privacy and Help say Our read may be written by AI for test accounts, and exactly what is sent', /may be written by an AI/.test(R['/privacy'].view({ params: {}, query: {} })) && /the Suggested bid card and the tender\u2019s published fields, plus the account\u2019s email address/.test(R['/help'].view({ params: {}, query: {} })));
      const seen = []; gateway = (url, o) => { seen.push({ url, o }); return Promise.resolve({ status: 200, text: () => Promise.resolve(JSON.stringify({ ok: true, id: 'h1', status: 'done', format: 'json', json: good })) }); };
      f1 = fetches; got = await BS.aiRead(uhiT, uhiCard, () => waited++);
      const sentBody = seen[0] && JSON.parse(seen[0].o.body);
      ok(E + 'on and allowlisted: one call to ai_advisor_url with the bearer token, the card and the tender\u2019s published fields only (no profile, no email)', seen.length === 1 && seen[0].url === cfgE.ai_advisor_url && seen[0].o.headers.Authorization === 'Bearer tok' && !!sentBody.card && !!sentBody.tender &&
        !/tester@example\.test|"prefs"|"saved"/.test(seen[0].o.body) && Object.keys(sentBody.tender).every(k => AIm.TENDER_FIELDS.indexOf(k) >= 0) && waited === 1, seen[0] && seen[0].o.body.slice(0, 200));
      ok(E + 'the AI\u2019s Our read on the UHI framework card shows the one verdict (batch M: Maybe while it is open), labelled as written by AI and checked by code', !!got && got.verdict === BS.ui.verdict(uhiT).v && new RegExp('id="ourtag">' + BS.ui.verdict(uhiT).label + '<').test(got.html) && (BS.isOpen(uhiT) ? got.verdict === 'maybe' : got.verdict === 'no-go') && /Written by AI from Bidly\u2019s figures and checked by code/.test(got.html), got && got.html.slice(0, 300));
      ok(E + 'batch M: the AI never changes the verdict: Our read shows the one verdict (N.verdict) whatever the AI says', !!got && got.verdict === BS.ui.verdict(uhiT).v && typeof BS.aiReadVerdict === 'undefined');
      ok(E + 'the AI text is escaped and a cite with a non-https address is not a link', (h => !/<script>/.test(h) && /&lt;script&gt;/.test(h) && !/href="javascript/.test(h))(BS.aiReadHtml({ headline: '<script>x</script>', reasons: [{ text: 'a', cites: [{ title: 't', url: 'javascript:alert(1)' }] }], check: [], change: [] }, 'maybe')));
      gateway = () => Promise.resolve({ status: 503, text: () => Promise.resolve('{"ok":false,"code":"lane_off"}') });
      got = await BS.aiRead(uhiT, uhiCard, () => {});
      ok(E + 'a 503 from the edge function: nothing new (the rules Our read stays as it is)', got === null);
      gateway = null; AIm.configure(JSON.parse(read('config.json'))); BS.auth = stub; BS.config = cfgBefore; signed = false;
      ok(E + 'brief.js keeps the C3 Our read when nothing comes back, and only replaces it with a checked AI answer', /if \(got\) box\.innerHTML = .*got\.html; else \{ var w = box\.querySelector\('#aiwait'\); if \(w\) w\.remove\(\); \}/.test(read('js/screens/brief.js')) && /res\.source !== 'ai'/.test(read('js/screens/brief.js')));
    }
    global.setTimeout = realST; global.clearTimeout = realCT; delete BS.data.awards; BS.data.tenders = [];
  }

  // ── batch F (20 Dec 2026): what Shane's phone check found ──
  {
    const F = 'batch F: ', read = f => fs.readFileSync(path.join(APP, f), 'utf8');
    const ov = read('js/screens/overview.js'), fs_ = ov.slice(ov.indexOf('function suggestTile'), ov.indexOf('/* Three tenders'));
    ok(F + 'Home\u2019s verdict tile (was Suggested bids) is drawn with the page: no scroll, no wait, no "Loading" (batch M: bid-cards.json is in Home\u2019s needs)', !/whenSeen|BS\.need|ovwait|Loading/.test(fs_) && /BS\.data\['bid-cards'\]/.test(fs_));
    ok(F + 'a data file that has not come in is given up on, so a tile says it could not load', /AbortController/.test(read('js/data.js')) && /45000/.test(read('js/data.js')));
    ok(F + 'the Where the data comes from page is titled so', /page\('\/sources', 'Where the data comes from'/.test(read('js/screens/pages.js')));
    ok(F + 'an address that is not a screen opens a not-found screen, not Home', /NOT_FOUND/.test(read('js/app.js')) && !/if \(!hit\) \{ BS\.go\('\/'\)/.test(read('js/app.js')) && /not-found/.test(read('404.html')));
    // batch O: when the record starts to be full is counted from the awards, not assumed to be January 2025
    const hist = [{ date: '1996-06-01' }, { date: '2018-02-01' }]; { let y = +BS.today().slice(0, 4), m = +BS.today().slice(5, 7); for (let i = 0; i < 20; i++) { m--; if (!m) { m = 12; y--; } for (let j = 0; j < 5; j++) hist.push({ date: y + '-' + String(m).padStart(2, '0') + '-10' }); } }
    const h = BS.historyNote(hist);
    ok(F + 'the awards page says the real history: back to 1996, 2 while the record is thin, 100 since, 5 in each whole month, and that prices compare from 2025', /back to 1996/.test(h) && /\(2 awards in all that time\)/.test(h) && /Since then it holds 100 awards, 5 in each whole month/.test(h) && /from 2025 on only/.test(h) && BS.DENSE_FROM === '2025-01-01', h);
    const card = { fields: ['id', 'title', 'buyer', 'winner', 'value', 'estimate', 'date', 'url', 'tag'], evidence: { used: [['1', 'a', 'b', 'Acme Ltd', 100000, null, '2026-01-01', 'u', ''], ['2', 'a', 'b', 'Acme Ltd', 50000, null, '2026-01-02', 'u', ''], ['3', 'a', 'b', 'Beta Ltd', 70000, null, '2026-01-03', 'u', ''], ['4', 'a', 'b', '', 9, null, '2026-01-03', 'u', '']], used_n: 4 } };
    const ch = BS.ui.competitors(card);
    ok(F + 'the suggester names the competitors: top winners among the similar awards, most wins first, and says losing bidders are never published', /Acme Ltd<\/b>: 2 wins of the 4 similar awards/.test(ch) && ch.indexOf('Acme Ltd') < ch.indexOf('Beta Ltd') && /never the other bidders/.test(ch) && BS.ui.competitors({ fields: card.fields, evidence: { used: [], used_n: 0 } }) === '');
    ok(F + 'the bid cards compare only with awards from 2025 on (tools/bid_cards.py DENSE_FROM)', /DENSE_FROM = "2025-01-01"/.test(fs.readFileSync(path.join(__dirname, '..', '..', 'tools', 'bid_cards.py'), 'utf8')));
  }

  // ── batch G (20 Dec 2026): Suggested bids at once, the "£133" winner totals, one count for Home and Find work, the
  //    award files instead of one 31 MB awards.json, Find work's My trades / My area turning off ──
  {
    const G = 'batch G: ', read = f => fs.readFileSync(path.join(APP, f), 'utf8'), os = require('os'), cp = require('child_process');
    const EXP = path.join(APP, '..', 'tools', 'export_data.py'), forget = n => (BS.forget ? BS.forget(n) : delete BS.data[n]);
    const R = {}; BS.route = (p, d) => { R[p] = d; };
    const fresh = f => { const m = path.join(APP, 'js', 'screens', f + '.js'); delete require.cache[require.resolve(m)]; require(m); };
    ['overview', 'find', 'awards'].forEach(fresh);
    const realAuth = BS.auth, realNeed = BS.need;
    let signed = true; BS.auth = Object.assign({}, realAuth || {}, { ready: () => true, signedIn: () => signed, email: () => 'tester@example.test', needsConsent: () => false });
    const prefsBefore = store['bs:prefs']; store['bs:prefs'] = JSON.stringify(P());

    // 1. Suggested bids: the scripts download together (defer), the two data files every screen needs are fetched while
    //    they load, and the tile's own file is asked for beside the tenders and used at once (10 s on a phone before)
    const html = read('index.html'), scripts = html.match(/<script[^>]*>/g) || [];
    ok(G + 'every script in index.html is deferred (fetched together, run in order), none async', scripts.length > 20 && scripts.every(t => /^<script defer src="js\/[^"]+\?v=[^"]+"><\/script>|^<script defer src=/.test(t)) && !/\basync\b/.test(scripts.join('')), scripts.filter(t => !/ defer /.test(t)).join());
    ok(G + 'index.html preloads data/meta.json, data/tenders.json and (batch M) data/bid-cards.json as fetch (same origin, connect-src self)', /<link rel="preload" href="data\/meta\.json" as="fetch" crossorigin>/.test(html) && /<link rel="preload" href="data\/tenders\.json" as="fetch" crossorigin>/.test(html) && /<link rel="preload" href="data\/bid-cards\.json" as="fetch" crossorigin>/.test(html) && html.indexOf('data/bid-cards.json') < html.indexOf('<body>'));
    ok(G + 'batch M: Home, Find work, the notice, the brief, My bids and Nudge need bid-cards.json before they are drawn (every verdict on the first paint); no screen has early files any more', ['overview', 'find', 'tender', 'brief', 'bids', 'chat'].every(f => /BS\.route\('[^']+', \{[^}]*needs: \['bid-cards'\]/.test(read('js/screens/' + f + '.js'))) && !/def\.early/.test(read('js/app.js')) && !Object.keys(R).some(k => R[k].early));

    // 2. "Who wins this kind of work": a framework's ceiling is never added into a winner's "in all"
    // batch M: the awards behind a card are single jobs only (frameworks too: tools/bid_cards.py), so "in all" adds what jobs paid
    const card = { fields: ['id', 'title', 'buyer', 'winner', 'value', 'estimate', 'date', 'url', 'tag'], evidence: { used: [
      ['2', 'Roof and Render', 'East Renfrewshire Council', 'Ailsa Building Contractors Ltd', 100000, null, '2025-10-19', 'u', 'single job'],
      ['3', 'Re-roofing', 'A Council', 'Ailsa Building Contractors Ltd', 250000, null, '2025-11-01', 'u', 'single job'],
      ['4', 'Out of Hours', 'Dalmuir Park Housing Association', 'Caledonian Maintenance Services Ltd', null, null, '2026-05-21', 'u', 'single job']], used_n: 3 } };
    const comp = BS.ui.competitors(card);
    ok(G + 'who wins adds up what single jobs paid; a win with no value is counted, with nothing added; no ceiling wording is left', /Ailsa Building Contractors Ltd<\/b>: 2 wins of the 3 similar awards, £350k in all/.test(comp) &&
      /Caledonian Maintenance Services Ltd<\/b>: 1 win of the 3 similar awards<\/li>/.test(comp) && !/ceiling/.test(comp), comp);

    // 3. Home and Find work count the same open tenders: N.mine, one function (8 and 17 before for Roofing, Scotland, £50k to £250k)
    const tl = [T({ id: 'g1', title: 'In size' }), T({ id: 'g2', title: 'Too big', value: 1000000 }), T({ id: 'g3', title: 'No value', value: null }), T({ id: 'g4', title: 'London', regions: ['London'] }),
      T({ id: 'g5', title: 'Electrics', trades: ['electrical'] }), T({ id: 'g6', title: 'Call-off', method: 'Call-off from a framework agreement' }), T({ id: 'g7', title: 'UK-wide roof', regions: ['UK-wide'], value: 60000 })];
    BS.data.tenders = BS.dedupe(tl); BS.data.latestPublished = BS.today();
    const cnt = v => +(/id="count" role="status">(\d+) open tender/.exec(v) || [])[1];
    const findOn = R['/find'].view({ params: {}, query: {}, path: '/find' }), b = N.briefing(tl, P(), {}), homeN = +(/(\d+) open tenders? fits? your trade and area/.exec(b.lines[0]) || [])[1];
    // batch M: g7 names no region, so it is no longer in a Scotland area (it was counted in every region)
    ok(G + 'Home\u2019s briefing and Find work (My trades and My area on) give the same number for the same profile', homeN === 4 && cnt(findOn) === 4 && /4 open tenders in your trades and in your area/.test(findOn), b.lines[0] + ' / Find ' + cnt(findOn));
    ok(G + 'Home says how many of them fit the job size and the procedure, in words', / 2 of them are within your job size and not limited to firms already chosen \(a framework or an invitation\)\.$/.test(b.lines[0]), b.lines[0]);
    ok(G + 'Home\u2019s pick and Look at first come from those that fit (batch M: whose verdict is not Skip); "See all N matches" is Find work\u2019s N', b.pick && ['g1', 'g3'].indexOf(b.pick.t.id) >= 0 && (b.fits || []).length === 2 && b.fits.every(x => x.c.state !== 'no' && x.v.v !== 'no-go') && b.matches.length === 4 &&
      /See all 4 matches/.test(R['/'].view({ params: {}, query: {}, path: '/' })), b.pick && b.pick.t.id);
    ok(G + 'both screens count with N.mine (fit.js); Find applies My trades / My area through it', /N\.mine\(N\.filter\(all\(\), f, p\), p, \{ trades: useT, areas: useA \}\)/.test(read('js/screens/find.js')) && /N\.rank\(N\.mine\(open, p\), p\)/.test(read('js/nudge/fit.js')));
    const mineOf = use => N.mine ? N.mine(tl, P(), use).length : -1;   // -1: no N.mine (older code)
    [[{ t: '0' }, { trades: false, areas: true }], [{ a: '0' }, { trades: true, areas: false }], [{ t: '0', a: '0' }, { trades: false, areas: false }]].forEach(([q, use]) => {
      const v = R['/find'].view({ params: {}, query: q, path: '/find' });
      ok(G + 'Find work with ' + JSON.stringify(q) + ' counts N.mine with ' + JSON.stringify(use) + ' (' + mineOf(use) + ')', cnt(v) === mineOf(use), cnt(v) + ' vs ' + mineOf(use));
    });

    // 5. My trades / My area: off is off (aria-pressed false, the count widens) and the chip's link turns it on again
    {
      const off = R['/find'].view({ params: {}, query: { t: '0', a: '1', s: '0' }, path: '/find' });
      const chipOf = (v, name) => (new RegExp('<a class="schip[^"]*" role="button" aria-pressed="(true|false)" href="([^"]+)">' + name)).exec(v) || [];
      ok(G + 'My trades off: aria-pressed false, its link turns it on (t=1), My area still on with a link that turns it off (a=0)', chipOf(off, 'My trades')[1] === 'false' && /[?&]t=1/.test(chipOf(off, 'My trades')[2]) && chipOf(off, 'My area')[1] === 'true' && /[?&]a=0/.test(chipOf(off, 'My area')[2]), chipOf(off, 'My trades').join() + ' ' + chipOf(off, 'My area').join());
      const on = R['/find'].view({ params: {}, query: {}, path: '/find' });
      ok(G + 'both on by default for a profile with trades and an area; each chip\u2019s link turns only itself off', chipOf(on, 'My trades')[1] === 'true' && /t=0&a=1/.test(chipOf(on, 'My trades')[2]) && chipOf(on, 'My area')[1] === 'true' && /t=1&a=0/.test(chipOf(on, 'My area')[2]));
    }

    // 4. the award files: what the export writes, the app reads back the same; Home never loads them
    if (fs.existsSync(EXP)) {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bidly-g-'));
      const sl = JSON.parse(fs.readFileSync(path.join(APP, '..', 'tools', 'test_data', 'bid-cards-real-slice.json'), 'utf8')).awards.sort((x, y) => (y.date || '').localeCompare(x.date || ''))
        .map((a, i) => Object.assign({}, a, { buyer_id: 'b-' + i, supplier_ids: a.suppliers.map((s, j) => 's-' + i + '-' + j), method: '', description: '', source_name: '' }));   // as the export writes them
      sl[0] = Object.assign({}, sl[0], { title: 'Office refurbishment', description: 'Refurbishment of the office in Tokyo.', value: null, counted: false, value_published: 62.5 });   // as the export writes a value under £1,000
      fs.writeFileSync(path.join(tmp, 'awards.json'), JSON.stringify(sl));
      const r = cp.spawnSync('python3', ['-I', EXP, '--awards', tmp], { encoding: 'utf8' });
      ok(G + 'export_data.py --awards writes data/awards/ (index, list files, 64 text files)', r.status === 0 && fs.existsSync(path.join(tmp, 'awards', 'index.json')) && fs.readdirSync(path.join(tmp, 'awards', 'text')).length === 64, r.stderr);
      if (r.status === 0) try {
        const served = {}; const walk = d => fs.readdirSync(d, { withFileTypes: true }).forEach(e => { const p2 = path.join(d, e.name); if (e.isDirectory()) walk(p2); else served['data/' + path.relative(tmp, p2).split(path.sep).join('/')] = JSON.parse(fs.readFileSync(p2, 'utf8')); });
        walk(path.join(tmp, 'awards'));
        const asked = []; gateway = url => { asked.push(url); return url in served ? Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(JSON.parse(JSON.stringify(served[url]))) }) : Promise.reject(new Error('no network: ' + url)); };
        forget('awards'); Object.keys(BS.data).filter(k => /^awards\//.test(k)).forEach(forget);
        const recent = (await BS.load('awards').catch(() => [])).slice(), left = BS.olderCount();
        ok(G + '28 Dec: the first load is the awards from 2025 on, without the older file; how many are left is known', !asked.some(u => /older/.test(u)) && recent.length > 0 && recent.every(a => a.date >= '2025-01-01') && left === served['data/awards/older.json'].rows.length, recent.length + ' ' + left);
        const aw = await BS.load('awards-whole').catch(() => []);
        ok(G + '28 Dec: the whole record is the same list, newest first, and nothing is left', aw === BS.data.awards && BS.olderCount() === 0 && aw.every((a, i) => !i || a.date <= aw[i - 1].date) && asked.length === new Set(asked).size, asked.join());
        const listed = ['id', 'title', 'buyer', 'buyer_id', 'regions', 'trades', 'value', 'counted', 'framework', 'date', 'suppliers', 'supplier_ids', 'url'];
        const want = sl.filter(a => !BS.futureAward(a)), byId = {}; aw.forEach(a => { byId[a.id] = a; });
        const same = want.every(a => listed.every(k => JSON.stringify(k === 'regions' && byId[a.id] && byId[a.id].noticeRegions ? byId[a.id].noticeRegions : byId[a.id] && byId[a.id][k]) === JSON.stringify(a[k])) && (a.currency || '') === (byId[a.id].currency || ''));
        ok(G + 'the app reads the list files back as awards.json had every listed field (' + want.length + ' real awards)', aw.length === want.length && same && asked.every(u => /^data\/awards\/(index|\d{4}|older)\.json$/.test(u)) && !asked.some(u => /awards\.json$/.test(u)), asked.join());
        const tokyo = byId[sl[0].id];
        const direct = BS.markAbroad(JSON.parse(JSON.stringify(sl[0])));
        ok(G + 'work abroad is still marked, from the place the export found with the app\u2019s own rule (the description is not in the list files)', tokyo && tokyo.overseas === 'Japan' && tokyo.overseasWhy === 'Tokyo' && tokyo.regions[0] === BS.OUTSIDE && !('description' in tokyo) &&
          direct.overseas === tokyo.overseas && direct.overseasWhy === tokyo.overseasWhy && JSON.stringify(direct.regions) === JSON.stringify(tokyo.regions), tokyo && tokyo.overseas);
        ok(G + 'BS.textFile is the export\u2019s text_file (FNV-1a of the id, 64 files)', ['fts:075320-2025', 'fts:ocds-h6vhtk-05edb7:048326-2026-2', 'pcs:ocds-r6ebe6-0000769690:CHG06/24-02-1', 'x\u00e9\u20ac\ud83d\ude00'].map(BS.textFile).join() === 'awards/text/60,awards/text/43,awards/text/42,awards/text/42');
        asked.length = 0;
        await BS.awardText([tokyo]);
        ok(G + 'an award\u2019s text (description, procedure, the too-small published value) comes from its one text file', asked.length === 1 && asked[0] === 'data/' + BS.textFile(tokyo.id) + '.json' && tokyo.description === 'Refurbishment of the office in Tokyo.' && tokyo.value_published === 62.5 && tokyo.textIn, asked.join());
        const dv = R['/award/:id'].view({ params: { id: tokyo.id }, query: {} });
        ok(G + 'the award page says a value too small to be a contract total is left out of every figure', /id="avalnote"[^>]*>The notice gives £62\.50, too small to be what the contract is worth/.test(dv) && /id="adesc"[^>]*>Refurbishment of the office in Tokyo\./.test(dv), dv.slice(dv.indexOf('Award value'), dv.indexOf('Award value') + 300));
        const other = aw.find(a => !a.textIn && a.id !== tokyo.id), realText = BS.awardText, wanted = [];
        BS.awardText = list => { wanted.push(list.map(a => a.id).join()); return new Promise(() => {}); };
        R['/award/:id'].mount({ querySelector: () => null }, { params: { id: other.id }, query: {} });
        BS.awardText = realText;
        ok(G + 'opening an award whose text is not in yet asks for that award\u2019s text (its page says Loading until then)', wanted.join('|') === other.id && /id="aproc">Loading/.test(R['/award/:id'].view({ params: { id: other.id }, query: {} })), wanted.join('|'));
        gateway = null; forget('awards');
      } catch (e) { gateway = null; ok(G + 'the award file checks ran to the end', false, e.message); }
      fs.rmSync(tmp, { recursive: true, force: true });
    }
    ok(G + 'Home and the splash load neither awards.json nor the award files; data.js names no awards.json', !/'awards'\]|awards\.json|data\/awards\//.test(read('js/screens/overview.js').replace(/\/\*[\s\S]*?\*\//g, '') + read('js/screens/splash.js').replace(/\/\*[\s\S]*?\*\//g, '')) &&
      !/fetchJson\('data\/awards\.json/.test(read('js/data.js')) && /fetchJson\('data\/awards\/index\.json'\)/.test(read('js/data.js')));
    ok(G + 'tools/assemble.py needs data/awards/index.json and refuses the old data/awards.json', /"data\/awards\/index\.json"/.test(fs.readFileSync(path.join(APP, '..', 'tools', 'assemble.py'), 'utf8')) && /data\/awards\.json is the old full award file/.test(fs.readFileSync(path.join(APP, '..', 'tools', 'assemble.py'), 'utf8')));

    BS.auth = realAuth; if (prefsBefore == null) delete store['bs:prefs']; else store['bs:prefs'] = prefsBefore; BS.data.tenders = [];
  }

  // ── batch J (20 Dec 2026): two plans, Free and Pro (Shane, 8:29 PM: Pro CAD 12.99 a month, no trial). The price, Free's
  //    limits and whether Pro is on sale are config.json settings; the plan is the member's own row (bidly_my_billing);
  //    Upgrade calls create-checkout only while payments is on; gating is in the browser (soft) ──
  {
    const J = 'batch J: ', read = f => fs.readFileSync(path.join(APP, f), 'utf8'), cfg = JSON.parse(read('config.json'));
    const R = {}; BS.route = (p, d) => { R[p] = d; };
    const fresh = f => { const m = path.join(APP, 'js', f + '.js'); delete require.cache[require.resolve(m)]; require(m); };
    const realAuth = BS.auth, realCfg = BS.config, realLock = BS.ui.lock, realToast = BS.toast, realRedraw = BS.redraw, prefsBefore = store['bs:prefs'];
    BS.config = JSON.parse(JSON.stringify(cfg));
    fresh('billing'); fresh('account');
    const B = BS.billing, A = BS.auth;
    ['plan', 'pages', 'awards', 'buyers', 'brief', 'costs', 'more'].forEach(f => fresh('screens/' + f));
    let signed = true, locked = [], toasts = [], redraws = 0;
    const SESSION = { access_token: 'tok-j', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'u-j', email: 'tester@example.test' } };
    const signIn = () => { store['bs:session'] = JSON.stringify(SESSION); signed = true; };
    const signOut = () => { delete store['bs:session']; signed = false; };
    const realSignedIn = A.signedIn; A.signedIn = () => signed && realSignedIn(); A.needsConsent = () => false;
    BS.ui.lock = why => locked.push(why); BS.toast = t => toasts.push(t); BS.redraw = () => redraws++;
    const plan = (s, uid) => { store['bs:plan'] = JSON.stringify({ uid: uid || 'u-j', at: Date.now(), s: Object.assign({ plan_key: null, status: 'none', entitled: false, current_period_end: null, cancel_at_period_end: false, has_customer: false }, s || {}) }); };
    const asFree = () => plan(), asPro = () => plan({ plan_key: 'pro', status: 'active', entitled: true, current_period_end: '2027-01-20T00:00:00Z', has_customer: true });
    const view = (p, q) => R[p].view({ params: {}, query: q || {} });
    try {
      // 1. the settings
      ok(J + 'config.json: payments off, pro_price { 12.99, CAD, month }, free_limits { 12 months of awards, and bid_suggestions_per_month 3, which batch M reads nowhere: it goes with the next change to config.json }; AI still off', cfg.payments === 'off' && JSON.stringify(cfg.pro_price) === '{"amount":12.99,"currency":"CAD","interval":"month"}' &&
        JSON.stringify(cfg.free_limits) === '{"award_history_months":12,"bid_suggestions_per_month":3}' && cfg.ai_enabled === false, JSON.stringify([cfg.payments, cfg.pro_price, cfg.free_limits]));
      const shipped = allFiles().filter(f => /\.(js|css|html)$/.test(f)).map(f => [path.relative(APP, f).split(path.sep).join('/'), fs.readFileSync(f, 'utf8')]);
      ok(J + 'the price is written only in config.json: no 12.99, CAD amount or Free limit number in any app file', !shipped.some(([, t]) => /12\.99|CAD ?\d|\$ ?\d+\.\d\d/.test(t)) && !/award_history_months: \d|bid_suggestions_per_month: \d/.test(shipped.map(x => x[1]).join('\n')), shipped.filter(([, t]) => /12\.99|CAD ?\d/.test(t)).map(x => x[0]).join());
      ok(J + 'no Stripe script or request in the app: Stripe is only a full-page visit to checkout.stripe.com or billing.stripe.com, from js/billing.js', !shipped.some(([f, t]) => f !== 'js/billing.js' && /stripe\.com/.test(t)) && !/js\.stripe\.com|stripe\.js/i.test(shipped.map(x => x[1]).join('\n')) && !/stripe/.test(/connect-src[^;]*/.exec(read('index.html'))[0]));
      // 2. payments: off unless test or live
      const pay = v => { BS.config.payments = v; return B.payments(); };
      ok(J + 'payments is off unless config.json says test or live (missing, "on", "yes", true, "LIVE now" are off)', [undefined, '', 'on', 'yes', true, 'LIVE now', 'off'].every(v => pay(v) === 'off') && pay('test') === 'test' && pay('live') === 'live' && pay('Live') === 'live');
      BS.config.payments = 'off';
      ok(J + 'the price reads "CAD 12.99 a month" from config.json (batch M2: ", billed in Canadian dollars"; batch M: ", not on sale yet" while payments are off), and nothing when it is missing or not a price', B.priceText() === 'CAD 12.99 a month' && B.priceLabel() === 'CAD 12.99 a month, billed in Canadian dollars, not on sale yet' && (BS.config.payments = 'test', B.priceLabel() === 'CAD 12.99 a month, billed in Canadian dollars') && (BS.config.payments = 'off', true) &&
        [null, { amount: 0, currency: 'CAD', interval: 'month' }, { amount: '12.99', currency: 'CAD', interval: 'month' }, { amount: 12.99, currency: 'cad', interval: 'month' }, { amount: 12.99, currency: 'CAD', interval: 'week' }].every(p => { BS.config.pro_price = p; return B.priceText() === '' && B.price() === null; }) && (BS.config.pro_price = cfg.pro_price, true));
      BS.config.pro_price = null;
      ok(J + 'no price set: the Plan page says "Price not set" (never a made-up figure)', /id="proprice">Price not set/.test(view('/plan')));
      BS.config.pro_price = cfg.pro_price;
      // 3. the plan, from the member's own row
      signIn(); asFree();
      ok(J + 'Free: the member\u2019s row says not entitled, so not Pro; entitled true is Pro; another member\u2019s row on this phone is never used; signed out is never Pro', !B.isPro() && (asPro(), B.isPro()) && (plan({ entitled: true }, 'someone-else'), !B.isPro()) && (asPro(), signOut(), !B.isPro()) && (signIn(), true));
      let seen = [];
      gateway = (url, o) => { seen.push({ url, o }); const r = gateway.answer(url, o); return Promise.resolve({ ok: r[0] < 300, status: r[0], text: () => Promise.resolve(JSON.stringify(r[1])) }); };
      gateway.answer = () => [200, { plan_key: 'pro', status: 'active', entitled: true, current_period_end: '2027-01-20T00:00:00Z', cancel_at_period_end: false, has_customer: true }];
      asFree(); redraws = 0;
      let st = await B.refresh(true);
      ok(J + 'the plan is read with one POST to /rest/v1/rpc/bidly_my_billing (the member\u2019s token, an empty body); Pro turning on draws the screen again', seen.length === 1 && seen[0].url === BS.config.supabase_url + '/rest/v1/rpc/bidly_my_billing' && seen[0].o.method === 'POST' && seen[0].o.headers.Authorization === 'Bearer tok-j' && seen[0].o.body === '{}' && st.entitled && B.isPro() && redraws === 1, JSON.stringify(seen.map(x => x.url)));
      seen = []; st = await B.refresh();
      ok(J + 'read at most once a minute (app.js asks on every screen), unless forced', seen.length === 0 && B.isPro() && /BS\.billing\.refresh\(\);/.test(read('js/app.js')));
      gateway.answer = () => [500, { message: 'down' }]; st = await B.refresh(true);
      ok(J + 'a failed read keeps the last plan read (it never turns a paying member to Free because of a network error)', B.isPro() && B.failed === true);
      gateway.answer = () => [200, { status: 'canceled', entitled: false, has_customer: true }]; await B.refresh(true);
      ok(J + 'an ended subscription reads as Free', !B.isPro() && B.cached().has_customer === true);
      // 4. the Plan page with payments off (as shipped)
      asFree(); BS.config.payments = 'off'; seen = [];
      let pv = view('/plan');
      ok(J + 'Plan, payments off: the price shows (CAD 12.99 a month), Pro\u2019s button says "Not on sale yet" and is switched off, the reason is beside it; never "pricing to be confirmed"', /id="proprice"><b>CAD 12\.99<\/b> a month, billed in Canadian dollars, not on sale yet/.test(pv) && /<button type="button" class="btn big block" id="upgrade" disabled aria-disabled="true">Not on sale yet<\/button>/.test(pv) && /id="notsale">Not on sale yet/.test(pv) && !/to be confirmed|TBC|coming price/i.test(pv) && !/Upgrade to Pro/.test(pv), pv.slice(0, 300));
      let r = await B.upgrade();
      ok(J + 'Upgrade with payments off: nothing is called, it answers off', r.state === 'off' && seen.length === 0 && (await B.manage()).state === 'off' && seen.length === 0);
      // the comparison table: one row per feature, a Free cell and a Pro cell
      const rowsOf = h => (h.split('<tbody>')[1].split('</tbody>')[0].match(/<tr[\s\S]*?<\/tr>/g) || []).map(r => ({ soon: /^<tr class="soon"/.test(r), name: (/<th scope="row">([^<]*)/.exec(r) || [])[1], cells: (r.match(/<td class="[a-z]+">[\s\S]*?<\/td>/g) || []).map(c => /class="y"/.test(c) ? 'Y' : /class="n"/.test(c) ? 'N' : /class="soon"/.test(c) ? 'SOON' : c.replace(/<[^>]+>/g, '')) }));
      const tr = rowsOf(pv), row = n => tr.find(r => r.name === n) || { cells: [] };
      const coming = tr.filter(r => r.soon);
      // batch M2 (tester 4: "Coming soon: not built yet" three times): what is not built is not a row; it is named once, under the table
      ok(J + 'the comparison: no row is Coming soon; the three planned features (Today\u2019s shortlist, Follow rivals, Re-tender radar) are named once under the table; what is built is ticked', !coming.length && !tr.some(r => r.cells.indexOf('SOON') >= 0) && !/Today\u2019s shortlist|Follow rivals/.test(pv.split('<tbody>')[1].split('</tbody>')[0]) &&
        row('Save bid briefs').cells.join() === 'N,Y' && row('Follow buyers').cells.join() === 'N,Y' && /id="soonnote"><b>Coming soon<\/b> \(not built yet, and not part of what Pro gives today\): Today\u2019s shortlist, Follow rivals and Re-tender radar \(contracts coming up again\)\.<\/p>/.test(pv) && (pv.match(/Coming soon/g) || []).length === 1 && (pv.match(/not built yet/g) || []).length === 1, JSON.stringify(tr));
      ok(J + 'Free: search, notices, Labour rates, the Map and used equipment ticked; batch M: Nudge\u2019s verdict on every tender (Free and Pro), the price band and similar awards Pro only; awards for the last 12 months (from config.json); Pro the whole record', ['Search open tenders', 'Labour rates and materials prices', 'Map of open work'].every(n => row(n).cells.join() === 'Y,Y') && /every notice page/.test(pv) &&
        tr.some(r => /^Used equipment from early/.test(r.name) && r.cells.join() === 'Y,Y') && row('Nudge\u2019s verdict on every tender').cells.join() === 'Y,Y' && row('Price band and similar awards').cells.join() === 'N,Y' && !tr.some(r => r.name === 'Suggested bid') && row('Past awards search').cells.join() === 'Last 12 months,Whole record' && row('Estimator').cells.join() === 'Kept on this device,Saved to your account', JSON.stringify(tr.slice(0, 9)));
      ok(J + 'the table heads say Free (No charge) and Pro (CAD 12.99 a month, billed in Canadian dollars, not on sale yet)', /<th scope="col">Free<span>No charge<\/span><\/th><th scope="col" class="pro">Pro<span>CAD 12\.99 a month, billed in Canadian dollars, not on sale yet<\/span>/.test(pv));
      BS.config.free_limits = { award_history_months: 6, bid_suggestions_per_month: 5 };
      ok(J + 'Free\u2019s award months follow the one setting (6 months); a monthly suggestion number is shown nowhere', /Last 6 months/.test(view('/plan')) && !/5 tenders a month|a month\)/.test(view('/plan').split('<tbody>')[1]));
      BS.config.free_limits = cfg.free_limits;
      ok(J + 'no free trial: the page says Free is how to try Bidly and offers no trial', /Pro has no free trial/.test(pv) && !/day trial|trial period|try Pro free/i.test(pv));
      // 5. every state of the member's plan, in words
      const stat = (q) => { const h = view('/plan', q); return h.split('id="planstate"')[1].split('</section>')[0]; };
      signOut();
      ok(J + 'signed out: "Sign in to see your plan", with Sign up free and Sign in coming back to the Plan page', /Sign in to see your plan/.test(stat()) && /href="#\/signup\?next=%23%2Fplan"/.test(stat()) && /href="#\/signin\?next=%23%2Fplan"/.test(stat()));
      signIn(); delete store['bs:plan']; B.failed = false;
      ok(J + 'not read yet: "Checking your plan…"; a failed read says Free works as usual', /Checking your plan/.test(stat()) && (B.failed = true, /could not check your plan just now\. Free works as usual/.test(stat())) && (B.failed = false, true));
      BS.config.payments = 'test';
      asFree(); ok(J + 'Free: "You are on Free"; back from Stripe cancelled: "No payment was taken."', /You are on Free/.test(stat()) && /No payment was taken\./.test(stat({ checkout: 'cancelled' })));
      ok(J + 'back from Stripe paid but the row not yet entitled: "Payment received. Updating your plan…", never Pro', /Payment received\. Updating your plan/.test(stat({ checkout: 'done' })) && !/Pro plan/.test(stat({ checkout: 'done' })));
      asPro(); ok(J + 'Pro: "Pro plan · renews on 20 Jan 2027" with Manage billing; checkout=done shows Pro only because the row says so', /<b>Pro plan<\/b> · renews on 20 Jan 2027/.test(stat()) && /id="manage" data-manage>Manage billing/.test(stat()) && /Pro plan/.test(stat({ checkout: 'done' })) && !/id="upgrade"/.test(view('/plan')));
      plan({ status: 'active', entitled: true, current_period_end: '2027-01-20T00:00:00Z', cancel_at_period_end: true, has_customer: true });
      ok(J + 'Pro cancelled at the period end: "ends on 20 Jan 2027"', /ends on 20 Jan 2027/.test(stat()));
      plan({ status: 'past_due', entitled: true, has_customer: true });
      ok(J + 'past due: Pro stays on while Stripe retries, with Update card', /didn\u2019t go through\. Pro features stay on while Stripe retries/.test(stat()) && />Update card</.test(stat()));
      plan({ status: 'canceled', entitled: false, has_customer: true });
      ok(J + 'ended: "Free plan. Your Pro plan has ended." with Manage billing for receipts, and Upgrade again', /Your Pro plan has ended/.test(stat()) && /Manage billing \(receipts\)/.test(stat()) && /id="upgrade">Upgrade to Pro/.test(view('/plan')));
      BS.config.payments = 'off'; asPro();
      ok(J + 'payments off: no Manage billing button (nothing would answer it)', !/data-manage/.test(view('/plan')));
      // 6. Upgrade and Manage billing, payments on (test): only {"plan":"pro"}, only to Stripe's own pages
      BS.config.payments = 'test'; asFree(); seen = []; const went = []; const realGo = B.go; B.go = u => went.push(u);
      gateway.answer = () => [200, { url: 'https://checkout.stripe.com/c/pay/cs_test_1' }];
      r = await B.upgrade();
      ok(J + 'Upgrade: one POST to /functions/v1/create-checkout with the member\u2019s token and the body {"plan":"pro"} only; then to Stripe Checkout', seen.length === 1 && seen[0].url === BS.config.supabase_url + '/functions/v1/create-checkout' && seen[0].o.method === 'POST' && seen[0].o.headers.Authorization === 'Bearer tok-j' && seen[0].o.body === '{"plan":"pro"}' && r.state === 'away' && went.join() === 'https://checkout.stripe.com/c/pay/cs_test_1', JSON.stringify(seen.map(s => s.o.body)));
      went.length = 0;
      const refuse = ['https://evil.example/checkout.stripe.com/', 'http://checkout.stripe.com/x', 'https://checkout.stripe.com.evil.example/x', 'javascript:alert(1)', 'https://billing.stripe.com/p/1'];
      const bad = [];
      for (const u of refuse) { gateway.answer = () => [200, { url: u }]; r = await B.upgrade(); if (r.state !== 'error') bad.push(u); }
      ok(J + 'Upgrade never leaves for an address that is not Stripe Checkout (another host, http, a look-alike, javascript:, the portal)', !bad.length && !went.length, bad.join());
      gateway.answer = () => [200, { url: 'https://billing.stripe.com/p/session/1' }]; seen = [];
      r = await B.manage();
      ok(J + 'Manage billing: POST /functions/v1/create-portal with {} and on to billing.stripe.com only', seen[0].url === BS.config.supabase_url + '/functions/v1/create-portal' && seen[0].o.body === '{}' && went.join() === 'https://billing.stripe.com/p/session/1' && (gateway.answer = () => [200, { url: 'https://checkout.stripe.com/x' }], (await B.manage()).state === 'error'));
      const say = async (code, body) => { gateway.answer = () => [code, body]; return (await B.upgrade()).state; };
      const states = [await say(503, { error: 'no_prices_yet', message: 'no prices yet' }), await say(503, { error: 'payments_off' }), await say(403, { error: 'not_available_for_this_account' }), await say(409, { error: 'already_subscribed' }), await say(401, { error: 'not_signed_in' }), await say(502, { error: 'stripe_unavailable' }), await say(500, {})];
      ok(J + 'the function\u2019s answers in words: no prices yet and payments off are "off" (Not on sale yet), not on the list is "closed", already Pro, sign in again, anything else Stripe can\u2019t be reached', states.join() === 'off,off,closed,already,signin,error,error', states.join());
      signOut(); seen = [];
      ok(J + 'signed out, Upgrade asks to sign in and calls nothing; the page offers "Sign in to upgrade"', (await B.upgrade()).state === 'signin' && !seen.length && /id="upgrade" href="#\/signin\?next=%23%2Fplan">Sign in to upgrade/.test(view('/plan')));
      signIn(); B.go = realGo; BS.config.payments = 'off';
      const planSrc = read('js/screens/plan.js');
      ok(J + 'a second tap while it is opening Stripe is ignored; the button is ready again on return (pageshow) or after 15 s', /if \(b\.getAttribute\('aria-busy'\) === 'true'\) return;/.test(planSrc) && /'pageshow'/.test(planSrc) && B.BUSY_MS === 15000 && /Opening Stripe\\u2026/.test(planSrc));
      // 7. batch M: no monthly allowance any more. The verdict is free on every tender; the price band (the card) is Pro's
      ok(J + 'batch M: the monthly suggested-bid allowance is gone (no suggestUse, no count kept on the device); limits() reads only the award months', typeof B.suggestUse === 'undefined' && typeof B.nextMonth === 'undefined' && !/suggest_uses|bid_suggestions_per_month\b(?![^\n]*read by nothing)/.test(read('js/billing.js')) && JSON.stringify(Object.keys(B.limits())) === '["months"]');
      asFree();
      const CDJ = { id: 't7', v: 1, today: BS.today(), tier: 'range', verdict: 'go', confidence: 'medium', confidence_why: [], rung: '1', range: [88000, 186000], mid: 128000, n: 9, core: ['roofing'], est: 120000, say: { price: '', reasons: ['x'], proves: [], suggests: [], cannot: [], check: [], change: [] }, ledger: [], evidence: { used: [], used_n: 0, apart: [], apart_n: 0 }, fields: [] };
      const realCardFor = BS.ui.cardFor; BS.ui.cardFor = () => Promise.resolve({ state: 'ok', index: { today: BS.today(), coverage: {} }, card: CDJ });
      const sbox = () => ({ innerHTML: '', attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, querySelector: () => null });
      let bx = sbox(); const fr = await BS.ui.fillSuggest(bx, T({ id: 't7' }));
      ok(J + 'Free: the price band box is the Pro gate ("Part of Pro", that the verdict above is free, the price with "not on sale yet", the way to the Plan page, which says "Upgrade" only when Pro is on sale): no range, and no verdict of its own', /Part of Pro/.test(bx.innerHTML) && /data-progate="suggest"/.test(bx.innerHTML) && /verdict above is free on every tender/.test(bx.innerHTML) && /href="#\/plan"[^>]*>See what Pro adds</.test(bx.innerHTML) && /Pro: CAD 12\.99 a month, billed in Canadian dollars, not on sale yet\./.test(bx.innerHTML) && !/sbverdict|sbrange/.test(bx.innerHTML) && fr.state === 'pro' && bx.attrs['data-state'] === 'pro', bx.innerHTML.slice(0, 300));
      signOut(); bx = sbox(); await BS.ui.fillSuggest(bx, T({ id: 't7' })); signIn();
      ok(J + 'signed out: the same Pro gate (never a verdict box: the verdict is at the top of the page, for everyone)', /data-progate="suggest"/.test(bx.innerHTML) && !/sbrange/.test(bx.innerHTML));
      asPro(); bx = sbox(); await BS.ui.fillSuggest(bx, T({ id: 't8' }));
      ok(J + 'Pro: the full card on any tender (the range), with no Free count and no gate', /id="sbrange"/.test(bx.innerHTML) && !/sbfree|Part of Pro/.test(bx.innerHTML));
      BS.ui.cardFor = realCardFor; asFree();
      ok(J + 'Who won similar jobs: the card\u2019s own awards are Pro\u2019s; without Pro it lists the free latest winners (28 Dec: it repeated the Pro card) and never reads the card', /if \(!BS\.billing\.isPro\(\)\) \{ wonFree\(t, pn\); return; \}[^\n]*\n\s*U\.cardFor\(t\)/.test(read('js/screens/tender.js')) && !/cardFor\(|\.evidence/.test(read('js/screens/tender.js').split('function wonFree')[1].split('function wonPanel')[0]));
      // 8. Free's limits: award history
      const today = BS.today(), ago = m => { const d = new Date(today + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() - m); return d.toISOString().slice(0, 10); };
      ok(J + 'Free searches awards from 12 months ago on; Pro the whole record', B.awardSince() === ago(12) && (asPro(), B.awardSince() === null) && (asFree(), true));
      const AJ = (id, date) => ({ id, title: 'Award ' + id, buyer: 'B', buyer_id: 'b', regions: ['Scotland'], trades: ['roofing'], value: 100000, counted: true, framework: false, date, suppliers: ['F'], supplier_ids: ['f'], url: 'https://www.find-tender.service.gov.uk/Notice/' + id });
      BS.data.awards = [AJ('new1', ago(1)), AJ('new2', ago(11)), AJ('old1', ago(13)), AJ('old2', '2019-05-01')]; BS.data.buyers = [];
      store['bs:awardFilters'] = JSON.stringify({});
      let av = view('/awards');
      ok(J + 'Free: the Awards list holds the last 12 months only (2 of 4), says so with a link to Pro, and ends with the Pro gate', /Award new1/.test(av) && /Award new2/.test(av) && !/Award old1|Award old2/.test(av) && /2 awards</.test(av) && /id="freehist">Free plan: awards from .* on \(the last 12 months\)/.test(av) && /data-progate="awards"/.test(av), (av.match(/id="freehist"[^<]*/) || [''])[0]);
      asPro(); av = view('/awards');
      ok(J + 'Pro: every award (4), no Free line, no gate', /4 awards</.test(av) && /Award old2/.test(av) && !/freehist|data-progate/.test(av));
      asFree(); delete store['bs:awardFilters']; BS.data.awards = [];
      // 9. saving a bid brief and following a buyer
      const clicker = () => { const o = { h: null, querySelector: () => ({ addEventListener: (k, f) => { o.h = f; } }) }; return o; };
      BS.data.tenders = []; locked = []; store['bs:briefs'] = JSON.stringify([]);
      let ck = clicker(); R['/t/:id/brief'].mount(ck, { params: { id: 'tb1' }, query: {} }); ck.h();
      ok(J + 'Free: Save brief opens the Pro gate and saves nothing', locked.join() === 'brief' && JSON.parse(store['bs:briefs']).length === 0);
      store['bs:briefs'] = JSON.stringify(['tb1']); locked = []; ck.h();
      ok(J + 'Free: a brief saved before can still be taken off', !locked.length && JSON.parse(store['bs:briefs']).length === 0);
      asPro(); locked = []; ck.h();
      ok(J + 'Pro: Save brief saves it (with the tender)', !locked.length && JSON.parse(store['bs:briefs']).join() === 'tb1');
      asFree(); store['bs:follow'] = JSON.stringify([]); locked = [];
      ck = clicker(); R['/buyer/:id'].mount(ck, { params: { id: 'fife' }, query: {} }); ck.h();
      ok(J + 'Free: Follow buyer opens the Pro gate and follows no one; unfollowing still works; Pro follows', locked.join() === 'follow' && JSON.parse(store['bs:follow']).length === 0 &&
        (store['bs:follow'] = JSON.stringify(['fife']), ck.h(), JSON.parse(store['bs:follow']).length === 0) && (asPro(), ck.h(), JSON.parse(store['bs:follow']).join() === 'fife'));
      asFree(); delete store['bs:follow']; delete store['bs:briefs']; delete store['bs:saved'];
      // 10. the estimate: in the account on Pro only
      seen = []; gateway.answer = () => [201, {}]; store['bs:estimate'] = JSON.stringify({ project: 'Roof', items: [] });
      A.changed('estimate'); await new Promise(res => setTimeout(res, 700));
      const sentKeys = () => seen.filter(s => /user_state/.test(s.url)).map(s => JSON.parse(s.o.body).key).sort().join();
      const freeSent = sentKeys(); asPro(); seen = []; A.changed('estimate'); await new Promise(res => setTimeout(res, 700));
      ok(J + 'the estimate is sent to the account on Pro only; on Free it stays on this device', freeSent === '' && sentKeys() === 'estimate', freeSent + ' / ' + sentKeys());
      asFree(); seen = []; gateway.answer = () => [200, [{ key: 'estimate', value: { project: 'Old from the account' } }, { key: 'labour', value: { rates: {} } }]];
      await A.pull();
      ok(J + 'Free: an estimate kept in the account earlier is not pulled over the one on this device', JSON.parse(store['bs:estimate']).project === 'Roof');
      delete store['bs:estimate']; delete store['bs:labour'];
      const ev = view('/costs/estimate');
      ok(J + 'the estimator says where the estimate is kept: Free "Kept on this device only" with a link to Pro; Pro "Saved to your account"', /id="estkept">Kept on this device only\. <a class="link y" href="#\/plan">Pro<\/a>/.test(ev) && (asPro(), /id="estkept">Saved to your account/.test(view('/costs/estimate'))) && (asFree(), true));
      delete store['bs:estimate'];
      // 11. the gate, the links, Settings
      ok(J + 'the Pro gate with payments on drops "not on sale yet" and keeps the price', (BS.config.payments = 'test', /Pro: CAD 12\.99 a month, billed in Canadian dollars\.<\/p>/.test(BS.ui.lockHtml('brief'))) && (BS.config.payments = 'off', /Pro: CAD 12\.99 a month, billed in Canadian dollars, not on sale yet\.<\/p>/.test(BS.ui.lockHtml('brief'))));
      const jsAll = allJs().map(f => fs.readFileSync(f, 'utf8')).join('\n');
      ok(J + 'More > Plan (#/plan) and Settings > Plan; no #/pricing screen or link left; Stripe comes back to #/plan', /\['star', 'Plan', 'Free and Pro', '#\/plan'\]/.test(read('js/screens/more.js')) && /id="toplan"/.test(view('/settings')) && !/#\/pricing|'\/pricing'/.test(jsAll) && !!R['/plan'] && !R['/pricing']);
      ok(J + 'Settings: a member Stripe would still charge is told to cancel in Manage billing before deleting the account', (asPro(), /id="delpay"/.test(view('/settings'))) && (asFree(), !/id="delpay"/.test(view('/settings'))));
      // 12. Privacy and Terms name Stripe and the plans (wording for Shane to read)
      const priv = view('/privacy'), terms = view('/terms');
      ok(J + 'Privacy names Stripe as the payment processor, what Bidly keeps from it (never the card number), Stripe among where data goes, and that Pro is not on sale yet', /<b>Stripe<\/b> is our payment processor for Pro/.test(priv) && /We never receive your card number/.test(priv) && /Google and Stripe may process data/.test(priv) && /Pro is not on sale yet, so nothing goes to Stripe today/.test(priv));
      ok(J + 'Terms: two plans, Free and Pro at CAD 12.99 a month (from config.json), Coming soon is not part of Pro, payments by Stripe, no free trial, not on sale yet', /Bidly has two plans: Free, and Pro at CAD 12\.99 a month/.test(terms) && /Coming soon are not built yet and are not part of Pro/.test(terms) && /Payments are processed by Stripe/.test(terms) && /There is no free trial/.test(terms) && /Pro is not on sale yet and nothing is charged/.test(terms) && /Pro renews each month until you cancel/.test(terms));
      ok(J + 'the Privacy Notice says the estimate is kept in the account on Pro only, as the code does', /your estimate \(on Pro; on Free it stays on this device\)/.test(priv));
      ok(J + 'index.html loads js/billing.js before ui.js and js/screens/plan.js; build 20261228-2 (batch M2)', /js\/account\.js\?v=20261228-2"><\/script>\n<script defer src="js\/billing\.js\?v=20261228-2"><\/script>/.test(read('index.html')) && read('index.html').indexOf('js/billing.js') < read('index.html').indexOf('js/ui.js') && /js\/screens\/plan\.js\?v=20261228-2/.test(read('index.html')));
    } catch (e) { ok(J + 'the batch J checks ran to the end', false, e.stack); }
    gateway = null; BS.auth = realAuth; BS.config = realCfg; BS.ui.lock = realLock; BS.toast = realToast; BS.redraw = realRedraw;
    delete store['bs:plan']; delete store['bs:session']; delete store['bs:suggest_uses']; if (prefsBefore == null) delete store['bs:prefs']; else store['bs:prefs'] = prefsBefore;
  }

  // ── batch K (20 Dec 2026, Shane 10:40 PM: "on the find work there should be quick selects to filter by trade"): one row
  //    of trade chips on Find work, from the trade categories in the data; multi-select (a tender in any picked trade); All
  //    clears them; each chip's number is what the list shows with that trade alone picked; tr= in the address, like the
  //    other filters; one trade filter at a time (chips, else My trades, else a trade typed) ──
  {
    const K = 'batch K: ', read = f => fs.readFileSync(path.join(APP, f), 'utf8');
    const R = {}; BS.route = (p, d) => { R[p] = d; };
    const fresh = f => { const m = path.join(APP, 'js', 'screens', f + '.js'); delete require.cache[require.resolve(m)]; require(m); };
    const realAuth = BS.auth, metaBefore = BS.data.meta, prefsBefore = store['bs:prefs'];
    let signed = false;
    BS.auth = Object.assign({}, realAuth || {}, { ready: () => true, signedIn: () => signed, email: () => 'tester@example.test', needsConsent: () => false });
    // the trade categories as the data has them (meta.json trades), here without scaffolding: no data category, no chip
    BS.data.meta = Object.assign({}, metaBefore, { trades: [['building', 'General building & new build'], ['groundworks', 'Groundworks & concrete'], ['civils', 'Civils & highways'], ['roofing', 'Roofing'], ['electrical', 'Electrical'],
      ['mechanical', 'Mechanical, plumbing & HVAC'], ['lifts', 'Lifts & escalators'], ['joinery', 'Joinery & carpentry'], ['painting', 'Painting & decorating'], ['fencing', 'Fencing & gates']] });
    ['find', 'overview'].forEach(fresh);
    store['bs:prefs'] = JSON.stringify(P());
    const tl = [T({ id: 'k1', title: 'Roof one' }), T({ id: 'k1b', title: 'Roof one', published: '2026-01-01' }), T({ id: 'k2', title: 'Roof and lights', trades: ['roofing', 'electrical'], value: 30000, deadline: at(5) }),
      T({ id: 'k3', title: 'Lights London', trades: ['electrical'], regions: ['London'], value: 40000, deadline: at(30) }), T({ id: 'k4', title: 'Road', trades: ['civils'], value: 2000000, deadline: at(10) }),
      T({ id: 'k5', title: 'Boilers', trades: ['mechanical'], value: null, deadline: at(40) }), T({ id: 'k6', title: 'Not stated', trades: [], value: 20000 }), T({ id: 'k7', title: 'Paint Wales', trades: ['painting'], regions: ['Wales'], value: 10000, deadline: at(3) }),
      T({ id: 'k8', title: 'Closed roof', deadline: at(-2) }), T({ id: 'k9', title: 'Roof abroad', overseas: 'France' }), T({ id: 'k10', title: 'Groundworks', trades: ['groundworks', 'civils'], regions: ['UK-wide'], value: 45000, deadline: at(12) }),
      T({ id: 'k11', title: 'Joinery London', trades: ['joinery'], regions: ['London'], value: 500000, deadline: at(8) })];
    BS.data.tenders = BS.dedupe(tl); BS.data.latestPublished = BS.today();
    const view = q => R['/find'].view({ params: {}, query: q, path: '/find' });
    const cnt = v => +(/id="count" role="status">(\d+) open tender/.exec(v) || [])[1];
    const cards = v => (v.match(/<article class="scard/g) || []).length;
    const qOf = href => { const o = {}; (href.split('?')[1] || '').split('&').forEach(kv => { if (kv) { const p2 = kv.split('='); o[decodeURIComponent(p2[0])] = decodeURIComponent(p2[1] || ''); } }); return o; };
    const chipsOf = v => [...v.matchAll(/<a class="schip tchip([^"]*)" role="button" aria-pressed="(true|false)" href="([^"]+)"(?: title="([^"]*)" data-trade="([^"]+)")?>([^<]*)<span class="n">(\d+)<\/span><\/a>/g)]
      .map(m => ({ cls: m[1].trim(), on: m[2] === 'true', href: m[3].replace(/&amp;/g, '&'), title: m[4] || '', slug: m[5] || 'all', label: m[6], n: +m[7] }));
    const myChip = (v, name) => { const m = (new RegExp('<a class="schip[^"]*" role="button" aria-pressed="(true|false)" href="([^"]+)">' + name)).exec(v) || []; return { on: m[1] === 'true', q: qOf(m[2] || '') }; };
    try {
      // 1. the chips: All, then one per trade category in the data, Shane's names first in his order, nothing invented
      const v0 = view({}), c0 = chipsOf(v0);
      ok(K + 'one row of trade chips under the search box, before My trades / My area / Closing, in a group named Trades', /<div class="schips tchips" id="tchips" role="group" aria-label="Trades">/.test(v0) && v0.indexOf('id="tchips"') > v0.indexOf('</form>') && v0.indexOf('id="tchips"') < v0.indexOf('aria-label="Filters"'));
      ok(K + 'All first, then the data\u2019s categories: Shane\u2019s named ones in his order (roofing, groundworks, electrical, mechanical, joinery, painting, civils, building), then the rest in the data\u2019s order (lifts, fencing)',
        c0.map(c => c.slug).join() === 'all,roofing,groundworks,electrical,mechanical,joinery,painting,civils,building,lifts,fencing', c0.map(c => c.slug).join());
      ok(K + 'no chip for a name with no data category (scaffolding is not in this data; steelwork in none)', !/data-trade="(scaffolding|steelwork)"/.test(v0) && !/Scaffolding|Steelwork/.test(v0.slice(v0.indexOf('id="tchips"'), v0.indexOf('aria-label="Filters"'))));
      ok(K + 'each chip is labelled with the app\u2019s short trade name, the full category name as its title', c0.filter(c => c.slug !== 'all').every(c => c.label === BS.shortTrade(c.slug) && c.title === BS.esc(BS.tradeName(c.slug))) && c0.find(c => c.slug === 'mechanical').title === 'Mechanical, plumbing &amp; HVAC');
      ok(K + 'signed out, nothing picked: All pressed with every open UK tender (9: a duplicate, a closed and an abroad notice left out); no trade pressed',
        c0[0].on && c0[0].n === 9 && cnt(v0) === 9 && c0.slice(1).every(c => !c.on), JSON.stringify(c0.map(c => [c.slug, c.on, c.n])));
      ok(K + 'the counts: roofing 2, groundworks 1, electrical 2, mechanical 1, joinery 1, painting 1, civils 2, building 0, lifts 0, fencing 0 (worked out by hand from the 12 notices)',
        c0.map(c => c.n).join() === '9,2,1,2,1,1,1,2,0,0,0', c0.map(c => c.slug + ' ' + c.n).join());
      // 2. counts agree with the list: every chip's number = the count and the cards Find shows with that trade alone picked
      const states = [[false, {}], [false, { s: '1' }], [false, { ask: 'small jobs' }], [false, { ask: 'small jobs', s: '1' }], [false, { ask: 'Scotland' }],
        [true, {}], [true, { t: '0' }], [true, { a: '0' }], [true, { t: '0', a: '0' }], [true, { s: '1' }], [true, { ask: 'small jobs' }], [true, { tr: 'electrical' }], [true, { tr: 'all', a: '1', s: '1' }]];
      states.forEach(([si, q]) => {
        signed = si; const v = view(q), cs = chipsOf(v), bad = [];
        cs.forEach(c => { const v2 = view(qOf(c.href.replace(/tr=[^&]*/, 'tr=' + c.slug))); if (cnt(v2) !== c.n || cards(v2) !== Math.min(c.n, 20)) bad.push(c.slug + ' chip ' + c.n + ' list ' + cnt(v2) + ' cards ' + cards(v2)); });
        ok(K + 'counts agree with the list (' + (si ? 'signed in' : 'signed out') + ', ' + JSON.stringify(q) + '): each of ' + cs.length + ' chips = the list with it alone picked (count line and cards)', cs.length === 11 && !bad.length, bad.join('; '));
      });
      signed = false;
      ok(K + 'under a typed size ("small jobs", up to £50k) the chips count only those: All 5, roofing 1, electrical 2, civils 1', (c => c.all === 5 && c.roofing === 1 && c.electrical === 2 && c.civils === 1)(Object.fromEntries(chipsOf(view({ ask: 'small jobs' })).map(c => [c.slug, c.n]))));
      signed = true;
      const inArea = Object.fromEntries(chipsOf(view({ t: '0' })).map(c => [c.slug, c.n]));
      ok(K + 'under My area (Scotland; batch M: a notice naming no region is not in it) the chips count only those: All 5, roofing 2, electrical 1, civils 1, joinery 0', inArea.all === 5 && inArea.roofing === 2 && inArea.electrical === 1 && inArea.civils === 1 && inArea.joinery === 0, JSON.stringify(inArea));
      // 3. multi-select: a tender in any picked trade; the count line names them with "or"
      signed = false;
      const vm = view({ tr: 'roofing,electrical' }), cm = chipsOf(vm);
      ok(K + 'two picked (roofing, electrical): both pressed, All not, 3 tenders (any of the two; their chips say 2 and 2), "in roofing or electrical"', cm.filter(c => c.on).map(c => c.slug).join() === 'roofing,electrical' && cnt(vm) === 3 && /3 open tenders in roofing or electrical \(of 9 open in all\)/.test(vm), (/id="count"[^<]*/.exec(vm) || [''])[0]);
      ok(K + 'the address order does not matter and an unknown trade is ignored', cnt(view({ tr: 'electrical,steelwork,roofing' })) === 3 && chipsOf(view({ tr: 'steelwork' }))[0].on === true && cnt(view({ tr: 'steelwork' })) === 9);
      // 4. the taps: each chip's link adds or removes only itself; the last one off is All; All clears them
      const link = (cs, s) => qOf(cs.find(c => c.slug === s).href);
      ok(K + 'a chip not picked adds itself (in chip order) and turns My trades off (t=0)', link(cm, 'groundworks').tr === 'roofing,groundworks,electrical' && link(cm, 'groundworks').t === '0');
      ok(K + 'a picked chip removes only itself; the last one off leaves All (tr=all)', link(cm, 'roofing').tr === 'electrical' && link(chipsOf(view({ tr: 'roofing' })), 'roofing').tr === 'all');
      ok(K + 'All\u2019s link clears the chips (tr=all, t=0) and is not toggled on tap (only it keeps its state until the list is drawn)', link(cm, 'all').tr === 'all' && link(cm, 'all').t === '0' && /\.schips a\.schip\[aria-pressed\]:not\(\.all\)/.test(read('js/screens/find.js')));
      ok(K + 'the trade row: nothing picked, it starts at All; a trade picked, it keeps its sideways scroll across taps, or shows the picked trade (never All) when it is past the edge', /rowX = row\.scrollLeft = !first \? 0 : rowX \|\| \(x \+ first\.offsetWidth > row\.clientWidth \?/.test(read('js/screens/find.js')) && /row\.querySelector\('\.tchip:not\(\.all\)\[aria-pressed="true"\]'\)/.test(read('js/screens/find.js')) && /rowX = row\.scrollLeft;/.test(read('js/screens/find.js')));
      // 5. the rule with My trades: one trade filter at a time
      signed = true;
      const vd = view({}), cd = chipsOf(vd), b = N.briefing(tl, P(), {}), homeN = +(/(\d+) open tenders? fits? your trade and area/.exec(b.lines[0]) || [])[1];
      ok(K + 'a member opens Find work as before: My trades and My area on, no trade chip pressed, All not pressed', myChip(vd, 'My trades').on && myChip(vd, 'My area').on && cd.every(c => !c.on));
      ok(K + 'Home\u2019s count is still Find work\u2019s (' + homeN + '), and the roofing chip under My area says the same number', homeN > 0 && cnt(vd) === homeN && cd.find(c => c.slug === 'roofing').n === homeN, b.lines[0] + ' / ' + cnt(vd));
      const vr = view({ tr: 'electrical' });
      ok(K + 'a trade picked: My trades off (its link turns it on and clears the chips: t=1, no tr), My area still on', !myChip(vr, 'My trades').on && myChip(vr, 'My trades').q.t === '1' && !('tr' in myChip(vr, 'My trades').q) && myChip(vr, 'My area').on && /in electrical and in your area/.test(vr));
      ok(K + 'My trades on: its link off keeps the chips clear (t=0, no tr)', myChip(vd, 'My trades').q.t === '0' && !('tr' in myChip(vd, 'My trades').q));
      const va = view({ tr: 'all' });
      ok(K + 'All: every trade, My trades off, My area on (the area count, as My trades off gives)', chipsOf(va)[0].on && !myChip(va, 'My trades').on && cnt(va) === cnt(view({ t: '0' })) && cnt(va) === 5);
      ok(K + 'a trade typed in the search gives way to the chips (civils in Scotland: 1, not electrical: 1), and says so', (v => cnt(v) === 1 && /k4/.test(v) && /The trades picked above are used in place of the trade typed\./.test(v))(view({ ask: 'electrical in Scotland', tr: 'civils', a: '0' })) && cnt(view({ ask: 'electrical in Scotland', a: '0' })) === 1 && /Electrical|electrical/.test(view({ ask: 'electrical in Scotland', a: '0' })));
      ok(K + 'with a trade typed and nothing picked, All is not pressed (the list is limited) and its link widens to every trade', (v => !chipsOf(v)[0].on && cnt(view(qOf(chipsOf(v)[0].href))) === 5)(view({ ask: 'electrical in Scotland', a: '0' })));
      // 6. the address keeps the chips (the same place as t, a and s): the other filters' links carry tr; Clear drops it
      signed = false;
      const vs = view({ tr: 'roofing,civils' });
      ok(K + 'the picked trades are kept in the address: the Closing chip\u2019s link carries tr=roofing,civils', qOf((/aria-pressed="false" href="([^"]+)">Closing in 2 weeks/.exec(vs) || [])[1].replace(/&amp;/g, '&')).tr === 'roofing,civils');
      ok(K + 'Clear is shown when a trade is picked and drops it (#/find?t=0&a=0)', /<a class="schip clear" href="#\/find\?t=0&a=0">Clear<\/a>/.test(vs) && !/<a class="schip clear"/.test(view({})));
      // 7. nothing matches: the empty state offers every trade; a chip at 0 looks off but can still be picked
      const vz = view({ tr: 'lifts' });
      ok(K + 'zero results: "Nothing open matches." with a Show every trade link (tr=all); the count says 0', /id="noresults"><b>Nothing open matches\.<\/b>/.test(vz) && /href="([^"]*tr=all[^"]*)">Show every trade<\/a>/.test(vz) && cnt(vz) === 0 && cards(vz) === 0);
      ok(K + 'a chip with 0 is dimmed (off) unless picked', chipsOf(v0).filter(c => c.n === 0).every(c => /\boff\b/.test(c.cls)) && chipsOf(vz).find(c => c.slug === 'lifts').cls === '');
      // 8. Home signed out says the same number as All
      const hv = R['/'].view({ params: {}, query: {}, path: '/' });
      ok(K + 'Home (signed out) counts the same open tenders as Find work\u2019s All (9)', /id="opencount">There are 9 open tenders in Bidly today\./.test(hv) && chipsOf(view({}))[0].n === 9);
      // 9. one source of truth: the trade test is N.inTrades (fit.js); Find work has no trade test of its own
      const fjs = read('js/screens/find.js'), fit = read('js/nudge/fit.js'), askJs = read('js/nudge/ask.js');
      ok(K + 'one trade test, N.inTrades: N.isMine, N.filter and N.tradeCounts use it; find.js filters with N.filter / N.mine and counts with N.tradeCounts',
        /if \(use\.trades && p\.trades\.length && !N\.inTrades\(t, p\.trades\)\) return false;/.test(fit) && /if \(f\.trades && f\.trades\.length && !N\.inTrades\(t, f\.trades\)\) return false;/.test(askJs) && /return N\.inTrades\(t, \[s\]\);/.test(askJs) &&
        /N\.tradeCounts\(base, slugs\)/.test(fjs) && !/t\.trades(?!\.length > 0\))|\.trades\.some|\.trades \|\| \[\]\)\.some/.test(fjs) && (fit + askJs).match(/\.some\(function \(x\) \{ return (trades|p\.trades|f\.trades)\.indexOf\(x\) >= 0; \}\)/g).length === 1);
      ok(K + 'the chips come from the data (meta.json trades) only; the order list in find.js names no category the service lacks', (() => {
        const first = JSON.parse(('[' + /var FIRST = \[([^\]]+)\]/.exec(fjs)[1] + ']').replace(/'/g, '"'));
        const py = process.env.SERVICE_DIR && path.join(process.env.SERVICE_DIR, 'bidscaffold', 'trades.py');
        const svc = py && fs.existsSync(py) ? [...fs.readFileSync(py, 'utf8').matchAll(/Trade\("([a-z-]+)"/g)].map(m => m[1]) : null;
        return first.length === 12 && /BS\.data\.meta \|\| \{\}\)\.trades/.test(fjs) && (!svc || (svc.length >= 25 && first.every(s => svc.indexOf(s) >= 0) && svc.indexOf('steelwork') < 0));
      })());
      // 10. phone first: one row that scrolls sideways, chips at least 40 px tall, accent tokens only
      const fcss = read('css/screens/find.css'), base = read('css/base.css');
      ok(K + 'the trade row is one line that scrolls sideways (nowrap, overflow-x auto) and its chips do not shrink or wrap', /\.tchips \{ flex-wrap: nowrap; overflow-x: auto;/.test(fcss) && /\.tchips \.schip \{ flex: none; white-space: nowrap; \}/.test(fcss));
      ok(K + 'tap targets: the chips are .schip, 48 px tall (at least 40)', +(/\.schip \{[^}]*min-height: (\d+)px/.exec(base) || [])[1] >= 40 && !/\.tchips[^{]*\{[^}]*(min-height|height|padding-block)/.test(fcss.replace(/\.tchips \{ flex-wrap[^}]*\}/, '')));
      ok(K + 'the chip numbers use the accent tokens only (accent text; navy on the amber when pressed)', /\.schip \.n \{[^}]*color: var\(--accent-text\);/.test(fcss) && /\.schip\[aria-pressed="true"\] \.n \{ color: var\(--accent-ink\); \}/.test(fcss) && !/#[0-9a-f]{3,8}\b|rgba?\(/i.test(fcss));
      ok(K + 'build moved on with each batch (20261228-2, batch M2) on every file address', /data-version="20261228-2"/.test(read('index.html')) && /js\/screens\/find\.js\?v=20261228-2/.test(read('index.html')) && /css\/screens\/find\.css\?v=20261228-2/.test(read('index.html')) && !/20261220-6|20261221-1"|20261221-3"/.test(read('index.html')));
    } catch (e) { ok(K + 'the batch K checks ran to the end', false, e.stack); }
    BS.auth = realAuth; BS.data.meta = metaBefore; BS.data.tenders = []; if (prefsBefore == null) delete store['bs:prefs']; else store['bs:prefs'] = prefsBefore;
  }

  // ── batch M (21 Dec 2026, Shane's live test): ONE verdict (Bid, Maybe, Skip and one line of why) on every tender, free for
  //    everyone, the same on every screen; frameworks never First pick; UK time everywhere; a region filter takes only notices
  //    that name the region; a job-size row on Find work; typed words narrow a search; no "Loading" or blank boxes; the
  //    signed-in state survives Back and a first tap; the Pro price says "not on sale yet" ──
  {
    const M = 'batch M: ', read = f => fs.readFileSync(path.join(APP, f), 'utf8');
    const R = {}; BS.route = (p, d) => { R[p] = d; }; BS.id = encodeURIComponent;
    const fresh = f => { const m = path.join(APP, 'js', 'screens', f + '.js'); delete require.cache[require.resolve(m)]; require(m); };
    const realAuth = BS.auth, prefsBefore = store['bs:prefs'], realNow = Date.now, locBefore = global.location;
    let signed = false;
    global.location = { hash: '#/', pathname: '/', search: '', origin: 'https://bidly.guru' };
    BS.auth = Object.assign({}, realAuth || {}, { ready: () => true, signedIn: () => signed, email: () => 'tester@example.test', needsConsent: () => false });
    ['find', 'overview', 'tender', 'brief', 'bids'].forEach(fresh);
    store['bs:prefs'] = JSON.stringify(P());
    // tenders and their short cards (as tools/bid_cards.py writes bid-cards.json)
    const tl = [T({ id: 'm1', title: 'Roof replacement at the school', value: 120000 }), T({ id: 'm2', title: 'Provision of Roofing Services', value: 240000, deadline: at(25), brief: { bid_or_skip: 'bid', summary: 'Worth going for.', reason: 'Steady work.' } }),
      T({ id: 'm3', title: 'Flat roof survey', value: 60000, deadline: at(9) }), T({ id: 'm4', title: 'Roof works in Wales', regions: ['Wales'] }), T({ id: 'm5', title: 'Big roof', value: 900000 }),
      T({ id: 'm6', title: 'Roof call-off', method: 'Call-off from a framework agreement' }), T({ id: 'm7', title: 'Roof, closing soon', deadline: ukDay(1) + 'T12:00:00Z' }), T({ id: 'm8', title: 'Roof, no region', regions: ['UK-wide'], value: 80000 }),
      T({ id: 'm9', title: 'Electrical rewire', trades: ['electrical'] }), T({ id: 'm10', title: 'Roof with no card' }), T({ id: 'm11', title: 'Kitchen refurbishment at the depot', trades: ['fit-out'], value: 30000, description: 'New kitchen units.' }),
      T({ id: 'm12', title: 'Office refurbishment', trades: ['fit-out'], value: 30000 })];
    const C = (verdict, why, o) => Object.assign({ verdict, why, cap: null, ng: false, confidence: 'medium', tier: 'range', rung: '2', method: 'ratio', range: [90000, 150000], mid: 120000, n: 14, est: 120000, shape: 'job', 'class': 'works', f: 'x' }, o || {});
    const cards = { m1: C('go', 'clear-price'), m2: C('maybe', 'framework', { cap: 15000, ng: true, shape: 'framework', tier: 'framework', range: null }), m3: C('maybe', 'not-works', { 'class': 'consultancy', tier: 'few', range: null, n: 4 }),
      m4: C('go', 'clear-price'), m5: C('go', 'clear-price'), m6: C('go', 'clear-price'), m7: C('go', 'clear-price'), m8: C('go', 'clear-price'), m9: C('go', 'clear-price'), m11: C('maybe', 'few-awards', { tier: 'few', n: 2, range: null }), m12: C('go', 'clear-price') };
    BS.data.tenders = BS.dedupe(tl); BS.data.latestPublished = BS.today(); BS.data['bid-cards'] = { cards };
    try {
      // 1. the one function and its rules
      const V = (id, p) => N.verdictOf(tl.find(t => t.id === id), p === undefined ? P() : p);
      ok(M + 'Bid when the trade, area, job size and time all fit (batch N), with how many similar awards there are to check a price against (no price band: that is Pro\u2019s)', V('m1').v === 'go' && V('m1').label === 'Bid' && V('m1').why === 'Fits your trade (roofing), area and job size, and closes in 20 days. 14 similar awards to check your price against.' && !/£/.test(V('m1').why));
      ok(M + 'a framework: Maybe, "A framework: jobs up to £15k each, with no work guaranteed", flagged "Framework, jobs up to £15k each" (batch M2: with no cap, "Framework, per-job value not published")', V('m2').v === 'maybe' && /^A framework: jobs up to £15k each, with no work guaranteed\./.test(V('m2').why) && V('m2').tag === 'Framework, jobs up to £15k each' && V('m2').framework && N.frameworkTag({}) === 'Framework, per-job value not published');
      ok(M + 'the member\u2019s profile lowers it to Skip, saying why: outside the area, outside the job size, not their trade; a call-off from an existing framework is Skip for everyone',
        V('m4').v === 'no-go' && V('m4').why === 'Wales is outside your area.' && V('m5').v === 'no-go' && V('m5').why === '£900k is outside your job size (£50k to £250k).' && V('m9').v === 'no-go' && /^It reads as electrical work, not one of your trades\.$/.test(V('m9').why) &&
        V('m6').v === 'no-go' && V('m6', null).v === 'no-go' && /only firms already on it can bid/.test(V('m6', null).why));
      ok(M + 'signed out it reads the notice alone (batch N: Maybe, saying the trades and area decide it; never a Bid for a visitor it knows nothing about)', ['m4', 'm5', 'm9'].every(id => V(id, null).v === 'maybe' && /Your trades and area decide the rest: set them for a Bid or Skip\.$/.test(V(id, null).why)));
      ok(M + 'closing in 2 days or less: a Bid becomes Maybe, "very little time"; closed: Skip; abroad: Skip', V('m7').v === 'maybe' && /^It closes tomorrow: very little time to prepare a bid\.$/.test(V('m7').why) &&
        N.verdict(T({ deadline: at(-1) }), C('go', 'clear-price'), null).v === 'no-go' && N.verdict(T({ overseas: 'Cyprus' }), C('go', 'clear-price'), null).why === 'The work appears to be outside the UK.');
      ok(M + 'no card (no similar-award signals yet): Maybe and says so, never a blank or a lock', V('m10').v === 'maybe' && /^No similar-award signals for this tender yet/.test(V('m10').why));
      {
        const dps = o => T(Object.assign({ method: 'Call-off from a dynamic purchasing system' }, o || {})), JOIN = /join the purchasing system first/;
        const vs = [N.verdict(dps(), C('go', 'clear-price'), null), N.verdict(dps(), C('go', 'clear-price'), P()), N.verdict(dps(), null, null), N.verdict(dps(), C('maybe', 'framework', { shape: 'framework', tier: 'framework' }), P()),
          N.verdict(dps({ method: 'Dynamic market' }), C('go', 'clear-price'), null), N.verdict(dps({ method: 'Below threshold - by reference to dynamic market' }), C('go', 'clear-price'), P())];
        const cb = N.canBid(dps(), P()), row = cb.rows.find(r => r.k === 'How to bid'), ck = N.checklist(dps()).map(x => x.id);
        const fw = N.verdict(T({ method: 'Call-off from a framework agreement' }), C('go', 'clear-price'), null);
        ok(M + 'a call-off from a dynamic purchasing system (or a dynamic market) is Maybe, "join the purchasing system first", never Skip for that alone: firms can join one; a framework call-off stays Skip',
          vs.every(v => v.v === 'maybe' && v.label === 'Maybe' && JOIN.test(v.why)) && fw.v === 'no-go' && /only firms already on it can bid/.test(fw.why) &&
          N.verdict(dps(), C('no-go', 'not-works'), null).v === 'no-go' && N.verdict(dps({ regions: ['Wales'] }), C('go', 'clear-price'), P()).v === 'no-go' &&
          N.method(dps()).s === 'check' && N.method(dps()).join === true && cb.state !== 'no' && row.s === 'check' && /join/i.test(row.why) && ck.indexOf('dps') >= 0 && ck.indexOf('fw') < 0 &&
          N.method(T({ method: 'Call-off from a framework agreement' })).s === 'no' && !N.method(T({ method: 'Call-off from a framework agreement' })).join, JSON.stringify(vs.map(v => [v.v, v.why])).slice(0, 300));
      }
      {
        const t4 = tl.find(t => t.id === 'm4'), was = signed;
        signed = false; const ns0 = N.nextStep(t4); signed = true; const ns1 = N.nextStep(t4); signed = was;
        ok(M + 'the next step follows the verdict the screen shows (BS.ui.verdict): signed out with a saved profile it does not say Skip under a Bid; signed in it says Skip and why',
          !!BS.ui && !/^Skip/.test(ns0) && /^Skip it unless.*Wales is outside your area\.$/.test(ns1), ns0 + ' | ' + ns1);
      }
      const allWhy = ['clear-price', 'go', 'framework', 'not-works', 'tight-budget', 'spread', 'unlike', 'no-ratio', 'few-awards', 'closed', 'abroad'];
      ok(M + 'every reason code tools/bid_cards.py writes has its own words (REASONS); a figure only from the short card', allWhy.every(w => { const t = N.cardWhy(C(w === 'go' ? 'go' : 'maybe', w, { 'class': 'consultancy', n: 5 })); return t && !/undefined|NaN/.test(t); }) &&
        new Set(allWhy.map(w => N.cardWhy(C('maybe', w, { 'class': 'consultancy', n: 5 })))).size === allWhy.length &&
        (() => { const py = fs.readFileSync(path.join(APP, '..', 'tools', 'bid_cards.py'), 'utf8'); const r = /REASONS = \(([^)]*)\)/.exec(py); return !!r && JSON.stringify(r[1].match(/"[a-z-]+"/g).map(x => x.slice(1, -1)).sort()) === JSON.stringify(allWhy.slice().sort()); })());
      ok(M + 'labels Bid / Maybe / Skip; its basis is the published notice (batch N), never a chance or probability of winning', N.VERDICT.go === 'Bid' && N.VERDICT.maybe === 'Maybe' && N.VERDICT['no-go'] === 'Skip' && N.BASIS === 'from the published notice' && /does not predict who will win/.test(N.VBASIS) && !/chance/i.test(N.VBASIS) &&
        !allJs().some(f => !/advisor\.js$/.test(f) && /win(ning)? (probability|chance)|chance of win(?!ning\.)|% chance/i.test(fs.readFileSync(f, 'utf8').replace(N.VBASIS, ''))));
      // 2. ONE verdict: every screen shows the same label and reason, from the same function
      const onCard = html => { const out = {}; for (const m of html.matchAll(/<article class="scard[^"]*" data-verdict="([^"]+)">[\s\S]*?<span class="vlabel">([^<]+)<\/span>[\s\S]*?<p class="vwhy">([^<]*)<\/p>(?:<h3>)?<a href="#\/t\/([^"]+)"/g)) out[decodeURIComponent(m[4])] = [m[1], m[2], m[3]]; return out; };
      const onTop = html => { const m = /<section class="verdict" id="verdict"[^>]*data-verdict="([^"]+)">[\s\S]*?<span class="vlabel">([^<]+)<\/span>[\s\S]*?<p class="vwhy" id="vwhy">([^<]*)<\/p>/.exec(html); return m ? [m[1], m[2], m[3]] : null; };
      const want = (id, p) => { const v = N.verdictOf(tl.find(t => t.id === id), p); return [v.v, v.label, BS.esc(v.why)]; };
      const ids = tl.map(t => t.id).filter(id => id !== 'm7');
      for (const who of ['signed out', 'signed in']) {
        signed = who === 'signed in'; const p = signed ? P() : null;
        const find = onCard(R['/find'].view({ params: {}, query: { t: '0', a: '0', tr: 'all', n: '60' }, path: '/find' }));
        const bad = [];
        ids.forEach(id => {
          const tp = onTop(R['/t/:id'].view({ params: { id }, query: {} })), br = onTop(R['/t/:id/brief'].view({ params: { id }, query: {} })), w = JSON.stringify(want(id, p));
          if (find[id] && JSON.stringify(find[id]) !== w) bad.push(id + ' card ' + JSON.stringify(find[id]));
          if (JSON.stringify(tp) !== w) bad.push(id + ' notice ' + JSON.stringify(tp));
          if (JSON.stringify(br) !== w) bad.push(id + ' brief ' + JSON.stringify(br));
        });
        ok(M + 'one verdict (' + who + '): the Find work card, the top of the notice page and the bid brief show the same label and reason for ' + ids.length + ' tenders (N.verdict)', !bad.length && Object.keys(find).length >= 8, bad.slice(0, 4).join(' | ') + ' / cards ' + Object.keys(find).length);
      }
      signed = true;
      store['bs:saved'] = JSON.stringify({ m1: { at: BS.today() }, m2: { at: BS.today() }, m3: { at: BS.today() }, m5: { at: BS.today() } });
      const home = R['/'].view({ params: {}, query: {}, path: '/' }), bids = R['/bids'].view({ params: {}, query: {} });
      const tile = {}; for (const m of home.matchAll(/<li data-verdict="([^"]+)"><a href="#\/t\/([^"]+)">[\s\S]*?<span class="vlabel">([^<]+)<\/span>[\s\S]*?<span class="small vwhy">([^<]*)<\/span>/g)) tile[decodeURIComponent(m[2])] = [m[1], m[3], m[4]];
      const myb = {}; for (const m of bids.matchAll(/<article class="scard bid[^"]*" data-verdict="([^"]+)">[\s\S]*?<span class="vlabel">([^<]+)<\/span>[\s\S]*?<p class="vwhy">([^<]*)<\/p><h3><a href="#\/t\/([^"]+)"/g)) myb[decodeURIComponent(m[4])] = [m[1], m[2], m[3]];
      const look = onCard(home.split('id="lookh"')[1] || '');
      ok(M + 'Home (the verdict tile and Look at first) and My bids show the same label and reason as the card and the notice', Object.keys(tile).length === 3 && Object.keys(tile).every(id => JSON.stringify(tile[id]) === JSON.stringify(want(id, P()))) &&
        Object.keys(myb).length === 4 && Object.keys(myb).every(id => JSON.stringify(myb[id]) === JSON.stringify(want(id, P()))) && Object.keys(look).length >= 1 && Object.keys(look).every(id => JSON.stringify(look[id]) === JSON.stringify(want(id, P()))), JSON.stringify([tile, myb, look]).slice(0, 400));
      ok(M + 'no second label anywhere: no "Matches", "Needs checking", "Doesn\u2019t look like a fit", "Worth a bid" or "Probably skip" in the app (the AI advisor\u2019s own wording aside)', !allJs().some(f => !/advisor\.js$/.test(f) && /\bMatches\b(?! the)|'Needs checking'|look like a fit|Worth a bid|Probably skip/.test(fs.readFileSync(f, 'utf8'))) && !/N\.STATE|verdictFor|sstate/.test(allJs().map(f => fs.readFileSync(f, 'utf8')).join('\n')), allJs().filter(f => /Worth a bid|Probably skip|look like a fit/.test(fs.readFileSync(f, 'utf8'))).join());
      const bv = R['/t/:id/brief'].view({ params: { id: 'm2' }, query: {} });
      ok(M + 'the bid brief\u2019s Our read shows the one verdict (Maybe for the framework), not the brief\u2019s own "bid"', /id="ourtag">Maybe<\/span>/.test(bv) && onTop(bv)[1] === 'Maybe' && !/id="ourtag">(Bid|bid)</.test(bv));
      ok(M + 'every screen that shows a verdict has bid-cards.json in its needs, so it is drawn with the page (Home, Find work, notice, brief, My bids)', ['/', '/find', '/t/:id', '/t/:id/brief', '/bids'].every(r => (R[r].needs || []).indexOf('bid-cards') >= 0));
      const tv = R['/t/:id'].view({ params: { id: 'm1' }, query: {} });
      ok(M + 'the notice page: the verdict comes before "Can I bid?" and the Nudge card, right under the facts (no scrolling), and Can I bid? has no label of its own', tv.indexOf('id="verdict"') > tv.indexOf('class="facts big"') && tv.indexOf('id="verdict"') < tv.indexOf('Can I bid?') && tv.indexOf('id="verdict"') < tv.indexOf('class="ncard"') && !/<div id="canbid"><span/.test(tv));
      signed = false;
      const tvo = R['/t/:id'].view({ params: { id: 'm1' }, query: {} });
      ok(M + 'signed out the notice page shows the verdict too, never a lock in its place (the lock is only on Can I bid?)', !!onTop(tvo) && tvo.indexOf('id="verdict"') < tvo.indexOf('data-lockbox') && /Signed in, it also checks your trade, area and job size\./.test(tvo));
      signed = true;
      // 3. frameworks: never First pick above a real job; Skip never picked; best first is Bid, Maybe, Skip
      const b = N.briefing(tl, P(), {});
      ok(M + 'First pick is a real job (not the £240k framework, which used to be picked), named, with its verdict; no Skip in the picks', b.pick && b.pick.t.id === 'm1' && b.pick.v.label === 'Bid' && b.fits.every(x => x.v.v !== 'no-go') &&
        /First pick: <a class="link" href="#\/t\/m1">Roof replacement at the school<\/a> \(Bid\), £120k, closes /.test(home), b.pick && b.pick.t.id);
      const only = N.briefing([tl[1], tl[2]], P(), {}), soonJob = N.briefing([tl[1], tl[6]], P(), {});
      ok(M + 'a framework is picked only when no real job fits: even a job closing tomorrow is picked before the framework (batch N: a survey is a Skip for a roofer, so it is never the pick)', only.pick && only.pick.t.id === 'm2' && soonJob.pick && soonJob.pick.t.id === 'm7', [only.pick && only.pick.t.id, soonJob.pick && soonJob.pick.t.id].join());
      const rk = N.rank(tl.filter(t => BS.isOpen(t)), P()).map(x => x.v.v);
      ok(M + 'ranking: every Bid before every Maybe before every Skip; within Maybe, jobs before frameworks', rk.join() === rk.slice().sort((a, c) => N.VRANK[a] - N.VRANK[c]).join() && (r => r.indexOf('m7') < r.indexOf('m2'))(N.rank(tl.filter(t => BS.isOpen(t)), P()).map(x => x.t.id)));
      // 4. UK time everywhere (Shane on 20 Dec in Canada saw "data of 21 Dec", "Closes tomorrow · 21 Dec", "Good evening")
      const at_ = iso => { const n = Date.parse(iso); Date.now = () => n; };
      at_('2026-12-21T01:30:00Z');   // 20 Dec, 17:30 in Vancouver; 21 Dec, 01:30 in the UK
      ok(M + 'today is the UK date (21 Dec at 01:30 UK time), whatever the phone\u2019s own clock zone', BS.today() === '2026-12-21' && BS.london().hour === 1);
      ok(M + 'days left are UK calendar days: a tender closing at 12:00 the same UK day "closes today", not "tomorrow" (it was hours rounded up)', BS.daysTo('2026-12-21T12:00:00Z') === 0 && N.daysText(BS.daysTo('2026-12-21T12:00:00Z')) === 'today' && BS.daysTo('2026-12-22T09:00:00Z') === 1 && BS.daysTo('2026-12-21') === 0 && BS.isOpen({ deadline: '2026-12-21' }));
      ok(M + 'the data\u2019s date is its UK day (05:30 UTC on 21 Dec is 21 Dec), and Home says it is UK time', BS.date('2026-12-21T05:30:16Z', true) === '21 Dec' && BS.date('2026-12-20T23:30:00Z', true) === '20 Dec' && /UK time\)/.test(read('js/screens/overview.js')));
      at_('2027-07-01T23:30:00Z');   // BST: 00:30 on 2 Jul in the UK
      ok(M + 'summer time: today is 2 Jul at 00:30 BST; a 10:00 UTC closing time shows as 11:00 UK time on the right day', BS.today() === '2027-07-02' && BS.dateTime('2027-07-02T10:00:00Z') === 'Fri 2 Jul 2027, 11:00' && BS.dateTime('2027-07-01T23:30:00Z') === 'Fri 2 Jul 2027, 00:30' && BS.date('2027-07-01T23:30:00Z') === '02 Jul 2027');
      ok(M + 'Home\u2019s greeting is by the UK hour (00:30 BST is morning)', /function hello\(\) \{ var h = BS\.london\(\)\.hour;/.test(read('js/screens/overview.js')) && BS.london().hour === 0 && !/new Date\(\)\.getHours\(\)/.test(allJs().map(f => fs.readFileSync(f, 'utf8')).join('\n')));
      ok(M + 'reminders and the "aim for" day count UK days', N.remindAt({ deadline: '2027-07-10T23:30:00Z' }, 3) === '2027-07-08' && N.aimDate('2027-07-10T23:30:00Z') === '2027-07-09');
      Date.now = realNow;
      // 5. a region filter takes only notices that name the region; Find work says how many name none
      ok(M + 'a notice that names no region is not in Scotland (it was in every region); and since batch O an award that names none is in no region either (BS.awardInRegion)', !BS.inRegion(tl[7], 'Scotland') && BS.inRegion(tl[0], 'Scotland') && BS.noRegion(tl[7]) && !BS.noRegion(tl[0]) &&
        !BS.awardInRegion({ regions: ['UK-wide'] }, 'Scotland') && BS.awardInRegion({ regions: ['Scotland'] }, 'Scotland') && !BS.awardInRegion({ regions: ['Wales'] }, 'Scotland') && !BS.awardInRegion({ regions: ['UK-wide'], overseas: 'Cyprus' }, 'Scotland'));
      const fv = R['/find'].view({ params: {}, query: {}, path: '/find' });
      ok(M + 'Find work with My area on leaves out the notice naming no region and says so, with a way to turn My area off', !/href="#\/t\/m8"/.test(fv) && /id="noregion">1 more open tender names no region, so My area leaves it out\. <a class="link y" href="[^"]*a=0[^"]*">Turn off My area<\/a>/.test(fv), (/id="noregion">[^<]*/.exec(fv) || [''])[0]);
      ok(M + 'a typed region search does the same', (v => !/href="#\/t\/m8"/.test(v) && /id="noregion">[^<]*a region search leaves/.test(v))(R['/find'].view({ params: {}, query: { ask: 'roofing in Scotland', t: '0', a: '0' }, path: '/find' })));
      // 6. job size on Find work (one at a time, z= in the address, like the other filters)
      signed = false;
      const cnt = v => +(/id="count" role="status">(\d+) open tender/.exec(v) || [])[1];
      const zs = R['/find'].view({ params: {}, query: { z: 's' }, path: '/find' }), zall = R['/find'].view({ params: {}, query: {}, path: '/find' });
      const zchips = v => [...v.matchAll(/<a class="schip" role="button" aria-pressed="(true|false)"(?: data-size="([a-z])")? href="([^"]+)">(?:)?([^<]*)</g)].map(m => ({ on: m[1] === 'true', z: m[2] || '', href: m[3] }));
      ok(M + 'a row of job sizes under the trades: Any size, up to £50k, £50k to £250k, £250k to £1m, over £1m', /<div class="schips tchips zchips" id="zchips" role="group" aria-label="Job size"><a class="schip" role="button" aria-pressed="true" href="[^"]*">Any size<\/a>/.test(zall) && /Up to £50k[\s\S]*£50k to £250k[\s\S]*£250k to £1m[\s\S]*Over £1m/.test(zall.split('id="zchips"')[1].split('</div>')[0]));
      ok(M + 'up to £50k lists only tenders with a value up to £50k, says so in the count line, and says how many publish no value', cnt(zs) === 2 && /href="#\/t\/m11"/.test(zs) && /href="#\/t\/m12"/.test(zs) && /2 open tenders up to £50k/.test(zs) && /id="novalue">/.test(zs) === tl.some(t => !t.value && BS.isOpen(t)) && /class="schip clear"/.test(zs), (/id="count"[^<]*/.exec(zs) || [''])[0]);
      ok(M + 'the size chip\u2019s link toggles it off (z=\'\'), other links keep it (z=s), and the trade chips count under it', /data-size="s" href="[^"]*"/.test(zs) && !/data-size="s" href="[^"]*z=s/.test(zs) && /data-size="m" href="[^"]*z=m/.test(zs) && /<a class="schip tchip all" role="button" aria-pressed="true" href="[^"]*z=s[^"]*">All trades<span class="n">2<\/span>/.test(zs));
      // 7. typed words narrow the search (the "kitchen" of "kitchen refurbishment" was dropped)
      const pk = N.parseAsk('kitchen refurbishment', BS.data.meta);
      ok(M + 'the reader keeps the words it does not turn into a filter: "kitchen refurbishment" is fit-out AND "kitchen"', N.isSearch(pk) && pk.f.trades.join() === 'fit-out' && pk.f.words.join() === 'kitchen' && N.filter(tl, pk.f, P()).map(t => t.id).join() === 'm11' && /mentioning “kitchen”/.test(N.readAs(pk).join(' · ')));
      ok(M + 'filler words never narrow: "Roofing under 150k in Scotland", "roofing jobs for small firms in Wales", "what closes this week"', ['Roofing under 150k in Scotland', 'roofing jobs for small firms in Wales', 'what closes this week', 'new roofing tenders near me'].every(q => !(N.parseAsk(q, BS.data.meta).f.words || []).length), ['Roofing under 150k in Scotland', 'roofing jobs for small firms in Wales', 'what closes this week', 'new roofing tenders near me'].map(q => (N.parseAsk(q, BS.data.meta).f.words || []).join('+')).join(' | '));
      ok(M + 'plain words match every word in any order ("depot kitchen" finds "Kitchen refurbishment at the depot")', N.filter(tl, { q: 'depot kitchen' }, P()).map(t => t.id).join() === 'm11' && N.filter(tl, { q: 'kitchen office' }, P()).length === 0);
      const fk = R['/find'].view({ params: {}, query: { ask: 'kitchen refurbishment' }, path: '/find' });
      ok(M + 'Find work narrows to it and says "mentioning kitchen"', cnt(fk) === 1 && /Nudge read this as:<\/b> Fit-out · mentioning “kitchen”/.test(fk), (/id="count"[^<]*/.exec(fk) || [''])[0]);
      // 8. wording: no closing date, cut titles, the price
      ok(M + '"Closing date not found: check the notice" wherever Bidly has none (never "Closes Not published", never a blank)', BS.ui.closes({ deadline: '' }) === 'Closing date not found: check the notice' && BS.ui.closesLine({ deadline: '' }) === 'closing date not found: check the notice' && !/Closes Not published|'No date'|No closing date given|Closing date not published/.test(allJs().map(f => fs.readFileSync(f, 'utf8')).join('\n')));
      ok(M + 'card titles wrap (no 3-line cut) and are cut only past N.NAME_MAX (140) characters', N.NAME_MAX === 140 && !/\.scard h3 \{[^}]*line-clamp/.test(read('css/base.css')));
      // 9. no "Loading" words and no blank boxes on first paint: skeletons where data is still coming
      ok(M + 'no "Loading published ..." words left: Home\u2019s award tiles, the price band box and Who won show grey skeleton bars, and the verdict tile is drawn with Home', !allJs().some(f => /Loading published award|Loading published awards/.test(fs.readFileSync(f, 'utf8'))) &&
        /U\.skeleton\(6\)/.test(read('js/screens/overview.js')) && /U\.suggestWait = function \(\) \{ return sbHead\(\) \+ U\.skeleton\(4\); \}/.test(read('js/ui.js')) && /id="p-won" hidden>' \+ U\.skeleton\(4\)/.test(read('js/screens/tender.js')) && /id="sbrows"/.test(home) && /\.skel \.skl \{[^}]*background: var\(--line\)/.test(read('css/base.css')));
      // 10. the signed-in state: nothing drawn before the account is read; a page from the back-forward cache is drawn again;
      //     the in-app Back goes back only to a Bidly screen
      const appJs = read('js/app.js');
      ok(M + 'a tap before the account is read draws nothing signed out: hashchange waits for boot, the first render follows it', /addEventListener\('hashchange', function \(\) \{ if \(!booted \|\| /.test(appJs) && appJs.indexOf('booted = true;') > appJs.indexOf('BS.auth.boot()') && appJs.indexOf('booted = true;') < appJs.lastIndexOf('render();'));
      ok(M + 'a page restored from the back-forward cache (the sign-up page left for Google) is drawn again for whoever is signed in now', /addEventListener\('pageshow', function \(e\) \{ if \(e\.persisted && booted\) render\(\); \}\)/.test(appJs));
      const hist = global.history; global.history = { state: null };
      const canBack = st => { global.history.state = st; return BS.canGoBack ? BS.canGoBack() : null; };
      ok(M + 'in-app Back goes back only from a second Bidly screen in this tab (history.state.bidly > 1); from the first (straight from Google or a link) it follows its own link', /if \(e\.target\.closest\('\[data-back\]'\) && BS\.canGoBack\(\)\)/.test(appJs) && !/history\.length > 1/.test(appJs) &&
        (typeof BS.canGoBack !== 'function' || (canBack(null) === false && canBack({ bidly: 1 }) === false && canBack({ bidly: 2 }) === true)));
      global.history = hist;
      // 11. the price, Free and Pro
      ok(M + 'the Pro price says "not on sale yet" beside it while payments are off (CAD kept: Shane\u2019s price), from config.json only', BS.billing.priceLabel() === 'CAD 12.99 a month, billed in Canadian dollars, not on sale yet' && /B\.priceLabel\(\)/.test(read('js/screens/plan.js')) && /pt = B\.priceLabel\(\)/.test(read('js/billing.js')));
      // 12. tokens only
      const css = read('css/base.css');
      ok(M + 'the verdict chip, its line, the framework flag and the skeletons use tokens only (state colours for Bid, Maybe, Skip)', /\.vchip\.go \{ color: var\(--ok\); background: var\(--ok-bg\); border-color: var\(--ok-line\); \}/.test(css) && /\.vchip\.maybe \{ color: var\(--check\)/.test(css) && /\.vchip\.no-go \{ color: var\(--no\)/.test(css) &&
        !/#[0-9a-f]{3,8}\b|rgba?\(/i.test((css.split('/* Nudge\u2019s verdict (batch M)')[1] || 'x').split('/* Tender cards */')[0]));
    } catch (e) { ok(M + 'the batch M checks ran to the end', false, e.stack); }
    Date.now = realNow; global.location = locBefore; delete BS.data['bid-cards']; delete store['bs:saved'];
    BS.auth = realAuth; BS.data.tenders = []; if (prefsBefore == null) delete store['bs:prefs']; else store['bs:prefs'] = prefsBefore;
  }

  // ── batch M3 (21 Dec 2026): data trust (tester 5). Award values in one wording (a framework's ceiling is never a value),
  //    the award list's order and search, related awards by trade and size, company totals that equal their rows, likely
  //    competitors by trade, the map's own scope and total note, the labour labels, used equipment's overseas line, the
  //    Free plan's sentence. The export's side (duplicates, companies, trades, dates) is tools/test_batch_m3.py. ──
  {
    const M = 'batch M3: ', read = f => fs.readFileSync(path.join(APP, f), 'utf8');
    const R = {}; BS.route = (p, d) => { R[p] = d; };
    const fresh = f => { const m = path.join(APP, 'js', f + '.js'); delete require.cache[require.resolve(m)]; require(m); };
    const realRefilter = BS.refilter, realSet = BS.set, prefsBefore = store['bs:prefs'], realCfg = BS.config, realAuth = BS.auth;
    BS.auth = { ready: () => true, signedIn: () => false, changed() {}, email: () => '' };
    BS.config = JSON.parse(read('config.json'));
    fresh('billing');
    ['awards', 'companies', 'map', 'costs', 'used'].forEach(f => fresh('screens/' + f));
    const view = (p, params, q) => R[p].view({ params: params || {}, query: q || {} });
    const A = (id, o) => Object.assign({ id, title: 'Award ' + id, buyer: 'Fife Council', buyer_id: 'fife', regions: ['Scotland'], trades: ['roofing'], value: 100000, counted: true, framework: false,
      date: '2026-11-01', suppliers: ['Roof Co Ltd'], supplier_ids: ['roof-co'], url: 'https://www.find-tender.service.gov.uk/Notice/' + id, overseas: '' }, o || {});
    try {
      // 1. one wording for an award's value
      ok(M + 'a value, a framework ceiling and no value: "£100,000", "Framework ceiling £3bn", "Value not published"; never a dash',
        BS.awardValueText(A('v')) === '£100,000' && BS.awardValueText(A('f', { value: 3e9, framework: true, counted: false }), true) === 'Framework ceiling £3bn' &&
        BS.awardValueText(A('n', { value: null, counted: false })) === 'Value not published' && BS.awardMoney(A('n', { value: null })) === 'Value not published');
      const noDash = ['js/screens/awards.js', 'js/screens/companies.js', 'js/screens/buyers.js', 'js/screens/intel.js', 'js/reader.js'].filter(f => /'£—'|£—</.test(read(f)));
      ok(M + 'no award screen writes "£—" for a missing value (awards, companies, buyers, Intelligence, the Ask reader)', !noDash.length, noDash.join());
      ok(M + 'how a value stands in a winner\'s total: own, ceiling, shared, unpublished, other (as tools/export_data.py share_kind)',
        BS.shareKind(A('a')) === 'own' && BS.shareKind(A('b', { framework: true, counted: false })) === 'ceiling' && BS.shareKind(A('c', { suppliers: ['X', 'Y'], supplier_ids: ['x', 'y'] })) === 'shared' &&
        BS.shareKind(A('d', { value: null, counted: false })) === 'unpublished' && BS.shareKind(A('e', { counted: false })) === 'other' &&
        /def share_kind/.test(fs.readFileSync(path.join(APP, '..', 'tools', 'export_data.py'), 'utf8')));
      // 2. the award list: its order, ceilings out of value sorting and value filters, the search button and live search
      store['bs:prefs'] = JSON.stringify({}); BS.data.buyers = [];
      const realSince = BS.billing.awardSince; BS.billing.awardSince = () => null;   // Pro's whole record here; Free's line is checked below
      const list = [A('old', { date: '2025-03-01' }), A('new', { date: '2026-12-01' }), A('fw', { date: '2026-06-01', value: 3e9, framework: true, counted: false }), A('mid', { date: '2026-06-01', value: 400000 })];
      BS.data.awards = list.slice();
      store['bs:awardFilters'] = JSON.stringify({});
      const order = v => Array.from(v.matchAll(/data-go="\/award\/([a-z0-9]+)"/g), m => m[1]).join();
      const first = order(view('/awards'));
      BS.data.awards = list.slice().reverse();
      ok(M + 'the list is Latest first by default, whatever order the awards came in (a first visit and a reload agree)', first === 'new,fw,mid,old' && order(view('/awards')) === first, first + ' / ' + order(view('/awards')));
      store['bs:awardFilters'] = JSON.stringify({ sort: 'value' });
      ok(M + 'Highest value: a GBP 3bn framework ceiling is not sorted as a value (it comes after every real value)', order(view('/awards')) === 'mid,new,old,fw', order(view('/awards')));
      store['bs:awardFilters'] = JSON.stringify({ value: '1000000-' });
      ok(M + 'the "Over £1m" filter does not take a framework ceiling as a value', !/data-go="\/award\/fw"/.test(view('/awards')));
      store['bs:awardFilters'] = JSON.stringify({});
      const av = view('/awards');
      ok(M + 'the award card says "Framework ceiling £3,000,000,000" and the sort says ceilings come last', /Award value: <b>Framework ceiling £3,000,000,000<\/b>/.test(av) && /Sort: Highest value \(ceilings last\)/.test(av));
      ok(M + 'the search has a visible Search button (a submit button inside the search form)', /<form id="as" class="srow" role="search">[\s\S]*?<button class="btn y" type="submit" id="asgo">Search<\/button><\/form>/.test(av));
      // live search: typing then a pause applies the words without Enter, and keeps the focus
      const handlers = {}, sets = [], q = { value: '', focus() { q.focused = true; }, setSelectionRange() {}, addEventListener: (k, f) => { handlers['q:' + k] = f; } };
      const node = { addEventListener: (k, f) => { handlers[k] = f; }, querySelector: s => s === '#q' ? q : { addEventListener: (k, f) => { handlers[s + ':' + k] = f; } }, querySelectorAll: () => [] };
      let refilters = 0; BS.refilter = () => { refilters++; }; BS.set = (k, v) => { sets.push([k, JSON.parse(JSON.stringify(v))]); realSet(k, v); };
      const onPageBefore = document.body.contains; document.body.contains = () => true; const activeBefore = document.activeElement; document.activeElement = q;
      const timers = [], realST = global.setTimeout, realCT = global.clearTimeout;
      global.setTimeout = (f, ms) => { const t = { f, ms, on: true }; timers.push(t); return t; }; global.clearTimeout = t => { if (t) t.on = false; };
      const tick = ms => timers.filter(t => t.on && t.ms <= ms).forEach(t => { t.on = false; t.f(); });
      R['/awards'].mount(node, { params: {}, query: {} });
      q.value = 'roof'; handlers['q:input']();
      const beforeWait = refilters; tick(BS.AWARD_SEARCH_MS);
      ok(M + 'typing in the award search applies the words after a short pause (' + BS.AWARD_SEARCH_MS + ' ms), without Enter', BS.AWARD_SEARCH_MS <= 500 && beforeWait === 0 && refilters === 1 && sets.some(s => s[0] === 'awardFilters' && s[1].q === 'roof'));
      q.focused = false; R['/awards'].mount(node, { params: {}, query: {} });
      ok(M + 'after the redraw the search box has the focus again', q.focused === true);
      document.body.contains = onPageBefore; document.activeElement = activeBefore; BS.refilter = realRefilter; BS.set = realSet; global.setTimeout = realST; global.clearTimeout = realCT;
      // 3. the Free plan's sentence has its subject
      BS.billing.awardSince = () => '2025-12-21';
      const fv = view('/awards');
      ok(M + 'Free plan line: "The Pro plan searches every award Bidly holds. See the plans." (no sentence that starts with a link)', /id="freehist">Free plan: awards from 21 Dec 2025 on \(the last 12 months\)\. The Pro plan searches every award Bidly holds\. <a class="link y" href="#\/plan">See the plans<\/a>\.<\/p>/.test(fv) && !/<\/a> searches/.test(fv), (fv.match(/id="freehist">[^]*?<\/p>/) || [''])[0]);
      BS.billing.awardSince = realSince;
      // 4. award details: a ceiling says so; related awards share trade, size and area
      BS.data.awards = [A('me', { value: 200000 }), A('near', { value: 500000, date: '2026-10-01' }), A('far', { value: 5e6 }), A('elec', { trades: ['electrical'] }), A('wales', { regions: ['Wales'] }),
        A('fw1', { value: 2e7, framework: true, counted: false }), A('fw2', { value: 9e8, framework: true, counted: false, date: '2026-09-01' }), A('nov', { value: null, counted: false }),
        A('same', { url: 'https://www.find-tender.service.gov.uk/Notice/me' })];
      const rel = (id) => BS.relatedAwards(BS.byId('awards', id), BS.data.awards).map(x => x.id).join();
      ok(M + 'related awards: same trade, area and size (within 3x), latest first; never the award itself or another row of its notice', rel('me') === 'near', rel('me'));
      ok(M + 'related awards: a framework only with frameworks; an award with no value only with others without one', rel('fw1') === 'fw2' && rel('nov') === '', rel('fw1') + ' / ' + rel('nov'));
      const dv = view('/award/:id', { id: 'fw1' });
      ok(M + 'award details: a framework says "Framework ceiling £20,000,000" and that it is shared by every winner, in no total', /Framework ceiling £20,000,000/.test(dv) && /id="aceil"/.test(dv) && /adds it to no total/.test(dv));
      ok(M + 'award details: no value says "Value not published"; related awards say what they share', /Value not published/.test(view('/award/:id', { id: 'nov' })) && /id="relwhy"[^>]*>Latest awards worth £67k to £600k in the same trade \(Roofing\) and area\./.test(view('/award/:id', { id: 'me' })));
      // 5. a company: its total equals its rows; why the rest are not in it; competitors by trade, never itself
      BS.data.awards = [A('o1', { value: 150000 }), A('o2', { value: 50000, date: '2022-05-01' }), A('c1', { value: 1.5e7, framework: true, counted: false }), A('c2', { value: 1.5e7, framework: true, counted: false }),
        A('sh', { value: 300000, suppliers: ['Roof Co Ltd', 'Other Ltd'], supplier_ids: ['roof-co', 'other'] }), A('nv', { value: null, counted: false }),
        A('r1', { suppliers: ['Slate Ltd'], supplier_ids: ['slate'] }), A('r2', { suppliers: ['Slate Ltd'], supplier_ids: ['slate'] }), A('r3', { suppliers: ['Tile Ltd'], supplier_ids: ['tile'] }),
        A('t1', { trades: ['landscaping'], suppliers: ['Tree Co'], supplier_ids: ['tree'] }), A('t2', { trades: ['landscaping'], suppliers: ['Arbor Ltd'], supplier_ids: ['arbor'] }), A('t3', { trades: ['landscaping'], suppliers: ['Arbor Ltd'], supplier_ids: ['arbor'] })];
      BS.data.suppliers = [{ id: 'roof-co', name: 'Roof Co Ltd', awards: 6, total: 200000, counted: 2, ceilings: 2, shared: 1, unpublished: 1, first: '2022-05-01', last: '2026-11-01', trades: [['roofing', 6]], regions: [['Scotland', 6]], buyers: [['Fife Council', 6]] },
        { id: 'tree', name: 'Tree Co', awards: 1, total: 100000, counted: 1, ceilings: 0, shared: 0, unpublished: 0, first: '2026-11-01', last: '2026-11-01', trades: [['landscaping', 1]], regions: [['Scotland', 1]], buyers: [['Fife Council', 1]] },
        { id: 'city', name: 'City Gate Ltd', awards: 2, total: 0, counted: 0, ceilings: 2, shared: 0, unpublished: 0, first: '2026-01-01', last: '2026-02-01', trades: [], regions: [], buyers: [] }];
      const cv = view('/company/:id', { id: 'roof-co' }, { v: 'overview' }), sums = BS.companySums(BS.data.awards.filter(a => a.supplier_ids.indexOf('roof-co') >= 0));
      ok(M + 'company header total = the sum of the rows it won alone with a counted value (£200k from 2), the same as the export\'s total', /id="ctotal">£200k</.test(cv) && sums.total === 200000 && sums.counted === 2 && BS.data.suppliers[0].total === sums.total, JSON.stringify(sums));
      ok(M + 'company: says which rows are not in the total and why, the period, and that the Free limit is the award search\'s only', /Not in it: 2 framework ceilings, 1 shared award, 1 with no published value\./.test(cv) && /These are all 6 awards Bidly holds for it, 01 May 2022 to 01 Nov 2026 \(the Free plan\u2019s 12-month limit is on the Award history search only\)\./.test(cv), (cv.match(/id="cperiod">[^<]*/) || [''])[0]);
      const ah = view('/company/:id', { id: 'roof-co' }, { v: 'awards' });
      ok(M + 'company rows: a ceiling row says "Framework ceiling £15m" and "framework ceiling, not in the total"; a shared row says so; no dash', /Framework ceiling £15m<\/b><span class="tiny muted">framework ceiling, not in the total/.test(ah) && /shared by several winners, not in the total/.test(ah) && !/£—/.test(ah));
      ok(M + 'likely competitors: the most frequent other winners of the company\'s main trade in its main region, never itself', BS.companyRivals('roof-co', 'roofing', 'Scotland', BS.data.awards).map(r => r.id).join() === 'slate,other,tile' && /Slate Ltd \(2\)/.test(cv) && !/>Roof Co Ltd \(/.test(cv));
      ok(M + 'likely competitors differ by trade: a tree company gets landscaping winners, not roofers', BS.companyRivals('tree', 'landscaping', 'Scotland', BS.data.awards).map(r => r.id).join() === 'arbor');
      BS.data.awards.push(A('cg1', { value: 1.5e7, framework: true, counted: false, suppliers: ['City Gate Ltd'], supplier_ids: ['city'] }), A('cg2', { value: 1.5e7, framework: true, counted: false, suppliers: ['City Gate Ltd'], supplier_ids: ['city'] }));
      const cgv = view('/company/:id', { id: 'city' }, { v: 'overview' });
      ok(M + 'company with no award of its own: "Framework places only" in the header and "No award this company won alone has a published value, so there is no total. Its awards: 2 framework ceilings."', /id="ctotal">Framework places only</.test(cgv) && /No award this company won alone has a published value, so there is no total\. Its awards: 2 framework ceilings\./.test(cgv), (cgv.match(/id="cperiod">[^<]*/) || [''])[0]);
      const cl = view('/companies');
      ok(M + 'Companies list: a company with only framework places says so, never "£—"', /City Gate Ltd[\s\S]*?Framework places only/.test(cl) && !/£—/.test(cl));
      // 6. the map: the profile's own region and trades by default; the total note; untagged notices left out
      BS.data.meta = Object.assign({}, BS.data.meta); BS.data.regions = { regions: [], credit: 'Contains OS data' };
      BS.data.tenders = [{ id: 't1', title: 'Roof repairs', regions: ['Scotland', 'North East'], trades: ['roofing'], deadline: '2099-01-01', published: '2026-12-01', buyer_kind: 'Councils', overseas: '' },
        { id: 't2', title: 'Training for Mobile Device Repair', regions: ['Scotland'], trades: [], deadline: '2099-01-01', published: '2026-12-01', buyer_kind: 'Other', overseas: '' },
        { id: 't3', title: 'Gearbox Removal', regions: ['North East'], trades: ['design-surveying'], deadline: '2099-01-01', published: '2026-12-01', buyer_kind: 'Other', overseas: '' }];
      store['bs:prefs'] = JSON.stringify(P({ trades: ['roofing'], areas: ['North East'], home: 'North East' }));
      const sc = BS.mapScope({}), mv = view('/find/map');
      ok(M + 'map: opens on the profile\'s own region and trades ("Your trades"), not the busiest region or every notice', sc.region === 'North East' && sc.trade === 'mine' && sc.trades.join() === 'roofing' && /Selected region: North East \(England\)/.test(mv) && /<option value="mine" selected>Your trades<\/option>/.test(mv) && !/Gearbox Removal|Mobile Device Repair/.test(mv));
      ok(M + 'map: the note beside the totals says they add up to more than the open tenders, and why', /id="mtotal"[^>]*>The region numbers add up to 2 because a tender that names several regions is counted in each; 1 open tender is in your trades \(Roofing\), of 3 open in all\./.test(mv), (mv.match(/id="mtotal"[^>]*>[^<]*/) || [''])[0]);
      store['bs:prefs'] = JSON.stringify({});
      const mall = view('/find/map', {}, { trade: 'all' });
      ok(M + 'map, all trades: a notice with no trade tag (training, IT) is left out and counted in the note', BS.mapScope({}).trade === 'all' && !/Mobile Device Repair/.test(mall) && /1 open notice whose trade Bidly could not tell is left out: /.test(mall));
      // 7. labour: what is compared with what; no charge-out range without a source
      BS.data.labour = { rows: [{ code: '5314', name: 'Roofers, roof tilers and slaters', trade: 'roofing', median: 16, p25: 14, p75: 19 }], source: 'ONS ASHE', licence: 'OGL', url: 'https://www.ons.gov.uk/', edition: '2026 provisional', released: '2026-10-22' };
      BS.labourEdition(BS.data.labour);
      const lv = view('/costs/labour');
      ok(M + 'labour: the figure is "ONS employee pay (median)", the box is "Your charge-out rate", and the page says it has no source for charge-out rates', /ONS employee pay \(median\)/.test(lv) && /Your charge-out rate/.test(lv) && /id="l-nocharge"><b>No charge-out rates here\.<\/b> Bidly has no published source/.test(lv.replace(/<span>/g, '')) && !/Benchmark rate|>Day rate</.test(lv));
      // 8. used equipment: overseas listings and another currency said plainly; the name in lower case
      const uv = view('/costs/used');
      ok(M + 'used equipment: every link says results may be overseas and not in £; the page names Canada or the US and CA$ or US$, and shows a tag', /they may be overseas and not priced in £\./.test(BS.USED_NOT_UK) && /listings may be in Canada or the US and priced in CA\$ or US\$, not in pounds/.test(uv) && /id="usedabroad">May show overseas listings, not in £</.test(uv) && uv.indexOf(BS.USED_NOT_UK) > 0 && BS.usedBonus().indexOf(BS.USED_NOT_UK) > 0 && BS.usedCard().indexOf(BS.USED_NOT_UK) > 0);
      ok(M + 'used equipment: the name is written in lower case in the screen\'s title and text', !/Early ?[Bb]urd|EARLY ?BURD/.test(read('js/screens/used.js')) && /early(burd)/.test(R['/costs/used'].title));
      // 9. the build
      ok(M + 'build 20261228-2 on every file address in index.html', (read('index.html').match(/\?v=20261228-2"/g) || []).length > 40 && !/\?v=(?!20261228-2")/.test(read('index.html')) && /data-version="20261228-2"/.test(read('index.html')));
    } catch (e) { ok(M + 'the batch M3 checks ran to the end', false, e.stack); }
    BS.refilter = realRefilter; BS.set = realSet; BS.config = realCfg; BS.auth = realAuth;
    if (prefsBefore == null) delete store['bs:prefs']; else store['bs:prefs'] = prefsBefore;
    delete store['bs:awardFilters']; BS.data.awards = []; BS.data.suppliers = []; BS.data.tenders = [];
  }

  // ── batch M2 (21 Dec 2026): the phone-check defects after batch M3, and tester 4's first visit (BATCH-M2-BRIEF.md items
  //    1-10). The export's side (company spellings, "The" buyers, tender trades) is tools/test_batch_m2.py; the tagger's is
  //    the service's tests/test_trades_m2.py. ──
  {
    const M = 'batch M2: ', read = f => fs.readFileSync(path.join(APP, f), 'utf8');
    const R = {}; BS.route = (p, d) => { R[p] = d; }; BS.id = encodeURIComponent;
    const fresh = f => { const m = path.join(APP, 'js', f + '.js'); delete require.cache[require.resolve(m)]; require(m); };
    const sess = {}; const sessBefore = global.sessionStorage;
    global.sessionStorage = { getItem: k => (k in sess ? sess[k] : null), setItem: (k, v) => { sess[k] = String(v); }, removeItem: k => { delete sess[k]; } };
    const realAuth = BS.auth, prefsBefore = store['bs:prefs'], realCfg = BS.config, locBefore = global.location, metaBefore = BS.data.meta;
    let signed = false;
    global.location = { hash: '#/', pathname: '/', search: '', origin: 'https://bidly.guru' };
    BS.auth = Object.assign({}, realAuth || {}, { ready: () => true, signedIn: () => signed, email: () => 'tester@example.test', needsConsent: () => false, consent: () => ({ at: '2026-12-20T09:00:00Z' }) });
    BS.config = JSON.parse(read('config.json'));
    fresh('billing'); fresh('examples'); if (!BS.donut) fresh('charts');
    ['find', 'map', 'awards', 'buyers', 'companies', 'tender', 'pages', 'splash', 'plan', 'more', 'setup', 'overview'].forEach(f => fresh('screens/' + f));
    const view = (p, params, q) => R[p].view({ params: params || {}, query: q || {}, path: p });
    try {
      BS.data.meta = Object.assign({}, metaBefore, { sources: [['Find a Tender', 'https://www.find-tender.service.gov.uk/'], ['Contracts Finder', 'https://www.contractsfinder.service.gov.uk/'], ['Public Contracts Scotland', 'https://www.publiccontractsscotland.gov.uk/']],
        trades: [['roofing', 'Roofing'], ['groundworks', 'Groundworks & concrete'], ['electrical', 'Electrical'], ['lifts', 'Lifts & escalators'], ['design-surveying', 'Design, surveying & consultancy']], licence: 'OGL', counts: { awards: 1, buyers: 1, suppliers: 1 } });
      // 1. #/find?q= searches, as ask= does
      BS.data.tenders = BS.dedupe([T({ id: 'q1', title: 'Roofing framework for schools' }), T({ id: 'q2', title: 'Kitchen refit', trades: ['fit-out'] })]); BS.data['bid-cards'] = { cards: {} };
      const fq = view('/find', {}, { q: 'framework' }), fa = view('/find', {}, { ask: 'framework' });
      const ids = h => Array.from(h.matchAll(/href="#\/t\/([a-z0-9]+)"/g), m => m[1]).filter((x, i, a) => a.indexOf(x) === i).join();
      ok(M + '#/find?q=framework searches the word, as #/find?ask=framework does (the box shows it, the list is narrowed)', /id="fq"[^>]*value="framework"/.test(fq) && ids(fq) === 'q1' && ids(fq) === ids(fa), ids(fq) + ' / ' + ids(fa));
      // 2. the map's total says what it counts (63 roofing vs 623 in all)
      const allT = { trade: 'all', trades: [] }, mine = { trade: 'mine', trades: ['roofing'] }, one = { trade: 'groundworks', trades: ['groundworks'] };
      ok(M + 'map note, your trades: "...; 63 open tenders are in your trades (Roofing), of 623 open in all."', BS.mapTotalNote(95, 63, 0, mine, 623) === 'The region numbers add up to 95 because a tender that names several regions is counted in each; 63 open tenders are in your trades (Roofing), of 623 open in all.', BS.mapTotalNote(95, 63, 0, mine, 623));
      ok(M + 'map note, one trade and all trades: "are Groundworks & concrete work"; "have a trade tag, of 623 open in all" with the untagged ones counted; "in all" when they are the same',
        /; 76 open tenders are Groundworks & concrete work, of 623 open in all\.$/.test(BS.mapTotalNote(90, 76, 0, one, 623)) && /; 580 open tenders have a trade tag, of 623 open in all\. 43 open notices whose trade Bidly could not tell are left out: some are not building work, some give too little to tell\. They are in Find work\.$/.test(BS.mapTotalNote(877, 580, 43, allT, 623)) &&
        /; 623 open tenders in all\.$/.test(BS.mapTotalNote(900, 623, 0, allT, 623)) && /; 1 open tender is in your trades/.test(BS.mapTotalNote(1, 1, 0, mine, 5)));
      // 3. award search by whole words (or their start): "roof" never finds "Mammal proof"
      ok(M + 'search words match the start of a word: "roof" finds Roofing and Re-roof, not "Mammal proof"; every word typed must match; & is and',
        BS.wordsMatch('Roofing works', 'roof') && BS.wordsMatch('School re-roof', 'roof') && !BS.wordsMatch('Mammal proof fencing', 'roof') && !BS.wordsMatch('Waterproofing', 'roof') &&
        BS.wordsMatch('Fife Council roof repairs', 'fife roof') && !BS.wordsMatch('Fife Council roof repairs', 'fife glazing') && BS.wordsMatch('M&E works', 'm and e') && BS.wordsMatch('Caf\u00e9 roof', 'cafe') && BS.wordsMatch('anything', '  '));
      const realSince = BS.billing.awardSince; BS.billing.awardSince = () => null; BS.data.buyers = [];
      BS.data.awards = [{ id: 'r1', title: 'Roofing repairs', buyer: 'Fife Council', buyer_id: 'fife-council', regions: ['Scotland'], trades: ['roofing'], value: 1e5, counted: true, framework: false, date: '2026-11-01', suppliers: ['A Ltd'], supplier_ids: ['a'], url: 'https://x/1' },
        { id: 'r2', title: 'Mammal proof fencing', buyer: 'Fife Council', buyer_id: 'fife-council', regions: ['Scotland'], trades: ['fencing'], value: 2e4, counted: true, framework: false, date: '2026-11-02', suppliers: ['B Ltd'], supplier_ids: ['b'], url: 'https://x/2' }];
      store['bs:awardFilters'] = JSON.stringify({ q: 'roof' });
      const av = view('/awards');
      ok(M + 'Past awards: searching "roof" lists "Roofing repairs" and not "Mammal proof fencing"', /data-go="\/award\/r1"/.test(av) && !/data-go="\/award\/r2"/.test(av));
      delete store['bs:awardFilters']; BS.billing.awardSince = realSince;
      // 4. Back from a buyer or a company in one press: the tabs inside the page replace the history entry
      BS.data.buyers = [{ id: 'highland-council', name: 'Highland Council', kind: 'Councils', awards: 2, total: 1e5, counted: 1, open_tenders: 0, trades: [['roofing', 1]], trade_value: [['roofing', 1e5]], regions: [['Scotland', 2]], by_year: [['2026', 1e5]] }];
      const bv = view('/buyer/:id', { id: 'highland-council' }, { v: 'overview' });
      const tabs = (bv.match(/<div class="seg four ptabs">[\s\S]*?<\/div>/) || [''])[0];
      ok(M + 'buyer page: its four tabs and its two "history" links replace the history entry (data-replace), so one Back leaves the buyer', (tabs.match(/<a data-replace href="#\/buyer\/highland-council\?v=/g) || []).length === 4 && (bv.match(/class="card tight" data-replace href=/g) || []).length === 2);
      ok(M + 'company page: its four tabs replace the history entry too', /<a data-replace href="#' \+ base \+ '\?v=' \+ t\[0\]/.test(read('js/screens/companies.js')));
      const app = read('js/app.js');
      ok(M + 'the router: a data-replace link replaces the entry and keeps the depth Back reads; the browser\u2019s own scroll restoring is off; scrolling while a page changes is not kept as its place; Back never scrolls past the end of the page',
        /var rp = e\.target\.closest\('a\[data-replace\]'\)/.test(app) && /BS\.replaceTo\(rp\.getAttribute\('href'\)\)/.test(app) && /if \(replacing\) \{ replacing = false; try \{ history\.replaceState\(\{ bidly: depth \|\| 1 \}/.test(app) &&
        /history\.scrollRestoration = 'manual'/.test(app) && /if \(!settling\) scrolls\[location\.hash\] = window\.scrollY/.test(app) && /BS\.backScroll\(scrolls\[location\.hash\], document\.documentElement\.scrollHeight, window\.innerHeight\)/.test(app));
      // app.js run once in a stand-in page (its start waits for DOMContentLoaded, which never comes here)
      const docBefore = global.document, saved = { route: BS.route, routes: BS.routes, start: BS.start, go: BS.go, redraw: BS.redraw, canGoBack: BS.canGoBack, replaceTo: BS.replaceTo, isWide: BS.isWide, VERSION: BS.VERSION, id: BS.id };
      global.document = Object.assign(Object.create(docBefore || {}), { documentElement: { getAttribute: () => '20261228-2' }, addEventListener: () => {} });
      delete require.cache[require.resolve(path.join(APP, 'js', 'app.js'))]; require(path.join(APP, 'js', 'app.js'));
      const backScroll = BS.backScroll;
      global.document = docBefore; Object.assign(BS, saved);
      BS.backScroll = backScroll;
      ok(M + 'Back puts the list where it was, but never past the end of the page drawn now (no blank screen below the last card)', BS.backScroll(3482, 9124, 844) === 3482 && BS.backScroll(3482, 2000, 844) === 1156 && BS.backScroll(500, 300, 844) === 0 && BS.backScroll(undefined, 2000, 844) === 0);
      // 5. frameworks flagged the same way everywhere: "Framework" and the per-job figure or that none is published; "Ceiling", not "Value"
      const fwT = T({ id: 'fw1', title: 'Remedial Damp Works Framework Agreement', value: 8e6 }), fwC = T({ id: 'fw2', title: 'Roofing framework with a cap', value: 3e6 }), job = T({ id: 'j1', title: 'Roof Edge Protection', value: null });
      BS.data.tenders = BS.dedupe([fwT, fwC, job]);
      BS.data['bid-cards'] = { cards: { fw1: { verdict: 'maybe', why: 'framework', cap: null, ng: false, shape: 'framework', tier: 'framework' }, fw2: { verdict: 'maybe', why: 'framework', cap: 15000, ng: true, shape: 'framework', tier: 'framework' }, j1: { verdict: 'maybe', why: 'few-awards', n: 2, shape: 'job', tier: 'few' } } };
      const c1 = BS.ui.card(fwT), c2 = BS.ui.card(fwC), c3 = BS.ui.card(job);
      ok(M + 'framework cards: "Framework, per-job value not published" or "Framework, jobs up to £15k each"; the figure is a "Ceiling"; a single job has no flag and a "Value"',
        /class="tag outline fwtag">Framework, per-job value not published</.test(c1) && /<dt>Ceiling<\/dt><dd>£8m<\/dd>/.test(c1) && /class="tag outline fwtag">Framework, jobs up to £15k each</.test(c2) && /<dt>Ceiling<\/dt><dd>£3m<\/dd>/.test(c2) &&
        !/fwtag/.test(c3) && /<dt>Value<\/dt><dd>Not published<\/dd>/.test(c3), c1.slice(0, 400));
      const tp = view('/t/:id', { id: 'fw1' });
      ok(M + 'framework notice page: the same flag at the top and "Ceiling £8,000,000" in its facts', /id="fwtag">Framework, per-job value not published</.test(tp) && /<dt>Ceiling<\/dt><dd>£8,000,000<\/dd>/.test(tp));
      // 6. one-line meanings on a tap: CPV, framework call-off, open procedure
      const tq = view('/t/:id', { id: 'j1' }).replace(/\s+/g, ' ');
      const tc = BS.data.tenders.find(t => t.id === 'j1'); tc.cpv = '45260000';
      const tw = view('/t/:id', { id: 'j1' });
      ok(M + 'notice page: "Procedure: Open procedure" and "Work code: CPV 45260000" open a one-line meaning on a tap (no script: <details>)', /id="nwords"/.test(tw) && /<details class="gloss" data-gloss="open"><summary>Open procedure/.test(tw) && /<details class="gloss" data-gloss="cpv"><summary>CPV 45260000/.test(tw) && /Firms send a full bid by the closing date/.test(tw) && /Common Procurement Vocabulary/.test(tw), tq.slice(0, 10));
      ok(M + 'a framework call-off procedure has its own meaning; a procedure with none is plain text', /data-gloss="calloff"><summary>Call-off from a framework agreement/.test(BS.methodGloss('Call-off from a framework agreement')) && /cannot bid for this one/.test(BS.methodGloss('Call-off from a framework agreement')) && BS.methodGloss('Restricted procedure') === 'Restricted procedure');
      // 7. where the data comes from: from data/meta.json's sources, in one place
      const help = view('/help');
      ok(M + 'Help names the sources from data/meta.json: "the three official UK notice services Bidly reads: Find a Tender, Contracts Finder and Public Contracts Scotland" (never "the two")',
        /From the three official UK notice services Bidly reads: Find a Tender, Contracts Finder and Public Contracts Scotland\./.test(help) && !/the two official/.test(help) && !/the two official/.test(read('js/screens/pages.js')));
      ok(M + 'every page that names the sources takes them from BS.sourceNames (Help, Where the data comes from, the welcome page)', /BS\.sourceNames\(\)/.test(read('js/screens/pages.js')) && /id="srcline">Tenders and awards are taken from Find a Tender, Contracts Finder and Public Contracts Scotland,/.test(view('/sources')) && /BS\.sourceNames\(\)/.test(read('js/screens/splash.js')) &&
        (BS.data.meta = Object.assign({}, BS.data.meta, { sources: [['Find a Tender', 'x']] }), BS.sourceNames() === 'Find a Tender' && BS.sourceCount() === 'one'));
      BS.data.meta = Object.assign({}, BS.data.meta, { sources: [['Find a Tender', 'https://www.find-tender.service.gov.uk/'], ['Contracts Finder', 'https://www.contractsfinder.service.gov.uk/'], ['Public Contracts Scotland', 'https://www.publiccontractsscotland.gov.uk/']] });
      ok(M + 'Help explains CPV, framework call-off and open procedure in one line each (the same lines as the taps)', /What do CPV, framework call-off and open procedure mean\?/.test(help) && /<b>CPV code:<\/b> The EU\u2019s Common Procurement Vocabulary/.test(help) && /<b>Framework call-off:<\/b>/.test(help) && /<b>Open procedure:<\/b>/.test(help));
      // 8. the welcome page: what it costs, what Nudge is, no alert emails yet
      BS.data.tenders = []; const sp = view('/welcome');
      ok(M + 'welcome page: "Free to use. Pro is planned at CAD 12.99 a month, billed in Canadian dollars; it is not on sale yet. See the plans" (the price from config.json, no £ figure)',
        /id="sppriceline">Free to use\. Pro is planned at CAD 12\.99 a month, billed in Canadian dollars; it is not on sale yet\. <a class="link y" href="#\/plan">See the plans<\/a>\.<\/p>/.test(sp) && !/£\s?\d/.test((sp.match(/id="sppriceline">[^]*?<\/p>/) || [''])[0]) && !/12\.99/.test(read('js/screens/splash.js')));
      ok(M + 'welcome page: Nudge is explained once (plain rules; "no AI" is not said while AI reads notices); "No alert emails yet ... no start date"; the sources in the footer', (sp.match(/id="nudgeis"/g) || []).length === 1 && /Nudge is Bidly\u2019s helper: plain rules that read/.test(sp) && !/no AI,/.test(sp) && /id="noalerts">No alert emails yet: Bidly sends none, and there is no start date\./.test(sp) && /id="spsrc">Source-linked data from Find a Tender, Contracts Finder and Public Contracts Scotland\./.test(sp));
      ok(M + 'Help says the same about alert emails (BS.NO_ALERTS, one sentence for every page)', /No alert emails yet: Bidly sends none, and there is no start date/.test(help));
      // 9. the price's currency in words, never a £ figure
      ok(M + 'the Pro price names its currency: "billed in Canadian dollars" (pounds sterling, US dollars, euros named too); no GBP figure is worked out anywhere', BS.billing.billedIn() === 'billed in Canadian dollars' &&
        (BS.config.pro_price = { amount: 9, currency: 'GBP', interval: 'month' }, BS.billing.billedIn() === 'billed in pounds sterling') && (BS.config.pro_price = { amount: 9, currency: 'NZD', interval: 'month' }, BS.billing.billedIn() === 'billed in NZD') &&
        (BS.config.pro_price = JSON.parse(read('config.json')).pro_price, true) && !/toGBP|GBP\s*\d|£\s*\d|\*\s*rate\b|exchangeRate|fxRate/i.test(read('js/billing.js') + read('js/screens/plan.js') + read('js/screens/splash.js')));
      ok(M + 'the price label everywhere Pro is offered (Plan, every Pro gate): "CAD 12.99 a month, billed in Canadian dollars, not on sale yet"', BS.billing.priceLabel() === 'CAD 12.99 a month, billed in Canadian dollars, not on sale yet' && /Pro: CAD 12\.99 a month, billed in Canadian dollars, not on sale yet\./.test(BS.billing.gateHtml('brief')));
      // 10. the Plan page: the Free column, said plainly
      signed = true; BS.billing.cached = () => ({ plan_key: 'free', entitled: false, status: 'none' });
      const pl = view('/plan', {}, {});
      ok(M + 'Plan, on Free: "Everything in the Free column is yours now" (not "ticked": some cells are words)', /<b>You are on Free\.<\/b> Everything in the Free column is yours now\./.test(pl) && !/Everything ticked/.test(pl));
      const tbody = pl.split('<tbody>')[1].split('</tbody>')[0];
      ok(M + 'Plan table: only what is built is a row (no Coming soon cell, no planned feature); "Coming soon" and "not built yet" said once, under the table', !/Coming soon|not built|class="soon"|Follow rivals|shortlist|Re-tender/i.test(tbody) && (pl.match(/Coming soon/g) || []).length === 1 && (pl.match(/not built yet/g) || []).length === 1 && pl.indexOf('id="soonnote"') > pl.indexOf('</tbody>'));
      // 11. a copy of your data: an email with a response time, where the account is
      const st = view('/settings');
      ok(M + 'Settings: "A copy of your data: there is no download button yet. Email <contact> ... and we answer within one month" (the Privacy Notice\u2019s own promise)',
        /id="getdata"><b>A copy of your data:<\/b> there is no download button yet\. Email <a class="link y" href="mailto:info\.earlyburd@gmail\.com\?subject=A%20copy%20of%20my%20Bidly%20data">info\.earlyburd@gmail\.com<\/a> from this address and we answer within one month\./.test(st) && /we will answer within one month/.test(view('/privacy')));
      signed = false;
      // 12. example mode: no default profile, nothing saved, the visitor's own trade, real awards
      BS.ex = true;
      ok(M + 'example mode starts with no profile and nothing saved (no Roofing / Scotland, no "2 saved")', !BS.hasProfile(BS.prefs()) && JSON.stringify(BS.saved()) === '{}' && !/roofing|Scotland/.test(JSON.stringify(BS.example.prefs())));
      ok(M + 'the example opens on the set-up steps: "See an example first" and More > See an example go to ?example=1#/start?s=1', /href="\?example=1#\/start\?s=1" id="seeexample">See an example first/.test(read('js/screens/splash.js')) && /'\?example=1#\/start\?s=1'\)/.test(read('js/screens/more.js')));
      const s1 = view('/start', {}, { s: '1' });
      ok(M + 'the example\u2019s trade picker lists the data\u2019s trades, Groundworks among them, and says nothing is kept on the phone', /data-t="groundworks"/.test(s1) && /your picks are kept for this tab only, nothing is saved on your phone/.test(s1));
      const svc = process.env.SERVICE_DIR;
      ok(M + 'Groundworks is a trade in the service\u2019s taxonomy (so the data\u2019s trade list has it)', !svc || /Trade\("groundworks", "Groundworks & concrete"/.test(fs.readFileSync(path.join(svc, 'bidscaffold', 'trades.py'), 'utf8')));
      // the set-up steps in an example: a tap on a trade, then Next, keeps the pick for this tab (the real set-up, run in a stand-in page)
      { const h = {}, btn = { getAttribute: () => 'groundworks', setAttribute() {} }, gone = [];
        const node = { addEventListener: (k, f) => { h[k] = f; }, querySelector: q => q === '#next' ? { addEventListener: (k, f) => { h.next = f; } } : q === '#skip' ? { addEventListener() {} } : q === '#go' ? null : null, querySelectorAll: () => [] };
        const realGo = BS.go, realForget = BS.forget; BS.go = () => {}; BS.forget = n => { gone.push(n); };
        R['/start'].mount(node, { query: { s: '1' } });
        h.click({ target: { closest: q => q === '[data-t]' ? btn : null } }); h.next();
        BS.go = realGo; BS.forget = realForget;
        ok(M + 'example set-up: tapping Groundworks then Next keeps the pick for this tab (sessionStorage) and makes the example tenders again', JSON.parse(sess['bs:exprefs'] || '{}').trades.join() === 'groundworks' && gone.indexOf('tenders') >= 0 && !/groundworks/.test(store['bs:prefs'] || ''), sess['bs:exprefs']); }
      BS.example.setPrefs({ trades: ['groundworks'], areas: ['Wales'], home: 'Wales', reach: 'region', min: '', max: '' });
      const metaNow = BS.data.meta; BS.data.meta = undefined;   // the tenders load beside meta.json, which may not be in yet
      let early = null; try { early = BS.example.tendersFor(BS.prefs()); } catch (e) { early = e; }
      BS.data.meta = metaNow;
      ok(M + 'the made-up tenders can be made before meta.json is in (they load side by side): no error, the trade still named', Array.isArray(early) && early[0].title === 'Primary school: Groundworks & concrete (example)', String(early && early.stack || early));
      const ex = BS.example.tendersFor(BS.prefs());
      ok(M + 'the made-up tenders are of the trade and area picked ("Primary school: Groundworks & concrete (example)" in Wales), every title labelled (example)', ex.length === 5 && ex[0].title === 'Primary school: Groundworks & concrete (example)' && ex.every(t => /\(example\)$/.test(t.title) && t.trades[0] === 'groundworks') && ex[0].regions[0] === 'Wales' && ex[4].regions[0] !== 'Wales');
      ok(M + 'the picks live in this tab only (sessionStorage), never on the device', JSON.parse(sess['bs:exprefs']).trades[0] === 'groundworks' && !('bs:prefs' in store && /groundworks/.test(store['bs:prefs'])));
      ok(M + '"Use real data" opens the real open tenders of the trade picked (no profile made): ?example=0#/find?t=0&a=0&tr=groundworks', /function realLink\(\) \{ var tr = BS\.example\.prefs\(\)\.trades/.test(app) && /return '\?example=0#\/find\?t=0&a=0' \+ \(tr\.length \? '&tr=' \+ tr\.join\(','\) : ''\)/.test(app));
      ok(M + 'example mode shows real awards and prices: no screen says "Example mode has no award notices" any more', !allJs().some(f => /Example mode has no award notices/.test(fs.readFileSync(f, 'utf8'))) && !/if \(BS\.ex\) \{ put\(won/.test(read('js/screens/overview.js')));
      BS.ex = false;
      // 13. the build
      ok(M + 'build 20261228-2 on every file address in index.html', (read('index.html').match(/\?v=20261228-2"/g) || []).length > 40 && !/\?v=(?!20261228-2")/.test(read('index.html')) && /data-version="20261228-2"/.test(read('index.html')));
    } catch (e) { ok(M + 'the batch M2 checks ran to the end', false, e.stack); }
    BS.ex = false; BS.auth = realAuth; BS.config = realCfg; global.location = locBefore; BS.data.meta = metaBefore; global.sessionStorage = sessBefore;
    if (prefsBefore == null) delete store['bs:prefs']; else store['bs:prefs'] = prefsBefore;
    BS.data.awards = []; BS.data.tenders = []; BS.data.buyers = [];
  }

  // ── batch N (21 Dec 2026: 10 of 10 live tenders said Maybe; the persona re-test): verdicts from the published facts
  //    (trade, place, size, time), one reason that never repeats itself, Recently won in the visitor's region, a buyer's
  //    Awards tab of its own, the set-up's size on Find work, #/map, true words on set-up, price and AI ──
  {
    const E = 'batch N: ', read = f => fs.readFileSync(path.join(APP, f), 'utf8'), R = {};
    BS.route = (p, d) => { R[p] = d; }; BS.id = encodeURIComponent;
    const realAuth = BS.auth, realCfg = BS.config, prefsBefore = store['bs:prefs'], realNow = Date.now, locBefore = global.location, metaBefore = BS.data.meta;
    let signed = true;
    global.location = { hash: '#/', pathname: '/', search: '', origin: 'https://bidly.guru' };
    BS.auth = Object.assign({}, realAuth || {}, { ready: () => true, signedIn: () => signed, email: () => 'tester@example.test', needsConsent: () => false });
    BS.config = JSON.parse(read('config.json'));
    BS.data.meta = Object.assign({}, metaBefore, { trades: [['roofing', 'Roofing'], ['groundworks', 'Groundworks & concrete'], ['civils', 'Civils & highways'], ['electrical', 'Electrical'], ['landscaping', 'Landscaping & grounds'], ['glazing', 'Windows & glazing'], ['design-surveying', 'Design, surveying & consultancy'], ['repairs-maintenance', 'Repairs & maintenance'], ['fit-out', 'Fit-out & refurbishment']],
      sources: [['Find a Tender', 'x']], counts: { awards: 1, buyers: 1, suppliers: 1 }, updated: BS.today() });
    const fresh = f => { const m = path.join(APP, 'js', 'screens', f + '.js'); delete require.cache[require.resolve(m)]; require(m); };
    const view = (r, params, query) => R[r].view({ params: params || {}, query: query || {}, path: r });
    try {
      ['overview', 'find', 'tender', 'splash', 'plan', 'pages', 'buyers', 'map', 'setup'].forEach(fresh);
      const YH = 'Yorkshire and the Humber', roofer = P({ areas: [YH], home: YH, min: '', max: '50000' }), ground = P({ trades: ['groundworks'], areas: ['South West'], home: 'South West', min: '', max: '' });
      const C = o => Object.assign({ verdict: 'maybe', why: 'no-ratio', tier: 'median', n: 0, est: null, shape: 'job', 'class': 'works', cap: null, ng: false }, o || {});
      const J = o => T(Object.assign({ regions: [YH], value: 45000, trades: ['roofing'] }, o || {})), V = (t, c, p) => N.verdict(t, c === undefined ? C() : c, p === undefined ? roofer : p);
      const is = (v, want, re) => v.v === want && (!re || re.test(v.why));
      // A3: Bid on published facts, whatever the price check found
      ok(E + 'Bid when trade, area, job size and time all fit, though no price can be checked (this was "Maybe": the price card decided it)', ['no-ratio', 'few-awards', 'spread'].every(w => is(V(J(), C({ why: w })), 'go', /^Fits your trade \(roofing\), area and job size, and closes in 20 days\. Past awards give no reliable price guide\.$/)), V(J()).why);
      ok(E + 'a missing fact is never a fit: no value, no region, no closing date, no trade are each Maybe, naming the fact and what to check',
        is(V(J({ value: null })), 'maybe', /^Fits your trade and area\. The notice gives no value: check the size of the job\.$/) && is(V(J({ regions: ['UK-wide'] })), 'maybe', /^Fits your trade and job size\. The notice names no region: check where the work is\.$/) &&
        is(V(J({ deadline: '' })), 'maybe', /Bidly has found no closing date: check the notice before you start\.$/) && is(V(J({ trades: [] })), 'maybe', /^The notice does not say which trade it needs: read the scope\.$/), [V(J({ value: null })).why, V(J({ regions: ['UK-wide'] })).why].join(' | '));
      ok(E + 'several missing facts: the first in full, the others named after it', V(J({ value: null, deadline: '' })).why === 'Fits your trade and area. The notice gives no value: check the size of the job. Also check the closing date.', V(J({ value: null, deadline: '' })).why);
      ok(E + 'a notice listing all nine English regions does not say where the work is: Maybe, not Bid', is(V(J({ regions: BS.ENGLAND.slice() })), 'maybe', /lists 9 regions, not one place: check where the work is/) && V(J({ regions: BS.ENGLAND.slice() }), C(), P({ areas: [], reach: 'uk', min: '', max: '' })).v === 'go');
      { const near = J({ regions: [YH], regions_listed: 9, buyer: 'Bilton Parish Council' }), far = J({ regions: ['South West'], regions_listed: 9, buyer: 'Truro City Council' }), row = N.canBid(near, roofer).rows.find(r => r.k === 'Area');
        ok(E + 'a place read from a local council\u2019s own region is always said to be: on the Bid, on the Skip and in Can I bid?', is(V(near), 'go', /The place is the buyer\u2019s: the notice lists 9 regions\./) && is(V(far), 'no-go', /^South West is outside your area \(the buyer\u2019s region: the notice lists 9\)\.$/) && row.s === 'ok' && /^The notice lists 9 regions; its buyer, Bilton Parish Council, is in Yorkshire and the Humber\./.test(row.why), V(far).why + ' | ' + row.why); }
      ok(E + 'one trade tag in a long list is not a fit: the card\u2019s "fits" (title or main code) without the visitor\u2019s trade is Maybe, saying what the job mainly is; one contract not split into lots is a Skip', is(V(J({ lots: 4, trades: ['roofing', 'electrical', 'civils', 'fit-out'] }), C({ fits: ['fit-out'] })), 'maybe', /^It reads mainly as fit-out, with roofing as a part/) && is(V(J({ lots: 1, value: 2e6, trades: ['roofing', 'electrical', 'civils', 'fit-out'] }), C({ fits: ['fit-out'] }), P({ areas: [YH], min: '', max: '', anySize: true })), 'no-go', /^One contract for fit-out work, not split into lots: roofing is only a part of it\.$/) && V(J({ lots: 1, trades: ['roofing', 'electrical', 'civils', 'fit-out'] }), C({ fits: [] })).v === 'maybe' && V(J(), C({ fits: ['roofing'] })).v === 'go');
      ok(E + 'a framework is never a Bid, and its ceiling is not a job size: over the size set is Maybe, not Skip; the same figure on one job is a Skip', is(V(J({ value: 2000000 }), C({ shape: 'framework' })), 'maybe', /^A framework or call-off/) && V(J({ value: 2000000 })).v === 'no-go' && is(V(J({ value: 90000, lots: 3 })), 'maybe', /covers 3 lots: check what one lot is worth/));
      ok(E + 'no job size set: a contract of £1m or more is asked about; "Any size" chosen in set-up is an answer', is(V(J({ value: 5e6 }), C(), P({ areas: [YH], min: '', max: '' })), 'maybe', /worth £5m and you have not set a job size/) && V(J({ value: 5e6 }), C(), P({ areas: [YH], min: '', max: '', anySize: true })).v === 'go' && V(J(), C(), P({ areas: [YH], min: '', max: '' })).v === 'go');
      ok(E + 'an estimate that looks low next to similar awards keeps a fitting job at Maybe', is(V(J(), C({ why: 'tight-budget', tier: 'range', n: 12 })), 'maybe', /estimate looks low/));
      // A2: Skip on a hard fact, with the reason
      ok(E + 'not building work is a Skip when it is not the visitor\u2019s trade: consultancy, a service, a supply of goods, land', is(V(J({ trades: ['roofing', 'design-surveying'], title: 'Roof design consultant' }), C({ 'class': 'consultancy' })), 'no-go', /^It reads as consultancy, design or surveys, not building work, and not one of your trades\.$/) &&
        is(V(J({ trades: ['landscaping'] }), C({ 'class': 'services' })), 'no-go', /^It reads as a service, not building work/) && V(J({ trades: ['electrical'] }), C({ 'class': 'supplies' })).v === 'no-go' && V(J(), C({ 'class': 'land' })).v === 'no-go');
      ok(E + 'but not for the firm that does it: a surveyor\u2019s survey and a landscaper\u2019s grounds contract can be a Bid; supply only and testing in the visitor\u2019s own trade are Maybe', V(J({ trades: ['design-surveying'] }), C({ 'class': 'consultancy' }), P({ trades: ['design-surveying'], areas: [YH], min: '', max: '' })).v === 'go' &&
        V(J({ trades: ['landscaping'] }), C({ 'class': 'services', fits: ['landscaping'] }), P({ trades: ['landscaping'], areas: [YH], min: '', max: '' })).v === 'go' && V(J(), C({ 'class': 'supplies' })).v === 'maybe' && V(J({ trades: ['electrical'], title: 'Electrical Inspections (EICRs)' }), C({ 'class': 'consultancy' }), P({ trades: ['electrical'], areas: [YH], min: '', max: '' })).v === 'maybe');
      { const at_ = iso => { const n = Date.parse(iso); Date.now = () => n; }; at_('2026-12-21T09:00:00Z');
        const today = V(J({ deadline: '2026-12-21T17:00:00Z' })), day = V(J({ deadline: '2026-12-21' })), out = N.verdict(J({ deadline: '2026-12-21T17:00:00Z' }), C(), null), c = N.canBid(J({ deadline: '2026-12-21T17:00:00Z' }), roofer);
        at_('2027-07-02T08:00:00Z'); const bst = V(J({ deadline: '2027-07-02T10:30:00Z' })); Date.now = realNow;
        ok(E + 'closing today is a Skip for everyone, with the UK time when the notice gives one (summer time too), and Can I bid? agrees', today.why === 'It closes today at 17:00 (UK time): too late to start a bid.' && today.v === 'no-go' && out.v === 'no-go' && day.why === 'It closes today: too late to start a bid.' && bst.why === 'It closes today at 11:30 (UK time): too late to start a bid.' && c.state === 'no' && c.rows.some(r => r.k === 'Time to prepare' && r.s === 'no'), [today.why, day.why, bst.why].join(' | ')); }
      // A4: nothing set
      const none = N.verdict(J(), C({ why: 'clear-price', verdict: 'go', tier: 'range', n: 20 }), null), noarea = V(J(), C(), P({ areas: [], home: '', min: '', max: '' }));
      ok(E + 'with no set-up there is no Bid; the reason says what the job is and that the trades and area decide it', none.v === 'maybe' && none.why === 'Roofing work in Yorkshire and the Humber, closes in 20 days. Your trades and area decide the rest: set them for a Bid or Skip.' && /Your area decides the rest: set it for a Bid or Skip\.$/.test(noarea.why), none.why + ' | ' + noarea.why);
      ok(E + 'with no set-up a hard fact still says Skip (a supply of goods, closed, a framework call-off), and a trade Bidly lists (a survey) is Maybe', N.verdict(J(), C({ 'class': 'supplies' }), null).v === 'no-go' && N.verdict(J({ trades: ['design-surveying'] }), C({ 'class': 'consultancy' }), null).v === 'maybe' && N.verdict(J({ method: 'Call-off from a framework agreement' }), C(), null).v === 'no-go');
      { BS.data['bid-cards'] = { cards: { q1: C(), q2: C() } }; store['bs:prefs'] = JSON.stringify(roofer); const at_ = n => { Date.now = () => Date.parse(n); };
        const nv = N.nextStep(J({ id: 'q1', value: null })); store['bs:prefs'] = JSON.stringify(P({ trades: [], areas: [], home: '', min: '', max: '' })); const nu = N.nextStep(J({ id: 'q2' })); store['bs:prefs'] = JSON.stringify(roofer);
        at_('2026-12-21T09:00:00Z'); const td = J({ id: 'q1', deadline: '2026-12-21T17:00:00Z' }), prep = N.nextStep(td, null, { status: 'preparing' }), cold = N.nextStep(td); Date.now = realNow;
        ok(E + 'the next step names what to check, asks for the set-up when that is what is missing, and tells a member whose bid is under way to send it today', nv === 'Read the full notice to check the size of the job, then decide.' && nu === 'Set your trades and area first: then Nudge can say Bid or Skip.' && /^Send your bid now if it is ready\./.test(prep) && /^Skip it unless/.test(cold), [nv, nu, prep, cold].join(' | ')); }
      // B: no composed reason repeats itself: every class, shape, size, place, time and profile together
      { const bad = [], seen = new Set(), twice = w => { const x = w.toLowerCase().replace(/[^a-z0-9£ ]+/g, ' ').split(/\s+/).filter(Boolean), g = {}; for (let i = 0; i + 3 <= x.length; i++) { const k = x.slice(i, i + 3).join(' '); if (g[k]) return k; g[k] = 1; } return /\b(\w+) \1\b/i.test(w) ? 'a word twice' : /undefined|NaN|null|\s\s|\.\./.test(w) ? 'broken' : ''; };
        const people = [null, roofer, ground, P({ trades: ['roofing', 'electrical'], areas: [], reach: 'uk', min: '', max: '' }), P({ trades: ['design-surveying'], areas: [], home: '', min: '50000', max: '' }), P({ trades: [], areas: ['Wales'] })];
        for (const cls of ['works', 'consultancy', 'services', 'supplies', 'land', 'other']) for (const shape of ['job', 'framework', 'term']) for (const why of ['clear-price', 'framework', 'not-works', 'tight-budget', 'spread']) for (const p of people)
          for (const o of [{}, { value: null }, { regions: ['UK-wide'] }, { regions: BS.ENGLAND.slice() }, { deadline: '', value: null }, { deadline: at(1) }, { deadline: BS.today() }, { trades: [] }, { trades: ['roofing', 'civils', 'electrical', 'fit-out'] }, { value: 9e6, lots: 4 }, { method: 'Dynamic market' }, { method: 'Single tender action' }, { method: 'Restricted procedure' }, { method: '' }]) {
            const c = C({ 'class': cls, shape, why, cap: shape === 'framework' && why === 'spread' ? 15000 : null, ng: why === 'spread', fits: ['civils'], tier: why === 'clear-price' ? 'range' : 'median', n: 9 }), w = N.verdict(J(o), c, p).why;
            for (const x of [w, N.cardWhy(c)]) { if (seen.has(x)) continue; seen.add(x); const t2 = twice(x); if (t2) bad.push(t2 + ' :: ' + x); }
          }
        ok(E + 'no composed reason repeats a phrase of three words, a word twice running, or shows a gap (' + seen.size + ' different reasons); "not building work, not building work" is gone', seen.size > 60 && !bad.length && N.cardWhy(C({ why: 'not-works', 'class': 'services' })) === 'It reads as a service, not building work.', bad.slice(0, 4).join(' || ')); }
      ok(E + 'the verdict is plain code: fit.js calls no AI and no network', !/fetch\(|BS\.ai\b|XMLHttp/.test(read('js/nudge/fit.js')));
      // the briefing says why matches are left out, whatever the reason
      { BS.data['bid-cards'] = { cards: { s1: C({ 'class': 'consultancy' }) } }; const b = N.briefing([J({ id: 's1', title: 'Roof survey' })], roofer, {}); ok(E + 'the briefing never ends in a gap when every match is a Skip for its kind of work', /None of them is your kind of work\.$/.test(b.lines[0]), b.lines[0]); }
      { const big = P({ areas: [YH], home: YH, min: '', max: '', anySize: true }), lt = J({ id: 's2', lots: 1, value: 2e6, trades: ['roofing', 'electrical', 'civils', 'fit-out'] }), was = BS.data['bid-cards']; BS.data['bid-cards'] = { cards: { s2: C({ fits: ['fit-out'] }) } };
        const cb = N.canBid(lt, big), b = N.briefing([lt], big, {}); BS.data['bid-cards'] = was;
        ok(E + 'Can I bid? and the briefing agree when the trade is only a part of one contract', cb.state === 'no' && cb.rows.some(r => r.k === 'Trade' && r.s === 'no' && /one contract for fit-out work, not split into lots\. Roofing is only a part of it\./.test(r.why)) && /None of them is mainly your trade\.$/.test(b.lines[0]) && !b.pick, b.lines[0]); }
      // the review of N: wrong Skips and invented fits found on the stored tenders
      { const any = t => P({ trades: [t], areas: [YH], home: YH, min: '', max: '', anySize: true }), homes = J({ title: 'Construction of 39 Affordable Homes', value: 11e6, lots: 1, trades: ['building', 'groundworks', 'demolition', 'civils', 'roofing'] });
        const one = (f, t, o) => V(J(Object.assign({}, homes, o || {})), C({ fits: f }), any(t));
        ok(E + 'review: "only a part of it" is a Skip only for a trade far from the one named, on a contract of £1m or more: never for a general builder, a trade next to it, a small job or one with no value', is(one(['groundworks'], 'building'), 'maybe', /check how much of it is yours/) && one(['groundworks'], 'civils').v === 'maybe' && one(['building'], 'roofing').v === 'no-go' && one(['building'], 'roofing', { value: 130000 }).v === 'maybe' && one(['building'], 'roofing', { value: null }).v === 'maybe' && one(['repairs-maintenance'], 'roofing').v === 'maybe');
        ok(E + 'review: heating, electrical and M&E are next to each other, and next to a retrofit; heating is not next to glazing through it', ['electrical', 'm-and-e'].every(x => one(['mechanical'], x, { trades: ['mechanical', 'electrical', 'm-and-e', 'glazing'] }).v === 'maybe') && one(['insulation'], 'electrical', { trades: ['insulation', 'electrical', 'mechanical', 'glazing'] }).v === 'maybe' && one(['mechanical'], 'glazing', { trades: ['insulation', 'electrical', 'mechanical', 'glazing'] }).v === 'no-go'); }
      ok(E + 'review: a trade only the details mention is Maybe, never a Bid (a roofer got one on "HVPS Transformer Relocation")', is(V(J({ trades: ['roofing', 'civils'] }), C({ fits: [] })), 'maybe', /^Only its details point to roofing, not its title or main code: check how much of it is yours\.$/) && V(J({ trades: ['design-surveying'], title: 'ICT infrastructure Managed Services' }), C({ 'class': 'consultancy', fits: [] }), P({ trades: ['design-surveying'], areas: [YH], min: '', max: '' })).v === 'maybe' && V(J({ trades: ['repairs-maintenance'] }), C({ 'class': 'services', fits: [] }), P({ trades: ['repairs-maintenance'], areas: [YH], min: '', max: '' })).v === 'maybe');
      { const pound = J({ value: 1 }), row = N.canBid(pound, roofer).rows.find(r => r.k === 'Job size');
        ok(E + 'review: a value of £1 is a placeholder: not a fit, not outside the size set', is(V(pound), 'maybe', /^Fits your trade and area\. The notice\u2019s value is a placeholder, not a price: check the size of the job\.$/) && V(pound, C(), P({ areas: [YH], min: '50000', max: '' })).v === 'maybe' && row.s === 'check', V(pound).why); }
      { const own = J({ regions: ['South West'], place_buyer: true, buyer: 'Forestry Commission' }), rowA = N.canBid(own, roofer).rows.find(r => r.k === 'Area');
        ok(E + 'review: a region that may only be the buyer\u2019s address is neither a fit nor a Skip: "Raindale Beck Weir Removal" is in Yorkshire, stored as the South West', is(V(own), 'maybe', /^Fits your trade and job size\. The only region on record, the South West, may be just its buyer\u2019s address, and the buyer works across the country: check where the work is\.$/) && is(V(J({ regions: [YH], place_buyer: true })), 'maybe', /check where the work is/) && rowA.s === 'check', V(own).why); }
      ok(E + 'review: with no trade tag, appliance testing filed under consultancy is Maybe, not "not one of your trades"', V(J({ trades: [], title: 'Portable Appliance Testing (PAT)' }), C({ 'class': 'consultancy', fits: [] })).v === 'maybe' && N.verdict(J({ trades: [], title: 'Portable Appliance Testing (PAT)' }), C({ 'class': 'consultancy', fits: [] }), null).v === 'maybe' && V(J({ trades: [], title: 'Green Belt Review' }), C({ 'class': 'consultancy', fits: [] })).v === 'no-go');
      // C: Recently won
      const W = (id, regions, date, o) => Object.assign({ id, title: 'Job ' + id, buyer: 'B', suppliers: ['Winner ' + id], regions, trades: ['groundworks'], date, value: 1000, counted: true, overseas: '', url: '' }, o || {});
      const wl = [W('dumfries', ['UK-wide'], '2026-12-20'), W('sutton', BS.ENGLAND.slice(), '2026-12-19'), W('leeds', [YH], '2026-12-18'), W('bath', ['South West'], '2026-10-01'), W('bristolroof', ['South West'], '2026-09-01', { trades: ['roofing'] })];
      const rw = N.recentWins(wl, ground, 3), rn = N.recentWins(wl, P({ trades: ['groundworks'], areas: ['Wales'], min: '', max: '' }), 3);
      ok(E + 'Recently won keeps to the visitor\u2019s region: an award naming no region or all nine English ones is not in it; one or two of its own are shown rather than others', rw.list.map(a => a.id).join() === 'bath,bristolroof' && !rw.noneIn.length, rw.list.map(a => a.id).join());
      ok(E + 'none in the region: it says so before showing others', rn.noneIn.join() === 'Wales' && rn.list.length === 3 && /^<p class="small muted ovscope" id="nonehere">None in Wales: Bidly has no published award there that names a winner\. From elsewhere: Groundworks, all of the UK\.<\/p>$/.test(BS.scopeNote(rn, 'awards')), BS.scopeNote(rn, 'awards'));
      // E: a buyer's tabs
      BS.data.buyers = [{ id: 'bc', name: 'Bath Council', kind: 'Councils', awards: 30, total: 30000, counted: 30, trades: [['groundworks', 30]], trade_value: [['groundworks', 30000]], regions: [['South West', 30]], by_year: [['2025', 10000], ['2026', 20000]] }];
      BS.data.awards = Array.from({ length: 30 }, (_, i) => W('a' + i, ['South West'], '2026-0' + (1 + i % 9) + '-01', { buyer_id: 'bc', suppliers: [i % 3 ? 'Often Ltd' : 'Once ' + i] })); BS.data.tenders = [];
      const bo = view('/buyer/:id', { id: 'bc' }, { v: 'overview' }), ba = view('/buyer/:id', { id: 'bc' }, { v: 'awards' }), bd = view('/buyer/:id', { id: 'bc' }, {});
      ok(E + 'a buyer\u2019s Awards tab is the award record (counts, who wins most, every award 25 at a time), with none of Overview\u2019s links or charts; Overview has those and the latest 3', /id="awardrec"/.test(ba) && /Often Ltd \(20\)/.test(ba) && (ba.match(/<tr data-go/g) || []).length === 25 && /Showing the latest 25 of 30/.test(ba) && !/trendc|mixc|blinks/.test(ba) && /trendc/.test(bo) && /blinks/.test(bo) && (bo.match(/<tr data-go/g) || []).length === 3 && !/id="awardrec"/.test(bo));
      ok(E + 'a buyer opens on Overview, the tab marked as current; the rest is one tap away', bd === bo && /v=overview" aria-current="page"/.test(bd) && (view('/buyer/:id', { id: 'bc' }, { v: 'awards', n: '50' }).match(/<tr data-go/g) || []).length === 30);
      // F
      ok(E + 'the footnote says what the verdict is; "Not a chance of winning" is gone from the app', !allJs().some(f => /[Nn]ot a chance/.test(fs.readFileSync(f, 'utf8'))) && /how the notice\u2019s published facts fit your trade, area, job size and time\. It does not predict who will win\.$/.test(N.VBASIS));
      // G: the size chip
      const tl = [J({ id: 'n1' }), J({ id: 'n2', title: 'Big roof', value: 900000 }), J({ id: 'n3', title: 'No value', value: null })];
      BS.data.tenders = BS.dedupe(tl); BS.data['bid-cards'] = { cards: { n1: C(), n2: C(), n3: C() } }; store['bs:prefs'] = JSON.stringify(roofer);
      const zon = h => [...h.matchAll(/<a class="schip" role="button" aria-pressed="true"(?: data-size="(\w+)")? href="[^"]*">(?:<svg[\s\S]*?<\/svg>)?([^<]*)<\/a>/g)].map(m => m[2]).filter(x => /size|£/.test(x)).join();
      const f0 = view('/find'), fAny = view('/find', {}, { z: 'any' }), fS = view('/find', {}, { z: 's' });
      ok(E + 'Find work opens with the set-up\u2019s size on ("Up to £50k", not "Any size"), hides nothing (the count is Home\u2019s) and says one outside it is a Skip', zon(f0) === 'Up to £50k' && /id="count" role="status">3 open tenders/.test(f0) && /id="mysize">Your job size \(up to £50k\) is on: 1 outside it is a Skip and comes last\./.test(f0) && f0.indexOf('Big roof') > f0.indexOf('No value'), zon(f0) + ' ' + (/id="mysize">[^<]*/.exec(f0) || [''])[0]);
      ok(E + 'Any size stays a tap away and holds; a size picked on the row still leaves the others out', zon(fAny) === 'Any size' && /The verdicts still use your job size/.test(fAny) && zon(fS) === 'Up to £50k' && /id="count" role="status">1 open tender /.test(fS));
      store['bs:prefs'] = JSON.stringify(Object.assign({}, roofer, { min: '20000', max: '80000' })); ok(E + 'a size that is none of the chips gets its own', zon(view('/find')) === '£20k to £80k', zon(view('/find')));
      store['bs:prefs'] = JSON.stringify(P({ min: '', max: '' })); ok(E + 'no size set: Any size, as before', zon(view('/find')) === 'Any size');
      signed = false; BS.data.tenders = BS.dedupe([J({ id: 'z1', title: 'Goods first', deadline: at(4) }), J({ id: 'z2', title: 'Works later', deadline: at(9) }), J({ id: 'z3', title: 'Works tomorrow', deadline: at(1) })]); BS.data['bid-cards'] = { cards: { z1: C({ 'class': 'supplies' }), z2: C(), z3: C() } };
      const so = view('/find'), st = view('/t/:id', { id: 'z2' }), sk = view('/t/:id', { id: 'z1' });
      ok(E + 'signed out: work there is time for comes first, closing in a day or two next, Skip last; and a notice says what decides it, with the way to set it; not under a Skip', so.indexOf('Works later') < so.indexOf('Works tomorrow') && so.indexOf('Works tomorrow') < so.indexOf('Goods first') && /closing soonest first \(closing in a day or two, then Skip, come last\)/.test(so) && /id="decides">Four things decide it: your trade, where the work is, the job size and the days left\./.test(st) && /Sign up free and set yours<\/a>/.test(st) && !/id="decides"/.test(sk));
      signed = true; store['bs:prefs'] = JSON.stringify(P({ areas: [], home: '', min: '', max: '' })); ok(E + 'signed in with a trade and no area: the notice asks for the area; with both, nothing is asked', /href="#\/start\?s=2">Set your area/.test(view('/t/:id', { id: 'z2' })) && (store['bs:prefs'] = JSON.stringify(roofer), !/id="decides"/.test(view('/t/:id', { id: 'z2' }))));
      // H
      ok(E + '#/map opens the map (the same screen as #/find/map)', !!R['/map'] && R['/map'] === R['/find/map']);
      // I
      const sp = view('/welcome');
      ok(E + 'set-up is three short steps, never "three taps"', !allJs().some(f => /three taps/i.test(fs.readFileSync(f, 'utf8'))) && /Three short steps/.test(sp) && /of 3<\/p>/.test(view('/start', {}, { s: '1' })));
      // J
      const pl = view('/plan');
      ok(E + 'Plan says why the price is in Canadian dollars, and nothing about VAT, tax or a pounds figure; another currency says nothing', /id="whycad">Why Canadian dollars\? Bidly is run from Canada by earlyburd Corp, so its price is set in Canadian dollars\.<\/p>/.test(pl) && !/\bVAT\b|\btax\b|£\s?\d/i.test(pl) && (BS.config.pro_price = { amount: 9, currency: 'GBP', interval: 'month' }, !/whycad/.test(view('/plan'))));
      BS.config = JSON.parse(read('config.json'));
      // K
      const words = () => [view('/welcome'), view('/privacy'), BS.nudgeIs(), view('/help')]; BS.config = Object.assign({}, BS.config, { analysis_enabled: false }); const off = words();
      BS.config = Object.assign({}, BS.config, { analysis_enabled: true }); const on = words();
      BS.config = {}; const lost = words(); BS.config = JSON.parse(read('config.json'));
      ok(E + 'analysis off: "plain rules, no AI" on the welcome page, and no word of AI reading notices in the Privacy Notice', BS.config.analysis_enabled === true && /plain rules, no AI, that read/.test(off[0]) && !/aianalysis/.test(off[1]));
      ok(E + 'analysis on, by config.json alone: the welcome page drops "no AI" and says AI (Claude, by Anthropic) reads some of the newest notices, does not decide the verdict and is sent nothing about you; the Privacy Notice says the same', !/no AI/.test(on[2]) && /AI \(Claude, by Anthropic\) reads the full text of some of the newest public tender notices and writes a short summary, marked as AI on the tender\u2019s page\. It does not decide Bid, Maybe or Skip, and nothing about you is sent to it\./.test(on[0]) && /id="aianalysis">/.test(on[1]) && /AI \(Claude, by Anthropic\) reads the full text of some of the newest public tender notices/.test(on[1]) && /can still be wrong/.test(on[1]) && /The official notice is the authority|official notice is the authority/.test(on[3]) && !/not been read by AI/.test(off[3]) && /still decided by plain rules/.test(on[1]));
      BS.config = Object.assign({}, BS.config, { analysis_enabled: true, ai_enabled: true }); const both = BS.nudgeIs(); BS.config = JSON.parse(read('config.json'));
      ok(E + 'review: with the assistant (ai_enabled) on as well, which is sent a tester\u2019s email address, "nothing about you is sent" is not said; the Privacy Notice names the winners and values of past awards the AI is given', !/nothing about you/.test(both) && !/no AI/.test(both) && /what past award notices published about similar work \(who won, and for how much\)/.test(on[1]));
      ok(E + 'config.json did not load: "no AI" is not claimed', !/no AI/.test(lost[2]));
      { const py = fs.readFileSync(path.join(APP, '..', 'tools', 'analysis.py'), 'utf8'); ok(E + 'and it is true: the analysis job never touches the accounts database or a member\u2019s settings, and no app file sends it anything', !/user_state|\bprofiles\b|rest\/v1|auth\/v1|supabase_key|bs:prefs|bidly_my_/i.test(py) && !allJs().some(f => /NUDGE_AI_URL|\/v1\/jobs/.test(fs.readFileSync(f, 'utf8')))); }
    } catch (e) { ok(E + 'the batch N checks ran to the end', false, e.stack); }
    Date.now = realNow; BS.auth = realAuth; BS.config = realCfg; global.location = locBefore; BS.data.meta = metaBefore;
    if (prefsBefore == null) delete store['bs:prefs']; else store['bs:prefs'] = prefsBefore;
    BS.data.awards = []; BS.data.tenders = []; BS.data.buyers = []; delete BS.data['bid-cards'];
  }

  // ── batch O (22 Dec 2026: a persona test of the live site): place of work, placeholder values, ceilings, true words ──
  {
    const E = 'batch O: ', read = f => fs.readFileSync(path.join(APP, f), 'utf8'), R = {};
    BS.route = (p, d) => { R[p] = d; }; BS.id = encodeURIComponent;
    const realAuth = BS.auth, realCfg = BS.config, prefsBefore = store['bs:prefs'], locBefore = global.location, metaBefore = BS.data.meta, realEx = BS.ex;
    let signed = true;
    global.location = { hash: '#/', pathname: '/', search: '', origin: 'https://bidly.guru' };
    BS.auth = Object.assign({}, realAuth || {}, { ready: () => true, signedIn: () => signed, email: () => 'tester@example.test', needsConsent: () => false });
    BS.config = JSON.parse(read('config.json'));
    BS.data.meta = Object.assign({}, metaBefore, { trades: [['roofing', 'Roofing'], ['groundworks', 'Groundworks & concrete'], ['fit-out', 'Fit-out & refurbishment'], ['electrical', 'Electrical']], sources: [['Find a Tender', 'x']], counts: { awards: 1, buyers: 1, suppliers: 1 }, updated: BS.today() });
    const view = (r, params, query) => R[r].view({ params: params || {}, query: query || {}, path: r });
    try {
      ['overview', 'find', 'tender', 'splash', 'plan', 'pages', 'buyers', 'map', 'awards', 'brief'].forEach(f => { const m = path.join(APP, 'js', 'screens', f + '.js'); delete require.cache[require.resolve(m)]; require(m); });
      const YH = 'Yorkshire and the Humber', roofer = P({ areas: [YH], home: YH, min: '', max: '50000' });
      const C = o => Object.assign({ verdict: 'maybe', why: 'no-ratio', tier: 'median', n: 0, est: null, shape: 'job', 'class': 'works', cap: null, ng: false }, o || {});
      const J = o => T(Object.assign({ regions: [YH], value: 45000, trades: ['roofing'] }, o || {})), V = (t, c, p) => N.verdict(t, c || C(), p || roofer);
      // 2, 3, 26: where the place comes from
      const dale = J({ id: 'o1', regions: ['UK-wide'], place_from: 'unknown', place_buyer: 'South West', buyer: 'Forestry Commission' }), dv = V(dale), row = N.canBid(dale, roofer).rows.find(r => r.k === 'Area');
      ok(E + '2: a country-wide buyer\u2019s office is not the place of work: no region named, a check, never a Skip, in no region\u2019s list', dv.v === 'maybe' && /only region on record, the South West, may be just its buyer\u2019s address/.test(dv.why) && row.s === 'check' && !BS.inRegion(dale, 'South West') && BS.noRegion(dale) && /the South West, may be just its buyer\u2019s address/.test(N.placeNote(dale)), dv.why);
      const roof = J({ id: 'o2', regions: ['North East'], place_from: 'buyer', buyer: 'Newcastle City Council', value: 8000000 }), rv = V(roof, C(), P({ areas: ['North East'], home: 'North East', min: '', max: '' })), far = V(roof);
      ok(E + '26: a council job that names no region is in its council\u2019s region, and the page says so', /The notice names no region; its buyer, Newcastle City Council, is in the North East/i.test(N.placeNote(roof)) && rv.v === 'maybe' && far.v === 'no-go' && /the buyer\u2019s region: the notice names none/.test(far.why) && V(J({ regions: ['North East'], place_from: 'buyer' }), C(), P({ areas: ['North East'], min: '', max: '50000' })).v === 'go', far.why);
      ok(E + '3: a council notice that lists nine regions shows its council\u2019s, and the page now says the notice lists nine', /lists 9 regions; its buyer, Edwinstowe Parish Council, is in the East Midlands/.test(N.placeNote(J({ regions: ['East Midlands'], regions_listed: 9, place_from: 'buyer', buyer: 'Edwinstowe Parish Council' }))) && N.placeNote(J()) === '');
      BS.data.tenders = [dale]; BS.data['bid-cards'] = { cards: { o1: C() } };
      ok(E + '2: the notice page carries the note and "No region named"', /id="placenote">The only region on record/.test(view('/t/:id', { id: 'o1' })) && /<dd>No region named<\/dd>/.test(view('/t/:id', { id: 'o1' })));
      // 4, 7: the award list
      BS.data.awards = [['a1', ['Scotland']], ['a2', [YH]], ['a3', ['UK-wide']]].map(x => ({ id: x[0], title: 'Award ' + x[0], buyer: 'B', buyer_id: 'b', regions: x[1], trades: ['roofing'], value: 5000, counted: true, date: '2026-12-01', suppliers: ['S'], supplier_ids: ['s'], url: 'https://x.test/' }));
      BS.data.buyers = [{ id: 'b', name: 'B', kind: 'Councils' }]; BS.config = Object.assign({}, BS.config, { free_limits: {} });
      store['bs:awardFilters'] = JSON.stringify({ area: YH });
      const al = view('/awards');
      ok(E + '4, 7: the area filter shows only awards of that area, and says how many name no region', /Award a2/.test(al) && !/Award a1/.test(al) && !/Award a3/.test(al) && /id="anoregion">1 more award that fits the other filters names no region/.test(al), (al.match(/id="anoregion">[^<]*/) || [''])[0]);
      ok(E + 'review: the awards an area filter leaves out can be opened', /id="seenoregion">Show it<\/button>/.test(al) && /value="UK-wide">No region named/.test(al));
      store['bs:awardFilters'] = JSON.stringify({ area: 'UK-wide' });
      const nr = view('/awards');
      ok(E + 'review: "No region named" lists only those awards, with no note about itself', /Award a3/.test(nr) && !/Award a1/.test(nr) && !/Award a2/.test(nr) && !/anoregion/.test(nr));
      ok(E + 'review: a place read from the description is not said to be from the title', N.placeNote(J({ place_from: 'text' })) === 'Place: read from the notice\u2019s description.');
      store['bs:awardFilters'] = '{}';
      ok(E + '7: an award with no region reads "No region named", not "UK-wide"', /Area: No region named/.test(view('/awards')) && !/Area: UK-wide/.test(view('/awards')));
      // 9
      const pound = J({ id: 'o3', value: null, value_published: 1 });
      ok(E + '9: a \u00a31 placeholder is "Not published" everywhere, and the page says what the notice gives', BS.ui.valueText(pound) === 'Not published' && /value is a placeholder, not a price/.test(V(pound).why) && /value not published/.test(N.summary(pound)) && /the notice gives \u00a31, which is a placeholder/.test(N.explain(pound).items[1].text), V(pound).why);
      // 10
      const fw = J({ id: 'o4', value: 1500000, lots: 4 }); BS.data['bid-cards'] = { cards: { o4: C({ shape: 'framework' }) } };
      ok(E + '10: a framework\u2019s figure is a ceiling, never "worth about ... by the buyer\u2019s estimate"; nor is a figure for several lots', /with a ceiling of \u00a31\.5m for all the work under it, not one job/.test(N.summary(fw)) && !/worth about|estimate/.test(N.summary(fw)) && /is the ceiling for all the work/.test(N.explain(fw).items[1].text) && /with \u00a31\.5m for its 4 lots together/.test(N.summary(J({ id: 'o5', value: 1500000, lots: 4 }))) && /worth about \u00a345k by the buyer/.test(N.summary(J({ id: 'o6' }))), N.summary(fw));
      ok(E + '10: a ceiling inside the job size set is no proof of a job\u2019s size', N.sizeFit(J({ value: 40000 }), C({ shape: 'framework' }), roofer) === 'ceiling' && N.sizeFit(J({ value: 40000 }), C(), roofer) === 'ok');
      // 11
      ok(E + '11: the history note never says "a few a month"', !allJs().some(f => /a few a month at most\)\. The full/.test(fs.readFileSync(f, 'utf8'))) && BS.historyNote([]) === 'No award notices are loaded.');
      // 12
      ok(E + '12: the price graph says its count is of awards that give a value, so it is not read as every award', /award that gives' : ' awards that give'\) \+ ' a contract value/.test(read('js/charts.js')) && /there are more awards than this in the award history/.test(read('js/charts.js')));
      // 13
      BS.data.regions = { regions: [], credit: '' };
      BS.data.tenders = [J({ id: 'm1', title: 'Roof abroad', overseas: 'Cyprus', overseasWhy: 'Cyprus', regions: [BS.OUTSIDE] }), J({ id: 'm2', title: 'Wiring abroad', trades: ['electrical'], overseas: 'Cyprus', overseasWhy: 'Cyprus', regions: [BS.OUTSIDE] }), J({ id: 'm3' })];
      const mp = view('/find/map', {}, { trade: 'electrical' }), mall = view('/find/map', {}, { trade: 'all' });
      ok(E + '13: "Outside the UK" on the map follows the trade picked and says a region does not change it', /Outside the UK \(1\)/.test(mp) && /Wiring abroad/.test(mp) && !/Roof abroad/.test(mp) && /a region does not change this list/.test(mp) && /Outside the UK \(2\)/.test(mall));
      // 14 to 18: example mode and Home
      const exT = BS.example.tendersFor(P({ trades: ['roofing'], areas: [YH], home: YH, min: '', max: '50000' }));
      ok(E + '14: a made-up tender has no link to a notice', exT.every(t => !t.url));
      BS.ex = true; BS.data.tenders = exT; BS.example.setPrefs(P({ trades: ['roofing'], areas: [YH], home: YH, min: '', max: '250000' }));
      const et = view('/t/:id', { id: 'ex:1' });
      ok(E + '14: its page says so in place of the "Official notice" button', /id="nonotice">This tender is made up/.test(et) && !/Official notice<\/a>/.test(et));
      BS.ex = false;
      store['bs:prefs'] = JSON.stringify(P({ areas: [YH], home: YH, reach: 'region', min: '', max: '50000' }));
      BS.data.tenders = [J({ id: 'h1', title: 'Good roof', method: 'Open procedure' }), J({ id: 'h2', title: 'Huge roof', value: 9000000 }), J({ id: 'h3', title: 'Roof two', value: null, method: 'Restricted procedure' }), J({ id: 'h4', title: 'Call-off roof', method: 'Call-off from a framework agreement' })];
      BS.data['bid-cards'] = { cards: { h1: C(), h2: C(), h3: C(), h4: C() } };
      const home = view('/'), tile = home.slice(home.indexOf('id="sbrows"'), home.indexOf('</ul>', home.indexOf('id="sbrows"')));
      ok(E + '15: no Skip under "Your best matches"', /Good roof/.test(tile) && !/data-verdict="no-go"/.test(tile) && !/Huge roof|Call-off roof/.test(tile));
      ok(E + '16: "See all 4 matches" says how many are Skips', /See all 4 matches \(2 are Skips\)/.test(home));
      const w3 = N.pickWhy(BS.data.tenders[2]), w1 = N.pickWhy(BS.data.tenders[0]);
      ok(E + '17: what to check first reads as words', N.list(w3.check) === 'the size of the job (the notice gives no value) and the questionnaire (the buyer shortlists firms before asking for prices)', N.list(w3.check));
      ok(E + '18: the pick\u2019s reasons are short sentences, not one run-on "Because"', /^Why: roofing is your trade, Yorkshire and the Humber is in your area and \u00a345k is in your range\. It closes on [^.]*, so there is time to prepare\. Anyone can bid \(open procedure\)\.$/.test(N.pickText(w1)) && !/Because /.test(home), N.pickText(w1));
      BS.data.tenders = BS.data.tenders.slice(1, 2); ok(E + '15: with nothing but Skips the tile says so', /id="sballskip">The one open tender in your trade and area is a Skip/.test(view('/')));
      // 19 to 24
      signed = false; const sp = view('/welcome'), src = read('js/screens/splash.js');
      ok(E + '19: "Source: the official award notice." when the service is not known', /\|\| 'the official';/.test(src) && !/the official notice award/.test(src));
      ok(E + '20: the welcome page says the box is ticked, as sign-up and the Terms do', /Before an account is made you are asked to tick/.test(sp) && !/By signing up you agree/.test(sp));
      ok(E + '21: published award values are not called payments', !/what they were paid/.test(sp) && /the contract values published/.test(sp) && !/What this buyer pays/.test(read('js/screens/buyers.js')));
      ok(E + '22: the welcome page says why the price is in Canadian dollars and why there is none in pounds', /id="spwhycad">Bidly is run from Canada/.test(sp) && /no source for one/.test(sp) && !/\u00a3\d/.test(sp.slice(sp.indexOf('sppriceline'), sp.indexOf('sp-art'))));
      const off = view('/terms'); BS.config = Object.assign({}, BS.config, { payments: 'live' }); const on = view('/terms'); BS.config = JSON.parse(read('config.json'));
      ok(E + '23: while Pro is not on sale the Terms say its payment terms do not apply yet; on sale they stand alone', /Paying for Pro \(not on sale yet\)/.test(off) && /id="payfuture"/.test(off) && !/payfuture|not on sale yet/.test(on) && /You can cancel at any time/.test(on));
      ok(E + '24: Help asks about the words the app shows', /Why does a value say \u201cNot published\u201d\?/.test(view('/help')) && !/show as a dash/.test(view('/help')));
      // 27
      store['bs:prefs'] = JSON.stringify(P({ trades: [], areas: [], home: '', min: '', max: '' })); BS.data.buyers = [{ id: 'b', name: 'B', kind: 'Councils', awards: 1, trades: [], regions: [] }];
      const b0 = view('/buyers'); store['bs:prefs'] = JSON.stringify(P({})); const b1 = view('/buyers');
      ok(E + '27: the buyers\u2019 order is named for what it is', /Sort: Most awards and open tenders/.test(b0) && /Sort: Your trade and area first/.test(b1) && !/Relevance/.test(b0 + b1));
      ok(E + 'the Terms\u2019 date and version moved on 28 Dec 2026 (Google-only sign-in, alert emails), so members are asked to agree again', BS.LEGAL.version === '2026-12-28');
      ok(E + 'the Terms\u2019 date and version moved on 28 Dec 2026 (Google-only sign-in, alert emails), so members are asked to agree again', BS.LEGAL.version === '2026-12-28');
      ok(E + 'the AI assistant stays off', BS.config.ai_enabled === false && BS.config.payments === 'off');
    } catch (e) { ok(E + 'the batch O checks ran to the end', false, e.stack); }
    BS.ex = realEx; BS.auth = realAuth; BS.config = realCfg; global.location = locBefore; BS.data.meta = metaBefore; delete store['bs:awardFilters'];
    if (prefsBefore == null) delete store['bs:prefs']; else store['bs:prefs'] = prefsBefore;
    BS.data.awards = []; BS.data.tenders = []; BS.data.buyers = []; delete BS.data['bid-cards'];
  }

  // ── batch P (22 Dec 2026: the next persona test): who may bid, joined buyers, typed searches, midnight closings, sources behind ──
  {
    const E = 'batch P: ', read = f => fs.readFileSync(path.join(APP, f), 'utf8'), R = {};
    BS.route = (p, d) => { R[p] = d; }; BS.id = encodeURIComponent;
    const realAuth = BS.auth, realCfg = BS.config, prefsBefore = store['bs:prefs'], followBefore = store['bs:follow'], locBefore = global.location, metaBefore = BS.data.meta;
    let signed = true;
    global.location = { hash: '#/', pathname: '/', search: '', origin: 'https://bidly.guru' };
    BS.auth = Object.assign({}, realAuth || {}, { ready: () => true, signedIn: () => signed, email: () => 'tester@example.test', needsConsent: () => false });
    BS.config = JSON.parse(read('config.json'));
    BS.data.meta = Object.assign({}, metaBefore, { trades: [['roofing', 'Roofing'], ['groundworks', 'Groundworks & concrete'], ['scaffolding', 'Scaffolding & access']], sources: [['Find a Tender', 'x']], counts: { awards: 1, buyers: 1, suppliers: 1 }, updated: BS.today(),
      source_status: { pcs: { name: 'Public Contracts Scotland', last_refreshed: '2026-12-22T05:00:00Z', last_error_at: '2026-12-20T05:00:00Z' }, s2w: { name: 'Sell2Wales', last_refreshed: null, last_error_at: '2026-12-22T12:52:58Z' } } });
    const view = (r, params, query) => R[r].view({ params: params || {}, query: query || {}, path: r });
    try {
      ['find', 'tender', 'pages', 'buyers', 'map'].forEach(f => { const m = path.join(APP, 'js', 'screens', f + '.js'); delete require.cache[require.resolve(m)]; require(m); });
      const NW = 'North West', YH = 'Yorkshire and the Humber', nw = P({ areas: [NW], home: NW, min: '', max: '' }), yh = P({ areas: [YH, NW], home: YH, reach: 'near', min: '', max: '' });
      const C = o => Object.assign({ verdict: 'maybe', why: 'no-ratio', tier: 'median', n: 0, est: null, shape: 'job', 'class': 'works', cap: null, ng: false }, o || {});
      const J = o => T(Object.assign({ regions: [NW], value: 45000, trades: ['roofing'], method: 'Open procedure' }, o || {})), V = (t, p) => N.verdict(t, C(), p === undefined ? nw : p);
      const Q = 'Wigan Council has elected to reserve this competition to Contractors based within the Wigan Borough or within the county of Greater Manchester.';
      const ash = J({ id: 'p1', reserved: { kind: 'area', quote: Q, regions: [NW] } }), free = J({ id: 'p2' }), all = o => N.explain(o).items.map(i => i.text).join(' ');
      ok(E + '1: the same job with no limit is still a Bid', V(free).v === 'go' && N.method(free).s === 'ok', V(free).why);
      ok(E + '1: reserved for firms of one area: never a Bid, and the reason says so first', V(ash).v === 'maybe' && /^The buyer has reserved this for firms based in one area: check that your firm is based in the area/.test(V(ash).why), V(ash).why);
      ok(E + '1: a firm whose own region is another is told to Skip', V(ash, yh).v === 'no-go' && /Reserved for firms based in the North West, and your region is Yorkshire and the Humber/.test(V(ash, yh).why), V(ash, yh).why);
      ok(E + '1: signed out it is said too', V(ash, null).v === 'maybe' && /reserved this for firms based in one area/.test(V(ash, null).why) && /never shown as a Bid; set your trades and area to see if it is a Skip\.$/.test(V(ash, null).why) && !/for a Bid or Skip/.test(V(ash, null).why), V(ash, null).why);
      ok(E + '1: nowhere is it said that any firm can bid; the notice\u2019s own sentence is shown', !/any firm can send|anyone can bid/i.test(all(ash) + N.canBid(ash, nw).rows.map(r => r.why).join(' ') + N.pickText(N.pickWhy(ash))) && all(ash).includes(Q) && N.checklist(ash).some(i => i.id === 'limit' && i.text.includes(Q)), N.pickText(N.pickWhy(ash)));
      const kinds = { uk: ['maybe', /firms in the UK/], small: ['maybe', /small and medium firms/], supported: ['maybe', /supported businesses/], invited: ['no-go', /Only firms the buyer has invited/], members: ['no-go', /already on the buyer\u2019s framework/], other: ['maybe', /not every firm can bid/], strange: ['maybe', /not every firm can bid/] };
      ok(E + '1: every kind of limit gives Maybe or Skip with its reason, never a Bid', Object.keys(kinds).every(k => { const v = V(J({ reserved: { kind: k, quote: 'x' } })); return v.v === kinds[k][0] && kinds[k][1].test(v.why); }), Object.keys(kinds).map(k => V(J({ reserved: { kind: k, quote: 'x' } })).why).join(' | '));
      // 28 Dec 2026, the audit: what is open, and limits given only as a code
      {
        const ago = d => new Date(Date.parse(BS.today() + 'T00:00:00Z') - d * 864e5).toISOString().slice(0, 10), open = o => BS.isOpen(T(Object.assign({ deadline: '' }, o)));
        ok(E + 'audit 1: a tender with no closing date is open for 30 days after it was published, not for as long as it is stored', open({ published: ago(3) }) && open({ published: ago(30) }) && !open({ published: ago(31) }) && /may have closed/.test(BS.shutWhy(T({ deadline: '', published: ago(31) }))));
        ok(E + 'audit 16: a notice that asks for no bid is not open, whatever its dates, and says why', ['planned', 'notice', 'closed'].every(k => !BS.isOpen(T({ not_open: k }))) && /marked as planned/.test(V(J({ not_open: 'planned', deadline: '' })).why) && /does not ask for bids/.test(V(J({ not_open: 'notice', deadline: '' })).why));
        ok(E + 'audit 1: the date to ask to take part by says so', /\(to ask to take part\)$/.test(BS.ui.closes(T({ deadline_kind: 'take_part' }))) && !/take part/.test(BS.ui.closes(T({}))));
        ok(E + 'merge 28 Dec: a take-part date at midnight says both, and the tender page and brief label it', BS.ui.closes(T({ deadline_kind: 'take_part', deadline: '2099-01-14T00:00:00Z' })).startsWith('midnight, end of 13 Jan') && /to ask to take part\)$/.test(BS.ui.closes(T({ deadline_kind: 'take_part', deadline: '2099-01-14T00:00:00Z' }))) && ['tender', 'brief'].every(f => /'take_part' \? 'Ask to take part by' : 'Closes'/.test(read('js/screens/' + f + '.js'))));
        { const day = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10); ok(E + 'merge 28 Dec: an undated tender counts its 30 days from the day it was published, midnight or not', BS.isOpen(T({ deadline: '', published: day(30) + 'T00:00:00Z' })) === BS.isOpen(T({ deadline: '', published: day(30) }))); }
        const sme = N.limit(J({ reserved: { kind: 'small', quote: '' } })), area = N.limit(J({ reserved: { kind: 'area', quote: '', place: 'Worcestershire', more: { kind: 'small', quote: '' } } }));
        ok(E + 'audit 2: a job kept for small firms says most trade firms qualify, quotes nothing, and never says supported businesses', /Most trade firms qualify/.test(sme.full) && !/\u201c|supported/.test(sme.full) && /Worcestershire/.test(area.full) && /small and medium/.test(area.full), sme.full + ' | ' + area.full);
      }
      ok(E + '1: members of a dynamic market: any firm can join, so Maybe', V(J({ reserved: { kind: 'members', quote: 'restricted to members of the Dynamic Market for Legionella' } })).v === 'maybe');
      ok(E + '1: some lots reserved, or a trade body asked for, is Maybe with its own words, whatever the kind', V(J({ reserved: { kind: 'invited', quote: 'Lot 2 is reserved', part: true } })).v === 'maybe' && /some of the lots/.test(V(J({ reserved: { kind: 'area', part: true, quote: 'x', regions: [NW] } }), yh).why) && V(J({ reserved: { kind: 'body', quote: 'members of LEIA' } })).v === 'maybe' && /belong to a named body/.test(V(J({ reserved: { kind: 'body', quote: 'members of LEIA' } })).why));
      const twin = (o, p) => BS.dedupe([J(Object.assign({ id: 'cf:tender:a', title: 'Twin job', deadline: '2027-01-08T12:00:00Z', published: '2026-12-20', reserved: { kind: 'uk', quote: 'x' } }, o)), J(Object.assign({ id: 'fts:tender:b', title: 'Twin job', deadline: '2027-01-08T12:00:00Z', published: '2026-12-21' }, p))]);
      ok(E + '1: one tender on two services keeps the limit either copy gives; a later notice with a new closing date speaks for itself', twin().length === 1 && twin()[0].id === 'fts:tender:b' && !!twin()[0].reserved && !twin({}, { deadline: '2027-02-08T12:00:00Z' })[0].reserved);
      ok(E + '1: every limit asked about has words under Check first', ['area', 'uk', 'small', 'supported', 'other'].every(k => { const l = N.limit(J({ reserved: { kind: k } })); return N.pickWhy(J({ reserved: { kind: k, quote: '' } })).check.includes(l.check); }));
      BS.data.tenders = [ash, free]; BS.data['bid-cards'] = { cards: { p1: C(), p2: C() } }; store['bs:prefs'] = JSON.stringify(nw);
      ok(E + '1: the notice page shows who can bid', /id="wholimit"/.test(view('/t/:id', { id: 'p1' })) && !/id="wholimit"/.test(view('/t/:id', { id: 'p2' })));
      // 5: one buyer, its old ids still open and still followed
      BS.data.buyers = [{ id: 'kirklees-council', name: 'Kirklees Council', also: ['council-of-the-borough-of-kirklees'], kind: 'Councils', awards: 2, counted: 0, total: 0, trades: [], regions: [], by_year: [], trade_value: [] }]; BS.data.awards = [];
      ok(E + '5: a link to a buyer\u2019s old id opens the joined buyer', BS.byId('buyers', 'council-of-the-borough-of-kirklees') === BS.data.buyers[0] && BS.byId('buyers', 'none') === undefined);
      store['bs:follow'] = JSON.stringify(['council-of-the-borough-of-kirklees']);
      ok(E + '5: a follow made under the old id still counts', /Following<\/span>/.test(view('/buyers')) && /aria-pressed="true"/.test(view('/buyer/:id', { id: 'kirklees-council' })));
      // find work
      signed = false; BS.data.tenders = [free, J({ id: 'p3', trades: ['groundworks'], title: 'Car park' })];
      const typed = view('/find', {}, { ask: 'roofing in the North West' });
      ok(E + 'a typed search is counted as one, not as "in all, every trade and area"', /1 open tender for this search \(of 2 open in all\)/.test(typed) && !/in all, every trade and area/.test(typed) && /in all, every trade and area/.test(view('/find')));
      ok(E + '"re-roof", "reroof" and "re-roofing" are read as Roofing', ['re-roof', 'reroof leeds', 're-roofing in Yorkshire', 'roof'].every(q => { const f = N.parseAsk(q, BS.data.meta).f; return f.trades.join() === 'roofing' && !f.words.length; }));
      // words
      ok(E + 'a closing time of 00:00 is said as the day before it, everywhere the same (28 Dec)', BS.dateTime('2027-01-08T00:00:00Z') === 'Thu 7 Jan 2027, midnight (the end of that day)' && BS.closesOn('2027-01-08T00:00:00Z', true) === 'midnight, end of 07 Jan' && BS.closesOn('2027-01-08T12:00:00Z', true) === '08 Jan' && BS.daysTo('2027-01-08T00:00:00Z') === BS.daysTo('2027-01-07T12:00:00Z') && !/night/.test(BS.dateTime('2027-01-08T12:00:00Z')) && BS.atMidnight('2027-01-08T00:00:00Z') && !BS.atMidnight('2027-01-08'));
      ok(E + 'the summary of a notice with no trade is two sentences', /has work in the North West, worth about \u00a345k by the buyer\u2019s estimate\. Trade not stated: read the scope\./.test(N.summary(J({ trades: [] }))), N.summary(J({ trades: [] })));
      const src = view('/sources');
      ok(E + 'a source whose last read failed is said to be behind, one that recovered is not, and one never read at all says so (28 Dec)', /Bidly has not been able to read Sell2Wales yet\. Welsh notices here come from the other services\./.test(src) && !/Sell2Wales did not answer/.test(src) && (BS.data.meta.source_status.s2w.last_refreshed = '2026-12-01T06:00:00Z', /Sell2Wales did not answer in full on 22 Dec 2026 \(last read in full on 01 Dec 2026\)/.test(view('/sources'))) && !/Public Contracts Scotland did not/.test(src));
      ok(E + 'the AI assistant stays off', BS.config.ai_enabled === false && BS.config.payments === 'off');
    } catch (e) { ok(E + 'the batch P checks ran to the end', false, e.stack); }
    BS.auth = realAuth; BS.config = realCfg; global.location = locBefore; BS.data.meta = metaBefore;
    if (prefsBefore == null) delete store['bs:prefs']; else store['bs:prefs'] = prefsBefore;
    if (followBefore == null) delete store['bs:follow']; else store['bs:follow'] = followBefore;
    BS.data.awards = []; BS.data.tenders = []; BS.data.buyers = []; delete BS.data['bid-cards'];
  }

  // ── batch Q (22 Dec 2026: the next persona test): named approvals, notices not read whole, where the place comes from ──
  {
    const E = 'batch Q: ', prefsBefore = store['bs:prefs'], cfg = BS.config, authBefore = BS.auth, R = {};
    BS.route = (p, d) => { R[p] = d; };
    try {
      const NW = 'North West', nw = P({ areas: [NW], home: NW, min: '5000', max: '250000' });
      const C = o => Object.assign({ verdict: 'maybe', why: 'no-ratio', tier: 'median', n: 0, est: null, shape: 'job', 'class': 'works', cap: null, ng: false }, o || {});
      const J = o => T(Object.assign({ regions: [NW], value: 130000, trades: ['roofing'], method: 'Below threshold - open competition' }, o || {})), V = (t, p) => N.verdict(t, C(), p === undefined ? nw : p);
      const said = t => [N.method(t).why, N.method(t).short, N.canBid(t, nw).rows.map(r => r.why).join(' '), N.explain(t).items.map(i => i.text).join(' '), N.checklist(t).map(i => i.text).join(' '), N.pickText(N.pickWhy(t)), BS.methodGloss(t.method), V(t).why].join(' ');
      const ANY = /any firm can|anyone can|open to any firm/i;
      // 1: "Bidders must be Bauder approved contractors" (Stanley Road, Bootle) was a Bid that anyone could bid for
      const Q = 'Bidders must be Bauder approved contractors.', st = J({ id: 'q1', reserved: { kind: 'accredited', quote: Q } });
      ok(E + '1: a named approval: Maybe, never a Bid, and the reason is the notice\u2019s own sentence', V(st).v === 'maybe' && V(st).why.includes('The notice says \u201c' + Q + '\u201d Check that your firm holds it.'), V(st).why);
      ok(E + '1: the meaning of "Open procedure" does not promise that any firm can bid', !ANY.test(BS.methodGloss('Open procedure')) && /may still limit who can bid/.test(BS.methodGloss('Open procedure')));
      ok(E + '1: no screen says anyone can bid; explain, the checklist and the page quote it', !ANY.test(said(st)) && N.explain(st).items[0].k === 'Who can bid' && N.explain(st).items[0].text.includes(Q) && N.checklist(st).some(i => i.id === 'limit' && i.text.includes(Q)), said(st));
      ok(E + '1: it is not listed as unchecked, but any other accreditation is', N.canBid(st, nw).unknown.includes('any other accreditations') && !N.canBid(st, nw).unknown.includes('accreditations') && !/not in the notice data/.test(N.canBid(st, nw).unknownText));
      ok(E + '1: a long sentence is not put on the card, and signed out it is said too', /^The notice asks for a named approval, licence or accreditation: check that your firm holds the approval it asks for\./.test(V(J({ reserved: { kind: 'accredited', quote: 'x '.repeat(100) } })).why) && V(st, null).v === 'maybe' && V(st, null).why.includes(Q), V(st, null).why);
      ok(E + '1: "Check first" on Home names it', N.pickWhy(st).check.includes('that your firm holds the approval it asks for'));
      ok(E + '1: explain does not say that a notice asking for an approval names no certificates, nor speak for the part of a text it does not keep', /names no other certificates/.test(N.explain(J({ reserved: { kind: 'accredited', quote: Q }, description: 'Scope.' })).noFlags) && /^The start of the notice, which is all of its text Bidly keeps, names no certificates/.test(N.explain(J({ description: 'Scope of the\u2026' })).noFlags) && /^The notice text names no certificates/.test(N.explain(J({ description: 'Scope.' })).noFlags));
      const two = J({ reserved: { kind: 'area', quote: 'Only suppliers based in Leeds may bid.', regions: [NW], more: { kind: 'accredited', quote: Q } } });
      ok(E + '1: two limits in one notice are both quoted', V(two).v === 'maybe' && N.limit(two).full.includes('Leeds') && N.limit(two).full.includes('It also says: \u201c' + Q) && N.canBid(two, nw).unknown.includes('any other accreditations'), N.limit(two).full);
      // 2: a notice not read from start to end
      const cut = J({ id: 'q2', read_whole: undefined }), whole = J({ id: 'q3' });
      ok(E + '2: read whole and nothing found: a Bid, and anyone can bid', V(whole).v === 'go' && N.method(whole).short === 'Anyone can bid' && ANY.test(said(whole)));
      ok(E + '2: not read whole: nowhere is it said that anyone can bid, and it is a Maybe that says why', !ANY.test(said(cut)) && N.method(cut).s === 'check' && V(cut).v === 'maybe' && /^Fits your trade, area and job size\. Bidly has not read the whole of this notice yet, so it does not know who may bid: check the official notice\.$/.test(V(cut).why), V(cut).why);
      ok(E + '2: a clearer reason is said first', /^A framework/.test(N.verdict(cut, C({ shape: 'framework' }), nw).why) && /who may bid/.test(N.verdict(cut, C({ shape: 'framework' }), nw).why), N.verdict(cut, C({ shape: 'framework' }), nw).why);
      ok(E + '2: a Skip stays a Skip, and a limit already found is shown', V(J({ read_whole: undefined, regions: ['London'] })).v === 'no-go' && V(J({ read_whole: undefined, reserved: { kind: 'invited', quote: 'x' } })).v === 'no-go' && !/has not read the whole/.test(V(J({ read_whole: undefined, reserved: { kind: 'accredited', quote: Q } })).why));
      ok(E + '2: explain, the checklist and "Check first" say it, whatever the procedure', N.explain(J({ read_whole: undefined, method: 'Restricted procedure' })).items.some(i => i.k === 'Who can bid' && /has not read the whole/.test(i.text)) && N.checklist(cut).some(i => i.id === 'who') && !N.checklist(whole).some(i => i.id === 'who') && N.pickWhy(cut).check.some(x => /who may bid/.test(x)), JSON.stringify(N.pickWhy(cut).check));
      ok(E + '2: a tender from data with no mark at all counts as not read', N.unread({}) && !N.unread({ read_whole: true }));
      BS.id = encodeURIComponent; BS.auth = Object.assign({}, authBefore || {}, { ready: () => true, signedIn: () => true, email: () => 'tester@example.test', needsConsent: () => false }); BS.config = JSON.parse(fs.readFileSync(path.join(APP, 'config.json'), 'utf8'));
      const m = path.join(APP, 'js', 'screens', 'tender.js'); delete require.cache[require.resolve(m)]; require(m);
      BS.data.tenders = [cut, whole, st]; BS.data['bid-cards'] = { cards: { q1: C(), q2: C(), q3: C() } }; store['bs:prefs'] = JSON.stringify(nw);
      const page = id => R['/t/:id'].view({ params: { id }, query: {}, path: '/t/:id' });
      ok(E + '2: the notice page says who can bid is not checked yet, only when it is not', /id="whounread"/.test(page('q2')) && !/id="whounread"/.test(page('q3')) && !/id="whounread"/.test(page('q1')) && page('q1').includes(Q) && !ANY.test(page('q2')) && !ANY.test(page('q1')), (page('q2').match(/.{60}(?:any firm can|anyone can).{60}/i) || [''])[0]);
      const b = N.briefing([cut, st, J({ id: 'q4', method: 'Call-off from a framework agreement' })], nw, {});
      ok(E + '2: Home counts them without saying they are open to any firm', !ANY.test(b.lines.join(' ')) && /not limited to firms already chosen \(a framework or an invitation\)/.test(b.lines.join(' ')), b.lines.join(' '));
      BS.ex = true; const ex = BS.example ? BS.example.tendersFor(nw) : []; BS.ex = false;
      ok(E + '2: made-up example tenders are read whole', !BS.example || ex.length > 0 && ex.every(t => t.read_whole === true));
      // 4: where the place comes from
      ok(E + '4: a place taken from another stored notice is said to be, and to be checked', /the body its text says the work is for works in Wales, by its other notices\. Check/.test(N.placeNote(J({ regions: ['Wales'], place_from: 'client' }))) && /another notice of the same project is in the North West\. Check/.test(N.placeNote(J({ place_from: 'project' }))));
      ok(E + 'neither the assistant nor payments are on', BS.config.ai_enabled === false && BS.config.payments === 'off');
    } catch (e) { ok(E + 'the batch Q checks ran to the end', false, e.stack); }
    BS.config = cfg; BS.auth = authBefore; BS.data.tenders = []; delete BS.data['bid-cards'];
    if (prefsBefore == null) delete store['bs:prefs']; else store['bs:prefs'] = prefsBefore;
  }

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL crashed ' + e.stack); process.exit(1); });
