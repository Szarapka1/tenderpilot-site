/* The app faults of the 28 Dec 2026 audit and the phone walkthrough: what a device keeps for whom, saves that are not lost, towns and questions,
   the map's links, awards loaded in two steps, and the words on screen. Plain Node, no browser, no network.
   Run: node app/tests/audit28.test.js */
'use strict';
const path = require('path'), fs = require('fs'), store = {}, chat = {};
global.window = globalThis;
const heard = {}; global.addEventListener = (e, f) => { (heard[e] = heard[e] || []).push(f); };
global.localStorage = new Proxy({ getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } }, { ownKeys: () => Object.keys(store), getOwnPropertyDescriptor: (t, k) => (k in store ? { enumerable: true, configurable: true, value: store[k] } : undefined) });
global.sessionStorage = { getItem: k => (k in chat ? chat[k] : null), setItem: (k, v) => { chat[k] = String(v); }, removeItem: k => { delete chat[k]; } };
global.I = () => ''; global.location = { hash: '#/', pathname: '/', search: '', origin: 'https://bidly.guru' };
global.document = { visibilityState: 'visible', addEventListener: (e, f) => { (heard[e] = heard[e] || []).push(f); }, documentElement: { getAttribute: () => '' }, getElementById: () => null, querySelector: () => null };
let net = () => Promise.reject(new Error('no network in tests')); global.fetch = (u, o) => net(u, o);
const APP = path.join(__dirname, '..'), js = f => require(path.join(APP, 'js', f + '.js')), src = f => fs.readFileSync(path.join(APP, f), 'utf8');
['core', 'data', 'nudge/fit', 'nudge/text', 'nudge/market', 'nudge/ask', 'reader', 'ai', 'billing', 'ui', 'charts', 'account'].forEach(js);
const BS = window.BS, N = BS.nudge, R = {}; BS.route = (p, d) => { R[p] = d; }; BS.id = encodeURIComponent; BS.usedBonus = () => ''; BS.toast = () => {}; BS.redraw = () => {};
['screens/find', 'screens/intel', 'screens/awards', 'screens/companies', 'screens/buyers', 'screens/map', 'screens/used'].forEach(js);
BS.config = { supabase_url: 'https://x.supabase.co', supabase_key: 'k', pro_price: { amount: 12.99, currency: 'CAD', interval: 'month' } };
BS.data.meta = { trades: [['roofing', 'Roofing'], ['groundworks', 'Groundworks & concrete'], ['civils', 'Civils & highways'], ['design-surveying', 'Design, surveying & consultancy']], regions: ['North West', 'Yorkshire and the Humber', 'South East', 'Scotland', 'London', 'Wales'], updated: BS.today() };
let pass = 0, fail = 0;
const ok = (name, c, extra) => { console.log((c ? 'PASS ' : 'FAIL ') + name + (c || !extra ? '' : ' :: ' + extra)); c ? pass++ : fail++; };
const at = d => new Date(Date.now() + d * 864e5).toISOString(), wait = ms => new Promise(r => setTimeout(r, ms));
const T = (id, title, trades, regions, o) => Object.assign({ id, title, buyer: 'Council ' + id, buyer_kind: 'Councils', regions, trades, value: 100000, deadline: at(20), published: BS.today(), method: 'Open procedure', lots: 1, url: 'https://www.find-tender.service.gov.uk/Notice/1', description: '', read_whole: true }, o);
const kept = k => JSON.parse(store['bs:' + k] || 'null');

