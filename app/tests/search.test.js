/* Batch S: a street or place name in a search is a name, not a trade; a reading that finds nothing gives way to the words.
   Plain Node, no browser, no network. Run: node app/tests/search.test.js */
'use strict';
const path = require('path'), store = {};
global.window = globalThis;
global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
global.I = () => ''; global.location = { hash: '#/', pathname: '/', search: '', origin: 'https://bidly.guru' };
global.document = { addEventListener: () => {}, documentElement: { getAttribute: () => '' }, getElementById: () => null, querySelector: () => null };
global.fetch = () => Promise.reject(new Error('no network in tests'));
const APP = path.join(__dirname, '..'), js = f => require(path.join(APP, 'js', f + '.js'));
['core', 'data', 'nudge/fit', 'nudge/text', 'nudge/market', 'nudge/ask', 'reader', 'ai', 'billing', 'ui'].forEach(js);
const BS = window.BS, N = BS.nudge, R = {}; BS.route = (p, d) => { R[p] = d; }; BS.id = encodeURIComponent; BS.usedBonus = () => ''; js('screens/find');
BS.data.meta = { trades: [['roofing', 'Roofing'], ['civils', 'Civils'], ['electrical', 'Electrical'], ['building', 'General building & new build']], regions: ['North West', 'Yorkshire and the Humber', 'London'], updated: BS.today() };
let pass = 0, fail = 0;
const ok = (name, c, extra) => { console.log((c ? 'PASS ' : 'FAIL ') + 'batch S: ' + name + (c || !extra ? '' : ' :: ' + extra)); c ? pass++ : fail++; };
const at = d => new Date(Date.now() + d * 864e5).toISOString();
const T = (id, title, trades, regions, o) => Object.assign({ id, title, buyer: 'A Council', buyer_kind: 'Councils', regions, trades, value: 100000, deadline: at(20), published: BS.today(), method: 'Open procedure', lots: 1, url: 'https://www.find-tender.service.gov.uk/Notice/1', description: '', read_whole: true }, o);
BS.data.tenders = [
  T('stan', 'Stanley Road, Bootle - Roof Terrace Refurbishment Works', ['roofing'], ['North West']),
  T('leeds', 'Road resurfacing programme', ['civils'], ['Yorkshire and the Humber']),
  T('york', 'York Road windows', ['building'], ['London']),
  T('brid', 'Bridge Street shop units', ['building'], ['North West']),
  T('hosp', 'Hospital Road lighting columns', ['electrical'], ['North West']),
  T('flat', 'Flat roof works, Manchester depot', ['building'], ['North West'])];
BS.data['bid-cards'] = { cards: {} };
const ids = a => a.map(t => t.id).sort().join();
const read = q => N.parseAsk(q, BS.data.meta);
const search = q => { const p = read(q), fell = N.fallback(BS.data.tenders, p, BS.prefs()); return { p, fell, ids: ids(N.filter(BS.data.tenders, fell || p.f)), route: N.route(q, BS.data.meta).route }; };

