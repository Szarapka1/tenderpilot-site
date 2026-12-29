/* Bidly app: the one router and the frame around every screen.
   - A screen registers itself with BS.route('/path/:id', def). def: view(ctx) -> html (or null when it sent the visitor
     elsewhere), mount(el, ctx) after drawing, title, tab (which bottom tab is lit), needs (data files, see data.js),
     cls (body class r-<cls>), bare (no tabs: splash, sign-in, set-up), wide (wider content on a desktop),
     tabs(ctx) (a section bar drawn above the page), split (desktop list + detail panes, see paneFor), ask: false (no
     Ask Nudge strip: the Nudge tab has its own box).
   - The frame: header (logo to the splash, More), the example banner, the page, the docked Ask Nudge strip and the five
     tabs (a rail on a tablet or desktop). Colours come from css/tokens.css only. */
(function () {
  'use strict';
  var BS = window.BS, esc = BS.esc, U = BS.ui;
  /* The one build version (index.html data-version); also on every file address there, so a new build is fetched fresh. */
  BS.VERSION = document.documentElement.getAttribute('data-version') || '';
  var app, current, wentBack = false, scrolls = {}, keepOnce = false, lastPath = null, booted = false, depth = 0, settling = false, replacing = false;
  BS.routes = [];
  var CONSENT_FREE = /^\/(consent|privacy|terms|help|contact|sources|more|settings|welcome|signin|signup|stopalerts)$/;

  // ── routes ──
  BS.route = function (pattern, def) {
    var keys = [];
    var re = new RegExp('^' + pattern.replace(/:[a-z]+/g, function (k) { keys.push(k.slice(1)); return '([^/]+)'; }) + '$');
    BS.routes.push({ re: re, keys: keys, def: def });
  };
  BS.go = function (path) { location.hash = '#' + path; };
  BS.id = function (id) { return encodeURIComponent(id); };
  /* A pasted link can hold a bare % ("#/find?q=100%"): read as it is written, not an error that leaves the old screen up. */
  function dec(x) { try { return decodeURIComponent(x); } catch (e) { return x; } }
  function parse(hash) {
    var raw = (hash || location.hash || '#/').slice(1) || '/', q = {}, i = raw.indexOf('?');
    if (i >= 0) { raw.slice(i + 1).split('&').forEach(function (kv) { if (!kv) return; var p = kv.split('='); q[dec(p[0])] = dec((p[1] || '').replace(/\+/g, ' ')); }); raw = raw.slice(0, i); }
    return { path: raw, query: q };
  }
  function findRoute(path) {
    for (var i = 0; i < BS.routes.length; i++) {
      var m = BS.routes[i].re.exec(path);
      if (m) { var params = {}; BS.routes[i].keys.forEach(function (k, j) { params[k] = dec(m[j + 1]); }); return { def: BS.routes[i].def, params: params }; }
    }
    return null;
  }

  // ── the frame ──
  var TABS = [['home', '/', 'Home', 'home'], ['find', '/find', 'Find work', 'search'], ['bids', '/bids', 'My bids', 'clipboard'], ['nudge', '/nudge', 'Nudge', 'chat'], ['more', '/more', 'More', 'more']];
  function nav(active) {
    return '<nav class="nav5" aria-label="Main">' + TABS.map(function (t) { return '<a href="#' + t[1] + '"' + (t[0] === active ? ' aria-current="page"' : '') + '><span class="in">' + I(t[3]) + '<span>' + t[2] + '</span></span></a>'; }).join('') + '</nav>';
  }
  /* The logo opens the splash page (signed-in visitors land on the overview and reach the splash from here). */
  function header(def) {
    var tools = def.splash ? '<div class="tools">' + (U.signedIn() ? '<a class="toplink" href="#/" id="topover">My overview</a>' : '<a class="toplink" href="#/signin" id="topsignin">Sign in</a>') + '</div>'
      : def.bare ? '' : '<div class="tools"><a class="icon-btn" href="#/more" aria-label="Settings and more">' + I('user') + '</a></div>';
    return '<header class="top"><button type="button" class="skip" id="skip">Skip to content</button><a class="brand" href="#/welcome" aria-label="Bidly: about Bidly (welcome page)">' + LOGO + '<span>Bidly</span></a>' + tools + '</header>';
  }
  /* Batch M2: "Use real data" opens the real open tenders of the trades picked in the example (no profile is made for a
     visitor who has not chosen one: a new visitor is never dropped into someone else's trade and area). */
  function realLink() { var tr = BS.example.prefs().trades.filter(function (x) { return /^[a-z-]+$/.test(x); }); return '?example=0#/find?t=0&a=0' + (tr.length ? '&tr=' + tr.join(',') : ''); }   // trade slugs only: nothing to escape
  function exBanner() { return BS.ex ? '<div class="exbar" role="note">' + I('info', 'ico-s') + '<span><b>Example:</b> made-up tenders, nothing is saved. Awards and prices are real.</span><a class="link y" href="' + realLink() + '" id="userealdata">Use real data</a></div>' : ''; }
  var ASK = '<div class="askdock"><button type="button" class="askfab" id="askfab" aria-haspopup="dialog" aria-controls="asksheet">' + I('chat') + '<span>Ask Nudge</span></button></div>';

  // ── drawing a page ──
  function busy(on) { var b = document.getElementById('busy'); if (!b && on) { b = document.createElement('div'); b.id = 'busy'; b.setAttribute('role', 'status'); b.innerHTML = '<span>Loading\u2026</span>'; document.body.appendChild(b); } if (b) b.hidden = !on; }
  /* The screen for an address Bidly does not have (a mistyped link, an old bookmark). */
  var NOT_FOUND = { cls: 'page', tab: 'home', title: 'Page not found', view: function (ctx) {
    var shown = ctx.path === '/not-found' ? (ctx.query.p || '') : ctx.path;
    return '<div class="empty" id="notfound" role="alert"><h1 class="s-h1">We could not find that page</h1>' +
      '<p>' + (shown ? 'There is no page at <b>' + esc(shown.slice(0, 80)) + '</b>. ' : '') + 'The link may be old or mistyped.</p>' +
      '<div class="row2"><a class="btn y big" href="#/">Go to Home</a><a class="btn big" href="#/find">Find work</a></div></div>';
  } };
  BS.route('/not-found', NOT_FOUND);
  function render() {
    BS.readExample();
    var loc = parse(), hit = findRoute(loc.path);
    if (!hit) hit = { def: NOT_FOUND, params: {} };   // batch F: an address that is not a screen says so, instead of silently opening Home
    /* Batch E: a signed-in member who has not agreed to the current Terms and Privacy Notice (made the account with
       Google from Sign in, or before the tick-box existed) is asked once, before using the app. The legal pages, Help,
       Contact, More and Settings (sign out, delete the account) stay open without it. */
    if (BS.auth && BS.auth.needsConsent && BS.auth.needsConsent() && !CONSENT_FREE.test(loc.path)) {
      if (!BS.auth.hasPlace()) BS.auth.rememberPlace(location.hash || '#/');   // the first place they were going to wins
      location.replace('#/consent'); return;
    }
    var def = hit.def, token = current = {}, ctx = { params: hit.params, query: loc.query, path: loc.path };
    var split = def.split && BS.isWide() ? def.split : null;
    var slow = setTimeout(function () { busy(true); }, 180), back = wentBack, keep = keepOnce; wentBack = false; keepOnce = false;
    if (!keep && U.closeSheets) U.closeSheets();   // a new screen closes the Ask and sign-up sheets
    BS.billing.refresh();   // batch J: the member's plan, read at most once a minute (js/billing.js); a change draws the screen again
    BS.need(['meta', 'tenders'].concat(def.needs || [], split && split.needs || [])).then(function () {
      clearTimeout(slow); busy(false);
      if (token !== current) return;
      var body = def.view(ctx);
      if (body == null) { settle(); return; }
      var pane = split ? paneFor(split, ctx, body) : null;
      document.title = (def.title ? (typeof def.title === 'function' ? def.title(ctx) : def.title) + ' \u00b7 ' : '') + 'Bidly';
      document.body.className = 'r-' + (def.cls || 'page') + (def.bare ? ' bare' : ' has-nav') + (BS.ex ? ' ex' : '') + (split ? ' split-on' : '');
      if (!def.splash) { try { sessionStorage.setItem('bs:inapp', '1'); } catch (e) { /* private mode */ } }   // went into the app in this tab
      if (pane) body = '<div class="split"><section class="pane-list">' + body + '</section><section class="pane-detail r-' + (pane.def.cls || 'page') + '" aria-label="Details">' + pane.body + '</section></div>';
      app.innerHTML = header(def) + exBanner() + '<main id="main" class="' + (def.bare ? 'bare' : '') + (def.wide || split ? ' wide' : '') + (def.splash ? ' splash' : '') + '">' + (def.tabs ? def.tabs(ctx) : '') + body + '</main>' +
        (def.bare ? '' : (def.ask === false ? '' : ASK) + nav(def.tab));
      var main = app.querySelector('main');
      /* A new screen (not a redraw, a filter or a page of the same list) moves keyboard and screen-reader focus to its
         heading, so they hear that the page changed. The first screen after a load keeps the browser's own focus. */
      if (!keep && lastPath !== null && lastPath !== loc.path) { var h = main.querySelector('h1') || main; h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
      lastPath = loc.path;
      stamp();
      if (def.mount) def.mount(pane ? main.querySelector('.pane-list') : main, ctx);
      if (pane) {
        var pd = main.querySelector('.pane-detail');
        if (pane.def.mount && pane.ctx) pane.def.mount(pd, pane.ctx);
        if (pane.path) main.querySelectorAll('.pane-list a[href="#' + pane.path + '"]').forEach(function (a) { var c = a.closest('article, .trow, .inforow, li') || a; c.classList.add('is-sel'); });
      }
      // Going back returns to where the visitor was in the list; a new page starts at the top. Batch M2: the place is
      // never past the end of the page drawn now, and scrolling done while the page changed is not kept as its place.
      if (back && scrolls[location.hash] != null) window.scrollTo(0, BS.backScroll(scrolls[location.hash], document.documentElement.scrollHeight, window.innerHeight)); else if (!keep) window.scrollTo(0, 0);
      settle();
    }).catch(function (e) {
      clearTimeout(slow); busy(false); settle();
      var off = navigator.onLine === false;
      app.innerHTML = header({}) + '<main id="main"><div class="empty" role="alert" id="loaderr"><b>' + (off ? 'You are offline.' : 'Bidly could not load this page.') + '</b><br>' +
        esc(off ? 'Bidly needs an internet connection to load tenders. Connect, then try again.' : e.message + '. Check your connection, then try again.') +
        '<br><br><button class="btn y big" type="button" id="retry">Try again</button></div></main>';
      app.querySelector('#retry').addEventListener('click', function () { location.reload(); });
    });
  }
  /* Batch M: how many Bidly screens deep this history entry is in this tab (kept in history.state). The in-app Back link
     goes back only to a Bidly screen; on the first screen of the tab (straight from Google or another site)
     it follows its own link instead, so it never leaves Bidly for a page drawn before the member signed in. */
  function stamp() {
    var st = history.state && history.state.bidly;
    if (st) { depth = st; return; }
    if (replacing) { replacing = false; try { history.replaceState({ bidly: depth || 1 }, '', location.href); } catch (e) { /* not writable */ } return; }   // the same depth: it replaced this entry
    depth += 1;
    try { history.replaceState({ bidly: depth }, '', location.href); } catch (e) { /* history not writable: Back follows the link */ }
  }
  BS.canGoBack = function () { var st = history.state && history.state.bidly; return !!st && st > 1; };
  /* Batch M2: a tab inside one page (a buyer's or a company's Overview, Tenders, Awards, Costs) replaces this history
     entry instead of adding one, so Back leaves the page in one press (the phone check needed two from a buyer). */
  BS.replaceTo = function (hash) { replacing = true; location.replace(hash.charAt(0) === '#' ? hash : '#' + hash); };
  /* Where Back puts the page: the place it was left, never past the end of the page drawn now. */
  BS.backScroll = function (y, docH, viewH) { return Math.max(0, Math.min(+y || 0, (docH || 0) - (viewH || 0))); };
  function settle() { setTimeout(function () { settling = false; }, 0); }
  /* Draw the same screen again, keeping the scroll position (after a save, a filter or a status change). */
  BS.redraw = function () { var y = window.scrollY; keepOnce = true; render(); setTimeout(function () { window.scrollTo(0, y); }, 0); };
  BS.isWide = function () { return window.matchMedia ? window.matchMedia('(min-width: 1024px)').matches : window.innerWidth >= 1024; };

  // ── desktop split panes (Awards, Companies, Buyers, Intelligence) ──
  /* The right-hand pane: the item named in ?sel=, or the list's first item, drawn by its own route. */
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
    var pctx = { params: r.params, query: {}, path: path, pane: true };
    var b = r.def.view(pctx);
    return { def: r.def, ctx: pctx, path: path, body: (b == null ? empty : '<a class="pane-open link small" href="#' + path + '">' + I('ext', 'ico-s') + 'Open as a full page</a>' + b) };
  }
  /* On a desktop, a tap on an item in the left list opens it in the right pane instead of a new page. */
  function splitClick(e) {
    if (!document.body.classList.contains('split-on')) return;
    var list = e.target.closest('.pane-list'); if (!list) return;
    if (e.target.closest('button, input, select, label, [data-save-id]')) return;
    var a = e.target.closest('a[href^="#/"]'), path = a ? a.getAttribute('href').slice(1) : null;
    if (!a) { var g = e.target.closest('[data-go]'); if (g) path = g.getAttribute('data-go'); }
    if (!path) return;
    var loc = parse(), r = findRoute(loc.path), split = r && r.def.split;
    if (!split || !split.allow.some(function (re) { return re.test(path.split('?')[0]); })) return;
    e.preventDefault(); e.stopPropagation();
    var q = Object.assign({}, loc.query, { sel: path.split('?')[0] }), qs = Object.keys(q).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(q[k]); }).join('&');
    keepOnce = true; BS.go(loc.path + '?' + qs);
  }

  /* One listener for what every page shares: save a tender, Google sign-in, the Ask Nudge strip, a locked feature,
     Back, and a whole card that opens its link (data-go). */
  function shared(e) {
    var b = e.target.closest('[data-save-id]');
    if (b) {
      e.preventDefault();
      if (BS.ex) { BS.toast('Example: nothing is saved. Use real data to keep it.'); return; }
      if (!U.signedIn()) { U.lock('save'); return; }
      var on = BS.toggleSaved(b.getAttribute('data-save-id'));
      BS.toast(on ? 'Saved to My bids' : 'Removed from My bids'); BS.redraw(); return;
    }
    var gb = e.target.closest('[data-google]');
    if (gb) {
      e.preventDefault();
      if (gb.getAttribute('aria-busy') === 'true') return;   // already on its way to Google: a second tap would start it again
      BS.set('seen', true);
      if (!(BS.auth && BS.auth.google())) { BS.toast('Google sign-in is not available just now. Try again in a few minutes.'); return; }
      U.googleBusy(gb); return;
    }
    if (e.target.closest('#askfab')) { U.openAsk(); return; }
    if (e.target.closest('#skip')) { var m = document.querySelector('main h1') || document.querySelector('main'); if (m) { m.setAttribute('tabindex', '-1'); m.focus(); } return; }
    var lk = e.target.closest('button[data-lock]'); if (lk) { U.lock(lk.getAttribute('data-lock')); return; }
    if (e.target.closest('[data-back]') && BS.canGoBack()) { e.preventDefault(); history.back(); return; }
    var rp = e.target.closest('a[data-replace]');
    if (rp && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); BS.replaceTo(rp.getAttribute('href')); return; }
    var g = e.target.closest('[data-go]');
    if (g && !e.target.closest('a,button,input,select,label')) BS.go(g.getAttribute('data-go'));
  }

  /* Offline: a plain line stays at the top until the connection is back (what is on screen keeps working). */
  function offline() {
    var bar = document.getElementById('offbar'), off = navigator.onLine === false;
    if (off && !bar) { bar = document.createElement('div'); bar.id = 'offbar'; bar.setAttribute('role', 'status'); bar.textContent = 'You are offline. What is on screen still works; new pages and data need a connection.'; document.body.insertBefore(bar, document.body.firstChild); }
    if (bar) bar.hidden = !off;
  }

  /* A signed-out visitor lands on the splash page; once they go into the app in this tab, a reload of Home stays on Home. */
  function inApp() { try { return sessionStorage.getItem('bs:inapp') === '1'; } catch (e) { return false; } }
  BS.start = function () {
    app = document.getElementById('app');
    BS.readExample();
    document.addEventListener('click', splitClick, true);
    document.addEventListener('click', shared);
    var wasWide = BS.isWide();   // crossing the desktop width redraws, so the split panes appear or go
    window.addEventListener('resize', function () { var w = BS.isWide(); if (w !== wasWide) { wasWide = w; BS.redraw(); } });
    window.addEventListener('popstate', function () { wentBack = true; settling = true; });
    /* Batch M2: Bidly puts the page back itself (above); the browser's own restoring, done on the old page before the new
       one is drawn, could leave a list scrolled to a place that is not there (a blank screen on Back, phone check). */
    try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e) { /* old browser */ }
    window.addEventListener('offline', offline); window.addEventListener('online', offline); offline();
    window.addEventListener('scroll', function () { if (!settling) scrolls[location.hash] = window.scrollY; }, { passive: true });
    /* Batch M: nothing is drawn before the account is read (config.json, then the session): a tap in that first moment
       drew the screen signed out ("Sign up free" to a member). The first render below draws wherever the address is by then. */
    window.addEventListener('hashchange', function () { if (!booted || /^#\/?(access_token|error)/.test(location.hash)) return; settling = true; render(); });
    /* A page the browser restores from its back-forward cache shows what it showed when it was left (perhaps the sign-up
       page from before the member signed in with Google): it is drawn again for whoever is signed in now. */
    window.addEventListener('pageshow', function (e) { if (e.persisted && booted) render(); });
    var back = /access_token=/.test(location.hash || '');   // coming back from Google
    fetch('config.json?v=' + BS.VERSION).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(function () { return {}; }).then(function (c) {
      BS.config = c || {};
      if (BS.ai) BS.ai.configure(BS.config);
      return BS.auth ? BS.auth.boot() : null;
    }).then(function () {
      var h = location.hash || '';
      if (back && U.signedIn()) {
        if (!BS.hasProfile()) location.replace('#/start?s=1');            // new account: the 3 set-up steps first
        else location.replace(BS.auth.takePlace() || '#/');               // back to the same place
      } else if ((!h || h === '#/' || h === '#') && !BS.ex && !U.signedIn() && !inApp()) location.replace('#/welcome');   // signed out: the splash first
      booted = true;
      render();
      if (BS.note) { BS.toast(BS.note); BS.note = ''; }
    });
  };
  /* Every script is loaded by now (index.html loads them in order with defer, none async: batch G, so a phone fetches
     them all at once instead of one after another), so every screen has registered its route.
     There is no inline script in index.html: its Content-Security-Policy allows only files from this site. */
  document.addEventListener('DOMContentLoaded', BS.start);
})();
