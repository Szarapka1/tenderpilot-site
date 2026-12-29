/* Bidly core: small helpers shared by every screen (escaping, money, dates, regions, what is kept on this device,
   the profile, saved tenders, the eligibility check, open/closed, and the small page-building helpers).
   Every figure shown comes from a published notice or an official statistic. A value a notice does not give is shown
   as "Not published" or a dash and never filled in. Data loading is in data.js; the router and frame are in app.js. */
(function (root) {
  'use strict';
  var BS = root.BS = { data: {}, config: {}, ex: false };
  var KEY = 'bs:';
  /* Batch E. Who runs Bidly and where, and the date of the Terms and Privacy Notice. The place is ONE setting: "address"
     in config.json (the service reads the same value for its emails). Until the owner gives a postal code it is the town,
     province and country; never a made-up street or code. The legal date is also the version a member agrees to: when
     the Terms or Privacy Notice change, change it here and every member is asked to agree again. */
  BS.OPERATOR = 'earlyburd Corp';
  BS.DEFAULT_PLACE = 'Vancouver, BC, Canada';
  BS.LEGAL = { version: '2026-12-28', date: '28 December 2026' };
  BS.operatorLine = function () {
    var a = String((BS.config && BS.config.address) || '').trim();
    return BS.OPERATOR + ', ' + (a || BS.DEFAULT_PLACE);
  };
  BS.contact = function () { return String((BS.config && BS.config.contact) || '').trim(); };   // config.json contact

  // ── helpers ──
  BS.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var esc = BS.esc;
  /* Links that come from the data (notice, source and statistics addresses) go through BS.href: only http(s), mailto
     and the app's own #/ addresses are kept, so a javascript: or data: address in a notice can never be clicked.
     Anything else opens the Sources page. BS.href returns the address escaped for an href="..." attribute. */
  BS.safeUrl = function (u) { u = String(u == null ? '' : u).trim(); return /^(https?:\/\/|mailto:)/i.test(u) || /^#\//.test(u) ? u : ''; };
  BS.href = function (u) { return esc(BS.safeUrl(u) || '#/sources'); };
  BS.isExt = function (u) { return /^https?:\/\//i.test(BS.safeUrl(u)); };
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
  /* Batch M: every date and time Bidly shows or counts with is UK time (Europe/London), wherever the phone is: today, days
     left, "closes tomorrow", the time a tender closes, the data's date and Home's greeting. Notices are UK notices and their
     closing times are UK times. (Before, today was the UTC date and days left were rounded-up hours, so a phone in Canada on
     the evening of 20 Dec saw "data of 21 Dec" and a tender closing at noon the next UK day as "tomorrow".) */
  BS.TZ = 'Europe/London';
  var LDN = null;
  try { LDN = new Intl.DateTimeFormat('en-GB', { timeZone: BS.TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }); } catch (e) { LDN = null; }
  /* { date: 'YYYY-MM-DD', time: 'HH:MM', hour } in UK time, for a moment (a Date, ms or an ISO time; now when left out). */
  BS.london = function (when) {
    var d = when instanceof Date ? when : new Date(when == null ? Date.now() : when);
    if (isNaN(d.getTime())) return null;
    if (!LDN) { var s = d.toISOString(); return { date: s.slice(0, 10), time: s.slice(11, 16), hour: d.getUTCHours() }; }
    var p = {}; LDN.formatToParts(d).forEach(function (x) { p[x.type] = x.value; });
    return { date: p.year + '-' + p.month + '-' + p.day, time: p.hour + ':' + p.minute, hour: +p.hour % 24 };
  };
  /* The UK day of a value: a plain date stays as it is; a moment with a time (closing times, the data's update stamp) is
     read in UK time. */
  BS.dayOf = function (iso) {
    iso = String(iso || '');
    if (!/^\d{4}-\d{2}-\d{2}T\d/.test(iso)) return iso.slice(0, 10);
    var l = BS.london(iso);
    return l ? l.date : iso.slice(0, 10);
  };
  BS.date = function (iso, short) {
    if (!iso) return '—';
    var m = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(BS.dayOf(iso) || iso);
    if (!m) return '—';
    if (!m[3]) return MON[+m[2] - 1] + ' ' + m[1];
    return ('0' + (+m[3])).slice(-2) + ' ' + MON[+m[2] - 1] + (short ? '' : ' ' + m[1]);
  };
  /* "Fri 28 Mar 2025, 17:00" (UK time) */
  BS.dateTime = function (iso) {
    if (!iso) return '—';
    var l = iso.length > 15 ? BS.london(iso) : null, night = BS.atMidnight(iso), day = night ? BS.lastDay(iso) : BS.dayOf(iso), d = new Date(day + 'T12:00:00Z');
    return DAY[d.getUTCDay()] + ' ' + (+day.slice(8, 10)) + ' ' + MON[+day.slice(5, 7) - 1] + ' ' + day.slice(0, 4) + (night ? ', midnight (the end of that day)' : l ? ', ' + l.time : '');
  };
  /* A closing time of 00:00 is the first minute of that day, so the last day to bid is the one before. 28 Dec 2026: every place says
     that day ("midnight, end of 07 Jan") and counts the days to it ("08 Jan at 00:00, in 11 days" had to be worked out). */
  BS.atMidnight = function (iso) { var l = String(iso || '').length > 15 ? BS.london(iso) : null; return !!l && l.time === '00:00'; };
  BS.lastDay = function (iso) { var d = BS.dayOf(iso); return BS.atMidnight(iso) ? new Date(Date.parse(d + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10) : d; };
  BS.closesOn = function (iso, short) { return (BS.atMidnight(iso) ? 'midnight, end of ' : '') + BS.date(BS.lastDay(iso), short); };
  BS.today = function () { return BS.london().date; };
  BS.NO_CLOSING = 'Closing date not found: check the notice';   // the one wording wherever a notice gives no closing date
  /* Whole UK calendar days from today to the last day of iso (BS.lastDay): 0 today, 1 tomorrow (not hours rounded up). */
  BS.daysTo = function (iso) {
    if (!iso) return null;
    var a = Date.parse(BS.today() + 'T00:00:00Z'), b = Date.parse(BS.lastDay(iso) + 'T00:00:00Z');
    return isNaN(b) ? null : Math.round((b - a) / 864e5);
  };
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
  var ABROAD = /\b(British (?:Embassy|High Commission|Consulate)|Embassy (?:in|of|at)|High Commission|Consulate|Cyprus|Dhekelia|Akrotiri|Gibraltar|Falkland Islands|Ascension Island|St Helena|Diego Garcia|Brunei|Belize|Islamabad|Pakistan|Tokyo|Manila|Philippines|Jakarta|Indonesia|Ottawa|New Delhi|Nepal|Kathmandu|Beekman Place|BATSUB|BATUK|BATUS|HMA Residence|Greece)\b/i;
  var ABROAD_PLACE = { dhekelia: 'Cyprus', akrotiri: 'Cyprus', cyprus: 'Cyprus', islamabad: 'Pakistan', pakistan: 'Pakistan', tokyo: 'Japan', manila: 'the Philippines', philippines: 'the Philippines', jakarta: 'Indonesia', indonesia: 'Indonesia', ottawa: 'Canada', 'new delhi': 'India', nepal: 'Nepal', kathmandu: 'Nepal', 'beekman place': 'the USA', batsub: 'Belize', batuk: 'Kenya', batus: 'Canada', greece: 'Greece' };
  BS.OUTSIDE = 'Outside the UK';
  /* found (batch G): for an award from the list files, the place the export found with this same rule on the title,
     description and buyer ('' when none), since the description is no longer in those files. */
  BS.markAbroad = function (x, found) {
    if (x.overseas != null) return x;
    var m = typeof found === 'string' ? (found ? [found, found] : null) : ABROAD.exec([x.title, x.description || '', x.buyer || ''].join(' '));
    if (!m) { x.overseas = ''; return x; }
    var w = m[1].toLowerCase();
    x.overseas = ABROAD_PLACE[w] || (/embassy|commission|consulate|residence/.test(w) ? 'a UK post abroad' : m[1]);
    x.overseasWhy = m[1];
    x.noticeRegions = x.regions;            // what the export gave (often the buyer's UK address)
    x.regions = [BS.OUTSIDE];
    return x;
  };
  /* Award notices as the export gives them (audit 24, 25):
     - an award dated after today cannot have been awarded yet (2 notices in Dec 2026: 26 Dec 2026, 8 Dec 2027). BS.futureAward
       finds them; data.js leaves them out of the award list, so no list, count, chart or price guide shows them;
     - the export carries no currency. Values are shown in £, labelled "currency not kept in Bidly's data"; work outside
       the UK is marked "currency not confirmed". When the export adds a.currency, any non-GBP value is shown in its
       own currency and left out of every £ total, median and guide price. */
  /* Batch F: how far back the published award data is dense. Notices go back to 1996 but before 2025 there are only a few
     a month (the services' open data starts to be complete in 2025), so the suggester compares with 2025 onward only
     (tools/bid_cards.py DENSE_FROM) and the awards page says so in words. The counts are worked out from the awards on screen. */
  BS.DENSE_FROM = '2025-01-01';
  /* Batch O: worked out from the awards themselves. The note said "35,972 dated before January 2025 (a few a month at most)": the record
     has been filled in since, so when it starts to be full is now counted: the first month from which every whole month has at least
     DENSE_SHARE of a usual month's awards (the median of the last 12 whole months). */
  BS.DENSE_SHARE = 0.4;
  BS.historyNote = function (awards) {
    var by = {}, first = '', now = BS.today().slice(0, 7), n = function (x) { return x.toLocaleString('en-GB'); };
    (awards || []).forEach(function (a) { var d = String(a.date || '').slice(0, 10); if (!d) return; by[d.slice(0, 7)] = (by[d.slice(0, 7)] || 0) + 1; if (!first || d < first) first = d; });
    if (!first) return 'No award notices are loaded.';
    var held = BS.olderCount && BS.olderCount();   // the older file is not loaded: what is on screen starts in 2025
    if (held) return 'These are awards dated from ' + BS.date(BS.DENSE_FROM) + ' on. Bidly also holds ' + n(held) + ' older ones, a thinner record: treat them as single examples. The price band compares with awards from 2025 on only.';
    var months = [], y = +first.slice(0, 4), m = +first.slice(5, 7);
    for (var k = first.slice(0, 7); k < now; m++, k = y + '-' + (m < 10 ? '0' : '') + m) { if (m > 12) { m = 1; y++; k = y + '-01'; } if (k < now) months.push(k); }
    var last = months.slice(-12).map(function (x) { return by[x] || 0; }).sort(function (a, b) { return a - b; }), usual = last.length ? last[Math.floor(last.length / 2)] : 0, i = months.length;
    while (i > 0 && (by[months[i - 1]] || 0) >= Math.max(1, usual * BS.DENSE_SHARE)) i--;
    var from = months[i] || now, early = 0, full = 0, each = months.slice(i).map(function (x) { return by[x]; }), lo = Math.min.apply(null, each), hi = Math.max.apply(null, each);
    Object.keys(by).forEach(function (x) { if (x < from) early += by[x]; else full += by[x]; });
    return 'The notices reach back to ' + first.slice(0, 4) + '. ' + (early ? 'The record is thin before ' + BS.date(from) + ' (' + n(early) + ' award' + (early === 1 ? '' : 's') + ' in all that time). Since then it holds ' : 'The record holds ') +
      n(full) + ' award' + (full === 1 ? '' : 's') + (each.length ? ', ' + (lo === hi ? n(lo) : 'between ' + n(lo) + ' and ' + n(hi)) + ' in each whole month' : '') + '. ' + (early ? 'Treat older rows as single examples, not a complete record. ' : '') + 'The price band compares with awards from 2025 on only.';
  };
  BS.futureAward = function (a) { return !!(a && a.date && String(a.date).slice(0, 10) > BS.today()); };
  BS.fixAward = function (a) {
    if (a.currency && a.currency !== 'GBP') { a.foreign = a.currency; a.counted = false; }
    return a;
  };
  BS.awardDate = function (a, short) { return a.date ? BS.date(a.date, short) : 'Not given'; };
  BS.awardMoney = function (a, short) {
    if (!a.value) return 'Value not published';
    if (a.foreign) return a.foreign + ' ' + Math.round(a.value).toLocaleString('en-GB');
    var v = short ? BS.moneyShort(a.value) : BS.money(a.value);
    return a.overseas ? v + ' (currency not confirmed)' : v;
  };
  /* Batch M3: an award's value in words, the same on every screen. A framework's figure is the ceiling every winner
     shares, never what one contract is worth, so it is always called that; no value is "Value not published", never a dash. */
  BS.awardValueText = function (a, short) {
    if (!a.value) return 'Value not published';
    return (a.framework ? 'Framework ceiling ' : '') + BS.awardMoney(a, short);
  };
  /* How an award's value stands in one winner's total (tools/export_data.py share_kind says the same, and its supplier
     totals are the sum of the "own" rows): own (counted, one winner), ceiling (a framework's ceiling), shared (a counted
     value split between winners: who got what is not published), unpublished (no value), other (left out of totals as
     far outside similar awards, or not in pounds). */
  BS.shareKind = function (a) {
    if (!a.value) return 'unpublished';
    if (a.framework) return 'ceiling';
    if (!a.counted) return 'other';
    return a.suppliers.length === 1 ? 'own' : 'shared';
  };
  BS.SHARE_NOTE = { own: '', ceiling: 'framework ceiling, not in the total', shared: 'shared by several winners, not in the total', unpublished: '', other: 'left out of totals' };
  BS.CURRENCY_NOTE = 'Shown in £. Bidly\u2019s data has no currency for this notice; UK notices are normally in pounds.';   // only where the currency is not known
  /* ONS ASHE labour file (audit 26). ONS's own page metadata gives the "2026 provisional" edition a release date of
     22 Oct 2025, a year before it came out (it was published on 22 Oct 2026); app/data/labour.json now says 2026-10-22.
     tools/fetch_labour.py copies that metadata, so a release date earlier than the edition's year is still never shown.
     The file is not refreshed automatically, and the note says so. */
  BS.labourEdition = function (L) {
    if (!L || L.editionText) return L;
    var ed = L.edition || '', year = (/(20\d\d)/.exec(ed) || /(20\d\d)/.exec(L.table || '') || [])[1], rel = L.released || '';
    var clash = year && rel && rel.slice(0, 4) < year;
    L.editionText = 'ASHE ' + (ed || 'edition not stated') + (rel && !clash ? ', released ' + BS.date(rel) : '');
    L.editionWarn = (clash ? 'The release date in Bidly\u2019s copy (' + BS.date(rel) + ') is earlier than this edition, so it is not shown. ' : '') +
      (/provisional/i.test(ed) ? 'Provisional figures: ONS revises them a year later. ' : '') + 'Bidly\u2019s copy is not refreshed automatically; check the ONS page for a newer edition.';
    return L;
  };
  /* Batch M: a region filter takes only notices that NAME the region. A notice that names none (the data says "UK-wide",
     shown as "No region named": often a council whose address the source did not map, such as South Gloucestershire) is
     no longer counted in every region (it put South West work in a Scotland-only list). Screens that filter by area say
     how many were left out for naming no region (BS.noRegion). */
  BS.noRegion = function (item) { return !item.overseas && !(item.regions || []).some(function (r) { return r && r !== 'UK-wide'; }); };
  BS.inRegion = function (item, region) {
    if (!region) return true;
    if (item.overseas) return false;
    if (region === 'England') return item.regions.some(function (r) { return BS.ENGLAND.indexOf(r) >= 0; });
    return item.regions.indexOf(region) >= 0;
  };
  /* Batch O: an award is in a region only when its notice (or its place rules, tools/places.py) names it, as a tender is. One that names
     none counted in every region, so Scottish awards stood in a South West list. The award list says how many it leaves out. */
  BS.awardInRegion = function (a, region) { return BS.inRegion(a, region); };
  /* "North West (England)", "Scotland", "UK-wide" */
  BS.regionLabel = function (r) { return BS.ENGLAND.indexOf(r) >= 0 ? r + ' (England)' : r; };
  BS.regionsLabel = function (list, item) {
    if (item && item.overseas) return BS.OUTSIDE + ' (' + item.overseas + ')';
    if (!list || !list.length || (list.length === 1 && list[0] === 'UK-wide')) return 'No region named';
    if (list.length === 1) return BS.regionLabel(list[0]);
    return BS.regionLabel(list[0]) + ' +' + (list.length - 1);
  };
  var KIND_TYPE = { Councils: 'Local authority', NHS: 'NHS', Education: 'Education', Housing: 'Housing provider', Other: 'Public sector' };
  var KIND_LONG = { Councils: 'Public sector (council)', NHS: 'Public sector (NHS)', Education: 'Public sector (education)', Housing: 'Public sector (housing)', Other: 'Public sector' };
  BS.buyerType = function (kind) { return KIND_TYPE[kind] || 'Public sector'; };
  BS.buyerTypeLong = function (kind) { return KIND_LONG[kind] || 'Public sector'; };


  // ── kept on this device ──
  /* Example mode (?example=1, see data.js) writes nothing: a change to anything a visitor keeps is refused with a note. */
  var KEPT = /^(prefs|saved|reminders|checks|seen|setup|briefs|follow|watch|labour|estimate|compare)$/;
  BS.get = function (name, fallback) {
    try { var v = localStorage.getItem(KEY + name); return v == null ? fallback : JSON.parse(v); } catch (e) { return fallback; }
  };
  BS.set = function (name, value) {
    if (BS.ex && KEPT.test(name)) { BS.toast('Example: nothing is saved. Use real data to keep it.'); return; }
    try { localStorage.setItem(KEY + name, JSON.stringify(value)); } catch (e) { /* private mode: nothing is kept */ }
    if (BS.auth) BS.auth.changed(name);
  };
  /* The visitor's trades, area and usual job size. In example mode: the example's own profile. */
  BS.prefs = function () {
    var p = BS.ex ? BS.example.prefs() : BS.get('prefs', {}) || {};   // batch M2: an example's own picks, none to start with
    return {
      trades: (p.trades || []).slice(), areas: (p.areas || []).slice(), min: p.min || '', max: p.max || '', anySize: p.anySize === true && !p.min && !p.max,   // batch N: "Any size" chosen, not just never set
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
  BS.SIZES = [['0-50000', 'Up to £50k'], ['50000-250000', '£50k to £250k'], ['250000-1000000', '£250k to £1m'], ['1000000-', 'Over £1m'], ['', 'Any size']];
  BS.hasProfile = function (p) { p = p || BS.prefs(); return !!(p.trades.length || p.areas.length || p.min || p.max); };
  BS.profileLine = function (p) {
    p = p || BS.prefs();
    var where = !p.areas.length ? 'Anywhere in the UK' : p.reach === 'near' && p.areas.length > 1 ? p.home + ' and next-door regions' : p.areas.join(', ');
    var size = (p.min || p.max) ? (p.min ? BS.moneyShort(p.min) : '£0') + ' to ' + (p.max ? BS.moneyShort(p.max) : 'any size') : 'Any size';
    return (p.trades.map(BS.shortTrade).join(', ') || 'All trades') + ' \u00b7 ' + where + ' \u00b7 ' + size;
  };
  /* The member's agreement (batch E, prefs.consent) is kept inside prefs, so it goes to the account with them; a save of
     the trade, area or size never drops it. */
  BS.savePrefs = function (p) {
    var raw = BS.get('prefs', {}) || {};
    if (raw.consent && !p.consent) p = Object.assign({}, p, { consent: raw.consent });
    BS.set('prefs', p);
  };
  /* 28 Dec 2026: a tender saved under one notice is still saved when another notice of it is the one Bidly shows (it was in My bids, but its
     card said "Save"): what is kept by tender id is read under the id shown now (BS.aliases, data.js). */
  BS.byShownId = function (kept) {
    var out = {}, al = BS.aliases || {};
    Object.keys(kept).forEach(function (id) { var k = al[id] || id; if (!out[k] || (k === id && !(kept[id] || {}).archived) || (out[k].archived && !(kept[id] || {}).archived)) out[k] = kept[id]; });
    return out;
  };
  BS.saved = function () { return BS.ex ? JSON.parse(JSON.stringify(BS.example.saved)) : BS.byShownId(BS.get('saved', {}) || {}); };   // an example starts with nothing saved
  BS.isSaved = function (id) { var s = BS.saved()[id]; return !!s && !s.archived; };
  BS.toggleSaved = function (id) {
    var s = BS.saved();
    if (s[id] && !s[id].archived) delete s[id]; else s[id] = { at: BS.today(), shortlist: false, archived: false };
    BS.set('saved', s); return !!s[id];
  };

  /* The label in the corner of a page: what the figures on it are. */
  BS.dataTag = function (opts) {
    opts = opts || {};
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
     Anything either side does not give is a row to check. Bidly never checks insurance, accreditations or experience. */
  BS.eligibility = function (t, p) {
    p = p || BS.prefs();
    var rows = [], d = t.deadline;
    if (!d && !BS.isOpen(t)) rows.push({ k: 'Still open', s: 'no', why: BS.shutWhy(t), src: 'pub' });
    else if (!d) rows.push({ k: 'Closing date', s: 'check', why: 'Bidly has not found one. Check the notice before you start.', src: 'pub' });
    else if (!BS.isOpen(t)) rows.push({ k: 'Still open', s: 'no', why: 'It closed on ' + BS.date(BS.lastDay(d)) + '.', src: 'pub' });
    else rows.push({ k: 'Still open', s: 'ok', why: (t.deadline_kind === 'take_part' ? 'Ask to take part by ' : 'Closes ') + BS.closesOn(d) + '.', src: 'pub' });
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
    return { rows: rows };
  };

  // ── matching a tender to what the visitor does ──
  /* Open until the closing time itself (a date with no time stays open to the end of that day). */
  /* 28 Dec 2026: t.not_open (tools/export_data.py) is a notice that asks for no bid: closed by the buyer, only planned, or no tender at all.
     One with no closing date is taken for open for 30 days after it was published, as the service does (ingest.UNDATED_DAYS). */
  BS.UNDATED_DAYS = 30;
  BS.isOpen = function (t) {
    if (t.not_open) return false;
    if (!t.deadline) return !/^\d{4}-\d\d-\d\d/.test(t.published || '') || BS.daysTo(BS.dayOf(t.published)) >= -BS.UNDATED_DAYS;
    var end = t.deadline.length > 10 ? Date.parse(t.deadline) : NaN;
    return isNaN(end) ? t.deadline.slice(0, 10) >= BS.today() : end > Date.now();
  };
  /* Why a tender that is not open is not: "It has closed." only when the notice gives the date. */
  BS.shutWhy = function (t) {
    return t.not_open === 'planned' ? 'The notice is marked as planned and gives no closing date, so there may be nothing to bid for yet: check the notice.' : t.not_open === 'notice' ? 'This notice does not ask for bids.' :
      t.not_open === 'closed' || t.deadline ? 'It has closed.' : 'It was published over ' + BS.UNDATED_DAYS + ' days ago and Bidly has no closing date for it, so it may have closed: check the notice.';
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


  // ── small page-building helpers ──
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
  BS.refilter = function (path) { if (location.hash.indexOf('?') >= 0) BS.go(path); else BS.redraw(); };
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
    var ext = BS.isExt(href);
    return '<a class="inforow' + (opts.cls ? ' ' + opts.cls : '') + '" href="' + BS.href(href) + '"' + (ext ? ' target="_blank" rel="noopener"' : '') + '>' + I(opts.icon || 'info') + '<span class="grow"><b' + (opts.u ? ' class="u"' : '') + '>' + esc(label) + '</b>' + (sub ? '<span class="sub">' + esc(sub) + '</span>' : '') + '</span>' + (opts.nochev ? '' : I('chev', 'chev')) + '</a>';
  };
  // ── batch M2 (21 Dec 2026) ──
  /* Search words matched the way a person reads them: every word typed must be the start of a word in the text
     ("roof" finds "Roofing" and "Re-roof", never "Mammal proof"). Case and accents aside; & is "and". */
  function words(x) { return String(x == null ? '' : x).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').split(/[^a-z0-9]+/).filter(Boolean); }
  BS.searchWords = words;
  BS.wordsMatch = function (text, q) {
    var want = words(q); if (!want.length) return true;
    var have = words(text);
    return want.every(function (w) { return have.some(function (h) { return h.lastIndexOf(w, 0) === 0; }); });
  };
  /* Where the notices come from, in words, from data/meta.json "sources" (written by the export from the sources the
     service actually reads): the one place every page that names them takes them from. */
  BS.sourceNames = function () {
    var s = ((BS.data.meta || {}).sources || []).map(function (x) { return x[0]; }).filter(Boolean);
    return s.length < 2 ? s[0] || 'official UK notice services' : s.slice(0, -1).join(', ') + ' and ' + s[s.length - 1];
  };
  /* Batch P: a source whose last read did not finish is said to be behind (meta.json source_status: when it last answered in full, and its
     last error); Sell2Wales had been down for days and the page did not mention it. */
  BS.sourcesBehind = function () {
    var st = (BS.data.meta || {}).source_status || {};
    return Object.keys(st).map(function (k) { return st[k]; }).filter(function (s) { return s && s.last_error_at && (!s.last_refreshed || s.last_refreshed < s.last_error_at); }).map(function (s) {
      if (!s.last_refreshed) return 'Bidly has not been able to read ' + s.name + ' yet' + (/wales/i.test(s.name) ? '. Welsh notices here come from the other services.' : ', so its notices are missing here.');   // never read once: not "did not answer in full on"
      return s.name + ' did not answer in full on ' + BS.date(s.last_error_at) + ' (last read in full on ' + BS.date(s.last_refreshed) + ')' + ', so some of its notices may be missing here.';
    });
  };
  BS.sourceCount = function () { var n = ((BS.data.meta || {}).sources || []).length; return ['no', 'one', 'two', 'three', 'four', 'five', 'six'][n] || String(n); };
  /* Alert emails (28 Dec 2026, supabase/functions/alerts) follow config.json "alerts_enabled": the sender sends to members only while
     it is true, so what every page says is true either way. One sentence, the same everywhere it is said. */
  BS.alertsOn = function () { return !!(BS.config && BS.config.alerts_enabled === true); };
  BS.NO_ALERTS = 'No alert emails yet: Bidly sends none, and there is no start date. When that changes, it will say so here first.';
  BS.ALERTS_ARE = 'Alert emails are part of Free. They are off until you switch them on in More > Settings: new open tenders in your trades and area, once a day or once a week, and none when nothing is new.';
  BS.alertsLine = function () { return BS.alertsOn() ? BS.ALERTS_ARE : BS.NO_ALERTS; };
  /* What Nudge is, said once where a visitor first meets the name. Batch N: it follows config.json. "No AI" is said only
     while the shared tender analysis (tools/analysis.py: AI reads the public notices, never anything about a visitor) and
     the assistant are both off, and only once config.json has loaded; switching one on needs no change here. The verdict is
     plain rules either way (N.verdict). */
  BS.analysisOn = function () { return !!(BS.config && BS.config.analysis_enabled === true); };
  /* Summaries are only spoken of once some tender really has one (meta.analysis_n, written by tools/export_data.py). */
  BS.analysisShown = function () { return BS.analysisOn() && !!(BS.data.meta && BS.data.meta.analysis_n > 0); };
  BS.noAI = function () { var c = BS.config; return !!c && c.analysis_enabled !== true && c.ai_enabled !== true && typeof c.site === 'string'; };
  BS.AI_READS = 'Nudge also uses AI to read the full text of some of the newest public tender notices and write a short summary, marked as AI on the tender\u2019s page.';
  BS.nudgeIs = function () {
    return 'Nudge is Bidly\u2019s helper: plain rules' + (BS.noAI() ? ', no AI,' : '') + ' that read the published notices and past awards and say which tenders fit you, and why.' +
      (BS.analysisShown() ? ' ' + BS.AI_READS + ' It does not decide Bid, Maybe or Skip' + (BS.config.ai_enabled === true ? '.' : ', and nothing about you is sent to it.') : '');
  };
  /* One-line meanings for words in the notices, opened with a tap (a <details>: no script, works with a keyboard and a
     screen reader). */
  BS.GLOSS = {
    cpv: ['CPV code', 'The EU\u2019s Common Procurement Vocabulary: a number for the kind of work, goods or service. Buyers pick one; Bidly uses it to match trades.'],
    calloff: ['Framework call-off', 'Work given out only to firms already on a framework or purchasing system (approved earlier). A firm not on it cannot bid for this one.'],
    open: ['Open procedure', 'Firms send a full bid by the closing date, with no shortlist stage first. The notice may still limit who can bid.'],
    framework: ['Framework', 'An agreement that sets up approved suppliers for a period. The value is a ceiling for all the work that may follow, not one job.']
  };
  BS.gloss = function (key, label) {
    var g = BS.GLOSS[key]; if (!g) return esc(label || '');
    return '<details class="gloss" data-gloss="' + key + '"><summary>' + esc(label || g[0]) + '<span class="gq" aria-hidden="true">?</span><span class="sr"> (what this means)</span></summary><span class="gtext">' + esc(g[1]) + '</span></details>';
  };
  /* The gloss that fits a procedure's name, if any. */
  BS.methodGloss = function (method) {
    var m = String(method || '');
    if (/call[- ]?off|framework/i.test(m)) return BS.gloss('calloff', m);
    if (/^open\b|open procedure/i.test(m)) return BS.gloss('open', m);
    return esc(m);
  };

  /* How long is left to bid, in the words a person would use. */
  BS.left = function (t) {
    if (!t.deadline) return { text: BS.NO_CLOSING, cls: 'none' };
    var d = BS.daysTo(t.deadline);
    if (!BS.isOpen(t)) return { text: 'Closed ' + BS.date(BS.lastDay(t.deadline), true), cls: 'none' };
    return { text: (d === 0 ? 'Closes today' : d === 1 ? 'Closes tomorrow' : d + ' days left') + ' \u00b7 ' + BS.closesOn(t.deadline, true), cls: d <= 7 ? 'urgent' : d <= 14 ? 'soon' : 'ok' };
  };

})(typeof window !== 'undefined' ? window : globalThis);
