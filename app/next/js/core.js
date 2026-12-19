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
  BS.inRegion = function (item, region) {
    if (!region) return true;
    if (item.regions.indexOf('UK-wide') >= 0) return true;
    if (region === 'England') return item.regions.some(function (r) { return BS.ENGLAND.indexOf(r) >= 0; });
    return item.regions.indexOf(region) >= 0;
  };
  /* "North West (England)", "Scotland", "UK-wide" */
  BS.regionLabel = function (r) { return BS.ENGLAND.indexOf(r) >= 0 ? r + ' (England)' : r; };
  BS.regionsLabel = function (list) {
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
      notify: Object.assign({ match: true, awards: false, product: true }, p.notify || {})
    };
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

  // ── matching a tender to what the visitor does ──
  BS.isOpen = function (t) { return !t.deadline || t.deadline.slice(0, 10) >= BS.today(); };
  BS.matches = function (t, p) {
    p = p || BS.prefs();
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
    search: function () { return '<a class="icon-btn" href="#/tenders?focus=1" aria-label="Search tenders">' + I('search') + '</a>'; },
    bell: function (dot) { return '<a class="icon-btn" href="#/alerts" aria-label="My tender alerts">' + I('bell') + (dot ? '<span class="dot"></span>' : '') + '</a>'; },
    user: function () { return '<a class="icon-btn" href="#/account" aria-label="Account and preferences">' + I('user') + '</a>'; },
    menu: function () { return '<a class="icon-btn" href="#/more" aria-label="Menu">' + I('menu') + '</a>'; }
  };
  function freshMatches() { var p = BS.prefs(); return (BS.data.tenders || []).some(function (t) { return BS.isOpen(t) && BS.isNew(t) && BS.matches(t, p); }); }
  function header(def) {
    var tools = (def.tools || []).map(function (k) {
      if (k === 'bell') { var dot = def.dot === 'auto' ? (BS.ex ? true : freshMatches()) : !!def.dot; return TOOL.bell(dot); }
      return TOOL[k] ? TOOL[k]() : '';
    }).join('');
    if (def.login) tools = '<a class="btn-login" href="#/join">Log in</a>' + TOOL.menu();
    var tag = def.tagline ? '<span class="tagline">UK Scaffolding<br>Tenders &amp; Insights</span>' : '';
    return '<header class="top' + (def.band ? ' band' : '') + (def.big ? ' big' : '') + '"><a class="brand" href="' + (def.bare ? '#/welcome' : '#/') + '">' + LOGO + '<span>Bidly</span></a>' + tag + '<div class="tools">' + tools + '</div></header>';
  }
  var TABS = [['home', '/', 'Home', 'home'], ['tenders', '/tenders', 'Tenders', 'tenders'], ['awards', '/awards', 'Awards', 'trophy'], ['costs', '/costs', 'Costs', 'coins'], ['more', '/more', 'More', 'more']];
  /* How the active tab is drawn differs by screen, as drawn: a yellow pill, yellow only, a bar under or over it, or none. */
  function bottom(active, style) {
    return '<nav class="bottom nav-' + (style || 'pill') + '" aria-label="Main">' + TABS.map(function (t) {
      return '<a href="#' + t[1] + '"' + (t[0] === active ? ' aria-current="page"' : '') + '><span class="in">' + I(t[3]) + '<span>' + t[2] + '</span></span></a>';
    }).join('') + '</nav>';
  }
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
    if (d < 0) return { text: 'Closed ' + BS.date(t.deadline, true), cls: 'none' };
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
    var ctx = { params: params, query: loc.query, path: loc.path, redraw: render };
    var slow = setTimeout(function () { busy(true); }, 180), back = wentBack; wentBack = false;
    BS.need(['meta', 'tenders'].concat(def.needs || [])).then(function () {
      clearTimeout(slow); busy(false);
      if (token !== current) return;
      var body = def.view(ctx);
      if (body == null) return;                                  // the view sent the visitor elsewhere
      var d = typeof def.frame === 'function' ? Object.assign({}, def, def.frame(ctx)) : def;
      document.title = (def.title ? (typeof def.title === 'function' ? def.title(ctx) : def.title) + ' · ' : '') + 'Bidly';
      document.body.className = 'r-' + (def.cls || 'page') + (BS.ex ? ' ex' : '');
      app.innerHTML = header(d) + (d.tabs ? d.tabs(ctx) : '') + '<main' + (d.bare ? ' class="bare"' : '') + ' id="main">' + body + '</main>' + (d.bare ? '' : bottom(d.tab, d.nav));
      if (def.mount) def.mount(app.querySelector('main'), ctx);
      // Going back returns to where the visitor was in the list; a new page starts at the top.
      if (back && scrolls[location.hash] != null) window.scrollTo(0, scrolls[location.hash]); else if (!ctx.keepScroll) window.scrollTo(0, 0);
    }).catch(function (e) {
      clearTimeout(slow); busy(false);
      app.innerHTML = header({ tools: ['menu'] }) + '<main><div class="empty"><b>This page could not load.</b><br>' + esc(e.message) + '<br><br><button class="btn y" onclick="location.reload()">Try again</button></div></main>' + bottom('');
    });
  }
  BS.redraw = function (keepScroll) { var y = window.scrollY; render(); if (keepScroll) setTimeout(function () { window.scrollTo(0, y); }, 0); };

  /* One listener for the things every page shares: save a tender, open a link kept in data-go, example-only controls. */
  function shared(e) {
    var el = e.target.closest('[data-save]');
    if (el) {
      e.preventDefault();
      if (BS.ex) { BS.toast('Example data: open the real tenders to save one'); return; }
      var on = BS.toggleSaved(el.getAttribute('data-save'));
      BS.toast(on ? 'Saved to your tenders' : 'Removed from saved');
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
    document.addEventListener('click', shared);
    window.addEventListener('popstate', function () { wentBack = true; });
    window.addEventListener('scroll', function () { scrolls[location.hash] = window.scrollY; }, { passive: true });
    window.addEventListener('hashchange', render);
    fetchJson(['config.json', '../config.json']).catch(function () { return {}; }).then(function (c) {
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