(async () => {
  // ── an account service that keeps rows for each member ──
  const rows = {}, posts = []; let down = false;
  const who = o => String(o.headers.Authorization || '').replace('Bearer tok-', '');
  net = (u, o) => {
    const json = (status, x) => Promise.resolve({ ok: status < 300, status, text: () => Promise.resolve(x === undefined ? '' : JSON.stringify(x)) });
    if (/user_state/.test(u)) {
      if (down) return Promise.reject(new TypeError('Failed to fetch'));
      if (o.method === 'POST') { const b = JSON.parse(o.body); posts.push({ who: who(o), key: b.key, value: b.value, keepalive: o.keepalive }); (rows[who(o)] = rows[who(o)] || {})[b.key] = b.value; return json(201); }
      return json(200, Object.entries(rows[who(o)] || {}).map(([key, value]) => ({ key, value })));
    }
    return json(200, {});
  };
  const session = id => { store['bs:session'] = JSON.stringify({ access_token: 'tok-' + id, refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id, email: id + '@example.test' } }); };
  const AGREE = { terms: BS.LEGAL.version, at: '2026-12-28T09:00:00.000Z', marketing: false, how: 'signup' };
  const start = () => { global.location.hash = '#/'; return BS.auth.boot(); };

  // ── fault 5: one phone, two people ──
  session('ann'); BS.set('seen', true); BS.set('prefs', { trades: ['roofing'], areas: ['Scotland'], consent: AGREE }); BS.set('saved', { t1: { at: 'x' } }); BS.set('reminders', { t1: { days: 2 } }); BS.set('awardFilters', { q: 'roof' }); chat['bs:chat'] = '[1]';
  await start(); await BS.auth.signOut();
  ok('5: signing out clears everything of theirs from the device but "seen", and the chat with Nudge', Object.keys(store).join() === 'bs:seen' && !chat['bs:chat'], Object.keys(store).join());
  ok('5: what was not in the account yet was sent before it was cleared', rows.ann.saved && rows.ann.saved.t1 && rows.ann.prefs.trades[0] === 'roofing');
  session('bob'); await BS.auth.pull();
  ok('5: the next person starts empty and is asked to agree; nothing was sent to their account', !kept('prefs') && !kept('saved') && BS.auth.needsConsent() && !rows.bob, JSON.stringify(rows.bob));
  delete store['bs:session']; session('ann'); await BS.auth.pull();
  ok('5: the first person gets their own things back', kept('saved').t1 && kept('prefs').consent.terms === BS.LEGAL.version && !BS.auth.needsConsent());
  delete store['bs:session'];                                    // ran out: no sign-out, everything still on the device
  session('cy'); await BS.auth.pull();
  ok('5: a session that ran out, then another member: cleared, and no agreement of theirs sent', !kept('saved') && !BS.auth.consent() && !rows.cy && kept('owner') === 'cy');
  Object.keys(store).forEach(k => delete store[k]);
  BS.set('prefs', { trades: ['roofing'], consent: AGREE }); BS.set('saved', { old: { at: 'x' } });   // left by the version before this one: no owner written
  session('dee'); await BS.auth.pull();
  ok('5: left behind before owners were written: an agreement on the device means a member left it, so it is cleared', !kept('saved') && !rows.dee && BS.auth.needsConsent());
  Object.keys(store).forEach(k => delete store[k]);
  BS.set('labour', { rates: { Roofer: 200 } }); session('eve'); await BS.auth.pull();
  ok('5: what a visitor set before joining still goes to their new account', rows.eve && rows.eve.labour.rates.Roofer === 200);
  Object.keys(store).forEach(k => delete store[k]);
  session('fay'); BS.set('prefs', { trades: ['civils'], consent: AGREE }); delete store['bs:unsent']; rows.fay = { saved: { s: { at: 'x' } } }; await start();
  ok('5: a member already signed in when this version arrives keeps everything', kept('prefs').consent && kept('saved').s && rows.fay.prefs.trades[0] === 'civils');

  // ── fault 6: a save is not lost ──
  BS.toggleSaved('t9'); posts.length = 0;
  ok('6: a tap marks the change unsent at once', !!kept('unsent').saved);
  heard.pagehide.forEach(f => f()); await wait(20);
  ok('6: leaving the page sends it now, in a request that outlives the page', posts.length === 1 && posts[0].key === 'saved' && posts[0].keepalive === true && !!posts[0].value.t9 && !kept('unsent').saved, JSON.stringify(posts));
  rows.fay.saved = { other: { at: 'x' } }; down = true; BS.toggleSaved('t10'); await wait(700);
  ok('6: the account is down: the change is kept and stays marked', kept('saved').t10 && !!kept('unsent').saved);
  await start(); ok('6: a start while it is down changes nothing', !!kept('saved').t10 && !!kept('unsent').saved);
  down = false; await start();
  ok('6: the next start sends it first and the account\u2019s older copy does not replace it', !!kept('saved').t10 && !!rows.fay.saved.t10 && !kept('unsent').saved);
  down = true; BS.toggleSaved('t11'); const out = await BS.auth.signOut(); down = false;
  ok('6: signing out while it is down still clears the device, and says a change was not sent', out.left === true && !Object.keys(store).some(k => k !== 'bs:seen'), JSON.stringify(out));

  // ── saved under one notice, shown under another (walkthrough 1) ──
  Object.keys(store).forEach(k => delete store[k]); session('gil'); store['bs:owner'] = '"gil"';
  const two = [T('pcs1', 'Provision of Roofing Services', ['roofing'], ['Scotland'], { buyer: 'UHI', deadline: '2027-01-11T12:00:00Z' }), T('fts1', 'Provision of Roofing Services', ['roofing'], ['Scotland'], { buyer: 'UHI', deadline: '2027-01-11T12:00:00Z', brief: { summary: 'x' } })];
  let d = BS.dedupe([two[0], two[1]]), e = BS.dedupe([two[1], two[0]]);
  ok('14: of two like copies the one with the brief is shown, whichever comes last', d.length === 1 && d[0].id === 'fts1' && e[0].id === 'fts1' && e[0].brief);
  const later = BS.dedupe([Object.assign({}, two[1], { published: '2026-01-01' }), two[0]]);
  ok('14: when the other copy is newer it is shown, with the brief carried over', later[0].id === 'pcs1' && later[0].brief && later[0].brief.summary === 'x');
  BS.data.tenders = d; BS.aliases = d.aliases;
  BS.set('saved', { pcs1: { at: 'x', status: 'preparing' } });
  ok('W1: a tender saved under its other notice is Saved on its card', BS.isSaved('fts1') && /aria-pressed="true"/.test(BS.ui.saveBtn(d[0])) && BS.saved().fts1.status === 'preparing');
  BS.toggleSaved('fts1');
  ok('W1: and one tap takes it off', !BS.isSaved('fts1') && !Object.keys(kept('saved')).length, store['bs:saved']);

  // ── questions, towns (faults 8, 9; walkthrough 2) ──
  Object.keys(store).forEach(k => delete store[k]); session('gil'); store['bs:owner'] = '"gil"';
  const list = BS.data.tenders = BS.dedupe([T('a', 'Flat roof', ['roofing'], ['North West']), T('b', 'Big roof', ['roofing'], ['North West'], { value: 5e6 }), T('c', 'Roof, Leeds', ['roofing'], ['Yorkshire and the Humber'], { deadline: at(3) }), T('d', 'Drive', ['groundworks'], ['North West']), T('e', 'Training', [], ['South East']), T('f', 'Roof somewhere', ['roofing'], ['UK-wide'])]);
  BS.aliases = {}; const card = (o) => Object.assign({ shape: 'job', class: 'works', tier: 'range', n: 9, fits: ['roofing'] }, o);
  BS.data['bid-cards'] = { cards: { a: card(), b: card(), c: card(), d: card({ fits: ['groundworks'] }), e: card({ fits: [] }), f: card() } };
  const read = q => N.parseAsk(q, BS.data.meta), found = (q, p) => N.filter(list, read(q).f, p || BS.prefs()).map(t => t.id).sort().join();
  const count = read('How many roofing jobs in Leeds'), A = await BS.reader.answer(count.raw, count);
  ok('8: "How many roofing jobs in Leeds" counts what the search finds', /^1 open UK tender\.$/.test(A.headline) && !A.unknown.length && A.notes.some(n => /Leeds.*Yorkshire/.test(n)), A.headline);
  ok('8: both places that answer a question pass on what was read', /R\.answer\(text, p\)/.test(src('js/screens/chat.js')) && /R\.answer\(text, r\.parsed\)/.test(src('js/ui.js')));
  ok('9: Oldham, Halifax and Hull are read as their regions; groundworker is a trade', ['roofing in Oldham:North West:roofing', 'roofing Halifax:Yorkshire and the Humber:roofing', 'groundworker jobs in Hull:Yorkshire and the Humber:groundworks'].every(x => { const [q, r, t] = x.split(':'), p = read(q); return p.f.regions.join() === r && p.f.trades.join() === t && !p.unknown.length && !p.f.words.length; }));
  ok('9: one list of towns: everything Ask Nudge knows the map knows, and ordinary words stay out of Ask', ['oldham', 'telford', 'leeds', 'truro', 'milton keynes', 'reading', 'bath'].every(BS.placeRegion) && !read('roofs reading room bath house').f.regions.length);
  const lostTown = read('roofing in Blahtown'), fell = N.fallback(list, lostTown, BS.prefs());
  ok('9: an unknown town that no notice names: the trade\u2019s work is shown, saying so once and never "not used"', !lostTown.unknown.length && fell && N.filter(list, fell).length === 4 && /^No open notice here says “blahtown”, so this is everything open for Roofing\.$/.test(N.fellBack(lostTown, fell)), N.fellBack(lostTown, fell));
  const P = { trades: ['roofing'], areas: ['North West'], home: 'North West', reach: 'region', min: '50000', max: '250000' };
  BS.set('prefs', P);
  ok('W2: "what can I bid on this week" is work in their trade and area that is not a Skip, not only what closes this week', found('what can I bid on this week', BS.prefs()) === 'a' && read('what can I bid on this week').f.days === null && read('what can I bid on this week').notes.some(n => /closing this week/.test(n)), found('what can I bid on this week', BS.prefs()));
  ok('W2: with "closing" the date counts too; one tender by name is still a plain search', read('what can I bid on closing this week').f.days === 7 && !read('can I bid on Stanley Road Bootle').f.canBid && !read('can I bid on this tender').f.canBid && read('which jobs can we bid for').f.canBid);
  ok('W2: what was read is said, and never claims a trade or size that is not set', /open to you: your trades, area and job size/.test(N.readAs(read('what can I bid on')).join()) && (delete store['bs:prefs'], /have not set/.test(N.readAs(read('what can I bid on')).join())));

  // ── the map's links (fault 15) ──
  const view = (p, q) => R[p].view({ params: {}, query: q || {}, path: p }), hrefQ = h => Object.fromEntries(h.split('?')[1].split('&').map(x => x.split('=').map(decodeURIComponent)));
  const listOf = h => (view('/find', hrefQ(h)).match(/<h3><a href="#\/t\/([^"]+)"/g) || []).map(x => x.slice(17, -1)).sort().join();
  BS.set('prefs', P);
  ok('15: a region\u2019s link lists what the map counted there, whatever the member\u2019s own trade and area', listOf(BS.mapList({ trade: 'all' }, 'Yorkshire and the Humber')) === 'c' && listOf(BS.mapList({ trade: 'all' }, 'South East')) === '' && listOf(BS.mapList({ trade: 'groundworks' }, 'North West')) === 'd' && listOf(BS.mapList({ trade: 'mine' }, 'North West')) === 'a,b');
  ok('15: "no region" lists only notices naming none; List view keeps the trade', listOf(BS.mapList({ trade: 'all' }, 'none')) === 'f' && listOf(BS.mapList({ trade: 'groundworks' })) === 'd');
  const fr = view('/find', hrefQ(BS.mapList({ trade: 'all' }, 'Yorkshire and the Humber')));
  ok('15: the region is a chip that can be taken off, and the count says it', /aria-pressed="true" href="[^"]*">Yorkshire and the Humber</.test(fr) && /1 open tender in Yorkshire and the Humber and with a trade tag \(of 6 open in all\)/.test(fr) && !/aria-pressed="true" href="#\/find[^"]*[?&]r=[^"]*">Yorkshire/.test(fr), (fr.match(/id="count"[^<]*<?/) || [''])[0]);
  ok('W5: the All chip says what it counts: every trade', /All trades<span class="n">/.test(view('/find')));
  ok('NH2: a midnight closing is said as the day before everywhere, and counted to it', BS.ui.closes(T('m', 'x', [], [], { deadline: '2099-01-08T00:00:00Z' })).startsWith('midnight, end of 07 Jan, in ') && BS.left(T('m', 'x', [], [], { deadline: '2099-01-08T00:00:00Z' })).text.endsWith('midnight, end of 07 Jan'));

  // ── words and figures (fault 12, the walkthrough) ──
  const aw = (o) => Object.assign({ id: 'w', title: 'Roof', buyer: 'B', buyer_id: 'b', regions: ['Scotland'], trades: ['roofing'], suppliers: ['S'], supplier_ids: ['s'], value: 5000, counted: true, date: '2026-01-01', url: 'https://x.test/1', textIn: true }, o);
  BS.data.awards = [aw({ currency: 'GBP' }), aw({ id: 'n' })]; BS.dataTag = () => ''; BS.prov = () => '';
  const award = id => R['/award/:id'].view({ params: { id }, query: {} });
  ok('12: the currency line is only on an award whose currency is not known', !/currency/.test(award('w')) && /has no currency for this notice/.test(award('n')));
  ok('12: Plan does not promise a price band on every tender', !/price band and similar awards on every tender/.test(src('js/screens/plan.js')) && /about 1 tender in 10 today/.test(src('js/screens/plan.js')));
  ok('12: More does not say "every" award while Free searches 12 months', !/Every published award/.test(src('js/screens/more.js')));
  const S = (name, awards, trades) => ({ id: name, name, awards, trades, regions: [], buyers: [], total: 0, counted: 0 });
  BS.data.suppliers = [S('Kier', 900, [['building', 500], ['roofing', 60]]), S('Small Roofs', 12, [['roofing', 12]]), S('Big Roofs', 70, [['roofing', 50], ['building', 20]])];
  const co = (f) => { BS.set('companyFilters', f); return (view('/companies').match(/<h3 class="grow">[^<]+/g) || []).map(x => x.slice(17)).join(); };
  ok('W6: Companies: "roofing" typed or picked puts roofing firms first, most roofing awards on top; the card says how many', co({ q: 'roofing' }) === 'Big Roofs,Small Roofs,Kier' && co({ trade: 'roofing' }) === 'Big Roofs,Small Roofs,Kier' && co({}) === 'Kier,Small Roofs,Big Roofs' && (co({ q: 'roofing' }), /Roofing: 50 awards/.test(view('/companies'))), co({ q: 'roofing' }));
  ok('W6: Companies and Buyers have a Search button', /type="submit">Search</.test(view('/companies')) && (BS.data.buyers = [], /type="submit">Search</.test(view('/buyers'))));
  const ch = BS.lineChart([['2025', 211857140], ['2026', 279935165]], { zero: true, w: 340, h: 200, dots: true, ylabel: 'x' });
  ok('W6: a buyer\u2019s chart starts at £0 and has a scale', (ch.match(/class="yt"[^>]*>([^<]+)/g) || []).map(x => x.split('>')[1]).join() === '£0,£150m,£300m' && (cy => cy.length === 2 && cy[0] > cy[1] && Math.abs((194 - cy[0]) / (194 - cy[1]) - 211857140 / 279935165) < 0.01)((ch.match(/cy="([\d.]+)"/g) || []).map(x => +x.slice(4, -1))), (ch.match(/class="yt"[^>]*>([^<]+)/g) || []).join());
  ok('W7: "ladder" alone is not a suggested search', !/'ladder'/.test(src('js/screens/used.js')) && !/data-used="ladder"/.test(src('js/screens/used.js')));
  ok('NH6: a Pro gate says "Upgrade" only when Pro is on sale', /See what Pro adds</.test(BS.ui.lockHtml('suggest')) && !/>Upgrade</.test(BS.ui.lockHtml('suggest')) && (BS.config.payments = 'live', />Upgrade</.test(BS.ui.lockHtml('suggest'))) && (BS.config.payments = 'off', true));

  // ── awards in two steps (fault 13) ──
  const part = (n, y) => ({ buyers: [['B', 'b']], suppliers: [['S', 's']], regions: ['Scotland'], trades: ['roofing'], hosts: ['https://x.test/'], rows: Array.from({ length: n }, (_, i) => [y + '-' + i, 'Roof', 0, [0], [0], 1000, 1, y + '-03-0' + (i + 1), [0], 0, y + i, 'GBP', '']) });
  const files = { index: { files: [{ name: '2026', n: 2 }, { name: '2025', n: 1 }, { name: 'older', n: 3 }] }, 2026: part(2, '2026'), 2025: part(1, '2025'), older: part(3, '2021') }, asked = [];
  net = u => { const k = /awards\/(\w+)\.json/.exec(u)[1]; asked.push(k); return Promise.resolve({ ok: true, json: () => Promise.resolve(files[k]) }); };
  BS.forget('awards'); BS.config.free_limits = { award_history_months: 12 };
  await BS.need(['awards']);
  ok('13: the first load leaves out the older file, says what is left, and no screen that lists awards asks for it by itself', asked.join() === 'index,2026,2025' && BS.data.awards.length === 3 && BS.olderCount() === 3 && !Object.values(R).some(x => (x.needs || []).includes('awards-whole')));
  ok('13: Intelligence does not need the 10 MB list of companies on a phone', !R['/intel'].needs.includes('suppliers') && R['/intel'].split.needs.includes('suppliers'));
  const win = await BS.reader.answer('who wins most roofing work');
  ok('13: a question about awards is counted from 2025 and says so', /counted from 3 published/.test(win.headline) && win.notes.some(n => /from January 2025 on/.test(n)) && BS.olderCount() === 3, win.headline);
  const old = await BS.reader.answer('roofing awards in 2021');
  ok('13: a question about an earlier year fetches the older ones', /^3 award notices/.test(old.headline) && BS.olderCount() === 0 && BS.data.awards.length === 6 && BS.data.awards[5].date.startsWith('2021'), old.headline);
  ok('13: with the older ones loaded, the same question without a year still counts from 2025', /counted from 3 published/.test((await BS.reader.answer('who wins most roofing work')).headline));

  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL crashed ' + e.stack); process.exit(1); });
