/* 28 Dec 2026: the AI reading on a tender's page in headless Chrome (390 and 1280), on a store made by the real job
   (tools/analysis.py run and publish) with a stand-in lane and stand-in sources. Nothing leaves the computer.
   SERVICE_DIR=<the unpacked service> node app/tests/analysis.e2e.js <an assembled site or an app folder with data/> <folder for screenshots> */
'use strict';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const ROOT = path.resolve(process.argv[2]), OUT = path.resolve(process.argv[3]), REPO = path.join(__dirname, '..', '..');
fs.mkdirSync(OUT, { recursive: true });
const made = fs.mkdtempSync(path.join(os.tmpdir(), 'bidly-analysis-e2e-'));
const PY = `
import json, os, shutil, sys
sys.path.insert(0, ${JSON.stringify(REPO)}); sys.dont_write_bytecode = True
import tools.test_analysis as T
A, made, data = T.A, sys.argv[1], sys.argv[2]
state = os.path.join(made, "state"); shutil.copytree(os.path.join(${JSON.stringify(REPO)}, "state", "notices"), os.path.join(state, "notices"))
rows = {r["key"]: r for r in A.load_rows(state)}
class F:
    def release(self, row):
        return {"ocid": row["ocid"], "buyer": {"name": row["buyer"]}, "tender": {"title": row["title"], "description": row.get("description") or "No text.", "value": {"amount": row.get("value"), "currency": "GBP"},
            "tenderPeriod": {"endDate": row.get("deadline")}, "contractPeriod": {"durationInDays": 730}, "awardCriteria": {"criteria": [{"name": "Quality", "numbers": [{"number": 60}]}, {"name": "Price", "numbers": [{"number": 40}]}]}}}
lane = T.FakeLane()
now = max(str(r.get("published") or "") for r in rows.values())
L = A.Lane(T.URL, T.TOKEN, A.Limiter(9999), http=lane, sleep=lambda s: None)
rep = A.run(state, data, dict(T.ON, analysis_newest=20, analysis_per_run=20), {}, now=now, lane=L, fetcher=F(), log=lambda *a: None)
A.publish(os.path.join(state, "analysis"), made, [t["id"] for t in json.load(open(os.path.join(data, "tenders.json")))])
print("RESULT " + json.dumps({"stored": rep["stored"], "picked": rep["picked"], "failures": rep["failures"]}))
`;
const res = JSON.parse(/RESULT (.*)/.exec(cp.execFileSync('python3', ['-c', PY, made, path.join(ROOT, 'data')], { cwd: REPO, encoding: 'utf8', maxBuffer: 1e8 }))[1]);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml' };
let pass = 0, fail = 0, on = true, gone = false;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c || !x ? '' : ' :: ' + x)); c ? pass++ : fail++; };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = p.startsWith('/data/analysis/') ? (gone ? '/nowhere' : path.join(made, p.slice(5))) : path.join(p === '/config.json' || /^\/(js|css)\//.test(p) || p === '/index.html' ? path.join(REPO, 'app') : ROOT, p);
  if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  r.end(p === '/config.json' ? JSON.stringify(Object.assign(JSON.parse(fs.readFileSync(f, 'utf8')), { analysis_enabled: on })) : fs.readFileSync(f));
});
srv.listen(0, '127.0.0.1', async () => {
  const BASE = 'http://127.0.0.1:' + srv.address().port + '/', br = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  ok('the job read the newest 20 and stored them', res.stored === 20 && res.picked === 20, JSON.stringify(res));
  const ids = Object.keys(JSON.parse(fs.readFileSync(path.join(made, 'analysis', 'index.json'), 'utf8')).items);
  const errors = [], foreign = [];
  const page = async w => { const c = await br.newContext({ viewport: { width: w, height: 844 } }); await c.route(u => u.origin + '/' !== BASE, r => { foreign.push(r.request().url()); r.abort(); }); const p = await c.newPage(); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !gone) errors.push(m.text()); }); await p.goto(BASE); await p.waitForTimeout(1500); return p; };
  const open = async (p, id) => { await p.evaluate(h => { location.hash = h; }, '#/t/' + encodeURIComponent(id)); await p.waitForTimeout(900); };
  for (const w of [390, 1280]) {
    on = true; gone = false; const p = await page(w), shown = await p.evaluate(() => { const a = window.BS.aliases; return window.BS.data.tenders.map(t => t.id).filter(id => !a[id]); });
    let seen = 0, wide = 0;
    for (const id of ids) { await open(p, id); const v = await p.evaluate(() => { const b = document.getElementById('aread'); return { on: !!b && !b.hidden && b.offsetHeight > 80 && /Written by AI/i.test(b.innerText), wide: document.documentElement.scrollWidth > innerWidth || [...document.querySelectorAll('#aread *')].some(e => e.getBoundingClientRect().right > innerWidth + 1) }; }); seen += v.on; wide += v.wide; }
    ok(w + ': all 20 readings show on their tender pages', seen === 20, String(seen));
    ok(w + ': none is wider than the screen', wide === 0, String(wide));
    await open(p, ids[0]); await p.screenshot({ path: path.join(OUT, 'reading-' + w + '.png'), fullPage: true });
    const none = shown.find(id => !ids.includes(id)); await open(p, none);
    ok(w + ': a tender without one is as before: no empty box, no error', await p.evaluate(() => { const b = document.getElementById('aread'); return !!b && b.offsetHeight === 0 && !!document.querySelector('.ncard'); }));
    await p.screenshot({ path: path.join(OUT, 'no-reading-' + w + '.png') });
    for (const h of ['#/welcome', '#/privacy', '#/help']) { await p.evaluate(x => { location.hash = x; }, h); await p.waitForTimeout(500); }
    gone = true; const q = await page(w); await open(q, ids[1]);
    ok(w + ': the files do not load: the page is as before', await q.evaluate(() => document.getElementById('aread').offsetHeight === 0 && !!document.querySelector('.ncard')));
    gone = false; on = false; const z = await page(w); await open(z, ids[1]);
    ok(w + ': switched off in config.json: gone', await z.evaluate(() => document.getElementById('aread').offsetHeight === 0));
  }
  ok('no page or console error', !errors.length, errors.slice(0, 3).join(' | ')); ok('no other site is asked for anything', !foreign.length, foreign[0]);
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); await br.close(); fs.rmSync(made, { recursive: true, force: true }); process.exit(fail ? 1 : 0);
});
