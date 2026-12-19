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
  /* Text that means a value went missing in the code: never on screen, in a label, a title or a field. */
  const BAD = /\[object Object\]|\bundefined\b|\bNaN\b/;
  const badText = () => { const m = $('main'); if (!m) return ''; const bits = [m.innerText, document.title]; m.querySelectorAll('[aria-label],[title],[placeholder],input[value]').forEach(e => bits.push(e.getAttribute('aria-label') || '', e.getAttribute('title') || '', e.getAttribute('placeholder') || '', e.value || '')); const hit = bits.find(b => BAD.test(b)); return hit ? hit.match(BAD)[0] + ' in "' + hit.slice(Math.max(0, hit.search(BAD) - 40), hit.search(BAD) + 20).replace(/\s+/g, ' ') + '"' : ''; };
  const errors = []; const onerr = e => errors.push(e.message || String(e)); window.addEventListener('error', onerr);
  try {
    wipe(); sessionStorage.removeItem('bs:ex'); localStorage.setItem('bs:seen', 'true');
    // every screen draws, fits the width, and has no dead in-app link, in the real view and in the pictured example view
    const routes = ['/welcome', '/start', '/start?s=2', '/start?s=3', '/join', '/', '/more', '/find', '/find/map', '/find/filters', '/alerts', '/bids', '/intel', '/design', '/awards', '/awards/compare', '/companies', '/buyers', '/costs', '/costs/labour', '/costs/estimate', '/pricing', '/account', '/help', '/privacy', '/terms', '/contact', '/sources',
      '/intelligence', '/tender/example', '/tender/example/brief', '/tender/example/ask', '/award/example', '/company/example', '/buyer/example'];
    const t = BS.data.tenders.find(x => x.brief) || BS.data.tenders[0];
    await go('/awards', 1800); await go('/companies', 1500); await go('/buyers', 800);
    routes.push('/tender/' + BS.id(t.id), '/tender/' + BS.id(t.id) + '/brief', '/tender/' + BS.id(t.id) + '/ask?q=close', '/award/' + BS.id(BS.data.awards[0].id), '/company/' + BS.id(BS.data.suppliers[0].id), '/buyer/' + BS.id(BS.data.buyers[0].id));
    const known = BS.routes.map(r => r.re);
    for (const mode of ['0', '1']) {
      let dead = [], wide = [], blank = [], junk = [];
      for (const p of routes) {
        await go(p + (p.includes('?') ? '&' : '?') + 'example=' + mode, 350);
        if (!$('main') || $('main').innerText.trim().length < 20 || /could not load/.test($('main').innerText)) blank.push(p);
        if (document.documentElement.scrollWidth > window.innerWidth + 1) wide.push(p);
        const bt = badText(); if (bt) junk.push(p + ': ' + bt);
        // every in-page link: a hash that is not a route (such as #all or #notices) sends the visitor Home, so it counts as dead
        document.querySelectorAll('#app a[href^="#"]').forEach(a => { const h = a.getAttribute('href'); if (!h.startsWith('#/')) { dead.push(p + ' -> ' + h); return; } const path = h.slice(1).split('?')[0]; if (!known.some(re => re.test(path))) dead.push(p + ' -> ' + path); });
        document.querySelectorAll('#app button:not([disabled])').forEach(b => { if (!b.id && !b.type.match(/submit/) && !Array.from(b.attributes).some(a => a.name.startsWith('data-'))) dead.push(p + ' button with no action: ' + b.innerText.slice(0, 20)); });
      }
      const v = mode === '1' ? ' (example view)' : '';
      ok(routes.length + ' screens draw' + v, !blank.length); if (blank.length) R.push('     ' + blank.join(', '));
      ok('no screen is wider than the window' + v, !wide.length); if (wide.length) R.push('     ' + wide.join(', '));
      ok('no dead link or button' + v, !dead.length); if (dead.length) R.push('     ' + dead.slice(0, 8).join(' | '));
      ok('no "[object Object]", "undefined" or "NaN" on any screen' + v, !junk.length); if (junk.length) R.push('     ' + junk.slice(0, 6).join(' | '));
    }
    await go('/find?example=1'); ok('example view labels its examples', /Example data/.test($('main').innerText) && /3 example tenders/.test($('main').innerText));
    await go('/find?example=0'); ok('real view shows real tenders, labelled', /Live data/.test($('main').innerText) && /open tender/.test($('main').innerText) && sessionStorage.getItem('bs:ex') == null);
    // tenders
    await go('/more'); await go('/find'); const n0 = cnt();
    ok('first page holds 20 at most', document.querySelectorAll('article.tcard').length === Math.min(20, n0));
    if (n0 > 20) { $('.pager a').click(); await W(400); ok('next page shows page 2', /Page 2 of/.test($('.pager').innerText)); await go('/find'); }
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
    await go('/bids'); ok('My bids lists 1', /All \(1\)/.test($('main').innerText)); ok('export button present', !!$('#csv'));
    $('[data-short]').click(); await W(200); ok('shortlist toggles', /Shortlist: Yes/.test($('main').innerText));
    $('[data-arch]').click(); await W(200); ok('archive moves it', /All \(0\)/.test($('main').innerText) && /Archived \(1\)/.test($('main').innerText));
    await go('/find/filters'); ch($('[data-add=trades]'), 'roofing'); await W(300); ch($('[data-add=regions]'), 'Scotland'); await W(300); ch($('#kind'), 'Education'); $('#min').value = '£50,000'; sub('#ff'); await W(500);
    ok('filter page applies its filters', location.hash === '#/find' && /All filters \(1\)/.test($('main').innerText) && $('#f-trade').value === 'roofing' && $('#f-area').value === 'Scotland'); $('#clear') && $('#clear').click(); await W(300);
    await go('/find/map?r=Scotland', 700); ok('map draws the UK with 12 regional totals and no pins', document.querySelectorAll('.ukmap .land path').length === 12 && document.querySelectorAll('.ukmap .rbadge').length === 12 && !document.querySelector('.ukmap .pinb, .ukmap .pin') && /Regional totals, not sites/.test($('main').innerText) && !/Illustrative pins/.test($('main').innerText));
    { const open = BS.applyTenderFilters(BS.tenderFilters()); const wrong = BS.data.meta.regions.filter(r => { const b = document.querySelector('.ukmap .rbadge[aria-label^="' + r + ':"] .rn'); return !b || +b.textContent !== open.filter(t => t.regions.includes(r)).length; }); ok('each region badge is that region\u2019s count of open UK tenders', !wrong.length); if (wrong.length) R.push('     ' + wrong.join(', ')); } ok('map loads nothing from outside', !performance.getEntriesByType('resource').some(e => /openstreetmap|tile|fonts\.g/.test(e.name))); document.querySelector('.ukmap a.rbadge[aria-label^="London"]').dispatchEvent(new MouseEvent('click', { bubbles: true })); await W(400); ok('tapping a pin selects the region', /Selected region: London/.test($('main').innerText)); await go('/find/map?r=Scotland', 400); ok('map lists the region', /Selected region: Scotland/.test($('main').innerText));
    // first-time set-up
    wipe(); await go('/start'); ok('set-up is step 1 of 3 and skippable', /Step 1 of 3/.test($('main').innerText) && !!$('#skip'));
    document.querySelector('[data-t=roofing]').click(); document.querySelector('[data-t=scaffolding]').click(); $('#next').click(); await W(500);
    ok('step 2 asks where and how far', location.hash === '#/start?s=2' && !!$('#area') && document.querySelectorAll('input[name=reach]').length === 3 && /not an exact site/.test($('main').innerText));
    ch($('#area'), 'London'); document.querySelector('input[name=reach][value=near]').click(); $('#next').click(); await W(500);
    ok('step 3 asks the usual job size', location.hash === '#/start?s=3' && document.querySelectorAll('[data-size]').length === 5);
    document.querySelector('[data-size="50000-250000"]').click(); $('#go').click(); await W(1500);
    const sp = BS.prefs();
    ok('set-up saves trades, area with neighbours and size, then lands on Home', location.hash === '#/' && sp.trades.join() === 'roofing,scaffolding' && sp.home === 'London' && sp.reach === 'near' && sp.areas.join() === 'London,East of England,South East' && sp.min === '50000' && sp.max === '250000' && JSON.parse(localStorage.getItem('bs:prefs')).home === 'London' && $('#h-area').value === 'London');
    ok('Home is personalised from the saved profile', /Work that fits you/.test($('main').innerText) && /Roofing, Scaffolding/.test($('.profline').innerText) && /You entered/.test($('.profline').innerText) && /Best fits for you/.test($('main').innerText));
    ok('Home only lists open tenders that match the profile', Array.from(document.querySelectorAll('.dgrid a.trow[href^="#/tender/"]')).every(a => { const t = BS.byId('tenders', decodeURIComponent(a.getAttribute('href').slice(9))); return t && BS.isOpen(t) && BS.matches(t, sp); }));
    wipe(); await go('/start?s=2'); $('#skip').click(); await W(800); ok('skip leaves the profile empty and still lands on Home', location.hash === '#/' && !BS.hasProfile() && /Personalise Bidly in 3 steps/.test($('main').innerText));
    wipe(); localStorage.setItem('bs:seen', 'true');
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
    // navigation: five destinations; account, notifications, billing and help in the header menu
    await go('/find', 500);
    ok('five main destinations in order', Array.from(document.querySelectorAll('nav.nav5 a')).map(a => a.innerText.trim()).join('|') === 'Home|Find work|My bids|Intelligence|Costs');
    ok('header menu holds account, notifications, plans and billing, help', ['Account', 'Notifications', 'Plans & billing', 'Help'].every(x => Array.from(document.querySelectorAll('.hmenu-panel a')).some(a => a.textContent.includes(x))) && !Array.from(document.querySelectorAll('nav.nav5 a')).some(a => /Account|Help|Billing/.test(a.innerText)));
    const act = p => { const a = document.querySelector('nav.nav5 a[aria-current]'); return a ? a.innerText.trim() : ''; };
    const tabs = [['/', 'Home'], ['/find/map', 'Find work'], ['/bids', 'My bids'], ['/alerts', 'My bids'], ['/intel', 'Intelligence'], ['/awards', 'Intelligence'], ['/companies', 'Intelligence'], ['/buyers', 'Intelligence'], ['/costs/labour', 'Costs']];
    let wrongTab = []; for (const [p, want] of tabs) { await go(p, 400); if (act() !== want) wrongTab.push(p + '=' + act()); }
    ok('each screen lights its destination', !wrongTab.length); if (wrongTab.length) R.push('     ' + wrongTab.join(', '));
    // old addresses keep working
    await go('/tenders', 400); ok('old /tenders goes to Find work', location.hash === '#/find' && /Find work/.test($('main h1').innerText));
    await go('/saved', 400); ok('old /saved goes to My bids', location.hash === '#/bids');
    await go('/tenders/map?r=Wales', 500); ok('old map address keeps its query', location.hash === '#/find/map?r=Wales' && /Selected region: Wales/.test($('main').innerText));
    // splash
    await go('/welcome', 400); const wt = $('main').innerText.replace(/\s+/g, ' ');
    ok('splash headline, sub and two buttons as specified', /Win the work, not the paperwork\./.test(wt) && wt.includes('Find construction contracts that fit your business, see who won similar jobs and know what the work is worth.') && $('.hb1').innerText.trim().startsWith('Find work') && $('.hb1').getAttribute('href') === '#/find' && $('.hb2').innerText.trim() === 'Get free tender alerts' && $('.hb2').getAttribute('href') === '#/join');
    // tender details: requirements are text, eligibility has three honest states, Bidly does not submit
    ok('a brief\u2019s named lists become text', BS.prepareLines({ insurance: ['Public liability £5m'], accreditations: [], documents: ['Register on the portal', { name: 'Form A' }] }).join('|') === 'Insurance: Public liability £5m|Register on the portal|Name: Form A');
    let objBug = []; for (const x of BS.data.tenders.filter(x => x.brief)) { await go('/tender/' + BS.id(x.id), 250); if (/\[object Object\]/.test(document.body.innerText)) objBug.push(x.id); }
    ok('no tender shows [object Object] (' + BS.data.tenders.filter(x => x.brief).length + ' with briefs checked)', !objBug.length); if (objBug.length) R.push('     ' + objBug.slice(0, 3).join(', '));
    const tb = BS.data.tenders.find(x => x.brief && x.brief.prepare); if (tb) { await go('/tender/' + BS.id(tb.id), 300); ok('brief requirements are labelled as Bidly\u2019s reading', /From Bidly.s brief/.test($('main').innerText) && /Inferred/.test($('main').innerText)); }
    const tv = BS.data.tenders.find(x => BS.isOpen(x) && x.value && x.trades.length && x.regions.some(r => r !== 'UK-wide') && x.deadline);
    wipe(); localStorage.setItem('bs:seen', 'true'); await go('/tender/' + BS.id(tv.id) + '?x=0', 400);
    ok('with no profile, eligibility is Needs checking', $('#elig .elig-head').innerText.includes('Needs checking') && /Set up in 3 steps/.test($('#elig').innerText));
    ok('Bidly says it does not submit to portals and links the official notice', /Bidly does not submit bids to procurement portals/.test($('.portal-note').innerText) && $('.portal-note a').getAttribute('href') === tv.url);
    const reg = tv.regions.find(r => r !== 'UK-wide');
    BS.savePrefs(Object.assign(BS.prefs(), { trades: [tv.trades[0]], areas: [reg], home: reg, reach: 'region', min: String(Math.floor(tv.value / 2)), max: String(Math.ceil(tv.value * 2)) })); await go('/tender/' + BS.id(tv.id) + '?x=1', 400);
    ok('a full match is Confirmed against the information available', $('#elig .elig-head').innerText.includes('Confirmed against the information available') && document.querySelectorAll('#elig .elig-row').length === 4);
    ok('each eligibility line says where it came from', Array.from(document.querySelectorAll('#elig .elig-row')).every(r => r.querySelector('.prov')));
    const other = BS.data.meta.regions.find(r => !BS.inRegion({ regions: tv.regions.filter(x => x !== 'UK-wide') }, r) && r !== 'England');
    BS.savePrefs(Object.assign(BS.prefs(), { areas: [other], home: other })); await go('/tender/' + BS.id(tv.id) + '?x=2', 400);
    ok('another region gives Does not appear to meet', $('#elig .elig-head').innerText.includes('Does not appear to meet'));
    const nv = BS.data.tenders.find(x => BS.isOpen(x) && !x.value);
    if (nv) { BS.savePrefs(Object.assign(BS.prefs(), { areas: [], home: '', reach: 'uk' })); ok('no published value means Needs checking, not a guess', BS.eligibility(nv).rows.find(r => r.k === 'Job size').s === 'check'); }
    ok('only the three states exist', ['ok', 'check', 'no'].every(k => BS.ELIG[k]) && Object.keys(BS.ELIG).length === 3);
    // my bids: status set by the visitor
    wipe(); localStorage.setItem('bs:seen', 'true'); BS.toggleSaved(tv.id); await go('/bids', 400);
    const st = $('[data-status]'); st.value = 'preparing'; st.dispatchEvent(new Event('change', { bubbles: true })); await W(400);
    ok('a bid status is set by the visitor and kept', BS.saved()[tv.id].status === 'preparing' && /Preparing a bid/.test($('.stsum').innerText) && /You entered/.test($('main').innerText));
    ok('My bids holds the alerts summary', /Tender alerts/.test($('.alsum').innerText) && !!document.querySelector('.alsum a[href="#/alerts"]'));
    await go('/', 800); ok('Home counts tracked bids by your status', /Preparing a bid/.test($('main').innerText));
    // intelligence
    await go('/intel', 900); const n = +$('.istats .stat b').innerText.replace(/,/g, '');
    ok('Intelligence counts every award notice (' + n + ')', n === BS.data.awards.length && /Who wins this work/.test($('main').innerText) && /Who buys it/.test($('main').innerText));
    BS.savePrefs(Object.assign(BS.prefs(), { trades: ['roofing'], areas: ['Scotland'] })); await go('/intel?x=1', 600);
    const sc = BS.data.awards.filter(a => a.trades.includes('roofing') && BS.inRegion(a, 'Scotland')).length;
    ok('Intelligence narrows to your trades and area (' + sc + ')', +$('.istats .stat b').innerText.replace(/,/g, '') === sc);
    await go('/intel?example=1', 400); ok('Intelligence example view is labelled', /Example data/.test($('main').innerText)); await go('/bids?example=1', 400); ok('My bids example view is labelled', /Example data/.test($('main').innerText)); await go('/intel?example=0', 300);
    await go('/design', 300); ok('design page lists the components', ['Colour', 'Type scale', 'Spacing', 'Buttons', 'Chips', 'Badges', 'Cards', 'Inputs', 'Toast', 'Nav item', 'Split pane'].every(x => $('main').innerText.includes(x)));
    wipe(); localStorage.setItem('bs:seen', 'true');
    // account
    await go('/join'); ok('sign-up offers Continue with Google', /Continue with Google/.test($('#google').innerText) && typeof BS.auth.google === 'function');
    $('#em').value = 'nope'; sub('#join'); await W(200); ok('join rejects a bad email', /valid email/.test($('#err').innerText));
    await go('/account'); const pb = localStorage.getItem('bs:prefs');
    ok('Account email switches are shown as not available, switched off', ['match', 'awards', 'product'].every(k => $('[data-n=' + k + ']').disabled && !$('[data-n=' + k + ']').checked) && (($('#notify').innerText.match(/Not available yet/g) || []).length === 3) && /does not send any email/.test($('#notify').innerText));
    $('[data-n=awards]').click(); $('[data-n=product]').click(); await W(200); ok('pressing them saves nothing and says nothing was saved', localStorage.getItem('bs:prefs') === pb && !(document.querySelector('.toast') && /Saved/.test(document.querySelector('.toast').innerText)));
    ok('Account says the subscription is free and plans are not on sale (no "Manage")', /Paid plans are not on sale/.test($('main').innerText) && !/Manage/.test($('.acc').innerText));
    $('#wipe').click(); await W(100); ok('delete asks twice', location.hash === '#/account'); $('#wipe').click(); await W(400); ok('delete clears the device', !Object.keys(localStorage).some(k => k.startsWith('bs:') && k !== 'bs:seen') && location.hash === '#/welcome');
    // ── audit fixes (n4) ──
    wipe(); localStorage.setItem('bs:seen', 'true');
    // 1. overseas work is never placed in a UK region, the UK map or the price guides
    const cyp = BS.data.tenders.find(x => /Watsons Mole/i.test(x.title));
    if (cyp) ok('MOD Cyprus tender is outside the UK, not West Midlands', cyp.overseas === 'Cyprus' && cyp.regions.join() === 'Outside the UK' && !BS.inRegion(cyp, 'West Midlands') && !BS.inRegion(cyp, 'England') && (cyp.noticeRegions || []).includes('West Midlands'));
    const emb = BS.data.awards.filter(a => /British (Embassy|High Commission)/i.test(a.title + ' ' + (a.description || '')));
    ok('embassy awards (' + emb.length + ') are outside the UK, not UK-wide', emb.length > 0 && emb.every(a => a.overseas && !a.regions.includes('UK-wide') && !BS.inRegion(a, 'London')));
    const abroadOpen = BS.data.tenders.filter(x => BS.isOpen(x) && x.overseas);
    await go('/find', 500); ok('Find work lists no overseas tender and counts open UK tenders only (' + BS.openTenders().length + ')', cnt() === BS.openTenders().length && BS.applyTenderFilters(BS.tenderFilters()).every(x => !x.overseas && BS.isOpen(x)));
    if (abroadOpen.length) { $('#abroad').click(); await W(400); const nAll = cnt(); let lab = true; if (cyp && BS.isOpen(cyp)) { $('#q').value = 'Watsons Mole'; sub('#sf'); await W(400); lab = /Region: Outside the UK \(Cyprus\)/.test($('main').innerText); $('#q').value = ''; sub('#sf'); await W(300); }
      ok('work outside the UK can be shown on request, labelled', nAll === BS.openTenders().length + abroadOpen.length && lab); $('#abroad').click(); await W(300); }
    if (cyp) { await go('/find/map?r=West%20Midlands', 600); ok('map: Cyprus work is not in West Midlands, it is listed apart', !$('#sheet').innerText.includes(cyp.title) && (!BS.isOpen(cyp) || $('#offmap').innerText.includes(cyp.title)) && /Outside the UK/.test($('#offmap').innerText)); }
    ok('map shows the UK-wide and outside-UK counts beside the map', /name no single region/.test($('#offmap') ? $('#offmap').innerText : '') && new RegExp('Outside the UK \\(' + abroadOpen.length + '\\)').test($('#offmap').innerText));
    if (cyp) {
      await go('/tender/' + BS.id(cyp.id), 400); ok('overseas tender page says outside the UK and does not appear to meet', /Outside the UK \(Cyprus\)/.test($('main').innerText) && (!BS.isOpen(cyp) || $('#elig .elig-head').innerText.includes('Does not appear to meet')));
      await go('/tender/' + BS.id(cyp.id) + '/brief', 600); ok('overseas tender gets no UK guide price', /£— to £—/.test($('.gv').innerText) && /outside the UK/.test($('main').innerText));
    }
    const cmpT = BS.data.tenders.find(x => !x.overseas && x.trades.length && !(x.brief && x.brief.similar_wins && x.brief.similar_wins.length));
    if (cmpT) { await go('/tender/' + BS.id(cmpT.id) + '/brief', 500); const ids = new Set(BS.data.awards.filter(a => a.overseas).map(a => a.id)); ok('a UK brief lists no overseas award as comparable', Array.from(document.querySelectorAll('.comps a[href^="#/award/"]')).every(a => !ids.has(decodeURIComponent(a.getAttribute('href').slice(8))))); }
    if (emb[0]) { await go('/award/' + BS.id(emb[0].id), 400); ok('embassy award page says outside the UK, marked Inferred', /Outside the UK/.test($('main').innerText) && /Inferred/.test($('.adet').innerText) && !/UK-wide/.test($('.adet .kvs').innerText)); }
    await go('/intel', 900); const medN = BS.data.awards.filter(a => a.counted && a.value && !a.overseas).length; ok('Intelligence median leaves out work outside the UK (' + medN + ' values)', $('main').innerText.includes('median of ' + medN.toLocaleString('en-GB').replace(/,/g, '') + ' ') || $('main').innerText.includes('median of ' + medN + ' '));
    // 3. closed tenders are marked and never counted as open
    const closedT = BS.data.tenders.filter(x => !BS.isOpen(x));
    ok('closed tenders (' + closedT.length + ' of ' + BS.data.tenders.length + ') are not in the open list', closedT.length > 0 && BS.applyTenderFilters(BS.tenderFilters()).every(x => BS.isOpen(x)));
    await go('/find', 400); ok('Find work says how many closed notices are not listed', new RegExp(closedT.length + ' closed notices? (is|are) not listed').test($('#cntnote').innerText));
    await go('/tender/' + BS.id(closedT[0].id), 400); ok('a closed tender is marked Closed', /Closed/.test($('.tdet .tag').innerText) && /Closed\./.test($('.closed-note').innerText) && $('#elig .elig-head').innerText.includes('Does not appear to meet'));
    ok('a tender is open until its closing time, not to midnight', !BS.isOpen({ deadline: new Date(Date.now() - 3600e3).toISOString() }) && BS.isOpen({ deadline: new Date(Date.now() + 3600e3).toISOString() }) && /^Closed/.test(BS.left({ deadline: new Date(Date.now() - 3600e3).toISOString() }).text));
    await go('/sources', 600); ok('Sources counts open UK tenders, closed and overseas apart', $('main').innerText.includes('Open UK tenders\t' + BS.openTenders().length) && $('main').innerText.includes('Closed tender notices (not listed)\t' + closedT.length) && !/Open and recent tenders/.test($('main').innerText));
    const busy = BS.data.buyers.find(b => b.open_tenders !== BS.buyerOpen(b.id));
    if (busy) { await go('/buyer/' + BS.id(busy.id), 800); ok('buyer open count is today\u2019s open tenders (' + BS.buyerOpen(busy.id) + ', not ' + busy.open_tenders + ')', $('main').innerText.includes(BS.buyerOpen(busy.id) + ' open now')); }
    // 2. no fake success: every control works or says it is not available
    await go('/pricing', 400); ok('Pricing: Pro is shown as not available, switched off, with the reason', $('#pro').disabled && /not available yet/i.test($('#pro').innerText) && /nothing to buy or join yet/.test($('#pro-why').innerText) && !document.querySelector('.ppill'));
    $('#pro').click(); await W(200); ok('pressing Pro records nothing', localStorage.getItem('bs:pro') == null && location.hash === '#/pricing');
    ok('Pricing claims no feature that does not exist and no alert emails', !/Weekly matching alerts \(email\)|Full tender details|scaffolding cost insights|Get free alerts/.test($('main').innerText) && /Email alerts — not available yet/.test($('main').innerText));
    await go('/costs', 900); $('#manage').click(); await W(300); ok('Watchlist "Manage" stays on Costs and opens the add list', location.hash.startsWith('#/costs') && document.activeElement === $('#addm'));
    await go('/awards/compare', 700); $('[data-srcs]').click(); await W(300); ok('Compare "View source notices" stays on Compare and goes to the notice links', location.hash === '#/awards/compare' && !!document.activeElement.closest('#cmp-srcs, #notices') && /^https:/.test(document.activeElement.getAttribute('href') || ''));
    localStorage.setItem('bs:email', JSON.stringify('test@example.com'));
    await go('/join', 300); ok('Join does not promise alert emails', /Email alerts: not available yet/.test($('main').innerText) && /Create free account/.test($('#join button[type=submit]').innerText) && !/Get free alerts/.test($('main').innerText));
    await go('/alerts', 400); ok('Alerts says emails are not available and switches them off', !!$('#alerts-off') && Array.from(document.querySelectorAll('input[name=freq]')).every(x => x.disabled) && $('#only').disabled && !/Alerts go to/.test(document.body.innerText));
    await go('/bids', 400); ok('My bids alerts card says nothing is emailed', /not available yet, so nothing is sent/.test($('.alsum').innerText));
    await go('/help', 300); ok('Help does not claim alert emails are sent', /Not yet\. Bidly does not send alert emails/.test($('main').textContent) && !/Every alert email has a link to stop them at once\.'/.test($('main').textContent));
    localStorage.removeItem('bs:email');
    // 3. honest labels
    await go('/costs/labour', 500); ok('labour cards say "Median employee pay", never "Benchmark rate"', document.querySelectorAll('.rcard').length > 5 && Array.from(document.querySelectorAll('.rcard .rv .l')).every(l => l.innerText.trim() === 'Median employee pay') && !/Benchmark rate/.test($('main').innerText));
    ok('labour: no dead region select and no dead chevrons', !$('#lr') && /UK only/.test($('#lr-note').innerText) && !document.querySelector('.rcard .chev'));
    const br = BS.data.tenders.find(x => x.brief && x.brief.bid_or_skip);
    if (br) { await go('/tender/' + BS.id(br.id) + '/brief', 600); ok('brief "Our read" is labelled Inferred with its basis and date', /Our read/.test($('main').innerText) && !!$('.ourread-basis .prov.inf') && /an opinion, not from the notice/.test($('.ourread-basis').innerText) && (!br.brief.researched || $('.ourread-basis').innerText.includes(BS.date(br.brief.researched)))); }
    const brb = BS.data.tenders.find(x => x.brief && x.brief.likely_bidders && x.brief.likely_bidders.length);
    if (brb) { await go('/tender/' + BS.id(brb.id) + '/brief', 600); ok('likely bidders are labelled Inferred', /Who you may be up against\s*Inferred/.test($('main').innerText)); }
    await go('/companies', 700); location.hash = $('article a.btn').getAttribute('href'); await W(900);
    ok('Likely competitors are Inferred with their basis, and the page says "as published", not "Verified"', /Inferred/.test($('.rivals').innerText) && /share this supplier.s main trade/.test($('.rivals').innerText) && !/Live data/.test($('.rivals').innerText) && !/Verified/.test($('main').innerText));
    let scaf = []; for (const p of ['/', '/awards', '/buyers', '/costs', '/costs/labour', '/costs/estimate', '/pricing', '/alerts', '/account']) { await go(p + '?example=0', 500); document.querySelectorAll('main .lede, main h1').forEach(e => { if (/scaffold/i.test(e.innerText)) scaf.push(p + ': ' + e.innerText.slice(0, 50)); }); }
    await go('/costs/estimate', 300); $('#reset').click(); await W(300); document.querySelectorAll('[data-k=name]').forEach(e => { if (/scaffold|tube|boards|fittings/i.test(e.value)) scaf.push('estimate row: ' + e.value); }); if (/scaffold/i.test($('#project').placeholder)) scaf.push('estimate placeholder');
    ok('no scaffold-only copy in generic places (real view)', !scaf.length); if (scaf.length) R.push('     ' + scaf.slice(0, 5).join(' | '));
    // 4. route alias
    await go('/intelligence', 600); ok('#/intelligence opens Intelligence (#/intel)', location.hash === '#/intel' && /Intelligence/.test($('main h1').innerText));
    // 5. every tender page and brief is free of "[object Object]", "undefined" and "NaN"
    let tj = []; for (const x of BS.data.tenders) { for (const suf of ['', '/brief']) { location.hash = '#/tender/' + BS.id(x.id) + suf; await W(60); const b = badText(); if (b) tj.push(x.id.slice(-8) + suf + ': ' + b); } }
    ok('all ' + BS.data.tenders.length + ' tenders and their briefs are free of [object Object]/undefined/NaN', !tj.length); if (tj.length) R.push('     ' + tj.slice(0, 4).join(' | '));
    wipe(); localStorage.setItem('bs:seen', 'true');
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

/* Tablet and desktop checks. Run at 820 and 1366 wide:  await (await import('./tests/e2e.js')).runWide() */
export async function runWide() {
  const W = ms => new Promise(r => setTimeout(r, ms)), $ = s => document.querySelector(s), R = [];
  const ok = (n, c) => R.push((c ? 'PASS ' : 'FAIL ') + n);
  const go = async (p, ms) => { location.hash = '#' + p; await W(ms || 600); };
  const w = window.innerWidth, desk = w >= 1024, tag = ' (' + w + 'px)';
  try {
    sessionStorage.removeItem('bs:ex'); localStorage.setItem('bs:seen', 'true');
    await go('/find', 900);
    const nav = $('nav.nav5').getBoundingClientRect();
    ok('the five destinations are a left rail' + tag, nav.left === 0 && nav.height > 400 && nav.width < 260 && $('#app').getBoundingClientRect().left === 0 && $('main').getBoundingClientRect().left >= nav.width);
    let wide = []; for (const p of ['/', '/find', '/bids', '/intel', '/awards', '/companies', '/buyers', '/costs', '/design', '/welcome', '/start']) { await go(p, 500); if (document.documentElement.scrollWidth > window.innerWidth + 1) wide.push(p); }
    ok('no screen is wider than the window' + tag, !wide.length); if (wide.length) R.push('     ' + wide.join(', '));
    if (desk) {
      await go('/find', 900);
      ok('Find work is a split pane: list left, tender right', !!$('.split .pane-list article.tcard') && /Tender details|Can you bid/.test($('.pane-detail').innerText) && $('.pane-detail').getBoundingClientRect().left > $('.pane-list').getBoundingClientRect().right);
      const second = document.querySelectorAll('.pane-list article.tcard h3 a')[1]; const href = second.getAttribute('href');
      second.click(); await W(700);
      ok('a tap in the list opens the tender at right and stays on Find work', location.hash.startsWith('#/find?') && location.hash.includes('sel=') && $('.pane-detail').innerText.includes(BS.byId('tenders', decodeURIComponent(href.slice(9))).title) && !!$('.pane-list .is-sel'));
      await go('/awards', 1500); ok('Intelligence awards are a split pane', !!$('.split .pane-detail .adet'));
      await go('/intel', 1500); ok('Intelligence hub shows the chosen item at right', !!$('.split .pane-detail') && $('.pane-detail').innerText.length > 50);
      await go('/', 1200); const cols = $('.dgrid') && getComputedStyle($('.dgrid')).gridTemplateColumns.split(' ').length; ok('Home uses two columns', cols === 2);
      await go('/bids', 500); ok('My bids uses two columns', getComputedStyle($('.bids-grid')).gridTemplateColumns.split(' ').length === 2);
    } else {
      await go('/find', 800); ok('no split pane below 1024px' + tag, !$('.split'));
    }
    // Costs, alerts, account, pricing and the map use the width (n4)
    const cols = s => { const e = $(s); return e ? getComputedStyle(e).gridTemplateColumns.split(' ').filter(Boolean).length : 0; };
    const mainW = () => $('main').getBoundingClientRect().width;
    await go('/costs/labour', 600); ok('labour rate cards sit ' + (desk ? 3 : 2) + ' across' + tag, cols('.rcards.grid') === (desk ? 3 : 2));
    await go('/pricing', 400); const pl = document.querySelectorAll('.plan'); ok('pricing plans side by side' + tag, pl.length === 2 && Math.abs(pl[0].getBoundingClientRect().top - pl[1].getBoundingClientRect().top) < 2 && pl[1].getBoundingClientRect().left > pl[0].getBoundingClientRect().right);
    if (desk) {
      const lay = [['/costs', '.cgrid'], ['/costs/estimate', '.egrid'], ['/alerts', '.agrid'], ['/account', '.accgrid'], ['/find/map', '.mapgrid']];
      let one = []; for (const [p, sel] of lay) { await go(p, 700); if (cols(sel) !== 2 || mainW() < 1000) one.push(p + ' cols=' + cols(sel) + ' main=' + Math.round(mainW())); }
      ok('Costs, estimate, alerts, account and map are two columns on a wide main, not a stretched phone column', !one.length); if (one.length) R.push('     ' + one.join(', '));
      await go('/pricing', 400); ok('pricing uses the desktop width' + tag, mainW() > 1000);
    }
    const BAD = /\[object Object\]|\bundefined\b|\bNaN\b/; let junk = [];
    for (const p of ['/', '/find', '/find/map', '/bids', '/alerts', '/intel', '/awards', '/companies', '/buyers', '/costs', '/costs/labour', '/costs/estimate', '/account', '/pricing', '/sources']) { await go(p, 600); if (BAD.test($('main').innerText)) junk.push(p); }
    ok('no "[object Object]", "undefined" or "NaN" on any screen' + tag, !junk.length); if (junk.length) R.push('     ' + junk.join(', '));
  } catch (e) { R.push('FAIL threw: ' + e.message + ' at ' + location.hash); }
  return R.join('\n') + '\n' + R.filter(x => x.startsWith('FAIL')).length + ' FAIL of ' + R.filter(x => /^(PASS|FAIL)/.test(x)).length;
}
