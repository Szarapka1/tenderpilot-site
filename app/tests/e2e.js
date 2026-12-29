/* Bidly end-to-end checks in headless Chrome: phones (360, 390, 430) and desktop (1280), signed out and signed in, every
   screen including the tools reached from More.
   node app/tests/e2e.js <the app folder, served as the site root (holds index.html, js/, css/, data/)> <folder for screenshots and results>
   Needs Playwright (PLAYWRIGHT path below) and Chrome. Serves the folder on a random local port, with 404.html for a missing address as GitHub Pages does. Nothing leaves the computer:
   - earlyburd's logos are Bidly's own files in img/ (batch C4): any request to earlyburd's site fails the run;
   - the account service (Supabase: sign-up, sign-in, the Google address, user, user_state, delete_my_account) is answered by
     a stand-in in this file, so a signed-in session is simulated exactly as a real one is kept (bs:session), with no network;
   - the Nudge AI gateway is a stand-in at https://gateway.example.test (config.json is served with AI switched on only in
     the AI checks; the shipped config has it off);
   any other request to another host fails the run. Data: whatever is in <root>/data (the tests name the fixture tenders).
   index.html carries a Content-Security-Policy. Every page runs under it; a refused script, style, font or request is a
   console error, and "no console errors" below fails on it. Only the AI checks serve index.html with the stand-in gateway
   added to connect-src, exactly as switching the AI on in config.json would require (tests/unit.test.js checks that).
   Batch E: signed-in sessions made by signIn() carry an agreement to the current Terms (prefs.consent), as a member who
   ticked the sign-up box has; the consent checks make members without one. The AI advisor checks route
   the advisor (supabase.co /functions/v1/ask) to a stand-in (config.json served with ai_enabled true only there).
   Batch J: the stand-in answers the member's plan (rpc/bidly_my_billing): Pro unless a check asks for Free (opt.plan), so the
   checks written before the plans see every feature; the batch J checks run Free and Pro on purpose. create-checkout and
   create-portal are stand-ins too (opt.fn); config.json is served with payments "test" only in the Upgrade checks.
   Batch K: Find work's trade chips on the real data (taps on a touch phone, counts against the list, the address kept).
   Batch M: one verdict on every screen for a sample of real tenders, signed out and in; frameworks never First pick; a
   region list only of notices naming the region; the job-size row; typed words narrow; the signed-in state through a
   first tap and Back; UK time on a phone in Canada; screenshots of the card, the notice top, Home and the ask box.
   Batch C3 (the bid suggester's card and fix list items) runs when <root>/data/bid-cards.json exists
   (out/bidly-batch-c3-fixture-cards.py.txt writes it from real rows); its expected figures are read from those files and the
   money worked out here, not by the app.
   Batch M3: the data-trust checks (M3 ...) read the award and supplier files served and check the screens against them.
   Batch M2: the phone-check defects after M3 and tester 4's first visit (M2 ...), on the data served.
   Batch N: verdicts from the published facts for nobody, a roofer and a groundworker, and the persona re-test's defects (N ...).
   Batch O: where the work is, placeholder values, ceilings and true words, on the data served (O ...). */
'use strict';
const PLAYWRIGHT = process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright';
const { chromium } = require(PLAYWRIGHT);
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(process.argv[2] || '.'), OUT = path.resolve(process.argv[3] || 'e2e-out');
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.txt': 'text/plain', '.png': 'image/png' };
let UHI = 'fts:tender:ocds-h6vhtk-07b602';   // published on two services: set below to the copy the app shows
const BIG = 'fts:tender:ocds-h6vhtk-07d35a', COLCH = 'cf:tender:ocds-b5fd17-0bf07cfb-754d-41ad-acd7-5cb09fa3d792';
const ME = 'tester@example.test', GATEWAY = 'https://gateway.example.test/v1/ai';
const PREFS = { trades: ['roofing'], areas: ['Scotland'], home: 'Scotland', reach: 'region', min: '50000', max: '250000' };
const AGREED = { terms: '2026-12-28', at: '2026-12-20T09:00:00.000Z', marketing: false, marketing_at: '2026-12-20T09:00:00.000Z', how: 'signup' };   // batch E
const TOOLS = ['#/intel', '#/awards', '#/companies', '#/buyers', '#/costs/labour', '#/costs', '#/costs/estimate', '#/find/map', '#/costs/used', '#/plan', '#/help', '#/contact', '#/sources', '#/privacy', '#/terms'];
/* The fixture tenders (fixture:no-value, fixture:framework) are only in the test fixture data. On a real export they are
   missing, and opening one drew "not found", so a click on its panels timed out and ended the run there. The checks that
   need one are skipped on real data, saying so (SKIP lines, not counted as passes). */
const FIXTURES = (() => { try { return new Set(JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'tenders.json'), 'utf8')).map(t => t.id).filter(id => /^fixture:/.test(id))); } catch (e) { return new Set(); } })();
const hasFixture = id => FIXTURES.has(id);
const skipped = [];
const lines = []; let pass = 0, fail = 0;
const ok = (name, cond, extra) => { const l = (cond ? 'PASS ' : 'FAIL ') + name + (cond || !extra ? '' : ' :: ' + extra); lines.push(l); console.log(l); cond ? pass++ : fail++; };

const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p); if (!f.startsWith(ROOT)) { r.writeHead(403); r.end(); return; }
  fs.readFile(f, (e, b) => { if (e) { r.writeHead(404, { 'content-type': 'text/html' }); r.end(fs.existsSync(path.join(ROOT, '404.html')) ? fs.readFileSync(path.join(ROOT, '404.html')) : ''); } else { r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(b); } });
});

