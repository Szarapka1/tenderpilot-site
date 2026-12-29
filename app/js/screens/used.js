/* Find used equipment: a search that opens earlyburd (earlyburd.com) with the search already run. earlyburd is always
   written in lower case where people read it (batch C4). Its logos are Bidly's own copies in img/ (earlyburd-eb.png on
   the rows, earlyburd-bird.png on the page), so showing them sends earlyburd nothing.
   Only the words the visitor typed go in the address. Nothing else from Bidly is sent:
   not the company, the trades profile, tenders or estimates. earlyburd is only linked to: nothing here logs in to it or reads it. */
(function () {
  'use strict';
  var BS = window.BS, esc = BS.esc;
  var BASE = 'https://www.earlyburd.com/';
  /* Suggested searches by trade. Kit those trades commonly buy; no prices or savings are claimed anywhere. */
  var BY = {
    scaffolding: ['scaffold boards', 'scaffold fittings', 'extension ladder', 'podium steps', 'tower scaffold'],
    roofing: ['roof ladder', 'roofing tools', 'cement mixer', 'scissor lift', 'safety harness'],
    electrical: ['cable drum', 'SDS drill', 'multimeter', 'step ladder', 'work light'],
    mechanical: ['pipe threader', 'pipe bender', 'press tool', 'boiler tools', 'van racking'],
    'm-and-e': ['cable drum', 'pipe bender', 'SDS drill', 'step ladder', 'work light'],
    groundworks: ['mini digger', 'plate compactor', 'dumper', 'cement mixer', 'trench box'],
    civils: ['mini digger', 'plate compactor', 'dumper', 'concrete mixer', 'trench box'],
    drainage: ['drain rods', 'mini digger', 'plate compactor', 'water pump', 'trench box'],
    demolition: ['breaker', 'dumper', 'skip', 'dust extractor', 'site fencing'],
    joinery: ['table saw', 'mitre saw', 'router', 'workbench', 'clamps'],
    plastering: ['plastering hawk', 'mixer', 'mixing paddle', 'stilts', 'tower scaffold'],
    painting: ['airless sprayer', 'step ladder', 'tower scaffold', 'sanding machine', 'dust sheets'],
    flooring: ['tile cutter', 'floor sander', 'floor grinder', 'screed pump', 'kneepads'],
    fencing: ['post driver', 'fence panels', 'post hole auger', 'cement mixer', 'nail gun'],
    landscaping: ['turf cutter', 'mini digger', 'wheelbarrow', 'chainsaw', 'rotavator'],
    bricklaying: ['brick saw', 'cement mixer', 'scaffold boards', 'mortar mixer', 'brick trolley'],
    building: ['cement mixer', 'site cabin', 'generator', 'extension ladder', 'scaffold tower'],
    glazing: ['glass suction lifter', 'glazing trolley', 'van racking', 'step ladder', 'cutting tools'],
    insulation: ['insulation blower', 'dust extractor', 'scaffold tower', 'step ladder', 'work light'],
    'fit-out': ['site cabin', 'mitre saw', 'tower scaffold', 'dust extractor', 'laser level'],
    'repairs-maintenance': ['extension ladder', 'power tools', 'generator', 'van racking', 'pressure washer']
  };
  var PROVEN = ['cement mixer'];   // 28 Dec 2026: "ladder" alone brought up Lego and DNA ladders
  var GENERAL = ['scaffold', 'generator', 'power tools', 'generator', 'site cabin'];
  var TERM = /[^\p{L}\p{N}\s'&.\-\/+"]/gu;
  BS.usedClean = function (s) { return String(s || '').replace(TERM, ' ').replace(/\s+/g, ' ').trim().slice(0, 80); };
  /* The search address on earlyburd. Only the words and (if given) the place. */
  BS.usedUrl = function (words) {
    var w = BS.usedClean(words);
    if (!w) return '';
    return BASE + 'app?q=' + encodeURIComponent(w);
  };
  BS.usedSuggestions = function () {
    var t = (BS.prefs().trades || []), out = [];
    t.forEach(function (s) { (BY[s] || []).forEach(function (w) { if (out.indexOf(w) < 0) out.push(w); }); });
    GENERAL.forEach(function (w) { if (out.length < 8 && out.indexOf(w) < 0) out.push(w); });
    return out.filter(function (w) { return PROVEN.indexOf(w) < 0; }).slice(0, 8);
  };
  /* earlyburd's search address takes only the words (no place), so Bidly cannot ask it for UK results: every link says
     the results are earlyburd's own, from another site, and not UK-specific (batch C3, C4). Batch M3: a tester got
     Craigslist listings from Port Moody, Canada, priced in CA$. earlyburd's own About page (read 21 Dec 2026) says it
     works best in Canada and the United States today, so every link says plainly that listings may be overseas and in
     another currency. */
  BS.USED_NOT_UK = 'Results are earlyburd\u2019s own, from another site, and not UK-specific: they may be overseas and not priced in \u00a3.';
  var OVERSEAS = '<span class="tag outline" id="usedabroad">May show overseas listings, not in \u00a3</span>';
  var ABROAD = 'earlyburd works best in Canada and the US today (its About page says so), so listings may be in Canada or the US and priced in CA$ or US$, not in pounds: check the place and the currency on each listing.';
  var NOTE = 'This opens earlyburd; only your search words are sent. ' + BS.USED_NOT_UK + ' ' + ABROAD;
  var CHECK = 'Buying used can lower what you spend, but check the condition and the safety standards yourself before you buy or use it. Bidly does not check listings and does not claim any saving.';
  var LOGOSM = '<span class="ebmark sm" aria-hidden="true"><img class="eblogo" src="img/earlyburd-eb.png" alt="" width="28" height="28" decoding="async"><span class="ebword"><b>early</b><i>burd</i></span></span>';
  /* The slim row: bottom of Home and Find work, and on More. The eb logo, a search box, a button and one line that
     says what it is: earlyburd's own results for used equipment, not UK-specific (Shane, batch C4: small, promotional). */
  BS.usedBonus = function () {
    return '<section class="usedc tidy slim" id="used-promo"><form class="usedq" role="search">' + LOGOSM + '<div class="search">' + I('search') + '<input class="field it" name="w" type="search" maxlength="80" placeholder="Search used equipment" aria-label="Search earlyburd for used equipment"></div><button class="btn y" type="submit">Search</button></form><p class="tiny muted usedlab"><b>Used equipment from earlyburd.</b> ' + BS.USED_NOT_UK + '</p></section>';
  };
  document.addEventListener('submit', function (e) {
    var f = e.target.closest && e.target.closest('form.usedq'); if (!f) return;
    e.preventDefault(); var u = BS.usedUrl(f.elements.w.value);
    if (!u) { BS.toast('Type what you are looking for'); return; }
    if (!window.open(u, '_blank', 'noopener,noreferrer')) location.assign(u);
  }, true);
  BS.usedCard = function () {
    return '<a class="inforow estlink" href="#/costs/used">' + LOGOSM + '<span class="grow"><b>Search earlyburd for used equipment</b><span class="sub" id="usednotuk">' + BS.USED_NOT_UK + '</span></span>' + I('chev', 'chev') + '</a>';
  };
  BS.route('/costs/used', {
    title: 'Search earlyburd for used equipment', tab: 'more', nav: 'plain', tools: ['search', 'bell'], cls: 'used', wide: true,
    view: function (ctx) {
      var sug = BS.usedSuggestions(), q = ctx.query.q || '';
      return BS.back('/costs', 'Costs', '', 'chevl') + '<p class="eyebrow">Costs</p>' + BS.head('Used equipment', '', { caps: true }) +
        '<div class="ebhero"><img class="ebbird" src="img/earlyburd-bird.png" alt="earlyburd logo" width="64" height="64" decoding="async"><p class="lede">Kit is a big part of a job. Search used listings across the marketplaces earlyburd covers and see what is out there before you buy new.</p></div>' +
        '<section class="card"><form id="uf" role="search"><label class="f" for="uq">What do you need?</label><div class="search">' + I('search') + '<input class="field it" id="uq" type="search" placeholder="e.g. scaffold tube, step ladder, cement mixer" maxlength="80" value="' + esc(q) + '" aria-label="What used equipment do you need"></div>' +
        '<p class="err" id="uerr" role="alert"></p><button class="btn y big block" type="submit" style="margin-top:12px">' + I('search') + 'Search earlyburd</button><p style="margin:8px 0 0">' + OVERSEAS + '</p>' +
        '<p class="tiny muted" style="margin:8px 0 0">' + NOTE + ' earlyburd shows results near the place it already has for you. Nothing else from Bidly (your company, trades, tenders or estimates) is shared.</p></form></section>' +
        '<h2 class="sec">A search that has worked</h2><div class="chips" id="uproven">' +
        PROVEN.map(function (w) { return '<a class="chip" target="_blank" rel="noopener noreferrer" data-used="' + esc(w) + '" href="' + BS.href(BS.usedUrl(w)) + '">' + esc(w) + '</a>'; }).join('') + '</div>' +
        '<h2 class="sec">More ideas for ' + (BS.prefs().trades.length ? 'your trades' : 'most trades') + '</h2><p class="tiny muted" style="margin:0">Results depend on what is listed near you. Some words may show none.</p><div class="chips" id="usug">' +
        sug.map(function (w) { return '<a class="chip" target="_blank" rel="noopener noreferrer" data-used="' + esc(w) + '" href="' + BS.href(BS.usedUrl(w)) + '">' + esc(w) + '</a>'; }).join('') + '</div>' +
        '<p class="small" style="margin:12px 0 4px"><b>No results?</b> The marketplaces show what is listed near the place earlyburd has for you. Try a shorter or broader word, for example <a class="link y" target="_blank" rel="noopener noreferrer" data-used="scaffold" href="' + BS.href(BS.usedUrl('scaffold')) + '">scaffold</a>, <a class="link y" target="_blank" rel="noopener noreferrer" data-used="step ladder" href="' + BS.href(BS.usedUrl('step ladder')) + '">step ladder</a> or <a class="link y" target="_blank" rel="noopener noreferrer" data-used="tools" href="' + BS.href(BS.usedUrl('tools')) + '">tools</a>. Bidly cannot see the results, so it cannot tell you how many there are.</p>' + '<div class="row cfootr">' + I('info', 'ico-s') + '<span class="grow tiny">' + CHECK + '</span></div>';
    },
    mount: function (el) {
      var f = el.querySelector('#uf'); if (!f) return;
      f.addEventListener('submit', function (e) {
        e.preventDefault();
        var u = BS.usedUrl(el.querySelector('#uq').value);
        if (!u) { el.querySelector('#uerr').textContent = 'Type what you are looking for.'; return; }
        el.querySelector('#uerr').textContent = '';
        if (!window.open(u, '_blank', 'noopener,noreferrer')) location.assign(u);
      });
    }
  });
  /* Links beside estimate lines read the line's current name when tapped. */
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[data-used-row]'); if (!a) return;
    var inp = document.querySelector('input[data-k=name][data-i="' + a.getAttribute('data-used-row') + '"]'), u = inp ? BS.usedUrl(inp.value) : '';
    if (!u) { e.preventDefault(); BS.toast('Type the item name first'); return; }
    a.setAttribute('href', u);
  }, true);
})();
