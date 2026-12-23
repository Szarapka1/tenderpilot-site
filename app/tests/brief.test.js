/* Batch R: the bid brief small by default, the one bottom bar, and links that stay on their line. Plain Node, no browser, no network.
   Run: node app/tests/brief.test.js   (app/tests/brief.e2e.js checks the same screen in headless Chrome) */
'use strict';
const path = require('path'), fs = require('fs'), store = {};
global.window = globalThis;
global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
global.I = () => ''; global.location = { hash: '#/', pathname: '/', search: '', origin: 'https://bidly.guru' };
global.document = { addEventListener: () => {}, documentElement: { getAttribute: () => '' }, getElementById: () => null, querySelector: () => null };
global.fetch = () => Promise.reject(new Error('no network in tests'));
const APP = path.join(__dirname, '..'), js = f => require(path.join(APP, 'js', f + '.js')), read = f => fs.readFileSync(path.join(APP, f), 'utf8');
['core', 'data', 'nudge/fit', 'nudge/text', 'nudge/market', 'nudge/ask', 'reader', 'ai', 'billing', 'ui'].forEach(js);
const BS = window.BS, N = BS.nudge, R = {}; BS.route = (p, d) => { R[p] = d; }; BS.id = encodeURIComponent; js('screens/brief');
BS.data.meta = { trades: [['roofing', 'Roofing']], regions: ['North West'], updated: BS.today() };
let pass = 0, fail = 0;
const ok = (name, c, extra) => { console.log((c ? 'PASS ' : 'FAIL ') + 'batch R: ' + name + (c || !extra ? '' : ' :: ' + extra)); c ? pass++ : fail++; };
const at = d => new Date(Date.now() + d * 864e5).toISOString(), Q = 'The Council has reserved this for firms based in the Wigan Borough.';
const T = o => Object.assign({ id: 'x', title: 'Roof replacement', buyer: 'Wigan Council', buyer_kind: 'Councils', regions: ['North West'], trades: ['roofing'], value: 120000, deadline: at(20), published: BS.today(), method: 'Open procedure', lots: 1, url: 'https://www.find-tender.service.gov.uk/Notice/1', description: 'Roof.', read_whole: true }, o);
const BRIEF = { summary: 'Roof coverings.', reason: 'Steady work.', angle: 'Show references.', researched: '2026-12-18', likely_bidders: [{ firm: 'A Roofing', why: 'won two' }], prepare: { insurance: ['Public liability'], documents: ['Method statement'] }, similar_wins: [{ title: 'Old roof', firm: 'B Roofing', value: 90000, link: 'https://www.find-tender.service.gov.uk/Notice/2' }] };
let n = 0;
const view = o => { const t = T(Object.assign({ id: 'r' + (++n) }, o)); BS.data.tenders = [t]; BS.data['bid-cards'] = { cards: {} }; return R['/t/:id/brief'].view({ params: { id: t.id }, query: {} }); };
const closed = h => h.replace(/<details class="bsec"[\s\S]*?<\/summary>[\s\S]*?<\/details>/g, ''), secs = h => [...h.matchAll(/<details class="bsec" id="bs-([a-z]+)"[^>]*>/g)].map(m => m[1] + (/ open/.test(m[0]) ? ' open' : '') + (/ hidden/.test(m[0]) ? ' hidden' : ''));
const full = view({ brief: BRIEF }), top = closed(full);
ok('every section starts closed, and the summary holds the verdict, its why, the closing time, the value, the place and who can bid', secs(full).join() === 'basis,price,wins,read,prep,assume' && /id="vwhy"/.test(top) && ['Closes', 'Value', 'Where', 'Who can bid'].every(x => top.includes('<dt>' + x + '</dt>')) && /£120,000/.test(top) && /England \(North West\)/.test(top) && /in \d+ days/.test(top), secs(full).join());
const KEEP = ['It does not predict who will win', 'Signed in, it also checks your trade, area and job size', 'It is an opinion, not from the notice: check the tender pack', 'Not a prediction of who will bid', 'Check the tender pack: it is the authority', 'published awards it read as similar work', 'Price from the tender pack', 'never compared with building work', 'the buyer\u2019s own estimate for this tender is £120,000',
  'Guide, not a quote', 'Steady work.', 'Show references.', 'A Roofing', 'Old roof', 'Public liability', 'Method statement', 'href="#/costs"', 'href="#/costs/labour"', 'id="keep"', 'Four things decide it'];
