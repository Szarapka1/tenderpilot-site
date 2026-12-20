/* Bidly data: the one place data is loaded and kept for the session.
   - Files come from data/<name>.json beside index.html (written daily by the site's data job): meta, tenders, awards,
     awards-summary, bid-cards (every tender's Suggested bid in short) and bid-cards/<f> (one tender's whole card, fetched
     on a tap), buyers, suppliers, series, materials, labour, regions. Each is fetched once, on the first screen that
     needs it.
   - Tenders are cleaned once on load: work abroad is marked (BS.markAbroad) and several notices of the same tender
     become one (BS.dedupe); an old notice id still opens the tender it was merged into (BS.aliases).
   - Awards dated after today are left out on load (BS.futureAward). awards.json is about 3 MB, so only the screens
     that list awards ask for it. Home's and the splash's award tiles use awards-summary.json instead (about 150 KB:
     BS.summaryAwards), fetched only when those tiles come on screen (BS.ui.whenSeen).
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
      if (kt >= ka) best[r] = i;
    });
    var keep = {}, aliases = {};
    Object.keys(best).forEach(function (r) { keep[best[r]] = true; });
    list.forEach(function (t, i) { if (!keep[i]) aliases[t.id] = list[best[find(i)]].id; });
    var out = list.filter(function (_, i) { return keep[i]; });
    out.aliases = aliases;
    return out;
  };
  BS.aliases = {};
  function useTenders(list) {
    list.forEach(BS.markAbroad);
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

  // ── loading ──
  var loading = {};
  /* A file that has not come in 45 s is given up on, so a tile says it could not load instead of saying Loading for ever (batch F). */
  function fetchJson(url) {
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, timer = ctl ? setTimeout(function () { ctl.abort(); }, 45000) : null;
    return fetch(url, ctl ? { signal: ctl.signal } : undefined).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) { clearTimeout(timer); return d; }, function (e) { clearTimeout(timer); throw e; });
  }
  BS.load = function (name) {
    if (BS.data[name]) return Promise.resolve(BS.data[name]);
    if (!loading[name]) {
      var get = name === 'tenders' && BS.ex ? Promise.resolve(BS.example.tenders.map(function (t) { return Object.assign({}, t); })) : fetchJson('data/' + name + '.json');
      if (name === 'meta' && BS.ex) get = get.catch(function () { return BS.example.meta; });
      loading[name] = get.then(function (d) {
        if (name === 'tenders') return useTenders(d);
        if (name === 'awards') {
          var all = d.length;
          d = d.filter(function (a) { return !BS.futureAward(a); });   // dated after today: not awarded yet, left out everywhere
          BS.data.awardsLeftOut = all - d.length;
          d.forEach(BS.markAbroad); d.forEach(BS.fixAward); d.sort(function (x, y) { return (y.date || '0').localeCompare(x.date || '0'); });
        }
        if (name === 'awards-summary') d = BS.summaryAwards(d);
        if (name === 'labour') BS.labourEdition(d);
        BS.data[name] = d;
        return d;
      }, function () { delete loading[name]; throw new Error('Could not load ' + name); });
    }
    return loading[name];
  };
  BS.need = function (names) { return Promise.all(names.map(BS.load)); };
  /* An item by id. A tender id dropped as a duplicate opens the tender it was merged into. */
  BS.byId = function (name, id) {
    if (name === 'tenders') id = BS.aliases[id] || id;
    return (BS.data[name] || []).filter(function (x) { return x.id === id; })[0];
  };

  // ── open UK tenders, filtered (the Ask reader in reader.js lists tenders through this) ──
  BS.applyTenderFilters = function (f) {
    var rows = BS.nudge.filter(BS.data.tenders || [], { q: f.q, trades: f.trades, regions: f.regions, min: f.min, max: f.max, days: f.deadline === '' ? null : f.deadline, kind: f.kind, isNew: f.isNew });
    var far = '9999';
    return rows.sort(f.sort === 'value' ? function (a, b) { return (b.value || 0) - (a.value || 0); } : f.sort === 'newest' ? function (a, b) { return (b.published || '').localeCompare(a.published || ''); } : function (a, b) { return (a.deadline || far).localeCompare(b.deadline || far); });
  };
})(typeof window !== 'undefined' ? window : globalThis);
