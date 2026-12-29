/* 28 Dec 2026: "What the full notice says" on a tender's page (js/screens/tender.js): the shared AI reading, from
   data/analysis/. Plain Node, no browser, no network. Run: node app/tests/analysis.test.js   (analysis.e2e.js: in Chrome) */
'use strict';
const path = require('path'), store = {};
global.window = globalThis;
global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
global.I = () => ''; global.location = { hash: '#/', pathname: '/', search: '', origin: 'https://bidly.guru' };
global.document = { addEventListener: () => {}, documentElement: { getAttribute: () => '' }, getElementById: () => null, querySelector: () => null };
let files = {}, asked = [];
global.fetch = u => { asked.push(u); return u in files ? Promise.resolve({ ok: true, json: () => Promise.resolve(files[u]) }) : Promise.reject(new Error('404')); };
const js = f => require(path.join(__dirname, '..', 'js', f + '.js'));
['core', 'data', 'nudge/fit', 'nudge/text', 'nudge/market', 'nudge/ask', 'reader', 'ai', 'billing', 'ui'].forEach(js);
const BS = window.BS, R = {}; BS.route = (p, d) => { R[p] = d; }; BS.id = encodeURIComponent; js('screens/tender');
let pass = 0, fail = 0, pro = false;
const ok = (name, c, extra) => { console.log((c ? 'PASS ' : 'FAIL ') + 'analysis: ' + name + (c || !extra ? '' : ' :: ' + extra)); c ? pass++ : fail++; };
BS.billing.isPro = () => pro;
const T = { id: 'fts:tender:a', title: 'Roof', url: 'https://www.find-tender.service.gov.uk/Notice/1-2026' };
const READ = { id: T.id, h: 'x', v: 1, at: '2026-12-28', facts: { contract: { months: 24 }, lots: { n: 3 }, documents: 'unknown', award_criteria: [{ name: 'Quality', weight: 60 }, { type: 'price', weight: 40 }] },
  read: { summary: 'Re-roofing of 12 <b>blocks</b>.', suggestion: 'skip', requirements: ['CHAS or the same.'], why: [
    { text: 'The site visit is a must.', refs: ['notice'] }, { text: 'It closes in 9 days.', refs: ['s:days_left', 'notice'] }, { text: 'The rules card says maybe.', refs: ['card'] },
    { text: 'Similar work went for £90,000.', refs: ['e1'] }, { text: 'The last supplier may bid again.', refs: ['i1', 'card'] }] },
  evidence: { e1: { title: 'Old roof', url: 'https://example.test/a' }, i1: { title: 'Bad link', url: 'javascript:alert(1)' } } };
const publish = (e, id) => { ['analysis/index', 'analysis/ab'].forEach(BS.forget); files = { 'data/analysis/index.json': { items: { [id || T.id]: { f: 'ab' } } }, 'data/analysis/ab.json': { items: { [id || T.id]: e } } }; };
const draw = async t => { const box = { hidden: true, innerHTML: '' }; await BS.fillReading(box, t || T); return box; };
(async () => {
  BS.config = { analysis_enabled: true, site: 'x' }; publish(READ);
  let b = await draw(), h = b.innerHTML;
  ok('drawn, escaped, marked as written by AI, with its date and the official notice as the authority', !b.hidden && h.includes('Re-roofing of 12 &lt;b&gt;blocks') && /Written by AI \(Claude, by Anthropic\) from the notice\u2019s text on 28 Dec/.test(h) && /can be wrong: the official notice is the authority/.test(h), h);
  ok('what you would need, the contract, the lots, how bids are scored (percentages) and the documents', ['CHAS or the same.', 'About 24 months', '<dd>3</dd>', 'Quality 60%, Price 40%', 'Probably on the buyer'].every(x => h.includes(x)), h);
  ok('the AI\u2019s own bid / maybe / skip is never shown, nor a point that only repeats the rules card', !/\bskip\b/i.test(h.replace(/It does not decide Bid, Maybe or Skip\./, '')) && !h.includes('rules card says'));
  ok('days left written on the day of reading are not shown later', !h.includes('9 days'));
  ok('Free: points from similar awards are Pro\u2019s, and said to be', h.includes('site visit') && !h.includes('90,000') && h.includes('2 more points rest on similar awards: part of Pro'));
  pro = true; h = (await draw()).innerHTML;
  ok('Pro: they show, linked to their award; an address that is not https is never a link', h.includes('90,000') && h.includes('https://example.test/a') && !h.includes('javascript:') && !h.includes('part of Pro'));
  publish(Object.assign({}, READ, { facts: { award_criteria: [{ name: 'Price', weight: 1 }, { name: 'Quality', weight: 2 }] } }));
  ok('weights that are an order, not percentages, are left out', (h = (await draw()).innerHTML).includes('Price, Quality') && !h.includes('1%'));
  BS.aliases = { 'cf:tender:b': T.id }; publish(READ, 'cf:tender:b');
  ok('read under a copy the app merged into this tender: found', !(await draw()).hidden); BS.aliases = {};
  b = await draw(Object.assign({}, T, { id: 'other' })); ok('a tender with no reading: nothing drawn, only the index asked for', b.hidden && !b.innerHTML);
  for (const [why, set] of [['no files at all', () => { ['analysis/index', 'analysis/ab'].forEach(BS.forget); files = {}; }], ['the shard is missing', () => { publish(READ); delete files['data/analysis/ab.json']; }], ['an odd shard name', () => { publish(READ); files['data/analysis/index.json'].items[T.id].f = '../../x'; }],
    ['an empty entry', () => publish({})], ['an odd entry', () => publish({ read: { summary: 'Only this.', why: 'x', requirements: null }, facts: null })]]) {
    set(); let threw = ''; try { b = await draw(); } catch (e) { threw = e.stack; }
    ok('no error with: ' + why, !threw && (why === 'an odd entry' ? !b.hidden : b.hidden), threw);
  }
  publish(READ); asked = []; BS.config = { analysis_enabled: false }; b = await draw();
  ok('analysis off: nothing asked for, nothing drawn', b.hidden && !asked.length);
  BS.config = { analysis_enabled: true }; BS.ex = true; b = await draw(); BS.ex = false; ok('example mode: nothing', b.hidden && !asked.length);
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