const gone = KEEP.filter(x => !full.toLowerCase().includes(x.toLowerCase()));
ok('every fact and honesty note of the old brief is still on the page', !gone.length, gone.join(' | '));
ok('no brief written: no "Our read", wins or prepare shown (the empty box is there, hidden, for the AI read)', secs(view({})).join() === 'basis,price,read hidden,assume');
for (const [name, o, want] of [['an area reservation, in the notice\u2019s own words', { reserved: { kind: 'area', quote: Q, regions: ['North West'] } }, Q], ['invited firms only', { reserved: { kind: 'invited', quote: 'Closed competition.' } }, 'Closed competition.'], ['some lots reserved', { reserved: { kind: 'small', quote: 'Lot 2 is for SMEs.', part: true } }, 'Lot 2 is for SMEs.'],
  ['a framework call-off', { method: 'Call-off from a framework agreement' }, 'If you are not already on it, you cannot bid'], ['a shortlist first', { method: 'Restricted procedure' }, 'only shortlisted firms price the job'], ['a single supplier', { method: 'Single tender action' }, 'may already be talking to one firm'], ['no procedure published', { method: '' }, 'is not published'],
  ['a reserved framework call-off: both', { method: 'Call-off from a framework agreement', reserved: { kind: 'uk', quote: 'UK firms only.' } }, 'UK firms only.']]) {
  const h = closed(view(o)); ok('who can bid is said without opening anything: ' + name, h.slice(h.indexOf('id="bwho"')).includes(want), h.slice(h.indexOf('id="bwho"'), h.indexOf('id="bwho"') + 400));
}
ok('a limit does not hide a shortlist or a single supplier', [['Restricted procedure', 'only shortlisted firms price the job'], ['Single tender action', 'may already be talking to one firm']].every(([method, want]) => {
  const h = closed(view({ method, reserved: { kind: 'area', quote: Q } })); return h.includes(Q) && h.includes(want); }) && !/any firm can|anyone can/i.test(closed(view({ reserved: { kind: 'area', quote: Q } }))));
ok('a place that is only the buyer\u2019s says so beside it, without opening anything', /<dt>Where<\/dt><dd>[^<]+<p class="bnote" id="placenote">[^<]*buyer/i.test(closed(view({ place_from: 'buyer', place_buyer: true }))) && !/id="placenote"/.test(full));
{
  const had = N.unread, was = N.UNREAD, U = 'Bidly has not read the whole of this notice yet, so it does not know who may bid';
  N.UNREAD = was || U; N.unread = had || (t => !t.read_whole);
  const h = closed(view({ read_whole: false, method: 'Restricted procedure' })), o = closed(view({ read_whole: false }));
  ok('with batch Q: a notice not read whole says so in the summary' + (had ? ', and never that any firm can bid' : ''), h.includes(U) && (!had || (o.includes(U) && !/any firm can/i.test(o))));
  if (!had) { delete N.unread; delete N.UNREAD; }
}
ok('no closing date, no value, no region: said, never blank', /Not published/.test(closed(view({ value: null }))) && closed(view({ deadline: '' })).includes(BS.esc(BS.NO_CLOSING)) && /<dt>Where<\/dt><dd>[^<]+/.test(closed(view({ regions: [] }))));
ok('the title has its own line, with nothing beside it; "Guide, not a quote" is by the page heading', /<article class="card bbrief"><h2 id="btitle">[^<]*<\/h2><p/.test(full) && /<h1 class="ptitle">Bid brief<\/h1><span class="tag yellow">Guide, not a quote<\/span><\/div><article/.test(full));
ok('a title with HTML in it is escaped', !/<img/.test(view({ title: '<img src=x>' })));
const base = read('css/base.css'), tok = read('css/tokens.css');
ok('one bottom bar on a phone: 52px, five tabs with Ask Nudge beside them, and the page\u2019s padding for that bar only', /--nav-h: 52px;/.test(tok) && /#app \.askdock \{[^}]*bottom: 0;[^}]*height: calc\(var\(--nav-h\)/.test(base) && /#app \.askdock ~ \.nav5 \{ right: var\(--ask-w\)/.test(base) && /#app \.askfab \{[^}]*min-height: 48px/.test(base) && !/var\(--nav-h\) \+ 64px/.test(base));
ok('the sign-up link in "what decides it" stays in its line and keeps a 44px tap height', /#decides \.link[^{]*\{ display: inline; min-height: 0; padding: 14px 0; \}/.test(base));
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
