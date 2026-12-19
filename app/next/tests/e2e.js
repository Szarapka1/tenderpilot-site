/* Bidly end-to-end checks for the redesigned app. They drive the real app in a browser, on the real data.
   Run: open the app, then in the page:  await (await import('./tests/e2e.js')).run()
   Every line starts PASS or FAIL; the last line counts the FAILs. It clears what it wrote on this device. */
export async function run() {
  const W = ms => new Promise(r => setTimeout(r, ms)), $ = s => document.querySelector(s), R = [];
  const ok = (n, c) => R.push((c ? 'PASS ' : 'FAIL ') + n);
  const go = async (p, ms) => { location.hash = '#' + p; await W(ms || 500); };
  const ch = (el, v) => { if (el.type === 'checkbox') el.checked = v; else el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); };
  const sub = s => $(s).dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  const cnt = () => +$('main').innerText.match(/(\d+) open tender/)[1];
  const wipe = () => Object.keys(localStorage).filter(k => k.startsWith('bs:')).forEach(k => localStorage.removeItem(k));
  const errors = []; const onerr = e => errors.push(e.message || String(e)); window.addEventListener('error', onerr);
  try {
    wipe(); sessionStorage.removeItem('bs:ex'); localStorage.setItem('bs:seen', 'true');
    // every screen draws, fits the width, and has no dead in-app link, in the real view and in the pictured example view
    const routes = ['/welcome', '/start', '/join', '/', '/more', '/tenders', '/tenders/map', '/tenders/filters', '/alerts', '/saved', '/awards', '/awards/compare', '/companies', '/buyers', '/costs', '/costs/labour', '/costs/estimate', '/pricing', '/account', '/help', '/privacy', '/terms', '/contact', '/sources',
      '/tender/example', '/tender/example/brief', '/tender/example/ask', '/award/example', '/company/example', '/buyer/example'];
    const t = BS.data.tenders.find(x => x.brief) || BS.data.tenders[0];
    await go('/awards', 1800); await go('/companies', 1500); await go('/buyers', 800);
    routes.push('/tender/' + BS.id(t.id), '/tender/' + BS.id(t.id) + '/brief', '/tender/' + BS.id(t.id) + '/ask?q=close', '/award/' + BS.id(BS.data.awards[0].id), '/company/' + BS.id(BS.data.suppliers[0].id), '/buyer/' + BS.id(BS.data.buyers[0].id));
    const known = BS.routes.map(r => r.re);
    for (const mode of ['0', '1']) {
      let dead = [], wide = [], blank = [];
      for (const p of routes) {
        await go(p + (p.includes('?') ? '&' : '?') + 'example=' + mode, 350);
        if (!$('main') || $('main').innerText.trim().length < 20 || /could not load/.test($('main').innerText)) blank.push(p);
        if (document.documentElement.scrollWidth > window.innerWidth + 1) wide.push(p);
        document.querySelectorAll('#app a[href^="#/"]').forEach(a => { const path = a.getAttribute('href').slice(1).split('?')[0]; if (!known.some(re => re.test(path))) dead.push(p + ' -> ' + path); });
        document.querySelectorAll('#app button:not([disabled])').forEach(b => { if (!b.id && !b.type.match(/submit/) && !Array.from(b.attributes).some(a => a.name.startsWith('data-'))) dead.push(p + ' button with no action: ' + b.innerText.slice(0, 20)); });
      }
      const v = mode === '1' ? ' (example view)' : '';
      ok(routes.length + ' screens draw' + v, !blank.length); if (blank.length) R.push('     ' + blank.join(', '));
      ok('no screen is wider than the phone' + v, !wide.length); if (wide.length) R.push('     ' + wide.join(', '));
      ok('no dead link or button' + v, !dead.length); if (dead.length) R.push('     ' + dead.slice(0, 8).join(' | '));
    }
    await go('/tenders?example=1'); ok('example view labels its examples', /Example data/.test($('main').innerText) && /3 example tenders/.test($('main').innerText));
    await go('/tenders?example=0'); ok('real view shows real tenders, labelled', /Live data/.test($('main').innerText) && /open tender/.test($('main').innerText) && sessionStorage.getItem('bs:ex') == null);
    // tenders
    await go('/more'); await go('/tenders'); const n0 = cnt();
    ok('first page holds 20 at most', document.querySelectorAll('article.tcard').length === Math.min(20, n0));
    if (n0 > 20) { $('.pager a').click(); await W(400); ok('next page shows page 2', /Page 2 of/.test($('.pager').innerText)); await go('/tenders'); }
    ch($('#f-area'), 'Scotland'); await W(300); const n1 = cnt(); ok('area filter narrows ' + n0 + '->' + n1, n1 < n0 && n1 > 0);
    ok('every listed tender is in Scotland or UK-wide', Array.from(document.querySelectorAll('article.tcard')).every(a => /Scotland|UK-wide/.test(a.innerText)));
    ch($('#f-brief'), true); await W(300); ok('has-brief box narrows', cnt() <= n1);
    $('#clear').click(); await W(300); ok('clear restores', cnt() === n0);
    $('#q').value = 'roof'; sub('#sf'); await W(300); const nq = cnt(); ok('search "roof" gives ' + nq, nq > 0 && nq < n0);
    $('#q').value = 'zzzzqqq'; sub('#sf'); await W(300); ok('no match shows an empty state with a way out', /No open tenders match/.test($('main').innerText) && !!$('#clear2')); $('#clear2').click(); await W(300);
    ok('each card says how long is left', Array.from(document.querySelectorAll('article.tcard .tc-line.dim')).every(x => /days left|Closes to|No closing date/.test(x.innerText)));
    ok('each card links to its source notice', Array.from(document.querySelectorAll('article.tcard .srcl')).every(a => /^https:\/\//.test(a.getAttribute('href'))));
    document.querySelector('article.tcard .tc-line').click(); await W(400); ok('tapping a card opens the tender', /^#\/tender\//.test(location.hash) && /Source notice/.test($('main').innerText) && /Scope \(summary\)/.test($('main').innerText)); window.scrollTo(0, 0); history.back(); await W(500);
    $('[data-save]').click(); await W(300); ok('save marks the bookmark', $('[data-save]').getAttribute('aria-pressed') === 'true');
    await go('/saved'); ok('saved lists 1', /All \(1\)/.test($('main').innerText)); ok('export button present', !!$('#csv'));
    $('[data-short]').click(); await W(200); ok('shortlist toggles', /Shortlist: Yes/.test($('main').innerText));
    $('[data-arch]').click(); await W(200); ok('archive moves it', /All \(0\)/.test($('main').innerText) && /Archived \(1\)/.test($('main').innerText));
    await go('/tenders/filters'); ch($('[data-add=trades]'), 'roofing'); await W(300); ch($('[data-add=regions]'), 'Scotland'); await W(300); ch($('#kind'), 'Education'); $('#min').value = '£50,000'; sub('#ff'); await W(500);
    ok('filter page applies its filters', location.hash === '#/tenders' && /All filters \(1\)/.test($('main').innerText) && $('#f-trade').value === 'roofing' && $('#f-area').value === 'Scotland'); $('#clear') && $('#clear').click(); await W(300);
    await go('/tenders/map?r=Scotland', 700); ok('map draws the UK with 12 region pins', document.querySelectorAll('.ukmap .land path').length === 12 && document.querySelectorAll('.ukmap .pin').length === 12); ok('map loads nothing from outside', !performance.getEntriesByType('resource').some(e => /openstreetmap|tile|fonts\.g/.test(e.name))); document.querySelector('.ukmap a[aria-label^="London"]').dispatchEvent(new MouseEvent('click', { bubbles: true })); await W(400); ok('tapping a pin selects the region', /Selected region: London/.test($('main').innerText)); await go('/tenders/map?r=Scotland', 400); ok('map lists the region', /Selected region: Scotland/.test($('main').innerText));
    // first-time set-up
    wipe(); await go('/start'); document.querySelector('[data-t=roofing]').click(); document.querySelector('[data-t=scaffolding]').click(); ch($('#area'), 'London'); $('#go').click(); await W(1500);
    ok('set-up saves trade and area and lands on the dashboard', location.hash === '#/' && BS.prefs().trades.join() === 'roofing,scaffolding' && $('#h-area').value === 'London' && !/Tell us your trade/.test($('main').innerText)); wipe(); localStorage.setItem('bs:seen', 'true');
    // alerts and dashboard
    await go('/alerts'); ch($('#add-trade'), 'roofing'); await W(300); ch($('#area'), 'Scotland'); await W(300); ch($('#min'), '250000'); await W(200); ch($('#max'), '50000'); await W(300);
    const p = JSON.parse(localStorage.getItem('bs:prefs')); ok('alert choices saved, sizes put in order', p.trades[0] === 'roofing' && p.areas[0] === 'Scotland' && p.min === '50000' && p.max === '250000');
    ch($('#area'), 'England'); await W(300); ok('England (all regions) is an area', JSON.parse(localStorage.getItem('bs:prefs')).areas[0] === 'England' && BS.inRegion({ regions: ['London'] }, 'England') && !BS.inRegion({ regions: ['Wales'] }, 'England'));
    ch($('#area'), 'Scotland'); await W(300);
    await go('/', 1500); ok('dashboard follows the choices', $('#h-trade').value === 'roofing' && $('#h-area').value === 'Scotland');
    // costs
    await go('/costs/estimate'); $('#project').value = 'Test job'; document.querySelectorAll('[data-k=qty]')[0].value = '100'; document.querySelectorAll('[data-k=cost]')[0].value = '2.50'; $('#hours').value = '40'; $('#rate').value = '25'; $('#overhead').value = '10'; $('#contingency').value = '5'; sub('#ef'); await W(400);
    ok('estimate: 250 + 1000, +10%, +5% = £1,444', $('.total').innerText === '£1,444'); $('#reset').click(); await W(200); sub('#ef'); await W(200); ok('estimate asks for a name', /Give the project a name/.test($('#err').innerText));
    const T = BS.estimateTotals({ items: [{ qty: 'abc', cost: '-5' }], hours: '', rate: '', overhead: '', contingency: '' }); ok('estimate ignores bad input', T.total === 0);
    await go('/costs/labour'); let r = document.querySelectorAll('[data-rate]'); r[0].value = '220'; r[0].dispatchEvent(new Event('change', { bubbles: true })); await W(300); r = document.querySelectorAll('[data-rate]'); r[1].value = '260'; r[1].dispatchEvent(new Event('change', { bubbles: true })); await W(300);
    $('[data-type=hour]').click(); await W(300); ok('hourly is day / 8', document.querySelectorAll('[data-rate]')[0].value === '27.5'); ok('official earnings shown with their caveat', /Employee pay, not a charge-out rate/.test($('main').innerText) && /Annual Survey of Hours and Earnings/.test($('main').innerText) && !/£—/.test($('.rcard .rv b').innerText)); await go('/costs/labour?cmp=1'); ok('compare trades draws a bar per trade plus your 2', document.querySelectorAll('.bar-row').length >= 12 && document.querySelectorAll('.bar-row.mine').length === 2);
    await go('/costs', 900); ok('five material tiles', document.querySelectorAll('.tiles a').length === 5); ok('materials are the government figures', /Department for Business/.test($('main').innerText)); $('#addm').value = $('#addm').querySelector('option[value]:not([value=""])').value; $('#addm').dispatchEvent(new Event('change', { bubbles: true })); await W(300); ok('watchlist grows', JSON.parse(localStorage.getItem('bs:watch')).length === 2); ok('chart names its true span', /since (Jan )?\w* ?20\d\d/.test($('main').innerText));
    // awards, companies, buyers
    await go('/awards', 600); const am = () => $('main').innerText.match(/([\d,]+) awards?\b/)[1]; const a0 = am(); ch($('[data-f=trade]'), 'roofing'); await W(600); ok('award filter narrows ' + a0 + '->' + am(), a0 !== am()); ok('awards page holds 25 at most', document.querySelectorAll('article[data-go]').length <= 25);
    location.hash = $('article[data-go] h3 a').getAttribute('href'); await W(700); $('#cmp').click(); await W(700); ok('add to comparison opens compare', location.hash === '#/awards/compare');
    const sel = $('#p1'); sel.value = sel.options[2].value; sel.dispatchEvent(new Event('change', { bubbles: true })); await W(500); ok('comparison table drawn', !!$('table.grid') && /Project B/.test($('main').innerText));
    await go('/buyers', 700); ok('buyers start on Councils, as drawn', $('[data-kind=Councils]').getAttribute('aria-pressed') === 'true'); $('[data-kind=NHS]').click(); await W(400); ok('NHS chip filters', /NHS/.test($('article').innerText)); location.hash = $('article a.btn').getAttribute('href'); await W(900); $('#follow').click(); await W(400); ok('follow buyer', $('#follow').innerText.includes('Following'));
    await go('/companies', 700); $('#q').value = 'roof'; sub('#cs'); await W(500); const fs = BS.data.suppliers.find(x => x.name === $('article h3').innerText.trim()); ok('company search by name or trade', !!fs && (/roof/i.test(fs.name) || fs.trades.some(x => x[0] === 'roofing')));
    // account
    await go('/join'); ok('sign-up offers Continue with Google', /Continue with Google/.test($('#google').innerText) && typeof BS.auth.google === 'function');
    $('#em').value = 'nope'; sub('#join'); await W(200); ok('join rejects a bad email', /valid email/.test($('#err').innerText));
    await go('/account'); ch($('[data-n=awards]'), true); ok('notification choice saved', JSON.parse(localStorage.getItem('bs:prefs')).notify.awards === true);
    $('#wipe').click(); await W(100); ok('delete asks twice', location.hash === '#/account'); $('#wipe').click(); await W(400); ok('delete clears the device', !Object.keys(localStorage).some(k => k.startsWith('bs:') && k !== 'bs:seen') && location.hash === '#/welcome');
    // safety: text from a notice can never run as code
    ok('notice text is escaped', BS.esc('<img src=x onerror=alert(1)>') === '&lt;img src=x onerror=alert(1)&gt;');
    ok('a spreadsheet formula in a notice is neutralised on export', BS.csv([['=HYPERLINK("x")']]).startsWith('"\'='));
    // data honesty
    ok('no award with a missing value is counted', BS.data.awards.every(a => !a.counted || a.value > 0));
    ok('every tender and award links to its source', BS.data.tenders.every(x => /^https:\/\/www\.(find-tender|contractsfinder)\.service\.gov\.uk\//.test(x.url)) && BS.data.awards.every(x => /^https:\/\//.test(x.url)));
    ok('no page error was thrown', !errors.length); if (errors.length) R.push('     ' + errors.slice(0, 3).join(' | '));
  } catch (e) { R.push('FAIL threw: ' + e.message + ' at ' + location.hash); }
  window.removeEventListener('error', onerr); wipe(); sessionStorage.removeItem('bs:ex');
  return R.join('\n') + '\n' + R.filter(x => x.startsWith('FAIL')).length + ' FAIL of ' + R.filter(x => /^(PASS|FAIL)/.test(x)).length;
}
