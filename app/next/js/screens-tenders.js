/* Screens: welcome, join, confirm, set-up, dashboard, find tenders, filters, map, tender details, bid brief, ask, alerts, saved.
   Each is laid out as drawn. Real notices fill it; the pictures' own examples show only in the example view. */
(function () {
  'use strict';
  var BS = window.BS, esc = BS.esc, EX = window.EX;

  // ── filters shared by the list, the map and the filter page ──
  function filters() {
    var f = BS.get('filters', {}) || {};
    return { q: f.q || '', trades: f.trades || [], regions: f.regions || [], min: f.min || '', max: f.max || '', deadline: f.deadline || '', kind: f.kind || '', isNew: !!f.isNew, hasBrief: !!f.hasBrief, sort: f.sort || 'relevant' };
  }
  function setFilters(f) { BS.set('filters', f); }
  function apply(f) {
    var q = f.q.trim().toLowerCase(), p = BS.prefs();
    var rows = BS.data.tenders.filter(function (t) {
      if (!BS.isOpen(t)) return false;
      if (q && (t.title + ' ' + t.buyer + ' ' + t.description).toLowerCase().indexOf(q) < 0) return false;
      if (f.trades.length && !t.trades.some(function (x) { return f.trades.indexOf(x) >= 0; })) return false;
      if (f.regions.length && !f.regions.some(function (r) { return BS.inRegion(t, r); })) return false;
      if (f.min && (t.value == null || t.value < +f.min)) return false;
      if (f.max && (t.value == null || t.value > +f.max)) return false;
      if (f.deadline) { var d = BS.daysTo(t.deadline); if (d == null || d > +f.deadline) return false; }
      if (f.kind && t.buyer_kind !== f.kind) return false;
      if (f.isNew && !BS.isNew(t)) return false;
      if (f.hasBrief && !t.brief) return false;
      return true;
    });
    var far = '9999';
    var sorts = {
      relevant: function (a, b) { return (BS.matches(b, p) - BS.matches(a, p)) || (!!b.brief - !!a.brief) || (a.deadline || far).localeCompare(b.deadline || far); },
      closing: function (a, b) { return (a.deadline || far).localeCompare(b.deadline || far); },
      newest: function (a, b) { return b.published.localeCompare(a.published); },
      value: function (a, b) { return (b.value || 0) - (a.value || 0); }
    };
    return rows.sort(sorts[f.sort] || sorts.relevant);
  }
  BS.tenderFilters = filters;
  BS.applyTenderFilters = apply;
  var SIZES = [['0-50000', 'Up to £50k'], ['50000-250000', '£50k – £250k'], ['250000-1000000', '£250k – £1m'], ['1000000-', 'Over £1m']];
  var DEADS = [['7', 'Next 7 days'], ['14', 'Next 14 days'], ['30', 'Next 30 days'], ['60', 'Next 60 days']];
  function closesShort(t) { return t.deadline ? 'Closes ' + BS.date(t.deadline, true) : 'No date'; }
  function exTender() { return { id: 'example' }; }

  /* Tender card, as drawn: NEW tag, title, bookmark; buyer type; region; value | source notice | View bid brief. */
  function tenderCard(m) {
    return '<article class="card tcard"' + (m.go ? ' data-go="' + m.go + '"' : '') + '><div class="tc-top">' + (m.isNew ? '<span class="tag new">NEW</span>' : '') + '<h3 class="grow"><a class="plain" href="#' + m.go + '">' + esc(m.title) + '</a></h3>' +
      '<button class="mark' + (m.saved ? ' on' : '') + '" ' + (m.id ? 'data-save="' + esc(m.id) + '"' : 'data-example="Example data: open the real tenders to save one"') + ' aria-pressed="' + !!m.saved + '" aria-label="' + (m.saved ? 'Remove from saved' : 'Save this tender') + '">' + I('bookmark') + '</button></div>' +
      '<div class="tc-line">' + I('building') + '<span>Buyer type: ' + esc(m.type) + '</span></div><div class="tc-line">' + I('pin') + '<span>Region: ' + esc(m.region) + '</span></div>' + (m.extra || '') +
      '<div class="tc-foot"><div class="tc-val"><span>Contract value: <b>' + esc(m.value) + '</b></span><a class="srcl" href="' + esc(m.src) + '"' + (/^http/.test(m.src) ? ' target="_blank" rel="noopener"' : '') + '>' + I('info') + '<span>Source notice</span></a></div>' +
      '<a class="btn y s vb" href="#' + m.brief + '">View bid brief ' + I('chev') + '</a></div></article>';
  }
  function liveCard(t) {
    var href = '/tender/' + BS.id(t.id);
    return tenderCard({ id: t.id, go: href, title: t.title, isNew: BS.isNew(t), type: BS.buyerType(t.buyer_kind), region: BS.regionsLabel(t.regions), value: t.value ? BS.money(t.value) : 'See notice',
      src: t.url, brief: href + '/brief', saved: BS.isSaved(t.id), extra: '<div class="tc-line dim">' + I('clock') + '<span>' + esc(BS.left(t).text) + '</span></div>' });
  }

  // ── welcome ──
  function fcard(cls, icon, title, rows) {
    return '<a class="fcard ' + cls + '" href="#/tenders" data-seen><div class="fc-head"><span class="fc-ico">' + I(icon) + '</span><b>' + title + '</b><span class="tag grey">Illustrative preview</span></div>' +
      rows.map(function (r) { return '<div class="fc-row">' + I(r[0]) + '<span class="bars"><i></i><i></i></span>' + r[1] + I('chev', 'chev') + '</div>'; }).join('') + '</a>';
  }
  BS.route('/welcome', {
    title: 'Win the work, not the paperwork', bare: true, login: true, big: true, cls: 'welcome',
    view: function () {
      var feats = [['bell', 'Tender alerts', 'Matched to your trade, area and contract size', '/alerts'], ['trophy', 'Award intelligence', 'See who won past contracts and the award value', '/awards'],
        ['doclines', 'Bid briefs', 'Guide price ranges from comparable awards', '/tenders'], ['layers', 'Materials & labour', 'Track cost trends and pricing benchmarks', '/costs'], ['pin', 'Buyer insights', 'Explore past awards by buyer, trade and area', '/buyers']];
      return '<section class="hero">' + ART.hero() +
        '<h1 class="hero-h">Win the work, not<br>the paperwork.</h1>' + ART.swoosh(160) +
        '<p class="hero-p">Find public-sector construction<br>tenders for your trade, your area<br>and your business.</p>' +
        '<div class="hero-btns"><a class="btn y hb1" href="#/tenders" data-seen>Find tenders <span class="arr">→</span></a><a class="btn hb2" href="#/join">Get free alerts</a></div></section>' +
        '<div class="floats">' +
        fcard('c1', 'search', 'Matching tenders', [['building', '<span class="fchip y">Your trade</span>'], ['hat', '<span class="fchip y">Your area</span>']]) +
        fcard('c2', 'barchart', 'Past winners', [['trophy', '<span class="fchip">Award value</span>']]) +
        fcard('c3', 'layers', 'Materials &amp; labour costs', [['bricks', ART.mini()]]) + '</div>' +
        '<h2 class="cond-h feat-h">Know what to bid. Know what it’s worth.</h2>' +
        '<div class="feats">' + feats.map(function (f) { return '<a href="#' + f[3] + '" data-seen>' + I(f[0]) + '<i class="vbar"></i><span><b>' + f[1] + '</b><span class="sub">' + f[2] + '</span></span></a>'; }).join('') + '</div>' +
        '<section class="closing">' + ART.cornerL() + ART.cornerR() + '<h2 class="cond-h">Built for UK builders and<br>subcontractors.</h2>' + ART.swoosh(130) +
        '<p><a class="btn y cta" href="#/join">Get free alerts <span class="arr">→</span></a></p>' +
        '<p class="foot">Source-linked data · Prices are guides, not quotes</p></section>';
    },
    mount: function (el) { el.addEventListener('click', function (e) { if (e.target.closest('[data-seen]')) BS.set('seen', true); }); }
  });

  // ── join and confirm ──
  function emailOk(s) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s); }
  /* Sends the sign-up. With the account service set up, a sign-in link goes to the address (the same link
     makes the account the first time). With no service, it is written as an email from the visitor's own mail app. */
  function sendSignup(email) {
    var p = BS.prefs();
    var payload = { action: 'signup', email: email, consent: true, trades: p.trades, regions: p.areas, size: (p.min || p.max) ? (p.min || '0') + '-' + (p.max || '') : '', frequency: p.frequency, website: '', elapsed: 5000 };
    var url = (BS.config.signup_url || '').trim();
    if (BS.auth && BS.auth.ready()) return BS.auth.sendLink(email);
    if (!url) {
      var body = 'Please sign me up for Bidly alerts.\n\nEmail: ' + email + '\nTrades: ' + (p.trades.map(BS.tradeName).join(', ') || 'All') + '\nAreas: ' + (p.areas.join(', ') || 'All UK') + '\nHow often: ' + p.frequency;
      location.href = 'mailto:' + encodeURIComponent(BS.config.contact || '') + '?subject=' + encodeURIComponent('Bidly sign-up') + '&body=' + encodeURIComponent(body);
      return Promise.resolve({ ok: true, state: 'mail' });
    }
    return fetch(url, { method: 'POST', body: JSON.stringify(payload), redirect: 'follow', credentials: 'omit' }).then(function (r) { return r.json(); });
  }
  BS.sendSignup = sendSignup;
  BS.google = function () {
    BS.set('seen', true);
    if (!(BS.auth && BS.auth.google())) BS.toast('Google sign-in is not available just now. Use your email instead.');
  };
  BS.route('/join', {
    title: 'Join', bare: true, band: true, cls: 'join',
    view: function () {
      return '<section class="join">' + ART.join() + '<div class="join-body"><h1>Join Bidly</h1><span class="bar"></span><p class="join-sub">Get tenders that match your trade.</p>' +
        '<form id="join" novalidate><label class="sr" for="em">Email address</label>' +
        '<div class="search mailf">' + I('mail') + '<input class="field" id="em" type="email" autocomplete="email" inputmode="email" placeholder="Enter your email address" value="' + esc(BS.ex ? '' : BS.get('email', '')) + '"></div>' +
        '<p class="err" id="err" role="alert"></p>' +
        '<button class="btn y block cta" type="submit"><span class="grow">Get free alerts</span>' + I('arrow') + '</button></form>' +
        '<div class="or"><i></i><span>OR</span><i></i></div>' +
        '<button class="btn block gbtn" type="button" id="google">' + GOOGLE_G + '<span>Continue with Google</span></button>' +
        '<p class="center login">Already a member? <a class="link y-u" id="login" href="#/join">Log in</a></p>' +
        '<p class="center"><a class="link small muted" href="#/privacy">Privacy &amp; terms</a></p></div></section>';
    },
    mount: function (el) {
      var form = el.querySelector('#join'), err = el.querySelector('#err'), busy = false;
      el.querySelector('#google').addEventListener('click', BS.google);
      el.querySelector('#login').addEventListener('click', function (e) { e.preventDefault(); BS.set('seen', true); el.querySelector('#em').focus(); BS.toast('Enter your email and we\u2019ll send your sign-in link'); });
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (busy) return;
        var email = el.querySelector('#em').value.trim();
        if (!emailOk(email)) { err.textContent = 'Enter a valid email address (it needs an @ and a domain name).'; return; }
        busy = true; err.textContent = '';
        sendSignup(email).then(function (res) {
          busy = false;
          if (res && res.ok === false) { err.textContent = res.error || res.message || 'The sign-up could not be taken just now. Please try again.'; return; }
          BS.set('email', email); BS.set('seen', true); BS.set('signup', { at: BS.today(), state: (res && res.state) || 'sent' });
          BS.go('/confirm');
        }).catch(function () { busy = false; err.textContent = 'The sign-up could not be sent. Check your connection and try again.'; });
      });
    }
  });
  BS.route('/confirm', {
    title: 'Confirm your email', bare: true, band: true, cls: 'confirm',
    view: function () {
      var email = BS.get('email', '') || (BS.ex ? 'you@example.co.uk' : ''), s = BS.get('signup', {}) || {};
      if (!email) { BS.go('/join'); return null; }
      var byMail = s.state === 'mail' && !BS.ex;
      return '<section class="card confirm-card">' + ART.mailCheck() + '<h1>Confirm your email</h1><span class="bar mid"></span>' +
        '<p class="ins">' + (byMail ? 'Your email app has opened with your sign-up. Press send there to finish.' : 'Open the confirmation link in your inbox.') + '</p>' +
        '<p class="help">' + (byMail ? 'Nothing is sent until you press send.' : 'Check your junk or spam folder if you can’t see it.') + '</p>' +
        '<div class="emailbox">' + I('mail') + '<span class="clip">' + esc(email) + '</span></div>' +
        '<button class="btn y block big" id="again">' + I('refresh') + 'Resend confirmation</button>' +
        '<p class="center"><a class="link chg" href="#/join">Change email</a></p></section>';
    },
    mount: function (el) {
      el.querySelector('#again').addEventListener('click', function () {
        if (BS.ex) { BS.toast('Example data: nothing is sent'); return; }
        sendSignup(BS.get('email', '')).then(function (res) { BS.toast(res && res.ok === false ? (res.error || 'Could not resend just now') : 'Sent again'); }).catch(function () { BS.toast('Could not resend just now'); });
      });
    }
  });

  // ── first-time set-up: one screen, two answers ──
  BS.route('/start', {
    title: 'Set up', bare: true, cls: 'start',
    view: function () {
      var p = BS.prefs();
      return '<section class="start"><h1>What work do you do?</h1><span class="bar"></span><p class="lede">Pick up to 3. We\u2019ll show the tenders that fit.</p>' +
        '<div class="pick" id="trades">' + BS.data.meta.trades.map(function (t) { var on = p.trades.indexOf(t[0]) >= 0; return '<button type="button" data-t="' + t[0] + '" aria-pressed="' + on + '">' + esc(BS.shortTrade(t[0])) + '</button>'; }).join('') + '</div>' +
        '<h2 style="margin-top:18px">Where do you work?</h2><div class="search" style="margin-top:8px">' + I('pin') + '<select class="field" id="area">' + BS.regionOptions(p.areas[0], 'Anywhere in the UK', true) + '</select></div>' +
        '<button class="btn y big block" id="go" style="margin-top:18px">Show my tenders ' + I('arrow') + '</button>' +
        '<p class="center"><a class="link" href="#/" id="skip">Skip for now</a></p><p class="center small muted">You can change this any time under Alerts.</p></section>';
    },
    mount: function (el) {
      var picked = BS.prefs().trades.slice();
      el.querySelector('#trades').addEventListener('click', function (e) {
        var b = e.target.closest('[data-t]'); if (!b) return;
        var t = b.getAttribute('data-t'), i = picked.indexOf(t);
        if (i >= 0) picked.splice(i, 1); else if (picked.length >= 3) { BS.toast('Up to 3. Tap one to remove it.'); return; } else picked.push(t);
        b.setAttribute('aria-pressed', picked.indexOf(t) >= 0);
      });
      function done(save) {
        BS.set('seen', true); BS.set('setup', true);
        if (save) { var p = BS.prefs(); p.trades = picked; p.areas = el.querySelector('#area').value ? [el.querySelector('#area').value] : []; BS.savePrefs(p); }
      }
      el.querySelector('#go').addEventListener('click', function () { done(true); BS.go('/'); });
      el.querySelector('#skip').addEventListener('click', function () { done(false); });
    }
  });

  // ── dashboard ──
  function dashRow(href, icon, t, s, m, c, cls) {
    return '<a class="trow" href="' + href + '">' + I(icon) + '<span class="grow"><b class="clip">' + esc(t) + '</b><span class="s1 clip">' + esc(s) + '</span><span class="s2 clip">' + esc(m) + '</span></span><span class="closes' + (cls ? ' ' + cls : '') + '">' + esc(c) + '</span>' + I('chev', 'chev') + '</a>';
  }
  BS.route('/', {
    title: 'Your work dashboard', tab: 'home', nav: 'plain', tools: [], needs: ['awards', 'series', 'materials'], cls: 'dash',
    view: function () {
      BS.set('seen', true);
      var X = EX.dashboard, out, rows, stats, award, watch;
      var head = BS.head('Your work dashboard', BS.dataTag({ cls: 'sm' })) + '<p class="lede">Find and track relevant scaffold and access opportunities in the UK.</p>';
      if (BS.ex) {
        out = head + '<div class="grid-2 dsel"><label class="fsel"><span>Trade</span><select data-exsel aria-label="Trade"><option>' + X.trade + '</option></select></label><label class="fsel"><span>Region</span><select data-exsel aria-label="Region"><option>' + X.region + '</option></select></label></div>';
        stats = X.stats;
        rows = X.rows.map(function (r) { return dashRow('#/tender/example', r.i, r.t, r.s, r.m, r.c); }).join('');
        award = '<a class="trow one" href="#/award/example">' + I('frame', 'ico') + '<span class="grow"><b class="clip">' + X.award.t + '</b><span class="s2 clip">' + X.award.s + '</span></span>' + I('chev', 'chev') + '</a>';
        watch = '<a class="trow one" href="#/costs">' + I('tube', 'ico y') + '<span class="grow"><b class="clip">' + X.watch.t + '</b><span class="s2 clip">' + X.watch.s + '</span></span><span class="trend up">' + I('up', 'ico-xs') + 'Up<small>vs. last update</small></span>' + I('chev', 'chev') + '</a>';
        return out + statTiles(stats) + '<h2 class="sec">Latest tender opportunities</h2><div class="stack tight">' + rows + '</div>' +
          '<a class="vall" href="#/tenders"><span>View all tenders</span>' + I('chev', 'chev') + '</a>' +
          '<div class="sechead"><h2>Recent comparable awards</h2><span class="tag outline xs">Source notice</span></div>' + award +
          '<div class="sechead"><h2>Materials watch</h2><span class="tag outline xs">Source notice</span></div>' + watch + alertsBtn();
      }
      var p = BS.prefs(), trade = p.trades[0] || '', area = p.areas[0] || '';
      var mine = BS.data.tenders.filter(function (t) { return BS.isOpen(t) && (!trade || t.trades.indexOf(trade) >= 0) && BS.inRegion(t, area); });
      var fresh = mine.filter(BS.isNew), soon = mine.filter(function (t) { var d = BS.daysTo(t.deadline); return d != null && d <= 14; });
      var savedN = Object.keys(BS.saved()).filter(BS.isSaved).length;
      /* Soonest first, but a tender closing within 3 days is too late to start on, so it goes after the rest. */
      var late = function (t) { var d = BS.daysTo(t.deadline); return d != null && d < 3 ? 1 : 0; };
      var latest = mine.slice().sort(function (a, b) { return late(a) - late(b) || (a.deadline || '9999').localeCompare(b.deadline || '9999'); }).slice(0, 3);
      var aw = BS.data.awards.filter(function (a) { return a.value && a.counted && (!trade || a.trades.indexOf(trade) >= 0) && BS.inRegion(a, area); })[0];
      var w = BS.get('watch', null), ser = (w && w[0] && BS.seriesById(w[0])) || BS.timberSeries() || BS.costSeries()[0];
      out = head + (!trade && !area && !BS.get('setup', false) ? '<a class="inforow hl" href="#/start" style="margin:0 0 10px">' + I('wrench', 'ico y') + '<span class="grow"><b>Tell us your trade and area</b><span class="sub">10 seconds. Then this page shows only work that fits you.</span></span>' + I('chev', 'chev') + '</a>' : '') +
        '<div class="grid-2 dsel"><label class="fsel' + (trade ? ' set' : '') + '"><span>Trade</span><select id="h-trade" aria-label="Trade">' + BS.tradeOptions(trade, 'All trades') + '</select></label>' +
        '<label class="fsel' + (area ? ' set' : '') + '"><span>Region</span><select id="h-area" aria-label="Region">' + BS.options([['England', 'England (UK)']].concat(BS.data.meta.regions.map(function (r) { return [r, r + ' (UK)']; })), area, 'All of the UK') + '</select></label></div>' +
        statTiles([fresh.length, soon.length, savedN]) + '<h2 class="sec">Latest tender opportunities</h2>';
      out += latest.length ? '<div class="stack tight">' + latest.map(function (t) {
        var l = BS.left(t);
        return dashRow('#/tender/' + BS.id(t.id), t.buyer_kind === 'NHS' ? 'hospital' : 'building', t.title, t.buyer, t.regions.join(', ') + ' | ' + (t.value ? 'Est. value: ' + BS.money(t.value) : 'Value: see notice'), closesShort(t));
      }).join('') + '</div>' : '<div class="empty small">No open tenders for this trade and region today. Try a wider region.</div>';
      out += '<a class="vall" href="#/tenders"><span>View all tenders</span>' + I('chev', 'chev') + '</a>';
      out += '<div class="sechead"><h2>Recent comparable awards</h2>' + (aw ? '<a class="tag outline xs" href="' + esc(aw.url) + '" target="_blank" rel="noopener">Source notice</a>' : '') + '</div>';
      out += aw ? '<a class="trow one" href="#/award/' + BS.id(aw.id) + '">' + I('frame', 'ico') + '<span class="grow"><b class="clip">' + esc(aw.title) + '</b><span class="s2 clip">' + esc(aw.regions.join(', ')) + ' | Award: ' + BS.money(aw.value) + '</span></span>' + I('chev', 'chev') + '</a>'
        : '<div class="empty small">No award with a published value for this trade and region yet.</div>';
      if (ser) {
        var pts = ser.points, last = pts[pts.length - 1], prev = pts[pts.length - 2] || last, up = last[1] > prev[1], flat = last[1] === prev[1];
        out += '<div class="sechead"><h2>Materials watch</h2><a class="tag outline xs" href="' + esc(ser.url || '#/sources') + '" target="_blank" rel="noopener">Source notice</a></div>' +
          '<a class="trow one" href="#/costs?s=' + BS.id(ser.id) + '">' + I('tube', 'ico y') + '<span class="grow"><b class="clip">' + esc(BS.seriesName(ser)) + '</b><span class="s2 clip">Index ' + last[1] + ', ' + BS.date(last[0]) + ' (' + esc(ser.base || '') + ')' + (last[2] ? ', provisional' : '') + '</span></span>' +
          '<span class="trend ' + (flat ? '' : up ? 'up' : 'dn') + '">' + (flat ? 'No change' : I(up ? 'up' : 'dn', 'ico-xs') + (up ? 'Up' : 'Down')) + '<small>vs. last update</small></span>' + I('chev', 'chev') + '</a>';
      }
      return out + alertsBtn();
    },
    mount: function (el) {
      if (BS.ex) return;
      function keep() {
        var p = BS.prefs(), t = el.querySelector('#h-trade').value, a = el.querySelector('#h-area').value;
        p.trades = t ? [t].concat(p.trades.filter(function (x) { return x !== t; })).slice(0, 3) : [];
        p.areas = a ? [a] : [];
        BS.savePrefs(p); BS.redraw(true);
      }
      el.querySelector('#h-trade').addEventListener('change', keep);
      el.querySelector('#h-area').addEventListener('change', keep);
    }
  });
  function statTiles(n) {
    return '<div class="stats3"><a class="stat hl" href="#/tenders?new=1">' + I('clipboard', 'ico y') + '<span><span class="l">New tenders</span><b>' + n[0] + '</b></span></a>' +
      '<a class="stat" href="#/tenders?closing=1">' + I('clock') + '<span><span class="l">Closing soon</span><b>' + n[1] + '</b></span></a>' +
      '<a class="stat" href="#/saved">' + I('bookmark') + '<span><span class="l">Saved</span><b>' + n[2] + '</b></span></a></div>';
  }
  function alertsBtn() { return '<a class="btn y block upd" href="#/alerts">' + I('bell') + '<span class="grow">Update my alerts</span>' + I('chev') + '</a>'; }

  // ── find tenders ──
  var tenderSeg = function (cur) { return function () { return '<div class="tseg">' + BS.seg([['/tenders', 'Find tenders'], ['/tenders/map', 'Tender map']], cur, 'two') + '</div>'; }; };
  BS.route('/tenders', {
    title: 'Find tenders', tab: 'tenders', nav: 'pill', tools: ['bell', 'user'], tabs: tenderSeg('/tenders'), cls: 'find',
    view: function (ctx) {
      var f = filters();
      if (ctx.query['new']) { f.isNew = true; setFilters(f); BS.go('/tenders'); return null; }
      if (ctx.query.closing) { f.deadline = '14'; f.sort = 'closing'; setFilters(f); BS.go('/tenders'); return null; }
      var ex = BS.ex, rows = ex ? [] : apply(f), pg = BS.page(rows, ctx, 20);
      var size = (f.min || f.max) ? (f.min || '0') + '-' + (f.max || '') : '', sizes = SIZES.slice();
      if (size && !SIZES.some(function (s) { return s[0] === size; })) sizes.push([size, (f.min ? BS.moneyShort(f.min) : '£0') + ' – ' + (f.max ? BS.moneyShort(f.max) : 'any')]);
      var extra = Math.max(0, f.trades.length - 1) + Math.max(0, f.regions.length - 1) + (f.kind ? 1 : 0);
      var out = BS.head('Find tenders', BS.dataTag({ i: true })) + '<p class="lede">Search UK tenders for construction and trade works.</p>' +
        '<form id="sf" class="srow" role="search"><div class="search grow">' + I('search') + '<input class="field" id="q" type="search" enterkeyhint="search" placeholder="Search tenders (e.g. roof, fit-out, repairs)" value="' + esc(ex ? '' : f.q) + '" aria-label="Search tenders"></div><button class="btn y" type="submit">Search</button></form>' +
        '<div class="grid-3 fgrid">' +
        '<select class="field slim' + (!ex && f.trades.length ? ' set' : '') + '" id="f-trade" aria-label="Trade">' + (ex ? '<option>Trade</option>' : BS.tradeOptions(f.trades[0], 'Trade')) + '</select>' +
        '<select class="field slim' + (!ex && f.regions.length ? ' set' : '') + '" id="f-area" aria-label="Area">' + (ex ? '<option>Area</option>' : BS.regionOptions(f.regions[0], 'Area', true)) + '</select>' +
        '<select class="field slim' + (!ex && size ? ' set' : '') + '" id="f-size" aria-label="Contract size">' + (ex ? '<option>Contract size</option>' : BS.options(sizes, size, 'Contract size')) + '</select>' +
        '<select class="field slim' + (!ex && f.deadline ? ' set' : '') + '" id="f-dead" aria-label="Deadline">' + (ex ? '<option>Deadline</option>' : BS.options(DEADS, f.deadline, 'Deadline')) + '</select>' +
        '<label class="check boxf"><span>New</span><input type="checkbox" id="f-new"' + (!ex && f.isNew ? ' checked' : '') + '></label>' +
        '<label class="check boxf"><span>Has brief</span><input type="checkbox" id="f-brief"' + (!ex && f.hasBrief ? ' checked' : '') + '></label></div>' +
        '<div class="row sortrow"><select class="field slim" id="f-sort" aria-label="Sort">' + BS.options([['relevant', 'Sort: Most relevant'], ['closing', 'Sort: Closing soonest'], ['newest', 'Sort: Newest'], ['value', 'Sort: Highest value']], ex ? 'relevant' : f.sort) + '</select>' +
        '<a class="mapv" href="#/tenders/map">' + I('map') + '<span>Map view</span><span class="switch sm"><input type="checkbox" tabindex="-1" aria-hidden="true"><i></i></span></a></div>';
      if (ex) return out + '<div class="row cnt"><span>3 example tenders</span></div>' + EX.tenders.map(function (t) {
        return tenderCard({ go: '/tender/example', title: t.title, isNew: t.isNew, type: t.type, region: t.region, value: 'See notice', src: '#/sources', brief: '/tender/example/brief' });
      }).join('');
      return out + '<div class="row cnt"><span>' + rows.length + ' open tender' + (rows.length === 1 ? '' : 's') + '</span>' + ((f.q || f.trades.length || f.regions.length || size || f.deadline || f.isNew || f.hasBrief || f.kind) ? '<button class="link small" id="clear">Clear</button>' : '') +
        '<a class="link small right" href="#/tenders/filters">' + I('filter', 'ico-xs') + 'All filters' + (extra ? ' (' + extra + ')' : '') + '</a></div>' +
        (rows.length ? pg.rows.map(liveCard).join('') + BS.pager(pg, '/tenders')
          : '<div class="empty"><b>No open tenders match.</b><br>Try a wider area or fewer filters.<br><br><button class="btn y" id="clear2">Clear all filters</button></div>');
    },
    mount: function (el, ctx) {
      var $ = function (s) { return el.querySelector(s); };
      if (BS.ex) { el.addEventListener('change', function () { BS.toast('Example data: the filters work on the real tenders'); }); $('#sf').addEventListener('submit', function (e) { e.preventDefault(); }); return; }
      function keep() {
        var f = filters();
        f.q = $('#q').value;
        f.trades = $('#f-trade').value ? [$('#f-trade').value].concat(f.trades.slice(1).filter(function (x) { return x !== $('#f-trade').value; })) : [];
        f.regions = $('#f-area').value ? [$('#f-area').value].concat(f.regions.slice(1).filter(function (x) { return x !== $('#f-area').value; })) : [];
        var s = $('#f-size').value.split('-'); f.min = $('#f-size').value ? (s[0] === '0' ? '' : s[0]) : ''; f.max = $('#f-size').value ? (s[1] || '') : '';
        f.deadline = $('#f-dead').value; f.isNew = $('#f-new').checked; f.hasBrief = $('#f-brief').checked; f.sort = $('#f-sort').value;
        setFilters(f); BS.refilter('/tenders');
      }
      ['#f-trade', '#f-area', '#f-size', '#f-dead', '#f-new', '#f-brief', '#f-sort'].forEach(function (s) { $(s).addEventListener('change', keep); });
      $('#sf').addEventListener('submit', function (e) { e.preventDefault(); keep(); });
      [$('#clear'), $('#clear2')].forEach(function (b) { if (b) b.addEventListener('click', function () { setFilters({}); BS.refilter('/tenders'); }); });
      if (ctx.query.focus) $('#q').focus();
    }
  });

  // ── tender filters (the full page) ──
  BS.route('/tenders/filters', {
    title: 'Tender filters', tab: 'tenders', nav: 'under', tools: ['bell', 'user'], cls: 'filters',
    view: function () {
      var f = filters(), ex = BS.ex, X = EX.filters;
      function chips(list, name, label) { return list.map(function (v) { return '<span class="chip outline">' + esc(label(v)) + '<button type="button" ' + (ex ? 'data-example' : 'data-drop="' + name + '" data-v="' + esc(v) + '"') + ' aria-label="Remove ' + esc(label(v)) + '">' + I('x') + '</button></span>'; }).join(''); }
      var trades = ex ? chips(X.trades, 't', String) : chips(f.trades, 'trades', BS.tradeName), regions = ex ? chips(X.regions, 'r', String) : chips(f.regions, 'regions', String);
      return BS.back('/tenders', 'Tenders', BS.dataTag()) + BS.head('Tender filters', '', { caps: true }) + '<p class="lede">Refine the tender list to find relevant opportunities.</p>' +
        '<form id="ff" class="card fcardx">' +
        '<div class="fgroup"><div class="row"><h3 class="grow">Trades</h3><span class="small muted">Select one or more</span></div><div class="multi">' + (trades || '<span class="ph">Any trade</span>') + I('down', 'chevr') +
        (ex ? '' : '<select class="addsel" data-add="trades" aria-label="Add a trade">' + BS.tradeOptions('', 'Add a trade') + '</select>') + '</div></div>' +
        '<div class="fgroup"><div class="row"><h3 class="grow">Regions</h3><span class="small muted">Select one or more</span></div><div class="multi">' + (regions || '<span class="ph">Any region</span>') + I('down', 'chevr') +
        (ex ? '' : '<select class="addsel" data-add="regions" aria-label="Add a region">' + BS.regionOptions('', 'Add a region', true) + '</select>') + '</div></div>' +
        '<div class="fgroup"><h3>Contract size (GBP)</h3><div class="grid-2"><label class="mbox"><span>Min (e.g. £50,000)</span><input id="min" inputmode="numeric" value="' + esc(ex ? X.min : f.min ? BS.money(f.min) : '') + '" placeholder="Any"></label>' +
        '<label class="mbox"><span>Max (e.g. £500,000)</span><input id="max" inputmode="numeric" value="' + esc(ex ? X.max : f.max ? BS.money(f.max) : '') + '" placeholder="Any"></label></div></div>' +
        '<div class="fgroup"><h3>Deadline</h3><div class="search">' + I('cal') + '<select class="field" id="dead">' + BS.options([['', 'Any time']].concat(DEADS), ex ? '' : f.deadline) + '</select></div></div>' +
        (ex ? '' : '<div class="fgroup"><h3>Buyer type</h3><select class="field" id="kind">' + BS.options([['Councils', 'Local authority'], ['NHS', 'NHS'], ['Education', 'Education'], ['Housing', 'Housing provider'], ['Other', 'Other public sector']], f.kind, 'Any buyer') + '</select></div>') +
        '<label class="tgl">' + I('star') + '<span class="grow"><b>New</b><span class="sub">Show only newly added tenders.</span></span>' + BS.toggle('new', ex || f.isNew, '', 'lg').replace('class="switch"', 'class="switch lg"') + '</label>' +
        '<label class="tgl">' + I('doc') + '<span class="grow"><b>Has bid brief</b><span class="sub">Show only tenders with a bid brief (e.g. scope or requirements summary).</span></span>' + BS.toggle('brief', ex || f.hasBrief).replace('class="switch"', 'class="switch lg"') + '</label>' +
        '<div class="row fbtns"><button class="btn" type="button" id="clear">Clear all</button><button class="btn y grow" type="submit">Show matching tenders</button></div></form>';
    },
    mount: function (el) {
      var $ = function (s) { return el.querySelector(s); }, num = function (s) { var n = String(s).replace(/[^\d.]/g, ''); return n ? String(Math.round(+n)) : ''; };
      if (BS.ex) { $('#ff').addEventListener('submit', function (e) { e.preventDefault(); BS.go('/tenders'); }); $('#clear').addEventListener('click', function () { BS.toast('Example data: filters work on the real tenders'); }); return; }
      function read() { var f = filters(); f.min = num($('#min').value); f.max = num($('#max').value); f.deadline = $('#dead').value; f.kind = $('#kind').value; f.isNew = $('#new').checked; f.hasBrief = $('#brief').checked; return f; }
      el.addEventListener('change', function (e) {
        var add = e.target.getAttribute('data-add');
        if (!add || !e.target.value) return;
        var f = read(); if (f[add].indexOf(e.target.value) < 0) f[add].push(e.target.value);
        setFilters(f); BS.redraw(true);
      });
      el.addEventListener('click', function (e) {
        var d = e.target.closest('[data-drop]');
        if (d) { e.preventDefault(); var f = read(), k = d.getAttribute('data-drop'); f[k] = f[k].filter(function (v) { return v !== d.getAttribute('data-v'); }); setFilters(f); BS.redraw(true); }
      });
      $('#clear').addEventListener('click', function () { setFilters({}); BS.redraw(); });
      $('#ff').addEventListener('submit', function (e) { e.preventDefault(); setFilters(read()); BS.go('/tenders'); });
    }
  });

  // ── tender map: one flat silhouette of the UK from the official region outlines, a yellow pin per region ──
  var SHORT = { 'Yorkshire and the Humber': 'Yorkshire', 'East of England': 'East', 'Northern Ireland': 'N. Ireland', 'East Midlands': 'E. Midlands' };
  /* Pin tip [x, y] in map units, and where its two-line label sits: [dx, dy, anchor], so neighbours never collide. */
  var POS = { 'Scotland': [176, 300, 0, 20, 'middle'], 'Northern Ireland': [72, 425, 0, 20, 'middle'], 'North East': [262, 392, 14, -6, 'start'], 'North West': [222, 468, -14, -6, 'end'],
    'Yorkshire and the Humber': [292, 462, 14, -4, 'start'], 'East Midlands': [305, 526, 0, 20, 'middle'], 'West Midlands': [240, 568, 0, 20, 'middle'], 'Wales': [178, 548, -14, -6, 'end'],
    'East of England': [362, 560, 0, 20, 'middle'], 'London': [330, 630, 0, 20, 'middle'], 'South East': [275, 672, 0, 20, 'middle'], 'South West': [192, 672, -14, -4, 'end'] };
  function drawMap(pins, region, viewOnly) {
    var g = BS.data.regions;
    var out = '<svg class="ukmap" viewBox="0 92 412 652" role="group" aria-label="Map of the UK by region"><g class="land">' + g.regions.map(function (r) { return '<path d="' + r.d + '"/>'; }).join('') + '</g>';
    out += g.regions.map(function (r) {
      var pin = pins[r.name], P = POS[r.name]; if (!pin || !P) return '';
      var x = P[0], y = P[1], lx = x + P[2], ly = y + P[3], on = r.name === region;
      var body = '<g transform="translate(' + x + ' ' + y + ')"><path class="pinb" d="M0 0c-9-11-13-17-13-23a13 13 0 0 1 26 0c0 6-4 12-13 23z"/><circle class="pind" cx="0" cy="-23" r="5"/></g>' +
        '<text class="lbl" x="' + lx + '" y="' + ly + '" text-anchor="' + P[4] + '">' + esc(SHORT[r.name] || r.name) + '</text>' +
        '<text class="lbl2" x="' + lx + '" y="' + (ly + 17) + '" text-anchor="' + P[4] + '">' + esc(pin) + '</text>';
      return viewOnly ? '<g class="pin' + (on ? ' on' : '') + '">' + body + '</g>' : '<a class="pin' + (on ? ' on' : '') + '" href="#/tenders/map?r=' + encodeURIComponent(r.name) + '" aria-label="' + esc(r.name) + ': ' + esc(pin) + '">' + body + '</a>';
    }).join('');
    return out + '</svg>';
  }
  BS.route('/tenders/map', {
    title: 'Tender map', tab: 'tenders', nav: 'pill', tools: ['bell', 'user'], tabs: tenderSeg('/tenders/map'), needs: ['regions'], cls: 'tmap',
    view: function (ctx) {
      var ex = BS.ex, f = filters(), rows = ex ? [] : apply(f), pins = {}, region, here;
      var head = BS.head('Tender map', BS.dataTag({ i: true })) + '<p class="lede">Explore UK tenders by region and trade.</p>' +
        '<form id="ms" class="srow" role="search"><div class="search grow">' + I('pin') + '<input class="field" id="mq" type="search" placeholder="Search area (e.g. Yorkshire, Wales)" aria-label="Search area"></div><button class="btn y" type="submit">Search</button></form>' +
        '<div class="row mtool"><select class="field slim" id="m-trade" aria-label="Trade">' + (ex ? '<option>Trade</option>' : BS.tradeOptions(f.trades[0], 'Trade')) + '</select><a class="btn thin s right" href="#/tenders">' + I('list') + 'List view</a></div>';
      var note = '<div class="mapnote">' + I('info') + '<span><b>Illustrative pins</b>' + (ex ? 'Pins show example tender locations by region only (not exact sites).' : 'Pins show open tenders by region only (not exact sites).') + '</span></div>';
      if (ex) {
        EX.mapPins.forEach(function (p) { pins[p[0]] = '(illustrative)'; });
        return head + '<div class="mapbox">' + drawMap(pins, '', true) + note + '</div>' +
          '<section class="sheet"><i class="handle"></i><div class="row shead"><b class="grow">Selected region: North West (England)</b><span class="tiny muted">2 example tenders</span></div>' +
          EX.mapSheet.map(function (t) { return '<a class="sitem" href="#/tender/example">' + (t.isNew ? '<span class="tag new">NEW</span>' : '') + '<span class="grow"><b class="clip">' + t.t + '</b><span class="sub clip">' + t.s + '</span></span><b class="see">See notice ' + I('chev', 'ico-s') + '</b></a>'; }).join('') + '</section>';
      }
      var count = function (r) { return rows.filter(function (t) { return t.regions.indexOf(r) >= 0; }).length; };
      BS.data.meta.regions.forEach(function (r) { pins[r] = '(' + count(r) + ' open)'; });
      region = ctx.query.r || (f.regions[0] && f.regions[0] !== 'England' ? f.regions[0] : '') || BS.data.meta.regions.slice().sort(function (a, b) { return count(b) - count(a); })[0];
      here = rows.filter(function (t) { return t.regions.indexOf(region) >= 0; });
      var wide = rows.filter(function (t) { return t.regions.indexOf('UK-wide') >= 0; }).length;
      return head + '<div class="mapbox">' + drawMap(pins, region) + note + '</div>' +
        '<p class="tiny dim" style="margin:6px 0 0">' + esc(BS.data.regions.credit) + (wide ? ' ' + wide + ' more open tender' + (wide === 1 ? ' covers' : 's cover') + ' the whole UK.' : '') + '</p>' +
        '<section class="sheet" id="sheet"><i class="handle"></i><div class="row shead"><b class="grow">Selected region: ' + esc(BS.regionLabel(region)) + '</b><span class="tiny muted">' + here.length + ' tender' + (here.length === 1 ? '' : 's') + '</span></div>' +
        (here.length ? here.slice(0, 12).map(function (t) {
          return '<a class="sitem" href="#/tender/' + BS.id(t.id) + '">' + (BS.isNew(t) ? '<span class="tag new">NEW</span>' : '') + '<span class="grow"><b class="clip">' + esc(t.title) + '</b><span class="sub clip">' + esc(BS.buyerType(t.buyer_kind)) + ' • ' + esc(region) + ' • ' + esc(closesShort(t)) + '</span></span><b class="see">See notice ' + I('chev', 'ico-s') + '</b></a>';
        }).join('') + (here.length > 12 ? '<p class="tiny muted" style="margin:8px 0 0">Showing 12 of ' + here.length + '. <a class="link" href="#/tenders">Open the list</a> for all of them.</p>' : '')
          : '<p class="muted small" style="margin:10px 0 0">No open tenders here with the current filters.</p>') + '</section>';
    },
    mount: function (el) {
      var f = filters();
      el.querySelector('#ms').addEventListener('submit', function (e) {
        e.preventDefault();
        var q = el.querySelector('#mq').value.trim().toLowerCase(); if (!q) return;
        var hit = BS.data.meta.regions.filter(function (r) { return r.toLowerCase().indexOf(q) >= 0 || (SHORT[r] || '').toLowerCase().indexOf(q) >= 0; })[0];
        if (!hit) { BS.toast('No UK region matches \u201c' + q + '\u201d'); return; }
        if (BS.ex) { BS.toast('Example data: the map search works on the real tenders'); return; }
        BS.go('/tenders/map?r=' + encodeURIComponent(hit));
      });
      el.querySelector('#m-trade').addEventListener('change', function (e) { if (BS.ex) return; f.trades = e.target.value ? [e.target.value] : []; setFilters(f); BS.redraw(true); });
    }
  });

  // ── one tender ──
  function tender(ctx) { return BS.byId('tenders', ctx.params.id); }
  function missing() { return BS.back('/tenders', 'Tenders') + '<div class="empty"><b>This tender is no longer listed.</b><br>It may have closed or been withdrawn.</div>'; }
  function sentences(text, most) { return (String(text || '').match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g) || []).map(function (s) { return s.trim(); }).filter(function (s) { return s.length > 12; }).slice(0, most); }
  function bullets(list) { return '<ul class="dots">' + list.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul>'; }
  var tenderFrame = { tab: 'tenders', nav: 'top', tools: ['search', 'bell', 'menu'], dot: 'auto' };
  BS.route('/tender/:id', Object.assign({
    title: function (ctx) { var t = tender(ctx); return t ? t.title : ctx.params.id === 'example' ? 'Tender details' : 'Tender'; }, cls: 'tdetail',
    view: function (ctx) {
      var X = EX.tender, t = tender(ctx), isEx = ctx.params.id === 'example';
      if (!t && !isEx) return missing();
      var m = isEx ? { title: X.title, tag: '<span class="tag yellow">Example tender</span>', type: X.buyerType, region: X.region, deadline: X.deadline, scope: X.scope, reqs: X.reqs,
        docs: X.docs.map(function (d) { return '<a href="#/sources" data-example="Example document: the real tender pack is on the source notice">' + I('page') + '<span class="grow">' + esc(d) + '</span>' + I('download') + '</a>'; }).join(''), src: '#/sources', id: 'example' } : null;
      if (!m) {
        var reqs = [], b = t.brief, open = BS.isOpen(t), where = t.source === 'fts' ? 'Find a Tender' : 'Contracts Finder';
        if (t.method) reqs.push('How it is run: ' + t.method + '.');
        if (t.sme === true) reqs.push('The buyer marks this as suitable for small and medium firms.');
        if (t.lots > 1) reqs.push('Split into ' + t.lots + ' lots. You can bid for the ones that suit you.');
        if (b && b.prepare) reqs = reqs.concat((Array.isArray(b.prepare) ? b.prepare : [b.prepare]).map(String));
        if (!reqs.length) reqs.push('The full requirements are in the tender pack on the source notice.');
        var scope = sentences(t.description, 5);
        m = { title: t.title, tag: '<span class="tag yellow">' + (open ? (BS.left(t).cls === 'urgent' ? 'Closing soon' : 'Open tender') : 'Closed') + '</span>', type: BS.buyerTypeLong(t.buyer_kind), region: t.regions.map(function (r) { return BS.ENGLAND.indexOf(r) >= 0 ? 'England (' + r + ')' : r; }).join(', '),
          deadline: t.deadline ? BS.dateTime(t.deadline) + ' (' + BS.left(t).text.split(' \u00b7 ')[0].toLowerCase() + ')' : 'Not given (see notice)', scope: scope.length ? scope : ['The notice gives no description. The source notice has the full pack.'], reqs: reqs,
          buyer: '<div class="meta">' + I('bank') + '<span><b>Buyer:</b> <a class="link" href="#/buyer/' + BS.id(t.buyer_id) + '">' + esc(t.buyer) + '</a></span></div>',
          docs: '<a href="' + esc(t.url) + '" target="_blank" rel="noopener">' + I('page') + '<span class="grow">Tender pack and documents (on ' + where + ')</span>' + I('ext') + '</a>',
          value: '<div class="meta">' + I('coins') + '<span><b>Value:</b> ' + (t.value ? BS.money(t.value) + ' (buyer\u2019s estimate)' : 'See notice') + '</span></div>', src: t.url, id: t.id, saved: BS.isSaved(t.id) };
      }
      var href = '/tender/' + BS.id(m.id);
      return BS.back('/tenders', 'Tenders') + '<h1 class="ptitle">Tender details</h1>' +
        '<article class="card tdet"><div class="row top-align"><h2 class="grow">' + esc(m.title) + '</h2>' + m.tag + '</div>' + (m.buyer || '') +
        '<div class="meta">' + I('building') + '<span><b>Buyer type:</b> ' + esc(m.type) + '</span></div><div class="meta">' + I('pin') + '<span><b>Region:</b> ' + esc(m.region) + '</span></div>' +
        '<div class="meta">' + I('cal') + '<span><b>Deadline:</b> ' + esc(m.deadline) + '</span></div>' + (m.value || '') +
        '<hr class="rule"><h3 class="sec">Scope (summary)</h3>' + bullets(m.scope) + '<hr class="rule"><h3 class="sec">Key requirements</h3>' + bullets(m.reqs) +
        '<hr class="rule"><h3 class="sec">Documents</h3><div class="docs">' + m.docs + '</div>' +
        BS.infoRow(m.src, 'Source notice', '', { u: true, nochev: true, cls: 'srcn' }) +
        '<div class="row tbtns"><button class="btn save' + (m.saved ? ' line-y' : '') + '" ' + (isEx ? 'data-example="Example tender: save a real one from Find tenders"' : 'data-save="' + esc(m.id) + '"') + '>' + I('bookmark') + (m.saved ? 'Saved' : 'Save') + '</button><a class="btn y grow" href="#' + href + '/brief">View bid brief ' + I('arrow') + '</a></div></article>' +
        '<div class="list" style="margin-top:12px"><a href="#' + href + '/ask">' + I('chat') + '<span class="grow"><b>Ask about this tender</b><span class="sub">Quick answers from the notice</span></span>' + I('chev', 'chev') + '</a>' +
        '<a href="#/costs/estimate' + (isEx ? '' : '?t=' + BS.id(m.id)) + '">' + I('calc') + '<span class="grow"><b>Price it up</b><span class="sub">Start a cost estimate for this job</span></span>' + I('chev', 'chev') + '</a></div>';
    }
  }, tenderFrame));

  // ── bid brief ──
  function comparable(t) {
    var all = BS.data.awards.filter(function (a) { return a.counted && a.trades.some(function (x) { return t.trades.indexOf(x) >= 0; }); });
    var near = all.filter(function (a) { return a.regions.some(function (r) { return t.regions.indexOf(r) >= 0; }); });
    return { list: near.length >= 3 ? near : all, local: near.length >= 3 };
  }
  function quart(vals, q) { var s = vals.slice().sort(function (a, b) { return a - b; }), i = (s.length - 1) * q, lo = Math.floor(i); return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo); }
  function regionWords(r) { return BS.ENGLAND.indexOf(r) >= 0 ? 'England (' + r + ')' : r; }
  BS.route('/tender/:id/brief', Object.assign({
    title: 'Bid brief', needs: ['awards'], cls: 'brief',
    view: function (ctx) {
      var t = tender(ctx), isEx = ctx.params.id === 'example', X = EX.brief, kept = false, m;
      if (!t && !isEx) return missing();
      if (isEx) {
        m = { title: EX.tender.title, type: EX.tender.buyerType, region: EX.tender.region, range: '£— to £—', pill: 'Not enough verified data', id: 'example',
          comps: X.comps.map(function (c) { return '<a href="#/award/example">' + I('building') + '<span class="grow"><b class="clip2">' + c[0] + '</b><span class="sub clip">' + c[1] + '</span></span><span class="aw">Award: £—</span>' + I('chev', 'chev') + '</a>'; }).join(''),
          caption: 'Recent, broadly similar projects (examples only, not a price quote).', assumptions: X.assumptions, src: '#/sources', extra: '' };
      } else {
        var b = t.brief, c = comparable(t), vals = c.list.map(function (a) { return a.value; }), enough = vals.length >= 8;
        kept = (BS.get('briefs', []) || []).indexOf(t.id) >= 0;
        var wins = b && b.similar_wins && b.similar_wins.length ? b.similar_wins.map(function (w) { return { title: w.title, sub: w.firm, value: w.value, href: w.link, ext: true }; })
          : c.list.slice(0, 3).map(function (a) { return { title: a.title, sub: a.regions.map(regionWords).join(', ') + ' · ' + BS.date(a.date), value: a.value, href: '#/award/' + BS.id(a.id) }; });
        var extra = '';
        if (b) extra += '<hr class="rule"><div class="row"><h3 class="grow sec">Our read</h3><span class="tag ' + (b.bid_or_skip === 'bid' ? 'green' : 'outline') + '">' + (b.bid_or_skip === 'bid' ? 'Worth a bid' : b.bid_or_skip === 'skip' ? 'Probably skip' : 'Your call') + '</span></div>' +
          '<p style="margin:6px 0"><b>' + esc(b.summary || '') + '</b></p><p class="muted small" style="margin:0">' + esc(b.reason || '') + '</p>' + (b.angle ? '<p class="small" style="margin:8px 0 0"><b>Angle:</b> ' + esc(b.angle) + '</p>' : '');
        if (b && b.likely_bidders && b.likely_bidders.length) extra += '<hr class="rule"><h3 class="sec">Who you may be up against</h3>' + '<ul class="dots">' + b.likely_bidders.map(function (x) { return '<li><b>' + esc(x.firm) + '</b>: ' + esc(x.why || '') + '</li>'; }).join('') + '</ul><p class="tiny muted">From past public awards. Not a prediction of who will bid.</p>';
        m = { title: t.title, type: BS.buyerTypeLong(t.buyer_kind), region: t.regions.map(regionWords).join(', '), id: t.id,
          range: enough ? BS.moneyShort(quart(vals, 0.25)) + ' to ' + BS.moneyShort(quart(vals, 0.75)) : '£— to £—', pill: enough ? 'Middle half of ' + vals.length + ' past awards' : 'Not enough verified data',
          comps: wins.length ? wins.map(function (w) { return '<a href="' + esc(w.href) + '"' + (w.ext ? ' target="_blank" rel="noopener"' : '') + '>' + I('building') + '<span class="grow"><b class="clip2">' + esc(w.title) + '</b><span class="sub clip">' + esc(w.sub || '') + '</span></span><span class="aw">Award: ' + BS.moneyShort(w.value) + '</span>' + I('chev', 'chev') + '</a>'; }).join('') : '',
          caption: 'Past awards for similar work' + (c.local ? ' in the same region' : ' across the UK') + ' (published figures, not a price quote).',
          assumptions: ['The range is the middle half of ' + (enough ? vals.length + ' ' : '') + 'past award values for ' + (t.trades.map(BS.shortTrade).join(', ') || 'this work') + (c.local ? ' in ' + t.regions.join(', ') : ' across the UK') + '.',
            'Framework ceilings and one-off very large awards are left out, because they are not what one job pays.', 'Scope, specification, access and programme can vary. Price from the tender pack.',
            t.value ? 'The buyer\u2019s own estimate for this tender is ' + BS.money(t.value) + '.' : 'The buyer gives no estimate for this tender.'],
          src: t.url, extra: extra };
      }
      var href = '/tender/' + BS.id(m.id);
      return BS.back('/tenders', 'Tenders') + '<h1 class="ptitle">Bid brief</h1><article class="card bbrief">' +
        '<div class="row top-align"><h2 class="grow">' + esc(m.title) + '</h2><span class="tag yellow">Guide, not a quote</span></div>' +
        '<div class="bmeta">' + I('building') + '<span>' + esc(m.type) + '</span><i class="vsep"></i>' + I('pin') + '<span>' + esc(m.region) + '</span></div>' +
        '<div class="gbox"><div class="gl"><span class="gt">Guide price range ' + I('info', 'ico-s') + '</span><b class="gv">' + m.range + '</b></div><div class="gr"><span class="tag pale wrap">' + esc(m.pill) + '</span></div></div>' +
        '<h3 class="sec">Comparable awards ' + I('info', 'ico-s') + '</h3><p class="cap">' + esc(m.caption) + '</p>' + (m.comps ? '<div class="list comps">' + m.comps + '</div>' : '<div class="empty small">No comparable award with a published value yet.</div>') +
        '<h3 class="sec" style="margin-top:16px">Pricing assumptions</h3>' + bullets(m.assumptions) + m.extra +
        '<div class="grid-2 navt"><a class="card tight" href="#/costs">' + I('layers') + '<span class="grow"><b>Materials</b><span class="sub">(indicative)</span></span>' + I('chev', 'chev') + '</a>' +
        '<a class="card tight" href="#/costs/labour">' + I('hat') + '<span class="grow"><b>Labour</b><span class="sub">(indicative)</span></span>' + I('chev', 'chev') + '</a></div>' +
        BS.infoRow(m.src, 'View source notices', '', { u: true }) +
        '<button class="btn block savebrief' + (kept ? ' line-y' : '') + '" id="keep">' + I('bookmark') + (kept ? 'Brief saved' : 'Save brief') + '</button></article>';
    },
    mount: function (el, ctx) {
      var k = el.querySelector('#keep'); if (!k) return;
      k.addEventListener('click', function () {
        if (ctx.params.id === 'example') { BS.toast('Example brief: save a real one from any tender'); return; }
        var list = BS.get('briefs', []) || [], id = ctx.params.id, i = list.indexOf(id);
        if (i >= 0) list.splice(i, 1); else { list.push(id); if (!BS.isSaved(id)) BS.toggleSaved(id); }
        BS.set('briefs', list); BS.toast(i >= 0 ? 'Brief removed' : 'Brief saved with the tender'); BS.redraw(true);
      });
    }
  }, tenderFrame));

  // ── ask about this tender ──
  /* The three set questions are answered from the notice itself, and each answer names where it came from.
     A typed question would need the tender documents, which the notice does not carry, so the box stays shut. */
  function answer(t, q) {
    var src = (t.source === 'fts' ? 'Find a Tender' : 'Contracts Finder') + ' notice, ';
    if (q === 'close') return { text: t.deadline ? 'It closes on ' + BS.date(t.deadline) + ' at ' + t.deadline.slice(11, 16) + ' (UK notice time).' + (BS.daysTo(t.deadline) >= 0 ? ' That is ' + BS.daysTo(t.deadline) + ' day(s) from today.' : ' That date has passed.') : 'The notice gives no closing date. Check the source notice.', cite: src + 'deadline field' };
    if (q === 'scope') return { text: t.description || 'The notice has no description.', cite: src + 'description' };
    var m = (t.description || '').match(/[^.]*\b(register|portal|quote|documents?|apply|submit|login|log in)\b[^.]*\./gi);
    return { text: (m && m.length ? m.join(' ').trim() + ' ' : 'The notice does not list the documents. ') + 'The full list is in the tender pack on the source notice.', cite: src + 'description' };
  }
  BS.route('/tender/:id/ask', {
    title: 'Ask about this tender', tab: 'tenders', nav: 'under', tools: ['bell', 'user'], cls: 'ask',
    view: function (ctx) {
      var t = tender(ctx), isEx = ctx.params.id === 'example';
      if (!t && !isEx) return missing();
      var q = ctx.query.q || '', a = q && t ? answer(t, q) : null, href = '/tender/' + BS.id(isEx ? 'example' : t.id);
      var rows = isEx ? EX.ask : [['Title', t.title], ['Region', t.regions.join(', ') + ' (UK)'], ['Trade(s)', t.trades.map(BS.shortTrade).join(', ') || '—'], ['Contract size', t.value ? BS.money(t.value) : 'See notice'], ['Deadline', t.deadline ? BS.dateTime(t.deadline) : 'Not given']];
      var qs = [['docs', 'What documents are required?'], ['scope', 'What is the scope?'], ['close', 'When does it close?']];
      return BS.back(href, 'Back to tender', BS.dataTag()) +
        '<div class="asktitle"><h1 class="caps">Ask about this tender</h1><span class="tag outline">Planned feature — preview</span></div><p class="lede">Get quick answers about the tender documents.</p>' +
        '<section class="card sumc"><h3>Tender summary</h3><table class="kv2">' + rows.map(function (r) { return '<tr><th>' + esc(r[0]) + '</th><td>' + esc(r[1]) + '</td></tr>'; }).join('') + '</table></section>' +
        '<h2 class="caps askq-h">Ask a question</h2><p class="small muted" style="margin:2px 0 10px">Choose a suggested question or type your own (coming soon).</p>' +
        '<div class="qchips">' + qs.map(function (x) { return '<a class="qchip' + (q === x[0] ? ' on' : '') + '" href="#' + href + '/ask?q=' + x[0] + '"' + (isEx ? ' data-example="Example tender: ask about a real tender to get an answer"' : '') + '>' + x[1] + '</a>'; }).join('') + '</div>' +
        '<section class="card dashed ansc" aria-live="polite"><div class="row">' + I('chat') + '<b>Answer (preview)</b></div><p class="small muted" style="margin:8px 0 0">' + (a ? '<span style="color:#fff">' + esc(a.text) + '</span>' : 'Answers will appear here once this feature is available. They will include source citations from the tender documents.') + '</p>' +
        '<hr class="rule"><div class="row">' + I('doc') + '<b class="grow">Source citation</b><a class="tag outline" href="' + esc(isEx ? '#/sources' : t.url) + '"' + (isEx ? '' : ' target="_blank" rel="noopener"') + '>' + I('info', 'ico-xs') + 'Source details</a></div>' +
        '<p class="tiny muted" style="margin:8px 0 0">' + (a ? esc(a.cite) : 'Source details will be shown here (e.g. document name and section).') + '</p></section>' +
        '<div class="row askin"><div class="search grow">' + I('chat') + '<input class="field" disabled placeholder="Not available yet" aria-label="Typed questions are not available yet"></div><button class="btn sendb" disabled aria-label="Send">' + I('send') + '</button></div>';
    }
  });

  // ── my tender alerts ──
  BS.route('/alerts', {
    title: 'My tender alerts', tab: '', nav: 'none', tools: ['bell', 'user'], dot: 'auto', cls: 'alerts',
    view: function () {
      var ex = BS.ex, X = EX.alerts, p = BS.prefs();
      var hits = ex ? [] : BS.data.tenders.filter(function (t) { var d = BS.daysTo(t.deadline); return BS.isOpen(t) && BS.matches(t, p) && (!p.window || d == null || d <= +p.window); });
      var sizes = [['', 'Any'], ['10000', '£10,000'], ['25000', '£25,000'], ['50000', '£50,000'], ['100000', '£100,000'], ['250000', '£250,000'], ['500000', '£500,000'], ['1000000', '£1,000,000'], ['5000000', '£5,000,000']];
      var chips = ex ? X.trades.map(function (t) { return '<span class="chip yellow">' + t + '<button type="button" data-example aria-label="Remove ' + t + '">' + I('x') + '</button></span>'; }).join('')
        : p.trades.map(function (t) { return '<span class="chip yellow">' + esc(BS.shortTrade(t)) + '<button type="button" data-drop="' + esc(t) + '" aria-label="Remove ' + esc(BS.shortTrade(t)) + '">' + I('x') + '</button></span>'; }).join('');
      var freq = ex ? X.freq : p.frequency;
      var line1 = ex ? 'Roofing, Groundworks, Electrical • England •' : (p.trades.map(BS.shortTrade).join(', ') || 'All trades') + ' • ' + (p.areas[0] || 'All of the UK') + ' •';
      var line2 = ex ? '£10,000 – £250,000 • Deadlines in next 30 days' : (p.min || p.max ? (p.min ? BS.money(p.min) : '£0') + ' – ' + (p.max ? BS.money(p.max) : 'any size') : 'Any size') + ' • ' + (p.window ? 'Deadlines in next ' + p.window + ' days' : 'Any deadline');
      return BS.head('My tender alerts', BS.dataTag()) + '<p class="lede i">Get email alerts for new scaffold-related tenders that match your trade, area and preferences.</p>' +
        '<form id="af" class="card aform">' +
        '<div class="fgroup"><h3>Trades <span class="small muted" style="font-weight:400">(select up to 3)</span></h3><div class="multi">' + (chips || '<span class="ph">All trades</span>') + I('down', 'chevr') +
        (!ex && p.trades.length < 3 ? '<select class="addsel" id="add-trade" aria-label="Add a trade">' + BS.tradeOptions('', 'Add a trade') + '</select>' : '') + '</div></div>' +
        '<div class="fgroup"><h3>Areas</h3><div class="search">' + I('pin') + '<select class="field" id="area">' + (ex ? '<option>' + X.area + '</option>' : BS.regionOptions(p.areas[0], 'All of the UK', true)) + '</select></div></div>' +
        '<div class="fgroup"><h3>Contract size range (GBP)</h3><div class="row sizes"><select class="field" id="min" aria-label="From">' + (ex ? '<option>' + X.min + '</option>' : BS.options(sizes, p.min)) + '</select><span>to</span><select class="field" id="max" aria-label="To">' + (ex ? '<option>' + X.max + '</option>' : BS.options(sizes, p.max)) + '</select></div></div>' +
        '<div class="fgroup cols"><div><h3>Email frequency</h3><div class="radios"><label class="radio"><input type="radio" name="freq" value="weekly"' + (freq === 'weekly' ? ' checked' : '') + '>Weekly</label><label class="radio"><input type="radio" name="freq" value="daily"' + (freq === 'daily' ? ' checked' : '') + '>Daily</label></div></div><i class="vline"></i>' +
        '<div><h3>Deadline window</h3><select class="field" id="win">' + (ex ? '<option>' + X.window + '</option>' : BS.options([['14', 'Next 14 days'], ['30', 'Next 30 days'], ['60', 'Next 60 days'], ['', 'Any time']], p.window)) + '</select></div></div>' +
        '<label class="tglpanel"><span class="grow"><b>Only send matched alerts</b><span class="sub">Receive emails only for tenders that match all of your selected preferences.</span></span>' + BS.toggle('only', ex || p.matchedOnly).replace('class="switch"', 'class="switch lg"') + '</label></form>' +
        '<section class="card mailprev"><div class="row top-align">' + I('mail', 'ico y') + '<span><b>Example email preview</b><span class="sub">How your alert email could look:</span></span></div>' +
        '<div class="inbox"><div class="row top-align"><b class="grow">' + (ex ? 'New matched tenders – 3 opportunities' : hits.length ? 'New matched tenders – ' + hits.length + ' opportunit' + (hits.length === 1 ? 'y' : 'ies') : 'No matched tenders today') + '</b>' + BS.dataTag() + '</div>' +
        '<p class="small muted" style="margin:6px 0 0">' + esc(line1) + '<br>' + esc(line2) + '</p>' +
        (ex ? '' : hits.slice(0, 3).map(function (t) { return '<a class="small link" style="display:block;margin-top:6px" href="#/tender/' + BS.id(t.id) + '">' + esc(t.title) + '</a>'; }).join('')) + '</div></section>' +
        BS.sourceRow('Source notice', ex ? 'Tenders are example data for illustration only.' : 'Tenders come from Find a Tender and Contracts Finder.') +
        '<button class="btn y block savep" type="submit" form="af">' + I('save') + 'Save preferences</button>' +
        (ex ? '' : '<p class="tiny muted center" style="margin:10px 0 0">' + (BS.get('email', '') ? 'Alerts go to ' + esc(BS.get('email', '')) + '.' : 'Add your email to get these by email: <a class="link" href="#/join">join free</a>.') + '</p>');
    },
    mount: function (el) {
      var $ = function (s) { return el.querySelector(s); };
      if (BS.ex) { $('#af').addEventListener('submit', function (e) { e.preventDefault(); BS.toast('Example data: nothing is saved'); }); return; }
      function read() {
        var p = BS.prefs(); p.areas = $('#area').value ? [$('#area').value] : []; p.min = $('#min').value; p.max = $('#max').value;
        p.frequency = (el.querySelector('input[name=freq]:checked') || { value: 'weekly' }).value; p.window = $('#win').value; p.matchedOnly = $('#only').checked; return p;
      }
      el.addEventListener('change', function (e) {
        var p = read();
        if (e.target.id === 'add-trade' && e.target.value && p.trades.indexOf(e.target.value) < 0) p.trades.push(e.target.value);
        if (p.min && p.max && +p.min > +p.max) { var x = p.min; p.min = p.max; p.max = x; }
        BS.savePrefs(p); BS.redraw(true);
      });
      el.addEventListener('click', function (e) {
        var d = e.target.closest('[data-drop]'); if (!d) return;
        var p = read(); p.trades = p.trades.filter(function (t) { return t !== d.getAttribute('data-drop'); }); BS.savePrefs(p); BS.redraw(true);
      });
      $('#af').addEventListener('submit', function (e) {
        e.preventDefault(); BS.savePrefs(read());
        var email = BS.get('email', '');
        if (email && (BS.config.signup_url || '').trim()) BS.sendSignup(email).then(function () { BS.toast('Preferences saved and sent'); }).catch(function () { BS.toast('Saved here. Could not reach the alert service.'); });
        else BS.toast('Preferences saved' + (BS.auth && BS.auth.signedIn() ? ' to your account' : ' on this device'));
      });
    }
  });

  // ── saved tenders ──
  function savedCard(m) {
    return '<article class="card scard"><div class="row top-align"><span class="itile">' + I(m.icon) + '</span><div class="grow"><div class="row top-align"><h3 class="grow">' + (m.href ? '<a class="plain" href="' + m.href + '">' + esc(m.title) + '</a>' : esc(m.title)) + '</h3><span class="tag green">' + m.status + '</span></div>' +
      '<div class="sm-line">' + I('pin') + '<span>' + esc(m.region) + '</span></div><div class="sm-line">' + I('layers') + '<span>' + esc(m.trade) + '</span></div><div class="sm-line">' + I('coins') + '<span>' + esc(m.value) + '</span></div></div></div>' +
      '<div class="dstrip">' + I('cal') + '<span class="grow">' + esc(m.deadline) + '</span><i class="vsep"></i><button class="shl' + (m.short ? ' on' : '') + '" ' + m.shortAttr + ' aria-pressed="' + !!m.short + '">' + I('bookmark') + 'Shortlist: ' + (m.short ? 'Yes' : 'No') + '</button></div>' +
      '<div class="grid-2 sbtns"><a class="btn y" href="' + m.brief + '">' + I('ext') + 'Open bid brief</a><button class="btn" ' + m.removeAttr + '>' + I('trash') + 'Remove saved</button></div>' + (m.foot || '') + '</article>';
  }
  BS.route('/saved', {
    title: 'Saved tenders', tab: 'tenders', nav: 'plain', tools: ['bell', 'user'], dot: 'auto', cls: 'saved',
    view: function (ctx) {
      var head = BS.head('Saved tenders', BS.dataTag()) + '<p class="lede i">Tenders you’ve saved to review, price or bid for.</p>';
      if (BS.ex) {
        return head + '<div class="pills3"><a href="#/saved" aria-current="page">All (3)</a><a href="#/saved" data-example>Closing soon (2)</a><a href="#/saved" data-example>Archived (0)</a></div>' +
          EX.saved.map(function (s) { return savedCard({ icon: s.icon, title: s.title, status: 'Tenders active', region: s.region, trade: s.trade, value: s.value, deadline: s.deadline, short: s.short, shortAttr: 'data-example', removeAttr: 'data-example', brief: '#/tender/example/brief', href: '#/tender/example' }); }).join('') +
          BS.sourceRow('Source details', 'Tender details are example data for illustration only.');
      }
      var s = BS.saved(), view = ctx.query.v || 'all', briefs = BS.get('briefs', []) || [];
      var all = Object.keys(s).map(function (id) { return { t: BS.byId('tenders', id), m: s[id], id: id }; });
      var live = all.filter(function (x) { return !x.m.archived; }), arch = all.filter(function (x) { return x.m.archived; });
      var soon = live.filter(function (x) { var d = x.t && BS.daysTo(x.t.deadline); return d != null && d >= 0 && d <= 14; });
      var rows = view === 'soon' ? soon : view === 'arch' ? arch : live;
      rows.sort(function (a, b) { return ((a.t && a.t.deadline) || '9999').localeCompare((b.t && b.t.deadline) || '9999'); });
      return head + '<div class="pills3"><a href="#/saved"' + (view === 'all' ? ' aria-current="page"' : '') + '>All (' + live.length + ')</a><a href="#/saved?v=soon"' + (view === 'soon' ? ' aria-current="page"' : '') + '>Closing soon (' + soon.length + ')</a><a href="#/saved?v=arch"' + (view === 'arch' ? ' aria-current="page"' : '') + '>Archived (' + arch.length + ')</a></div>' +
        (rows.length ? rows.map(function (x) {
          var t = x.t;
          if (!t) return '<article class="card"><b>A tender you saved is no longer listed.</b><p class="small muted">It has closed or been withdrawn.</p><button class="btn s" data-remove="' + esc(x.id) + '">' + I('trash', 'ico-s') + 'Remove saved</button></article>';
          return savedCard({ icon: t.buyer_kind === 'Housing' ? 'house' : t.buyer_kind === 'NHS' ? 'hospital' : t.trades.indexOf('scaffolding') >= 0 ? 'frame' : 'building', title: t.title, href: '#/tender/' + BS.id(t.id), status: BS.isOpen(t) ? 'Tenders active' : 'Closed',
            region: t.regions.join(', '), trade: t.trades.map(BS.shortTrade).join(', ') || 'Construction', value: t.value ? BS.money(t.value) + ' (buyer\u2019s est.)' : 'Value: see notice',
            deadline: 'Deadline: ' + (t.deadline ? BS.date(t.deadline) : 'not given'), short: x.m.shortlist, shortAttr: 'data-short="' + esc(t.id) + '"', removeAttr: 'data-remove="' + esc(t.id) + '"', brief: '#/tender/' + BS.id(t.id) + '/brief',
            foot: '<p class="tiny" style="margin:8px 0 0"><button class="link" data-arch="' + esc(t.id) + '">' + (x.m.archived ? 'Move back to saved' : 'Archive') + '</button>' + (briefs.indexOf(t.id) >= 0 ? ' · Brief saved' : '') + '</p>' });
        }).join('') : '<div class="empty"><b>' + (view === 'all' ? 'Nothing saved yet.' : view === 'soon' ? 'None of your saved tenders close in the next 14 days.' : 'Nothing archived.') + '</b>' + (view === 'all' ? '<br>Tap the bookmark on any tender to keep it here.<br><br><a class="btn y" href="#/tenders">Find tenders</a>' : '') + '</div>') +
        (live.length ? '<button class="btn block thin" id="csv" style="margin-top:12px">' + I('save') + 'Export saved tenders (CSV)</button>' : '') +
        BS.sourceRow('Source details', 'Saved tenders are kept on this device' + (BS.auth && BS.auth.signedIn() ? ' and in your account.' : '.'));
    },
    mount: function (el) {
      if (BS.ex) return;
      el.addEventListener('click', function (e) {
        var s = BS.saved(), b;
        if (e.target.closest('#csv')) {
          var out = [['Title', 'Buyer', 'Region', 'Trades', 'Value (GBP)', 'Deadline', 'Shortlist', 'Source notice']];
          Object.keys(s).forEach(function (id) { var t = BS.byId('tenders', id); if (t && !s[id].archived) out.push([t.title, t.buyer, t.regions.join('; '), t.trades.map(BS.shortTrade).join('; '), t.value || '', (t.deadline || '').slice(0, 10), s[id].shortlist ? 'Yes' : 'No', t.url]); });
          BS.download('bidly-saved-tenders.csv', BS.csv(out)); BS.toast('Exported'); return;
        }
        if ((b = e.target.closest('[data-remove]'))) { delete s[b.getAttribute('data-remove')]; BS.toast('Removed from saved'); }
        else if ((b = e.target.closest('[data-short]'))) { var m = s[b.getAttribute('data-short')]; m.shortlist = !m.shortlist; }
        else if ((b = e.target.closest('[data-arch]'))) { var a = s[b.getAttribute('data-arch')]; a.archived = !a.archived; }
        else return;
        BS.set('saved', s); BS.redraw(true);
      });
    }
  });
})();