for (const q of ['Stanley Road Bootle', 'stanley road, bootle', 'Stanley Rd Bootle', 'can I bid on Stanley Road Bootle']) {
  const x = search(q); ok('"' + q + '" finds the job, with no trade filter and no fallback needed', x.ids === 'stan' && !x.p.f.trades.length && !x.fell && x.route === 'search', JSON.stringify([x.ids, x.p.f]));
}
ok('a street name alone is said as the words searched', /mentioning .*stanley.*road.*bootle/.test(N.readAs(read('Stanley Road Bootle')).join(' ')) && !/Civils/.test(N.readAs(read('Stanley Road Bootle')).join(' ')));
for (const [q, name] of [['York Road', 'york'], ['Bridge Street', 'brid'], ['Hospital Road', 'hosp']]) {
  const x = search(q); ok('"' + q + '": no region, trade or buyer type is read into the name', x.ids === name && !x.p.f.regions.length && !x.p.f.trades.length && !x.p.f.kind && !x.p.notes.length, JSON.stringify([x.ids, x.p.f]));
}
for (const q of ['Castle Hill', 'Victoria Park', 'Mill Lane', 'Park Road', 'Station Road', 'London Road', 'School Road', 'Stanley Bridge', 'Victoria Park Road']) {
  const p = read(q); ok('"' + q + '" is a name: words only', p.f.street && !p.f.trades.length && !p.f.regions.length && !p.f.kind && p.f.words.join(' ') === q.toLowerCase() && N.isSearch(p), JSON.stringify(p.f));
}
for (const [q, region] of [['road resurfacing in Leeds', 'Yorkshire and the Humber'], ['Leeds road resurfacing', 'Yorkshire and the Humber'], ['London road resurfacing', 'London'], ['road works in London', 'London'],
  ['North West road resurfacing', 'North West'], ['road markings in the North West', 'North West'], ['London road contracts', 'London']]) {
  const p = read(q); ok('"' + q + '" is still a trade search in ' + region, p.f.trades.join() === 'civils' && p.f.regions.join() === region && !p.f.street, JSON.stringify(p.f));
}
for (const q of ['road resurfacing', 'roads', 'access road repairs', 'private road surfacing', 'road bridge repairs', 'steel bridge', 'highway road markings', 'tarmac road', 'drainage and road works', 'new road construction', 'unadopted road', 'car park resurfacing', 'bridge works']) {
  const p = read(q); ok('"' + q + '" names no street', !p.f.street && (q === 'car park resurfacing' || p.f.trades.indexOf('civils') >= 0), JSON.stringify(p.f));
}
{ const p = read('Kent road markings'); ok('"Kent road markings" asks no notice for "south" or "east"', !p.f.street && !p.f.words.some(w => w === 'south' || w === 'east') && p.f.trades.indexOf('civils') >= 0, JSON.stringify(p.f)); }
ok('"road resurfacing in Leeds" still finds the road job', search('road resurfacing in Leeds').ids === 'leeds' && !search('road resurfacing in Leeds').fell);
{
  const x = search('flat roof work in Greater Manchester');
  ok('a reading that finds nothing falls back to the words, without "greater"', x.fell && x.ids === 'flat' && x.fell.words.join() === 'flat,roof,manchester', JSON.stringify([x.ids, x.fell]));
  const y = search('painting in Wales'); ok('no fallback when the words find nothing either', !y.fell && y.ids === '');
  ok('no fallback when the reading finds something', !search('roofing in the North West').fell);
  ok('a size still applies to the words', !search('flat roof work in Greater Manchester under £5k').fell);
  ok('"my area" is never dropped for the words', N.fallback(BS.data.tenders, read('roof jobs in my area'), BS.prefs()) === null);
}
const view = q => R['/find'].view({ params: {}, query: q, path: '/find' }), count = h => +(/id="count"[^>]*>(\d+)/.exec(h) || [])[1];
{
  const h = view({ ask: 'Stanley Road Bootle' });
  ok('Find work lists the tender for "Stanley Road Bootle"', count(h) === 1 && /#\/t\/stan/.test(h) && !/Civils ·/.test(h) && !/id="fellback"/.test(h));
  const f = view({ ask: 'flat roof work in Greater Manchester' });
  ok('Find work says when it searched the words instead, and what it had read', count(f) === 1 && /Nudge searched the words:<\/b> “flat”, “roof” and “manchester”/.test(f) && /id="fellback">Read as Roofing · North West · [^<]*nothing open matched\./.test(f) && !/read as North West: notices/.test(f), (f.match(/id="readas">[\s\S]{0,400}/) || [''])[0]);
  ok('the trade chips count the same list', /data-trade="building"[^>]*>[^<]*<span class="n">1<\/span>/.test(f) && count(view({ ask: 'flat roof work in Greater Manchester', tr: 'building' })) === 1);
}
ok('a street name in a question about awards says the figures are not narrowed by it', /street name/.test(read('who wins work on Stanley Road').unknown.join()));
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
