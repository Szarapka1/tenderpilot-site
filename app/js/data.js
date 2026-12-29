/* Bidly data: the one place data is loaded and kept for the session.
   - Files come from data/<name>.json beside index.html (written daily by the site's data job): meta, tenders, awards,
     awards-summary, bid-cards (every tender's similar-award signals in short: the verdicts) and bid-cards/<f> (one tender's whole card, fetched
     on a tap), buyers, suppliers, series, materials, labour, regions. Each is fetched once, on the first screen that
     needs it.
   - Tenders are cleaned once on load: work abroad is marked (BS.markAbroad) and several notices of the same tender
     become one (BS.dedupe); an old notice id still opens the tender it was merged into (BS.aliases).
   - Awards dated after today are left out on load (BS.futureAward). Batch G: the awards are data/awards/ (written by
     tools/export_data.py publish_awards), no longer one awards.json (31 MB on 20 Dec 2026): index.json, then the list
     files it names (one a year from 2025, older ones in one), fetched only by the screens that list awards
     ('awards'). Each award's description, procedure and facts are in data/awards/text/NN.json (BS.textFile: NN from the
     award id), fetched only for an award's own page or an Ask question that searches award text (BS.awardText).
     Home's and the splash's award tiles use awards-summary.json instead (BS.summaryAwards), and the verdicts
     use bid-cards.json: neither ever loads the award files.
   - Example mode (?example=1, left with ?example=0) uses made-up tenders from examples.js and never loads the real
     tender list. Everything else (awards, buyers, costs) is always the published data. */
