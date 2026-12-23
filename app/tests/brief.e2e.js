/* Batch R in headless Chrome: the bid brief at 390 and 360 wide, signed out and signed in (a stand-in account service), and the
   one bottom bar on the main screens. Nothing leaves the computer.
   node app/tests/brief.e2e.js <the built site> <folder for screenshots> */
'use strict';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(process.argv[2]), OUT = path.resolve(process.argv[3] || 'brief-out'); fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png' };
let pass = 0, fail = 0; const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + 'R ' + n + (c || !x ? '' : ' :: ' + x)); c ? pass++ : fail++; };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; fs.readFile(path.join(ROOT, path.normalize('/' + p)), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); r.end(e ? '' : b); }); });
const all = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'tenders.json'), 'utf8')), open = all.filter(t => t.deadline && Date.parse(t.deadline) > Date.now() + 2 * 864e5);
const cards = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'bid-cards.json'), 'utf8')).cards;
const PICK = { long: open.slice().sort((a, b) => b.title.length - a.title.length)[0], limited: open.find(t => t.reserved && t.reserved.quote), briefed: open.find(t => t.brief && t.brief.prepare && (cards[t.id] || {}).tier === 'range') || open.find(t => t.brief), calloff: open.find(t => /framework/i.test(t.method || '')) };
srv.listen(0, '127.0.0.1', async () => {
  const BASE = 'http://127.0.0.1:' + srv.address().port + '/', br = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] }), bad = [];
  for (const w of [390, 360]) for (const who of ['signed-out', 'signed-in']) {
    const at = w + ' ' + who + ': ', ctx = await br.newContext({ viewport: { width: w, height: 844 } }), pg = await ctx.newPage();
    pg.on('pageerror', e => bad.push(e.message)); pg.on('console', m => { if (m.type() === 'error') bad.push(m.text()); });
    pg.on('request', q => { if (!q.url().startsWith(BASE) && !/^data:|supabase\.co/.test(q.url())) bad.push('foreign ' + q.url()); });
    await ctx.route(/supabase\.co\//, r => { const u = r.request().url(); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(/bidly_my_billing/.test(u) ? { plan_key: 'pro', status: 'active', entitled: true, current_period_end: '2027-01-20T00:00:00+00:00', cancel_at_period_end: false, has_customer: true } : /\/user$/.test(u) ? { id: 'u-test', email: 'tester@example.test' } : []) }); });
    await pg.goto(BASE + '#/find'); await pg.waitForSelector('main h1');
    if (who === 'signed-in') {
      await pg.evaluate(() => { localStorage.setItem('bs:session', JSON.stringify({ access_token: 'test', refresh_token: 'test', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'u-test', email: 'tester@example.test' } })); localStorage.setItem('bs:seen', 'true');
        localStorage.setItem('bs:prefs', JSON.stringify({ trades: ['roofing'], areas: ['North West'], home: 'North West', reach: 'region', min: '', max: '', consent: { terms: '2026-12-20', at: '2026-12-20T09:00:00.000Z', marketing: false, how: 'signup' } })); });
      await pg.reload(); await pg.waitForSelector('main h1');
    }
    const go = async h => { await pg.evaluate(x => { location.hash = x; }, h); await pg.waitForTimeout(500); };
    for (const k of Object.keys(PICK)) {
      const t = PICK[k]; if (!t) { console.log('SKIP R ' + at + k + ' (none open in the data)'); continue; }
      await go('#/t/' + encodeURIComponent(t.id) + '/brief'); await pg.waitForSelector('#sbid[data-state]', { state: 'attached', timeout: 8000 });
      const m = await pg.evaluate(() => { const box = e => { const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top + scrollY, b: b.bottom + scrollY, w: b.width, h: b.height }; }, ti = document.querySelector('#btitle'), card = document.querySelector('.bbrief');
        const taps = [...document.querySelectorAll('main button, main a, main summary, .nav5 a, #askfab')].filter(e => e.getClientRects().length && e.checkVisibility()).map(e => ({ n: (e.innerText || '').trim().slice(0, 20), w: e.getBoundingClientRect().width, h: e.getBoundingClientRect().height })).filter(x => x.w < 44 || x.h < 44);
        const cs = getComputedStyle(card);
        return { page: document.documentElement.scrollHeight, over: document.documentElement.scrollWidth, title: box(ti), inner: card.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), openN: document.querySelectorAll('details.bsec[open]').length, who: document.querySelector('#bwho').innerText, whoSeen: document.querySelector('#bwho').checkVisibility(), taps, facts: box(document.querySelector('#bfacts')),
          left: { signed: BS.ui.signedIn() } }; });
      ok(at + k + ': every section closed', m.openN === 0); ok(at + k + ': the title has the card\u2019s full width', Math.abs(m.title.w - m.inner) < 1.5, m.title.w + ' of ' + m.inner);
      ok(at + k + ': short (under 1.7 screens)', m.page < 844 * 1.7, m.page + 'px'); ok(at + k + ': nothing past the right edge', m.over <= w, String(m.over)); ok(at + k + ': nothing to tap is under 44px', !m.taps.length, JSON.stringify(m.taps));
      if (t.reserved) ok(at + k + ': the notice\u2019s own limit is in view without opening anything', m.whoSeen && m.who.includes(t.reserved.quote), m.who);
      await pg.screenshot({ path: path.join(OUT, `${w}-${who}-${k}.png`) });
      if (k !== 'briefed') continue;
      await pg.click('#bs-assume > summary'); await pg.waitForTimeout(80);
      ok(at + 'a tap opens one section only', await pg.evaluate(() => [...document.querySelectorAll('details.bsec[open]')].map(d => d.id).join()) === 'bs-assume' && /Price from the tender pack/.test(await pg.innerText('#bs-assume')));
      await pg.evaluate(() => BS.redraw()); await pg.waitForTimeout(500); ok(at + 'it stays open when the screen is drawn again', await pg.$eval('#bs-assume', d => d.open));
      await pg.click('#ballopen'); await pg.waitForTimeout(150);
      const o = await pg.evaluate(() => ({ n: document.querySelectorAll('details.bsec:not([open]):not([hidden])').length, l: document.querySelector('#ballopen').innerText, over: document.documentElement.scrollWidth, txt: document.querySelector('main').innerText }));
      ok(at + '"Open all" opens every section, says "Close all", nothing past the edge', o.n === 0 && o.l === 'Close all' && o.over <= w, JSON.stringify([o.n, o.l, o.over])); ok(at + 'opened, the honesty notes are there', ['It does not predict who will win', 'It is an opinion', 'Check the tender pack', 'Price from the tender pack'].every(x => o.txt.includes(x)));
      const gap = await pg.evaluate(() => { const p = document.querySelector('#decides'); if (!p) return null; const r = document.createRange(), ys = []; const tw = document.createTreeWalker(p, NodeFilter.SHOW_TEXT); for (let x; (x = tw.nextNode());) { r.selectNodeContents(x); for (const b of r.getClientRects()) ys.push(Math.round(b.top)); } const u = [...new Set(ys)].sort((a, b) => a - b); return { most: Math.max(...u.slice(1).map((y, i) => y - u[i])), line: parseFloat(getComputedStyle(p).lineHeight) }; });
      if (who === 'signed-out') ok(at + 'the lines of "what decides it" are evenly spaced (no gap before "Sign up free")', gap && gap.most <= gap.line + 2, JSON.stringify(gap));
      await pg.screenshot({ path: path.join(OUT, `${w}-${who}-${k}-all-open.png`), fullPage: true });
      await pg.click('#ballopen'); await pg.waitForTimeout(100); ok(at + '"Close all" closes them', await pg.evaluate(() => !document.querySelector('details.bsec[open]')));
    }
    for (const h of ['#/', '#/find', '#/bids', '#/more']) {
      await go(h); const b = await pg.evaluate(() => { const r = e => e.getBoundingClientRect(), n = r(document.querySelector('.nav5')), f = r(document.querySelector('#askfab')), a = [...document.querySelectorAll('.nav5 a')], sp = [...document.querySelectorAll('.nav5 .in span, #askfab span')];
        return { bar: innerHeight - Math.min(n.top, r(document.querySelector('.askdock')).top), tabs: a.length, small: a.concat(document.querySelector('#askfab')).some(e => r(e).width < 44 || r(e).height < 44), cross: a.some(e => r(e).right > f.left + 0.5), cut: sp.filter(e => { const p = r(e.closest('.in, #askfab')); return r(e).left < p.left - 0.5 || r(e).right > p.right + 0.5; }).map(e => e.innerText), ask: document.querySelector('#askfab').innerText.trim() }; });
      ok(at + h + ' one 52px bar with five tabs and Ask Nudge, all 44px or more, no label cut', b.bar === 52 && b.tabs === 5 && !b.small && !b.cross && !b.cut.length && b.ask === 'Ask Nudge', JSON.stringify(b));
    }
    await pg.click('#askfab'); await pg.waitForTimeout(200); ok(at + 'Ask Nudge opens its sheet', await pg.isVisible('#asksheet .nsheet-in'));
    await ctx.close();
  }
  { const pg = await (await br.newContext({ viewport: { width: 1280, height: 800 } })).newPage(); await pg.goto(BASE + '#/t/' + encodeURIComponent(PICK.long.id) + '/brief'); await pg.waitForSelector('#bfacts');
    ok('1280: the rail and the Ask Nudge strip beside it, as before', await pg.evaluate(() => { const n = document.querySelector('.nav5').getBoundingClientRect(), a = document.querySelector('.askdock').getBoundingClientRect(); return n.left === 0 && n.width === 224 && n.height === innerHeight && a.left === 224 && a.height === 64; })); await pg.screenshot({ path: path.join(OUT, '1280-signed-out-long.png') }); }
  ok('no page error, console error or request to another site', !bad.length, bad.slice(0, 4).join(' | '));
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); await br.close(); srv.close(); process.exit(fail ? 1 : 0);
});
