/* Bidly core: data, what is kept on this device, page switching, the shared frame and small helpers.
   Every figure shown comes from a published notice or an official price index. A value a notice does not
   give is shown as a dash and never filled in. */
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
  BS.date = function (iso, short) {
    if (!iso) return '—';
    var m = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(iso);
    if (!m) return '—';
    if (!m[3]) return MON[+m[2] - 1] + ' ' + m[1];
    return (+m[3]) + ' ' + MON[+m[2] - 1] + (short ? '' : ' ' + m[1]);
  };
  BS.today = function () { return new Date().toISOString().slice(0, 10); };
  BS.daysTo = function (iso) { return iso ? Math.ceil((Date.parse(iso) - Date.now()) / 864e5) : null; };
  BS.tradeName = function (slug) { var t = (BS.data.meta.trades || []).filter(function (x) { return x[0] === slug; })[0]; return t ? t[1] : slug; };
  BS.shortTrade = function (slug) { return BS.tradeName(slug).split(/ &|,| \(/)[0]; };
  BS.options = function (pairs, chosen, first) {
    return (first ? '<option value="">' + esc(first) + '</option>' : '') + pairs.map(function (p) {
      var v = Array.isArray(p) ? p[0] : p, l = Array.isArray(p) ? p[1] : p;
      return '<option value="' + esc(v) + '"' + (String(v) === String(chosen) ? ' selected' : '') + '>' + esc(l) + '</option>';
    }).join('');
  };
  BS.regionOptions = function (chosen, first) { return BS.options(BS.data.meta.regions, chosen, first); };
  BS.tradeOptions = function (chosen, first) { return BS.options(BS.data.meta.trades, chosen, first); };
  BS.toast = function (text) {
    var old = document.querySelector('.toast'); if (old) old.remove();
    var t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = text;
    document.body.appendChild(t); setTimeout(function () { t.remove(); }, 2600);
  };
  BS.inRegion = function (item, region) {
    if (!region) return true;
    return item.regions.indexOf(region) >= 0 || item.regions.indexOf('UK-wide') >= 0;
  };

  // ── kept on this device ──
  BS.get = function (name, fallback) {
    try { var v = localStorage.getItem(KEY + name); return v == null ? fallback : JSON.parse(v); } catch (e) { return fallback; }
  };
  BS.set = function (name, value) { try { localStorage.setItem(KEY + name, JSON.stringify(value)); } catch (e) { /* private mode: nothing is kept */ } if (BS.auth) BS.auth.changed(name); };
  BS.prefs = function () {
    var p = BS.get('prefs', {}) || {};
    return {
      trades: p.trades || [], areas: p.areas || [], min: p.min || '', max: p.max || '', frequency: p.frequency || 'weekly',
      window: p.window || '30', matchedOnly: p.matchedOnly !== false,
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
  var loading = {};
  BS.load = function (name) {
    if (BS.data[name]) return Promise.resolve(BS.data[name]);
    if (!loading[name]) {
      loading[name] = fetch('data/' + name + '.json').then(function (r) {
        if (!r.ok) throw new Error('Could not load ' + name);
        return r.json();
      }).then(function (d) {
        BS.data[name] = d;
        if (name === 'tenders') BS.data.latestPublished = d.reduce(function (m, t) { return t.published > m ? t.published : m; }, '');
        return d;
      });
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
  var TABS = [['home', '/', 'Home', 'home'], ['tenders', '/tenders', 'Tenders', 'doc'], ['awards', '/awards', 'Awards', 'trophy'], ['costs', '/costs', 'Costs', 'coins'], ['more', '/more', 'More', 'more']];
  function header(def) {
    var tools = '';
    if (def.bare) {
      tools = def.login ? '<a class="btn s" href="#/join">Log in</a>' : '';
    } else {
      var p = BS.prefs(), fresh = (BS.data.tenders || []).some(function (t) { return BS.isOpen(t) && BS.isNew(t) && BS.matches(t, p); });
      tools = '<a class="icon-btn" href="#/tenders?focus=1" aria-label="Search tenders">' + I('search') + '</a>' +
        '<a class="icon-btn" href="#/alerts" aria-label="My tender alerts">' + I('bell') + (fresh ? '<span class="dot"></span>' : '') + '</a>' +
        '<a class="icon-btn" href="#/account" aria-label="Account and preferences">' + I('user') + '</a>';
    }
    return '<header class="top"><a class="brand" href="' + (def.bare ? '#/welcome' : '#/') + '">' + LOGO + '<span>Bidly</span></a><div class="tools">' + tools + '</div></header>';
  }
  function bottom(active) {
    return '<nav class="bottom" aria-label="Main">' + TABS.map(function (t) {
      return '<a href="#' + t[1] + '"' + (t[0] === active ? ' aria-current="page"' : '') + '>' + I(t[3]) + '<span>' + t[2] + '</span></a>';
    }).join('') + '</nav>';
  }
  BS.topTabs = function (items, current) {
    return '<nav class="tabs" aria-label="Section">' + items.map(function (t) {
      return '<a href="#' + t[0] + '"' + (t[0] === current ? ' aria-current="page"' : '') + '>' + esc(t[1]) + '</a>';
    }).join('') + '</nav>';
  };
  BS.seg = function (items, current) {
    return '<div class="seg">' + items.map(function (t) {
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
  BS.back = function (path, label) { return '<a class="back" href="#' + path + '">' + I('back') + '<span>' + esc(label) + '</span></a>'; };
  BS.head = function (title, tag, opts) {
    opts = opts || {};
    return '<div class="head"><h1' + (opts.caps ? ' class="caps"' : '') + '>' + esc(title) + '</h1>' + (tag ? '<span class="tag">' + tag + '</span>' : '') + '</div>';
  };
  /* The label that sits where the drawings say "Example data": here it names what the figures really are. */
  BS.liveTag = function () { return ''; };
  /* How long is left to bid, in the words a person would use. */
  BS.left = function (t) {
    if (!t.deadline) return { text: 'No closing date given', cls: 'none' };
    var d = BS.daysTo(t.deadline);
    if (d < 0) return { text: 'Closed ' + BS.date(t.deadline, true), cls: 'none' };
    return { text: (d === 0 ? 'Closes today' : d === 1 ? 'Closes tomorrow' : d + ' days left') + ' \u00b7 ' + BS.date(t.deadline, true), cls: d <= 7 ? 'urgent' : d <= 14 ? 'soon' : 'ok' };
  };
  BS.sourceRow = function (label, sub) {
    return '<a class="card tight row" href="#/sources">' + I('info') + '<span class="grow"><b>' + esc(label || 'Source notice') + '</b>' + (sub ? '<span class="sub small muted" style="display:block">' + esc(sub) + '</span>' : '') + '</span>' + I('chev', 'chev') + '</a>';
  };

  // ── drawing a page ──
  var app, current, wentBack = false, scrolls = {};
  function busy(on) { var b = document.getElementById('busy'); if (!b && on) { b = document.createElement('div'); b.id = 'busy'; b.setAttribute('role', 'status'); b.innerHTML = '<span>Loading\u2026</span>'; document.body.appendChild(b); } if (b) b.hidden = !on; }
  function render() {
    var loc = parse(), hit = null, params = {};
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
      document.title = (def.title ? (typeof def.title === 'function' ? def.title(ctx) : def.title) + ' · ' : '') + 'Bidly';
      app.innerHTML = header(def) + (def.tabs ? def.tabs(ctx) : '') + '<main' + (def.bare ? ' class="bare"' : '') + ' id="main">' + body + '</main>' + (def.bare ? '' : bottom(def.tab));
      if (def.mount) def.mount(app.querySelector('main'), ctx);
      // Going back returns to where the visitor was in the list; a new page starts at the top.
      if (back && scrolls[location.hash] != null) window.scrollTo(0, scrolls[location.hash]); else if (!ctx.keepScroll) window.scrollTo(0, 0);
    }).catch(function (e) {
      clearTimeout(slow); busy(false);
      app.innerHTML = header({}) + '<main><div class="empty"><b>This page could not load.</b><br>' + esc(e.message) + '<br><br><button class="btn y" onclick="location.reload()">Try again</button></div></main>' + bottom('');
    });
  }
  BS.redraw = function (keepScroll) { var y = window.scrollY; render(); if (keepScroll) setTimeout(function () { window.scrollTo(0, y); }, 0); };

  /* One listener for the things every page shares: save a tender, go back, open a link kept in data-go. */
  function shared(e) {
    var el = e.target.closest('[data-save]');
    if (el) {
      e.preventDefault();
      var on = BS.toggleSaved(el.getAttribute('data-save'));
      BS.toast(on ? 'Saved to your tenders' : 'Removed from saved');
      BS.redraw(true);
      return;
    }
    el = e.target.closest('[data-go]');
    if (el && !e.target.closest('a,button,input,select,label')) BS.go(el.getAttribute('data-go'));
  }

  BS.start = function () {
    app = document.getElementById('app');
    document.addEventListener('click', shared);
    var lastHash = location.hash;
    window.addEventListener('popstate', function () { wentBack = true; });
    window.addEventListener('scroll', function () { scrolls[location.hash] = window.scrollY; }, { passive: true });
    window.addEventListener('hashchange', function () { lastHash = location.hash; render(); });
    fetch('config.json').then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; }).then(function (c) {
      BS.config = c || {};
      // A first-time visitor lands on the welcome page; anyone who has been in goes straight to their dashboard.
      return BS.auth ? BS.auth.boot() : null;
    }).then(function () {
      if ((!location.hash || location.hash === '#/') && !BS.get('seen', false)) location.hash = '#/welcome';
      render();
      if (BS.note) { BS.toast(BS.note); BS.note = ''; }
    });
  };

  // ── small charts (drawn here, no library) ──
  BS.lineChart = function (points, opts) {
    opts = opts || {};
    var w = 460, h = opts.h || 170, padL = opts.axis ? 34 : 4, padB = opts.axis ? 22 : 4, padT = 8;
    if (!points.length) return '<div class="empty">No figures to draw yet.</div>';
    var ys = points.map(function (p) { return p[1]; }), lo = Math.min.apply(null, ys), hi = Math.max.apply(null, ys);
    if (hi === lo) { hi += 1; lo -= 1; }
    var span = hi - lo; lo -= span * 0.12; hi += span * 0.08;
    var X = function (i) { return padL + (points.length === 1 ? 0 : i * (w - padL - 6) / (points.length - 1)); };
    var Y = function (v) { return padT + (hi - v) * (h - padT - padB) / (hi - lo); };
    var line = points.map(function (p, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(p[1]).toFixed(1); }).join(' ');
    var area = line + ' L' + X(points.length - 1).toFixed(1) + ' ' + (h - padB) + ' L' + X(0).toFixed(1) + ' ' + (h - padB) + ' Z';
    var out = '<svg class="chart" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' + esc(opts.label || 'Chart') + '">' +
      '<defs><linearGradient id="g' + (opts.id || '') + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffcc00" stop-opacity=".5"/><stop offset="1" stop-color="#ffcc00" stop-opacity=".06"/></linearGradient></defs>';
    if (opts.axis) {
      out += '<path d="M' + padL + ' ' + padT + 'V' + (h - padB) + 'H' + (w - 4) + '" stroke="#c3d0db" fill="none" stroke-width="1"/>';
      var step = Math.max(1, Math.ceil(points.length / 5));
      points.forEach(function (p, i) { if (i % step === 0 || i === points.length - 1) out += '<text x="' + X(i).toFixed(1) + '" y="' + (h - 6) + '" fill="#c3d0db" font-size="11" text-anchor="middle">' + esc(opts.tick ? opts.tick(p[0]) : p[0]) + '</text>'; });
      out += '<text x="2" y="' + (Y(ys[ys.length - 1]) + 4).toFixed(1) + '" fill="#c3d0db" font-size="10">' + esc(opts.fmt ? opts.fmt(ys[ys.length - 1]) : ys[ys.length - 1]) + '</text>';
    }
    out += '<path d="' + area + '" fill="url(#g' + (opts.id || '') + ')"/><path d="' + line + '" fill="none" stroke="#ffcc00" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>';
    if (opts.dots) points.forEach(function (p, i) { out += '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(p[1]).toFixed(1) + '" r="4" fill="#ffcc00"/>'; });
    return out + '</svg>';
  };
  var DONUT = ['#ffcc00', '#4d8fd6', '#9cc7ee', '#b9c2ca', '#5fb3a1', '#e58a5b'];
  BS.donut = function (parts) {
    var total = parts.reduce(function (s, p) { return s + p[1]; }, 0);
    if (!total) return '<div class="empty small">No values published.</div>';
    var r = 38, c = 2 * Math.PI * r, off = 0;
    var rings = parts.map(function (p, i) {
      var len = c * p[1] / total, seg = '<circle cx="55" cy="55" r="' + r + '" fill="none" stroke="' + DONUT[i % DONUT.length] + '" stroke-width="22" stroke-dasharray="' + len.toFixed(2) + ' ' + (c - len).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 55 55)"/>';
      off += len; return seg;
    }).join('');
    var legend = parts.map(function (p, i) { return '<li><i style="background:' + DONUT[i % DONUT.length] + '"></i>' + esc(p[0]) + ' (' + Math.round(100 * p[1] / total) + '%)</li>'; }).join('');
    return '<div class="donut"><svg viewBox="0 0 110 110" role="img" aria-label="Share by trade">' + rings + '</svg><ul>' + legend + '</ul></div>';
  };
})();