(function (root) {
  'use strict';
  var BS = root.BS;

  // ── example mode ──
  BS.readExample = function () {
    var q = (root.location.search.match(/[?&]example=(\d)/) || root.location.hash.match(/[?&]example=(\d)/) || [])[1];
    try {
      if (q === '1') sessionStorage.setItem('bs:ex', '1'); else if (q === '0') sessionStorage.removeItem('bs:ex');
      BS.ex = sessionStorage.getItem('bs:ex') === '1';
    } catch (e) { BS.ex = q === '1'; }
  };

  // ── one tender, one card ──
  /* The same tender can arrive as several notices (an amendment, a corrigendum, a republication, each with its own
     notice id). Two records are the same tender when they share an ocid, or the same buyer and the same title (compared
     without case, spacing, punctuation or a leading "GB-Town:" prefix). The latest notice (published, then deadline,
     then the one listed last) is kept. The returned array has .aliases: each dropped id mapped to the kept id. */
  BS.ocidOf = function (t) { var m = /(ocds-[a-z0-9]+-[a-z0-9-]+)/i.exec(String((t && (t.ocid || t.id)) || '')); return m ? m[1].toLowerCase() : ''; };
  function norm(x) { return String(x || '').toLowerCase().replace(/^\s*[a-z]{2}-[^:]{1,40}:\s*/, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim(); }
  BS.tenderKeys = function (t) {
    var k = [], o = BS.ocidOf(t), ti = norm(t.title);
    if (o) k.push('o:' + o);
    if (ti) k.push('t:' + norm(t.buyer) + '|' + ti);
    return k.length ? k : ['i:' + t.id];
  };
  BS.dedupe = function (tenders) {
    var list = tenders || [], parent = list.map(function (_, i) { return i; }), seen = {};
    function find(i) { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; }
    list.forEach(function (t, i) { BS.tenderKeys(t).forEach(function (k) { if (k in seen) parent[find(i)] = find(seen[k]); else seen[k] = i; }); });
    var best = {};
    list.forEach(function (t, i) {
      var r = find(i), b = best[r];
      if (b == null) { best[r] = i; return; }
      var a = list[b], ka = String(a.published || '') + '|' + String(a.deadline || ''), kt = String(t.published || '') + '|' + String(t.deadline || '');
      if (kt > ka || (kt === ka && (t.brief || !a.brief))) best[r] = i;   // 28 Dec 2026: of two copies alike, the one with Bidly's brief
    });
    var keep = {}, aliases = {};
    Object.keys(best).forEach(function (r) { keep[best[r]] = true; });
    list.forEach(function (t, i) {
      if (keep[i]) return;
      var k = list[best[find(i)]];
      aliases[t.id] = k.id;
      // batch P, review: the copy left out may be the only one whose text says who can bid (the two services cut and word it differently)
      if (t.reserved && !k.reserved && String(t.deadline || '').slice(0, 10) === String(k.deadline || '').slice(0, 10)) k.reserved = t.reserved;
      if (t.brief && !k.brief && String(t.deadline || '').slice(0, 10) === String(k.deadline || '').slice(0, 10)) k.brief = t.brief;   // 28 Dec 2026: "Our read" was lost with the copy
    });
    var out = list.filter(function (_, i) { return keep[i]; });
    out.aliases = aliases;
    return out;
  };
  BS.aliases = {};
  /* Faults in what notices and the tagger give, put right as the tenders load (28 Dec 2026): a UK area code shown raw,
     and a kitchen fire suppression job tagged joinery because of the word kitchen. */
  function tidy(t) {
    var r = t.reserved;
    if (r && /^area codes? /i.test(r.place || '')) r.place = '';   // K02000001 is the whole UK, which the reason already says; other codes mean nothing to a reader
    if (/suppression/i.test(t.title || '') && !/joiner|carpent/i.test((t.title || '') + ' ' + (t.description || ''))) t.trades = (t.trades || []).filter(function (x) { return x !== 'joinery'; });
  }
  function useTenders(list) {
    list.forEach(BS.markAbroad);
    list.forEach(tidy);
    var d = BS.dedupe(list);
    BS.aliases = d.aliases;
    BS.data.tenders = d;
    BS.data.latestPublished = d.reduce(function (m, t) { return t.published > m ? t.published : m; }, '');
    return d;
  }

  /* data/awards-summary.json (tools/export_data.py, awards_summary): only what the award tiles read, as rows. Each row
     becomes an award with the fields N.recentWins and N.priceScope use; awards outside the UK or in another currency are
     not in the file, and awards dated after today are left out here as everywhere. */
  BS.summaryAwards = function (s) {
    var pick = function (list) { return function (i) { return list[i]; }; };
    return (s.rows || []).map(function (r) {
      var a = { date: r[0], value: r[1], counted: r[2] === 1, trades: r[3].map(pick(s.trades)), regions: r[4].map(pick(s.regions)), url: s.sources[r[5]] || '', suppliers: [], overseas: '' };
      if (r.length > 6) { a.id = r[6]; a.title = r[7]; a.buyer = r[8]; a.suppliers = [r[9]]; a.framework = r[10] === 1; a.url = r[11] || a.url; }
      return a;
    }).filter(function (a) { return !BS.futureAward(a); });
  };

  /* Batch G: one list file of data/awards/ (tools/export_data.py publish_awards) as award objects: the fields the award
     screens list, filter and count on. Its row: [id, title, buyer, [regions], [trades], value, flags (1 counted,
     2 framework), date, [suppliers], host, rest of the url, currency or '', the overseas place the export's abroad rule
     (this app's own, read from core.js) found or '']. */
  BS.awardsFrom = function (part) {
    var pick = function (list) { return function (i) { return list[i]; }; };
    return (part.rows || []).map(function (r) {
      var b = part.buyers[r[2]] || ['', ''], sup = r[8].map(pick(part.suppliers));
      var a = { id: r[0], title: r[1], buyer: b[0], buyer_id: b[1], regions: r[3].map(pick(part.regions)), trades: r[4].map(pick(part.trades)), value: r[5],
        counted: (r[6] & 1) === 1, framework: (r[6] & 2) === 2, date: r[7], suppliers: sup.map(function (x) { return x[0]; }), supplier_ids: sup.map(function (x) { return x[1]; }), url: (part.hosts[r[9]] || '') + r[10] };
      if (r[11]) a.currency = r[11];
      return BS.markAbroad(a, r[12] || '');
    });
  };
  /* Which data/awards/text/NN.json holds an award's text: FNV-1a (32 bit) of the id, its top bits scaled to the number of
     files, as tools/export_data.py text_file (the low bits bunch up: ids are mostly hex digits). */
  BS.AWARD_TEXT_FILES = 64;
  BS.textFile = function (id) {
    var h = 0x811c9dc5, s = String(id);
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    var n = (BS.data.awardsIndex && BS.data.awardsIndex.text_files) || BS.AWARD_TEXT_FILES, k = Math.floor(h * n / 4294967296);
    return 'awards/text/' + (k < 10 ? '0' : '') + k;
  };
  /* An award with its description, procedure and facts, once its text file is in: {keys, rows: {id: [values in keys'
     order, null when not given]}}. BS.awardText(list) fetches the files a list of awards needs, then does this. */
  BS.withText = function (a) {
    var t = a && BS.data[BS.textFile(a.id)], x = t && t.rows && t.rows[a.id];
    if (x && !a.textIn) x.forEach(function (v, i) { if (v != null) a[t.keys[i]] = v; });
    if (t && a) a.textIn = true;
    return a;
  };
  BS.awardText = function (list) {
    var names = [];
    (list || []).forEach(function (a) { var n = BS.textFile(a.id); if (names.indexOf(n) < 0) names.push(n); });
    return BS.need(names).then(function () { (list || []).forEach(BS.withText); return list; });
  };
  BS.allAwardText = function () { return BS.awardText(BS.data.awards || []); };

  // ── loading ──
  var loading = {};
  /* A file that has not come in 45 s is given up on, so a tile says it could not load instead of saying Loading for ever (batch F). */
  function fetchJson(url) {
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, timer = ctl ? setTimeout(function () { ctl.abort(); }, 45000) : null;
    return fetch(url, ctl ? { signal: ctl.signal } : undefined).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) { clearTimeout(timer); return d; }, function (e) { clearTimeout(timer); throw e; });
  }
  /* 28 Dec 2026: the awards come in two steps. 'awards' is the years from 2025 (what Free searches, and all Intelligence counts);
     'awards-whole' adds awards/older.json (half of the whole download, 20 s on a phone) and is asked for only by Pro's search, a
     company's or buyer's own page, an old award opened by its link, or a question about an earlier year. */
  var OLDER = 'older';
  function awardFiles(older) {
    return (BS.data.awardsIndex ? Promise.resolve(BS.data.awardsIndex) : fetchJson('data/awards/index.json')).then(function (ix) {
      BS.data.awardsIndex = ix;
      return Promise.all((ix.files || []).filter(function (f) { return (f.name === OLDER) === older; }).map(function (f) { return fetchJson('data/awards/' + f.name + '.json'); }));
    }).then(function (parts) {
      var d = [].concat.apply([], parts.map(BS.awardsFrom)), all = d.length;
      d = d.filter(function (a) { return !BS.futureAward(a); });   // dated after today: not awarded yet, left out everywhere
      if (!older) BS.data.awardsLeftOut = all - d.length;
      /* 28 Dec 2026: one award given twice, under two procurement numbers (DI23007, Old Man of Storr): the same address, title, value, day and winners is shown once. */
      var seen = {};
      d = d.filter(function (a) { var k = a.value && [a.url, a.title, a.value, a.date, a.suppliers.join('|')].join('#'); if (!k) return true; if (seen[k]) return false; seen[k] = true; return true; });
      d.forEach(BS.markAbroad); d.forEach(BS.fixAward);
      return d;
    });
  }
  function newestFirst(x, y) { return (y.date || '0').localeCompare(x.date || '0'); }
  /* How many older awards Bidly holds that are not loaded (0 when they are, or when there is no such file). */
  BS.olderCount = function () {
    if (BS.data['awards-whole']) return 0;
    return ((BS.data.awardsIndex && BS.data.awardsIndex.files) || []).reduce(function (s, f) { return s + (f.name === OLDER ? f.n || 0 : 0); }, 0);
  };
  /* The line a screen shows while the older awards are on their way, and the call that fetches them and draws the screen again
     (after the visitor has left the box they are typing in, so nothing typed is lost). */
  BS.olderLine = function () { return BS.olderCount() ? '<p class="small muted" id="olderwait" role="status">Showing awards from 2025 on. Adding the older ones\u2026</p>' : ''; };
  BS.addOlder = function (el) {
    if (!BS.olderCount()) return Promise.resolve();
    var draw = function () {
      if (!document.body.contains(el)) return;
      var f = document.activeElement;
      if (f && /^(INPUT|SELECT|TEXTAREA)$/.test(f.tagName)) { f.addEventListener('blur', function () { setTimeout(draw, 400); }, { once: true }); return; }
      BS.redraw();
    };
    return BS.load('awards-whole').then(draw, function () { var p = el.querySelector('#olderwait'); if (p) p.textContent = 'The awards before 2025 could not load, so only later ones are shown. Check your connection.'; });
  };
  BS.load = function (name) {
    if (BS.data[name]) return Promise.resolve(BS.data[name]);
    if (!loading[name]) {
      var get = name === 'tenders' && BS.ex ? Promise.resolve(BS.example.tendersFor(BS.prefs())) :   // batch M2: of the trade and area the visitor picked
        name === 'awards' ? awardFiles(false) : name === 'awards-whole' ? BS.load('awards').then(function () { return awardFiles(true); }) : fetchJson('data/' + name + '.json');
      if (name === 'meta' && BS.ex) get = get.catch(function () { return BS.example.meta; });
      loading[name] = get.then(function (d) {
        if (name === 'tenders') return useTenders(d);
        if (name === 'awards-whole') d = BS.data.awards = BS.data.awards.concat(d);
        if (name === 'awards' || name === 'awards-whole') d.sort(newestFirst);
        if (name === 'awards-summary') d = BS.summaryAwards(d);
        if (name === 'labour') BS.labourEdition(d);
        BS.data[name] = d;
        return d;
      }, function () { delete loading[name]; throw new Error('Could not load ' + name); });
    }
    return loading[name];
  };
  BS.need = function (names) { return Promise.all(names.map(BS.load)); };
  /* Forget a loaded file, so the next BS.load fetches it again (the unit tests serve different files in one run). */
  BS.forget = function (name) { delete BS.data[name]; delete loading[name]; if (name === 'awards') { delete BS.data.awardsIndex; BS.forget('awards-whole'); } };
  /* An item by id. A tender id dropped as a duplicate opens the tender it was merged into. */
  BS.byId = function (name, id) {
    if (name === 'tenders') id = BS.aliases[id] || id;
    var rows = BS.data[name] || [], hit = rows.filter(function (x) { return x.id === id; })[0];
    return hit || (name === 'buyers' ? rows.filter(function (x) { return (x.also || []).indexOf(id) >= 0; })[0] : undefined);   // batch P: a buyer's id from before its names were joined
  };
  /* Batch P: the ids a buyer goes by, now and before its names were joined (tools/export_data.py buyer_groups), so a follow made under the
     old one still counts. */
  BS.buyerIds = function (b) { return [b.id].concat(b.also || []); };
  BS.follows = function (follow, b) { return BS.buyerIds(b).some(function (id) { return follow.indexOf(id) >= 0; }); };

  // ── open UK tenders, filtered (the Ask reader in reader.js lists tenders through this) ──
  BS.applyTenderFilters = function (f) {
    var rows = BS.nudge.filter(BS.data.tenders || [], { q: f.q, words: f.words, trades: f.trades, regions: f.regions, min: f.min, max: f.max, days: f.deadline === '' ? null : f.deadline, kind: f.kind, isNew: f.isNew });
    var far = '9999';
    return rows.sort(f.sort === 'value' ? function (a, b) { return (b.value || 0) - (a.value || 0); } : f.sort === 'newest' ? function (a, b) { return (b.published || '').localeCompare(a.published || ''); } : function (a, b) { return (a.deadline || far).localeCompare(b.deadline || far); });
  };
})(typeof window !== 'undefined' ? window : globalThis);