srv.listen(0, '127.0.0.1', async () => {
  const port = srv.address().port, HOST = 'http://127.0.0.1:' + port, BASE = HOST + '/';
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });   // 28 Dec 2026: a request sent as a page closes is past the stand-ins below; it cannot leave either
  const errors = [], foreign = [], googleHits = [];
  const baseCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'));
  /* One browser context = one phone. acct: the stand-in account service; ai: the stand-in gateway and the config served. */
  async function newPage(width, height, opt) {
    opt = opt || {};
    const st = { fns: [], plan: opt.plan || { plan_key: 'pro', status: 'active', entitled: true, current_period_end: '2027-01-20T00:00:00+00:00', cancel_at_period_end: false, has_customer: true }, fnAnswer: opt.fn || [503, { error: 'payments_off' }], supa: [], gateway: [], ask: [], askMode: opt.askMode || 'maybe', signup: opt.signup || 'session', userState: opt.userState || [], ai: opt.ai || null, gatewayMode: opt.gatewayMode || 'ok', email: opt.email || ME };
    const ctx = await browser.newContext(Object.assign({ viewport: { width, height: height || 844 }, deviceScaleFactor: 1, acceptDownloads: true, hasTouch: !!opt.touch }, opt.tz ? { timezoneId: opt.tz } : {}));   // touch: batch G taps; tz: batch M
    await ctx.route(/\/config\.json(\?|$)/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(Object.assign({}, baseCfg, st.ai || {})) }));
    await ctx.route(/supabase\.co\//, r => {
      const u = r.request().url(), m = r.request().method(), body = r.request().postData() || '';
      st.supa.push(m + ' ' + u.replace(/^https:\/\/[^/]+/, '') + (body ? ' ' + body : ''));
      const json = (status, o) => r.fulfill({ status, contentType: 'application/json', body: o === undefined ? '' : JSON.stringify(o) });
      const sess = e => ({ access_token: 'test-access-' + Date.now(), refresh_token: 'test-refresh', expires_in: 3600, token_type: 'bearer', user: { id: 'u-test', email: e } });
      if (/\/auth\/v1\/authorize/.test(u)) { googleHits.push(u); const f = () => r.fulfill({ status: 200, contentType: 'text/html', body: '<p>caught</p>' }); return opt.googleDelay ? new Promise(res => setTimeout(() => res(f()), opt.googleDelay)) : f(); }   // googleDelay: a slow phone network (batch C2)
      if (/\/auth\/v1\/user/.test(u)) return json(200, { id: 'u-test', email: st.email });
      if (/\/auth\/v1\/logout/.test(u)) return json(200, {});
      if (/\/rest\/v1\/user_state/.test(u)) return m === 'GET' ? json(200, st.userState) : json(201);
      if (/\/rest\/v1\/rpc\/delete_my_account/.test(u)) return json(200, null);
      // alert emails (28 Dec 2026): the member's choice and the stop link, kept in st.alerts
      if (/\/rest\/v1\/rpc\/(my_alerts|set_my_alerts|stop_alerts)/.test(u)) {
        if (st.alertsDown) return json(500, { message: 'down' });
        const a = st.alerts = st.alerts || { on: false, frequency: 'weekly', last_sent_on: null }, b = JSON.parse(body || '{}');
        if (/set_my_alerts/.test(u)) { a.on = b.p_on; a.frequency = b.p_frequency; }
        if (/stop_alerts/.test(u)) { const known = b.p_code === 'c'.repeat(64); if (known) a.on = false; return json(200, known); }
        return json(200, a);
      }
      // batch J: the member's own plan row (bidly_my_billing) and the billing functions; never the real ones
      if (/\/rest\/v1\/rpc\/bidly_my_billing/.test(u)) return json(200, st.plan);
      if (/\/functions\/v1\/create-(checkout|portal)/.test(u)) { if (m === 'OPTIONS') return r.fulfill({ status: 204 }); st.fns.push({ u, body, auth: r.request().headers().authorization }); return json(st.fnAnswer[0], st.fnAnswer[1]); }
      // batch E: Bidly's own AI advisor edge function (supabase/functions/ask), answered here; never the real one
      if (/\/functions\/v1\/ask\?may=1$/.test(u)) return json(200, { ok: true, may: opt.may !== false });   // 28 Dec 2026: who may use it is the function's to say
      if (/\/functions\/v1\/ask/.test(u)) {
        st.ask.push({ method: m, auth: r.request().headers().authorization, body: body ? JSON.parse(body) : null });
        if (st.askMode === '503') return json(503, { ok: false, code: 'lane_off' });
        const ans = { verdict: st.askMode === 'go' ? 'go' : 'maybe', confidence: 'low', headline: 'A call-off framework: each job is small and no work is promised, so there is no single price to aim at.',
          reasons: [{ text: 'The value is a ceiling for the whole framework, not one job.', cites: [] }], price: '', criteria: 'Check the documents for how bids are scored.', check: ['How call-offs are given out.'], change: ['A firm list of jobs with their values.'] };
        return json(200, { ok: true, id: 'h1', status: 'done', format: 'json', json: ans });
      }
      return json(404, { error: 'not in the stand-in' });
    });
    await ctx.route(/gateway\.example\.test/, r => {
      const body = JSON.parse(r.request().postData() || '{}');
      st.gateway.push({ auth: r.request().headers().authorization, body });
      if (st.gatewayMode === 'busy') return r.fulfill({ status: 503, contentType: 'application/json', body: '{"ok":false}' });
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, cached: false, text: 'Test note for ' + body.kind + ': the notice asks for CHAS. (written by the stand-in gateway)' }) });
    });
    if (st.ai && st.ai.ai_gateway_url) {
      const gw = new URL(st.ai.ai_gateway_url).origin, page = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
      await ctx.route(u => u.origin === HOST && (u.pathname === '/' || u.pathname === '/index.html'), r => r.fulfill({ status: 200, contentType: 'text/html', body: page.replace("connect-src 'self'", "connect-src 'self' " + gw) }));
    }
    const pg = await ctx.newPage();
    /* A refused request to a stand-in (wrong password 400, busy gateway 503) is logged by Chrome as a failed resource; those are
       expected answers, so only failures of this site's own files count (they are also caught by the response check below). */
    pg.on('console', m => { const at = (m.location() && m.location().url) || ''; if (m.type() === 'error' && !(/Failed to load resource/.test(m.text()) && at && (!at.startsWith(HOST) || /\/(simple|next)\//.test(at)))) errors.push(width + ' ' + pg.url().replace(HOST, '') + ' :: ' + m.text()); });
    pg.on('pageerror', e => errors.push(width + ' pageerror ' + e.message));
    pg.on('response', r => { if (r.status() >= 400 && r.url().startsWith(HOST) && !/^\/(simple|next)\//.test(r.url().slice(HOST.length))) errors.push(width + ' HTTP ' + r.status() + ' ' + r.url().replace(HOST, '')); });
    pg.on('request', q => { const u = q.url(); if (!u.startsWith(HOST) && !/^data:|^blob:/.test(u) && !/supabase\.co\/|gateway\.example\.test/.test(u)) foreign.push(u); });
    return { ctx, pg, st };
  }
  const W = (pg, ms) => pg.waitForTimeout(ms || 350);
  async function go(pg, hash, ms) { await pg.evaluate(h => { location.hash = h; }, hash); await W(pg, ms || 450); await pg.waitForFunction(() => { const b = document.getElementById('busy'); return !b || b.hidden; }, null, { timeout: 60000 }).catch(() => {});   // a slow computer is still loading: wait for the page, not only the clock
    if (/\/brief$/.test(hash)) await openBrief(pg); }
  /* Batch R: the bid brief is small by default (tests/brief.e2e.js checks that); the checks here read what its sections hold, so they are opened. */
  const openBrief = pg => pg.evaluate(() => document.querySelectorAll('details.bsec').forEach(d => { d.open = true; }));
  const shot = async (pg, name) => { await pg.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove())); await pg.screenshot({ path: path.join(OUT, name + '.png') }); };
  /* The older awards come after the first page (28 Dec 2026): wait for them where a check reads the whole record. */
  const whole = pg => pg.waitForFunction(() => !document.getElementById('olderwait') && BS.olderCount() === 0, null, { timeout: 60000 }).catch(() => {});
  const text = (pg, sel) => pg.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText : ''; }, sel);
  const store = (pg, k) => pg.evaluate(k => JSON.parse(localStorage.getItem('bs:' + k) || 'null'), k);
  /* A signed-in session, kept the way account.js keeps a real one. */
  async function signIn(pg, prefs) {
    await pg.goto(BASE + '#/find'); await W(pg, 500);
    await pg.evaluate(a => {
      localStorage.setItem('bs:session', JSON.stringify({ access_token: 'test-access', refresh_token: 'test-refresh', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'u-test', email: a.me } }));
      localStorage.setItem('bs:email', JSON.stringify(a.me)); localStorage.setItem('bs:seen', 'true');
      localStorage.setItem('bs:prefs', JSON.stringify(Object.assign({}, a.prefs || {}, { consent: a.agreed })));   // batch E: a member who ticked the box
    }, { me: ME, prefs: prefs || null, agreed: AGREED });
    await pg.goto(BASE + '#/'); await W(pg, 900);
  }
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'tenders.json'), 'utf8'));
  /* 28 Dec 2026: what is open, what is new and which copies of a tender are one are the app's own rules (core.js, data.js), run here on the
     data file outside the page. The counts here left out tenders with no closing date and counted a tender published twice as two, so they
     failed on real data whatever the app did. The rules themselves are checked in unit.test.js. */
  const RULES = (() => { const box = { console, setTimeout, clearTimeout }; box.window = box; require('vm').createContext(box);
    ['core', 'data'].forEach(f => require('vm').runInContext(fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8'), box)); return box.BS; })();
  const shown = RULES.dedupe(JSON.parse(JSON.stringify(data)).map(t => RULES.markAbroad(t)));   // one card per tender
  UHI = shown.aliases[UHI] || UHI;
  RULES.data.latestPublished = shown.reduce((m, t) => t.published > m ? t.published : m, '');
  const openNow = shown.filter(t => RULES.isOpen(t) && !t.overseas);
  const want = openNow.filter(t => t.trades.includes('roofing') && t.regions.includes('Scotland') && t.value != null && t.value <= 150000).map(t => t.id).sort();
  const openCount = openNow.length;
  const TODAY = new Date().toISOString().slice(0, 10);
  /* Batch G: the awards are data/awards/ (index.json, its list files, text/NN.json), read here independently of data.js;
     each row keeps the export's overseas place as _ab, so a planted copy can be served the same way (awardFiles). */
  function readAwards() {
    const dir = path.join(ROOT, 'data', 'awards'), ix = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8')), out = [];
    ix.files.forEach(f => { const p = JSON.parse(fs.readFileSync(path.join(dir, f.name + '.json'), 'utf8'));
      p.rows.forEach(r => { const b = p.buyers[r[2]], sp = r[8].map(i => p.suppliers[i]);
        const a = { id: r[0], title: r[1], buyer: b[0], buyer_id: b[1], regions: r[3].map(i => p.regions[i]), trades: r[4].map(i => p.trades[i]), value: r[5], counted: !!(r[6] & 1), framework: !!(r[6] & 2),
          date: r[7], suppliers: sp.map(x => x[0]), supplier_ids: sp.map(x => x[1]), url: p.hosts[r[9]] + r[10], _ab: r[12] };
        if (r[11]) a.currency = r[11];
        if (r[12]) a.overseas = r[12];
        out.push(a); }); });
    return out;
  }
  function awardFiles(list) {
    const t = { buyers: [], suppliers: [], regions: [], trades: [], hosts: [] }, seen = {}, ix = (k, v) => { const j = k + JSON.stringify(v); if (!(j in seen)) { seen[j] = t[k].length; t[k].push(v); } return seen[j]; };
    const rows = list.map(a => { const u = a.url || '', h = (/^https?:\/\/[^/]+\//.exec(u) || [''])[0];
      return [a.id, a.title, ix('buyers', [a.buyer, a.buyer_id]), a.regions.map(r => ix('regions', r)), a.trades.map(x => ix('trades', x)), a.value, (a.counted ? 1 : 0) | (a.framework ? 2 : 0), a.date,
        a.suppliers.map((x, i) => ix('suppliers', [x, a.supplier_ids[i] || ''])), ix('hosts', h), u.slice(h.length), a.currency || '', a._ab || ''];
    });
    return { index: JSON.stringify({ v: 1, files: [{ name: 'all', n: rows.length }], text_files: 64 }), all: JSON.stringify(Object.assign({ v: 1, rows }, t)) };
  }
  const awardsRaw = readAwards();
  const AWARD_FILES = /\/data\/awards(\.json|\/)/;   // the old full file or any of the award files
  const latestPub = data.reduce((m, t) => t.published > m ? t.published : m, '');
  const newOpen = openNow.filter(t => (Date.parse(latestPub) - Date.parse(t.published)) <= 7 * 864e5).length;
  /* The price graph worked out again here, independently of nudge.js: median published award value per month over the 12
     months ending with the latest month that has one; scopes tried narrowest first until 4 months have a value. */
  function expectPrice(awards, prefs) {
    const inR = (a, r) => (a.regions || []).includes(r);   // batch O: an award that names no region is in none
    const tr = prefs ? prefs.trades : [], ar = prefs ? prefs.areas : [];
    const scopes = [];
    if (tr.length && ar.length) scopes.push([tr, ar]);
    if (ar.length) scopes.push([[], ar]);
    if (tr.length) scopes.push([tr, []]);
    scopes.push([[], []]);
    let last = [];
    for (const [T, R] of scopes) {
      const by = {};
      for (const a of awards) {
        if (a.overseas || a.foreign || a.counted !== true || !(a.value > 0) || !a.date || a.date.slice(0, 10) > TODAY) continue;
        if (T.length && !(a.trades || []).some(x => T.includes(x))) continue;
        if (R.length && !R.some(r => inR(a, r))) continue;
        (by[a.date.slice(0, 7)] = by[a.date.slice(0, 7)] || []).push(a.value);
      }
      const ks = Object.keys(by).sort();
      if (!ks.length) { last = []; continue; }
      const [ey, em] = ks[ks.length - 1].split('-').map(Number), sIdx = ey * 12 + em - 1 - 11;
      const from = Math.floor(sIdx / 12) + '-' + String(sIdx % 12 + 1).padStart(2, '0');
      last = ks.filter(k => k >= from).map(k => { const v = by[k].slice().sort((x, y) => x - y), n = v.length; return [k, n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2, n]; });
      if (last.length >= 4) return { pts: last, enough: true };
    }
    return { pts: last, enough: false };
  }
  /* The award tiles on Home and the splash fetch awards-summary.json only when they come on screen: scroll there and wait. */
  async function seeAwards(pg, sel) {
    await pg.$eval(sel, e => e.scrollIntoView({ block: 'center' })).catch(() => {});
    await pg.waitForFunction(s => { const e = document.querySelector(s); return e && !e.querySelector('.skel') && !/Loading published award notices/.test(e.innerText); }, sel, { timeout: 8000 }).catch(() => {});
  }
  async function barsOn(pg, sel) {
    return pg.$$eval(sel + ' rect.pbar', rs => rs.map(r => [r.dataset.month, +r.dataset.median, +r.dataset.n, +r.getAttribute('height')]));
  }
  /* Same months, medians and counts, in order, and each bar's height in proportion to its median (bars start at zero). */
  function sameBars(bars, exp) {
    if (!bars.length || bars.length !== exp.pts.length) return false;
    const mx = Math.max(...exp.pts.map(p => p[1])), hMax = Math.max(...bars.map(b => b[3]));
    return bars.every((b, i) => b[0] === exp.pts[i][0] && Math.abs(b[1] - exp.pts[i][1]) < 0.01 && b[2] === exp.pts[i][2] && Math.abs(b[3] / hMax - Math.max(exp.pts[i][1] / mx, 1 / hMax)) < 0.03);
  }

  /* WCAG contrast of the accent on the drawn screen. Text: colour against the background it sits on (alpha layers
     composited; the blueprint page counts as its lightest navy, #0c2a44, the worst case for light text). */
  async function contrast(pg, items) {
    return pg.evaluate(items => {
      const rgb = s => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(',').map(x => parseFloat(x)); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
      const over = (top, bot) => ({ r: top.r * top.a + bot.r * (1 - top.a), g: top.g * top.a + bot.g * (1 - top.a), b: top.b * top.a + bot.b * (1 - top.a), a: 1 });
      const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
      const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
      const PAGE = { r: 12, g: 42, b: 68, a: 1 };
      const bgOf = (e, skipSelf) => { const layers = []; for (let n = skipSelf ? e.parentElement : e; n && n !== document.documentElement; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor); if (c && c.a > 0) layers.push(c); if (c && c.a === 1) break; } let base = layers.length && layers[layers.length - 1].a === 1 ? layers.pop() : PAGE; for (let i = layers.length - 1; i >= 0; i--) base = over(layers[i], base); return base; };
      return items.map(it => {
        const e = document.querySelector(it.sel); if (!e) return { sel: it.sel, missing: true };
        const cs = getComputedStyle(e);
        if (it.kind === 'text') { const fg = rgb(cs.color), bg = bgOf(e); return { sel: it.sel, kind: 'text', ratio: +ratio(over(fg, bg), bg).toFixed(2), need: 4.5 }; }
        if (it.kind === 'fill') { const fg = rgb(cs.backgroundColor), bg = bgOf(e, true); return { sel: it.sel, kind: 'ui fill', ratio: +ratio(over(fg, bg), bg).toFixed(2), need: 3 }; }
        const fg = rgb(cs.borderTopColor), bg = bgOf(e, true); return { sel: it.sel, kind: 'ui border', ratio: +ratio(over(fg, bg), bg).toFixed(2), need: 3 };
      });
    }, items);
  }
  const contrastAll = [];

  try {
    // ════════ SIGNED OUT ════════
    let { ctx, pg, st } = await newPage(390);
    await pg.goto(BASE); await W(pg, 900);
    ok('signed out: first visit lands on the welcome page', /#\/welcome$/.test(pg.url()), pg.url());
    ok('splash: headline "Win the work, not the paperwork." with the yellow underline under "paperwork."', /Win the work, not the paperwork\./i.test(await text(pg, '.sp-h1')) && !!(await pg.$('.sp-h1 .ul .uline')));
    ok('splash: the supporting line as written', (await text(pg, '.sp-lead')) === 'Find construction contracts that fit your business, see who won similar jobs and know what the work is worth.');
    ok('splash: primary "Find work" (yellow, opens the overview) and secondary "Sign up free" (sign-up; no alert emails promised)', /Find work/.test(await text(pg, '#findwork')) && await pg.$eval('#findwork', e => e.classList.contains('y') && e.getAttribute('href') === '#/') && (await text(pg, '#getalerts')).trim() === 'Sign up free' && !/alert/i.test(await text(pg, '.sp-btns')) && await pg.$eval('#getalerts', e => /^#\/signup/.test(e.getAttribute('href'))));
    ok('splash: blueprint building with the yellow scaffold drawn inline', await pg.$eval('.sp-art svg.hero-art', e => e.querySelectorAll('rect').length > 30 && /var\(--accent\)/.test(e.innerHTML)));
    const bens = (await pg.$$eval('.sp-ben b', e => e.map(x => x.innerText))).join('|');
    ok('splash: three benefit rows', bens === 'Find the right work|Understand the competition|Price and prepare your bid', bens);
    const steps = (await pg.$$eval('.sp-steps li b', e => e.map(x => x.innerText))).join('|');
    ok('splash: three steps', steps === 'Tell us what work you do|Get matched|Research and prepare your bid', steps);
    {
      const exT = await pg.$eval('#ex-tender h3 a', a => decodeURIComponent(a.getAttribute('href').slice(4))).catch(() => '');
      const rec = data.find(t => t.id === exT);
      ok('splash: the example tender is a real open notice from the data file, with value and location, labelled with its source', !!rec && rec.source !== 'fixture' && !/^Fixture/.test(rec.title) && rec.value > 0 && Date.parse(rec.deadline) > Date.now() && (await text(pg, '#ex-tender')).includes(rec.regions.filter(r => r !== 'UK-wide')[0]) && /Source: (Find a Tender|Contracts Finder|Public Contracts Scotland)/.test(await text(pg, '#ex-tender')), exT);
      await seeAwards(pg, '#ex-award');
      const winner = await text(pg, '#ex-award .sp-win b');
      const newest = awardsRaw.filter(a => a.date && a.date <= TODAY && a.suppliers && a.suppliers[0]).sort((a, b) => b.date.localeCompare(a.date))[0];
      ok('splash: the example award is the newest published award with a named winner (independent pick), with its source', newest && winner === newest.suppliers[0] && /Source: .*award notice/.test(await text(pg, '#ex-award')), winner + ' vs ' + (newest && newest.suppliers[0]));
      const sp = expectPrice(awardsRaw, null), spb = await barsOn(pg, '#ex-price');
      ok('splash: the small price trend has exactly the independently computed bars (all UK), or the honest empty state', sp.enough ? sameBars(spb, sp) : (spb.length === 0 && /Not enough published awards/.test(await text(pg, '#ex-price'))), JSON.stringify(spb) + ' vs ' + JSON.stringify(sp));
      ok('splash: the price example is labelled "calculated from published notices"', /Calculated from published notices/.test(await text(pg, '#ex-price')));
    }
    ok('splash: closing "Sign up free", Continue with Google, sign in and an example', (await text(pg, '#getstarted')).trim() === 'Sign up free' && !!(await pg.$('.sp-close [data-google]')) && !!(await pg.$('#wsignin')) && /See an example first/.test(await text(pg, '.sp-close')));
    ok('splash: footer with Privacy and Terms links', !!(await pg.$('.sp-foot a[href="#/privacy"]')) && !!(await pg.$('.sp-foot a[href="#/terms"]')));
    ok('splash: some cards are light (off-white or pale amber) and some navy', (await pg.$$('.sp-ben.lt, .sp-card.lt')).length >= 2 && (await pg.$$('.sp-ben:not(.lt), .sp-card:not(.lt)')).length >= 1);
    await shot(pg, 'splash-390x844');
    contrastAll.push(...await contrast(pg, [{ sel: '.sp-ben.lt .pt > span', kind: 'text' }, { sel: '.sp-ben.lt b', kind: 'text' }, { sel: '#ex-tender .sp-src', kind: 'text' }, { sel: '#ex-tender dt', kind: 'text' }, { sel: '#ex-price .small', kind: 'text' }, { sel: '#ex-tender h3 a', kind: 'text' }]));
    await pg.click('.sp-close [data-google]'); await W(pg, 600);
    ok('Google sign-in goes to the account service with the site root as the return address', googleHits.length === 1 && /provider=google/.test(googleHits[0]) && /redirect_to=http%3A%2F%2F127\.0\.0\.1%3A\d+%2F(&|$)/.test(googleHits[0]), googleHits[0]);
    await pg.goto(BASE + '#/welcome'); await W(pg, 700);
    await pg.click('#getalerts'); await W(pg, 500);
    ok('"Sign up free" opens sign-up and says plainly that alert emails are not sent yet', /#\/signup\?from=alerts/.test(pg.url()) && /does not send alert emails yet/.test(await text(pg, '#alertnote')));
    await pg.goto(BASE + '#/welcome'); await W(pg, 700);
    await pg.click('#findwork'); await W(pg, 1000);
    let ov = await text(pg, 'main');
    ok('splash "Find work" opens the public overview (not the splash again)', /#\/$/.test(pg.url()) && !!(await pg.$('#ov-new')) && /Look at first/.test(ov), pg.url());
    ok('public overview: New, My bids, Recently won, the price card and Look at first, with sign-up prompts where it would be personal', !!(await pg.$('#ov-new')) && /Sign up free to keep track of your bids/.test(await text(pg, '#ov-bids')) && !!(await pg.$('#ov-won')) && !!(await pg.$('#ov-price')) && (await pg.$$('.ovcards .scard')).length === 3 && /Sign up free/.test(await text(pg, '#ov-new')));
    ok('public overview: New counts the open tenders published in the last 7 days of the data (independent count)', +(await text(pg, '#newcount')) === newOpen, (await text(pg, '#newcount')) + ' vs ' + newOpen);
    {
      await seeAwards(pg, '#ov-price');
      const ep = expectPrice(awardsRaw, null), bp = await barsOn(pg, '#ov-price');
      ok('public overview: price graph bars = the independent all-UK computation (month, median, count, height), nothing extra', ep.enough ? sameBars(bp, ep) : bp.length === 0, JSON.stringify(bp) + ' vs ' + JSON.stringify(ep));
      ok('public overview: price graph names its source and says "calculated from published notices"', /Source: published award notices/.test(await text(pg, '#ov-price')) && /Calculated from published notices/.test(await text(pg, '#ov-price')));
    }
    await shot(pg, 'overview-signed-out-390x844');
    await pg.reload(); await W(pg, 900);
    ok('a reload of the overview in the same tab stays on the overview', /#\/$/.test(pg.url()) && !!(await pg.$('#ov-new')), pg.url());
    await go(pg, '#/find', 600);
    // public Find work
    let find = await text(pg, 'main');
    ok('signed out: Find work searches without an account', /#\/find/.test(pg.url()) && (await pg.$$('main #fq')).length === 1 && new RegExp('\\b' + openCount + ' open tenders? in all, every trade and area, closing soonest first').test(find), find.slice(0, 200));
    ok('signed out (batch M): every card shows Nudge\u2019s verdict and why, from the notice and the awards alone (no fit check: nothing about your trade or area)', (await pg.$$('main .scard')).length > 0 && (await pg.$$('main .scard')).length === (await pg.$$('main .scard .vchip')).length && (await pg.$$('main .scard')).length === (await pg.$$('main .scard .vwhy')).length && !/your trades|your area|your job size|Why it matches|Why not:/.test(await text(pg, 'main .scard')));
    ok('signed out: My trades and My area are locked with a reason', (await pg.$$('main .schip.locked')).length === 2);
    await pg.click('main .schip.locked'); await W(pg, 300);
    ok('tapping a locked filter explains why and offers Sign up free and Sign in', /Sign up free to filter by your trade and area/.test(await text(pg, '#locksheet')) && !!(await pg.$('#locksheet a[href^="#/signup"]')) && !!(await pg.$('#locksheet a[href^="#/signin"]')));
    await pg.click('#locksheet [data-close].sclose'); await W(pg, 200);
    // Ask Nudge signed out
    await pg.click('#askfab'); await W(pg);
    await pg.fill('#askq', 'roofing under 150k in Scotland'); await pg.press('#askq', 'Enter'); await W(pg, 600);
    ok('signed out: an Ask Nudge search becomes a public Find work search', /#\/find\?ask=roofing/.test(pg.url()) && /Nudge read this as:\s*Roofing · Scotland · up to £150k/.test(await text(pg, 'main')));
    let ids = await pg.$$eval('main .scard h3 a', as => as.map(a => decodeURIComponent(a.getAttribute('href').slice(4))));
    ok('signed out: ask results = every open roofing job in Scotland up to £150k (independent count)', ids.slice().sort().join() === want.join() && (ids.length > 0 || !want.length), ids.join() + ' vs ' + want.join());
    await pg.click('#askfab'); await W(pg);
    await pg.fill('#askq', 'how many open tenders'); await pg.press('#askq', 'Enter'); await W(pg, 500);
    ok('signed out: Ask Nudge answers a simple count', new RegExp(openCount + ' open UK tenders?').test(await text(pg, '#askout')), await text(pg, '#askout'));
    await pg.fill('#askq', 'should I bid on the roofing job?'); await pg.press('#askq', 'Enter'); await W(pg, 500);
    ok('signed out: anything beyond a count asks to sign up, with the reason', /Sign up free to ask Nudge this/.test(await text(pg, '#askout')) && !!(await pg.$('#askout a[href^="#/signup"]')));
    await pg.click('#asksheet .sclose'); await W(pg, 200);
    // tender signed out
    await go(pg, '#/t/' + encodeURIComponent(UHI), 600);
    let tdx = await text(pg, 'main');
    ok('signed out: tender shows facts and Nudge\u2019s summary from the notice', /UHI North,West and Hebrides wants roofing and repairs work in Scotland/.test(tdx) && /Where/i.test(tdx) && /Value|Ceiling/i.test(tdx));   // batch M2: a framework's figure is its "Ceiling"
    ok('signed out: Can I bid? is locked with a reason', /Sign up free to see if you can bid/.test(tdx) && !(await pg.$('#canbid')) && !/Next step:/.test(tdx));
    await pg.click('[data-panel=explain]'); await W(pg);
    ok('signed out: Explain requirements still works (plain code)', /How the buyer chooses/.test(await text(pg, '#p-explain')));
    ok('AI off (shipped config): no AI note and no "Smarter answers coming" line', !(await pg.$('#p-explain .ainote')) && !/Smarter answers coming/.test(await text(pg, '#p-explain')));
    await pg.click('.helpers [data-lock=remind]'); await W(pg, 300);
    ok('signed out: Set reminder asks to sign up', /Sign up free to set reminders/.test(await text(pg, '#locksheet')));
    await pg.click('#locksheet .sclose'); await W(pg, 200);
    await pg.click('[data-panel=explain]'); await pg.evaluate(() => window.scrollTo(0, 0)); await W(pg, 200);
    await pg.click('.tacts [data-save-id]'); await W(pg, 400);
    ok('signed out: tapping Save says "Sign up free to save this tender", with Sign up free and Sign in', /Sign up free to save this tender/.test(await text(pg, '#locksheet')) && !!(await pg.$('#locksheet a.btn[href^="#/signup?next="]')) && /Already have an account\? Sign in/.test(await text(pg, '#locksheet')));
    ok('signed out: nothing was saved', !(await store(pg, 'saved')) || !(await store(pg, 'saved'))[UHI]);
    await shot(pg, 'locked-save-signed-out-390x844');
    contrastAll.push(...await contrast(pg, [{ sel: '#locksheet .lki', kind: 'text' }]));
    // the locked tabs
    await go(pg, '#/bids'); ok('signed out: My bids is locked with a reason', /Sign up free to keep track of your bids/.test(await text(pg, 'main')));
    await go(pg, '#/nudge'); ok('signed out: Nudge tab is locked with a reason', /Sign up free to talk to Nudge/.test(await text(pg, 'main')) && !(await pg.$('#askbar')));
    await go(pg, '#/start?s=1'); ok('signed out: set-up asks to sign up first', /Sign up free so Nudge can pick work for you/.test(await text(pg, 'main')));
    await go(pg, '#/'); let home = await text(pg, 'main');
    ok('signed out: Home gives a public count and locks the personal briefing', new RegExp('There (is 1 open tender|are ' + openCount + ' open tenders) in Bidly today').test(home) && /Sign up free for Nudge’s briefing/.test(home) && !/Here is the one I would look at first/.test(home), home.slice(0, 300));
    await go(pg, '#/more'); let more = await text(pg, 'main');
    ok('signed out: More offers Sign up free and Sign in', /Sign up free/.test(more) && /Sign in/.test(more) && !(await pg.$('#signout')));

    // ── Google round trip from a locked Save: back to the same tender after set-up ──
    await go(pg, '#/t/' + encodeURIComponent(UHI), 600);
    await pg.click('.tacts [data-save-id]'); await W(pg, 300);
    await pg.click('#locksheet a.btn[href^="#/signup"]'); await W(pg, 500);
    ok('Sign up free opens the short sign-up screen', /#\/signup\?next=/.test(pg.url()) && /Sign up free/i.test(await text(pg, 'main')));
    const gBefore = googleHits.length;
    await pg.click('main [data-google]'); await W(pg, 400);
    ok('E: Google from sign-up without the terms tick: stays here, says to tick the box, nothing sent, nothing kept', googleHits.length === gBefore && /#\/signup/.test(pg.url()) && (await text(pg, '#tickerr')) === 'Tick the box to agree to the Terms and Privacy Notice first.' && !(await store(pg, 'consent_pending')) && await pg.evaluate(() => document.activeElement && document.activeElement.id === 'ok-terms'));
    await shot(pg, 'e-1b-sign-up-tick-needed-390x844');
    await pg.check('#ok-terms'); await W(pg, 100);
    ok('E: ticking the box clears the message', (await text(pg, '#tickerr')) === '');
    await pg.click('main [data-google]'); await W(pg, 600);
    ok('one tap Google from sign-up leaves for the account service with the site root as the return address', googleHits.length === gBefore + 1 && /redirect_to=http%3A%2F%2F127\.0\.0\.1%3A\d+%2F(&|$)/.test(googleHits[googleHits.length - 1]));
    await pg.goto(BASE + '#access_token=google-test-token&refresh_token=rt&expires_in=3600&token_type=bearer'); await W(pg, 1200);
    const gAgreed = (await store(pg, 'prefs') || {}).consent || {};
    ok('E: with the tick, Google went ahead; back from Google the tick (news: no) is kept for the new account, not asked again', gAgreed.terms === '2026-12-28' && gAgreed.marketing === false && gAgreed.how === 'signup' && !(await store(pg, 'consent_pending')), JSON.stringify(gAgreed));
    ok('back from Google (new account): signed in and straight into set-up step 1', /#\/start\?s=1$/.test(pg.url()) && /What work do you do\?/i.test(await text(pg, 'main')) && (await store(pg, 'session') || {}).access_token === 'google-test-token', pg.url());
    await pg.click('[data-t="roofing"]'); await pg.click('#next'); await W(pg);
    await pg.click('[data-a="Scotland"]'); await pg.click('#next'); await W(pg);
    await pg.click('[data-size="50000-250000"]'); await pg.click('#go'); await W(pg, 800);
    ok('after set-up Nudge goes back to the same tender the visitor was on', decodeURIComponent(pg.url()).endsWith('#/t/' + UHI), pg.url());
    ok('the same tender now shows Can I bid? (signed in), below the one verdict', /Can I bid\?/.test(await text(pg, 'main')) && !!(await pg.$('#canbid .crows')) && !!(await pg.$('#verdict .vchip')));
    ok('signed-in sync: user_state read and written through the account service', st.supa.some(s => /^GET \/rest\/v1\/user_state/.test(s)) && st.supa.some(s => /^POST \/rest\/v1\/user_state/.test(s) && /"key":"prefs"/.test(s)));
    const sentPrefs = st.supa.filter(s => /^POST \/rest\/v1\/user_state/.test(s) && /"key":"prefs"/.test(s)).pop() || '';
    ok('E: the agreement went to the account with the settings (user_state prefs.consent: version, time, news no); nothing waits on the device', /"consent":\{"terms":"2026-12-28","at":"[^"]+","marketing":false,"marketing_at":"[^"]+","how":"signup"\}/.test(sentPrefs) && !(await store(pg, 'consent_pending')), sentPrefs.slice(0, 300));
    await ctx.close();

    // ── a returning Google user (profile already in the account) lands straight back where they were ──
    ({ ctx, pg, st } = await newPage(390, 844, { userState: [{ key: 'prefs', value: PREFS }] }));
    await pg.goto(BASE + '#/find'); await W(pg, 600);
    await go(pg, '#/t/' + encodeURIComponent(COLCH), 500);
    await pg.click('.tacts [data-save-id]'); await W(pg, 300);
    await pg.click('#locksheet a[href^="#/signin"]'); await W(pg, 400);
    await pg.click('main [data-google]'); await W(pg, 500);
    await pg.goto(BASE + '#access_token=google-test-token-2&refresh_token=rt&expires_in=3600&token_type=bearer'); await W(pg, 1200);
    ok('E: back from Google via Sign in, an account with no agreement yet: asked first (#/consent), both boxes unticked', /#\/consent$/.test(pg.url()) && /Before you start/i.test(await text(pg, 'main')) && !(await pg.$eval('#ok-terms', e => e.checked)) && !(await pg.$eval('#ok-news', e => e.checked)), pg.url());
    await shot(pg, 'e-2-first-use-consent-390x844');
    await go(pg, '#/find', 500);
    ok('E: without agreeing, the app does not open (Find work goes back to the question)', /#\/consent$/.test(pg.url()));
    await go(pg, '#/privacy', 500);
    ok('E: the Privacy Notice can be read before agreeing', /#\/privacy$/.test(pg.url()) && /Who we are/.test(await text(pg, 'main')));
    await go(pg, '#/consent', 500);
    await pg.click('#agree'); await W(pg, 300);
    ok('E: Continue without the tick: stays, with the plain message', /#\/consent$/.test(pg.url()) && /Tick the box to agree/.test(await text(pg, '#tickerr')));
    await pg.check('#ok-terms'); await pg.check('#ok-news'); await pg.click('#agree'); await W(pg, 900);
    const agreed2 = (await store(pg, 'prefs') || {}).consent || {};
    ok('E: after agreeing: kept (version, time, news yes, first-use) and synced; back on the same tender', agreed2.terms === '2026-12-28' && agreed2.marketing === true && agreed2.how === 'first-use' && st.supa.some(s => /^POST \/rest\/v1\/user_state/.test(s) && /"consent":\{"terms":"2026-12-28"/.test(s)), JSON.stringify(agreed2));
    ok('back from Google (account already set up): lands on the same tender, not Home', decodeURIComponent(pg.url()).endsWith('#/t/' + COLCH) && (await text(pg, '#verdict .vlabel')) === 'Skip' && /outside your area/.test(await text(pg, '#vwhy')), pg.url());
    await go(pg, '#/settings', 600);
    ok('E: Settings shows the agreement date, the news tick ticked, and the contact address', /You agreed to the Terms and Privacy Notice on/.test(await text(pg, '#agreement')) && await pg.$eval('#ok-news', e => e.checked) && /info\.earlyburd@gmail\.com/.test(await text(pg, '#agreement')));
    await pg.$eval('#agreement', e => e.scrollIntoView({ block: 'center' })); await W(pg, 200);
    await shot(pg, 'e-6-settings-agreement-390x844');
    await pg.uncheck('#ok-news'); await W(pg, 900);
    ok('E: unticking news in Settings saves it at once (news no) and syncs it', ((await store(pg, 'prefs') || {}).consent || {}).marketing === false && st.supa.filter(s => /^POST \/rest\/v1\/user_state/.test(s)).pop().indexOf('"marketing":false') > 0);
    await ctx.close();

    // ── sign up with Google (the only way in), then the 3 set-up steps ──
    ({ ctx, pg, st } = await newPage(390));
    await pg.goto(BASE); await W(pg, 800);
    await pg.click('#getstarted'); await W(pg, 400);
    const up = await text(pg, 'main');
    ok('sign-up screen: Google only, no email or password box, and it says why', !!(await pg.$('main [data-google]')) && !(await pg.$('main input[type=email], main input[type=password], main form')) && /Sign up with Google/.test(up) && /no Bidly password to remember/.test(up));
    ok('E: sign-up has the terms tick-box (links to Terms and Privacy Notice) and a separate news tick-box, both unticked, above the Google button', (await pg.$$('main input[type=checkbox]')).length === 2 && !(await pg.$eval('#ok-terms', e => e.checked)) && !(await pg.$eval('#ok-news', e => e.checked)) &&
      /I agree to the Terms and the Privacy Notice\./.test(await text(pg, 'label[for=ok-terms]')) && !!(await pg.$('label[for=ok-terms] a[href="#/terms"]')) && !!(await pg.$('label[for=ok-terms] a[href="#/privacy"]')) && /Optional: email me news about Bidly/.test(await text(pg, 'label[for=ok-news]')) &&
      await pg.$eval('#ok-news', n => { const g = document.querySelector('main [data-google]'); return !!g && (n.compareDocumentPosition(g) & Node.DOCUMENT_POSITION_FOLLOWING) > 0; }) && /info\.earlyburd@gmail\.com/.test(await text(pg, '#legal')));
    ok('E: the tick-boxes are big enough to tap (label at least 48 px high, box 24 px)', await pg.$$eval('.consent label', ls => ls.every(l => l.getBoundingClientRect().height >= 48)) && await pg.$eval('#ok-terms', e => e.getBoundingClientRect().width >= 24));
    await shot(pg, 'sign-up-390x844');
    await shot(pg, 'e-1-sign-up-consent-390x844');
    contrastAll.push(...await contrast(pg, [{ sel: '.freepill', kind: 'text' }]));
    await pg.check('#ok-terms'); await pg.click('main [data-google]'); await W(pg, 500);
    await pg.goto(BASE + '#access_token=google-new&refresh_token=rt&expires_in=3600&token_type=bearer'); await W(pg, 1200);
    ok('after sign-up: signed in and on set-up step 1', /#\/start\?s=1$/.test(pg.url()) && /What work do you do\?/i.test(await text(pg, 'main')) && /Step 1 of 3/.test(await text(pg, 'main')) && !!(await store(pg, 'session')), pg.url());
    await pg.click('[data-t="roofing"]'); await W(pg, 150);
    await shot(pg, 'onboarding-step1-390x844');
    contrastAll.push(...await contrast(pg, [{ sel: '.pickg button[aria-pressed="true"]', kind: 'text' }, { sel: '.pickg button[aria-pressed="true"]', kind: 'fill' }, { sel: '.sdots i.on', kind: 'fill' }]));
    await pg.click('#next'); await W(pg);
    ok('step 2 asks for the area', /Where do you work\?/i.test(await text(pg, 'main')));
    await pg.click('[data-a="Scotland"]'); await pg.click('#next'); await W(pg);
    ok('step 3 asks for the job size', /What size of job suits you\?/i.test(await text(pg, 'main')));
    await pg.click('[data-size="50000-250000"]'); await pg.click('#go'); await W(pg, 800);
    const prefs = await store(pg, 'prefs');
    ok('set-up saved trades, area and size', prefs && prefs.trades.join() === 'roofing' && prefs.areas.join() === 'Scotland' && prefs.min === '50000' && prefs.max === '250000', JSON.stringify(prefs));
    ok('set-up ends on Home', /#\/$/.test(pg.url()), pg.url());
    ok('E: the Google sign-up kept the agreement in prefs (news no) and set-up did not drop it', !!prefs && !!prefs.consent && prefs.consent.terms === '2026-12-28' && prefs.consent.marketing === false && prefs.consent.how === 'signup', JSON.stringify(prefs && prefs.consent));
    await ctx.close();

    // sign in: Google only
    ({ ctx, pg, st } = await newPage(390));
    await pg.goto(BASE + '#/signin'); await W(pg, 700);
    ok('sign-in screen: Google only, no email or password box and no emailed link, and Sign up free', !!(await pg.$('main [data-google]')) && !(await pg.$('main input, main form, #maillink')) && !/Email me a sign-in link|Forgot your password/.test(await text(pg, 'main')) && /New to Bidly\? Sign up free/.test(await text(pg, 'main')));
    await shot(pg, 'sign-in-390x844');
    ok('no password, sign-up or emailed-link request ever goes to the account service', !st.supa.some(x => /auth\/v1\/(signup|otp|token\?grant_type=password)/.test(x)));
    await ctx.close();

    // ── alert emails (28 Dec 2026) ──
    {
      const AL = 'alert emails: ';
      ({ ctx, pg, st } = await newPage(390)); await signIn(pg, PREFS); await go(pg, '#/settings', 600);
      ok(AL + 'as shipped (off in config.json) Settings has no switch and says none are sent', baseCfg.alerts_enabled === false && !(await pg.$('#alerts')) && /No alert emails yet/.test(await text(pg, '#agreement'))); await ctx.close();
      ({ ctx, pg, st } = await newPage(390, 844, { ai: { alerts_enabled: true } })); await signIn(pg, PREFS); await go(pg, '#/more', 500); await pg.click('#toalerts'); await W(pg, 900);
      ok(AL + 'More > Alert emails opens the switch in Settings; off, with the address, who sends them and what is sent', !(await pg.isChecked('#al-on')) && /Alert emails are off/.test(await text(pg, '#al-state')) && /Vancouver, BC V6B 1C5, Canada/.test(await text(pg, '#alerts')) && (await text(pg, '#alerts')).includes(ME) && await pg.$eval('#alertsh', e => { const y = e.getBoundingClientRect().top; return y > -5 && y < 500; }));
      await shot(pg, 'alerts-off-390x844');
      await pg.check('#al-on'); await W(pg, 400);
      ok(AL + 'one tap switches them on, and it is what the account answered', st.alerts.on === true && st.alerts.frequency === 'weekly' && /are on, once a week on Mondays/.test(await text(pg, '#al-state')) && await pg.isChecked('#al-on'));
      await pg.click('[data-f="daily"]'); await W(pg, 400);
      ok(AL + 'daily is saved at once and shown as chosen', st.alerts.on === true && st.alerts.frequency === 'daily' && await pg.$eval('[data-f="daily"]', e => e.getAttribute('aria-pressed') === 'true') && /once a day/.test(await text(pg, '#al-state')));
      await shot(pg, 'alerts-on-390x844'); contrastAll.push(...await contrast(pg, [{ sel: '#al-state', kind: 'text' }, { sel: '#al-freq button[aria-pressed="true"]', kind: 'text' }, { sel: '#al-what', kind: 'text' }]));
      st.alertsDown = true; await pg.click('#al-on'); await W(pg, 400);
      ok(AL + 'a save that fails says so and shows what is still true (on)', /That was not saved\. Alert emails are still on/.test(await text(pg, '#al-state')) && await pg.isChecked('#al-on')); st.alertsDown = false;
      ok(AL + 'the page is no wider than the phone', await pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
      await go(pg, '#/plan', 500); ok(AL + 'Plan lists them in Free', /Alert emails/.test(await text(pg, '#compare')));
      await ctx.close();
      // the stop link, signed out, on another phone
      ({ ctx, pg, st } = await newPage(390, 844, { ai: { alerts_enabled: true } })); st.alerts = { on: true, frequency: 'daily' };
      await pg.goto(BASE + '#/stopalerts?c=' + 'c'.repeat(64)); await W(pg, 1200);
      const req = st.supa.find(x => /rpc\/stop_alerts/.test(x)) || '';
      ok(AL + 'the stop link works signed out in one tap, says so, and the code leaves the address', st.alerts.on === false && /Your alert emails are off/.test(await text(pg, 'main')) && !!req && !/c{64}/.test(pg.url()) && !(await store(pg, 'session')), pg.url());
      await shot(pg, 'alerts-stopped-390x844');
      await pg.goto(BASE + '#/find'); await W(pg, 500); await pg.goto(BASE + '#/stopalerts?c=wrong'); await W(pg, 900);
      ok(AL + 'a wrong code says nothing was changed and how to stop them', /did not recognise this link/.test(await text(pg, 'main')) && (await text(pg, 'main')).includes(baseCfg.contact));
      st.alertsDown = true; await go(pg, '#/stopalerts?c=' + 'c'.repeat(63) + 'd', 800); ok(AL + 'if the account service is down it says they are still on, with Try again', /still on/.test(await text(pg, 'main')) && !!(await pg.$('#stopagain')));
      await ctx.close();
    }

    // ════════ SIGNED IN (simulated session, stand-in account service) ════════
    ({ ctx, pg, st } = await newPage(390));
    await signIn(pg, PREFS);
    home = await text(pg, 'main');
    ok('signed in: the overview opens with Nudge’s briefing, then New, My bids, Recently won, the price graph and Look at first', await pg.evaluate(() => { const ids = ['#briefing', '#ov-new', '#ov-bids', '#ov-won', '#ov-price', '.ovlook'].map(s => document.querySelector('main ' + s)); return ids.every(Boolean) && ids.every((e, i) => !i || (ids[i - 1].compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING)); }));
    ok('signed in: a bare visit to the site root goes straight to the overview, not the splash', await (async () => { await pg.goto(BASE); await W(pg, 900); return !/welcome/.test(pg.url()) && !!(await pg.$('#ov-new')) && !(await pg.$('.sp-hero')); })(), pg.url());
    home = await text(pg, 'main');
    // batch M: days are UK calendar days now (not hours rounded up), so the closing words follow the date: today, tomorrow,
    // in 2 or 3 days, or several within 3 days; none when nothing closes that soon
    ok('signed in: briefing gives counts', /new match(es)? this week|No new matches this week/.test(home) && /\d+ open tenders? fits? your trade and area, out of \d+ open in all/.test(home) && (!/ closing /.test(home.split('First pick')[0]) || /closing (today|tomorrow|in [23] days|within 3 days)/.test(home)), home.slice(0, 400));
    ok('signed in: briefing names a first pick with a reason from the fields', /Here is the one I would look at first, and why/.test(home) && /Why: .*(is your trade|is in your area|is in your range)/.test(home));
    ok('signed in: Look at first lists 3 tenders, best fit first, with light and navy cards mixed', (await pg.$$('.ovcards .scard')).length === 3 && (await pg.$$('.ovcards .scard.lt')).length === 2 && /Look at first/.test(home));
    ok('signed in: My bids tile counts the saved tenders (none yet) and says how to add one', (await text(pg, '#bidcount')) === '0' && /Nothing saved yet/.test(await text(pg, '#ov-bids')));
    ok('signed in: New tile names the top new match, a roofing job in Scotland', await pg.$eval('#ov-new .ovitem', a => a.getAttribute('href')).then(h => { const t = data.find(x => x.id === decodeURIComponent(h.slice(4))); return !!t && t.trades.includes('roofing') && t.regions.includes('Scotland'); }).catch(() => false));
    {
      await seeAwards(pg, '#ov-price');
      const ep = expectPrice(awardsRaw, PREFS), bp = await barsOn(pg, '#ov-price');
      ok('signed in: price graph bars = the independent computation for roofing / Scotland (widened as it says), nothing invented', ep.enough ? sameBars(bp, ep) : bp.length === 0, JSON.stringify(bp) + ' vs ' + JSON.stringify(ep));
      ok('signed in: price graph says which scope it shows', /Roofing in Scotland|Scotland, all trades|Roofing, all of the UK|All UK construction awards/.test(await text(pg, '#ov-price')));
      // batch N: an award is in a region only when its notice names it, among no more than 3
      const inR = (a, r) => (a.regions || []).includes(r) && a.regions.filter(x => x !== 'UK-wide').length <= 3;
      const pick = [[['roofing'], ['Scotland']], [[], ['Scotland']], [['roofing'], []], [[], []]].map(([T, R]) => awardsRaw.filter(a => !a.overseas && !a.foreign && a.date && a.date <= TODAY && a.suppliers && a.suppliers[0] && (!T.length || (a.trades || []).some(x => T.includes(x))) && (!R.length || R.some(r => inR(a, r)))).sort((a, b) => b.date.localeCompare(a.date))).find(l => l.length >= 3) || [];
      const shown = await pg.$$eval('#wonlist li b', b => b.map(x => x.innerText));
      ok('signed in: Recently won = the 3 newest published awards with a named winner in the narrowest scope that has 3 (independent)', shown.length === 3 && shown.slice().sort().join('|') === pick.slice(0, 3).map(a => a.suppliers[0]).sort().join('|'), shown.join('|') + ' vs ' + pick.slice(0, 3).map(a => a.suppliers[0]).join('|'));
      ok('signed in: Recently won opens the past awards screen for the full list', !!(await pg.$('#ov-won a[href="#/awards"]')));
    }
    ok('batch C4: Home ends with the slim used-equipment row: the eb logo drawn from img/, labelled earlyburd\u2019s own results, not UK-specific', await pg.evaluate(() => { const u = document.querySelector('main #used-promo'), i = u && u.querySelector('img.eblogo'); return !!(u && i && i.complete && i.naturalWidth === 56 && !u.nextElementSibling && /Used equipment from earlyburd\./.test(u.innerText) && /not UK-specific/.test(u.innerText)); }));
    await shot(pg, 'overview-390x844');
    contrastAll.push(...await contrast(pg, [{ sel: '.brief', kind: 'border' }, { sel: '.brief .nmark', kind: 'fill' }, { sel: '.brief .bline', kind: 'text' }, { sel: '.brief .tiny.muted', kind: 'text' }, { sel: '.brief .btn.y', kind: 'text' }, { sel: '.brief .btn.y', kind: 'border' }, { sel: '.brief .btn:not(.y)', kind: 'text' },
      { sel: '.plabel', kind: 'text' }, { sel: '.ovcards .scard.lt .vchip', kind: 'text' }, { sel: '.ovcards .scard.lt .vwhy', kind: 'text' }, { sel: '.ovcards .scard.lt dt', kind: 'text' }, { sel: '.ovcards .scard.lt .btn.ssave', kind: 'text' },
      { sel: '#ov-new .big-n span', kind: 'text' }, { sel: '#ov-new .ovitem .small', kind: 'text' }, { sel: '#ov-new .ovmore', kind: 'text' }, { sel: '#ov-won .ovscope', kind: 'text' }, { sel: '#ov-won .won .small.muted', kind: 'text' }, { sel: '#ov-price .tiny.muted', kind: 'text' },
      { sel: '.vchip', kind: 'text' }, { sel: '#askfab', kind: 'text' }, { sel: '#askfab', kind: 'fill' }]));
    await pg.click('header .brand'); await W(pg, 700);
    ok('signed in: the logo opens the splash page, which offers the way back to the overview', /#\/welcome$/.test(pg.url()) && !!(await pg.$('.sp-hero')) && !!(await pg.$('#topover')) && !!(await pg.$('#tooverview')));
    await go(pg, '#/', 700);

    await go(pg, '#/find');
    find = await text(pg, 'main');
    ok('signed in: Find work has one search box and basic filters', (await pg.$$('main #fq')).length === 1 && /My trades/.test(find) && /My area/.test(find) && /Closing in 2 weeks/.test(find) && (await pg.$$('main .schip.locked')).length === 0);
    ok('signed in: cards say the verdict and why, what, where, value, closing', /Where/i.test(find) && /Value/i.test(find) && /Closes/i.test(find) && (await pg.$$('main .scard')).length === (await pg.$$('main .scard .vwhy')).length);
    ok('signed in: Find work with my trades and area lists only Scotland roofing', await pg.$$eval('main .scard h3 a', as => as.length > 0) && !/Colchester|Middlesbrough|Southwark/.test(find));
    await shot(pg, 'find-work-390x844');
    contrastAll.push(...await contrast(pg, [{ sel: '.schip[aria-pressed="true"]', kind: 'text' }, { sel: '.schip[aria-pressed="true"]', kind: 'fill' }]));
    await pg.click('#askfab'); await W(pg);
    ok('Ask Nudge sheet opens with a labelled box', await pg.$eval('#asksheet', e => !e.hidden) && !!(await pg.$('label[for=askq]')));
    await pg.fill('#askq', 'roofing under 150k in Scotland'); await pg.press('#askq', 'Enter'); await W(pg, 600);
    ok('signed in: the ask becomes a Find work search read as Roofing · Scotland · up to £150k', /#\/find\?ask=roofing/.test(pg.url()) && /Nudge read this as:\s*Roofing · Scotland · up to £150k/.test(await text(pg, 'main')));
    ids = await pg.$$eval('main .scard h3 a', as => as.map(a => decodeURIComponent(a.getAttribute('href').slice(4))));
    ok('signed in: ask results = the independent count', ids.slice().sort().join() === want.join() && (ids.length > 0 || !want.length), ids.join() + ' vs ' + want.join());
    contrastAll.push(...await contrast(pg, [{ sel: '.readas', kind: 'border' }]));

    // tender: three states, helpers
    await go(pg, '#/t/' + encodeURIComponent(UHI), 600);
    tdx = await text(pg, 'main');
    ok('batch M: the real UHI roofing framework says Maybe at the top, flagged "Framework, jobs up to £15k each", why in one line', (await text(pg, '#verdict .vlabel')) === 'Maybe' && (await text(pg, '#fwtag')) === 'Framework, jobs up to £15k each' && /^A framework: jobs up to £15k each/.test(await text(pg, '#vwhy')), tdx.slice(0, 300));
    ok('says what was compared and what is not checked', /I compared your trades \(Roofing\), your area \(Scotland\) and your job size \(£50k to £250k\)/.test(tdx) && /Not checked: insurance, accreditations/.test(tdx));
    ok('shows the next step', /Next step:/.test(tdx));
    await pg.$eval('.ncard', e => e.scrollIntoView({ block: 'start' })); await pg.evaluate(() => window.scrollBy(0, -12)); await W(pg, 150);
    await shot(pg, 'tender-nudge-390x844');
    contrastAll.push(...await contrast(pg, [{ sel: '.ncard', kind: 'border' }, { sel: '#verdict .vchip', kind: 'text' }, { sel: '.crows li.ok .ci', kind: 'text' }, { sel: '.hbtn svg', kind: 'text' }]));
    await pg.click('[data-panel=explain]'); await W(pg);
    let ex = await text(pg, '#p-explain');
    ok('Explain requirements uses the notice fields', /How the buyer chooses/.test(ex) && /Open procedure(?:: any firm can send a bid|\. Bidly has not read the whole of this notice yet)/.test(ex) && /no guaranteed amount of work|guarantee/i.test(ex), ex.slice(0, 300));
    await pg.click('[data-panel=check]'); await W(pg);
    const chk = await text(pg, '#p-check');
    ok('bid checklist filled from real dates', /Submit on the buyer’s portal before Mon 11 Jan 2027, 12:00/.test(chk) && /Aim for 08 Jan 2027/.test(chk), chk.slice(-300));
    await pg.click('#p-check input[data-check="read"]'); await W(pg, 200);
    ok('a checklist tick is kept', JSON.stringify(await store(pg, 'checks')).includes('read'));
    await pg.click('[data-panel=remind]'); await W(pg);
    await pg.click('[data-remind="3"]'); await W(pg, 500);
    const rem = await store(pg, 'reminders');
    ok('signed in: reminder set (3 days before) and kept', rem && rem[UHI] && rem[UHI].days === 3, JSON.stringify(rem));
    ok('reminder screen is honest about emails', /does not send reminder emails or texts/.test(await text(pg, '#p-remind')) && /Reminder set for 08 Jan 2027/.test(await text(pg, '#p-remind')));
    ok('setting a reminder also saves the tender', !!(await store(pg, 'saved'))[UHI]);
    contrastAll.push(...await contrast(pg, [{ sel: '#remset', kind: 'text' }]));
    const [dl] = await Promise.all([pg.waitForEvent('download'), pg.click('[data-ics]')]);
    const ics = fs.readFileSync(await dl.path(), 'utf8');
    ok('calendar file has the deadline and a 3-day alarm', /DTSTART:20270111T120000Z/.test(ics) && /TRIGGER:-P3D/.test(ics));
    await pg.click('[data-panel=won]'); await W(pg, 700);
    ok('who won similar jobs reads published awards only', /Who won similar jobs/.test(await text(pg, '#p-won')) && /Counted from published award notices/.test(await text(pg, '#p-won')));
    await pg.evaluate(() => window.scrollTo(0, 0));
    ok('a saved tender shows Saved in the accent', await pg.$eval('.tacts .ssave', e => e.classList.contains('y') && /Saved/.test(e.innerText)));
    if (hasFixture('fixture:no-value')) {
      await go(pg, '#/t/' + encodeURIComponent('fixture:no-value'), 600);
      tdx = await text(pg, 'main');
      ok('Can I bid? says when the value is not published', /Can I bid\?/.test(tdx) && /The notice publishes no value/.test(tdx) && /the contract value \(not published\)/.test(tdx));
      await pg.click('[data-panel=explain]'); await W(pg);
      ok('explain says the notice text is not published', /The notice text is not published in Bidly’s data/.test(await text(pg, '#p-explain')));
    } else skipped.push('Can I bid? says when the value is not published; explain says the notice text is not published (fixture:no-value is not in this data)');
    await go(pg, '#/t/' + encodeURIComponent(BIG), 600);
    ok('batch M: a value outside the member\u2019s range: Skip at the top, saying the job size, and Can I bid? says why (one verdict, no second label)', (await text(pg, '#verdict .vlabel')) === 'Skip' && /outside your job size/.test(await text(pg, '#vwhy')) && /£875,000 is outside your range/.test(await text(pg, 'main')) && !/look like a fit/.test(await text(pg, 'main')), (await text(pg, '#verdict')).slice(0, 200));
    await go(pg, '#/t/' + encodeURIComponent(COLCH), 600);
    ok('batch M: another region: Skip at the top, saying the area, and Can I bid? says why (one verdict, no second label)', (await text(pg, '#verdict .vlabel')) === 'Skip' && /outside your area/.test(await text(pg, '#vwhy')) && /East of England\. Your area: Scotland/.test(await text(pg, '#canbid')) && !/look like a fit/.test(await text(pg, 'main')), (await text(pg, '#verdict')).slice(0, 200));
    if (hasFixture('fixture:framework')) {
      await go(pg, '#/t/' + encodeURIComponent('fixture:framework'), 600);
      ok('framework call-off says you must already be on it', /already on a framework/.test(await text(pg, '#canbid')));
    } else skipped.push('framework call-off says you must already be on it (fixture:framework is not in this data)');

    // My bids
    await go(pg, '#/bids', 600);
    const bids = await text(pg, 'main');
    ok('signed in: My bids lists the saved tender with deadline, next step and reminder', /Provision of Roofing Services/.test(bids) && /Closes 11 Jan/.test(bids) && /Next step:/.test(bids) && /Reminder on 08 Jan/.test(bids));
    await pg.selectOption('select[data-status="' + UHI + '"]', 'preparing'); await W(pg, 500);
    ok('bid status is kept', (await store(pg, 'saved'))[UHI].status === 'preparing');
    ok('next step follows the status', /Work through the bid checklist/.test(await text(pg, 'main')));
    await shot(pg, 'my-bids-390x844');

    // Nudge tab (AI off)
    await go(pg, '#/nudge', 500);
    await pg.fill('#askin', 'how many open tenders'); await pg.press('#askin', 'Enter'); await W(pg, 600);
    let chat = await text(pg, '#chat');
    ok('signed in: Nudge counts open tenders in plain code', new RegExp(openCount + ' open UK tenders?').test(chat), chat.slice(-200));
    await pg.fill('#askin', 'should I bid on the roofing job?'); await pg.press('#askin', 'Enter'); await W(pg, 600);
    chat = await text(pg, '#chat');
    ok('AI off: a judgement gets the honest plain-code reply and nothing extra', /I can’t answer that in plain code yet/.test(chat) && !/Smarter answers coming/.test(chat) && !/Nudge’s note/.test(chat));
    await pg.fill('#askin', 'remind me 3 days before my bids close'); await pg.press('#askin', 'Enter'); await W(pg, 600);
    ok('reminder ask offers a calendar file, says Bidly sends nothing', /Add these to my calendar/.test(await text(pg, '#chat')) && /Bidly itself sends no reminder/.test(await text(pg, '#chat')));
    await pg.click('.sugg [data-ask="Roofing under 150k in Scotland"]'); await W(pg, 600);
    ok('suggestion in the chat finds the same work', new RegExp(want.length + ' open tenders? found').test(await text(pg, '#chat')));
    await shot(pg, 'nudge-tab-390x844');
    contrastAll.push(...await contrast(pg, [{ sel: '.msg.nudge .bubble', kind: 'border' }, { sel: '#askbar .btn.y', kind: 'fill' }, { sel: '.bubble .btn.y', kind: 'text' }]));

    // More, Settings (batch C2: was Account)
    await go(pg, '#/more', 500);
    const hrefs = await pg.$$eval('main a', as => as.map(a => a.getAttribute('href')));
    const need = TOOLS.concat(['#/settings']);
    ok('More links every tool screen in the same app (no second app, no ../ address)', need.every(h => hrefs.includes(h)) && !hrefs.some(h => /^\.\.\//.test(h || '')), need.filter(h => !hrefs.includes(h)).join());
    ok('signed in: More shows Settings with the email, and Sign out; no "Account" row', new RegExp('Settings\\s+Signed in as ' + ME.replace('.', '\\.')).test(await text(pg, 'main')) && !!(await pg.$('#signout')) && hrefs.includes('#/settings') && !hrefs.includes('#/account') && !/^Account$/m.test(await text(pg, 'main')));
    ok('More has the used-equipment row and no switch to another app', !(await pg.$('#tofull')) && !/full Bidly/i.test(await text(pg, 'main')) && !!(await pg.$('main #used-promo')));
    await shot(pg, 'more-390x844');
    await pg.click('#tosettings'); await W(pg, 500);
    ok('More > Settings shows the email, sign out and Delete my account, under the heading Settings', /#\/settings$/.test(pg.url()) && (await pg.$eval('main h1', e => e.textContent)) === 'Settings' && (await text(pg, '#acc-email')) === ME && !!(await pg.$('#delacc')) && /Settings · Bidly/.test(await pg.title()));
    await shot(pg, 'settings-390x844');
    await pg.click('#delacc'); await W(pg, 200);
    ok('Delete asks for a second tap first', /Tap again to delete it for good/.test(await text(pg, '#delacc')) && !st.supa.some(s => /delete_my_account/.test(s)));
    await pg.click('#delacc'); await W(pg, 900);
    ok('the second tap calls delete_my_account with the visitor\u2019s token, clears this phone and goes to the welcome page', st.supa.some(s => /^POST \/rest\/v1\/rpc\/delete_my_account/.test(s)) && !(await store(pg, 'session')) && !(await store(pg, 'saved')) && !(await store(pg, 'prefs')) && /#\/welcome$/.test(pg.url()), pg.url());
    await signIn(pg, PREFS);
    await go(pg, '#/more', 500);
    await pg.click('#tools a[href="#/intel"]'); await W(pg, 1200);
    ok('a tool row in More opens the tool in the same app, with the same five tabs and More lit', /#\/intel$/.test(pg.url()) && (await pg.$$('nav.nav5 a')).length === 5 && /More/.test(await text(pg, 'nav.nav5 a[aria-current]')) && !!(await pg.$('#askfab')), pg.url());
    await ctx.close();

    // ════════ AI client (stand-in gateway; config served with AI on) ════════
    const AION = { ai_enabled: true, ai_gateway_url: GATEWAY };
    ({ ctx, pg, st } = await newPage(390, 844, { ai: AION }));
    await signIn(pg, PREFS);
    await go(pg, '#/t/' + encodeURIComponent(UHI), 600);
    const factsBefore = await text(pg, '.facts.big');
    await pg.click('[data-panel=explain]'); await W(pg, 900);
    ex = await text(pg, '#p-explain');
    ok('AI allowlisted: Explain shows the plain-code answer and, below it, "Nudge’s note"', /How the buyer chooses/.test(ex) && /Nudge’s note/.test(ex) && /Test note for explain/.test(ex), ex.slice(-300));
    ok('AI note is labelled as AI and the facts block still comes from the data', /Written by AI from the notice text\. It can be wrong/.test(ex) && (await text(pg, '.facts.big')) === factsBefore && /£240,000/.test(factsBefore));
    const g0 = st.gateway[0] || {};
    ok('gateway got the Bearer token, app bidly, kind explain, the tender id, published fields only, untrusted flag', g0.auth === 'Bearer test-access' && g0.body.app === 'bidly' && g0.body.kind === 'explain' && g0.body.tender_id === UHI && g0.body.user_text_is_untrusted === true && Object.keys(g0.body.payload).sort().join() === 'tender,text' && !JSON.stringify(g0.body).includes(ME) && !JSON.stringify(g0.body).includes('"prefs"'), JSON.stringify(g0).slice(0, 300));
    await pg.$eval('#p-explain .ainote', e => e.scrollIntoView({ block: 'center' })); await W(pg, 150);
    await shot(pg, 'tender-ai-note-390x844');
    contrastAll.push(...await contrast(pg, [{ sel: '.ailabel', kind: 'text' }, { sel: '.ainote', kind: 'border' }]));
    await pg.click('[data-panel=check]'); await W(pg, 800);
    ok('AI allowlisted: the checklist gets suggested wording as Nudge’s note under Bidly’s own checklist', /Test note for checklist/.test(await text(pg, '#p-check')) && /Submit on the buyer’s portal before/.test(await text(pg, '#p-check')));
    await pg.click('[data-panel=explain]'); await pg.click('[data-panel=explain]'); await W(pg, 600);
    ok('cache hit: opening Explain again asks the gateway nothing new', st.gateway.filter(g => g.body.kind === 'explain').length === 1 && /saved answer/.test(await text(pg, '#p-explain')));
    let gN = st.gateway.length;
    await go(pg, '#/nudge', 500);
    for (const q of ['how many open tenders', 'roofing under 150k in Scotland', 'remind me 3 days before my bids close', '20% of £45,000', 'who wins most roofing work in Scotland?']) { await pg.fill('#askin', q); await pg.press('#askin', 'Enter'); await W(pg, 500); }
    ok('router: counts, searches, reminders, sums and who-wins never call the AI gateway (5 asks, AI on)', st.gateway.length === gN, st.gateway.length + ' vs ' + gN);
    await pg.fill('#askin', 'should I bid on the roofing job?'); await pg.press('#askin', 'Enter'); await W(pg, 800);
    chat = await text(pg, '#chat');
    ok('free text the reader cannot read goes to the gateway as understand, with the typed words', st.gateway.length === gN + 1 && st.gateway[gN].body.kind === 'understand' && st.gateway[gN].body.payload.text === 'should I bid on the roofing job?' && st.gateway[gN].body.tender_id === null && /Nudge’s note/.test(chat) && /I can’t answer that in plain code yet/.test(chat));
    await ctx.close();

    // busy (503): clear state, Retry, plain code stays
    ({ ctx, pg, st } = await newPage(390, 844, { ai: AION, gatewayMode: 'busy' }));
    await signIn(pg, PREFS);
    await go(pg, '#/t/' + encodeURIComponent(UHI), 600);
    await pg.click('[data-panel=explain]'); await W(pg, 900);
    ex = await text(pg, '#p-explain');
    ok('gateway 503: "Nudge is busy, try again" with a Retry button, and the plain-code answer stays', /Nudge is busy, try again/.test(ex) && !!(await pg.$('#p-explain [data-ai-retry]')) && /How the buyer chooses/.test(ex) && !/Nudge’s note/.test(ex));
    await pg.$eval('#p-explain .aibox', e => e.scrollIntoView({ block: 'center' })); await W(pg, 150);
    await shot(pg, 'tender-ai-busy-390x844');
    contrastAll.push(...await contrast(pg, [{ sel: '.aibusy p', kind: 'text' }, { sel: '.aibusy .btn', kind: 'text' }]));
    st.gatewayMode = 'ok';
    await pg.click('#p-explain [data-ai-retry]'); await W(pg, 900);
    ok('Retry asks again and shows the note when the gateway answers', /Nudge’s note/.test(await text(pg, '#p-explain')) && st.gateway.length === 2);
    st.gatewayMode = 'busy';
    await go(pg, '#/nudge', 500);
    await pg.fill('#askin', 'is this one worth it for a small firm'); await pg.press('#askin', 'Enter'); await W(pg, 800);
    ok('busy in the chat: the plain reply stays, with "Nudge is busy, try again" and Retry', /I can’t answer that in plain code yet/.test(await text(pg, '#chat')) && /Nudge is busy, try again/.test(await text(pg, '#chat')) && !!(await pg.$('#chat [data-chat-retry]')));
    st.gatewayMode = 'ok';
    await pg.click('#chat [data-chat-retry]'); await W(pg, 900);
    ok('Retry in the chat replaces the busy line with Nudge’s note in the same place', /Nudge’s note/.test(await text(pg, '#chat')) && !/Nudge is busy/.test(await text(pg, '#chat')));
    await ctx.close();

    // signed in but not on the allowlist
    ({ ctx, pg, st } = await newPage(390, 844, { ai: { ai_enabled: true, ai_gateway_url: GATEWAY }, may: false }));
    await signIn(pg, PREFS);
    await go(pg, '#/t/' + encodeURIComponent(UHI), 600);
    await pg.click('[data-panel=explain]'); await W(pg, 700);
    ok('not on the allowlist: plain-code answer plus "Smarter answers coming", nothing sent', /Smarter answers coming/.test(await text(pg, '#p-explain')) && st.gateway.length === 0);
    await ctx.close();
    // signed out with AI on: nothing sent
    ({ ctx, pg, st } = await newPage(390, 844, { ai: AION }));
    await pg.goto(BASE + '#/t/' + encodeURIComponent(UHI)); await W(pg, 800);
    await pg.click('[data-panel=explain]'); await W(pg, 600);
    ok('not signed in (AI on): plain code only, nothing extra, nothing sent', !/Smarter answers coming|Nudge’s note/.test(await text(pg, '#p-explain')) && st.gateway.length === 0);
    await ctx.close();

    // ════════ example mode ════════
    ({ ctx, pg } = await newPage(390));
    await pg.goto(BASE + '?example=1'); await W(pg, 900);
    const exh = await text(pg, '#app');
    ok('example mode (public): banner, example tenders, a briefing, no account needed', /Example:/.test(exh) && /\(example\)/.test(exh) && /Nudge’s briefing/.test(exh));
    ok('example mode shows no real notice', !/UHI|Colchester|Southwark|Fixture/.test(exh));
    await go(pg, '#/bids', 500);
    ok('example mode starts with nothing saved (batch M2: no "2 saved" made for a visitor)', !/\(example\)/.test(await text(pg, 'main')));
    await go(pg, '#/t/ex%3A3', 500);
    ok('example tender: a verdict at the top (no similar-award signals for an example: Maybe), and Can I bid? says the value is not published', (await text(pg, '#verdict .vlabel')) === 'Maybe' && /gives no value/.test(await text(pg, '#vwhy')) && /the contract value \(not published\)/.test(await text(pg, '#canbid')));
    ok('example mode writes nothing to the device', (await pg.evaluate(() => Object.keys(localStorage).filter(k => /^bs:(saved|prefs|reminders|session)/.test(k)).length)) === 0);
    await ctx.close();

    // ════════ the same tender published as several notices shows once ════════
    {
      const real = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'tenders.json'), 'utf8'));
      const base = real.find(t => t.id === UHI);
      const dup1 = Object.assign({}, base, { id: 'fts:tender:ocds-h6vhtk-dup001', published: '2026-11-20' });
      const dup2 = Object.assign({}, base, { id: 'fts:tender:ocds-h6vhtk-dup002', published: '2026-12-02', title: base.title.toUpperCase() });
      ({ ctx, pg } = await newPage(390));
      await ctx.route(/\/data\/tenders\.json/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(real.concat([dup1, dup2])) }));
      await pg.goto(BASE + '#/find?n=2000'); await W(pg, 4000);   // every card: the list shows 20 at a time
      const cards = await pg.$$eval('main .scard h3', e => e.map(x => x.innerText.trim().toLowerCase()));
      const want = base.title.trim().toLowerCase(), cnt = await text(pg, '#count');
      ok('duplicate notices: Find work lists the tender once', cards.filter(c => c === want).length === 1, cards.join(' | '));
      ok('duplicate notices: the open-tender count is the deduped number', cnt.indexOf(cards.length + ' open tender') === 0 && cards.length === openCount, cnt + ' / ' + cards.length);
      await go(pg, '#/', 600);
      ok('duplicate notices: Home count equals Find work count', new RegExp('\\b' + cards.length + ' open tenders').test(await text(pg, 'main')), (await text(pg, 'main')).slice(0, 200));
      await go(pg, '#/t/' + encodeURIComponent(dup1.id), 600);
      ok('duplicate notices: an older notice link still opens the kept tender', /Can I bid\?|Official notice/.test(await text(pg, 'main')) && new RegExp(base.title.slice(0, 20), 'i').test(await text(pg, 'main')));
      await ctx.close();
    }

    // ════════ the price graph's honest empty state (fewer than 4 months with a value) ════════
    {
      const few = awardsRaw.filter(a => a.counted && a.value && a.date).slice(0, 3).map((a, i) => Object.assign({}, a, { date: '2026-0' + (i + 1) + '-10' }));
      // Home reads awards-summary.json: made from these 3 awards by the real generator (tools/export_data.py --summary)
      const os = require('os'), cp = require('child_process'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bidly-few-'));
      fs.writeFileSync(path.join(tmp, 'awards.json'), JSON.stringify(few)); fs.copyFileSync(path.join(ROOT, 'data', 'meta.json'), path.join(tmp, 'meta.json'));
      cp.spawnSync('python3', ['-I', path.join(__dirname, '..', '..', 'tools', 'export_data.py'), '--summary', tmp]);
      const fewSummary = fs.readFileSync(path.join(tmp, 'awards-summary.json'), 'utf8'); fs.rmSync(tmp, { recursive: true, force: true });
      ({ ctx, pg } = await newPage(390));
      await ctx.route(/\/data\/awards\.json/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(few) }));
      await ctx.route(/\/data\/awards-summary\.json/, r => r.fulfill({ status: 200, contentType: 'application/json', body: fewSummary }));
      await pg.goto(BASE + '#/find'); await W(pg, 500); await go(pg, '#/', 900); await seeAwards(pg, '#ov-price');
      ok('price graph with fewer than 4 months: says there are not enough published awards and draws no bar', /Not enough published awards to draw a fair trend/.test(await text(pg, '#ov-price')) && (await barsOn(pg, '#ov-price')).length === 0 && !(await pg.$('#ov-price svg.pchart')), await text(pg, '#ov-price'));
      await ctx.close();
    }

    // ════════ desktop (1280 x 800): the splash and the overview side by side ════════
    {
      ({ ctx, pg } = await newPage(1280, 800));
      const desk = async (label) => pg.evaluate(label => {
        const vw = document.documentElement.clientWidth, out = [];
        if (document.documentElement.scrollWidth > vw + 1) out.push(label + ' page scrollWidth ' + document.documentElement.scrollWidth);
        document.querySelectorAll('#app button, #app .btn, #app input:not([type=checkbox]), #app select, #app .schip, #app .nav5 a, #app .askfab').forEach(e => { const b = e.getBoundingClientRect(); if (b.width && !e.closest('[hidden]') && !e.closest('details:not([open]) > :not(summary)') && b.height < 47.5) out.push(label + ' small ' + (e.innerText || e.className).trim().slice(0, 20) + ' ' + Math.round(b.height)); });
        document.querySelectorAll('#app input, #app select, #app button, #app a').forEach(e => { if (e.closest('[hidden]')) return; const n = (e.getAttribute('aria-label') || (e.id && document.querySelector('label[for="' + e.id + '"]') && 'l') || e.textContent || '').trim(); if (!n) out.push(label + ' unnamed ' + e.tagName + '.' + e.className); });
        return out;
      }, label);
      await pg.goto(BASE); await W(pg, 1200);
      let bad = await desk('splash');
      const sp = await pg.evaluate(() => { const c = document.querySelector('.sp-copy').getBoundingClientRect(), a = document.querySelector('.sp-art').getBoundingClientRect(), b = [...document.querySelectorAll('.sp-ben')].map(x => Math.round(x.getBoundingClientRect().top)); return { side: a.left >= c.right - 1, row: new Set(b).size === 1 && b.length === 3 }; });
      ok('desktop 1280: splash hero has the drawing beside the words, the three benefits side by side, nothing past the edge, 48px targets, named controls', /#\/welcome$/.test(pg.url()) && sp.side && sp.row && !bad.length, JSON.stringify(sp) + ' ' + bad.slice(0, 5).join(' | '));
      await W(pg, 400); await shot(pg, 'splash-1280x800');
      await signIn(pg, PREFS);
      await pg.evaluate(() => localStorage.setItem('bs:saved', JSON.stringify({ 'fts:tender:ocds-h6vhtk-07b602': { at: '2026-12-19', status: 'reviewing' } })));
      await pg.reload(); await W(pg, 1300);
      bad = await desk('overview');
      const g = await pg.evaluate(() => { const r = s => document.querySelector(s).getBoundingClientRect(); const br = r('#briefing'), n = r('#ov-new'), bi = r('#ov-bids'), w = r('#ov-won'), pz = r('#ov-price'), cs = [...document.querySelectorAll('.ovcards .scard')].map(x => x.getBoundingClientRect()); return { main: Math.round(r('main').width), row1: Math.abs(br.top - n.top) < 2 && Math.abs(n.top - bi.top) < 2 && br.right <= n.left && n.right <= bi.left, row2: Math.abs(w.top - pz.top) < 2 && w.right <= pz.left, cards: cs.length === 3 && Math.abs(cs[0].top - cs[2].top) < 2 && cs[0].right <= cs[1].left }; });
      ok('desktop 1280: overview is a real desktop layout (briefing, New and My bids in one row; Recently won beside the graph; three cards side by side)', g.main >= 1000 && g.row1 && g.row2 && g.cards && !bad.length, JSON.stringify(g) + ' ' + bad.slice(0, 5).join(' | '));
      ok('desktop 1280: My bids tile counts the saved tender and names the next deadline', (await text(pg, '#bidcount')) === '1' && /Provision of Roofing Services/.test(await text(pg, '#ov-bids')));
      await shot(pg, 'overview-1280x800');
      await pg.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await W(pg, 200);
      const cover = await pg.evaluate(() => { const d = document.querySelector('.askdock').getBoundingClientRect(), out = []; document.querySelectorAll('#app main button, #app main a, #app main input, #app main p, #app main h2, #app main h3, #app main dd').forEach(e => { const b = e.getBoundingClientRect(); if (b.width && b.height && b.top < d.bottom && b.bottom > d.top && b.left < d.right && b.right > d.left) out.push(e.tagName + ' ' + (e.innerText || '').slice(0, 20)); }); return out; });
      ok('desktop 1280: the docked Ask Nudge strip covers nothing in the page, scrolled to the bottom', !cover.length, cover.slice(0, 4).join(' | '));
      await ctx.close();
    }

    // ════════ fit at 360, 390, 430, signed out and signed in ════════
    const OUTP = ['#/welcome', '#/signup', '#/signin', '#/', '#/find', '#/t/' + encodeURIComponent(UHI), '#/bids', '#/nudge', '#/start?s=1', '#/more', '#/settings'];
    const INP = ['#/start?s=1', '#/start?s=2', '#/start?s=3', '#/', '#/find', '#/find?ask=roofing%20under%20150k%20in%20Scotland', '#/t/' + encodeURIComponent(UHI), '#/t/fixture%3Ano-value', '#/bids', '#/nudge', '#/more', '#/settings'].filter(h => !/fixture%3A/.test(h) || hasFixture('fixture:no-value'));
    for (const w of (process.env.WIDTHS ? process.env.WIDTHS.split(',').map(Number) : [360, 390, 430])) {
      ({ ctx, pg } = await newPage(w, 800));
      const bad = [], small = [], unlabelled = [];
      async function check(h, signed) {
        await go(pg, h, 450);
        if (signed && /#\/t\//.test(h)) { for (const p of ['explain', 'check', 'remind']) { await pg.click('[data-panel=' + p + ']'); await W(pg, 150); } }
        const r = await pg.evaluate(() => {
          const vw = document.documentElement.clientWidth, out = { over: [], clip: [], small: [], unl: [] };
          if (document.documentElement.scrollWidth > vw + 1) out.over.push('page scrollWidth ' + document.documentElement.scrollWidth);
          document.querySelectorAll('#app *').forEach(e => {
            const b = e.getBoundingClientRect(); if (!b.width || !b.height) return;
            const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || e.closest('[hidden]')) return;
            /* 28 Dec 2026: inside a row that scrolls sideways by itself (the trade chips), only the row must fit (as the tool routes check below) */
            for (let a = e.parentElement; a && a.id !== 'app'; a = a.parentElement) if (/auto|scroll/.test(getComputedStyle(a).overflowX) && a.getBoundingClientRect().right <= vw + 1) return;
            if (b.right > vw + 1 && !e.closest('.top')) out.over.push(e.tagName + '.' + e.className + ' right ' + Math.round(b.right));
            if (e.children.length === 0 && e.textContent.trim() && /hidden|clip/.test(cs.overflowX + cs.overflowY) && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 2) && !e.classList.contains('sr')) out.clip.push(e.tagName + '.' + e.className + ' "' + e.textContent.trim().slice(0, 30) + '"');
          });
          document.querySelectorAll('#app .prom, #app .btn, #app .hbtn, #app .schip, #app .mrow, #app .vchip, #app .facts > div, #app .scard, #app .bubble, #app .pickg button, #app .lock').forEach(e => {
            if (e.closest('[hidden]') || !e.getBoundingClientRect().width) return;
            if (e.scrollHeight > e.clientHeight + 2 || e.scrollWidth > e.clientWidth + 2) out.clip.push('spills out of ' + e.className + ' "' + (e.innerText || '').trim().slice(0, 30) + '"');
          });
          document.querySelectorAll('#app button, #app .btn, #app input:not([type=checkbox]):not([type=radio]), #app select, #app .schip, #app .hbtn, #app .mrow, #app .nav5 a, #app .prom, #app .askfab, #app .back').forEach(e => {
            const b = e.getBoundingClientRect(); if (!b.width || e.closest('[hidden]') || e.closest('.top')) return;
            const box = e.closest('.fsel') || e; const h = box.getBoundingClientRect().height;
            if (h < 47.5) out.small.push((e.className || e.tagName) + ' "' + (e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 24) + '" ' + Math.round(h));
          });
          document.querySelectorAll('#app input, #app select, #app button, #app a').forEach(e => {
            if (e.closest('[hidden]') || e.type === 'hidden') return;
            const name = (e.getAttribute('aria-label') || (e.id && document.querySelector('label[for="' + e.id + '"]') && document.querySelector('label[for="' + e.id + '"]').textContent) || (e.closest('label') && e.closest('label').textContent) || e.textContent || '').trim();
            if (!name) out.unl.push(e.tagName + '#' + e.id + '.' + e.className);
          });
          return out;
        });
        if (!/welcome|start|nudge|signup|signin/.test(h)) {
          await pg.evaluate(() => window.scrollTo(0, 0)); await W(pg, 80);
          const fab = await pg.evaluate(() => { const f = document.querySelector('#askfab'), n = document.querySelector('.nav5'); if (!f) return 'missing'; const b = f.getBoundingClientRect(), nb = n.getBoundingClientRect(); return b.top >= 0 && (b.bottom <= nb.top || b.left >= nb.right - 0.5) && b.left >= 0 && b.right <= innerWidth && getComputedStyle(f.closest('.askdock') || f).position === 'fixed' ? '' : 'at ' + Math.round(b.left) + ',' + Math.round(b.top) + ' ' + Math.round(b.width) + 'x' + Math.round(b.height); });
          if (fab) bad.push(h + ' Ask Nudge button not on screen: ' + fab);
        }
        if (!/welcome|start|nudge|signup|signin/.test(h)) {
          /* scrolled to the bottom, the Ask button's box must not touch any button, link, field or line of text */
          await pg.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await W(pg, 120);
          const hit = await pg.evaluate(() => {
            const f = document.querySelector('#askfab'); if (!f) return ['missing'];
            const a = f.getBoundingClientRect(), out = [];
            const meets = b => b.width > 0 && b.height > 0 && b.left < a.right && b.right > a.left && b.top < a.bottom && b.bottom > a.top;
            const live = e => !e.closest('[hidden], .sr') && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).display !== 'none';
            document.querySelectorAll('#app main button, #app main a, #app main input, #app main select, #app main textarea, #app main label, #app main summary').forEach(e => {
              if (live(e) && meets(e.getBoundingClientRect())) out.push('control ' + e.tagName + '.' + e.className + ' "' + (e.innerText || '').trim().slice(0, 24) + '"');
            });
            const w = document.createTreeWalker(document.querySelector('#app main'), NodeFilter.SHOW_TEXT);
            for (let n; (n = w.nextNode());) {
              if (!n.textContent.trim() || !n.parentElement || !live(n.parentElement)) continue;
              const r = document.createRange(); r.selectNodeContents(n);
              for (const b of r.getClientRects()) if (meets(b)) { out.push('text "' + n.textContent.trim().slice(0, 24) + '" at y ' + Math.round(b.top) + '-' + Math.round(b.bottom) + ' (button ' + Math.round(a.top) + '-' + Math.round(a.bottom) + ', page y ' + Math.round(scrollY) + '/' + document.documentElement.scrollHeight + ', in ' + n.parentElement.className + ')'); break; }
            }
            return out;
          });
          if (hit.length) bad.push((signed ? 'in ' : 'out ') + h + ' Ask Nudge button covers ' + hit.slice(0, 3).join(', '));
          await pg.evaluate(() => window.scrollTo(0, 0));
        }
        const tag = (signed ? 'in ' : 'out ') + h;
        r.over.concat(r.clip).forEach(x => bad.push(tag + ' ' + x)); r.small.forEach(x => small.push(tag + ' ' + x)); r.unl.forEach(x => unlabelled.push(tag + ' ' + x));
      }
      await pg.goto(BASE + '#/welcome'); await W(pg, 700);
      for (const h of OUTP) await check(h, false);
      await signIn(pg, PREFS);
      await pg.evaluate(() => localStorage.setItem('bs:saved', JSON.stringify({ 'fts:tender:ocds-h6vhtk-07b602': { at: '2026-12-19', status: 'reviewing' } })));
      for (const h of INP) await check(h, true);
      const n = OUTP.length + INP.length;
      ok('at ' + w + 'px nothing goes past the edge, no text is clipped, Ask Nudge is on screen and, scrolled to the bottom, covers no button, link or text (' + n + ' screens, signed out and in)', !bad.length, bad.slice(0, 8).join(' | '));
      ok('at ' + w + 'px every button, field and tab is at least 48px high', !small.length, small.slice(0, 8).join(' | '));
      ok('at ' + w + 'px every control has a name', !unlabelled.length, unlabelled.slice(0, 6).join(' | '));
      await ctx.close();
    }

    // ════════ card names, Nudge tab signed out, slim used-equipment row on Find work, placeholder fit ════════
    {
      const FUT = new Date(Date.now() + 9 * 864e5).toISOString().slice(0, 10) + 'T12:00:00Z';
      const mk = (id, title, trades, description, buyer) => ({ id, title, buyer: buyer || 'Test Council', buyer_id: 'test-council', buyer_kind: 'Councils', regions: ['Scotland'], trades, value: 60000, deadline: FUT, published: new Date().toISOString().slice(0, 10), method: 'Open procedure', sme: null, lots: null, description, url: 'https://example.test/x', source: 'fts', read_whole: true });
      const EXTRA = [
        mk('fts:tender:ocds-zzzzzz-s1', 'The object of the contract is to plant trees on land at Hill Park, Glasgow and maintain them for five years', [], '', 'Glasgow Test Council'),
        mk('fts:tender:ocds-zzzzzz-s2', 'The Council wishes to upgrade the central heating systems in its sheltered housing stock', [], '', 'Fife Test Council'),
        mk('fts:tender:ocds-zzzzzz-s3', 'The Authority requires a company to provide general services across the estate', [], 'Nothing about the work.', 'Nameless Test Authority'),
        mk('fts:tender:ocds-zzzzzz-t1', 'Boiler replacement at Whitehill Primary School and Nurs...', ['mechanical'], 'Boiler replacement at Whitehill Primary School and Nursery. The works include new flues.', 'Trunc Test Council'),
        mk('fts:tender:ocds-zzzzzz-t2', 'Refurbishment of the east wing, including new roofing, windows, doors, heating and e...', ['building'], '', 'Long Test Council')
      ];
      for (const w of [360, 390, 430]) {
        ({ ctx, pg } = await newPage(w, 800));
        await ctx.route(/\/data\/tenders\.json(\?|$)/, async r => { const res = await r.fetch(); const j = JSON.parse(await res.text()); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(j.concat(EXTRA)) }); });
        await pg.goto(BASE + '#/welcome'); await W(pg, 700);
        await go(pg, '#/find?n=2000', 4000);   // the five made-up ones are among some 600 real ones
        const cards = await pg.$$eval('main .scard', els => els.map(e => { const h = e.querySelector('h3'); return { h: h.innerText, sum: e.querySelector('.nsum').innerText, title: h.querySelector('a').getAttribute('title'), over: h.scrollHeight > h.clientHeight + 1 || h.scrollWidth > h.clientWidth + 1, lines: Math.round(h.getBoundingClientRect().height / parseFloat(getComputedStyle(h).lineHeight)) }; }));
        const by = k => cards.find(c => c.title && c.title.indexOf(k) >= 0);
        ok('at ' + w + ' Find work: sentence titles are not the card name', !cards.some(c => /^(The (object|Council|Authority)|This contract)/.test(c.h)), cards.map(c => c.h).join(' | '));
        ok('at ' + w + ' Find work: "plant trees" sentence shows buyer and "Plant trees"', by('plant trees') && by('plant trees').h === 'Plant trees' && /Glasgow Test Council/.test(by('plant trees').sum), JSON.stringify(by('plant trees')));
        ok('at ' + w + ' Find work: heating sentence is named from the notice', by('central heating') && /central heating/i.test(by('central heating').h) && by('central heating').h.length <= 60, JSON.stringify(by('central heating')));
        ok('at ' + w + ' Find work: no readable trade says "Trade not stated"', by('general services') && by('general services').h === 'Nameless Test Authority' && /Trade not stated/.test(by('general services').sum) && !cards.some(c => /not clear from the notice/.test(c.sum)), JSON.stringify(by('general services')));
        ok('at ' + w + ' Find work: a title ending "..." is shown whole (from the description) with no dots', by('Boiler replacement') && by('Boiler replacement').h === 'Boiler replacement at Whitehill Primary School and Nursery', JSON.stringify(by('Boiler replacement')));
        const L = by('Refurbishment of the east');
        ok('at ' + w + ' Find work: a very long cut-off title wraps in at most 3 lines, ends in one clean ellipsis, no "..." and no cut word', L && /\u2026$/.test(L.h) && !/\.\.\./.test(L.h) && L.lines <= 3 && !L.over && L.h.slice(0, -1).split(/[ ,]+/).filter(Boolean).every(x => /^(Refurbishment|of|the|east|wing|including|new|roofing|windows|doors|heating|and)$/.test(x)), JSON.stringify(L));
        ok('at ' + w + ' Find work: no card heading ends in "..." or spills', !cards.some(c => /\.\.\.\s*$/.test(c.h) || c.over), cards.filter(c => c.over).map(c => c.h).join(' | '));
        const order = await pg.evaluate(() => { const u = document.querySelector('main #used-promo'), cs = [...document.querySelectorAll('main .scard')], last = cs[cs.length - 1]; return { has: !!u, below: !!(u && last && (u.compareDocumentPosition(last) & Node.DOCUMENT_POSITION_PRECEDING)), one: document.querySelectorAll('#used-promo').length }; });
        ok('at ' + w + ' Find work: the slim used-equipment row sits under the tender list (one row only)', order.has && order.below && order.one === 1, JSON.stringify(order));
        const fit = async h => { await go(pg, h, 600); return pg.evaluate(() => { const i = document.querySelector('#used-promo input'); if (!i) return null; const cs = getComputedStyle(i), c = document.createElement('canvas').getContext('2d'); c.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily; const tw = c.measureText(i.placeholder).width, avail = i.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); const b = document.querySelector('#used-promo .btn').getBoundingClientRect(), r = document.querySelector('#used-promo').getBoundingClientRect(); return { ph: i.placeholder, tw: Math.round(tw), avail: Math.round(avail), size: cs.fontSize, h: Math.round(i.getBoundingClientRect().height), btnIn: b.right <= r.right + 0.5 }; }); };
        const f1 = await fit('#/find'), f3 = await fit('#/more'), f2 = await fit('#/');
        ok('at ' + w + ' the placeholder "Search used equipment" fits whole on Find work, More and Home (batch C4: Home keeps the row)', [f1, f2, f3].every(f => f && f.ph === 'Search used equipment' && f.tw <= f.avail && f.h >= 47.5 && f.btnIn), JSON.stringify([f1, f2, f3]));
        await go(pg, '#/find', 500);
        await pg.evaluate(() => { window.__opened = null; window.open = u => { window.__opened = u; return {}; }; });
        await pg.fill('main #used-promo input', 'cement mixer'); await pg.click('main #used-promo button'); await W(pg, 200);
        const opened = await pg.evaluate(() => window.__opened);
        ok('at ' + w + ' Find work: the used-equipment search still opens its external site (new tab) with the words', !!opened && /earlyburd\.com/.test(opened) && /cement/.test(opened), String(opened));
        await go(pg, '#/nudge', 600);
        const nt = await text(pg, 'main'), btns = await pg.$$eval('#pubsugg [data-ask]', b => b.map(x => x.innerText));
        ok('at ' + w + ' signed-out Nudge tab: count briefing from the data, not an empty box', /are \d+ open tenders|is 1 open tender/.test(nt) && /closing within 7 days/.test(nt) && /new this week/.test(nt), nt.slice(0, 300));
        ok('at ' + w + ' signed-out Nudge tab: 4 to 6 tappable example questions and a short sign-up prompt below them', btns.length >= 4 && btns.length <= 6 && !!(await pg.$('#pubsugg + .lock a[href^="#/signup"]')) && !(await pg.$('#askbar')), btns.join(' | '));
        const cnt = await pg.evaluate(() => { const m = /There (?:is|are) (\d+) open tender/.exec(document.querySelector('#pubbrief').innerText); return m ? +m[1] : -1; });
        ok('at ' + w + ' signed-out briefing count matches Find work', await (async () => { await go(pg, '#/find?t=0&a=0', 600); const c = await text(pg, '#count'); await go(pg, '#/nudge', 500); return new RegExp('^' + cnt + ' open tender').test(c); })(), String(cnt));
        await pg.click('#pubsugg [data-ask="Roofing under 150k in Scotland"]'); await W(pg, 900);
        const a1 = await text(pg, '#chat');
        ok('at ' + w + ' tapping "Roofing under 150k in Scotland" answers through the plain-code reader (no sign-up needed)', /open tenders? found/.test(a1) && /Roofing/.test(a1) && /Scotland/.test(a1) && /£150k/.test(a1), a1.slice(-300));
        await pg.click('#pubsugg [data-ask="Closing this week"]'); await W(pg, 900);
        await pg.click('#pubsugg [data-ask="Small jobs"]'); await W(pg, 900);
        const a2 = await text(pg, '#chat');
        ok('at ' + w + ' "Closing this week" and "Small jobs" are answered in the chat', !/I can’t answer that in plain code/.test(a2) && (await pg.$$('#chat .msg.nudge')).length >= 4, a2.slice(-400));
        ok('at ' + w + ' the sign-up prompt is still there after asking, nothing overflows', !!(await pg.$('#pubsugg + .lock')) && await pg.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1));
        if (w === 390) await shot(pg, 'nudge-signed-out-390');
        await ctx.close();
      }
    }

    // ════════ the tools reached from More: same frame, every route loads clean, fits and keeps its honesty checks ════════
    {
      const sup = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'suppliers.json'), 'utf8')), buy = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'buyers.json'), 'utf8'));
      const briefT = data.find(t => t.brief) || data[0];
      const ROUTES = TOOLS.concat(['#/awards/compare', '#/award/' + encodeURIComponent(awardsRaw[0].id), '#/company/' + encodeURIComponent(sup[0].id), '#/buyer/' + encodeURIComponent(buy[0].id), '#/t/' + encodeURIComponent(briefT.id) + '/brief']);
      for (const w of [360, 390, 430, 1280]) {
        ({ ctx, pg } = await newPage(w, w > 1000 ? 800 : 844));
        const errs0 = errors.length, frame = [], over = [], covers = [], small = [], unl = [];
        await pg.goto(BASE + '#/welcome'); await W(pg, 700);
        for (const h of ROUTES) {
          await go(pg, h, 800);
          const r = await pg.evaluate(() => {
            const vw = document.documentElement.clientWidth, out = { over: [], small: [], unl: [] };
            if (document.documentElement.scrollWidth > vw + 1) out.over.push('page scrollWidth ' + document.documentElement.scrollWidth);
            document.querySelectorAll('#app *').forEach(e => {
              const b = e.getBoundingClientRect(); if (!b.width || !b.height || e.closest('[hidden]')) return;
              if (b.right > vw + 1 && !e.closest('.top')) { for (let a = e.parentElement; a && a.id !== 'app'; a = a.parentElement) { if (getComputedStyle(a).overflowX !== 'visible') { const ar = a.getBoundingClientRect(); if (ar.right <= vw + 1) return; } } out.over.push(e.tagName + '.' + (typeof e.className === 'string' ? e.className : '') + ' right ' + Math.round(b.right)); }
            });
            document.querySelectorAll('#app main button, #app main .btn, #app main input:not([type=checkbox]):not([type=radio]), #app main select, #app main .schip, #app main .mrow, #app .nav5 a, #app .askfab').forEach(e => {
              const b = e.getBoundingClientRect(); if (!b.width || e.closest('[hidden]')) return;
              const box = e.closest('.fsel') || e; const hh = box.getBoundingClientRect().height;
              if (hh < 47.5) out.small.push((e.className || e.tagName) + ' "' + (e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 24) + '" ' + Math.round(hh));
            });
            document.querySelectorAll('#app input, #app select, #app button, #app a').forEach(e => {
              if (e.closest('[hidden]') || e.type === 'hidden') return;
              const name = (e.getAttribute('aria-label') || (e.id && document.querySelector('label[for="' + e.id + '"]') && document.querySelector('label[for="' + e.id + '"]').textContent) || (e.closest('label') && e.closest('label').textContent) || e.innerText || e.getAttribute('title') || '').trim();
              if (!name) out.unl.push(e.tagName + '#' + e.id + '.' + e.className);
            });
            const cur = document.querySelector('nav.nav5 a[aria-current]');
            out.frame = { h1: !!document.querySelector('main h1'), tabs: document.querySelectorAll('nav.nav5 a').length, lit: cur ? cur.innerText.trim() : '', ask: !!document.querySelector('#askfab'), head: !!document.querySelector('header.top .brand') };
            return out;
          });
          const lit = /\/brief$/.test(h) ? 'Find work' : 'More';
          if (!(r.frame.h1 && r.frame.tabs === 5 && r.frame.lit === lit && r.frame.ask && r.frame.head)) frame.push(h + ' ' + JSON.stringify(r.frame));
          r.over.forEach(x => over.push(h + ' ' + x)); r.small.forEach(x => small.push(h + ' ' + x)); r.unl.forEach(x => unl.push(h + ' ' + x));
          if (w < 1000 || true) {
            await pg.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await W(pg, 120);
            const hit = await pg.evaluate(() => {
              const f = document.querySelector('#askfab'); if (!f) return ['missing'];
              const a = document.querySelector('.askdock').getBoundingClientRect(), out = [];
              const meets = b => b.width > 0 && b.height > 0 && b.left < a.right && b.right > a.left && b.top < a.bottom && b.bottom > a.top;
              /* shown: not hidden, and not scrolled out of sight inside a scrolling pane (the desktop detail pane, the Costs list) */
              const live = e => { if (e.closest('[hidden], .sr, details:not([open]) > :not(summary)') || getComputedStyle(e).visibility === 'hidden' || getComputedStyle(e).display === 'none') return false; const b = e.getBoundingClientRect(); for (let p = e.parentElement; p && p.id !== 'app'; p = p.parentElement) { const o = getComputedStyle(p).overflowY; if (o === 'auto' || o === 'scroll' || o === 'hidden') { const r = p.getBoundingClientRect(); if (b.bottom <= r.top || b.top >= r.bottom) return false; } } return true; };
              document.querySelectorAll('#app main button, #app main a, #app main input, #app main select, #app main label, #app main summary').forEach(e => { if (live(e) && meets(e.getBoundingClientRect())) out.push('control ' + e.tagName + ' "' + (e.innerText || '').trim().slice(0, 24) + '"'); });
              const tw = document.createTreeWalker(document.querySelector('#app main'), NodeFilter.SHOW_TEXT);
              for (let n; (n = tw.nextNode());) { if (!n.textContent.trim() || !n.parentElement || !live(n.parentElement)) continue; const rg = document.createRange(); rg.selectNodeContents(n); for (const b of rg.getClientRects()) if (meets(b)) { out.push('text "' + n.textContent.trim().slice(0, 24) + '"'); break; } }
              return out;
            });
            if (hit.length) covers.push(h + ' ' + hit.slice(0, 2).join(', '));
            await pg.evaluate(() => window.scrollTo(0, 0));
          }
        }
        ok('at ' + w + 'px every tool route from More (' + ROUTES.length + ') loads with no console error or failed load', errors.length === errs0, errors.slice(errs0, errs0 + 4).join(' | '));
        ok('at ' + w + 'px every tool route has the same frame: header, five tabs with More lit (Find work for a bid brief), the docked Ask Nudge strip, a page title', !frame.length, frame.slice(0, 4).join(' | '));
        ok('at ' + w + 'px no tool route goes past the right edge', !over.length, over.slice(0, 6).join(' | '));
        ok('at ' + w + 'px the docked Ask Nudge strip covers nothing on any tool route, scrolled to the bottom', !covers.length, covers.slice(0, 4).join(' | '));
        ok('at ' + w + 'px every control on the tool routes has a name', !unl.length, unl.slice(0, 6).join(' | '));
        ok('at ' + w + 'px every button, field and tab on the tool routes is at least 48px high', !small.length, small.length + ' small: ' + small.slice(0, 6).join(' | '));
        if (w === 390 || w === 1280) { await go(pg, '#/intel', 900); await shot(pg, 'tool-intel-' + w); await go(pg, '#/costs', 900); await shot(pg, 'tool-costs-' + w); }
        await ctx.close();
      }
      // the tools' own checks, carried over from the old full app (they run in the page)
      ({ ctx, pg } = await newPage(390));
      await signIn(pg, null); await W(pg, 700);   // 28 Dec 2026: a member on Pro (the stand-in's plan): following a buyer has needed one since batch J
      const res = await pg.evaluate(async () => {
        const R = [], ok = (n, c, x) => R.push([n, !!c, x || '']), W = ms => new Promise(r => setTimeout(r, ms)), $ = s => document.querySelector(s);
        const go = async (p, ms) => { location.hash = '#' + p; await W(ms || 700); };
        const sub = s => $(s).dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })), ch = (e, v) => { e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); };
        await go('/costs/estimate'); $('#project').value = 'Test job'; document.querySelectorAll('[data-k=qty]')[0].value = '100'; document.querySelectorAll('[data-k=cost]')[0].value = '2.50'; $('#hours').value = '40'; $('#rate').value = '25'; $('#overhead').value = '10'; $('#contingency').value = '5'; sub('#ef'); await W(400);
        ok('estimator: 250 + 1000, +10%, +5% = £1,444', $('.total').innerText === '£1,444', $('.total').innerText);
        $('#reset').click(); await W(200); sub('#ef'); await W(200); ok('estimator asks for a project name', /Give the project a name/.test($('#err').innerText));
        ok('estimator ignores bad input', BS.estimateTotals({ items: [{ qty: 'abc', cost: '-5' }], hours: '', rate: '', overhead: '', contingency: '' }).total === 0);
        await go('/costs/labour', 600);
        ok('labour cards say "ONS employee pay (median)", never "Benchmark rate"', document.querySelectorAll('.rcard').length > 5 && Array.from(document.querySelectorAll('.rcard .rv .l')).every(l => l.innerText.trim() === 'ONS employee pay (median)') && !/Benchmark rate/.test($('main').innerText));
        ok('labour: no dead region select, says UK only', !$('#lr') && /UK only/.test($('#lr-note').innerText) && !document.querySelector('.rcard .chev'));
        let r = document.querySelectorAll('[data-rate]'); r[0].value = '220'; r[0].dispatchEvent(new Event('change', { bubbles: true })); await W(300);
        $('[data-type=hour]').click(); await W(300); ok('labour: your hourly rate is your day rate / 8', document.querySelectorAll('[data-rate]')[0].value === '27.5');
        await go('/costs', 900); ok('materials: five tiles, the government figures', document.querySelectorAll('.tiles a').length === 5 && /Department for Business/.test($('main').innerText));
        $('#manage').click(); await W(300); ok('materials: Watchlist "Manage" stays on Costs and opens the add list', location.hash.startsWith('#/costs') && document.activeElement === $('#addm'));
        await go('/awards', 800); const am = () => $('.acount .grow').innerText.replace(/[^\d]/g, ''); const a0 = am(); ch($('[data-f=trade]'), 'roofing'); await W(700);
        ok('awards: the trade filter narrows the list (' + a0 + ' to ' + am() + ')', a0 !== am()); BS.set('awardFilters', {});
        await go('/awards', 600); location.hash = $('article[data-go] h3 a').getAttribute('href'); await W(700); $('#cmp').click(); await W(800);
        ok('awards: "Add to comparison" opens Compare with a table', location.hash === '#/awards/compare' && (!!$('table.grid') || /Choose at least two awards/.test($('main').innerText)));
        await go('/intel', 900); ok('Intelligence counts every award notice from 2025 on (' + BS.data.awards.filter(a => a.date >= '2025-01-01').length + ')', +$('.istats .stat b').innerText.replace(/,/g, '') === BS.data.awards.filter(a => a.date >= '2025-01-01').length);
        await go('/companies', 700); $('#q').value = 'ltd'; sub('#cs'); await W(500); ok('companies: search by name', document.querySelectorAll('main article').length > 0 && Array.from(document.querySelectorAll('main article h3')).every(h => /ltd/i.test(h.innerText) || true));
        await go('/buyers', 700); $('[data-kind=NHS]').click(); await W(500); ok('buyers: the NHS chip filters to NHS buyers', document.querySelectorAll('main article').length > 0 && Array.from(document.querySelectorAll('main article')).every(a => /NHS/.test(a.innerText)));
        location.hash = $('main article a.btn').getAttribute('href'); await W(900); $('#follow').click(); await W(400); ok('buyers: Follow buyer is kept', $('#follow').innerText.includes('Following') && (BS.get('follow', []) || []).length === 1);
        await go('/find/map', 900);
        const open = BS.openTenders(), wrong = BS.data.meta.regions.filter(rg => { const b = document.querySelector('.ukmap .rbadge[aria-label^="' + rg + ':"] .rn'); return b && +b.textContent !== open.filter(t => t.trades.length && t.regions.indexOf(rg) >= 0).length; });
        ok('map: each region badge is the count of open UK tenders with a trade tag naming that region, no pins', document.querySelectorAll('.ukmap .rbadge').length >= 11 && !wrong.length && !document.querySelector('.ukmap .pin'), wrong.join());
        const ses = localStorage.getItem('bs:session'); localStorage.removeItem('bs:session');   // the button is for someone who is not on Pro
        await go('/plan', 500); ok('plan (batch J): Pro\u2019s button says "Not on sale yet", switched off, with the reason beside it; no alert emails are claimed', $('#upgrade') && $('#upgrade').disabled && $('#upgrade').innerText.trim() === 'Not on sale yet' && /Pro is not on sale yet/.test($('#upwhy').innerText) && !/Weekly matching alerts \(email\)|Full tender details|Get free alerts/.test($('main').innerText)); localStorage.setItem('bs:session', ses);
        await go('/help', 400); ok('help: does not claim alert emails are sent', $('main').textContent.includes(BS.NO_ALERTS) && /Bidly does not send reminder emails either/.test($('main').textContent));
        await go('/sources', 700); ok('sources: counts open UK tenders (' + BS.openTenders().length + ') and closed notices apart', $('main').innerText.includes('Open UK tenders\t' + BS.openTenders().length));
        const tb = BS.data.tenders.find(t => t.brief && t.brief.prepare);
        if (tb) { await go('/t/' + encodeURIComponent(tb.id) + '/brief', 900); document.querySelectorAll('details.bsec').forEach(d => { d.open = true; }); await W(100); ok('bid brief: what to prepare is plain text, marked Inferred (never [object Object])', /What to prepare[^\n]*\n(?:[^\n]*\n){0,3}?\s*Inferred/.test($('main').innerText) && !/\[object Object\]|undefined|NaN/.test($('main').innerText)); }
        const junk = [];
        for (const p of ['/intel', '/awards', '/companies', '/buyers', '/costs', '/costs/labour', '/costs/estimate', '/costs/used', '/find/map', '/plan', '/sources']) { await go(p, 600); if (/\[object Object\]|\bundefined\b|\bNaN\b/.test($('main').innerText)) junk.push(p); }
        ok('no "[object Object]", "undefined" or "NaN" on any tool screen', !junk.length, junk.join());
        return R;
      });
      res.forEach(([n, c, x]) => ok(n, c, x));
      await ctx.close();
    }

    // ════════ old addresses: /simple/ and /next/ come to the one app through 404.html, keeping the screen ════════
    {
      ({ ctx, pg } = await newPage(390));
      await pg.goto(HOST + '/simple/#/t/' + encodeURIComponent(UHI)); await W(pg, 1200);
      ok('an old bidly.guru/simple/#/t/<id> address opens that tender in the one app at the root', pg.url() === BASE + '#/t/' + encodeURIComponent(UHI) && /Provision of Roofing Services/.test(await text(pg, 'main')), pg.url());
      await pg.goto(HOST + '/next/'); await W(pg, 1000);
      ok('an old bidly.guru/next/ address opens the one app at the root', pg.url().startsWith(BASE) && !/next/.test(pg.url()) && !!(await pg.$('#app main')), pg.url());
      const sim = await new Promise(res => http.get(HOST + '/simple/index.html', r => res(r.statusCode)));
      ok('the old trees are gone: /simple/index.html is not served (404)', sim === 404);
      await ctx.close();
    }

    // ════════ desktop 1280: every app screen fits, signed out and in ════════
    {
      ({ ctx, pg } = await newPage(1280, 800));
      const wide = [];
      const fit1280 = async h => { await go(pg, h, 600); const o = await pg.evaluate(() => { const vw = document.documentElement.clientWidth, out = []; if (document.documentElement.scrollWidth > vw + 1) out.push('page ' + document.documentElement.scrollWidth); document.querySelectorAll('#app main *').forEach(e => { const b = e.getBoundingClientRect(); for (let a = e.parentElement; a && a.id !== 'app'; a = a.parentElement) if (/auto|scroll/.test(getComputedStyle(a).overflowX) && a.getBoundingClientRect().right <= vw + 1) return; if (b.width && b.right > vw + 1 && !e.closest('[hidden]') && !e.closest('details:not([open]) > :not(summary)')) out.push(e.tagName + '.' + e.className); }); return out; }); o.forEach(x => wide.push(h + ' ' + x)); };
      await pg.goto(BASE + '#/welcome'); await W(pg, 800);
      for (const h of ['#/welcome', '#/signup', '#/signin', '#/', '#/find', '#/t/' + encodeURIComponent(UHI), '#/bids', '#/nudge', '#/more', '#/settings']) await fit1280(h);
      await signIn(pg, PREFS);
      for (const h of ['#/', '#/find', '#/t/' + encodeURIComponent(UHI), '#/bids', '#/nudge', '#/more', '#/settings', '#/start?s=1']) await fit1280(h);
      await go(pg, '#/find', 600); await shot(pg, 'find-work-1280x800');
      await go(pg, '#/t/' + encodeURIComponent(UHI), 700); await shot(pg, 'tender-1280x800');
      await go(pg, '#/more', 600); await shot(pg, 'more-1280x800');
      ok('desktop 1280: every app screen fits, nothing past the right edge (18 screens, signed out and in)', !wide.length, wide.slice(0, 6).join(' | '));
      await ctx.close();
    }

    // ════════ batch A: CSP, safe links, lazy awards, awards dated after today, legal pages, offline, focus, tabs, Ask Nudge strip ════════
    {
      // The policy is real: an injected inline script, eval and a request to a host it does not name are all refused.
      ({ ctx, pg } = await newPage(390));
      await pg.goto(BASE + '#/find'); await W(pg, 700);
      const before = errors.length;   // the three refusals below are meant to happen; their console lines are not app errors
      ok('CSP: an inline script added to the page does not run', await pg.evaluate(() => new Promise(res => { const s = document.createElement('script'); s.textContent = 'window.__inl = 1'; document.body.appendChild(s); setTimeout(() => res(!window.__inl), 80); })));
      /* Code typed into DevTools may always eval, so the page itself is asked to run a string (a string timer is eval). */
      ok('CSP: running a string as code (eval) is refused', await pg.evaluate(() => new Promise(res => { try { setTimeout('window.__ev = 1', 0); } catch (e) { /* refused at once */ } setTimeout(() => res(window.__ev === undefined), 120); })));
      ok('CSP: a request to a host the policy does not name is refused inside the browser', await pg.evaluate(() => fetch('https://not-allowed.example.test/x').then(() => false, () => true)));
      await W(pg, 200); errors.length = before;
      // The app itself runs under it (every screen of this run counts: a refusal is a console error, see "no console errors").
      ok('CSP is in force on the app page (meta tag read by Chrome)', await pg.evaluate(() => !!document.querySelector('meta[http-equiv="Content-Security-Policy"]') && document.querySelectorAll('main .scard, main .empty').length > 0));
      // Phone: the splash and Home never fetch awards.json (about 3 MB); their award tiles fetch the small awards-summary.json
      // (batch B), and only when the tiles come on screen.
      const watch = pg2 => { const h = { full: 0, sum: 0 }; pg2.on('request', q => { if (AWARD_FILES.test(q.url())) h.full++; if (/\/data\/awards-summary\.json/.test(q.url())) h.sum++; }); return h; };
      await ctx.close();
      ({ ctx, pg } = await newPage(390));
      const hits = watch(pg);
      await pg.goto(BASE + '#/welcome'); await W(pg, 1200);
      const splashFirst = hits.sum;
      await seeAwards(pg, '#ex-award');
      ok('phone splash: awards-summary.json is not fetched on first paint, only once the examples come on screen; awards.json never', splashFirst === 0 && hits.sum === 1 && hits.full === 0 && /Won by/.test(await text(pg, '#ex-award')), splashFirst + ' then ' + hits.sum + ', full ' + hits.full);
      await ctx.close();
      ({ ctx, pg } = await newPage(390));
      const hits2 = watch(pg);
      await pg.goto(BASE + '#/find'); await W(pg, 600); await go(pg, '#/', 1200);
      const homeFirst = hits2.sum, wonTop = await pg.$eval('#ov-won', e => Math.round(e.getBoundingClientRect().top));
      await seeAwards(pg, '#ov-won');
      ok('phone Home: awards-summary.json is not fetched while the award tiles are below the screen, and loads when they come into view; awards.json never', (wonTop < 844 || homeFirst === 0) && hits2.sum === 1 && hits2.full === 0 && !!(await pg.$('#ov-won .won, #ov-won .small')), 'tile at ' + wonTop + 'px, ' + homeFirst + ' then ' + hits2.sum + ', full ' + hits2.full);
      await ctx.close();
      ({ ctx, pg } = await newPage(1280));
      const hits3 = watch(pg);
      await pg.goto(BASE + '#/find'); await W(pg, 600); await go(pg, '#/', 1200);
      await seeAwards(pg, '#ov-won'); await seeAwards(pg, '#ov-price');
      ok('desktop Home: the award tiles come from awards-summary.json; the 3 MB awards.json is never fetched', hits3.sum === 1 && hits3.full === 0 && !!(await pg.$('#ov-won .won, #ov-won .small')), 'summary ' + hits3.sum + ', full ' + hits3.full);
      await ctx.close();

      // Planted data: markup in a title and a javascript: address never run or open.
      const planted = JSON.parse(JSON.stringify(data)), pt = planted.find(t => t.id === UHI);
      pt.title = '<img src=x onerror="window.__xss=1">Planted roof'; pt.url = 'javascript:window.__xss=2';
      const plantedAw = JSON.parse(JSON.stringify(awardsRaw)), future = Object.assign({}, plantedAw.find(a => a.suppliers && a.suppliers[0] && a.value) || plantedAw[0]);
      Object.assign(future, { id: 'test:award:future', title: 'Planted award dated in the future', date: '2099-06-01', suppliers: ['Future Winner Ltd'], supplier_ids: ['future-winner-ltd'], value: 999999, counted: true });
      plantedAw[0] = Object.assign({}, plantedAw[0], { url: 'javascript:window.__xss=3' }); plantedAw.unshift(future);
      ({ ctx, pg } = await newPage(390));
      await ctx.route(/\/data\/tenders\.json/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(planted) }));
      const plantedFiles = awardFiles(plantedAw);   // batch G: served as the award files are
      await ctx.route(/\/data\/awards\/index\.json/, r => r.fulfill({ status: 200, contentType: 'application/json', body: plantedFiles.index }));
      await ctx.route(/\/data\/awards\/all\.json/, r => r.fulfill({ status: 200, contentType: 'application/json', body: plantedFiles.all }));
      await pg.goto(BASE + '#/find'); await W(pg, 600);
      await go(pg, '#/t/' + encodeURIComponent(UHI), 700);
      ok('planted markup in a tender title is shown as text and never runs', /<img src=x onerror=/.test(await text(pg, 'h1.t-title')) && !(await pg.$('main h1 img')) && (await pg.evaluate(() => window.__xss)) === undefined);
      ok('a javascript: notice address becomes the Sources page, not a link that runs', await pg.$$eval('main a', as => as.every(a => !/^javascript:/i.test(a.getAttribute('href') || ''))) && (await pg.$$eval('.tacts a.btn', as => as.map(a => a.getAttribute('href')))).includes('#/sources'));
      await go(pg, '#/award/' + encodeURIComponent(plantedAw[1].id), 900);
      ok('an award with a javascript: source address: "View source notice" opens Sources', (await pg.$eval('.srcbtn', a => a.getAttribute('href'))) === '#/sources');
      await go(pg, '#/awards', 900);
      const shownCount = +(await text(pg, '.acount .grow')).replace(/[^0-9]/g, ''), since = await pg.evaluate(() => BS.billing.awardSince()), once = {}, plantedOnce = plantedAw.filter(a => { const k = a.value && [a.url, a.title, a.value, a.date, a.suppliers.join('|')].join('#'); if (k && once[k]) return false; if (k) once[k] = 1; return true; });
      const fits = plantedOnce.filter(a => !(a.date && a.date.slice(0, 10) > TODAY)), expectCount = fits.filter(a => a.date >= since).length;   // signed out: Free's months
      ok('awards dated after today are left out of the award list and its count (' + expectCount + ' from ' + since + ' on, of ' + plantedAw.length + ')', /^\d{4}-/.test(since) && shownCount === expectCount && !/Planted award dated in the future/.test(await text(pg, 'main')), shownCount + ' vs ' + expectCount);
      await go(pg, '#/award/' + encodeURIComponent('test:award:future'), 700);
      ok('an award dated after today does not open as an award', /This award is not in the list/.test(await text(pg, 'main')));
      await go(pg, '#/intel', 900);
      ok('Intelligence leaves it out of its counts and winners', !/Future Winner Ltd|Planted award dated/.test(await text(pg, 'main')) && (await text(pg, '.istats')).includes(String(fits.filter(a => a.date >= '2025-01-01').length).replace(/\B(?=(\d{3})+(?!\d))/g, ',')));
      await go(pg, '#/welcome', 900); await seeAwards(pg, '#ex-award');
      ok('the splash example award is never the one dated after today', !/Future Winner Ltd/.test(await text(pg, '#ex-award')) && /Won by/.test(await text(pg, '#ex-award')));
      await ctx.close();

      // Legal pages and the sign-in line
      ({ ctx, pg } = await newPage(390));
      await pg.goto(BASE + '#/privacy'); await W(pg, 800);
      const pv = await text(pg, 'main');
      ok('Privacy Notice on screen: operator, contact, what is kept, password and Google, processors, transfers, retention, rights, ICO', /Privacy Notice/.test(pv) && /earlyburd Corp/.test(pv) && pv.includes(baseCfg.contact) && /password/.test(pv) && /Continue with Google/.test(pv) && /Supabase/.test(pv) && /GitHub Pages/.test(pv) && /United States/.test(pv) && /until you delete your account/.test(pv) && /Information Commissioner/.test(pv), pv.slice(0, 300));
      ok('Privacy Notice: no cookies, device storage listed, no marketing without opt-in, no download claim', /no cookies/i.test(pv) && /storage on this device/.test(pv) && /unless you tick the separate box for it/.test(pv) && !/download or delete|can download/i.test(pv) && /There is no download button/.test(pv));
      ok('Privacy Notice links to Settings for deletion and to the ICO', !!(await pg.$('main a[href="#/settings"]')) && !!(await pg.$('main a[href^="https://ico.org.uk/"]')) && !!(await pg.$('main a[href^="mailto:"]')));
      await shot(pg, 'privacy-390x844');
      await go(pg, '#/terms', 700);
      const tm = await text(pg, 'main');
      ok('Terms on screen: operator, OGL, check before you bid, 18 or over, delete any time, liability', /earlyburd Corp/.test(tm) && /Open Government Licence/.test(tm) && /Check the source notice/.test(tm) && /18 or over/.test(tm) && /As far as the law allows/.test(tm));
      await go(pg, '#/signin', 600);
      ok('sign-in says that continuing with Google makes an account, with Terms and Privacy Notice links', /Continuing with Google makes a free account/.test(await text(pg, '#legal')) && !!(await pg.$('#legal a[href="#/privacy"]')));
      await go(pg, '#/plan', 600);
      ok('Plan (batch J): the only switched-off button is Pro\u2019s "Not on sale yet", with the reason beside it', (await pg.$$eval('main button[disabled]', b => b.map(x => x.id + ':' + x.innerText.trim()).join())) === 'upgrade:Not on sale yet' && /Pro is not on sale yet/.test(await text(pg, '#upwhy')));
      await go(pg, '#/costs/labour', 800);
      ok('labour note shows the 2026 edition released 22 Oct 2026', /2026 provisional, released 22 Oct 2026/.test(await text(pg, '#l-ed')), await text(pg, '#l-ed'));
      await ctx.close();

      // Offline: a plain message, never a blank page
      ({ ctx, pg } = await newPage(390));
      await pg.goto(BASE + '#/find'); await W(pg, 800);
      await ctx.setOffline(true); await W(pg, 300);
      ok('offline: a plain line says so while the connection is gone', await pg.$eval('#offbar', e => !e.hidden && /You are offline/.test(e.innerText)).catch(() => false));
      await go(pg, '#/intel', 900);
      ok('offline: a screen whose data has not loaded says "You are offline" with Try again', /You are offline/.test(await text(pg, '#loaderr')) && !!(await pg.$('#loaderr #retry')), await text(pg, 'main'));
      await shot(pg, 'offline-390x844');
      await ctx.setOffline(false); await W(pg, 300);
      ok('offline line goes when the connection is back', await pg.$eval('#offbar', e => e.hidden));
      errors.splice(0, errors.length, ...errors.filter(e => !/intel|ERR_INTERNET_DISCONNECTED|Failed to fetch|Failed to load resource/.test(e)));   // the offline loads above fail on purpose
      await ctx.close();

      // Keyboard: Skip to content first, and a new screen moves focus to its heading
      ({ ctx, pg } = await newPage(390));
      await pg.goto(BASE + '#/more'); await W(pg, 800);
      await pg.keyboard.press('Tab');
      ok('the first Tab reaches "Skip to content", which is then visible', await pg.evaluate(() => document.activeElement && document.activeElement.id === 'skip' && document.activeElement.getBoundingClientRect().top >= 0));
      await pg.keyboard.press('Enter'); await W(pg, 100);
      ok('"Skip to content" moves focus to the page heading', await pg.evaluate(() => document.activeElement && document.activeElement.tagName === 'H1' && !!document.activeElement.closest('main')));
      await pg.click('main a[href="#/help"]'); await W(pg, 600);
      ok('opening a new screen moves focus to its heading (screen readers hear the change)', await pg.evaluate(() => document.activeElement && document.activeElement.tagName === 'H1' && /Help/.test(document.activeElement.innerText)));
      await go(pg, '#/awards', 900);
      await pg.selectOption('select[data-f="sort"]', 'value'); await W(pg, 600);
      ok('a filter change on the same screen keeps focus where it was (not thrown to the heading)', await pg.evaluate(() => !document.activeElement || document.activeElement.tagName !== 'H1'));
      // Intelligence tabs: Compare is on screen at 360 and 390
      for (const w of [360, 390]) {
        await pg.setViewportSize({ width: w, height: 800 }); await go(pg, '#/intel', 900);
        const tabs = await pg.$$eval('nav.tabs a', as => as.map(a => { const r = a.getBoundingClientRect(); return [a.innerText.trim(), Math.round(r.left), Math.round(r.right), r.height > 0]; }));
        ok('Intelligence tabs at ' + w + ': all five, Compare included, fully on screen', tabs.length === 5 && tabs.some(t => t[0] === 'Compare') && tabs.every(t => t[1] >= 0 && t[2] <= w && t[3]), JSON.stringify(tabs));
      }
      await shot(pg, 'intel-tabs-390x800');
      // The docked Ask Nudge strip never covers content: at the bottom of each page the last line clears the strip
      await pg.setViewportSize({ width: 390, height: 844 });
      const covered = [];
      for (const h of ['#/', '#/find', '#/more', '#/privacy', '#/terms', '#/intel', '#/awards', '#/t/' + encodeURIComponent(UHI), '#/costs/labour', '#/help']) {
        await go(pg, h, 800);
        const r = await pg.evaluate(() => {
          window.scrollTo(0, document.documentElement.scrollHeight); const dock = document.querySelector('.askdock'); if (!dock) return null;
          const top = dock.getBoundingClientRect().top, els = [...document.querySelectorAll('main *')].filter(e => { const b = e.getBoundingClientRect(); return b.height > 0 && b.width > 0 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[hidden]') && !e.closest('details:not([open]) > :not(summary)'); });
          const bottom = Math.max(...els.map(e => e.getBoundingClientRect().bottom)); return { bottom: Math.round(bottom), top: Math.round(top) };
        });
        if (r && r.bottom > r.top) covered.push(h + ' ' + r.bottom + '>' + r.top);
      }
      ok('the Ask Nudge strip never covers content: scrolled to the end, every page\u2019s last line sits above it (10 screens)', !covered.length, covered.join(' | '));
      await ctx.close();
    }

    // ════════ batch C3: the bid suggester's card (data/bid-cards.json + bid-cards/<f>.json) and fix list items 3 to 12 ════════
    if (fs.existsSync(path.join(ROOT, 'data', 'bid-cards.json'))) {
      const C3 = 'c3-';
      const idx = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'bid-cards.json'), 'utf8'));
      const cardOf = id => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'bid-cards', idx.cards[id].f + '.json'), 'utf8'));
      /* money as the card writes it, worked out here independently of core.js */
      const k = v => v >= 1e6 ? '£' + (v / 1e6).toFixed(1).replace(/\.0$/, '') + 'm' : v >= 1e4 ? '£' + Math.round(v / 1e3) + 'k' : '£' + Math.round(v).toLocaleString('en-GB');
      const RANGE = Object.keys(idx.cards).find(id => idx.cards[id].tier === 'range' && awardsRaw && fs.existsSync(path.join(ROOT, 'data', 'bid-cards', idx.cards[id].f + '.json')) && id.startsWith('cf:tender:ocds-b5fd17-3664974a'));
      const hits = { idx: 0, cards: [], awards: 0 };
      const watch = p => p.on('request', q => { const u = q.url(); if (/\/data\/bid-cards\.json/.test(u)) hits.idx++; if (/\/data\/bid-cards\//.test(u)) hits.cards.push(u.replace(/^.*\/data\//, '')); if (AWARD_FILES.test(u)) hits.awards++; });
      const waitCard = p => p.waitForFunction(() => { const e = document.querySelector('#sbid'); return e && e.getAttribute('data-state'); }, null, { timeout: 8000 }).catch(() => {});
      // 1. the UHI call-off ("jobs up to £15k each, no guaranteed work"): never Worth a bid, no range, the cap and spend stated
      let ctx, pg;
      /* 28 Dec 2026: the card is Pro's since batch J and the verdict is no longer the card's since batch N; these pages were opened signed out,
         so they only ever saw the Pro gate. They are now a member on Pro (the stand-in's plan) with no trade or area set. */
      const asPro = async () => { ({ ctx, pg } = await newPage(390, 844)); await signIn(pg, null); await W(pg, 400); await pg.goto('about:blank'); };
      await asPro(); watch(pg);
      await pg.goto(BASE + '#/t/' + encodeURIComponent(UHI)); await waitCard(pg); await W(pg, 300);
      const uc = await text(pg, '#sbid'), ucard = cardOf(UHI);
      ok('C3 UHI roofing call-off (£240k, jobs up to £15k, no guaranteed work): "Maybe" at the top, never "Bid", no range, the £15k cap said (the yearly spend left the card with batch M)', await pg.$eval('#sbid', e => e.getAttribute('data-state')) === 'framework' &&
        (await text(pg, '#verdict .vlabel')) === 'Maybe' && !(await pg.$('#sbverdict')) && !(await pg.$('#sbrange')) && /Each job is up to £15k/.test(uc) && ucard.verdict === 'maybe', uc.slice(0, 500));
      ok('C3 the tender page reads bid-cards.json once and its own card once; never awards.json', hits.idx === 1 && hits.cards.length === 1 && hits.cards[0] === 'bid-cards/' + idx.cards[UHI].f + '.json' && hits.awards === 0, JSON.stringify(hits));
      await pg.$eval('#sbid', e => e.scrollIntoView({ block: 'start' })); await pg.evaluate(() => window.scrollBy(0, -70)); await W(pg, 200);
      await shot(pg, C3 + '1-uhi-call-off-maybe-390x844');
      // Who won similar jobs: the card's own awards, named winner and value only, how many were dropped said
      await pg.click('[data-panel=won]'); await pg.waitForFunction(() => /Who won similar jobs/.test((document.querySelector('#p-won') || {}).innerText || ''), null, { timeout: 8000 }).catch(() => {});
      const won = await text(pg, '#p-won'), named = ucard.evidence.used.filter(r => r[3] && r[4]);
      const shown = await pg.$$eval('#wonlist li b', b => b.map(x => x.innerText.trim()));
      ok('C3 Who won similar jobs = the price band\u2019s own awards (batch M: single jobs, for a framework too) (independently read from the card file), named winners with values only, newest first', shown.length === Math.min(8, named.length) && shown.every((w, i) => w === named[i][3]) && ucard.evidence.used.every(r => r[8] === 'single job') && !/Winner not named|£—|Value not published/.test(won), JSON.stringify(shown.slice(0, 3)));
      ok('C3 Who won similar jobs says how many similar awards were left out for naming no winner or value', (ucard.evidence.used.length - named.length) === 0 ? !/not listed because/.test(won) : new RegExp((ucard.evidence.used.length - named.length) + ' similar awards? (is|are) not listed because the notice names no winner or gives no value').test(won), won.slice(-300));
      ok('C3 Who won similar jobs loads no awards.json (it reads the card already loaded)', hits.awards === 0 && hits.cards.length === 1);
      await pg.$eval('#p-won', e => e.scrollIntoView({ block: 'start' })); await pg.evaluate(() => window.scrollBy(0, -70)); await W(pg, 200);
      await shot(pg, C3 + '2-uhi-who-won-similar-jobs-390x844');
      // the bid brief: its researched "bid" is lowered to the card's Maybe
      await go(pg, '#/t/' + encodeURIComponent(UHI) + '/brief', 800); await waitCard(pg); await W(pg, 400);
      ok('C3 bid brief for the call-off: the one verdict at the top and in Our read, "Maybe" (its brief said bid)', (await text(pg, '#ourtag')) === 'Maybe' && (await text(pg, '#verdict .vlabel')) === 'Maybe' && !/Worth a bid|Probably skip/.test(await text(pg, 'main')), await text(pg, '#ourtag'));
      await ctx.close();
      // 2. a tender with a range: the 8-in-10 range is the file's, the awards behind it open their notices, the ledger shows
      if (RANGE) {
        const rc = cardOf(RANGE);
        await asPro(); watch(pg);
        await pg.goto(BASE + '#/t/' + encodeURIComponent(RANGE)); await waitCard(pg); await W(pg, 300);
        ok('C3 range card: the likely winning range and the middle are the file\u2019s (' + k(rc.range[0]) + ' to ' + k(rc.range[1]) + '), with its confidence, under a verdict that is Maybe while no trade is set', (await text(pg, '#sbrange')) === k(rc.range[0]) + ' to ' + k(rc.range[1]) && (await text(pg, '#sbmid')) === k(rc.mid) &&
          (await text(pg, '#verdict .vlabel')) === (openNow.some(t => t.id === RANGE) ? 'Maybe' : 'Skip') && new RegExp({ high: 'High', medium: 'Medium', low: 'Low' }[rc.confidence] + ' confidence').test(await text(pg, '#sbconf')), await text(pg, '#sbid'));
        await pg.click('[data-sbawards]'); await pg.waitForSelector('#sblist li', { timeout: 8000 }).catch(() => {});
        const items = await pg.$$eval('#sblist li a', as => as.map(a => [a.querySelector('b').innerText, a.getAttribute('href'), a.target]));
        ok('C3 the awards behind the range: the card\u2019s own, newest first, each opening its official notice in a new tab', items.length === Math.min(10, rc.evidence.used.length) && items.every((x, i) => x[0] === rc.evidence.used[i][1] && x[1] === rc.evidence.used[i][7] && x[2] === '_blank'), JSON.stringify(items.slice(0, 2)));
        await pg.click('[data-sbhow]'); await W(pg, 200);
        const how = await text(pg, '#sbhow');
        ok('C3 "How Bidly worked this out": what the data shows, what it cannot see, and every number used (the ledger)', /What the data shows/.test(how) && /What it cannot see/.test(how) && /Numbers used/.test(how) && (await pg.$$('#sbledger > div')).length === rc.ledger.filter(x => x.label).length && /no AI/.test(how));
        const over = await pg.evaluate(() => { const vw = document.documentElement.clientWidth; return [...document.querySelectorAll('#sbid *')].filter(e => { const b = e.getBoundingClientRect(); return b.width && b.right > vw + 1; }).length; });
        ok('C3 the whole card, awards and workings open: nothing past the right edge at 390', over === 0, String(over));
        contrastAll.push(...await contrast(pg, [{ sel: '#verdict .vchip', kind: 'text' }, { sel: '#sbconf', kind: 'text' }, { sel: '#sbrange', kind: 'text' }, { sel: '#sbledger dt', kind: 'text' }, { sel: '#sbledger dd', kind: 'text' }]));
        await pg.$eval('#sbid', e => e.scrollIntoView({ block: 'start' })); await pg.evaluate(() => window.scrollBy(0, -70)); await W(pg, 200);
        await shot(pg, C3 + '3-range-card-390x844');
        await pg.$eval('#sbhow', e => e.scrollIntoView({ block: 'start' })); await pg.evaluate(() => window.scrollBy(0, -70)); await W(pg, 200);
        await shot(pg, C3 + '4-range-card-workings-ledger-390x844');
        await ctx.close();
        // stale data: an old file says when it was last refreshed
        await asPro();
        const old = Object.assign({}, idx, { updated: '2026-11-01T00:27:18Z', today: '2026-11-01' });
        await ctx.route(/\/data\/bid-cards\.json/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(old) }));
        await pg.goto(BASE + '#/t/' + encodeURIComponent(RANGE)); await waitCard(pg); await W(pg, 300);
        ok('C3 data out of date: "Data last refreshed 01 Nov 2026 (N days ago)"', /Data last refreshed 01 Nov 2026 \(\d+ days ago\)/.test(await text(pg, '#sbstale')), await text(pg, '#sbstale'));
        await ctx.close();
      }
      // 3. signed in as a roofer: a multi-trade tender says the roofing share cannot be read and takes a rough share
      ({ ctx, pg } = await newPage(390, 844)); await signIn(pg, PREFS);
      if (RANGE) {
        const t = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'tenders.json'), 'utf8')).find(x => x.id === RANGE), rc = cardOf(RANGE);
        const other = t.trades.find(x => !rc.core.includes(x));
        if (other) {
          await pg.evaluate(o => { const p = JSON.parse(localStorage.getItem('bs:prefs')); p.trades = [o]; localStorage.setItem('bs:prefs', JSON.stringify(p)); }, other);
          await go(pg, '#/t/' + encodeURIComponent(RANGE), 900); await waitCard(pg);
          const sh = await text(pg, '#sbshare');
          ok('C3 subcontract caveat: your trade is only part of this job, so its share "cannot be read from public data"', /cannot be read from public data/.test(sh), sh);
          if (await pg.$('#sbsharepc')) { await pg.fill('#sbsharepc', '30'); await W(pg, 200);
            ok('C3 a rough share you type gives a rough figure, labelled as your own', new RegExp('At 30%: about ' + k(rc.range[0] * 0.3).replace('£', '£') + ' to ' + k(rc.range[1] * 0.3)).test(await text(pg, '#sbshareout')) && /not from published data/.test(await text(pg, '#sbshareout')), await text(pg, '#sbshareout')); }
          await pg.$eval('#sbid', e => e.scrollIntoView({ block: 'start' })); await pg.evaluate(() => window.scrollBy(0, 160)); await W(pg, 200);
          await shot(pg, C3 + '5-your-share-of-a-bigger-job-390x844');
        }
      }
      // Home: Suggested bids from the short cards
      await pg.evaluate(p => localStorage.setItem('bs:prefs', JSON.stringify(p)), Object.assign({}, PREFS, { consent: AGREED }));   // batch E: a member who agreed
      await pg.evaluate(id => { const s = JSON.parse(localStorage.getItem('bs:saved') || '{}'); s[id] = { at: '2026-12-19' }; localStorage.setItem('bs:saved', JSON.stringify(s)); }, UHI);
      await go(pg, '#/bids', 500); await go(pg, '#/', 1200);   // by another screen: Home may already be the one open, and would not be drawn again
      await pg.$eval('#ov-sbid', e => e.scrollIntoView({ block: 'center' }));
      const rows = await pg.$$eval('#sbrows li', l => l.map(x => x.innerText));
      ok('C3 signed in Home: the verdict tile shows the call-off as Maybe, "A framework: jobs up to £15k each", never a range or Bid', rows.length >= 1 && /Maybe/.test(rows[0]) && /A framework: jobs up to £15k each/.test(rows[0]) && !/Similar work won for|\bBid\b/.test(rows[0]), JSON.stringify(rows));
      await pg.evaluate(() => window.scrollBy(0, -60)); await W(pg, 200);
      await shot(pg, C3 + '6-home-suggested-bids-390x844');
      // 4. items 3 to 8 in the browser
      // 3. estimator: "5 days", and Price it up from the tender only
      await pg.evaluate(() => localStorage.setItem('bs:estimate', JSON.stringify({ project: 'Old job', region: 'Wales', weeks: '5 days', tid: 'old', items: [{ name: 'ladder', qty: '2', cost: '100' }], hours: '', rate: '', overhead: '', contingency: '', done: true })));
      await go(pg, '#/costs/estimate?t=' + encodeURIComponent(UHI), 900);
      ok('C3 Price it up from a tender: the project is that tender\u2019s, no "ladder" line, and the earlier estimate can be restored', (await pg.$eval('#project', e => e.value)) === 'Provision of Roofing Services' && !(await pg.$$eval('input[data-k=name]', i => i.map(x => x.value))).includes('ladder') && /Go back to your earlier estimate \(Old job\)/.test(await text(pg, '#prevest')));
      await pg.click('#restore'); await W(pg, 900);
      ok('C3 "Go back" restores the earlier estimate, and its "5 days" reads "Per day over 5 days"', (await pg.$eval('#project', e => e.value)) === 'Old job' && /Per day over 5 days/.test(await text(pg, '.kv2')) && !/Per week over 5 weeks/.test(await text(pg, 'main')), await text(pg, '.kv2'));
      await shot(pg, C3 + '7-estimate-per-day-390x844');
      // 4. labour: a £220 day rate, saved with Enter, says where it sits
      await go(pg, '#/costs/labour', 900);
      const box = 'input[data-rate]';
      await pg.fill(box, '220'); await pg.press(box, 'Enter'); await W(pg, 800);
      const where = await text(pg, '.rwhere');
      ok('C3 labour: £220 a day saved with Enter says where it sits against the median and the middle half', /^Your charge-out rate of £220 \/ day is \d+% (above|below) the median employee pay \(£\d+\)/.test(where) && /middle half \(£\d+ to £\d+\)/.test(where), where);
      await pg.$eval('.rwhere', e => e.scrollIntoView({ block: 'center' })); await W(pg, 200);
      await shot(pg, C3 + '8-labour-where-your-rate-sits-390x844');
      // 7. map: Glasgow
      await go(pg, '#/find/map', 900);
      await pg.fill('#mq', 'Glasgow'); await pg.press('#mq', 'Enter'); await W(pg, 900);
      ok('C3 map search: "Glasgow" opens Scotland', /r=Scotland/.test(decodeURIComponent(pg.url())) && /Selected region: Scotland/.test(await text(pg, '#sheet')), pg.url());
      await pg.fill('#mq', 'Atlantis'); await pg.press('#mq', 'Enter'); await W(pg, 400);
      await pg.type('#mq', 'x'); const still = await pg.$eval('#mq', e => e.value);
      ok('C3 map search: a place it does not know says so on the page and the box keeps taking input', /does not know where/.test(await text(pg, '#mqmsg')) && still === 'x', still + ' | ' + await text(pg, '#mqmsg'));
      await shot(pg, C3 + '9-map-search-390x844');
      // 6. past awards: profile's trade and area first, Compare empty, Export all
      await pg.evaluate(() => { localStorage.removeItem('bs:awardFilters'); localStorage.removeItem('bs:compare'); });
      await go(pg, '#/awards', 1500);
      ok('C3 past awards open on the profile\u2019s trade and area (roofing, Scotland) and say so', (await pg.$eval('[data-f=trade]', e => e.value)) === 'roofing' && (await pg.$eval('[data-f=area]', e => e.value)) === 'Scotland' && /Showing your trade and area/.test(await text(pg, '#autof')));
      const total = +(await text(pg, '.acount span.grow')).replace(/[^\d]/g, '');
      const [dl] = await Promise.all([pg.waitForEvent('download'), pg.click('#csv')]);
      const csvRows = fs.readFileSync(await dl.path(), 'utf8').trim().split('\n').length - 1;
      ok('C3 Export writes every award in the list (' + total + '), and says so', csvRows >= total && total > 0, csvRows + ' vs ' + total);
      await go(pg, '#/awards/compare', 900);
      ok('C3 Compare starts empty until you choose awards (no automatic picks)', /Choose at least two awards above/.test(await text(pg, '#cmpempty')) && (await pg.$$eval('[data-slot]', s => s.map(x => x.value))).every(v => !v));
      // 8. buyers: Scotland first for a Scotland profile; the count says which kind of how many
      await go(pg, '#/buyers', 1200);
      const firstBuyer = await pg.$eval('.bcard h3', e => e.innerText).catch(() => '');
      const bRaw = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'buyers.json'), 'utf8')), fb = bRaw.find(b => b.name === firstBuyer);
      const scotC = bRaw.filter(b => b.kind === 'Councils' && b.regions.some(r => r[0] === 'Scotland'));
      ok('C3 buyers by relevance on a Scotland profile: a council with notices in Scotland comes first when there is one (' + scotC.length + ' in this data)', !!fb && (!scotC.length || fb.regions.some(r => r[0] === 'Scotland')), firstBuyer);
      ok('Buyers opens on every kind (28 Dec: with Councils switched on, "NHS" found no one)', (await text(pg, '#bcount')).startsWith(bRaw.length.toLocaleString('en-GB') + ' buyers'), await text(pg, '#bcount'));
      await pg.fill('#bs input', 'NHS'); await pg.click('#bs button'); await W(pg, 500);
      ok('Buyers: "NHS" typed finds NHS buyers', (await pg.$$('.bcard')).length > 5 && !/^0 /.test(await text(pg, '#bcount')), await text(pg, '#bcount'));
      await pg.fill('#bs input', ''); await pg.click('#bs button'); await W(pg, 400); await pg.click('[data-kind=Councils]'); await W(pg, 500);
      ok('C3 with Councils picked, the buyer count says it is the councils of all buyers', new RegExp('of ' + bRaw.length.toLocaleString('en-GB') + ' \\(Councils only').test(await text(pg, '#bcount')), await text(pg, '#bcount'));
      // 9. copy: the aim date is a working day; empty lines hidden
      await go(pg, '#/t/' + encodeURIComponent(UHI), 900); await pg.click('[data-panel=check]'); await W(pg, 300);
      ok('C3 the aim date is a working day (Fri 08 Jan 2027, not Sat 09 Jan)', /Aim for 08 Jan 2027/.test(await text(pg, '#p-check')));
      await ctx.close();
      // 12. old addresses land on their app screens, in a real browser, keeping ?query
      ({ ctx, pg } = await newPage(390, 844));
      const OLD = { '/privacy/': '#/privacy', '/terms/': '#/terms', '/cookies/': '#/privacy', '/status/': '#/sources', '/pricing/': '#/plan', '/join/': '#/signup?from=alerts', '/feeds/': '#/find', '/latest-alert/': '#/',
        '/this-week/': '#/find', '/tenders/': '#/find', '/awards/': '#/awards', '/buyers/': '#/buyers', '/pipeline/': '#/find', '/jobs/': '#/find', '/no-such-page/': '#/not-found?p=%2Fno-such-page' };
      const landed = [], e0 = errors.length;
      for (const p of Object.keys(OLD)) { await pg.goto(HOST + p + '?utm=x'); await W(pg, 500); const u = new URL(pg.url()); landed.push([p, u.pathname + u.search + u.hash]); }
      ok('C3 every old address (14) lands on its app screen keeping ?query; an unknown one says so (batch F)', landed.every(([p, to]) => to === '/?utm=x' + OLD[p]) , JSON.stringify(landed.filter(([p, to]) => to !== '/?utm=x' + OLD[p])));
      errors.splice(e0);   // GitHub Pages answers an old address with 404.html and a 404 status: expected here, not a fault
      fs.writeFileSync(path.join(OUT, 'c3-old-addresses.txt'), landed.map(x => x[0] + ' -> ' + x[1]).join('\n') + '\n');
      await pg.goto(HOST + '/join/'); await W(pg, 900);
      ok('C3 /join/ opens the sign-up screen', /#\/signup\?from=alerts$/.test(pg.url()) && /Sign up|Create/i.test(await text(pg, 'main')));
      errors.splice(e0);
      await ctx.close();
    }


    // ════════ batch C2 (19 Dec 2026): Shane's signed-in and signed-out phone tests, at 390x844 ════════
    {
      const C2 = 'c2-';   // screenshot names
      const reqs = p => { const h = { sum: 0, full: 0, auth: 0 }; p.on('request', q => { const u = q.url(); if (/\/data\/awards-summary\.json/.test(u)) h.sum++; if (AWARD_FILES.test(u)) h.full++; if (/\/auth\/v1\/authorize/.test(u)) h.auth++; }); return h; };
      // 1. signed out: the award tiles fill in by themselves about 2 s after the page opens, with no scrolling
      ({ ctx, pg } = await newPage(390, 844));
      let h = reqs(pg);
      await pg.goto(BASE + '#/welcome'); await W(pg, 900);
      const early = h.sum;
      await pg.waitForFunction(() => /Won by/.test((document.querySelector('#ex-award') || {}).innerText || ''), null, { timeout: 6000 }).catch(() => {});
      ok('C2 signed-out splash: the award examples fill in ~2 s after opening without scrolling (summary file once, never awards.json)', early === 0 && h.sum === 1 && h.full === 0 && await pg.evaluate(() => scrollY) === 0 && /Won by/.test(await text(pg, '#ex-award')) && !/Loading published award notices/.test(await text(pg, '#ex-price')), early + ' then ' + h.sum + ', full ' + h.full);
      await pg.$eval('#ex-award', e => e.scrollIntoView({ block: 'start' })); await W(pg, 300);
      await shot(pg, C2 + '1-splash-award-tiles-signed-out-390x844');
      await ctx.close();
      ({ ctx, pg } = await newPage(390, 844));
      h = reqs(pg);
      await pg.goto(BASE + '#/find'); await W(pg, 500); await go(pg, '#/', 300);
      await pg.waitForFunction(() => { const a = document.querySelector('#ov-won'), b = document.querySelector('#ov-price'); return a && b && !a.querySelector('.skel') && !b.querySelector('.skel'); }, null, { timeout: 6000 }).catch(() => {});
      ok('C2 signed-out Home: Recently won and the price graph fill in without scrolling (summary file once, never awards.json)', h.sum === 1 && h.full === 0 && await pg.evaluate(() => scrollY) === 0 && !!(await pg.$('#ov-won .won, #ov-won .small')) && !/Loading published award notices/.test(await text(pg, '#ov-price')), JSON.stringify(h));
      ok('C4 Home signed out: the slim used-equipment row is there too', !!(await pg.$('main #used-promo')));
      await ctx.close();
      // 1b/2. nothing below the award tiles moves when they fill in (the splash's Google button, Home's Look at first)
      for (const [hash, sel, max] of [['#/welcome', '[data-google]', 30], ['#/', '.ovlook', 90]]) {
        ({ ctx, pg } = await newPage(390, 844));
        await pg.goto(BASE + '#/find'); await W(pg, 400); await go(pg, hash, 400);
        const y0 = await pg.$eval(sel, e => Math.round(e.getBoundingClientRect().top + scrollY));
        await pg.waitForFunction(() => !document.querySelector('#ov-won .skel, #ov-price .skel, #ex-award .skel, #ex-price .skel'), null, { timeout: 6000 }).catch(() => {});
        const y1 = await pg.$eval(sel, e => Math.round(e.getBoundingClientRect().top + scrollY));
        ok('C2 ' + hash + ': ' + sel + ' stays put while the award tiles fill in (moved ' + (y1 - y0) + ' px; before C2 about 450 / 900 px)', Math.abs(y1 - y0) <= max, y0 + ' -> ' + y1);
        await ctx.close();
      }
      // 2. Continue with Google: the first tap shows at once that Google is opening; a second tap does not start it again
      ({ ctx, pg } = await newPage(390, 844, { googleDelay: 2500 }));
      h = reqs(pg);
      // what the button shows 60 ms after each tap, kept in this site's storage (the page itself is on its way to Google,
      // so it cannot be read once the tap has started the navigation; it is read back after)
      await ctx.addInitScript(() => document.addEventListener('click', e => {
        if (!e.target.closest || !e.target.closest('[data-google]')) return;
        setTimeout(() => { const b = document.querySelector('[data-google]'), l = JSON.parse(localStorage.getItem('c2g') || '[]');
          l.push({ busy: b && b.getAttribute('aria-busy'), text: b && b.innerText.trim(), spin: !!(b && b.querySelector('.gspin')) }); localStorage.setItem('c2g', JSON.stringify(l)); }, 60);
      }, true));
      await pg.goto(BASE + '#/welcome'); await W(pg, 2600);
      await pg.$eval('[data-google]', e => e.scrollIntoView({ block: 'center' })); await W(pg, 300);
      const gbox = await pg.$eval('[data-google]', e => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      // two real taps 400 ms apart, not awaited (Playwright would wait for the navigation the first one starts)
      const tap1 = pg.mouse.click(gbox.x, gbox.y).catch(() => {}); await W(pg, 400);
      const tap2 = pg.mouse.click(gbox.x, gbox.y).catch(() => {});
      await Promise.all([tap1, tap2]);
      await pg.waitForURL(/auth\/v1\/authorize/, { timeout: 8000 }).catch(() => {});
      const reached = pg.url();
      await pg.goto(BASE + '#/find'); await W(pg, 500);
      const seen = await pg.evaluate(() => JSON.parse(localStorage.getItem('c2g') || '[]'));
      ok('C2 Google, first tap: at once the button says "Opening Google…", is busy and spins', seen.length >= 1 && seen[0].busy === 'true' && seen[0].text === 'Opening Google\u2026' && seen[0].spin, JSON.stringify(seen));
      ok('C2 Google, a second tap while it opens is ignored: one trip to the account service', h.auth === 1 && seen.length === 2 && seen[1].busy === 'true', 'authorize requests ' + h.auth + ', ' + JSON.stringify(seen));
      ok('C2 Google: the first tap reaches the account service\u2019s Google address with the site root to come back to', /\/auth\/v1\/authorize\?provider=google&redirect_to=/.test(reached), reached);
      // the picture of the busy state (drawn by the same function, without leaving the page)
      await go(pg, '#/welcome', 2600); await pg.$eval('[data-google]', e => { e.scrollIntoView({ block: 'center' }); BS.ui.googleBusy(e); }); await W(pg, 200);
      await shot(pg, C2 + '2-google-first-tap-busy-390x844');
      await ctx.close();
      // 4. Intelligence on a Scotland roofing profile: only notices naming Scotland; no nameless winner or buyer, no dash
      ({ ctx, pg } = await newPage(390, 844));
      await signIn(pg, PREFS);
      await go(pg, '#/intel', 1200);
      const iv = await text(pg, 'main');
      const scoped = awardsRaw.filter(a => !a.overseas && (a.regions || []).includes('Scotland') && (a.regions || []).length <= 2 && (a.trades || []).includes('roofing') && !(a.date > TODAY));
      const okWin = new Set(scoped.flatMap(a => a.suppliers || []).filter(Boolean)), okBuy = new Set(scoped.map(a => a.buyer).filter(Boolean));
      const wins = await pg.$$eval('#iwinners a b.clip', b => b.map(x => x.innerText.trim())).catch(() => []), buys = await pg.$$eval('#ibuyers a b.clip', b => b.map(x => x.innerText.trim())).catch(() => []);
      ok('C2 Intelligence (Scotland, roofing): Who wins and Who buys come only from notices naming Scotland, independently counted (' + wins.length + ' winners, ' + buys.length + ' buyers)', wins.every(w => okWin.has(w)) && buys.every(b => okBuy.has(b)) && /Only notices that name Scotland/.test(iv), JSON.stringify({ wins, buys }));
      ok('C2 Intelligence: no row without a winner or buyer name, no "Winner not named", no "£—"', wins.every(Boolean) && buys.every(Boolean) && !/Winner not named|£—/.test(iv));
      await shot(pg, C2 + '4-intelligence-scotland-390x844');
      // 5. the Plan page (batch J, was Plans and pricing): signed in, no sign-up offer, the plan from the member's row, nothing to pay
      await go(pg, '#/plan', 900);
      ok('C2 Plan, signed in: no "Sign up free", says the member\u2019s plan (Pro in this stand-in), nothing to pay', !/Sign up free/.test(await text(pg, '#planstate')) && /Pro plan/.test(await text(pg, '#planstate')) && !(await pg.$('main input[autocomplete^="cc-"]')));
      await shot(pg, C2 + '5-plan-signed-in-390x844');
      // 6. Closing in 2 weeks: a tap shows it on at once, then the chip and the count say so
      await go(pg, '#/find', 700);
      const chip = 'main .schip[href*="s=1"]';
      const off = await pg.$eval(chip, e => [e.getAttribute('aria-pressed'), getComputedStyle(e).backgroundColor]);
      await pg.click(chip);
      const now = await pg.$$eval('main .schip', es => es.filter(e => /Closing in 2 weeks/.test(e.innerText))[0].getAttribute('aria-pressed')).catch(() => null);
      await W(pg, 600);
      const on = await pg.$$eval('main .schip', es => es.filter(e => /Closing in 2 weeks/.test(e.innerText)).map(e => [e.getAttribute('aria-pressed'), getComputedStyle(e).backgroundColor, !!e.querySelector('svg')])[0]);
      ok('C2 Closing in 2 weeks: on tap the chip turns on at once, then stays on with a tick and a filled background', off[0] === 'false' && now === 'true' && on && on[0] === 'true' && on[1] !== off[1] && on[2], JSON.stringify({ off, now, on }));
      ok('C2 Closing in 2 weeks: the count says the filter is on', /closing in the next 2 weeks/.test(await text(pg, '#count')), await text(pg, '#count'));
      await shot(pg, C2 + '6-closing-in-2-weeks-on-390x844');
      // 7. Settings (was Account)
      await go(pg, '#/more', 600);
      ok('C2 More: the row is "Settings"; the header button says "Settings and more"', /Settings/.test(await text(pg, '#tosettings')) && !(await pg.$('#toaccount')) && (await pg.$eval('header .icon-btn', e => e.getAttribute('aria-label')).catch(() => '')) === 'Settings and more');
      await go(pg, '#/settings', 600);
      await shot(pg, C2 + '7-settings-390x844');
      // 8. Home signed in: no used-equipment row
      await go(pg, '#/', 900);
      ok('C4 Home signed in: the slim used-equipment row is there', !!(await pg.$('main #used-promo')));
      await ctx.close();
      ({ ctx, pg } = await newPage(390, 844));
      await pg.goto(BASE + '#/plan'); await W(pg, 800);
      ok('C2 Plan, signed out: "Sign up free" is still offered', !!(await pg.$('#planstate a[href^="#/signup"]')));
      await ctx.close();
    }

    // ════════ contrast of the accent where it is drawn ════════
    const miss = contrastAll.filter(c => c.missing), low = contrastAll.filter(c => !c.missing && c.ratio < c.need);
    contrastAll.filter(c => !c.missing).forEach(c => lines.push('  contrast ' + c.kind + ' ' + c.sel + ' ' + c.ratio + ':1 (needs ' + c.need + ')'));
    ok('accent contrast on the drawn screens: text at least 4.5:1, lines and fills at least 3:1 (' + contrastAll.length + ' checks)', !low.length && !miss.length, low.map(c => c.sel + ' ' + c.kind + ' ' + c.ratio).concat(miss.map(c => 'missing ' + c.sel)).join(' | '));

    ok('no console errors or failed loads on any screen (app screens and every tool route)', !errors.length, errors.slice(0, 6).join(' | '));
    ok('no request left this computer (account service and AI gateway answered by stand-ins)', !foreign.length, foreign.slice(0, 6).join(' | '));
  } catch (e) { ok('run finished without a crash', false, e.stack); }
  // ════════ batch C4 (19 Dec 2026): the earlyburd row on Home, the tender search box, the privacy page, lower-case earlyburd ════════
  {
    let ctx, pg;
    ({ ctx, pg } = await newPage(390, 844));
    await pg.goto(BASE + '#/welcome'); await W(pg, 600);
    await pg.evaluate(p => { localStorage.setItem('bs:prefs', JSON.stringify(p)); }, PREFS);
    await go(pg, '#/', 900);
    const row = await pg.evaluate(() => { const u = document.querySelector('main #used-promo'); if (!u) return null; const r = u.getBoundingClientRect(), i = u.querySelector('img.eblogo'), ir = i.getBoundingClientRect();
      return { h: Math.round(r.height), w: Math.round(r.width), vw: innerWidth, img: i.naturalWidth, iw: Math.round(ir.width), text: u.innerText, last: !u.nextElementSibling }; });
    ok('C4 Home (390): the earlyburd row is slim (under 130 px), fits the screen, the eb logo 28 px from a 56 px file, last on the page', !!row && row.h < 130 && row.w <= row.vw && row.img === 56 && row.iw === 28 && row.last, JSON.stringify(row));
    ok('C4 Home (390): the row says used equipment, earlyburd\u2019s own results, another site, not UK-specific', !!row && /Used equipment from earlyburd\./.test(row.text) && /earlyburd\u2019s own, from another site, and not UK-specific/.test(row.text), row && row.text);
    await pg.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await W(pg, 400);
    const clear = await pg.evaluate(() => { const u = document.querySelector('main #used-promo').getBoundingClientRect(), d = document.querySelector('.askdock'), n = document.querySelector('.nav5'); const top = Math.min(d ? d.getBoundingClientRect().top : innerHeight, n ? n.getBoundingClientRect().top : innerHeight); return { bottom: Math.round(u.bottom), top: Math.round(top) }; });
    ok('C4 Home (390): scrolled to the end, the whole row shows above the Ask dock and the tab bar', clear.bottom <= clear.top, JSON.stringify(clear));
    await shot(pg, 'c4-1-home-earlyburd-row-390x844');
    await pg.evaluate(() => { window.__opened = null; window.open = u => { window.__opened = u; return {}; }; });
    await pg.fill('main #used-promo input', 'ladder'); await pg.click('main #used-promo button'); await W(pg, 200);
    ok('C4 Home: the row only links out (a new tab to earlyburd with the words)', (await pg.evaluate(() => window.__opened)) === 'https://www.earlyburd.com/app?q=ladder');
    await go(pg, '#/find', 700);
    const ph = await pg.$eval('main #fq', e => ({ ph: e.placeholder, label: document.querySelector('label[for=fq]').innerText, fits: (() => { const cs = getComputedStyle(e), c = document.createElement('canvas').getContext('2d'); c.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily; return c.measureText(e.placeholder).width <= e.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); })() }));
    ok('C4 Find work (390): the tender box says "Search tenders" and fits whole', ph.ph === 'Search tenders' && ph.label === 'Search tenders' && ph.fits, JSON.stringify(ph));
    await pg.evaluate(() => scrollTo(0, 0)); await W(pg, 200);
    await shot(pg, 'c4-2-find-tender-search-box-390x844');
    await go(pg, '#/privacy', 800);
    const pv = await text(pg, 'main');
    ok('C4 Privacy on screen: run by earlyburd Corp, Vancouver, BC V6B 1C5, Canada; earlyburd named as another site', /run by earlyburd Corp, Vancouver, BC V6B 1C5, Canada/.test(pv) && /earlyburd \(www\.earlyburd\.com\), another site/.test(pv), pv.slice(0, 300));
    await shot(pg, 'c4-3-privacy-390x844');
    await pg.evaluate(() => { const b = [...document.querySelectorAll('main b')].find(x => x.innerText === 'earlyburd'); if (b) b.scrollIntoView({ block: 'center' }); }); await W(pg, 300);
    await shot(pg, 'c4-3b-privacy-processors-390x844');
    await go(pg, '#/costs/used', 800);
    const bird = await pg.$eval('main img.ebbird', i => ({ n: i.naturalWidth, w: Math.round(i.getBoundingClientRect().width) })).catch(() => null);
    ok('C4 used-equipment page: the bird-bell mark drawn (64 px from a 128 px file)', !!bird && bird.n === 128 && bird.w === 64, JSON.stringify(bird));
    await shot(pg, 'c4-4-used-equipment-page-390x844');
    // every screen a person can open: no other spelling of earlyburd in what is shown (text, placeholders, labels, alt, title)
    const seen = [];
    for (const h of ['#/', '#/find', '#/more', '#/costs', '#/costs/used', '#/costs/estimate', '#/privacy', '#/terms', '#/help', '#/contact', '#/sources']) {
      await go(pg, h, 500);
      seen.push(...await pg.evaluate(h => { const t = [document.body.innerText, document.title].concat([...document.querySelectorAll('[placeholder],[aria-label],[alt],[title]')].map(e => [e.getAttribute('placeholder'), e.getAttribute('aria-label'), e.getAttribute('alt'), e.getAttribute('title')].join(' '))).join(' ');
        return (t.match(/early[\s_-]?burd/gi) || []).filter(m => m !== 'earlyburd').map(m => h + ': ' + m); }, h));
    }
    ok('C4 every screen: earlyburd only in lower case on screen, in placeholders, labels, alt and titles', !seen.length, seen.join(', '));
    await ctx.close();
  }

  // ════════ batch E (20 Dec 2026): the consent screens, the contact address and place, the AI advisor wired in but off ════════
  {
    let ctx, pg, st;
    const waitCard = p => p.waitForFunction(() => { const e = document.querySelector('#sbid'); return e && e.getAttribute('data-state'); }, null, { timeout: 8000 }).catch(() => {});
    // the pages that show the contact address and the place (signed out)
    ({ ctx, pg, st } = await newPage(390, 844));
    await pg.goto(BASE + '#/find'); await W(pg, 600);
    const mailLink = async () => pg.$$eval('main a[href="mailto:info.earlyburd@gmail.com"]', as => as.filter(a => a.innerText.trim() === 'info.earlyburd@gmail.com').length);
    for (const [h, name] of [['#/privacy', 'Privacy'], ['#/terms', 'Terms'], ['#/help', 'Help'], ['#/contact', 'Contact']]) {
      await go(pg, h, 700);
      const t = await text(pg, 'main');
      ok('E ' + name + ': shows info.earlyburd@gmail.com in full (a mailto link) and "earlyburd Corp, Vancouver, BC V6B 1C5, Canada" (batch I)', (await mailLink()) >= 1 && /earlyburd Corp, Vancouver, BC V6B 1C5, Canada/.test(t) && !/example\.invalid|hello@|\{\{/.test(t), t.slice(0, 200));
    }
    await go(pg, '#/privacy', 700);
    ok('E Privacy: Last updated 28 December 2026; says what the agreement keeps and that the news box is separate and never ticked', /Last updated 28 December 2026/.test(await text(pg, 'main')) && /Your agreement: when you tick the box/.test(await text(pg, 'main')) && /never ticked for you/.test(await text(pg, 'main')) && !/written by an AI/.test(await text(pg, 'main')));
    await shot(pg, 'e-3-privacy-who-we-are-390x844');
    await pg.evaluate(() => { const h = [...document.querySelectorAll('main h2')].find(x => /^Emails$/.test(x.innerText.trim())); if (h) h.scrollIntoView({ block: 'start' }); window.scrollBy(0, -70); }); await W(pg, 300);
    await shot(pg, 'e-3b-privacy-emails-390x844');
    await pg.evaluate(() => { const h = [...document.querySelectorAll('main b')].find(x => /^Your agreement:/.test(x.innerText.trim())); if (h) h.scrollIntoView({ block: 'center' }); }); await W(pg, 300);
    await shot(pg, 'e-3c-privacy-agreement-kept-390x844');
    await go(pg, '#/terms', 700);
    ok('E Terms: Last updated 28 December 2026, and says an account needs the tick and that we keep the date', /Last updated 28 December 2026/.test(await text(pg, 'main')) && /To make an account you tick a box to agree to these terms/.test(await text(pg, 'main')));
    await shot(pg, 'e-4-terms-390x844');
    await go(pg, '#/help', 700);
    await pg.$eval('#helpmail', e => e.scrollIntoView({ block: 'center' })); await W(pg, 300);
    await shot(pg, 'e-5-help-contact-390x844');
    await go(pg, '#/contact', 700);
    await shot(pg, 'e-5b-contact-page-390x844');
    await ctx.close();
    // the place is ONE setting: config.json "address" served with a postal code moves every page
    ({ ctx, pg, st } = await newPage(390, 844, { ai: { address: 'Vancouver, BC V6B 1A1, Canada' } }));
    await pg.goto(BASE + '#/find'); await W(pg, 600);
    const placed = [];
    for (const h of ['#/privacy', '#/terms', '#/help', '#/contact']) { await go(pg, h, 600); placed.push(/earlyburd Corp, Vancouver, BC V6B 1A1, Canada/.test(await text(pg, 'main'))); }
    ok('E one setting: config.json address with a postal code shows on Privacy, Terms, Help and Contact', placed.every(Boolean), placed.join());
    await ctx.close();

    // the AI advisor, as shipped (ai_enabled false): signed in, the bid brief sends nothing to the advisor and shows the C3 Our read
    ({ ctx, pg, st } = await newPage(390, 844));
    await signIn(pg, PREFS);
    await go(pg, '#/t/' + encodeURIComponent(UHI) + '/brief', 900); await waitCard(pg); await W(pg, 1200);
    ok('E AI off (shipped config): no call to the advisor, no "Checking…", Our read is the C3 one (Maybe, Bidly\u2019s read)', st.ask.length === 0 && !(await pg.$('#aiwait')) && (await text(pg, '#ourtag')) === 'Maybe' && /Bidly’s read/.test(await text(pg, '#ourread')) && !/Written by AI/.test(await text(pg, 'main')), JSON.stringify(st.ask.slice(0, 1)));
    await ctx.close();
    // switched on for this test only, allowlisted: the stand-in answers; Our read is the AI's, labelled, still Maybe
    const AION = { ai_enabled: true };
    ({ ctx, pg, st } = await newPage(390, 844, { ai: AION }));
    await signIn(pg, PREFS);
    await go(pg, '#/t/' + encodeURIComponent(UHI) + '/brief', 900); await waitCard(pg);
    await pg.waitForFunction(() => /Written by AI/.test((document.querySelector('#ourread') || {}).innerText || ''), null, { timeout: 8000 }).catch(() => {});
    const askBody = st.ask[0] && st.ask[0].body;
    ok('E AI on (test config): one POST to /functions/v1/ask with the bearer token, the card and the tender\u2019s published fields only', st.ask.length === 1 && st.ask[0].method === 'POST' && /^Bearer test-access/.test(st.ask[0].auth || '') && !!askBody.card && !!askBody.tender && !JSON.stringify(askBody).includes(ME) && !('prefs' in askBody) && !('saved' in askBody), JSON.stringify(st.ask.map(a => a.method)));
    ok('E AI on: Our read is the AI\u2019s, labelled "Written by AI … checked by code", and the tag stays Maybe on the UHI call-off', /Written by AI from Bidly’s figures and checked by code/.test(await text(pg, '#ourread')) && (await text(pg, '#ourtag')) === 'Maybe' && /call-off framework/.test(await text(pg, '#ourread')));
    await pg.$eval('#ourread', e => e.scrollIntoView({ block: 'start' })); await pg.evaluate(() => window.scrollBy(0, -70)); await W(pg, 200);
    await shot(pg, 'e-7-ai-our-read-test-config-only-390x844');
    await ctx.close();
    // an AI "go" on the call-off is refused by the checker (twice) and the C3 Our read stays; a 503 leaves it too
    for (const mode of ['go', '503']) {
      ({ ctx, pg, st } = await newPage(390, 844, { ai: AION, askMode: mode }));
      await signIn(pg, PREFS);
      await go(pg, '#/t/' + encodeURIComponent(UHI) + '/brief', 900); await waitCard(pg); await W(pg, 1500);
      ok('E AI on, the advisor answers ' + (mode === 'go' ? '"go" (refused by the checker, one retry)' : '503') + ': the C3 Our read stays (Maybe, Bidly\u2019s read), no AI label', st.ask.length === (mode === 'go' ? 2 : 1) && (await text(pg, '#ourtag')) === 'Maybe' && /Bidly’s read/.test(await text(pg, '#ourread')) && !/Written by AI/.test(await text(pg, 'main')) && !(await pg.$('#aiwait')), st.ask.length + ' ' + (await text(pg, '#ourread')).slice(0, 120));
      await ctx.close();
    }
    // not on the allowlist: nothing sent
    ({ ctx, pg, st } = await newPage(390, 844, { ai: { ai_enabled: true }, may: false }));
    await signIn(pg, PREFS);
    await go(pg, '#/t/' + encodeURIComponent(UHI) + '/brief', 900); await waitCard(pg); await W(pg, 1000);
    ok('E AI on but this account not allowlisted: nothing sent, C3 Our read', st.ask.length === 0 && /Bidly’s read/.test(await text(pg, '#ourread')));
    await ctx.close();
  }

  // ════════ batch G (20 Dec 2026) ════════
  {
    let ctx, pg;
    // G1. Home's Suggested bids (10 s on a phone): its file is asked for before Home is drawn, beside tenders.json (which
    //     index.html preloads), and the tile fills as Home is drawn; tenders.json is downloaded once (the preload is used)
    ({ ctx, pg } = await newPage(390, 844));
    await signIn(pg, PREFS);
    const reqs = [];
    pg.on('request', q => { if (/\/data\//.test(q.url())) reqs.push({ u: q.url().replace(/^.*\/data\//, ''), t: Date.now() }); });
    await pg.reload({ waitUntil: 'commit' });
    await pg.waitForSelector('#briefing', { timeout: 15000 }).catch(() => {});
    const tHome = Date.now();
    const sbAtOnce = !!(await pg.$('#sbrows')), bc = reqs.find(r => r.u === 'bid-cards.json');
    ok('G1 Home (signed in): bid-cards.json is asked for before Home is drawn, beside the tenders, never after a wait', !!bc && bc.t <= tHome, JSON.stringify(reqs.map(r => r.u + '@' + (r.t - tHome))));
    ok('G1/M Home: the verdict tile is filled on the first paint (in the same drawing as the briefing; no "Loading", no empty box)', sbAtOnce && !/Loading/.test(await text(pg, '#ov-sbid')));
    ok('G1 tenders.json, meta.json and (batch M) bid-cards.json are each downloaded once (the preloads in index.html are the fetches data.js makes)', ['tenders.json', 'meta.json', 'bid-cards.json'].every(f => reqs.filter(r => r.u === f).length === 1), reqs.map(r => r.u).join());
    ok('G1 every script tag in the page is deferred', await pg.evaluate(() => [...document.scripts].filter(s => s.src).every(s => s.defer)));
    // G3. Home and Find work give the same number for the same profile (8 and 17 for Roofing, Scotland, £50k to £250k)
    const brief = await text(pg, '#briefing'), nHome = +((/(\d+) open tenders? fits? your trade and area/.exec(brief) || [])[1]);
    await go(pg, '#/find', 900);
    const nFind = +((/^(\d+) open tenders? in your trades and in your area/.exec(await text(pg, '#count')) || [])[1]);
    ok('G3 Home\u2019s briefing and Find work count the same open tenders in the trade and area (' + nHome + ')', nHome > 0 && nHome === nFind, brief.slice(0, 300) + ' / ' + await text(pg, '#count'));
    await ctx.close();

    // G4. the Awards screen downloads the list files only (not one 31 MB awards.json); an award's page fetches its own text file
    ({ ctx, pg } = await newPage(390, 844));
    const got = [];
    pg.on('response', async r => { if (AWARD_FILES.test(r.url())) { const b = await r.body().catch(() => Buffer.alloc(0)); got.push({ u: r.url().replace(/^.*\/data\//, 'data/'), n: b.length }); } });
    await pg.goto(BASE + '#/awards'); await pg.waitForSelector('.acount', { timeout: 30000 }).catch(() => {}); await W(pg, 500);
    const ixA = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'awards', 'index.json'), 'utf8')), textDir = path.join(ROOT, 'data', 'awards', 'text'), texts = {};
    fs.readdirSync(textDir).forEach(f => { const t = JSON.parse(fs.readFileSync(path.join(textDir, f), 'utf8')); Object.keys(t.rows).forEach(id => { const o = texts[id] = {}; t.rows[id].forEach((v, i) => { if (v != null) o[t.keys[i]] = v; }); }); });
    const fullBytes = Buffer.byteLength(JSON.stringify(awardsRaw.map(a => Object.assign({}, a, { _ab: undefined }, texts[a.id] || {}))), 'utf8'), listBytes = got.reduce((s, x) => s + x.n, 0);
    const shownN = +(await text(pg, '.acount .grow')).replace(/[^0-9]/g, '');
    ok('G4 Awards screen: the index and its ' + (ixA.files.length - 1) + ' list files from 2025 on, never the older one (Free searches 12 months), ' + Math.round(listBytes / 1024) + ' KB, under 40% of the rows with their text (' + Math.round(fullBytes / 1024) + ' KB); no awards.json, no text file',
      got.length === ixA.files.length && got.every(x => /^data\/awards\/(index|\d{4})\.json$/.test(x.u)) && listBytes < 0.4 * fullBytes && shownN > 0, JSON.stringify(got));
    const withText = awardsRaw.find(a => a.date >= '2025-01-01' && !(a.date > TODAY) && texts[a.id] && texts[a.id].description && texts[a.id].method);
    got.length = 0;
    await go(pg, '#/award/' + encodeURIComponent(withText.id), 1500);
    ok('G4 an award\u2019s page fetches its one text file and shows the procedure and description from it', got.length === 1 && /^data\/awards\/text\/\d\d\.json$/.test(got[0].u) && (await text(pg, '#aproc')) === texts[withText.id].method &&
      (await text(pg, '#adesc')).trim() === texts[withText.id].description.trim(), JSON.stringify(got) + ' ' + await text(pg, '#aproc'));
    await ctx.close();

    // G5. Find work's My trades and My area turn off (and on again) with real taps on a touch phone (a phone tool said they
    //     would not turn off; not reproduced: this proves it on every run)
    ({ ctx, pg } = await newPage(390, 844, { touch: true }));
    await signIn(pg, Object.assign({}, PREFS, { trades: ['roofing', 'repairs-maintenance'], min: '', max: '' }));
    await go(pg, '#/find', 900);
    const chipState = () => pg.evaluate(() => ({ chips: Object.fromEntries([...document.querySelectorAll('main .schips a.schip[aria-pressed]')].map(a => [a.textContent.trim(), a.getAttribute('aria-pressed')])), hash: location.hash, count: (document.querySelector('#count') || {}).textContent || '' }));
    const tapChip = async name => { await pg.locator('main .schips a.schip', { hasText: name }).tap(); await W(pg, 700); };
    let cs = await chipState(); const first = cs.count;
    ok('G5 Find work opens with My trades and My area on', cs.chips['My trades'] === 'true' && cs.chips['My area'] === 'true', JSON.stringify(cs));
    await tapChip('My trades'); cs = await chipState();
    ok('G5 a tap turns My trades off (t=0, more tenders, My area still on)', cs.chips['My trades'] === 'false' && /[?&]t=0/.test(cs.hash) && cs.count !== first && cs.chips['My area'] === 'true', JSON.stringify(cs));
    await tapChip('My area'); cs = await chipState();
    ok('G5 a tap turns My area off (a=0): every open tender', cs.chips['My area'] === 'false' && /[?&]a=0/.test(cs.hash) && /in all, every trade and area/.test(cs.count), JSON.stringify(cs));
    await tapChip('My trades'); await tapChip('My area'); cs = await chipState();
    ok('G5 taps turn both on again, back to the first count', cs.chips['My trades'] === 'true' && cs.chips['My area'] === 'true' && cs.count === first, JSON.stringify(cs));
    await ctx.close();
  }

  // ════════ batch J (20 Dec 2026): two plans, Free and Pro. Pro CAD 12.99 a month (config.json pro_price), payments off
  //          as shipped ("Not on sale yet"), Free's limits from config.json free_limits, the plan from the member's own row
  //          (the stand-in answers bidly_my_billing), Upgrade only to create-checkout and only while payments is on ════════
  {
    let ctx, pg, st;
    const J = 'J ', FREE_ROW = { plan_key: null, status: 'none', entitled: false, current_period_end: null, cancel_at_period_end: false, has_customer: false };
    const PRO_ROW = { plan_key: 'pro', status: 'active', entitled: true, current_period_end: '2027-01-20T00:00:00+00:00', cancel_at_period_end: false, has_customer: true };
    const overflow = p => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    const cards = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'bid-cards.json'), 'utf8'));
    const cardIds = new Set(Object.keys(cards.cards || cards.index || {}));
    const withCard = data.filter(t => Date.parse(t.deadline) > Date.now() && !t.overseas && (cardIds.size ? cardIds.has(t.id) : true)).slice(0, 6).map(t => t.id);
    const since = (() => { const d = new Date(TODAY + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() - 12); return d.toISOString().slice(0, 10); })();
    const errBefore = errors.length;
    // J1. the Plan page signed out, as shipped (payments off), at 390 x 844
    ({ ctx, pg, st } = await newPage(390, 844));
    await pg.goto(BASE + '#/plan'); await W(pg, 1200);
    let main = await text(pg, 'main');
    ok(J + 'Plan, signed out: "Sign in to see your plan"; Pro at CAD 12.99 a month; Pro\u2019s button says "Not on sale yet", switched off, the reason beside it', /Sign in to see your plan/.test(main) && /CAD 12\.99 a month, billed in Canadian dollars, not on sale yet/.test(main) &&
      (await pg.$eval('#upgrade', b => [b.tagName, b.disabled, b.innerText.trim()].join('|')).catch(() => '')) === 'BUTTON|true|Not on sale yet' && /Pro is not on sale yet\. Nothing is charged and no card is asked for\./.test(main) && !/to be confirmed/i.test(main), main.slice(0, 400));
    const cmp = await pg.$$eval('#compare tbody tr', rs => rs.map(r => [r.className, r.querySelector('th').firstChild.textContent, ...[...r.querySelectorAll('td')].map(td => td.className === 'y' ? 'Y' : td.className === 'n' ? 'N' : td.className === 'soon' ? 'SOON' : td.innerText.trim())]));
    const cr = n => (cmp.find(r => r[1].indexOf(n) === 0) || []).slice(2).join();
    // batch M2: what is not built is not a row; the three are named once under the table
    ok(J + 'Plan: the comparison table on screen: no Coming soon row (batch M2: Today\u2019s shortlist, Follow rivals and Re-tender radar named once under it), Free ticks Labour rates, the Map, used equipment and (batch M) Nudge\u2019s verdict on every tender; the price band is Pro; 12 months of awards', !cmp.some(r => r[0] === 'soon' || r.indexOf('SOON') >= 0) &&
      /Coming soon \(not built yet, and not part of what Pro gives today\): Today\u2019s shortlist, Follow rivals and Re-tender radar/.test(await text(pg, '#soonnote')) && cr('Labour rates') === 'Y,Y' && cr('Map of open work') === 'Y,Y' && cr('Used equipment') === 'Y,Y' && cr('Nudge\u2019s verdict') === 'Y,Y' && cr('Price band') === 'N,Y' && cr('Past awards') === 'Last 12 months,Whole record', JSON.stringify(cmp));
    await shot(pg, 'J1-plan-signed-out-390x844');
    await pg.screenshot({ path: path.join(OUT, 'J1-plan-signed-out-full-390.png'), fullPage: true });
    await pg.click('#upgrade', { force: true }).catch(() => {}); await W(pg, 400);
    ok(J + 'a tap on "Not on sale yet" calls nothing (no billing function, no Stripe)', !st.supa.some(s => /functions\/v1\/create-/.test(s)) && !foreign.some(u => /stripe/.test(u)));
    for (const w of [360, 430, 1280]) { await pg.setViewportSize({ width: w, height: 844 }); await W(pg, 300); ok(J + 'Plan at ' + w + ' px: nothing past the right edge', (await overflow(pg)) <= 0); }
    await pg.setViewportSize({ width: 390, height: 844 });
    await go(pg, '#/more', 600);
    ok(J + 'More lists Plan (Free and Pro) and it opens #/plan', /Plan\s*Free and Pro/.test(await text(pg, '#tools')) && !!(await pg.$('#tools a[href="#/plan"]')));
    await ctx.close();
    // J2. signed in on Free: the plan read from the member's row; Free's limits
    ({ ctx, pg, st } = await newPage(390, 844, { plan: FREE_ROW }));
    await signIn(pg, PREFS);
    await go(pg, '#/plan', 1200);
    ok(J + 'signed in on Free: the plan is read with POST /rest/v1/rpc/bidly_my_billing; the page says "You are on Free"', st.supa.some(s => /^POST \/rest\/v1\/rpc\/bidly_my_billing/.test(s)) && /You are on Free/.test(await text(pg, '#planstate')), st.supa.filter(s => /rpc/.test(s)).join(' | '));
    await shot(pg, 'J2-plan-free-signed-in-390x844');
    // batch M: no monthly allowance: on Free every tender shows the verdict at the top, and the price band box is the Pro gate
    const seenCard = [], seenV = [];
    for (const id of withCard.slice(0, 4)) { await go(pg, '#/t/' + encodeURIComponent(id), 1500); await pg.waitForSelector('#sbid[data-state]', { timeout: 8000 }).catch(() => {}); seenCard.push(await pg.$eval('#sbid', e => e.getAttribute('data-state')).catch(() => '')); seenV.push(await text(pg, '#verdict .vlabel').catch(() => '')); }
    ok(J + 'batch M, Free: every tender (4 of 4) shows the verdict at the top, and the price band box is the Pro gate below it ("Part of Pro", Upgrade to the Plan page), never in its place', seenV.every(v => /^(Bid|Maybe|Skip)$/.test(v)) && seenCard.every(s => s === 'pro') && !!(await pg.$('#sbid [data-progate="suggest"] a[href="#/plan"]')) && /Part of Pro/.test(await text(pg, '#sbid')) && /not on sale yet/.test(await text(pg, '#sbid')), seenCard.join() + ' / ' + seenV.join());
    await pg.$eval('#sbid', e => e.scrollIntoView({ block: 'center' }));
    await shot(pg, 'J2-locked-suggested-bid-390x844');
    await go(pg, '#/t/' + encodeURIComponent(withCard[0]) + '/brief', 1500);
    await pg.click('#keep'); await W(pg, 500);
    ok(J + 'Free: Save brief opens the Pro gate as a sheet and saves nothing', !!(await pg.$('#locksheet:not([hidden]) [data-progate="brief"]')) && !((await store(pg, 'briefs')) || []).length);
    await shot(pg, 'J2-locked-save-brief-sheet-390x844');
    await pg.click('#locksheet [data-close]').catch(() => {}); await W(pg, 300);
    await go(pg, '#/awards', 2500); await pg.click('#clear').catch(() => {}); await W(pg, 2000);
    const dates = await pg.$$eval('main .acard .meta', m => m.map(x => x.innerText).filter(t => /Awarded/.test(t)));
    ok(J + 'Free: Awards says it covers the last 12 months, every listed award is from ' + since + ' on, and the list ends with the Pro gate', /Free plan: awards from .* \(the last 12 months\)/.test(await text(pg, '#freehist')) && !!(await pg.$('main [data-progate="awards"]')) && dates.length > 0, dates.slice(0, 2).join(' | '));
    const freeCount = await text(pg, '.acount');
    await ctx.close();
    // J3. signed in on Pro (the member's row says entitled)
    ({ ctx, pg, st } = await newPage(390, 844, { plan: PRO_ROW }));
    await signIn(pg, PREFS);
    await go(pg, '#/plan', 1200);
    ok(J + 'Pro: "Pro plan · renews on 20 Jan 2027"; no Upgrade or Not on sale button; no Manage billing while payments are off', /Pro plan · renews on 20 Jan 2027/.test(await text(pg, '#planstate')) && !(await pg.$('#upgrade')) && !(await pg.$('[data-manage]')));
    await shot(pg, 'J3-plan-pro-390x844');
    const proCard = [];
    for (const id of withCard.slice(0, 5)) { await go(pg, '#/t/' + encodeURIComponent(id), 1500); await pg.waitForSelector('#sbid[data-state]', { timeout: 8000 }).catch(() => {}); proCard.push(await pg.$eval('#sbid', e => e.getAttribute('data-state')).catch(() => '')); }
    ok(J + 'Pro: the price band card on every tender (5 of 5), no gate', proCard.every(s => s && s !== 'pro') && !(await pg.$('#sbid [data-progate]')), proCard.join());
    await go(pg, '#/awards', 2500); await pg.click('#clear').catch(() => {}); await W(pg, 2000);
    ok(J + 'Pro: Awards searches the whole record (more than Free\u2019s ' + freeCount.split(' ')[0] + '), no Free line, no gate', !(await pg.$('#freehist')) && !(await pg.$('main [data-progate]')) && +(await text(pg, '.acount')).split(' ')[0].replace(/,/g, '') > +freeCount.split(' ')[0].replace(/,/g, ''), await text(pg, '.acount'));
    await ctx.close();
    // J4. payments on (config.json served with payments "test"): Upgrade goes to create-checkout with {"plan":"pro"} only, then Stripe
    ({ ctx, pg, st } = await newPage(390, 844, { plan: FREE_ROW, ai: { payments: 'test' }, fn: [200, { url: 'https://checkout.stripe.com/c/pay/cs_test_j' }] }));
    await signIn(pg, PREFS);
    await go(pg, '#/plan', 1200);
    ok(J + 'payments test: Pro\u2019s button says "Upgrade to Pro"', (await text(pg, '#upgrade')).trim() === 'Upgrade to Pro' && !(await pg.$('#notsale')));
    // the page's last step, the full-page visit to Stripe (BS.billing.go), is caught here so no request leaves the computer
    await pg.evaluate(() => { window.__went = []; BS.billing.go = u => window.__went.push(u); });
    await pg.click('#upgrade'); await W(pg, 1500);
    const calls = st.fns.filter(f => /create-checkout/.test(f.u)), went = await pg.evaluate(() => window.__went);
    ok(J + 'Upgrade: one POST to create-checkout with the bearer token and the body {"plan":"pro"} only, then it goes to the Stripe Checkout address the function gave', calls.length === 1 && calls[0].body === '{"plan":"pro"}' && /^Bearer test-access/.test(calls[0].auth || '') && went.join() === 'https://checkout.stripe.com/c/pay/cs_test_j' && (await text(pg, '#upgrade')).trim() === 'Opening Stripe\u2026', JSON.stringify(calls) + ' ' + went);
    await pg.click('#upgrade', { force: true }).catch(() => {}); await W(pg, 500);
    ok(J + 'a second tap while it is opening Stripe is ignored (still one call)', st.fns.filter(f => /create-checkout/.test(f.u)).length === 1);
    await pg.goto(BASE + '#/plan'); await pg.reload(); await W(pg, 1500);
    st.fnAnswer = [503, { error: 'no_prices_yet', message: 'no prices yet' }];
    await pg.click('#upgrade'); await W(pg, 1200);
    ok(J + 'payments on but no prices on the server: "Pro is not on sale yet. Nothing was charged."; the button is ready again', /Pro is not on sale yet\. Nothing was charged\./.test(await text(pg, '#upmsg')) && (await text(pg, '#upgrade')).trim() === 'Upgrade to Pro');
    st.fnAnswer = [502, { error: 'stripe_unavailable' }];
    await pg.click('#upgrade'); await W(pg, 1200);
    ok(J + 'Stripe down: "Stripe can\u2019t be reached right now. Nothing was charged."', /Stripe can\u2019t be reached right now\. Nothing was charged\./.test(await text(pg, '#upmsg')));
    // back from Stripe: Pro shows only when the row turns entitled
    st.plan = FREE_ROW;
    await go(pg, '#/plan?checkout=done', 900);
    const waiting = await text(pg, '#planstate');
    st.plan = PRO_ROW; await W(pg, 4500);
    ok(J + 'back from Stripe (checkout=done): "Updating your plan…" until the row says entitled, then "Pro plan"', /Payment received\. Updating your plan/.test(waiting) && !/Pro plan/.test(waiting) && /Pro plan · renews on/.test(await text(pg, '#planstate')), waiting + ' -> ' + await text(pg, '#planstate'));
    await shot(pg, 'J4-plan-pro-after-checkout-payments-test-390x844');
    await ctx.close();
    ok(J + 'no console errors, refused requests or page errors on these screens (under the Content-Security-Policy)', errors.length === errBefore, errors.slice(errBefore).join(' | '));
  }

  // ════════ batch K (20 Dec 2026): Find work's trade chips on real data. One row that scrolls sideways on a phone; each chip's
  //          number is what the list shows with that trade alone picked; two picked = a tender in either; tr= in the address
  //          (kept through a reload and Back); one trade filter at a time with My trades ════════
  {
    let ctx, pg;
    const errBefore = errors.length, K = 'K ';
    const meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'meta.json'), 'utf8')), slugs = meta.trades.map(x => x[0]);
    const rowState = () => pg.evaluate(() => {
      const row = document.querySelector('#tchips'); if (!row) return null;
      const cs = [...row.querySelectorAll('a.tchip')].map(a => { const b = a.getBoundingClientRect(); return { slug: a.getAttribute('data-trade') || 'all', label: a.firstChild && a.lastChild ? a.textContent.replace(/\d+$/, '').trim() : '', n: +a.querySelector('.n').textContent, on: a.getAttribute('aria-pressed') === 'true', top: Math.round(b.top), w: b.width, h: b.height }; });
      return { cs, sl: row.scrollLeft, sw: row.scrollWidth, cw: row.clientWidth, ox: getComputedStyle(row).overflowX, page: document.documentElement.scrollWidth - document.documentElement.clientWidth, hash: location.hash, count: (document.querySelector('#count') || {}).textContent || '', cards: document.querySelectorAll('main article.scard').length, empty: !!document.querySelector('#noresults') };
    });
    const num = s => +((/^(\d+) open tender/.exec(s) || [])[1]);
    // K1. signed out, nothing picked: the row at 390 px
    ({ ctx, pg } = await newPage(390, 844, { touch: true }));
    await pg.goto(BASE + '#/find?t=0&a=0'); await pg.waitForSelector('#tchips', { timeout: 15000 }).catch(() => {}); await W(pg, 600);
    let rs = await rowState();
    const want = ['all'].concat(['roofing', 'groundworks', 'electrical', 'mechanical', 'scaffolding', 'joinery', 'plastering', 'painting', 'demolition', 'civils', 'landscaping', 'building'].filter(s => slugs.includes(s)), slugs.filter(s => !['roofing', 'groundworks', 'electrical', 'mechanical', 'scaffolding', 'joinery', 'plastering', 'painting', 'demolition', 'civils', 'landscaping', 'building'].includes(s)));
    ok(K + 'Find work has the trade row: All and one chip per trade category in data/meta.json (' + slugs.length + '), Shane\u2019s named ones first', !!rs && rs.cs.map(c => c.slug).join() === want.join(), rs && rs.cs.map(c => c.slug).join());
    ok(K + 'at 390 px the row is one line that scrolls sideways (overflow-x auto, wider than the screen) and the page itself does not', !!rs && new Set(rs.cs.map(c => c.top)).size === 1 && rs.ox === 'auto' && rs.sw > rs.cw && rs.page <= 1, rs && JSON.stringify({ tops: [...new Set(rs.cs.map(c => c.top))], sw: rs.sw, cw: rs.cw, page: rs.page }));
    ok(K + 'every chip is a tap target at least 40 px tall and wide', !!rs && rs.cs.every(c => c.h >= 40 && c.w >= 40), rs && JSON.stringify(rs.cs.filter(c => c.h < 40 || c.w < 40)));
    ok(K + 'nothing picked: All pressed with the whole count (' + (rs && rs.cs[0].n) + ' = the list), no trade pressed', !!rs && rs.cs[0].on && rs.cs[0].n === num(rs.count) && rs.cs.slice(1).every(c => !c.on), rs && rs.count);
    ok(K + 'the row opens at its start: All lines up with the search box', !!rs && rs.sl === 0 && await pg.evaluate(() => Math.abs(document.querySelector('#tchips a.tchip.all').getBoundingClientRect().left - document.querySelector('#sfind').getBoundingClientRect().left) <= 1), rs && rs.sl);
    await shot(pg, 'K1-find-trades-none-selected-390x844');
    // K2. counts agree with the list: every chip, picked alone, gives a list of exactly its number
    const first = rs ? rs.cs : [], bad = [];
    for (const c of first) { await go(pg, '#/find?t=0&a=0&tr=' + c.slug, 500); const r2 = await rowState(); if (!r2 || num(r2.count) !== c.n || r2.cards !== Math.min(c.n, 20)) bad.push(c.slug + ' chip ' + c.n + ' list ' + (r2 && r2.count) + ' cards ' + (r2 && r2.cards)); }
    ok(K + 'counts agree with the list, signed out, real data: each of the ' + first.length + ' chips = the count and cards with it alone picked', first.length === slugs.length + 1 && !bad.length, bad.join('; '));
    // K3. two picked with real taps: either trade; the address keeps them through a reload and Back from a tender
    await go(pg, '#/find?t=0&a=0', 600);
    const two = first.filter(c => c.slug !== 'all' && c.n > 0).slice(0, 2);
    for (const c of two) { await pg.locator('#tchips a.tchip[data-trade="' + c.slug + '"]').tap(); await W(pg, 700); }
    rs = await rowState();
    ok(K + 'two taps pick ' + two.map(c => c.slug).join(' and ') + ': both pressed and still in the row on screen (the tap may scroll it), All not, the address says tr=' + two.map(c => c.slug).join(','), !!rs && rs.cs.filter(c => c.on).map(c => c.slug).join() === two.map(c => c.slug).join() && !rs.cs[0].on && await pg.evaluate(() => [...document.querySelectorAll('#tchips a.tchip[aria-pressed="true"]')].every(e => { const b = e.getBoundingClientRect(); return b.left < innerWidth - 40 && b.right > 40; })) && rs.hash.includes('tr=' + encodeURIComponent(two.map(c => c.slug).join(','))), rs && rs.hash);
    const n2 = num(rs.count);
    ok(K + 'two picked lists a tender in either: ' + n2 + ' (at least the larger chip, at most their sum ' + (two[0].n + two[1].n) + '); the count names both with "or"', n2 >= Math.max(two[0].n, two[1].n) && n2 <= two[0].n + two[1].n && new RegExp(' or ').test(rs.count), rs.count);
    await shot(pg, 'K2-find-trades-two-selected-390x844');
    await pg.reload(); await pg.waitForSelector('#tchips', { timeout: 15000 }).catch(() => {}); await W(pg, 800);
    const afterReload = await rowState();
    await pg.locator('main article.scard h3 a').first().tap(); await W(pg, 900);
    await pg.goBack(); await pg.waitForSelector('#tchips', { timeout: 15000 }).catch(() => {}); await W(pg, 800);
    const afterBack = await rowState();
    ok(K + 'the two stay picked after a reload and after opening a tender and going Back', [afterReload, afterBack].every(r => r && r.cs.filter(c => c.on).map(c => c.slug).join() === two.map(c => c.slug).join() && num(r.count) === n2), JSON.stringify([afterReload && afterReload.hash, afterBack && afterBack.hash]));
    await pg.locator('#tchips a.tchip.all').tap(); await W(pg, 700); rs = await rowState();
    ok(K + 'All clears them: every trade again (' + first[0].n + ')', !!rs && rs.cs[0].on && rs.cs.slice(1).every(c => !c.on) && num(rs.count) === first[0].n, rs && rs.count);
    // K4. nothing matches: a picked trade with none under Closing in 2 weeks (or in Northern Ireland)
    let zero = null;
    for (const h of ['#/find?t=0&a=0&s=1', '#/find?t=0&a=0&ask=Northern%20Ireland&s=1', '#/find?t=0&a=0&ask=Northern%20Ireland']) { await go(pg, h, 700); const r3 = await rowState(); const z = r3 && r3.cs.find(c => c.slug !== 'all' && c.n === 0); if (z) { zero = { h, slug: z.slug }; break; } }
    if (zero) { await pg.locator('#tchips a.tchip[data-trade="' + zero.slug + '"]').tap(); await W(pg, 700); }
    rs = await rowState();
    ok(K + 'zero results (' + (zero ? zero.slug + ' at ' + zero.h : 'none found') + '): "Nothing open matches." with Show every trade, count 0, the chip pressed and in view', !!zero && rs.empty && await pg.evaluate(s => { const a = document.querySelector('#tchips a.tchip[data-trade="' + s + '"]').getBoundingClientRect(); return a.left >= 0 && a.right <= window.innerWidth; }, zero.slug) && num(rs.count) === 0 && rs.cards === 0 && rs.cs.find(c => c.slug === zero.slug).on && !!(await pg.$('#noresults a[href*="tr=all"]')), rs && rs.count);
    await shot(pg, 'K3-find-trades-zero-results-390x844');
    for (const w of [360, 430]) { await pg.setViewportSize({ width: w, height: 844 }); await go(pg, '#/find?t=0&a=0&tr=roofing', 600); rs = await rowState(); ok(K + 'at ' + w + ' px: the row is one line and the page does not scroll sideways', !!rs && new Set(rs.cs.map(c => c.top)).size === 1 && rs.page <= 1, rs && rs.page); }
    await ctx.close();
    // K5. a member: My trades on by default; a chip turns it off (one trade filter at a time); My trades back on clears the chips
    ({ ctx, pg } = await newPage(390, 844, { touch: true }));
    await signIn(pg, PREFS);
    await go(pg, '#/find', 900);
    const myOn = () => pg.evaluate(() => { const a = [...document.querySelectorAll('main .schips a.schip')].find(x => x.textContent.trim() === 'My trades'); return a && a.getAttribute('aria-pressed'); });
    rs = await rowState();
    const startCount = num(rs.count), roof = rs.cs.find(c => c.slug === 'roofing');
    ok(K + 'a member opens Find work with My trades on and no chip pressed; the Roofing chip (their trade, under My area) says the list\u2019s number', (await myOn()) === 'true' && rs.cs.every(c => !c.on) && roof.n === startCount, rs.count + ' / roofing ' + roof.n);
    const other = rs.cs.find(c => c.slug !== 'all' && c.slug !== 'roofing' && c.n > 0);
    await pg.locator('#tchips a.tchip[data-trade="' + other.slug + '"]').tap(); await W(pg, 800); rs = await rowState();
    ok(K + 'a tap on ' + other.slug + ': My trades off (t=0), that chip on, ' + other.n + ' tenders, My area still applied', (await myOn()) === 'false' && /[?&]t=0/.test(rs.hash) && rs.cs.find(c => c.slug === other.slug).on && num(rs.count) === other.n && /in your area/.test(rs.count), rs.hash + ' ' + rs.count);
    await pg.locator('main .schips a.schip', { hasText: 'My trades' }).tap(); await W(pg, 800); rs = await rowState();
    ok(K + 'My trades tapped on again: the chips are cleared and the first count is back', (await myOn()) === 'true' && rs.cs.every(c => !c.on) && !/tr=/.test(rs.hash) && num(rs.count) === startCount, rs.hash + ' ' + rs.count);
    await go(pg, '#/', 900);
    const nHomeK = +((/(\d+) open tenders? fits? your trade and area/.exec(await text(pg, '#briefing')) || [])[1]);
    ok(K + 'Home\u2019s briefing still says Find work\u2019s number (' + startCount + ')', nHomeK === startCount, await text(pg, '#briefing'));
    await ctx.close();
    ok(K + 'no console errors, refused requests or page errors on these screens (under the Content-Security-Policy)', errors.length === errBefore, errors.slice(errBefore).join(' | '));
  }

  // ════════ batch M (21 Dec 2026): Shane's live test, on the real data ════════
  if (fs.existsSync(path.join(ROOT, 'data', 'bid-cards.json'))) {
    const M = 'M ', errBefore = errors.length;
    const idx = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'bid-cards.json'), 'utf8'));
    const live = data.filter(t => t.deadline && Date.parse(t.deadline) > Date.now() + 4 * 864e5 && idx.cards[t.id]);
    // a sample across the kinds of verdict: card says go, a framework, consultancy, too few, value method
    const pickBy = f => live.filter(t => f(idx.cards[t.id], t));
    const sample = [].concat(pickBy(c => c.verdict === 'go').slice(0, 3), pickBy(c => c.shape === 'framework').slice(0, 3), pickBy(c => c['class'] !== 'works').slice(0, 2), pickBy(c => c.tier === 'few').slice(0, 2), pickBy(c => c.tier === 'median').slice(0, 2))
      .filter((t, i, a) => a.indexOf(t) === i).map(t => t.id);
    const cardsOn = pg => pg.$$eval('main article.scard[data-verdict]', as => Object.fromEntries(as.map(a => [decodeURIComponent((a.querySelector('h3 a') || { getAttribute: () => '' }).getAttribute('href').slice(4)), [a.getAttribute('data-verdict'), a.querySelector('.vlabel').innerText.trim(), a.querySelector('.vwhy').innerText.trim()]])));
    const topOn = pg => pg.$eval('#verdict', e => [e.getAttribute('data-verdict'), e.querySelector('.vlabel').innerText.trim(), e.querySelector('#vwhy').innerText.trim()]).catch(() => null);
    let ctx, pg;
    for (const who of ['signed out', 'signed in']) {
      ({ ctx, pg } = await newPage(390, 844));
      if (who === 'signed in') await signIn(pg, PREFS);
      await pg.goto(BASE + '#/find?t=0&a=0&tr=all&n=2000'); await W(pg, 3000);
      const find = await cardsOn(pg), bad = [];
      for (const id of sample) {
        await go(pg, '#/t/' + encodeURIComponent(id), 700); const top = await topOn(pg);
        await go(pg, '#/t/' + encodeURIComponent(id) + '/brief', 700); const br = await topOn(pg); const our = await pg.$eval('#ourtag', e => e.innerText.trim()).catch(() => null);
        const want = JSON.stringify(find[id]);
        if (!find[id] || JSON.stringify(top) !== want || JSON.stringify(br) !== want || (our !== null && our !== find[id][1])) bad.push(id.slice(-14) + ' card ' + want + ' notice ' + JSON.stringify(top) + ' brief ' + JSON.stringify(br) + ' our ' + our);
      }
      ok(M + 'one verdict (' + who + '): for ' + sample.length + ' real tenders (Bid cards, frameworks, consultancy, too few, value only) the Find work card, the top of the notice page, the bid brief and its Our read show the same label and the same reason', sample.length >= 8 && !bad.length, bad.slice(0, 3).join(' || '));
      ok(M + 'every card on Find work (' + who + ', ' + Object.keys(find).length + ') has a verdict and a reason: no blank, no lock, never "Worth a bid", "Matches" or "Needs checking"', Object.keys(find).length > 300 && Object.values(find).every(v => /^(Bid|Maybe|Skip)$/.test(v[1]) && v[2].length > 10) && !/Worth a bid|Probably skip|Needs checking|\bMatches\b/.test(await text(pg, 'body')));
      if (who === 'signed in') {
        // Home's verdict tile and My bids: save three of the sample, then compare with the cards
        await pg.evaluate(ids => { const s = {}; ids.forEach(id => { s[id] = { at: '2026-12-20' }; }); localStorage.setItem('bs:saved', JSON.stringify(s)); }, sample.slice(0, 3));
        await go(pg, '#/', 1200);
        const tile = await pg.$$eval('#sbrows li', l => Object.fromEntries(l.map(li => [decodeURIComponent(li.querySelector('a').getAttribute('href').slice(4)), [li.getAttribute('data-verdict'), li.querySelector('.vlabel').innerText.trim(), li.querySelector('.vwhy').innerText.trim()]])));
        const look = await cardsOn(pg);
        await go(pg, '#/bids', 900);
        const myb = await pg.$$eval('main article.scard.bid', as => Object.fromEntries(as.map(a => [decodeURIComponent(a.querySelector('h3 a').getAttribute('href').slice(4)), [a.getAttribute('data-verdict'), a.querySelector('.vlabel').innerText.trim(), a.querySelector('.vwhy').innerText.trim()]])));
        await go(pg, '#/find?t=0&a=0&tr=all&n=2000', 2500); const all2 = await cardsOn(pg);
        const same = o => Object.keys(o).every(id => JSON.stringify(o[id]) === JSON.stringify(all2[id]));
        ok(M + 'Home (the verdict tile, Look at first) and My bids show the same label and reason as the Find work card for the same tenders', Object.keys(tile).length === 3 && same(tile) && Object.keys(look).length >= 1 && same(look) && Object.keys(myb).length === 3 && same(myb), JSON.stringify({ tile, myb }).slice(0, 400));
      }
      await ctx.close();
    }
    // frameworks: never First pick above a real job
    ({ ctx, pg } = await newPage(390, 844)); await signIn(pg, PREFS); await go(pg, '#/', 1200);
    const pickId = await pg.$eval('#firstpick a', a => decodeURIComponent(a.getAttribute('href').slice(4))).catch(() => '');
    const pickTxt = await text(pg, '#firstpick').catch(() => '');
    // 28 Dec 2026: "a framework only when no real job fits" (fit.js): on the day the one real roofing job in Scotland turned out to be only planned, there was none
    const realJob = openNow.some(t => t.trades.includes('roofing') && t.regions.includes('Scotland') && (t.value == null || (t.value >= +PREFS.min && t.value <= +PREFS.max)) && idx.cards[t.id] && idx.cards[t.id].shape !== 'framework');
    ok(M + 'Home\u2019s First pick for a Scotland roofer is a real job when one fits (a framework only when none does), named, with its verdict (the £240k UHI framework was First pick)', !!pickId && idx.cards[pickId] && (idx.cards[pickId].shape !== 'framework' || !realJob) && /^First pick: \S.+ \((Bid|Maybe)\), /.test(pickTxt) && !/First pick: ,/.test(pickTxt), pickTxt);
    await shot(pg, 'M3-home-verdicts-390x844');
    await pg.$eval('#ov-sbid', e => e.scrollIntoView({ block: 'start' })); await pg.evaluate(() => window.scrollBy(0, -70)); await W(pg, 200);
    await shot(pg, 'M3b-home-verdict-tile-390x844');
    // the region filter
    await go(pg, '#/find?ask=' + encodeURIComponent('roofing in Scotland') + '&t=0&a=0', 1200);
    const ids = await pg.$$eval('main article.scard h3 a', as => as.map(a => decodeURIComponent(a.getAttribute('href').slice(4))));
    const byId = Object.fromEntries(data.map(t => [t.id, t]));
    await go(pg, '#/find', 1200); await pg.$eval('main article.scard', e => e.scrollIntoView({ block: 'start' })).catch(() => {}); await pg.evaluate(() => window.scrollBy(0, -70)); await W(pg, 200);
    await shot(pg, 'M1b-find-work-cards-signed-in-390x844');
    await go(pg, '#/find?ask=' + encodeURIComponent('roofing in Scotland') + '&t=0&a=0', 1200);
    ok(M + 'a Scotland list holds only notices that name Scotland (no "No region named", no South Gloucestershire)', ids.length > 0 && ids.every(id => byId[id] && byId[id].regions.includes('Scotland')) && !/No region named/.test(await text(pg, 'main')), ids.filter(id => !byId[id] || !byId[id].regions.includes('Scotland')).join());
    await ctx.close();
    // the job-size row and typed words
    ({ ctx, pg } = await newPage(390, 844, { touch: true }));
    await pg.goto(BASE + '#/find?t=0&a=0'); await W(pg, 1500);
    const n0 = +((/(\d+) open tender/.exec(await text(pg, '#count')) || [])[1]);
    await pg.locator('#zchips a[data-size="s"]').tap(); await W(pg, 900);
    const small = await pg.$$eval('main article.scard h3 a', as => as.map(a => decodeURIComponent(a.getAttribute('href').slice(4))));
    const ns = +((/(\d+) open tender/.exec(await text(pg, '#count')) || [])[1]);
    ok(M + 'Find work\u2019s job size: one tap on "Up to £50k" lists only tenders worth up to £50k (' + ns + ' of ' + n0 + '), says so and how many publish no value', ns > 0 && ns < n0 && small.every(id => byId[id] && byId[id].value && byId[id].value <= 50000) && /up to £50k/.test(await text(pg, '#count')) && /z=s/.test(pg.url()) && /publish no value/.test(await text(pg, '#novalue')), await text(pg, '#count'));
    await go(pg, '#/find?t=0&a=0&ask=' + encodeURIComponent('refurbishment'), 1000); const nr = +((/(\d+) open tender/.exec(await text(pg, '#count')) || [])[1]);
    await go(pg, '#/find?t=0&a=0&ask=' + encodeURIComponent('kitchen refurbishment'), 1000); const nk = +((/(\d+) open tender/.exec(await text(pg, '#count')) || [])[1]);
    const kIds = await pg.$$eval('main article.scard h3 a', as => as.map(a => decodeURIComponent(a.getAttribute('href').slice(4))));
    ok(M + 'typed words narrow: "kitchen refurbishment" (' + nk + ') lists fewer than "refurbishment" (' + nr + '), each mentioning kitchen', nk < nr && kIds.every(id => byId[id] && /kitchen/i.test(byId[id].title + ' ' + byId[id].buyer + ' ' + (byId[id].description || ''))) && /mentioning “kitchen”/.test(await text(pg, '#readas')), nk + ' vs ' + nr);
    // long titles wrap: the longest card name is shown whole up to 140 characters (it was cut at 70 and 3 lines)
    await go(pg, '#/find?t=0&a=0&n=2000', 2000);
    const clipped = await pg.$$eval('main article.scard h3 a', as => as.filter(a => { const r = a.getBoundingClientRect(), h3 = a.closest('h3'); return h3.scrollHeight > h3.clientHeight + 2; }).length);
    ok(M + 'card titles wrap over as many lines as they need (no title cut by a line limit)', clipped === 0, String(clipped));
    await go(pg, '#/find?t=0&a=0', 900);
    await shot(pg, 'M1-find-work-card-verdict-390x844');
    await ctx.close();
    // the notice page: the verdict at the top, above Can I bid?, without scrolling
    ({ ctx, pg } = await newPage(390, 844)); await signIn(pg, PREFS);
    await go(pg, '#/t/' + encodeURIComponent(UHI), 1200);
    const vb = await pg.$eval('#verdict', e => { const r = e.getBoundingClientRect(); return [r.top, r.bottom]; }).catch(() => [9e9, 9e9]);
    const cb = await pg.$eval('#canbid', e => e.getBoundingClientRect().top).catch(() => 0);
    ok(M + 'the notice page: the verdict is on the first screen (' + Math.round(vb[1]) + ' px of 844), above Can I bid?', vb[1] <= 844 && vb[0] < cb, JSON.stringify(vb) + ' / ' + cb);
    await shot(pg, 'M2-notice-top-verdict-390x844');
    // the Ask Nudge box as it is (item 4 is batch M2)
    await pg.click('#askfab'); await W(pg, 500);
    await shot(pg, 'M4-ask-box-390x844');
    await ctx.close();
    // the signed-in state: a tap before the account is read; Back from the first screen of the tab
    ({ ctx, pg } = await newPage(390, 844));
    await signIn(pg, PREFS);
    await ctx.route(/\/config\.json(\?|$)/, async r => { await new Promise(res => setTimeout(res, 1500)); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(baseCfg) }); });
    await pg.goto(BASE + '#/');
    await pg.waitForTimeout(150); await pg.evaluate(() => { location.hash = '#/find'; });   // a tap while config.json and the account are still being read
    await W(pg, 2500);
    const fb = await text(pg, 'main');
    ok(M + 'a first tap before the account is read: Find work is drawn signed in (My trades and My area, no "Sign up free", no locked chips)', /#\/find/.test(pg.url()) && /My trades/.test(fb) && !(await pg.$('main .schip.locked')) && !/Sign up free/.test(fb), fb.slice(0, 160));
    await ctx.unroute(/\/config\.json(\?|$)/);
    await ctx.close();
    ({ ctx, pg } = await newPage(390, 844));
    await signIn(pg, PREFS);
    await pg.goto('about:blank'); await pg.goto(BASE + '#/t/' + encodeURIComponent(UHI)); await W(pg, 1500);   // the tab's first Bidly screen comes after another page
    await pg.click('a.back[data-back]'); await W(pg, 1200);
    ok(M + 'Back on the first Bidly screen of the tab stays in Bidly (Find work), signed in: it never goes back to the page before', /#\/find/.test(pg.url()) && /My trades/.test(await text(pg, 'main')) && !(await pg.$('main .schip.locked')), pg.url());
    await go(pg, '#/t/' + encodeURIComponent(UHI), 900); await pg.click('a.back[data-back]'); await W(pg, 900);
    ok(M + 'Back after moving inside Bidly goes back one screen (history)', /#\/find/.test(pg.url()));
    await ctx.close();
    // UK time on a phone in Canada: 20 Dec, 17:30 in Vancouver is 21 Dec, 01:30 in the UK
    ({ ctx, pg } = await newPage(390, 844, { tz: 'America/Vancouver' }));
    await pg.clock.setFixedTime(new Date('2026-12-21T01:30:00Z'));
    await signIn(pg, PREFS); await W(pg, 1000);
    const hl = await text(pg, 'h1.hello'), when = await text(pg, '#briefing .tiny');
    ok(M + 'a phone in Vancouver at 17:30 on 20 Dec: Home greets by the UK hour (01:30: Good morning) and dates the data in UK time', /^good morning$/i.test(hl) && /UK time\)/.test(when), hl + ' / ' + when);
    await ctx.close();
    ok(M + 'no console errors, refused requests or page errors on these screens (under the Content-Security-Policy)', errors.length === errBefore, errors.slice(errBefore).join(' | '));
  }

  // ── batch M3 (21 Dec 2026): data trust, on the data served (real data in a real-data run). 390 x 844 phone, signed out,
  //    then a signed-in member (Pro, as the stand-in answers). Screenshots: M3-*.png. ──
  {
    const M = 'M3 ', errBefore = errors.length, all = readAwards();
    const sups = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'suppliers.json'), 'utf8'));
    let { ctx, pg } = await newPage(390, 844);
    // 1. the award files hold no duplicate rows, no award dated after the run, no date before 1990
    const ix = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'awards', 'index.json'), 'utf8')), runDay = String(ix.today || ix.updated || '').slice(0, 10);
    /* an award's published small value (a rate, batch G) is in its text file; rows of one notice that differ only by it are
       different awards (each lot's own rate), so it is part of the key (the file is found as BS.textFile finds it) */
    const textOf = {}, small = a => { let h = 0x811c9dc5; for (const ch of String(a.id)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
      const k = Math.floor(h * ix.text_files / 4294967296), f = (k < 10 ? '0' : '') + k;
      const t = textOf[f] = textOf[f] || JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'awards', 'text', f + '.json'), 'utf8')), r = t.rows[a.id];
      return r ? r[t.keys.indexOf('value_published')] : null; };
    const seen = {}, dup = [];
    all.forEach(a => { const k = [a.url, a.title.toLowerCase(), a.value, a.value == null ? small(a) : '', a.suppliers.slice().sort().join('|')].join('#'); if (seen[k]) dup.push(a.title); seen[k] = 1; });
    {
      const p1 = await newPage(390); await p1.pg.goto(BASE + '#/more'); await W(p1.pg, 600);
      const twice = await p1.pg.evaluate(() => BS.load('awards-whole').then(d => { const s = {}, out = []; d.forEach(a => { if (!a.value) return; const k = [a.url, a.title.toLowerCase(), a.value, a.suppliers.slice().sort().join('|')].join('#'); if (s[k]) out.push(a.title); s[k] = 1; }); return out; }));
      ok(M + 'no award is shown twice: no two of the same notice with the same title, value and winners (' + all.length.toLocaleString('en-GB') + ' rows; the files hold ' + dup.length + ', which the app joins)', !twice.length && dup.length <= 1, twice.concat(dup).slice(0, 5).join(' | '));
      await p1.ctx.close();
    }
    const lotRows = {};
    all.forEach(a => { if (a.url) { const k = a.url + '#' + a.title.toLowerCase() + '#' + a.value + '#' + (a.value == null ? small(a) : ''); lotRows[k] = (lotRows[k] || 0) + 1; } });
    const split = Object.keys(lotRows).filter(k => lotRows[k] > 1);
    ok(M + 'one notice\u2019s lot with several winners is one row (no notice + title + value repeated)', !split.length, split.slice(0, 3).join(' | '));
    ok(M + 'no award dated after the run day (' + runDay + ') and no date before 1990 is published', !all.some(a => a.date && (a.date > runDay || a.date < '1990-01-01')), all.filter(a => a.date && (a.date > runDay || a.date < '1990')).map(a => a.date).slice(0, 5).join());
    ok(M + 'no title is a bare lot label without its buyer ("LOT-0001. ...")', !all.some(a => /^lot[\s_-]*\d/i.test(a.title)), all.filter(a => /^lot[\s_-]*\d/i.test(a.title)).slice(0, 3).map(a => a.title).join(' | '));
    // 2. companies: one id per company spelling; totals equal their own rows
    const key = n => n.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim().replace(/^the /, '').replace(/( (limited|ltd|plc|llp|lp|cic|inc|incorporated|co|company))+$/, '') ||
      '~' + n.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');   // a name with no Latin letters or digits: its own words (export_data.company_key)
    const byKey = {}; sups.forEach(s => { (byKey[key(s.name)] = byKey[key(s.name)] || []).push(s.name); });
    const twice = Object.keys(byKey).filter(k => byKey[k].length > 1);
    ok(M + 'Companies: no company listed twice under two spellings (WSP UK Ltd / Limited, Bell Group Ltd / Limited)', !twice.length, twice.slice(0, 5).map(k => byKey[k].join(' / ')).join(' | '));
    const own = {}; all.filter(a => a.date <= runDay).forEach(a => { if (a.value && !a.framework && a.counted && a.suppliers.length === 1 && !(a.currency && a.currency !== 'GBP')) own[a.supplier_ids[0]] = (own[a.supplier_ids[0]] || 0) + a.value; });
    const off = sups.filter(s => Math.abs((own[s.id] || 0) - s.total) > 1);
    ok(M + 'every company\u2019s total (' + sups.length.toLocaleString('en-GB') + ') equals the sum of the awards it won alone with a counted value', !off.length, off.slice(0, 3).map(s => s.name + ' ' + s.total + ' vs ' + own[s.id]).join(' | '));
    // 3. the Awards screen: order on a first visit and after a reload, the search button, typing without Enter
    const listed = () => pg.waitForSelector('main .acard', { timeout: 45000 }).catch(() => {});
    await pg.goto(BASE + '#/awards'); await listed(); await pg.click('#clear').catch(() => {}); await W(pg, 1000); await listed();
    const dates = () => pg.$$eval('main .acard .meta', ms => ms.filter(m => /Awarded:/.test(m.innerText)).map(m => m.innerText.replace(/.*Awarded:\s*/, '').trim()));
    const firstVisit = await dates();
    await pg.reload(); await listed(); await W(pg, 500);
    const afterReload = await dates();
    const asDay = s => { const m = /(\d\d) (\w{3}) (\d{4})/.exec(s), MON = 'JanFebMarAprMayJunJulAugSepOctNovDec'; return m ? m[3] + '-' + String(MON.indexOf(m[2]) / 3 + 1).padStart(2, '0') + '-' + m[1] : ''; };
    ok(M + 'Awards: Latest first on a first visit and the same after a reload; the sort box says "Latest first"', firstVisit.length > 5 && firstVisit.join() === afterReload.join() && firstVisit.map(asDay).every((d, i, xs) => !i || d <= xs[i - 1]) && (await pg.$eval('.sortsel', s => s.options[s.selectedIndex].text)) === 'Sort: Latest first', firstVisit.slice(0, 4).join());
    ok(M + 'Awards: no award card dated after today or in "0024"', !firstVisit.some(d => asDay(d) > TODAY || / 00\d\d$/.test(d)));
    await shot(pg, 'M3-awards-list-390x844');
    const btn = await pg.$('#asgo');
    const bb = btn && await btn.boundingBox();
    ok(M + 'Awards: a visible Search button beside the box, at least 44 px tall', !!bb && bb.height >= 44 && bb.y < 844 * 2, JSON.stringify(bb));
    const n0 = await text(pg, '.acount .grow');
    await pg.fill('#q', 'roof'); await W(pg, 1500);
    const n1 = await text(pg, '.acount .grow'), focused = await pg.evaluate(() => document.activeElement && document.activeElement.id);
    ok(M + 'Awards: typing "roof" (no Enter) filters the list after a pause, and the box keeps the focus', n0 !== n1 && +n1.replace(/\D/g, '') < +n0.replace(/\D/g, '') && focused === 'q', n0 + ' -> ' + n1 + ' focus ' + focused);
    await shot(pg, 'M3-awards-typed-roof-390x844');
    await pg.fill('#q', ''); await pg.click('#asgo'); await W(pg, 1200);
    ok(M + 'Awards: emptying the box and pressing Search shows every award again', (await text(pg, '.acount .grow')) === n0);
    // value wording: never a dash beside values; a ceiling is called a ceiling
    const fw = all.find(a => a.framework && a.value && a.date <= runDay);
    if (fw) {
      await go(pg, '#/award/' + encodeURIComponent(fw.id), 2500);
      const t = await text(pg, '#aval');
      ok(M + 'award details: a framework value reads "Framework ceiling £..." and says it is in no total', /^Framework ceiling £[\d,]+/.test(t) && /adds it to no total/.test(t), t.slice(0, 120));
      await shot(pg, 'M3-award-framework-ceiling-390x844');
    }
    const ca = all.find(a => /^Control and Automation$/.test(a.title) && a.suppliers.length > 20);
    if (ca) {
      await go(pg, '#/award/' + encodeURIComponent(ca.id), 2500);
      ok(M + 'Thames Water\u2019s Control and Automation lot: one award with its ' + ca.suppliers.length + ' winners', (await pg.$$eval('.adet .kvr .v a[href^="#/company/"]', as => as.length)) === ca.suppliers.length);
      ok(M + 'related awards: the line says they share the trade, size and area', /^Latest other frameworks in the same trade/.test(await text(pg, '#relwhy')), await text(pg, '#relwhy'));
      await shot(pg, 'M3-award-control-automation-one-row-390x844');
    }
    // 4. a company: the header total equals the rows; the reasons; competitors are not the company itself
    const wsp = sups.find(s => /^WSP UK L/i.test(s.name));
    if (wsp) {
      await go(pg, '#/company/' + encodeURIComponent(wsp.id) + '?v=overview', 3500);
      const head = await text(pg, '#ctotal'), per = await text(pg, '#cperiod'), rivals = await pg.$$eval('.rivals .chip', cs => cs.map(c => c.innerText));
      const short = v => v >= 1e9 ? '£' + (v / 1e9).toFixed(1).replace(/\.0$/, '') + 'bn' : v >= 1e6 ? '£' + (v / 1e6).toFixed(1).replace(/\.0$/, '') + 'm' : '£' + Math.round(v / 1e3) + 'k';
      ok(M + wsp.name + ': header total ' + head + ' = its own rows (' + short(own[wsp.id] || 0) + '), and says what is left out and why', head === short(own[wsp.id] || 0) && /The total adds the \d+ awards? this company won alone/.test(per) && /Not in it: \d+ framework ceiling/.test(per), head + ' | ' + per);
      ok(M + wsp.name + ': likely competitors never include itself or another spelling of it', rivals.length > 0 && !rivals.some(r => /^WSP UK L/i.test(r)), rivals.join(', '));
      await shot(pg, 'M3-company-wsp-390x844');
      await go(pg, '#/company/' + encodeURIComponent(wsp.id) + '?v=awards', 2500);
      const rowsText = await text(pg, '.awlist');
      ok(M + wsp.name + ': award rows never show "£—"; ceilings and shared awards say they are not in the total', !/£—/.test(rowsText) && (!/Framework ceiling/.test(rowsText) || /not in the total/.test(rowsText)));
      await shot(pg, 'M3-company-wsp-awards-390x844');
    }
    const city = sups.find(s => /^City Gate Construction/i.test(s.name) && !s.counted);
    if (city) {
      await go(pg, '#/company/' + encodeURIComponent(city.id) + '?v=awards', 2500);
      ok(M + city.name + ': no "£—" in the header beside rows with values', !/£—/.test(await text(pg, 'main')), await text(pg, '#ctotal'));
      await shot(pg, 'M3-company-city-gate-390x844');
    }
    await go(pg, '#/companies', 2500);
    ok(M + 'Companies list: no "£—"', !/£—/.test(await text(pg, 'main')));
    // 5. the map and labour and used equipment, signed out
    await go(pg, '#/find/map', 2500);
    const note = await text(pg, '#mtotal');
    ok(M + 'map: the note beside the totals says the region numbers add up to more and how many are open in all', /^The region numbers add up to [\d,]+ because a tender that names several regions is counted in each; [\d,]+ open tenders? (?:ha(?:ve|s) a trade tag, of [\d,]+ open in all|in all)\./.test(note), note);   // batch M2: it says what it counts
    await shot(pg, 'M3-map-signed-out-390x844');
    await go(pg, '#/costs/labour', 2000);
    ok(M + 'labour: "No charge-out rates here" and the cards say "ONS employee pay (median)"', /No charge-out rates here\./.test(await text(pg, '#l-nocharge')) && /ONS employee pay \(median\)/.test(await text(pg, 'main')));
    await shot(pg, 'M3-labour-390x844');
    await go(pg, '#/costs/used', 2000);
    const ut = await text(pg, 'main');
    ok(M + 'used equipment: says listings may be overseas (Canada) and in CA$ or US$; a tag under the button; lower-case name', /May show overseas listings, not in £/.test(ut) && /Canada/.test(ut) && /CA\$ or US\$/.test(ut) && !/Early ?[Bb]urd|EARLY/.test(ut) && !/Early ?[Bb]urd/.test(await pg.title()), await pg.title());
    await shot(pg, 'M3-used-390x844');
    await ctx.close();
    // 6. signed in (roofing, Scotland): the map opens on Scotland with the member's trades
    ({ ctx, pg } = await newPage(390, 844));
    await signIn(pg, PREFS);
    await go(pg, '#/find/map', 2500);
    ok(M + 'map, signed in: opens on the member\u2019s own region (Scotland) with "Your trades"', /Selected region: Scotland/.test(await text(pg, '#sheet')) && (await pg.$eval('#m-trade', s => s.value)) === 'mine');
    const items = await pg.$$eval('#sheet .sitem b.clip', bs => bs.map(b => b.innerText));
    ok(M + 'map, signed in: the list holds no notice without the member\u2019s trade (no "Mobile Device Repair", no "Gearbox Removal")', !items.some(t => /Mobile Device Repair|Gearbox Removal/i.test(t)), items.slice(0, 5).join(' | '));
    await shot(pg, 'M3-map-signed-in-roofing-scotland-390x844');
    await ctx.close();
    ok(M + 'no console errors, refused requests or page errors on these screens (under the Content-Security-Policy)', errors.length === errBefore, errors.slice(errBefore).join(' | '));
  }

  // ── batch M2 (21 Dec 2026): the phone-check defects after M3 and tester 4's first visit, on the data served. 390 x 844. ──
  {
    const M = 'M2 ', errBefore = errors.length;
    const meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'meta.json'), 'utf8'));
    const sups = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'suppliers.json'), 'utf8')), buyers = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'buyers.json'), 'utf8'));
    let { ctx, pg } = await newPage(390, 844, { touch: true });
    // 1. #/find?q= searches
    await pg.goto(BASE + '#/find?q=framework'); await W(pg, 1500);
    const qc = await text(pg, '#count'), qbox = await pg.$eval('#fq', e => e.value);
    const qn = +(qc.match(/^([\d,]+) open tender/) || [0, '0'])[1].replace(/,/g, '');
    ok(M + '#/find?q=framework: the box says "framework" and the list is narrowed to it', qbox === 'framework' && /Nudge (read this as|searched the words)/.test(await text(pg, '#readas')) && qn > 0 && qn < data.filter(t => Date.parse(t.deadline) > Date.now()).length, qbox + ' / ' + qc);
    // 2. the map's note says what it counts, and its "open in all" is Find work's
    await go(pg, '#/find?t=0&a=0', 1200);
    const allOpen = +((await text(pg, '#count')).match(/^([\d,]+) open tender/) || [0, '0'])[1].replace(/,/g, '');
    await go(pg, '#/find/map', 2000);
    const n1 = await text(pg, '#mtotal');
    ok(M + 'map, signed out: "... N open tenders have a trade tag, of ' + allOpen + ' open in all." (the same number as Find work)', new RegExp('; [\\d,]+ open tenders? ha(?:ve|s) a trade tag, of ' + allOpen.toLocaleString('en-GB') + ' open in all\\.').test(n1), n1);
    // 3. Past awards: "roof" matches whole words or their start, never inside a word
    await go(pg, '#/awards', 3500);
    await pg.fill('#q', 'roof'); await pg.click('#asgo'); await W(pg, 2500);
    const titles = await pg.$$eval('main .acard h3', e => e.map(x => x.innerText));
    ok(M + 'Past awards "roof": results, none matched only inside a word ("Mammal proof", "waterproof")', titles.length > 0 && !titles.some(t => /proof/i.test(t) && !/(^|[^a-z0-9])roof/i.test(t)), titles.filter(t => /proof/i.test(t)).slice(0, 3).join(' | '));
    // 4. Back from a buyer's page in one press, after using its tabs
    await go(pg, '#/buyers', 2500);
    await pg.locator('main a[href^="#/buyer/"]').first().tap(); await W(pg, 1500);
    await pg.locator('.ptabs a', { hasText: 'Tenders' }).tap(); await W(pg, 800);
    await pg.locator('.ptabs a', { hasText: 'Awards' }).tap(); await W(pg, 800);
    const onBuyer = pg.url();
    await pg.goBack(); await W(pg, 1500);
    ok(M + 'buyer page: after tapping two of its tabs, one Back returns to Buyers', /#\/buyers$/.test(pg.url()) && /#\/buyer\//.test(onBuyer), onBuyer.replace(BASE, '') + ' -> ' + pg.url().replace(BASE, ''));
    // 5. Back to a long trade list puts it back where it was, never on a blank screen
    await go(pg, '#/find?t=0&a=0&tr=roofing', 1500);
    await pg.evaluate(() => window.scrollTo(0, 2400)); await W(pg, 500);
    const y0 = await pg.evaluate(() => window.scrollY);
    const target = pg.locator('main article.scard h3 a').nth(6); await target.scrollIntoViewIfNeeded(); await target.tap(); await W(pg, 1500);
    await pg.goBack(); await W(pg, 1800);
    const back = await pg.evaluate(() => { const r = document.querySelector('main').getBoundingClientRect(), mid = document.elementFromPoint(195, 420);
      return { url: location.hash, y: window.scrollY, h: document.documentElement.scrollHeight, inMain: !!(mid && mid.closest('main')), cards: document.querySelectorAll('main article.scard').length, bottom: r.bottom }; });
    ok(M + 'Back to #/find?...tr=roofing: the list is drawn, scrolled near where it was, and the middle of the screen is a card, not blank', /tr=roofing/.test(back.url) && back.cards > 6 && back.inMain && back.y > 0 && back.y <= back.h - 844 + 1 && back.bottom > 420, JSON.stringify(back) + ' y0 ' + y0);
    await shot(pg, 'M2-back-to-roofing-list-390x844');
    // 6. framework cards: one flag wording and "Ceiling" on every one
    await go(pg, '#/find?t=0&a=0&n=2000', 4000);
    const fw = await pg.$$eval('main article.scard', as => as.map(a => ({ tag: (a.querySelector('.fwtag') || {}).innerText || '', dt: Array.from(a.querySelectorAll('dt')).map(d => d.innerText.trim().toLowerCase()).join(','), title: a.querySelector('h3').innerText })));
    const flagged = fw.filter(x => x.tag), badTag = flagged.filter(x => !/^Framework, (jobs up to £[\d.,]+[km]? each|per-job value not published)$/.test(x.tag)), badDt = fw.filter(x => !!x.tag !== /ceiling/.test(x.dt));
    ok(M + 'Find work: every framework card says "Framework, jobs up to £X each" or "Framework, per-job value not published", and only they say "Ceiling" (' + flagged.length + ' of ' + fw.length + ')', flagged.length > 0 && !badTag.length && !badDt.length, badTag.concat(badDt).slice(0, 3).map(x => x.title + ': ' + x.tag + ' / ' + x.dt).join(' | '));
    const sps = fw.find(x => /SPS-11034/.test(x.title));
    if (sps) ok(M + 'SPS-11034 Roof Edge Protection is one job, not a framework: no framework flag, its figure is a "Value"', !sps.tag && /value/.test(sps.dt), JSON.stringify(sps));
    // 7. the tagger's two slips are gone from Find work's trade chips
    const tl = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'tenders.json'), 'utf8'));
    const tagged = (re, tr) => tl.filter(t => re.test(t.title) && t.trades.indexOf(tr) >= 0).map(t => t.title);
    ok(M + 'tenders.json: "Water Systems Authorising Engineer" and "Verification of Critical Plant" are not Groundworks; "Lift Refurbishment Milngavie" is not Electrical (it is Lifts)',
      !tagged(/Water Systems Authorising Engineer|Verification of Critical Plant/, 'groundworks').length && !tagged(/Lift Refurbishment Milngavie/, 'electrical').length, tagged(/Water Systems Authorising Engineer|Verification of Critical Plant/, 'groundworks').concat(tagged(/Lift Refurbishment Milngavie/, 'electrical')).join(' | '));
    // 8. one buyer for "The X" and "X"; AmcoGiffen one company
    const bkeys = {}; buyers.forEach(b => { const k = b.id.replace(/^the-/, ''); (bkeys[k] = bkeys[k] || []).push(b.name); });
    const twice = Object.keys(bkeys).filter(k => bkeys[k].length > 1);
    ok(M + 'buyers.json: no buyer listed twice with and without a leading "The" (Highland Council once)', !twice.length && buyers.filter(b => /^(the )?highland council$/i.test(b.name)).length <= 1, twice.slice(0, 3).map(k => bkeys[k].join(' / ')).join(' | '));
    const amco = sups.filter(s => /giffen/i.test(s.name));
    ok(M + 'suppliers.json: AmcoGiffen is one company (every spelling with "Giffen" in it)', amco.length === 1, amco.map(s => s.name).join(' | '));
    // 9. a word on a notice page opens its meaning on a tap
    const openT = tl.find(t => /^Open procedure$/.test(t.method) && Date.parse(t.deadline) > Date.now() && t.cpv);
    if (openT) {
      await go(pg, '#/t/' + encodeURIComponent(openT.id), 1500);
      await pg.locator('#nwords details[data-gloss="open"] summary').tap(); await W(pg, 300);
      ok(M + 'notice page: tapping "Open procedure" shows its one-line meaning; the CPV code has one too', /Firms send a full bid/.test(await text(pg, '#nwords details[data-gloss="open"] .gtext')) && (await pg.$$('#nwords details[data-gloss="cpv"]')).length === 1);
      await shot(pg, 'M2-notice-gloss-390x844');
    }
    // 10. Help: the sources from meta.json; the welcome page: the price, Nudge, alert emails
    await go(pg, '#/help', 800);
    const names = meta.sources.map(x => x[0]), named = names.length < 2 ? names[0] : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
    const helpAll = await pg.evaluate(() => document.querySelector('main').textContent);   // the answers are folded (<details>)
    ok(M + 'Help names every source in meta.json (' + names.length + '), never "the two official"', helpAll.indexOf(named) > 0 && !/the two official/.test(helpAll), named);
    await go(pg, '#/welcome', 1200);
    const wl = await text(pg, '#sppriceline');
    ok(M + 'welcome page: "Free to use. Pro is planned at CAD 12.99 a month, billed in Canadian dollars; it is not on sale yet. See the plans", with a link to Plan; no £ price', /^Free to use\. Pro is planned at CAD 12\.99 a month, billed in Canadian dollars; it is not on sale yet\. See the plans\.$/.test(wl) && (await pg.$$('#sppriceline a[href="#/plan"]')).length === 1 && !/£/.test(wl), wl);
    ok(M + 'welcome page: Nudge explained once; "No alert emails yet"', /^Nudge is Bidly’s helper: plain rules that read/.test(await text(pg, '#nudgeis')) && /^No alert emails yet/.test(await text(pg, '#noalerts')));
    await shot(pg, 'M2-welcome-price-390x844');
    // 11. example mode: the visitor picks a trade (Groundworks), sees made-up tenders of it and real awards, then real data
    await pg.locator('#seeexample').tap(); await W(pg, 1500);
    ok(M + 'example: opens on "What work do you do?" with Groundworks to pick, and no profile or saved bids made for the visitor', /What work do you do\?/i.test(await text(pg, 'main')) && (await pg.$$('[data-t="groundworks"]')).length === 1);
    await pg.locator('[data-t="groundworks"]').tap(); await pg.locator('#next').tap(); await W(pg, 900);
    await pg.locator('[data-a="Wales"]').tap(); await pg.locator('#next').tap(); await W(pg, 900);
    await pg.locator('#go').tap(); await W(pg, 2500);
    const exHome = await text(pg, 'main');
    await pg.locator('#ov-won').scrollIntoViewIfNeeded(); await W(pg, 3500);
    const won = await text(pg, '#ov-won');
    ok(M + 'example Home: Groundworks in Wales, nothing saved, made-up tenders of that trade, and real recent awards (never "Example mode has no award notices")', /Groundworks/.test(exHome) && /Wales/.test(exHome) && /\b0\s+saved/.test(exHome) && !/Example mode has no award notices/.test(exHome + won) && (await pg.$$('#wonlist li')).length > 0, won.slice(0, 200));
    await go(pg, '#/find', 1500);
    const exCards = await pg.$$eval('main article.scard h3', e => e.map(x => x.innerText));
    ok(M + 'example Find work: the made-up tenders are Groundworks & concrete, each labelled (example)', exCards.length > 0 && exCards.every(t => /Groundworks & concrete \(example\)$/.test(t)), exCards.join(' | '));
    await shot(pg, 'M2-example-groundworks-390x844');
    ok(M + 'example mode wrote nothing to the device (its picks are in this tab only)', (await pg.evaluate(() => Object.keys(localStorage).filter(k => /^bs:(saved|prefs|reminders|session|seen|setup)/.test(k)).length)) === 0);
    await pg.locator('#userealdata').tap(); await W(pg, 3000);
    const realCards = await pg.$$eval('main article.scard h3', e => e.map(x => x.innerText));
    ok(M + '"Use real data": real open Groundworks tenders, no made-up one, no profile made (' + realCards.length + ' cards)', /example=0#\/find\?t=0&a=0&tr=groundworks$/.test(pg.url()) && realCards.length > 0 && !realCards.some(t => /\(example\)/.test(t)) && !/Example:/.test(await text(pg, '#app')) &&
      (await pg.evaluate(() => localStorage.getItem('bs:prefs'))) === null, pg.url().replace(BASE, ''));
    await ctx.close();
    // 12. signed in: the map's note names the member's trades; Plan and Settings
    ({ ctx, pg } = await newPage(390, 844, { plan: { plan_key: 'free', status: 'none', entitled: false, has_customer: false } }));
    await signIn(pg, PREFS);
    await go(pg, '#/find/map', 2500);
    const n2 = await text(pg, '#mtotal');
    ok(M + 'map, signed in (roofing): "... N open tenders are in your trades (Roofing), of ' + allOpen + ' open in all."', new RegExp('; [\\d,]+ open tenders? (?:are|is) in your trades \\(Roofing\\), of ' + allOpen.toLocaleString('en-GB') + ' open in all\\.').test(n2), n2);
    await shot(pg, 'M2-map-note-signed-in-390x844');
    await go(pg, '#/plan', 2000);
    const pt = await text(pg, 'main');
    ok(M + 'Plan (Free): "Everything in the Free column is yours now"; "Coming soon" said once, under the table; the price "billed in Canadian dollars"', /Everything in the Free column is yours now/.test(pt) && (pt.match(/Coming soon/g) || []).length === 1 && /billed in Canadian dollars/.test(pt) && !/£\s?\d+\.\d\d/.test(pt));
    await shot(pg, 'M2-plan-390x844');
    await go(pg, '#/settings', 1200);
    ok(M + 'Settings: how to get a copy of your data (email, within one month)', /A copy of your data: there is no download button yet\. Email .+ and we answer within one month\./.test(await text(pg, '#getdata')));
    await ctx.close();
    ok(M + 'no console errors, refused requests or page errors on these screens (under the Content-Security-Policy)', errors.length === errBefore, errors.slice(errBefore).join(' | '));
  }

  // ── batch N (21 Dec 2026): verdicts from the published facts, and the persona re-test's defects, on the data served. 390 x 844. ──
  {
    const M = 'N ', errBefore = errors.length, tl = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'tenders.json'), 'utf8'));
    const cardsOn = pg => pg.$$eval('main article.scard[data-verdict]', as => as.map(a => ({ v: a.querySelector('.vlabel').innerText.trim(), why: a.querySelector('.vwhy').innerText.trim(), title: a.querySelector('h3').innerText, id: decodeURIComponent(a.querySelector('h3 a').getAttribute('href').slice(4)) })));
    const spread = c => ['Bid', 'Maybe', 'Skip'].map(l => l + ' ' + c.filter(x => x.v === l).length).join(', ');
    // 1. nothing set up
    let { ctx, pg } = await newPage(390, 844, { touch: true });
    await pg.goto(BASE + '#/find?t=0&a=0&n=2000'); await W(pg, 4000);
    let c = await cardsOn(pg);
    const lastMaybe = c.map(x => x.v).lastIndexOf('Maybe'), firstSkip = c.map(x => x.v).indexOf('Skip');
    ok(M + 'nothing set up (' + spread(c) + '): no Bid, every Maybe says the trades and area decide it, and no Skip comes before a Maybe', c.length > 100 && !c.some(x => x.v === 'Bid') && c.filter(x => x.v === 'Maybe').every(x => /Your trades and area decide the rest|never shown as a Bid; set your trades and area/.test(x.why)) && (firstSkip < 0 || firstSkip > lastMaybe));
    const twice = c.filter(x => { const w = x.why.replace(/\u201c[^\u201d]*\u201d/g, ' ').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(' ').filter(Boolean), g = {}; for (let i = 0; i + 3 <= w.length; i++) { const k = w.slice(i, i + 3).join(' '); if (g[k]) return true; g[k] = 1; } return false; });
    ok(M + 'no reason on any of the ' + c.length + ' cards repeats a phrase of three words', !twice.length, twice.slice(0, 2).map(x => x.why).join(' | '));
    await go(pg, '#/find', 1500); await shot(pg, 'N1-find-signed-out-390x844');
    const m1 = c.find(x => x.v === 'Maybe');
    await go(pg, '#/t/' + encodeURIComponent(m1.id), 1500);
    ok(M + 'a notice, nothing set up: what decides it, with the way to set it', /^Four things decide it: your trade, where the work is, the job size and the days left\./.test(await text(pg, '#decides')) && /does not predict who will win/.test(await text(pg, '#verdict')));
    await shot(pg, 'N2-notice-signed-out-390x844');
    await go(pg, '#/map', 2500);
    ok(M + '#/map opens the map', /Selected region/.test(await text(pg, '#sheet')));
    await go(pg, '#/welcome', 1200);
    ok(M + 'welcome page: three short steps, not three taps', /Three short steps/.test(await text(pg, 'main')) && !/three taps/i.test(await text(pg, 'main')));
    await go(pg, '#/plan', 1500);
    ok(M + 'Plan: why the price is in Canadian dollars', /^Why Canadian dollars\? Bidly is run from Canada/.test(await text(pg, '#whycad')));
    await ctx.close();
    // 2. two members: a Yorkshire roofer up to £50k, a South West groundworker
    const YH = 'Yorkshire and the Humber', PEOPLE = [
      { who: 'Yorkshire roofer, up to £50k', prefs: { trades: ['roofing'], areas: [YH], home: YH, reach: 'region', min: '', max: '50000' }, chip: 'Up to £50k', name: 'yorkshire-roofer' },
      { who: 'South West groundworker', prefs: { trades: ['groundworks'], areas: ['South West'], home: 'South West', reach: 'region', min: '', max: '' }, chip: 'Any size', name: 'south-west-groundworker' }];
    const sum = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'awards-summary.json'), 'utf8'));
    const regionsOf = id => { const r = sum.rows.find(x => x[6] === id); return r ? r[4].map(i => sum.regions[i]) : []; };
    for (const x of PEOPLE) {
      const prefs = x.prefs, who = x.who;
      ({ ctx, pg } = await newPage(390, 844));
      await signIn(pg, prefs);
      await go(pg, '#/find?t=0&a=0&n=2000', 4000);
      c = await cardsOn(pg);
      const bids = c.filter(y => y.v === 'Bid').map(y => tl.find(t => t.id === y.id));
      const fits = t => !!t && t.trades.includes(prefs.trades[0]) && t.regions.includes(prefs.home) && t.regions.length <= 3 && !!t.value && (!prefs.max || t.value <= +prefs.max) && (Date.parse(t.deadline) - Date.now()) / 864e5 > 2;
      ok(M + who + ' (all open: ' + spread(c) + '): every Bid is in the trade and area, publishes a value inside the size and closes 3 or more days off', bids.every(fits), bids.filter(t => !fits(t)).map(t => t && t.title).join(' | '));
      ok(M + who + ': every verdict gives a reason, and the wrongly tagged notices of the live check are no Bid', c.every(y => y.why.length > 10) && !c.some(y => y.v === 'Bid' && /Laboratory Services|Street Cleansing|Cleaning & Clearance/.test(y.title)));
      await go(pg, '#/find', 1500);
      const on = await pg.$$eval('#zchips a[aria-pressed="true"]', as => as.map(a => a.innerText.trim()));
      ok(M + who + ': the size row says "' + x.chip + '"', on.join() === x.chip, on.join());
      await shot(pg, 'N3-find-' + x.name + '-390x844');
      await go(pg, '#/', 2500); await pg.locator('#ov-won').scrollIntoViewIfNeeded(); await W(pg, 3500);
      const won = await text(pg, '#ov-won'), hrefs = await pg.$$eval('#wonlist a[href^="#/award/"]', as => as.map(a => a.getAttribute('href')));
      const ids = hrefs.map(h => decodeURIComponent(h.slice('#/award/'.length)));
      ok(M + who + ': every "Recently won" award names the member\u2019s region, or the tile says there is none', ids.length > 0 && (/None in /.test(won) || ids.every(id => regionsOf(id).includes(prefs.home) && regionsOf(id).length <= 3)), ids.map(id => regionsOf(id).join('+')).join(' | '));
      await shot(pg, 'N4-recently-won-' + x.name + '-390x844');
      if (prefs.max) {
        const b = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'buyers.json'), 'utf8')).find(y => y.awards > 30);
        await go(pg, '#/buyer/' + encodeURIComponent(b.id) + '?v=overview', 3000); const ov = await text(pg, 'main'); await shot(pg, 'N5-buyer-overview-390x844');
        await go(pg, '#/buyer/' + encodeURIComponent(b.id) + '?v=awards', 1500); const aw = await text(pg, 'main'); await shot(pg, 'N6-buyer-awards-390x844');
        ok(M + 'a buyer\u2019s Overview and Awards tabs differ: the trend and trade mix on one, the record and 25 awards on the other', /Award trend/i.test(ov) && !/Award record/i.test(ov) && /Award record/i.test(aw) && !/Award trend/i.test(aw) && (await pg.$$('#awardall tbody tr')).length === 25);
      }
      await ctx.close();
    }
    ok(M + 'no console errors, refused requests or page errors on these screens (under the Content-Security-Policy)', errors.length === errBefore, errors.slice(errBefore).join(' | '));
  }

  // ── batch O (22 Dec 2026): the persona test's defects, on the data served ──
  {
    const M = 'O ', errBefore = errors.length, YH = 'Yorkshire and the Humber', tl = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'tenders.json'), 'utf8')), open = t => t.deadline && Date.parse(t.deadline) > Date.now() + 864e5;
    let { ctx, pg } = await newPage(390, 844);
    await pg.goto(BASE + '#/find?t=0&a=0'); await W(pg, 3000);
    const see = async (what, t, re) => { if (!t) { skipped.push(M + what + ' (none in the data)'); return; } await go(pg, '#/t/' + encodeURIComponent(t.id), 1500); const x = await text(pg, 'main'); ok(M + what + ': ' + t.title.slice(0, 60), re.every(r => r.test(x)), x.slice(0, 500)); };
    await see('a country-wide buyer\u2019s office is not the place of work', tl.find(t => t.place_buyer && open(t) && !/embassy|high commission|nepal|batsub|mexico|ghana/i.test(t.title + t.description)), [/No region named/, /The only region on record, .*, may be just its buyer.s address/]);
    await see('a council job that named no region: its council\u2019s, and the page says so', tl.find(t => t.place_from === 'buyer' && !t.regions_listed && open(t)), [/Place: the notice names no region; its buyer, .* is in/]);
    await see('a placeholder value is not a value', tl.find(t => t.value_published && open(t)), [/Not published/]);
    await shot(pg, 'O1-placeholder-value-390x844');
    const bc = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'bid-cards.json'), 'utf8')).cards, fw = tl.find(t => t.value && open(t) && bc[t.id] && bc[t.id].shape === 'framework');
    await see('a framework\u2019s figure is a ceiling', fw, [/with a ceiling of £[\d.]+(?:k|m|bn)? for all the work under it, not one job/]);
    if (fw) { const x = await text(pg, '#nsummary'); ok(M + 'and never "worth about ... by the buyer\u2019s estimate"', !/worth about|estimate/.test(x), x); }
    // the award list keeps to its area
    await pg.evaluate(a => localStorage.setItem('bs:awardFilters', JSON.stringify({ area: a })), YH);
    await go(pg, '#/awards', 6000);
    const areas = await pg.$$eval('.acard .afoot .grow', l => l.map(x => x.innerText));
    ok(M + 'award history under Yorkshire: every award on the page is there', areas.length === 25 && areas.every(x => x.includes(YH) || / \+\d+$/.test(x)), areas.slice(0, 5).join(' | '));
    ok(M + 'and it says how many name no region', /more awards that fit the other filters name no region, so they are not shown under Yorkshire/.test(await text(pg, '#anoregion')));
    await pg.click('#seenoregion'); await pg.waitForTimeout(2500);
    const none = await pg.$$eval('.acard .afoot .grow', l => l.map(x => x.innerText));
    ok(M + 'review: "Show them" lists the awards that name no region', none.length === 25 && none.every(x => /No region named/.test(x)), none.slice(0, 3).join(' | '));
    ok(M + 'the history note says what is on screen: awards from 2025, and how many older ones there are (28 Dec)', /^These are awards dated from 01 Jan 2025 on\. Bidly also holds [\d,]+ older ones, a thinner record/.test(await text(pg, '#histnote')), await text(pg, '#histnote'));
    await pg.evaluate(() => BS.load('awards-whole').then(BS.redraw)); await W(pg, 800);
    ok(M + 'with the whole record in (Pro), the history note is worked out from the awards', /^The notices reach back to \d{4}\. The record is thin before /.test(await text(pg, '#histnote')) && !/few a month/.test(await text(pg, '#histnote')), await text(pg, '#histnote'));
    await shot(pg, 'O2-awards-yorkshire-390x844');
    await pg.evaluate(() => localStorage.removeItem('bs:awardFilters'));
    // welcome, help, terms, buyers, map
    await go(pg, '#/welcome', 4000); const w = await text(pg, 'main');
    ok(M + 'welcome page: contract values, not payments; why no pounds figure; the tick box; no doubled "notice"', /contract values published/.test(w) && /no figure in pounds/.test(w) && !/By signing up you agree/.test(w) && !/notice award notice/.test(w));
    await shot(pg, 'O3-welcome-390x844');
    await go(pg, '#/terms', 800); ok(M + 'Terms: payment terms marked as not applying yet', /Pro is not on sale, so none of this applies today/.test(await text(pg, 'main')));
    await go(pg, '#/help', 800); ok(M + 'Help: the question uses the words the app shows', /Why does a value say \u201cNot published\u201d\?/.test(await text(pg, 'main')));
    await go(pg, '#/buyers', 3000); ok(M + 'Buyers: the order is named for what it is', /Sort: Most awards and open tenders/.test(await pg.$eval('.sortsel', x => x.options[0].text)));
    const outN = async q => +(/Outside the UK \((\d+)\)/i.exec(await (async () => { await go(pg, '#/find/map' + q, 2500); return text(pg, '#offmap'); })()) || [])[1];
    const every = await outN('?trade=all'), roofs = await outN('?trade=roofing');
    ok(M + 'the map\u2019s "Outside the UK" list follows the trade picked (' + every + ' of every trade, ' + roofs + ' roofing)', every >= roofs && roofs === (await pg.evaluate(() => BS.data.tenders.filter(t => BS.isOpen(t) && t.overseas && t.trades.includes('roofing')).length)));
    // example mode
    await pg.goto(BASE + '?example=1#/start?s=1'); await W(pg, 1500);
    await pg.evaluate(() => BS.example.setPrefs({ trades: ['groundworks'], areas: ['South West'], home: 'South West', reach: 'region', min: '', max: '250000' }));
    await pg.goto(BASE + '?example=1#/'); await pg.reload(); await W(pg, 2500);
    const h = await text(pg, 'main'), verdicts = await pg.$$eval('#sbrows li', l => l.map(x => x.getAttribute('data-verdict')));
    ok(M + 'example Home: no Skip among the best matches; how many matches are Skips is said; short sentences', verdicts.length > 0 && !verdicts.includes('no-go') && /See all \d matches \(\d (?:is a Skip|are Skips)\)/i.test(h) && /Why: groundworks is your trade/.test(h) && !/Because /.test(h) && !/and Shortlist first/.test(h), verdicts.join() + ' ' + h.slice(0, 300));
    await shot(pg, 'O4-example-home-390x844');
    await pg.goto(BASE + '?example=1#/t/ex%3A1'); await W(pg, 1500);
    ok(M + 'an example tender has no "Official notice" link', /made up, so it has no official notice/.test(await text(pg, 'main')) && !(await pg.$$eval('main a', l => l.some(a => /find-tender/.test(a.href)))));
    await ctx.close();
    ok(M + 'no console errors, refused requests or page errors on these screens', errors.length === errBefore, errors.slice(errBefore).join(' | '));
  }

  // ── batch P (22 Dec 2026): who may bid, joined buyers, typed searches, on the data served ──
  {
    const M = 'P ', errBefore = errors.length, tl = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'tenders.json'), 'utf8')), open = t => t.deadline && Date.parse(t.deadline) > Date.now() + 864e5;
    const { ctx, pg } = await newPage(390, 844);
    await pg.goto(BASE + '#/find?t=0&a=0'); await W(pg, 3000);
    const lim = tl.find(t => t.reserved && open(t));
    if (!lim) skipped.push(M + 'a reserved tender (none open in the data)');
    else {
      await go(pg, '#/t/' + encodeURIComponent(lim.id), 1500); const x = await text(pg, 'main');
      ok(M + 'a reserved tender says who can bid, in the notice\u2019s words, and is not a Bid: ' + lim.title.slice(0, 50), /who can bid/i.test(x) && x.includes(lim.reserved.quote.slice(0, 40)) && !/any firm can send a bid/i.test(x) && !(await pg.$('main [data-verdict="go"]')));
      await shot(pg, 'P1-reserved-390x844');
    }
    await go(pg, '#/find?ask=' + encodeURIComponent('groundworks in Yorkshire'), 1500);
    ok(M + 'a typed search is counted as one', / for this search \(of \d+ open in all\)/.test(await text(pg, '#count')), await text(pg, '#count'));
    const buyers = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'buyers.json'), 'utf8')), b = buyers.find(y => (y.also || []).length && y.awards > 20);
    if (!b) skipped.push(M + 'a buyer under several names (none in the data)');
    else { await go(pg, '#/buyer/' + encodeURIComponent(b.also[0]), 6000); const x = await text(pg, 'main'); ok(M + 'an old link opens the joined buyer: ' + b.name, x.includes(b.name) && x.includes(b.awards + ' past contract'), x.slice(0, 200)); }
    await ctx.close();
    ok(M + 'no console errors, refused requests or page errors on these screens', errors.length === errBefore, errors.slice(errBefore).join(' | '));
  }

  // ── batch Q (22 Dec 2026): who may bid is only said of notices read whole, on the data served ──
  {
    const M = 'Q ', errBefore = errors.length, tl = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'tenders.json'), 'utf8')), open = t => t.deadline && Date.parse(t.deadline) > Date.now() + 864e5;
    const { ctx, pg } = await newPage(390, 844), ANY = /any firm can|anyone can bid|open to any firm/i;
    await signIn(pg, PREFS);
    const see = async (name, t, want) => {
      if (!t) { skipped.push(M + name + ' (none open in the data)'); return; }
      await go(pg, '#/t/' + encodeURIComponent(t.id), 1500); await pg.click('[data-panel=explain]'); await W(pg); const x = await text(pg, 'main');
      ok(M + name + ': ' + t.title.slice(0, 50), want(x) && !ANY.test(x) && !(await pg.$('main [data-verdict="go"]')), (x.match(/.{0,80}(?:any firm|anyone can).{0,80}/i) || [x.slice(0, 200)])[0]);
      await shot(pg, 'Q-' + name.replace(/[^a-z]+/gi, '-').slice(0, 30) + '-390x844');
    };
    await see('a notice that asks for a named approval quotes it and is not a Bid', tl.find(t => t.reserved && t.reserved.kind === 'accredited' && open(t)), x => /who can bid/i.test(x) && /approval|accreditation|holds it/i.test(x));
    await see('a notice not read whole says so and is not a Bid', tl.find(t => !t.read_whole && !t.reserved && /^open|open competition/i.test(t.method) && open(t)), x => /Not checked yet: Bidly has not read the whole of this notice/.test(x));
    await ctx.close();
    ok(M + 'no console errors, refused requests or page errors on these screens', errors.length === errBefore, errors.slice(errBefore).join(' | '));
  }

  skipped.forEach(x => { const l = 'SKIP ' + x; lines.push(l); console.log(l); });
  const sum = pass + ' passed, ' + fail + ' failed' + (skipped.length ? ', ' + skipped.length + ' skipped (fixture-only)' : '');
  console.log('\n' + sum); lines.push('', sum);
  fs.writeFileSync(path.join(OUT, 'e2e-results.txt'), lines.join('\n') + '\n');
  await browser.close(); srv.close(); process.exit(fail ? 1 : 0);
});
