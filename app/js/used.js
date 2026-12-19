/* Find used equipment: a search that opens EarlyBurd (earlyburd.com) with the search already run.
   Only the words the visitor typed go in the address. Nothing else from Bidly is sent:
   not the company, the trades profile, tenders or estimates. EarlyBurd is only linked to: nothing here logs in to it or reads it. */
(function () {
  'use strict';
  var BS = window.BS, esc = BS.esc;
  var BASE = 'https://www.earlyburd.com/';
  /* Suggested searches by trade. Kit those trades commonly buy; no prices or savings are claimed anywhere. */
  var BY = {
    scaffolding: ['scaffold boards', 'scaffold fittings', 'ladder', 'podium steps', 'tower scaffold'],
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
    building: ['cement mixer', 'site cabin', 'generator', 'ladder', 'scaffold tower'],
    glazing: ['glass suction lifter', 'glazing trolley', 'van racking', 'step ladder', 'cutting tools'],
    insulation: ['insulation blower', 'dust extractor', 'scaffold tower', 'step ladder', 'work light'],
    'fit-out': ['site cabin', 'mitre saw', 'tower scaffold', 'dust extractor', 'laser level'],
    'repairs-maintenance': ['ladder', 'power tools', 'generator', 'van racking', 'pressure washer']
  };
  var PROVEN = ['ladder', 'cement mixer'];
  var GENERAL = ['scaffold', 'generator', 'power tools', 'generator', 'site cabin'];
  var TERM = /[^\p{L}\p{N}\s'&.\-\/+"]/gu;
  BS.usedClean = function (s) { return String(s || '').replace(TERM, ' ').replace(/\s+/g, ' ').trim().slice(0, 80); };
  /* The search address on EarlyBurd. Only the words and (if given) the place. */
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
  var NOTE = 'This opens EarlyBurd; only your search words are sent.';
  var CHECK = 'Buying used can lower what you spend, but check the condition and the safety standards yourself before you buy or use it. Bidly does not check listings and does not claim any saving.';
  BS.usedLink = function (words, label) {
    var u = BS.usedUrl(words);
    return '<a class="link usedlk" target="_blank" rel="noopener noreferrer" data-used="' + esc(words) + '" href="' + esc(u || '#/costs/used') + '">' + (label || 'Search EarlyBurd') + '</a>';
  };
  var ICON = 'https://www.earlyburd.com/icons/icon-192.png';
  var HIDE = "this.style.display='none'";
  var LOGOIMG = '<span class="ebmark" role="img" aria-label="EarlyBurd"><img class="eblogo" src="' + ICON + '" alt="" width="44" height="44" decoding="async" referrerpolicy="no-referrer" onerror="' + HIDE + '"><span class="ebword"><b>early</b><i>burd</i></span></span>';
  var LOGOSM = '<span class="ebmark sm" aria-hidden="true"><img class="eblogo" src="' + ICON + '" alt="" width="22" height="22" decoding="async" referrerpolicy="no-referrer" onerror="' + HIDE + '"><span class="ebword"><b>early</b><i>burd</i></span></span>';
  /* A promotional card with its own search box, for Home and the top of Costs. */
  BS.usedBonus = function () {
    return '<section class="card usedc promo big" id="used-promo"><div class="promohead">' + LOGOIMG + '<span class="promotag">Used kit, one search</span></div>' +
      '<h3 class="promoh">Search EarlyBurd for used equipment</h3>' +
      '<p class="promop">Cut your costs: see used listings from every marketplace at once before you buy new.</p>' +
      '<form class="usedq" role="search"><div class="search">' + I('search') + '<input class="field it" name="w" type="search" maxlength="80" placeholder="e.g. scaffold tube, ladder" aria-label="What used equipment do you need"></div><button class="btn y" type="submit">Search EarlyBurd</button></form>' +
      '<p class="promonote">' + NOTE + '</p></section>';
  };
  document.addEventListener('submit', function (e) {
    var f = e.target.closest && e.target.closest('form.usedq'); if (!f) return;
    e.preventDefault(); var u = BS.usedUrl(f.elements.w.value);
    if (!u) { BS.toast('Type what you are looking for'); return; }
    if (!window.open(u, '_blank', 'noopener,noreferrer')) location.assign(u);
  }, true);
  BS.usedCard = function () {
    return '<a class="inforow estlink" href="#/costs/used">' + LOGOSM + '<span class="grow"><b>Search EarlyBurd for used equipment</b><span class="sub">Cut your costs. Opens EarlyBurd.</span></span>' + I('chev', 'chev') + '</a>';
  };
  BS.route('/costs/used', {
    title: 'Search EarlyBurd for used equipment', tab: 'costs', nav: 'plain', tools: ['search', 'bell'], cls: 'used', wide: true,
    view: function (ctx) {
      var sug = BS.usedSuggestions(), q = ctx.query.q || '';
      return BS.back('/costs', 'Costs', '', 'chevl') + '<p class="eyebrow">Costs</p>' + BS.head('Search EarlyBurd for used equipment', '', { caps: true }) +
        '<div class="promohead" style="margin:0 0 10px">' + LOGOIMG + '</div><p class="lede">Kit is a big part of a job. Search used listings across the marketplaces EarlyBurd covers and see what is out there before you buy new.</p>' +
        '<section class="card"><form id="uf" role="search"><label class="f" for="uq">What do you need?</label><div class="search">' + I('search') + '<input class="field it" id="uq" type="search" placeholder="e.g. scaffold tube, ladder, cement mixer" maxlength="80" value="' + esc(q) + '" aria-label="What used equipment do you need"></div>' +
        '<p class="err" id="uerr" role="alert"></p><button class="btn y big block" type="submit" style="margin-top:12px">' + I('search') + 'Search EarlyBurd</button>' +
        '<p class="tiny muted" style="margin:8px 0 0">' + NOTE + ' EarlyBurd shows results near the place it already has for you. Nothing else from Bidly (your company, trades, tenders or estimates) is shared.</p></form></section>' +
        '<h2 class="sec">Searches that have worked</h2><div class="chips" id="uproven">' +
        PROVEN.map(function (w) { return '<a class="chip" target="_blank" rel="noopener noreferrer" data-used="' + esc(w) + '" href="' + esc(BS.usedUrl(w)) + '">' + esc(w) + '</a>'; }).join('') + '</div>' +
        '<h2 class="sec">More ideas for ' + (BS.prefs().trades.length ? 'your trades' : 'most trades') + '</h2><p class="tiny muted" style="margin:0">Results depend on what is listed near you. Some words may show none.</p><div class="chips" id="usug">' +
        sug.map(function (w) { return '<a class="chip" target="_blank" rel="noopener noreferrer" data-used="' + esc(w) + '" href="' + esc(BS.usedUrl(w)) + '">' + esc(w) + '</a>'; }).join('') + '</div>' +
        '<p class="small" style="margin:12px 0 4px"><b>No results?</b> The marketplaces show what is listed near the place EarlyBurd has for you. Try a shorter or broader word, for example <a class="link y" target="_blank" rel="noopener noreferrer" data-used="scaffold" href="' + esc(BS.usedUrl('scaffold')) + '">scaffold</a>, <a class="link y" target="_blank" rel="noopener noreferrer" data-used="ladder" href="' + esc(BS.usedUrl('ladder')) + '">ladder</a> or <a class="link y" target="_blank" rel="noopener noreferrer" data-used="tools" href="' + esc(BS.usedUrl('tools')) + '">tools</a>. Bidly cannot see the results, so it cannot tell you how many there are.</p>' + '<div class="row cfootr">' + I('info', 'ico-s') + '<span class="grow tiny">' + CHECK + '</span></div>';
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
