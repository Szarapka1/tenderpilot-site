/* Bidly core: data, what is kept on this device, page switching, the shared frame and small helpers.
   Every figure shown comes from a published notice or an official statistic. A value a notice does not
   give is shown as a dash and never filled in. The pictured examples (?example=1) are labelled as examples. */
(function () {
  'use strict';
  var BS = window.BS = { routes: [], data: {}, config: {} };
  var KEY = 'bs:';

  // ── helpers ──
  BS.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var esc = BS.esc;
  BS.money = function (v) {
    if (v == null || v === '' || isNaN(v)) return '£—';
    return '£' + Math.round(Number(v)).toLocaleString('en-GB');
  };
  BS.moneyShort = function (v) {
    if (v == null || isNaN(v)) return '£—';
    v = Number(v);
    if (v >= 1e9) return '£' + (v / 1e9).toFixed(1).replace(/\.0$/, '') + 'bn';
    if (v >= 1e6) return '£' + (v / 1e6).toFixed(1).replace(/\.0$/, '') + 'm';
    if (v >= 1e4) return '£' + Math.round(v / 1e3) + 'k';
    return BS.money(v);
  };
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  BS.date = function (iso, short) {
    if (!iso) return '—';
    var m = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(iso);
    if (!m) return '—';
    if (!m[3]) return MON[+m[2] - 1] + ' ' + m[1];
    return ('0' + (+m[3])).slice(-2) + ' ' + MON[+m[2] - 1] + (short ? '' : ' ' + m[1]);
  };
  /* "Fri 28 Mar 2025, 17:00" */
  BS.dateTime = function (iso) {
    if (!iso) return '—';
    var d = new Date(iso.slice(0, 10) + 'T12:00:00Z');
    return DAY[d.getUTCDay()] + ' ' + (+iso.slice(8, 10)) + ' ' + MON[+iso.slice(5, 7) - 1] + ' ' + iso.slice(0, 4) + (iso.length > 15 ? ', ' + iso.slice(11, 16) : '');
  };
  BS.today = function () { return new Date().toISOString().slice(0, 10); };
  BS.daysTo = function (iso) { return iso ? Math.ceil((Date.parse(iso) - Date.now()) / 864e5) : null; };
  BS.tradeName = function (slug) { var t = (BS.data.meta.trades || []).filter(function (x) { return x[0] === slug; })[0]; return t ? t[1] : slug; };
  BS.shortTrade = function (slug) { return BS.tradeName(slug).split(/ &|,| \(/)[0]; };
  BS.options = function (pairs, chosen, first) {
    return (first != null ? '<option value="">' + esc(first) + '</option>' : '') + pairs.map(function (p) {
      var v = Array.isArray(p) ? p[0] : p, l = Array.isArray(p) ? p[1] : p;
      return '<option value="' + esc(v) + '"' + (String(v) === String(chosen) ? ' selected' : '') + '>' + esc(l) + '</option>';
    }).join('');
  };
  BS.ENGLAND = ['North East', 'North West', 'Yorkshire and the Humber', 'East Midlands', 'West Midlands', 'East of England', 'London', 'South East', 'South West'];
  BS.regionOptions = function (chosen, first, england) { return BS.options((england ? [['England', 'England (all regions)']] : []).concat(BS.data.meta.regions), chosen, first); };
  BS.tradeOptions = function (chosen, first) { return BS.options(BS.data.meta.trades, chosen, first); };
  BS.toast = function (text) {
    var old = document.querySelector('.toast'); if (old) old.remove();
    var t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = text;
    document.body.appendChild(t); setTimeout(function () { t.remove(); }, 2600);
  };
  /* Work outside the UK. Notices with no UK delivery region fall back to the buyer's address (so MOD work in Cyprus
     shows as the West Midlands) or to "UK-wide" (so British Embassy works abroad look national). Bidly reads the notice
     text for an overseas place or post; a hit moves the item out of every UK region, the map and the price guides. */
  var ABROAD = /\b(British (?:Embassy|High Commission|Consulate)|Embassy (?:in|of|at)|High Commission|Consulate|Cyprus|Dhekelia|Akrotiri|Gibraltar|Falkland Islands|Ascension Island|St Helena|Diego Garcia|Brunei|Belize|Islamabad|Pakistan|Tokyo|Manila|Philippines|Jakarta|Indonesia|Ottawa|New Delhi|Nepal|Kathmandu|Beekman Place)\b/i;
  var ABROAD_PLACE = { dhekelia: 'Cyprus', akrotiri: 'Cyprus', cyprus: 'Cyprus', islamabad: 'Pakistan', pakistan: 'Pakistan', tokyo: 'Japan', manila: 'the Philippines', philippines: 'the Philippines', jakarta: 'Indonesia', indonesia: 'Indonesia', ottawa: 'Canada', 'new delhi': 'India', nepal: 'Nepal', kathmandu: 'Nepal', 'beekman place': 'the USA' };
  BS.OUTSIDE = 'Outside the UK';
  BS.markAbroad = function (x) {
    if (x.overseas != null) return x;
    var m = ABROAD.exec([x.title, x.description || '', x.buyer || ''].join(' '));
    if (!m) { x.overseas = ''; return x; }
    var w = m[1].toLowerCase();
    x.overseas = ABROAD_PLACE[w] || (/embassy|commission|consulate/.test(w) ? 'a UK post abroad' : m[1]);
    x.overseasWhy = m[1];
    x.noticeRegions = x.regions;            // what the export gave (often the buyer's UK address)
    x.regions = [BS.OUTSIDE];
    return x;
  };
  /* Award notices as the export gives them (audit 24, 25). Display-layer fixes until tools/export_data.py keeps the
     notice's published date and currency:
     - a date later than today cannot be an award date (2 notices: 26 Dec 2026, 8 Dec 2027). It is kept as dateGiven,
       shown as "not reliable", and sorted after every dated award instead of first under "Latest first";
     - the export carries no currency. Values are shown in £, labelled "currency not kept in Bidly's data"; work outside
       the UK is marked "currency not confirmed". When the export adds a.currency, any non-GBP value is shown in its
       own currency and left out of every £ total, median and guide price. */
  BS.fixAward = function (a) {
    if (a.date && a.date > BS.today()) { a.dateGiven = a.date; a.date = ''; }
    if (a.currency && a.currency !== 'GBP') { a.foreign = a.currency; a.counted = false; }
    return a;
  };
  BS.awardDate = function (a, short) {
    if (a.date) return BS.date(a.date, short);
    return a.dateGiven ? (short ? 'Date not reliable' : 'Not reliable: the notice gives ' + BS.date(a.dateGiven) + ', a date in the future') : 'Not given';
  };
  BS.awardMoney = function (a, short) {
    if (!a.value) return '£—';
    if (a.foreign) return a.foreign + ' ' + Math.round(a.value).toLocaleString('en-GB');
    var v = short ? BS.moneyShort(a.value) : BS.money(a.value);
    return a.overseas ? v + ' (currency not confirmed)' : v;
  };
  BS.CURRENCY_NOTE = 'Shown in £. Bidly\u2019s data does not yet keep the currency written on the notice; UK notices are normally in pounds.';
  /* ONS ASHE labour file (audit 26): the file says edition "2026 provisional" but records a release date of
     22 Oct 2025, before that edition could exist. Show the edition from the file, not a date that contradicts it,
     and say the file is not refreshed automatically. */
  BS.labourEdition = function (L) {
    if (!L || L.editionText) return L;
    var ed = L.edition || '', year = (/(20\d\d)/.exec(ed) || /(20\d\d)/.exec(L.table || '') || [])[1], rel = L.released || '';
    var clash = year && rel && rel.slice(0, 4) < year;
    L.editionText = 'ASHE ' + (ed || 'edition not stated') + (rel && !clash ? ', released ' + BS.date(rel) : '');
    L.editionWarn = (clash ? 'The release date in Bidly\u2019s copy (' + BS.date(rel) + ') is earlier than this edition, so it is not shown. ' : '') +
      (/provisional/i.test(ed) ? 'Provisional figures: ONS revises them a year later. ' : '') + 'Bidly\u2019s copy is not refreshed automatically; check the ONS page for a newer edition.';
    return L;
  };
  BS.inRegion = function (item, region) {
    if (!region) return true;
    if (item.overseas) return false;
    if (item.regions.indexOf('UK-wide') >= 0) return true;
    if (region === 'England') return item.regions.some(function (r) { return BS.ENGLAND.indexOf(r) >= 0; });
    return item.regions.indexOf(region) >= 0;
  };
  /* "North West (England)", "Scotland", "UK-wide" */
  BS.regionLabel = function (r) { return BS.ENGLAND.indexOf(r) >= 0 ? r + ' (England)' : r; };
  BS.regionsLabel = function (list, item) {
    if (item && item.overseas) return BS.OUTSIDE + ' (' + item.overseas + ')';
    if (!list || !list.length) return 'UK-wide';
    if (list.length === 1) return BS.regionLabel(list[0]);
    return BS.regionLabel(list[0]) + ' +' + (list.length - 1);
  };
  var KIND_TYPE = { Councils: 'Local authority', NHS: 'NHS', Education: 'Education', Housing: 'Housing provider', Other: 'Public sector' };
  var KIND_LONG = { Councils: 'Public sector (council)', NHS: 'Public sector (NHS)', Education: 'Public sector (education)', Housing: 'Public sector (housing)', Other: 'Public sector' };
  BS.buyerType = function (kind) { return KIND_TYPE[kind] || 'Public sector'; };
  BS.buyerTypeLong = function (kind) { return KIND_LONG[kind] || 'Public sector'; };

  // ── kept on this device ──
  BS.get = function (name, fallback) {
    try { var v = localStorage.getItem(KEY + name); return v == null ? fallback : JSON.parse(v); } catch (e) { return fallback; }
  };
  BS.set = function (name, value) { try { localStorage.setItem(KEY + name, JSON.stringify(value)); } catch (e) { /* private mode: nothing is kept */ } if (BS.auth) BS.auth.changed(name); };
  BS.prefs = function () {
    var p = BS.get('prefs', {}) || {};
    return {
      trades: p.trades || [], areas: p.areas || [], min: p.min || '', max: p.max || '', frequency: p.frequency || 'weekly',
      window: p.window != null ? p.window : '30', matchedOnly: p.matchedOnly !== false,
      notify: Object.assign({ match: true, awards: false, product: true }, p.notify || {}),
      home: p.home || (p.areas && p.areas[0]) || '', reach: p.reach || (p.areas && p.areas.length > 1 ? 'near' : 'region')
    };
  };
  /* Regions that share a land border (or, for Wales and the South West, the Severn crossings). Northern Ireland
     shares none within the UK. Used only when the visitor chooses "my region and the ones next to it". */
  BS.NEAR = { 'North East': ['North West', 'Yorkshire and the Humber', 'Scotland'], 'North West': ['North East', 'Yorkshire and the Humber', 'West Midlands', 'East Midlands', 'Wales', 'Scotland'],
    'Yorkshire and the Humber': ['North East', 'North West', 'East Midlands'], 'East Midlands': ['Yorkshire and the Humber', 'North West', 'West Midlands', 'East of England', 'South East'],
    'West Midlands': ['North West', 'East Midlands', 'South East', 'South West', 'Wales'], 'East of England': ['East Midlands', 'London', 'South East'], 'London': ['East of England', 'South East'],
    'South East': ['London', 'East of England', 'East Midlands', 'West Midlands', 'South West'], 'South West': ['South East', 'West Midlands', 'Wales'], 'Wales': ['North West', 'West Midlands', 'South West'],
    'Scotland': ['North East', 'North West'], 'Northern Ireland': [], 'England': [] };
  /* The areas a profile covers: home region only, home plus neighbours, or the whole UK (no area limit). */
  BS.areasFor = function (home, reach) {
    if (!home || reach === 'uk') return [];
    return reach === 'near' ? [home].concat(BS.NEAR[home] || []) : [home];
  };
  BS.REACH = [['region', 'My region only'], ['near', 'My region and the regions next to it'], ['uk', 'Anywhere in the UK']];
  BS.SIZES = [['0-50000', 'Up to £50k'], ['50000-250000', '£50k to £250k'], ['250000-1000000', '£250k to £1m'], ['1000000-', 'Over £1m'], ['', 'Any size']];
  BS.hasProfile = function (p) { p = p || BS.prefs(); return !!(p.trades.length || p.areas.length || p.min || p.max); };
  BS.profileLine = function (p) {
    p = p || BS.prefs();
    var where = !p.areas.length ? 'Anywhere in the UK' : p.reach === 'near' && p.areas.length > 1 ? p.home + ' and next-door regions' : p.areas.join(', ');
    var size = (p.min || p.max) ? (p.min ? BS.moneyShort(p.min) : '£0') + ' to ' + (p.max ? BS.moneyShort(p.max) : 'any size') : 'Any size';
    return (p.trades.map(BS.shortTrade).join(', ') || 'All trades') + ' \u00b7 ' + where + ' \u00b7 ' + size;
  };
  BS.savePrefs = function (p) { BS.set('prefs', p); };
  BS.saved = function () { return BS.get('saved', {}) || {}; };
  BS.isSaved = function (id) { var s = BS.saved()[id]; return !!s && !s.archived; };
  BS.toggleSaved = function (id) {
    var s = BS.saved();
    if (s[id] && !s[id].archived) delete s[id]; else s[id] = { at: BS.today(), shortlist: false, archived: false };
    BS.set('saved', s); return !!s[id];
  };

  /* The pictured examples. Open any page with ?example=1 to see the screens exactly as drawn, filled with the
     drawings' own example content (every item labelled as an example); ?example=0 goes back to the real data. */
  BS.ex = false;
  function exampleMode(q) {
    try {
      if (q.example === '1') sessionStorage.setItem('bs:ex', '1');
      else if (q.example === '0') sessionStorage.removeItem('bs:ex');
      BS.ex = sessionStorage.getItem('bs:ex') === '1';
    } catch (e) { BS.ex = q.example === '1'; }
  }
  /* The label in the corner of a page: what the figures on it are. */
  BS.dataTag = function (opts) {
    opts = opts || {};
    if (BS.ex) return BS.tag((opts.i ? I('info', 'ico-xs') : '') + (opts.example || 'Example data'), opts.cls);
    return opts.live === false ? '' : BS.tag((opts.i ? I('info', 'ico-xs') : '') + (opts.live || 'Live data'), (opts.cls || '') + ' live');
  };
  BS.tag = function (html, cls) { return '<span class="tag' + (cls ? ' ' + cls : '') + '">' + html + '</span>'; };
  /* What kind of figure a line is: published fact, something the visitor entered, a sum Bidly worked out, or Bidly's reading. */
  var PROV = { pub: 'Published', you: 'You entered', calc: 'Calculated', inf: 'Inferred' };
  var PROV_TITLE = { pub: 'Published in an official notice or statistic', you: 'Entered by you; kept on this device and in your account if signed in', calc: 'Worked out by Bidly from published figures', inf: 'Bidly\u2019s reading of the notice text; check it' };
  BS.prov = function (kind, text) { return '<span class="prov ' + kind + '" title="' + PROV_TITLE[kind] + '">' + esc(text || PROV[kind]) + '</span>'; };

  /* Bid status: set by the visitor only. Bidly never changes it and never submits anything. */
  BS.BID_STATUS = [['', 'No status yet'], ['reviewing', 'Reviewing'], ['preparing', 'Preparing a bid'], ['submitted', 'Submitted (on the buyer\u2019s portal)'], ['won', 'Won'], ['lost', 'Not won'], ['passed', 'Not bidding']];
  BS.statusName = function (k) { var s = BS.BID_STATUS.filter(function (x) { return x[0] === (k || ''); })[0]; return s ? s[1] : 'No status yet'; };

  /* Eligibility against the information available: only fields the notice publishes and the visitor's saved profile.
     Anything either side does not give is "Needs checking". Bidly never checks insurance, accreditations or experience. */
  BS.ELIG = { ok: 'Confirmed against the information available', check: 'Needs checking', no: 'Does not appear to meet' };
  BS.eligibility = function (t, p) {
    p = p || BS.prefs();
    var rows = [], d = t.deadline;
    if (!d) rows.push({ k: 'Still open', s: 'check', why: 'The notice gives no closing date.', src: 'pub' });
    else if (!BS.isOpen(t)) rows.push({ k: 'Still open', s: 'no', why: 'It closed on ' + BS.date(d) + '.', src: 'pub' });
    else rows.push({ k: 'Still open', s: 'ok', why: 'Closes ' + BS.date(d) + '.', src: 'pub' });
    var named = (t.regions || []).filter(function (r) { return r !== 'UK-wide'; });
    if (t.overseas) rows.push({ k: 'Area', s: 'no', why: 'The work appears to be outside the UK (' + t.overseas + '): the notice text mentions \u201c' + t.overseasWhy + '\u201d.', src: 'inf' });
    else if (!p.areas.length) rows.push({ k: 'Area', s: 'check', why: p.home || p.reach === 'uk' ? 'You work anywhere in the UK. Check the place of work in the notice.' : 'You have not saved where you work.', src: p.reach === 'uk' ? 'you' : null });
    else if (!named.length) rows.push({ k: 'Area', s: 'check', why: 'The notice names no region (listed as UK-wide). Check the place of work in the notice.', src: 'pub' });
    else if (p.areas.some(function (a) { return BS.inRegion({ regions: named }, a); })) rows.push({ k: 'Area', s: 'ok', why: 'Notice region: ' + named.join(', ') + '. Your area includes it.', src: 'pub', src2: 'you' });
    else rows.push({ k: 'Area', s: 'no', why: 'Notice region: ' + named.join(', ') + '. Your area: ' + p.areas.join(', ') + '.', src: 'pub', src2: 'you' });
    if (!p.min && !p.max) rows.push({ k: 'Job size', s: 'check', why: 'You have not saved a typical job size.', src: null });
    else if (!t.value) rows.push({ k: 'Job size', s: 'check', why: 'The notice publishes no value.', src: 'pub' });
    else {
      var inside = (!p.min || t.value >= +p.min) && (!p.max || t.value <= +p.max), range = (p.min ? BS.money(p.min) : '£0') + ' to ' + (p.max ? BS.money(p.max) : 'any size');
      rows.push({ k: 'Job size', s: inside ? 'ok' : 'no', why: 'Buyer\u2019s estimate ' + BS.money(t.value) + (inside ? ' is within' : ' is outside') + ' your range (' + range + ').', src: 'pub', src2: 'you' });
    }
    if (!p.trades.length) rows.push({ k: 'Your trade', s: 'check', why: 'You have not saved your trades.', src: null });
    else if (!t.trades.length) rows.push({ k: 'Your trade', s: 'check', why: 'Bidly could not tell the trade from the notice text. Read the scope.', src: 'inf' });
    else {
      var both = t.trades.filter(function (x) { return p.trades.indexOf(x) >= 0; });
      rows.push(both.length ? { k: 'Your trade', s: 'ok', why: 'Bidly reads the notice as ' + both.map(BS.shortTrade).join(', ') + ', one of your trades.', src: 'inf' }
        : { k: 'Your trade', s: 'check', why: 'Bidly reads the notice as ' + t.trades.map(BS.shortTrade).join(', ') + ', not one of your trades. Trade labels are read from the notice text, so check the scope.', src: 'inf' });
    }
    var overall = rows.some(function (r) { return r.s === 'no'; }) ? 'no' : rows.every(function (r) { return r.s === 'ok'; }) ? 'ok' : 'check';
    return { overall: overall, label: BS.ELIG[overall], rows: rows };
  };
  /* short: for one line of the check, where the full sentence would repeat; the verdict always uses the full words. */
  BS.eligBadge = function (state, sm, short) { return '<span class="elig-state ' + state + (sm ? ' sm' : '') + '">' + I(state === 'ok' ? 'check' : state === 'no' ? 'x' : 'info') + '<span>' + (short && state === 'ok' ? 'Confirmed' : BS.ELIG[state]) + '</span></span>'; };

  // ── matching a tender to what the visitor does ──
  /* Open until the closing time itself (a date with no time stays open to the end of that day). */
  BS.isOpen = function (t) {
    if (!t.deadline) return true;
    var end = Date.parse(t.deadline.length > 10 ? t.deadline : t.deadline + 'T23:59:59Z');
    return isNaN(end) ? t.deadline.slice(0, 10) >= BS.today() : end > Date.now();
  };
  /* Open UK tenders: the ones Find work, Home, the map and every "open" count use. */
  BS.openTenders = function () { return (BS.data.tenders || []).filter(function (t) { return BS.isOpen(t) && !t.overseas; }); };
  var openBy;
  BS.buyerOpen = function (id) {
    if (!openBy) { openBy = {}; BS.openTenders().forEach(function (t) { openBy[t.buyer_id] = (openBy[t.buyer_id] || 0) + 1; }); }
    return openBy[id] || 0;
  };
  BS.matches = function (t, p) {
    p = p || BS.prefs();
    if (t.overseas) return false;
    if (p.trades.length && !t.trades.some(function (x) { return p.trades.indexOf(x) >= 0; })) return false;
    if (p.areas.length && !p.areas.some(function (a) { return BS.inRegion(t, a); })) return false;
    if (p.min && t.value != null && t.value < +p.min) return false;
    if (p.max && t.value != null && t.value > +p.max) return false;
    return true;
  };
  BS.isNew = function (t) {
    var latest = BS.data.latestPublished || BS.today();
    return t.published && (Date.parse(latest) - Date.parse(t.published)) <= 7 * 864e5;
  };

  // ── data ──
  /* The preview lives one folder down from the live app and reads the live app's data, refreshed daily.
     Served on its own it reads a data folder beside it. */
  var loading = {}, bases = ['../data/', 'data/'];
  function fetchJson(paths) {
    var p = paths.shift();
    return fetch(p).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(function (e) { if (paths.length) return fetchJson(paths); throw e; });
  }
  BS.load = function (name) {
    if (BS.data[name]) return Promise.resolve(BS.data[name]);
    if (!loading[name]) {
      loading[name] = fetchJson(bases.map(function (b) { return b + name + '.json'; })).then(function (d) {
        if (name === 'tenders' || name === 'awards') d.forEach(BS.markAbroad);
        if (name === 'awards') { d.forEach(BS.fixAward); d.sort(function (x, y) { return (y.date || '0').localeCompare(x.date || '0'); }); }
        if (name === 'labour') BS.labourEdition(d);
        BS.data[name] = d;
        if (name === 'tenders') BS.data.latestPublished = d.reduce(function (m, t) { return t.published > m ? t.published : m; }, '');
        return d;
      }, function () { delete loading[name]; throw new Error('Could not load ' + name); });
    }
    return loading[name];
  };
  BS.need = function (names) { return Promise.all(names.map(BS.load)); };
  BS.byId = function (name, id) { return (BS.data[name] || []).filter(function (x) { return x.id === id; })[0]; };

  // ── routes ──
  BS.route = function (pattern, def) {
    var keys = [];
    var re = new RegExp('^' + pattern.replace(/:[a-z]+/g, function (k) { keys.push(k.slice(1)); return '([^/]+)'; }) + '$');
    BS.routes.push({ re: re, keys: keys, def: def });
  };
  BS.go = function (path) { location.hash = '#' + path; };
  BS.link = function (path) { return '#' + path; };
  BS.id = function (id) { return encodeURIComponent(id); };
  function parse() {
    var raw = (location.hash || '#/').slice(1) || '/', q = {}, i = raw.indexOf('?');
    if (i >= 0) { raw.slice(i + 1).split('&').forEach(function (kv) { var p = kv.split('='); q[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || ''); }); raw = raw.slice(0, i); }
    return { path: raw, query: q };
  }

  // ── the shared frame ──
  /* Header tools differ by screen, as drawn: any of search, bell, user (profile), menu (hamburger). */
  var TOOL = {
    search: function () { return '<a class="icon-btn" href="#/find?focus=1" aria-label="Search tenders">' + I('search') + '</a>'; },
    bell: function (dot) { return '<a class="icon-btn" href="#/alerts" aria-label="My tender alerts">' + I('bell') + (dot ? '<span class="dot"></span>' : '') + '</a>'; },
    user: function () { return '<a class="icon-btn" href="#/account" aria-label="Account and preferences">' + I('user') + '</a>'; },
    menu: function () { return '<a class="icon-btn" href="#/more" aria-label="Menu">' + I('menu') + '</a>'; }
  };
  function freshMatches() { var p = BS.prefs(); return BS.openTenders().some(function (t) { return BS.isNew(t) && BS.matches(t, p); }); }
  /* Account, notifications, plans and billing, and help sit in this menu, outside the five main destinations. */
  function menu() {
    var email = BS.get('email', ''), inn = BS.auth && BS.auth.signedIn();
    var item = function (href, icon, label) { return '<a href="#' + href + '">' + I(icon) + '<span>' + label + '</span></a>'; };
    return '<details class="hmenu"><summary class="icon-btn" aria-label="Account and help menu">' + I('menu') + '</summary><div class="hmenu-panel" role="menu">' +
      '<div class="who">' + (inn ? 'Signed in as ' + esc(email) : email ? 'Saved email: ' + esc(email) : 'Not signed in') + '</div>' +
      item('/account', 'user', 'Account &amp; preferences') + item('/account?n=1', 'bell', 'Notifications') + item('/pricing', 'coins', 'Plans &amp; billing') + item('/help', 'info', 'Help') +
      '<hr>' + item('/more', 'more', 'All tools') + item('/sources', 'doc', 'Where the data comes from') + item('/design', 'layers', 'Design system') +
      (inn ? '' : '<hr>' + item('/join', 'user', 'Sign in or join free')) + '</div></details>';
  }
  function header(def) {
    var tools;
    if (def.login) tools = '<a class="btn-login" href="#/join">Log in</a>' + menu();
    else if (def.bare) tools = '';
    else { var dot = BS.ex ? true : freshMatches(); tools = TOOL.search() + TOOL.bell(dot) + menu(); }
    return '<header class="top' + (def.band ? ' band' : '') + (def.big ? ' big' : '') + '"><a class="brand" href="' + (def.bare ? '#/welcome' : '#/') + '">' + LOGO + '<span>Bidly</span></a><div class="tools">' + tools + '</div></header>';
  }
  /* The five destinations. Older screens name their section the old way; this maps them. */
  var TABS = [['home', '/', 'Home', 'home'], ['find', '/find', 'Find work', 'search'], ['bids', '/bids', 'My bids', 'clipboard'], ['intel', '/intel', 'Intelligence', 'barchart'], ['costs', '/costs', 'Costs', 'coins']];
  var OLD_TAB = { tenders: 'find', awards: 'intel', saved: 'bids', alerts: 'bids', more: '' };
  function bottom(active) {
    active = OLD_TAB[active] != null ? OLD_TAB[active] : active;
    return '<nav class="nav5" aria-label="Main">' + TABS.map(function (t) {
      return '<a href="#' + t[1] + '"' + (t[0] === active ? ' aria-current="page"' : '') + '><span class="in">' + I(t[3]) + '<span>' + t[2] + '</span></span></a>';
    }).join('') + '</nav>';
  }
  BS.isWide = function () { return window.matchMedia ? window.matchMedia('(min-width: 1024px)').matches : window.innerWidth >= 1024; };
  BS.topTabs = function (items, current, cls) {
    return '<nav class="tabs' + (cls ? ' ' + cls : '') + '" aria-label="Section">' + items.map(function (t) {
      return (t[2] ? '<i class="sep"></i>' : '') + '<a href="#' + t[0] + '"' + (t[0] === current ? ' aria-current="page"' : '') + '>' + esc(t[1]) + '</a>';
    }).join('') + '</nav>';
  };
  BS.seg = function (items, current, cls) {
    return '<div class="seg' + (cls ? ' ' + cls : '') + '">' + items.map(function (t) {
      return '<a href="#' + t[0] + '"' + (t[0] === current ? ' aria-current="page"' : '') + '>' + esc(t[1]) + '</a>';
    }).join('') + '</div>';
  };
  /* Long lists come a page at a time; the page number rides in the address so Back works. */
  BS.page = function (rows, ctx, per) { var n = Math.max(1, Math.ceil(rows.length / per)), p = Math.min(n, Math.max(1, +(ctx.query.p || 1) || 1)); return { rows: rows.slice((p - 1) * per, p * per), p: p, n: n }; };
  BS.pager = function (pg, path) {
    if (pg.n < 2) return '';
    var a = function (p, label, off) { return off ? '<span class="btn s off">' + label + '</span>' : '<a class="btn s" href="#' + path + '?p=' + p + '">' + label + '</a>'; };
    return '<nav class="row pager" aria-label="Pages">' + a(pg.p - 1, 'Previous', pg.p === 1) + '<span class="grow center">Page ' + pg.p + ' of ' + pg.n + '</span>' + a(pg.p + 1, 'Next', pg.p === pg.n) + '</nav>';
  };
  /* After a filter changes, go back to page one. */
  BS.refilter = function (path) { if (location.hash.indexOf('?') >= 0) BS.go(path); else BS.redraw(true); };
  BS.download = function (name, text, type) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type || 'text/csv' })); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };
  BS.csv = function (rows) { return rows.map(function (r) { return r.map(function (c) { c = String(c == null ? '' : c); if (/^[=+\-@]/.test(c)) c = "'" + c; return '"' + c.replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n'); };
  BS.back = function (path, label, right, icon) { return '<div class="backrow"><a class="back" href="#' + path + '">' + I(icon || 'back') + '<span>' + esc(label) + '</span></a>' + (right || '') + '</div>'; };
  BS.head = function (title, tag, opts) {
    opts = opts || {};
    return '<div class="head' + (opts.cls ? ' ' + opts.cls : '') + '"><h1' + (opts.caps ? ' class="caps"' : '') + '>' + esc(title) + (opts.inline || '') + '</h1>' + (tag || '') + '</div>';
  };
  /* An outlined row with an info icon, a bold label, an optional line under it and a chevron. */
  BS.infoRow = function (href, label, sub, opts) {
    opts = opts || {};
    var ext = /^https?:/.test(href);
    return '<a class="inforow' + (opts.cls ? ' ' + opts.cls : '') + '" href="' + esc(href) + '"' + (ext ? ' target="_blank" rel="noopener"' : '') + '>' + I(opts.icon || 'info') + '<span class="grow"><b' + (opts.u ? ' class="u"' : '') + '>' + esc(label) + '</b>' + (sub ? '<span class="sub">' + esc(sub) + '</span>' : '') + '</span>' + (opts.nochev ? '' : I('chev', 'chev')) + '</a>';
  };
  BS.toggle = function (id, on, attrs) { return '<span class="switch"><input type="checkbox"' + (id ? ' id="' + id + '"' : '') + (on ? ' checked' : '') + (attrs || '') + '><i></i></span>'; };
  /* How long is left to bid, in the words a person would use. */
  BS.left = function (t) {
    if (!t.deadline) return { text: 'No closing date given', cls: 'none' };
    var d = BS.daysTo(t.deadline);
    if (!BS.isOpen(t)) return { text: 'Closed ' + BS.date(t.deadline, true), cls: 'none' };
    return { text: (d === 0 ? 'Closes today' : d === 1 ? 'Closes tomorrow' : d + ' days left') + ' \u00b7 ' + BS.date(t.deadline, true), cls: d <= 7 ? 'urgent' : d <= 14 ? 'soon' : 'ok' };
  };
  BS.sourceRow = function (label, sub, href) { return BS.infoRow(href || '#/sources', label || 'Source notice', sub); };

  // ── drawing a page ──
  var app, current, wentBack = false, scrolls = {};
  function busy(on) { var b = document.getElementById('busy'); if (!b && on) { b = document.createElement('div'); b.id = 'busy'; b.setAttribute('role', 'status'); b.innerHTML = '<span>Loading\u2026</span>'; document.body.appendChild(b); } if (b) b.hidden = !on; }
  function render() {
    var loc = parse(), hit = null, params = {};
    exampleMode(loc.query);
    for (var i = 0; i < BS.routes.length; i++) {
      var m = BS.routes[i].re.exec(loc.path);
      if (m) { hit = BS.routes[i]; hit.keys.forEach(function (k, j) { params[k] = decodeURIComponent(m[j + 1]); }); break; }
    }
    if (!hit) { BS.go('/'); return; }
    var def = hit.def, token = current = {};
    // An old address: go to its new home, keeping what was asked, without leaving the old one in the history.
    if (def.redirect) { var qs = (location.hash.split('?')[1] || ''); location.replace('#' + def.redirect + (qs ? (def.redirect.indexOf('?') >= 0 ? '&' : '?') + qs : '')); return; }
    var ctx = { params: params, query: loc.query, path: loc.path, redraw: render };
    var split = def.split && BS.isWide() ? def.split : null;
    var slow = setTimeout(function () { busy(true); }, 180), back = wentBack, keep = BS.keepScrollOnce; wentBack = false; BS.keepScrollOnce = false;
    BS.need(['meta', 'tenders'].concat(def.needs || [], split && split.needs || [])).then(function () {
      clearTimeout(slow); busy(false);
      if (token !== current) return;
      var body = def.view(ctx);
      if (body == null) return;                                  // the view sent the visitor elsewhere
      var d = typeof def.frame === 'function' ? Object.assign({}, def, def.frame(ctx)) : def, pane = null;
      if (split) pane = paneFor(split, ctx, body);
      document.title = (def.title ? (typeof def.title === 'function' ? def.title(ctx) : def.title) + ' · ' : '') + 'Bidly';
      document.body.className = 'r-' + (def.cls || 'page') + (BS.ex ? ' ex' : '') + (d.bare ? '' : ' has-nav') + (split ? ' split-on wide' : d.wide ? ' wide' : '');
      if (pane) body = '<div class="split"><section class="pane-list">' + body + '</section><section class="pane-detail r-' + (pane.def.cls || 'page') + '" aria-label="Details">' + pane.body + '</section></div>';
      app.innerHTML = header(d) + (d.tabs ? d.tabs(ctx) : '') + '<main' + (d.bare ? ' class="bare"' : '') + ' id="main">' + body + '</main>' + (d.bare ? '' : bottom(d.tab, d.nav));
      var main = app.querySelector('main');
      if (def.mount) def.mount(pane ? main.querySelector('.pane-list') : main, ctx);
      if (pane) {
        var pd = main.querySelector('.pane-detail');
        if (pane.def.mount && pane.ctx) pane.def.mount(pd, pane.ctx);
        if (pane.path) main.querySelectorAll('.pane-list a[href="#' + pane.path + '"]').forEach(function (a) { var c = a.closest('article, .trow, .inforow, li') || a; c.classList.add('is-sel'); });
      }
      // Going back returns to where the visitor was in the list; a new page starts at the top.
      if (back && scrolls[location.hash] != null) window.scrollTo(0, scrolls[location.hash]); else if (!ctx.keepScroll && !keep) window.scrollTo(0, 0);
    }).catch(function (e) {
      clearTimeout(slow); busy(false);
      app.innerHTML = header({}) + '<main><div class="empty"><b>This page could not load.</b><br>' + esc(e.message) + '<br><br><button class="btn y" onclick="location.reload()">Try again</button></div></main>' + bottom('');
    });
  }
  /* The right-hand pane on a desktop: the item named in ?sel=, or the list's first item, drawn by its own page. */
  function findRoute(path) {
    for (var i = 0; i < BS.routes.length; i++) { var m = BS.routes[i].re.exec(path); if (m && !BS.routes[i].def.redirect) { var params = {}; BS.routes[i].keys.forEach(function (k, j) { params[k] = decodeURIComponent(m[j + 1]); }); return { def: BS.routes[i].def, params: params }; } }
    return null;
  }
  function firstIn(html, allow) {
    var re = /href="#(\/[^"?]+)"/g, m;
    while ((m = re.exec(html))) if (allow.some(function (a) { return a.test(m[1]); })) return m[1];
    return '';
  }
  function paneFor(split, ctx, html) {
    var path = ctx.query.sel || (split.first ? split.first(ctx) : firstIn(html, split.allow));
    var empty = '<div class="empty"><b>' + esc(split.empty || 'Choose an item on the left to see it here.') + '</b></div>';
    if (!path) return { def: {}, body: empty };
    var r = findRoute(path);
    if (!r || !split.allow.some(function (re) { return re.test(path); })) return { def: {}, body: empty };
    var pctx = { params: r.params, query: {}, path: path, redraw: render, pane: true };
    var b = r.def.view(pctx);
    return { def: r.def, ctx: pctx, path: path, body: (b == null ? empty : '<a class="pane-open link small" href="#' + path + '">' + I('ext', 'ico-s') + 'Open as a full page</a>' + b) };
  }
  BS.keepScrollOnce = false;
  /* On a desktop, a tap on an item in the left list opens it in the right pane instead of a new page. */
  function splitClick(e) {
    if (!document.body.classList.contains('split-on')) return;
    var list = e.target.closest('.pane-list'); if (!list) return;
    if (e.target.closest('button, input, select, label, [data-save]')) return;
    var a = e.target.closest('a[href^="#/"]'), path = a ? a.getAttribute('href').slice(1) : null;
    if (!a) { var g = e.target.closest('[data-go]'); if (g) path = g.getAttribute('data-go'); }
    if (!path) return;
    var loc = parse(), r = BS.routes.filter(function (x) { return x.re.test(loc.path); })[0], split = r && r.def.split;
    if (!split || !split.allow.some(function (re) { return re.test(path.split('?')[0]); })) return;
    e.preventDefault(); e.stopPropagation();
    var q = Object.assign({}, loc.query, { sel: path.split('?')[0] }), qs = Object.keys(q).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(q[k]); }).join('&');
    BS.keepScrollOnce = true; BS.go(loc.path + '?' + qs);
  }
  BS.redraw = function (keepScroll) { var y = window.scrollY; render(); if (keepScroll) setTimeout(function () { window.scrollTo(0, y); }, 0); };

  /* One listener for the things every page shares: save a tender, open a link kept in data-go, example-only controls. */
  function shared(e) {
    var el = e.target.closest('[data-save]');
    if (el) {
      e.preventDefault();
      if (BS.ex) { BS.toast('Example data: open the real tenders to save one'); return; }
      var on = BS.toggleSaved(el.getAttribute('data-save'));
      BS.toast(on ? 'Tracking it in My bids' : 'No longer tracked');
      BS.redraw(true);
      return;
    }
    el = e.target.closest('[data-example]');
    if (el) { e.preventDefault(); BS.toast(el.getAttribute('data-example') || 'This is example data'); return; }
    el = e.target.closest('[data-go]');
    if (el && !e.target.closest('a,button,input,select,label')) BS.go(el.getAttribute('data-go'));
  }

  BS.start = function () {
    app = document.getElementById('app');
    document.addEventListener('click', splitClick, true);
    document.addEventListener('click', shared);
    // A tap outside the header menu closes it.
    document.addEventListener('click', function (e) { document.querySelectorAll('details.hmenu[open]').forEach(function (d) { if (!d.contains(e.target) || e.target.closest('.hmenu-panel a')) d.removeAttribute('open'); }); });
    // Crossing the desktop width redraws, so the split panes appear or go.
    var wasWide = BS.isWide();
    window.addEventListener('resize', function () { var w = BS.isWide(); if (w !== wasWide) { wasWide = w; BS.redraw(true); } });
    window.addEventListener('popstate', function () { wentBack = true; });
    window.addEventListener('scroll', function () { scrolls[location.hash] = window.scrollY; }, { passive: true });
    window.addEventListener('hashchange', render);
    fetchJson(['config.json?v=6', '../config.json?v=6']).catch(function () { return {}; }).then(function (c) {
      BS.config = c || {};
      return BS.auth ? BS.auth.boot() : null;
    }).then(function () {
      // A first-time visitor lands on the welcome page; anyone who has been in goes straight to their dashboard.
      if ((!location.hash || location.hash === '#/') && !BS.get('seen', false)) location.hash = '#/welcome';
      render();
      if (BS.note) { BS.toast(BS.note); BS.note = ''; }
    });
  };

  // ── small charts (drawn here, no library) ──
  /* A yellow line over a fading yellow area. opts: h, w, dots, xlabels (array), ylabel, id, label, pad, flat (no axes). */
  BS.lineChart = function (points, opts) {
    opts = opts || {};
    var w = opts.w || 460, h = opts.h || 170, padL = opts.ylabel ? 30 : 6, padB = opts.xlabels ? 24 : 6, padT = opts.padT || 12, padR = opts.padR || 10;
    if (!points.length) return '<div class="empty small">No figures to draw yet.</div>';
    var ys = points.map(function (p) { return p[1]; }), lo = Math.min.apply(null, ys), hi = Math.max.apply(null, ys);
    if (hi === lo) { hi += 1; lo -= 1; }
    var span = hi - lo; lo -= span * (opts.loPad != null ? opts.loPad : 0.15); hi += span * 0.1;
    var X = function (i) { return padL + 8 + (points.length === 1 ? 0 : i * (w - padL - 8 - padR - 8) / (points.length - 1)); };
    var Yf = function (v) { return padT + (hi - v) * (h - padT - padB) / (hi - lo); };
    var line;
    if (opts.smooth && points.length > 2) {
      line = 'M' + X(0).toFixed(1) + ' ' + Yf(ys[0]).toFixed(1);
      for (var i = 0; i < points.length - 1; i++) {
        var x0 = X(i), y0 = Yf(ys[i]), x1 = X(i + 1), y1 = Yf(ys[i + 1]), mx = (x0 + x1) / 2;
        line += ' C' + mx.toFixed(1) + ' ' + y0.toFixed(1) + ' ' + mx.toFixed(1) + ' ' + y1.toFixed(1) + ' ' + x1.toFixed(1) + ' ' + y1.toFixed(1);
      }
    } else line = points.map(function (p, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Yf(p[1]).toFixed(1); }).join(' ');
    var base = h - padB;
    var area = line + ' L' + X(points.length - 1).toFixed(1) + ' ' + base + ' L' + X(0).toFixed(1) + ' ' + base + ' Z';
    var gid = 'g' + (opts.id || Math.random().toString(36).slice(2, 7));
    var out = '<svg class="chart" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" role="img" aria-label="' + esc(opts.label || 'Chart') + '">' +
      '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffc907" stop-opacity="' + (opts.areaTop || '.42') + '"/><stop offset="1" stop-color="#ffc907" stop-opacity=".03"/></linearGradient></defs>';
    if (opts.ylabel) out += '<path d="M' + padL + ' ' + padT + 'V' + base + 'H' + (w - 4) + '" stroke="#5d7c99" fill="none" stroke-width="1"/><text x="12" y="' + ((padT + base) / 2) + '" fill="#b8c7d9" font-size="12" text-anchor="middle" transform="rotate(-90 12 ' + ((padT + base) / 2) + ')">' + esc(opts.ylabel) + '</text>';
    else out += '<path d="M0 ' + (base + .5) + 'H' + w + '" stroke="#3e6285" stroke-width="1"/>';
    if (opts.xlabels) opts.xlabels.forEach(function (l, i) { out += '<text x="' + X(i).toFixed(1) + '" y="' + (h - 6) + '" fill="#b8c7d9" font-size="12" text-anchor="middle">' + esc(l) + '</text>'; });
    out += '<path d="' + area + '" fill="url(#' + gid + ')"/><path d="' + line + '" fill="none" stroke="#ffc907" stroke-width="' + (opts.stroke || 2.6) + '" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>';
    if (opts.dots) points.forEach(function (p, i) { out += '<circle cx="' + X(i).toFixed(1) + '" cy="' + Yf(p[1]).toFixed(1) + '" r="5" fill="#ffc907"/>'; });
    return out + '</svg>';
  };
  var DONUT = ['#ffc907', '#4a86e0', '#8ec5f0', '#9aa3ae', '#5fb3a1', '#e58a5b'];
  BS.donut = function (parts) {
    var total = parts.reduce(function (s, p) { return s + p[1]; }, 0);
    if (!total) return '<div class="empty small">No values published.</div>';
    var r = 30, c = 2 * Math.PI * r, off = 0;
    var rings = parts.map(function (p, i) {
      var len = c * p[1] / total, seg = '<circle cx="50" cy="50" r="' + r + '" fill="none" stroke="' + DONUT[i % DONUT.length] + '" stroke-width="20" stroke-dasharray="' + len.toFixed(2) + ' ' + (c - len).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 50 50)"/>';
      off += len; return seg;
    }).join('');
    var legend = parts.map(function (p, i) { return '<li><i style="background:' + DONUT[i % DONUT.length] + '"></i>' + esc(p[0]) + ' (' + Math.round(100 * p[1] / total) + '%)</li>'; }).join('');
    return '<div class="donut"><svg viewBox="0 0 100 100" role="img" aria-label="Share by trade">' + rings + '</svg><ul>' + legend + '</ul></div>';
  };
})();
