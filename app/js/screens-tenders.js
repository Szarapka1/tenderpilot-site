/* Screens: welcome, join, confirm, set-up, dashboard, find tenders, filters, map, tender details, bid brief, ask, alerts, saved.
   Each is laid out as drawn. Real notices fill it; the pictures' own examples show only in the example view. */
(function () {
  'use strict';
  var BS = window.BS, esc = BS.esc, EX = window.EX;

  // ── filters shared by the list, the map and the filter page ──
  function filters() {
    var f = BS.get('filters', {}) || {};
    return { q: f.q || '', trades: f.trades || [], regions: f.regions || [], min: f.min || '', max: f.max || '', deadline: f.deadline || '', kind: f.kind || '', isNew: !!f.isNew, hasBrief: !!f.hasBrief, abroad: !!f.abroad, sort: f.sort || 'relevant' };
  }
  function setFilters(f) { BS.set('filters', f); }
  function apply(f) {
    var q = f.q.trim().toLowerCase(), p = BS.prefs();
    var rows = BS.data.tenders.filter(function (t) {
      if (!BS.isOpen(t)) return false;
      if (t.overseas && !f.abroad) return false;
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
  /* Why a tender is or is not a fit: only the points the notice and the visitor's profile both give. */
  function fitLine(t) {
    var p = BS.prefs(); if (!BS.hasProfile(p)) return '';
    var e = BS.eligibility(t, p), bits = e.rows.filter(function (r) { return r.k !== 'Still open'; }).map(function (r) { return (r.s === 'ok' ? '\u2713 ' : r.s === 'no' ? '\u2717 ' : '? ') + r.k.replace('Your trade', 'Trade'); });
    return '<div class="tc-fit">' + BS.eligBadge(e.overall, true) + '<span class="tiny muted">' + esc(bits.join(' \u00b7 ')) + '</span></div>';
  }
  function liveCard(t) {
    var href = '/tender/' + BS.id(t.id);
    return tenderCard({ id: t.id, go: href, title: t.title, isNew: BS.isNew(t), type: BS.buyerType(t.buyer_kind), region: BS.regionsLabel(t.regions, t), value: t.value ? BS.money(t.value) : 'See notice',
      src: t.url, brief: href + '/brief', saved: BS.isSaved(t.id), extra: '<div class="tc-line dim">' + I('clock') + '<span>' + esc(BS.left(t).text) + '</span></div>' + fitLine(t) });
  }

  // ── welcome ──
  function fcard(cls, icon, title, rows) {
    return '<a class="fcard ' + cls + '" href="#/find" data-seen><div class="fc-head"><span class="fc-ico">' + I(icon) + '</span><b>' + title + '</b><span class="tag grey">Illustrative preview</span></div>' +
      rows.map(function (r) { return '<div class="fc-row">' + I(r[0]) + '<span class="bars"><i></i><i></i></span>' + r[1] + I('chev', 'chev') + '</div>'; }).join('') + '</a>';
  }
  BS.route('/welcome', {
    title: 'Win the work, not the paperwork', bare: true, login: true, big: true, cls: 'welcome', wide: true,
    view: function () {
      var feats = [['bell', 'Tender alerts', 'Matched to your trade, area and contract size', '/alerts'], ['trophy', 'Award intelligence', 'See who won past contracts and the award value', '/awards'],
        ['doclines', 'Bid briefs', 'Guide price ranges from comparable awards', '/find'], ['layers', 'Materials & labour', 'Track cost trends and pricing benchmarks', '/costs'], ['search', 'Search EarlyBurd for used equipment', 'Cut your costs: used kit across every marketplace', '/costs/used'], ['pin', 'Buyer insights', 'Explore past awards by buyer, trade and area', '/buyers']];
      return '<section class="hero">' + ART.hero() +
        '<h1 class="hero-h">Win the work, not<br>the paperwork.</h1>' + ART.swoosh(160) +
        '<p class="hero-p">Find construction contracts that fit your business, see who won similar jobs and know what the work is worth.</p>' +
        '<div class="hero-btns"><a class="btn y hb1" href="#/find" data-seen>Find work <span class="arr">→</span></a><a class="btn hb2" href="#/join">Get free tender alerts</a></div></section>' +
        '<div class="floats">' +
        fcard('c1', 'search', 'Matching tenders', [['building', '<span class="fchip y">Your trade</span>'], ['hat', '<span class="fchip y">Your area</span>']]) +
        fcard('c2', 'barchart', 'Past winners', [['trophy', '<span class="fchip">Award value</span>']]) +
        fcard('c3', 'layers', 'Materials &amp; labour costs', [['bricks', ART.mini()]]) + '</div>' +
        '<h2 class="cond-h feat-h">Know what to bid. Know what it’s worth.</h2>' +
        '<div class="feats">' + feats.map(function (f) { return '<a href="#' + f[3] + '" data-seen>' + I(f[0]) + '<i class="vbar"></i><span><b>' + f[1] + '</b><span class="sub">' + f[2] + '</span></span></a>'; }).join('') + '</div>' +
        '<section class="closing">' + ART.cornerL() + ART.cornerR() + '<h2 class="cond-h">Built for UK builders and<br>subcontractors.</h2>' + ART.swoosh(130) +
        '<p><a class="btn y cta" href="#/join">Get free tender alerts <span class="arr">→</span></a></p>' +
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
        '<p class="small unavail" id="alerts-off">' + I('info', 'ico-s') + '<span><b>Email alerts: not available yet.</b> Joining gives you a free account (a sign-in link by email) that keeps your trades, alert settings and tracked bids. Your matches show in Bidly; no alert emails are sent yet.</span></p>' +
        '<form id="join" novalidate><label class="sr" for="em">Email address</label>' +
        '<div class="search mailf">' + I('mail') + '<input class="field" id="em" type="email" autocomplete="email" inputmode="email" placeholder="Enter your email address" value="' + esc(BS.ex ? '' : BS.get('email', '')) + '"></div>' +
        '<p class="err" id="err" role="alert"></p>' +
        '<button class="btn y block cta" type="submit"><span class="grow">Create free account</span>' + I('arrow') + '</button></form>' +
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
        '<p class="ins">' + (byMail ? 'Your email app has opened with your sign-up. Press send there to finish.' : 'Open the sign-in link we sent to your inbox.') + '</p>' +
        '<p class="help">' + (byMail ? 'Nothing is sent until you press send.' : 'Check your junk or spam folder if you can’t see it.') + ' Tender alert emails are not sent yet.</p>' +
        '<div class="emailbox">' + I('mail') + '<span class="clip">' + esc(email) + '</span></div>' +
        '<button class="btn y block big" id="again">' + I('refresh') + 'Resend the link</button>' +
        '<p class="center"><a class="link chg" href="#/join">Change email</a></p></section>';
    },
    mount: function (el) {
      el.querySelector('#again').addEventListener('click', function () {
        if (BS.ex) { BS.toast('Example data: nothing is sent'); return; }
        sendSignup(BS.get('email', '')).then(function (res) { BS.toast(res && res.ok === false ? (res.error || 'Could not resend just now') : 'Sent again'); }).catch(function () { BS.toast('Could not resend just now'); });
      });
    }
  });

  // ── first-time set-up: three short steps, each skippable, saved as the visitor goes ──
  BS.route('/start', {
    title: 'Set up', bare: true, cls: 'start', wide: true,
    view: function (ctx) {
      var p = BS.prefs(), step = Math.min(3, Math.max(1, +(ctx.query.s || 1) || 1)), size = (p.min || p.max) ? (p.min || '0') + '-' + (p.max || '') : (BS.get('setup', false) ? '' : null);
      var dots = '<div class="steps"><span class="sdots">' + [1, 2, 3].map(function (n) { return '<i' + (n <= step ? ' class="on"' : '') + '></i>'; }).join('') + '</span><span class="small muted">Step ' + step + ' of 3</span></div>';
      var body;
      if (step === 1) body = '<h1>What work do you do?</h1><span class="bar"></span><p class="lede">Pick up to 3 trades. Bidly tags each notice with a trade by reading its text, so trade matches are a guide.</p>' +
        '<div class="pick" id="trades">' + BS.data.meta.trades.map(function (t) { var on = p.trades.indexOf(t[0]) >= 0; return '<button type="button" data-t="' + t[0] + '" aria-pressed="' + on + '">' + esc(BS.shortTrade(t[0])) + '</button>'; }).join('') + '</div>';
      else if (step === 2) body = '<h1>Where do you work?</h1><span class="bar"></span><p class="lede">Your home region and how far you will travel for a job.</p>' +
        '<label class="flabel" for="area">Home region</label><div class="search">' + I('pin') + '<select class="field" id="area">' + BS.regionOptions(p.home, 'Anywhere in the UK', true) + '</select></div>' +
        '<fieldset class="reach"><legend class="flabel">How far will you go?</legend>' + BS.REACH.map(function (r) { return '<label class="radio"><input type="radio" name="reach" value="' + r[0] + '"' + (p.reach === r[0] ? ' checked' : '') + '>' + r[1] + '</label>'; }).join('') + '</fieldset>' +
        '<p class="small muted">Notices give a region, not an exact site, so Bidly matches by region rather than by miles.</p>';
      else body = '<h1>What size of job suits you?</h1><span class="bar"></span><p class="lede">The contract value you usually bid for.</p>' +
        '<div class="pick one" id="size">' + BS.SIZES.map(function (z) { return '<button type="button" data-size="' + z[0] + '" aria-pressed="' + (size === z[0]) + '">' + z[1] + '</button>'; }).join('') + '</div>' +
        '<p class="small muted">Tenders that publish no value still show, marked \u201cNeeds checking\u201d.</p>';
      return '<section class="start">' + dots + body +
        '<div class="row stbtns">' + (step > 1 ? '<a class="btn" href="#/start?s=' + (step - 1) + '">' + I('back') + 'Back</a>' : '') +
        (step < 3 ? '<button class="btn y big grow" id="next" type="button">Next ' + I('arrow') + '</button>' : '<button class="btn y big grow" id="go" type="button">Show my work ' + I('arrow') + '</button>') + '</div>' +
        '<p class="center"><a class="link" href="#/" id="skip">Skip for now</a></p><p class="center small muted">What you choose is kept on this device' + (BS.auth && BS.auth.signedIn() ? ' and in your account' : '') + '. Change it any time under Account.</p></section>';
    },
    mount: function (el, ctx) {
      var step = Math.min(3, Math.max(1, +(ctx.query.s || 1) || 1)), $ = function (q) { return el.querySelector(q); };
      var picked = BS.prefs().trades.slice(), size = null;
      if (step === 1) $('#trades').addEventListener('click', function (e) {
        var b = e.target.closest('[data-t]'); if (!b) return;
        var t = b.getAttribute('data-t'), i = picked.indexOf(t);
        if (i >= 0) picked.splice(i, 1); else if (picked.length >= 3) { BS.toast('Up to 3. Tap one to remove it.'); return; } else picked.push(t);
        b.setAttribute('aria-pressed', picked.indexOf(t) >= 0);
      });
      if (step === 3) $('#size').addEventListener('click', function (e) {
        var b = e.target.closest('[data-size]'); if (!b) return;
        size = b.getAttribute('data-size');
        el.querySelectorAll('[data-size]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
      });
      function save() {
        var p = BS.prefs();
        if (step === 1) p.trades = picked;
        if (step === 2) { p.home = $('#area').value; p.reach = (el.querySelector('input[name=reach]:checked') || { value: 'region' }).value; if (!p.home) p.reach = 'uk'; p.areas = BS.areasFor(p.home, p.reach); }
        if (step === 3 && size != null) { var z = size.split('-'); p.min = size && z[0] !== '0' ? z[0] : ''; p.max = size ? (z[1] || '') : ''; }
        BS.savePrefs(p);
      }
      var next = $('#next'), go = $('#go');
      if (next) next.addEventListener('click', function () { save(); BS.go('/start?s=' + (step + 1)); });
      if (go) go.addEventListener('click', function () { save(); BS.set('seen', true); BS.set('setup', true); BS.toast('Saved. Home now shows work that fits you.'); BS.go('/'); });
      $('#skip').addEventListener('click', function () { BS.set('seen', true); BS.set('setup', true); });
    }
  });

  // ── dashboard ──
  function dashRow(href, icon, t, s, m, c, cls) {
    return '<a class="trow" href="' + href + '">' + I(icon) + '<span class="grow"><b class="clip">' + esc(t) + '</b><span class="s1 clip">' + esc(s) + '</span><span class="s2 clip">' + esc(m) + '</span></span><span class="closes' + (cls ? ' ' + cls : '') + '">' + esc(c) + '</span>' + I('chev', 'chev') + '</a>';
  }
  BS.route('/', {
    title: 'Home', tab: 'home', needs: ['awards', 'series', 'materials'], cls: 'dash', wide: true,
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
          '<a class="vall" href="#/find"><span>View all tenders</span>' + I('chev', 'chev') + '</a>' +
          '<div class="sechead"><h2>Recent comparable awards</h2><span class="tag outline xs">Source notice</span></div>' + award +
          '<div class="sechead"><h2>Materials watch</h2><span class="tag outline xs">Source</span></div>' + watch + alertsBtn();
      }
      var p = BS.prefs(), trade = p.trades[0] || '', area = p.areas[0] || '', has = BS.hasProfile(p);
      var mine = BS.openTenders().filter(function (t) { return BS.matches(t, p); });
      var fresh = mine.filter(BS.isNew), soon = mine.filter(function (t) { var d = BS.daysTo(t.deadline); return d != null && d <= 14; });
      var s = BS.saved(), tracked = Object.keys(s).filter(BS.isSaved);
      /* Best fits first (confirmed on every point), then those that need checking. A tender closing within 3 days is
         too late to start on, so it goes after the rest; then soonest closing first. */
      var late = function (t) { var d = BS.daysTo(t.deadline); return d != null && d < 3 ? 1 : 0; };
      var rank = { ok: 0, check: 1, no: 2 }, el = {};
      mine.forEach(function (t) { el[t.id] = BS.eligibility(t, p); });
      var best = mine.filter(function (t) { return el[t.id].overall !== 'no'; }).sort(function (a, b) { return rank[el[a.id].overall] - rank[el[b.id].overall] || late(a) - late(b) || (a.deadline || '9999').localeCompare(b.deadline || '9999'); }).slice(0, 5);
      var aw = BS.data.awards.filter(function (a) { return a.value && a.counted && !a.overseas && (!p.trades.length || a.trades.some(function (x) { return p.trades.indexOf(x) >= 0; })) && (!p.areas.length || p.areas.some(function (r) { return BS.inRegion(a, r); })); }).slice(0, 3);
      var w = BS.get('watch', null), ser = (w && w[0] && BS.seriesById(w[0])) || BS.timberSeries() || BS.costSeries()[0];
      var greet = has ? '<div class="card tight profline"><span class="grow"><span class="small muted">Your profile ' + BS.prov('you') + '</span><b class="clip">' + esc(BS.profileLine(p)) + '</b></span><a class="btn thin s" href="#/start">Edit</a></div>'
        : '<a class="inforow hl" href="#/start" style="margin:0 0 10px">' + I('wrench', 'ico y') + '<span class="grow"><b>Personalise Bidly in 3 steps</b><span class="sub">Your trades, where you work and your usual job size. Then Home shows work that fits you.</span></span>' + I('chev', 'chev') + '</a>';
      out = BS.head(has ? 'Work that fits you' : 'Your work dashboard', BS.dataTag({ cls: 'sm' })) + '<p class="lede">Open public-sector construction tenders, checked against what you told us.</p>' + greet +
        '<div class="grid-2 dsel"><label class="fsel' + (trade ? ' set' : '') + '"><span>Trade</span><select id="h-trade" aria-label="Trade">' + BS.tradeOptions(trade, 'All trades') + '</select></label>' +
        '<label class="fsel' + (area ? ' set' : '') + '"><span>Region</span><select id="h-area" aria-label="Region">' + BS.options([['England', 'England (UK)']].concat(BS.data.meta.regions.map(function (r) { return [r, r + ' (UK)']; })), area, 'All of the UK') + '</select></label></div>' +
        statTiles([fresh.length, soon.length, tracked.length]) + BS.askBox('home');
      var left = '<div class="sechead"><h2>' + (has ? 'Best fits for you' : 'Latest open tenders') + '</h2><span class="small muted">' + mine.length + ' open match' + (mine.length === 1 ? '' : 'es') + '</span></div>';
      left += best.length ? '<div class="stack tight">' + best.map(function (t) {
        return '<a class="trow" href="#/tender/' + BS.id(t.id) + '">' + I(t.buyer_kind === 'NHS' ? 'hospital' : 'building') + '<span class="grow"><b class="clip">' + esc(t.title) + '</b><span class="s1 clip">' + esc(t.buyer) + '</span>' +
          '<span class="s2 clip">' + esc(t.regions.join(', ')) + ' | ' + (t.value ? 'Value: ' + BS.money(t.value) : 'Value: see notice') + '</span>' + (has ? '<span class="s3">' + BS.eligBadge(el[t.id].overall, true) + '</span>' : '') + '</span><span class="closes">' + esc(closesShort(t)) + '</span>' + I('chev', 'chev') + '</a>';
      }).join('') + '</div>' : '<div class="empty small">No open tender matches your profile today. <a class="link" href="#/start">Widen your area or job size</a> or <a class="link" href="#/find">see all open work</a>.</div>';
      left += '<a class="vall" href="#/find"><span>Find more work</span>' + I('chev', 'chev') + '</a>';
      var counts = {}; tracked.forEach(function (id) { var k = s[id].status || ''; counts[k] = (counts[k] || 0) + 1; });
      var right = '<div class="sechead"><h2>My bids</h2>' + BS.prov('you', 'Your entries') + '</div>' + (tracked.length ? '<a class="card tight bidsum" href="#/bids">' + BS.BID_STATUS.filter(function (x) { return counts[x[0]]; }).map(function (x) { return '<span class="bs-row"><span class="grow">' + esc(x[1]) + '</span><b>' + counts[x[0]] + '</b></span>'; }).join('') + '</a>'
        : '<div class="empty small">Nothing tracked yet. Tap the bookmark on any tender to track it here.</div>');
      right += '<div class="sechead"><h2>Recent comparable awards</h2>' + BS.prov('pub') + '</div>';
      right += aw.length ? '<div class="stack tight">' + aw.map(function (x) { return '<a class="trow one" href="#/award/' + BS.id(x.id) + '">' + I('frame', 'ico') + '<span class="grow"><b class="clip">' + esc(x.title) + '</b><span class="s2 clip">' + esc(x.regions.join(', ')) + ' | Award: ' + BS.money(x.value) + ' | ' + esc((x.suppliers[0] || 'Winner not named')) + '</span></span>' + I('chev', 'chev') + '</a>'; }).join('') + '</div>'
        : '<div class="empty small">No award with a published value for your trades and area yet.</div>';
      if (ser) {
        var pts = ser.points, last = pts[pts.length - 1], prev = pts[pts.length - 2] || last, up = last[1] > prev[1], flat = last[1] === prev[1];
        right += '<div class="sechead"><h2>Materials watch</h2><a class="tag outline xs" href="' + esc(ser.url || '#/sources') + '" target="_blank" rel="noopener">Official index</a></div>' +
          '<a class="trow one" href="#/costs?s=' + BS.id(ser.id) + '">' + I('tube', 'ico y') + '<span class="grow"><b class="clip">' + esc(BS.seriesName(ser)) + '</b><span class="s2 clip">Index ' + last[1] + ', ' + BS.date(last[0]) + ' (' + esc(ser.base || '') + ')' + (last[2] ? ', provisional' : '') + '</span></span>' +
          '<span class="trend ' + (flat ? '' : up ? 'up' : 'dn') + '">' + (flat ? 'No change' : I(up ? 'up' : 'dn', 'ico-xs') + (up ? 'Up' : 'Down')) + '<small>vs. last update</small></span>' + I('chev', 'chev') + '</a>';
      }
      return out + '<div class="dgrid"><section>' + left + '</section><section>' + right + alertsBtn() + '</section></div>' + BS.usedBonus();
    },
    mount: function (el) {
      if (BS.ex) return;
      BS.mountAsk(el);
      function keep() {
        var p = BS.prefs(), t = el.querySelector('#h-trade').value, a = el.querySelector('#h-area').value;
        p.trades = t ? [t].concat(p.trades.filter(function (x) { return x !== t; })).slice(0, 3) : [];
        if (a !== (p.areas[0] || '')) { p.home = a; p.reach = a ? 'region' : 'uk'; p.areas = a ? [a] : []; }
        BS.savePrefs(p); BS.redraw(true);
      }
      el.querySelector('#h-trade').addEventListener('change', keep);
      el.querySelector('#h-area').addEventListener('change', keep);
    }
  });
  function statTiles(n) {
    return '<div class="stats3"><a class="stat hl" href="#/find?new=1">' + I('clipboard', 'ico y') + '<span><span class="l">New tenders</span><b>' + n[0] + '</b></span></a>' +
      '<a class="stat" href="#/find?closing=1">' + I('clock') + '<span><span class="l">Closing soon</span><b>' + n[1] + '</b></span></a>' +
      '<a class="stat" href="#/bids">' + I('bookmark') + '<span><span class="l">My bids</span><b>' + n[2] + '</b></span></a></div>';
  }
  function alertsBtn() { return '<a class="btn y block upd" href="#/alerts">' + I('bell') + '<span class="grow">Update my alerts</span>' + I('chev') + '</a>'; }

  // ── find tenders ──
  var tenderSeg = function (cur) { return function () { return '<div class="tseg">' + BS.seg([['/find', 'List'], ['/find/map', 'Map by region'], ['/find/filters', 'All filters']], cur, 'three') + '</div>'; }; };
  var TENDER_RE = /^\/tender\/[^/]+$/;
  BS.route('/find', {
    title: 'Find work', tab: 'find', tabs: tenderSeg('/find'), cls: 'find',
    split: { allow: [TENDER_RE], empty: 'No tender to show with these filters.', first: function (ctx) { if (BS.ex) return '/tender/example'; var r = BS.page(apply(filters()), ctx, 20).rows[0]; return r ? '/tender/' + BS.id(r.id) : ''; } },
    view: function (ctx) {
      var f = filters();
      if (ctx.query['new']) { f.isNew = true; setFilters(f); BS.go('/find'); return null; }
      if (ctx.query.closing) { f.deadline = '14'; f.sort = 'closing'; setFilters(f); BS.go('/find'); return null; }
      var ex = BS.ex, rows = ex ? [] : apply(f), pg = BS.page(rows, ctx, 20);
      var size = (f.min || f.max) ? (f.min || '0') + '-' + (f.max || '') : '', sizes = SIZES.slice();
      if (size && !SIZES.some(function (s) { return s[0] === size; })) sizes.push([size, (f.min ? BS.moneyShort(f.min) : '£0') + ' – ' + (f.max ? BS.moneyShort(f.max) : 'any')]);
      var extra = Math.max(0, f.trades.length - 1) + Math.max(0, f.regions.length - 1) + (f.kind ? 1 : 0);
      var out = BS.head('Find work', BS.dataTag({ i: true })) + '<p class="lede">Open UK public-sector tenders for construction and trade work, from Find a Tender and Contracts Finder.</p>' +
        '<form id="sf" class="srow" role="search"><div class="search grow">' + I('search') + '<input class="field" id="q" type="search" enterkeyhint="search" placeholder="Search tenders (e.g. roof, fit-out, repairs)" value="' + esc(ex ? '' : f.q) + '" aria-label="Search tenders"></div><button class="btn y" type="submit">Search</button></form>' +
        '<div class="grid-3 fgrid">' +
        '<select class="field slim' + (!ex && f.trades.length ? ' set' : '') + '" id="f-trade" aria-label="Trade">' + (ex ? '<option>Trade</option>' : BS.tradeOptions(f.trades[0], 'Trade')) + '</select>' +
        '<select class="field slim' + (!ex && f.regions.length ? ' set' : '') + '" id="f-area" aria-label="Area">' + (ex ? '<option>Area</option>' : BS.regionOptions(f.regions[0], 'Area', true)) + '</select>' +
        '<select class="field slim' + (!ex && size ? ' set' : '') + '" id="f-size" aria-label="Contract size">' + (ex ? '<option>Contract size</option>' : BS.options(sizes, size, 'Contract size')) + '</select>' +
        '<select class="field slim' + (!ex && f.deadline ? ' set' : '') + '" id="f-dead" aria-label="Deadline">' + (ex ? '<option>Deadline</option>' : BS.options(DEADS, f.deadline, 'Deadline')) + '</select>' +
        '<label class="check boxf"><span>New</span><input type="checkbox" id="f-new"' + (!ex && f.isNew ? ' checked' : '') + '></label>' +
        '<label class="check boxf"><span>Has brief</span><input type="checkbox" id="f-brief"' + (!ex && f.hasBrief ? ' checked' : '') + '></label></div>' +
        '<div class="row sortrow"><select class="field slim" id="f-sort" aria-label="Sort">' + BS.options([['relevant', 'Sort: Most relevant'], ['closing', 'Sort: Closing soonest'], ['newest', 'Sort: Newest'], ['value', 'Sort: Highest value']], ex ? 'relevant' : f.sort) + '</select>' +
        '<a class="mapv" href="#/find/map">' + I('map') + '<span>Map by region</span>' + I('chev', 'ico-xs') + '</a></div>';
      if (ex) return out + '<div class="row cnt"><span>3 example tenders</span></div>' + EX.tenders.map(function (t) {
        return tenderCard({ go: '/tender/example', title: t.title, isNew: t.isNew, type: t.type, region: t.region, value: 'See notice', src: '#/sources', brief: '/tender/example/brief' });
      }).join('');
      var closed = BS.data.tenders.filter(function (t) { return !BS.isOpen(t); }).length, abroad = BS.data.tenders.filter(function (t) { return BS.isOpen(t) && t.overseas; }).length;
      var aside = '<p class="tiny muted cntnote" id="cntnote">' + closed + ' closed notice' + (closed === 1 ? ' is' : 's are') + ' not listed.' +
        (abroad ? ' ' + abroad + ' open tender' + (abroad === 1 ? ' is' : 's are') + ' outside the UK' + (f.abroad ? ' and included below. ' : ' and not listed. ') + '<button class="link" type="button" id="abroad">' + (f.abroad ? 'Hide work outside the UK' : 'Show them') + '</button>' : '') + '</p>';
      return out + BS.askBox('find') + '<div class="row cnt"><span>' + rows.length + ' open tender' + (rows.length === 1 ? '' : 's') + '</span>' + ((f.q || f.trades.length || f.regions.length || size || f.deadline || f.isNew || f.hasBrief || f.kind) ? '<button class="link small" id="clear">Clear</button>' : '') +
        '<a class="link small right" href="#/find/filters">' + I('filter', 'ico-xs') + 'All filters' + (extra ? ' (' + extra + ')' : '') + '</a></div>' + aside +
        (rows.length ? pg.rows.map(liveCard).join('') + BS.pager(pg, '/find')
          : '<div class="empty"><b>No open tenders match.</b><br>Try a wider area or fewer filters.<br><br><button class="btn y" id="clear2">Clear all filters</button></div>');
    },
    mount: function (el, ctx) {
      var $ = function (s) { return el.querySelector(s); };
      if (BS.ex) { el.addEventListener('change', function () { BS.toast('Example data: the filters work on the real tenders'); }); $('#sf').addEventListener('submit', function (e) { e.preventDefault(); }); return; }
      BS.mountAsk(el);
      function keep() {
        var f = filters();
        f.q = $('#q').value;
        f.trades = $('#f-trade').value ? [$('#f-trade').value].concat(f.trades.slice(1).filter(function (x) { return x !== $('#f-trade').value; })) : [];
        f.regions = $('#f-area').value ? [$('#f-area').value].concat(f.regions.slice(1).filter(function (x) { return x !== $('#f-area').value; })) : [];
        var s = $('#f-size').value.split('-'); f.min = $('#f-size').value ? (s[0] === '0' ? '' : s[0]) : ''; f.max = $('#f-size').value ? (s[1] || '') : '';
        f.deadline = $('#f-dead').value; f.isNew = $('#f-new').checked; f.hasBrief = $('#f-brief').checked; f.sort = $('#f-sort').value;
        setFilters(f); BS.refilter('/find');
      }
      ['#f-trade', '#f-area', '#f-size', '#f-dead', '#f-new', '#f-brief', '#f-sort'].forEach(function (s) { $(s).addEventListener('change', keep); });
      $('#sf').addEventListener('submit', function (e) { e.preventDefault(); keep(); });
      [$('#clear'), $('#clear2')].forEach(function (b) { if (b) b.addEventListener('click', function () { setFilters({}); BS.refilter('/find'); }); });
      if ($('#abroad')) $('#abroad').addEventListener('click', function () { var f = filters(); f.abroad = !f.abroad; setFilters(f); BS.refilter('/find'); });
      if (ctx.query.focus) $('#q').focus();
    }
  });

  // ── tender filters (the full page) ──
  BS.route('/find/filters', {
    title: 'Tender filters', tab: 'find', tabs: tenderSeg('/find/filters'), cls: 'filters',
    view: function () {
      var f = filters(), ex = BS.ex, X = EX.filters;
      function chips(list, name, label) { return list.map(function (v) { return '<span class="chip outline">' + esc(label(v)) + '<button type="button" ' + (ex ? 'data-example' : 'data-drop="' + name + '" data-v="' + esc(v) + '"') + ' aria-label="Remove ' + esc(label(v)) + '">' + I('x') + '</button></span>'; }).join(''); }
      var trades = ex ? chips(X.trades, 't', String) : chips(f.trades, 'trades', BS.tradeName), regions = ex ? chips(X.regions, 'r', String) : chips(f.regions, 'regions', String);
      return BS.back('/find', 'Find work', BS.dataTag()) + BS.head('Tender filters', '', { caps: true }) + '<p class="lede">Refine the tender list to find relevant opportunities.</p>' +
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
      if (BS.ex) { $('#ff').addEventListener('submit', function (e) { e.preventDefault(); BS.go('/find'); }); $('#clear').addEventListener('click', function () { BS.toast('Example data: filters work on the real tenders'); }); return; }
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
      $('#ff').addEventListener('submit', function (e) { e.preventDefault(); setFilters(read()); BS.go('/find'); });
    }
  });

  // ── tender map: regional totals on the official region outlines. Notices name regions, not sites, so there are no pins. ──
  var SHORT = { 'Yorkshire and the Humber': 'Yorkshire', 'East of England': 'East', 'Northern Ireland': 'N. Ireland', 'East Midlands': 'E. Midlands' };
  /* Where each region's total sits [x, y] in map units, and its label [dx, dy, anchor], so neighbours never collide. */
  var POS = { 'Scotland': [176, 290, 0, 30, 'middle'], 'Northern Ireland': [72, 415, 0, 30, 'middle'], 'North East': [262, 382, 22, 5, 'start'], 'North West': [222, 458, -22, 5, 'end'],
    'Yorkshire and the Humber': [292, 452, 22, 5, 'start'], 'East Midlands': [305, 516, 0, 30, 'middle'], 'West Midlands': [240, 558, 0, 30, 'middle'], 'Wales': [178, 538, -22, 5, 'end'],
    'East of England': [362, 550, 0, 30, 'middle'], 'London': [330, 620, 0, 30, 'middle'], 'South East': [275, 662, 0, 30, 'middle'], 'South West': [192, 662, -22, 5, 'end'] };
  /* counts: region -> number (or text in the example view). Each region is shaded by its total; the total sits in a badge. */
  function drawMap(counts, region, viewOnly) {
    var g = BS.data.regions, nums = Object.keys(counts).map(function (k) { return +counts[k] || 0; }), max = Math.max.apply(null, nums.concat([1]));
    var shade = function (n) { return viewOnly || !n ? 0 : Math.min(4, 1 + Math.floor(3 * (+n) / max)); };
    var out = '<svg class="ukmap" viewBox="0 92 412 652" role="group" aria-label="Map of the UK: open tenders counted by region"><g class="land">' + g.regions.map(function (r) { return '<path class="sh' + shade(counts[r.name]) + (r.name === region ? ' on' : '') + '" d="' + r.d + '"/>'; }).join('') + '</g>';
    out += g.regions.map(function (r) {
      var P = POS[r.name]; if (!P || counts[r.name] == null) return '';
      var x = P[0], y = P[1], on = r.name === region, n = String(counts[r.name]), w = Math.max(30, 12 + n.length * 10);
      var body = '<rect class="rb" x="' + (x - w / 2) + '" y="' + (y - 13) + '" width="' + w + '" height="26" rx="13"/><text class="rn" x="' + x + '" y="' + (y + 5.5) + '" text-anchor="middle">' + esc(n) + '</text>' +
        '<text class="lbl" x="' + (x + P[2]) + '" y="' + (y + P[3]) + '" text-anchor="' + P[4] + '">' + esc(SHORT[r.name] || r.name) + '</text>';
      var label = r.name + ': ' + n + (viewOnly ? '' : ' open tender' + (n === '1' ? '' : 's') + ' (regional total)');
      return viewOnly ? '<g class="rbadge' + (on ? ' on' : '') + '" aria-label="' + esc(label) + '">' + body + '</g>' : '<a class="rbadge' + (on ? ' on' : '') + '" href="#/find/map?r=' + encodeURIComponent(r.name) + '" aria-label="' + esc(label) + '">' + body + '</a>';
    }).join('');
    return out + '</svg>';
  }
  function mapNote(ex) {
    return '<div class="mapnote">' + I('info') + '<span><b>' + (ex ? 'Example layout' : 'Regional totals, not sites') + '</b>' + (ex ? 'Example regions only, no real counts.' : 'Each number counts open tenders naming that region. Notices give regions, not exact sites.') + '</span></div>';
  }
  BS.route('/find/map', {
    title: 'Tender map', tab: 'find', tabs: tenderSeg('/find/map'), needs: ['regions'], cls: 'tmap', wide: true,
    view: function (ctx) {
      var ex = BS.ex, f = filters(), rows = ex ? [] : apply(f).filter(function (t) { return !t.overseas; }), counts = {}, region, here;
      var head = BS.head('Open tenders by region', BS.dataTag({ i: true })) + '<p class="lede">Regional totals, not sites. A tender that names several regions is counted in each of them.</p>' +
        '<form id="ms" class="srow" role="search"><div class="search grow">' + I('pin') + '<input class="field" id="mq" type="search" placeholder="Search area (e.g. Yorkshire, Wales)" aria-label="Search area"></div><button class="btn y" type="submit">Search</button></form>' +
        '<div class="row mtool"><select class="field slim" id="m-trade" aria-label="Trade">' + (ex ? '<option>Trade</option>' : BS.tradeOptions(f.trades[0], 'Trade')) + '</select><a class="btn thin s right" href="#/find">' + I('list') + 'List view</a></div>';
      if (ex) {
        EX.mapPins.forEach(function (p) { counts[p[0]] = '\u2014'; });
        return head + '<div class="mapgrid"><div class="mapbox">' + drawMap(counts, '', true) + mapNote(true) + '</div>' +
          '<section class="sheet"><i class="handle"></i><div class="row shead"><b class="grow">Selected region: North West (England)</b><span class="tiny muted">2 example tenders</span></div>' +
          EX.mapSheet.map(function (t) { return '<a class="sitem" href="#/tender/example">' + (t.isNew ? '<span class="tag new">NEW</span>' : '') + '<span class="grow"><b class="clip">' + t.t + '</b><span class="sub clip">' + t.s + '</span></span><b class="see">See notice ' + I('chev', 'ico-s') + '</b></a>'; }).join('') + '</section></div>';
      }
      var count = function (r) { return rows.filter(function (t) { return t.regions.indexOf(r) >= 0; }).length; };
      BS.data.meta.regions.forEach(function (r) { counts[r] = count(r); });
      region = ctx.query.r || (f.regions[0] && f.regions[0] !== 'England' ? f.regions[0] : '') || BS.data.meta.regions.slice().sort(function (a, b) { return count(b) - count(a); })[0];
      here = rows.filter(function (t) { return t.regions.indexOf(region) >= 0; });
      var wide = rows.filter(function (t) { return t.regions.indexOf('UK-wide') >= 0; });
      var abroad = BS.data.tenders.filter(function (t) { return BS.isOpen(t) && t.overseas; });
      var item = function (t, where) { return '<a class="sitem" href="#/tender/' + BS.id(t.id) + '">' + (BS.isNew(t) ? '<span class="tag new">NEW</span>' : '') + '<span class="grow"><b class="clip">' + esc(t.title) + '</b><span class="sub clip">' + esc(BS.buyerType(t.buyer_kind)) + ' \u2022 ' + esc(where) + ' \u2022 ' + esc(closesShort(t)) + '</span></span><b class="see">See notice ' + I('chev', 'ico-s') + '</b></a>'; };
      var off = '<section class="card offmap" id="offmap"><h3>Not on the map</h3>' +
        '<p class="small" style="margin:6px 0 0"><b>' + wide.length + '</b> open tender' + (wide.length === 1 ? ' names' : 's name') + ' no single region (listed as UK-wide, or the notice does not say). <a class="link" href="#/find">See them in the list</a>.</p>' +
        '<h4 class="small" style="margin:12px 0 0">Outside the UK (' + abroad.length + ') ' + BS.prov('inf') + '</h4>' +
        (abroad.length ? '<p class="tiny muted" style="margin:4px 0 0">The notice text names a place or post abroad. These are left out of the UK map, the UK counts and the price guides.</p>' + abroad.map(function (t) { return item(t, BS.OUTSIDE + ' (' + t.overseas + ')'); }).join('')
          : '<p class="tiny muted" style="margin:4px 0 0">None open today.</p>') + '</section>';
      return head + '<div class="mapgrid"><div><div class="mapbox">' + drawMap(counts, region) + mapNote(false) + '</div>' +
        '<p class="tiny dim" style="margin:6px 0 0">' + esc(BS.data.regions.credit) + '</p></div><div>' +
        '<section class="sheet" id="sheet"><i class="handle"></i><div class="row shead"><b class="grow">Selected region: ' + esc(BS.regionLabel(region)) + '</b><span class="tiny muted">' + here.length + ' open tender' + (here.length === 1 ? '' : 's') + '</span></div>' +
        (here.length ? here.slice(0, 12).map(function (t) { return item(t, region); }).join('') + (here.length > 12 ? '<p class="tiny muted" style="margin:8px 0 0">Showing 12 of ' + here.length + '. <a class="link" href="#/find">Open the list</a> for all of them.</p>' : '')
          : '<p class="muted small" style="margin:10px 0 0">No open tenders here with the current filters.</p>') + '</section>' + off + '</div></div>';
    },
    mount: function (el) {
      var f = filters();
      el.querySelector('#ms').addEventListener('submit', function (e) {
        e.preventDefault();
        var q = el.querySelector('#mq').value.trim().toLowerCase(); if (!q) return;
        var hit = BS.data.meta.regions.filter(function (r) { return r.toLowerCase().indexOf(q) >= 0 || (SHORT[r] || '').toLowerCase().indexOf(q) >= 0; })[0];
        if (!hit) { BS.toast('No UK region matches \u201c' + q + '\u201d'); return; }
        if (BS.ex) { BS.toast('Example data: the map search works on the real tenders'); return; }
        BS.go('/find/map?r=' + encodeURIComponent(hit));
      });
      el.querySelector('#m-trade').addEventListener('change', function (e) { if (BS.ex) return; f.trades = e.target.value ? [e.target.value] : []; setFilters(f); BS.redraw(true); });
    }
  });

  // ── one tender ──
  function tender(ctx) { return BS.byId('tenders', ctx.params.id); }
  function missing() { return BS.back('/find', 'Find work') + '<div class="empty"><b>This tender is no longer listed.</b><br>It may have closed or been withdrawn.</div>'; }
  function sentences(text, most) { return (String(text || '').match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g) || []).map(function (s) { return s.trim(); }).filter(function (s) { return s.length > 12; }).slice(0, most); }
  function bullets(list) { return '<ul class="dots">' + list.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul>'; }
  var tenderFrame = { tab: 'find' };
  /* A brief's "what to prepare" can be text, a list, or a set of named lists (documents, insurance, accreditations).
     Each becomes plain lines of text, so an object is never printed as "[object Object]". */
  var PREP_LABEL = { documents: 'Documents', insurance: 'Insurance', accreditations: 'Accreditations', experience: 'Experience', other: 'Other' };
  function textOf(v) {
    if (v == null) return '';
    if (typeof v === 'string' || typeof v === 'number') return String(v).trim();
    if (Array.isArray(v)) return v.map(textOf).filter(Boolean).join('; ');
    if (typeof v === 'object') return Object.keys(v).map(function (k) { var x = textOf(v[k]); return x ? (PREP_LABEL[k] || k.charAt(0).toUpperCase() + k.slice(1).replace(/_/g, ' ')) + ': ' + x : ''; }).filter(Boolean).join('; ');
    return '';
  }
  BS.prepareLines = function (prep) {
    if (prep == null) return [];
    if (typeof prep === 'string') return prep.trim() ? [prep.trim()] : [];
    if (Array.isArray(prep)) return prep.map(textOf).filter(Boolean);
    if (typeof prep === 'object') {
      var out = [];
      Object.keys(prep).forEach(function (k) {
        var v = prep[k], label = PREP_LABEL[k] || k.charAt(0).toUpperCase() + k.slice(1).replace(/_/g, ' ');
        (Array.isArray(v) ? v : [v]).map(textOf).filter(Boolean).forEach(function (line) { out.push(k === 'documents' ? line : label + ': ' + line); });
      });
      return out;
    }
    return [textOf(prep)].filter(Boolean);
  };
  function eligCard(t, isEx) {
    if (isEx) return '<section class="card elig"><div class="elig-head"><h3>Can you bid?</h3>' + BS.eligBadge('check') + '</div><p class="small muted" style="margin:8px 0 0">Example tender: real tenders are checked against your saved trades, area and job size.</p></section>';
    var p = BS.prefs(), e = BS.eligibility(t, p);
    return '<section class="card elig" id="elig"><div class="elig-head"><h3>Can you bid?</h3>' + BS.eligBadge(e.overall) + '</div>' +
      (BS.hasProfile(p) ? '' : '<p class="small" style="margin:8px 0 0">Save your trades, area and job size to check tenders against them. <a class="link y" href="#/start">Set up in 3 steps</a></p>') +
      '<div style="margin-top:6px">' + e.rows.map(function (r) { return '<div class="elig-row"><span class="k">' + esc(r.k) + '</span>' + BS.eligBadge(r.s, true, true) + '<span class="why">' + esc(r.why) + (r.src ? ' ' + BS.prov(r.src) : '') + (r.src2 ? ' ' + BS.prov(r.src2) : '') + '</span></div>'; }).join('') + '</div>' +
      '<p class="tiny muted" style="margin:6px 0 0">Checked only against what the notice publishes and what you saved. Bidly does not check insurance, accreditations, experience or financial standing: they are in the tender pack.</p></section>';
  }
  function portalNote(url, where) {
    return '<div class="portal-note">' + I('info') + '<span>Bidly does not submit bids to procurement portals. You bid through the buyer\u2019s own portal, as the notice says. ' +
      '<a class="link y" href="' + esc(url) + '"' + (/^http/.test(url) ? ' target="_blank" rel="noopener"' : '') + '>Open the official notice' + (where ? ' on ' + where : '') + '</a></span></div>';
  }
  BS.route('/tender/:id', Object.assign({
    title: function (ctx) { var t = tender(ctx); return t ? t.title : ctx.params.id === 'example' ? 'Tender details' : 'Tender'; }, cls: 'tdetail',
    view: function (ctx) {
      var X = EX.tender, t = tender(ctx), isEx = ctx.params.id === 'example';
      if (!t && !isEx) return missing();
      var m = isEx ? { title: X.title, tag: '<span class="tag yellow">Example tender</span>', type: X.buyerType, region: X.region, deadline: X.deadline, scope: X.scope, reqs: X.reqs, inf: [],
        docs: X.docs.map(function (d) { return '<a href="#/sources" data-example="Example document: the real tender pack is on the source notice">' + I('page') + '<span class="grow">' + esc(d) + '</span>' + I('download') + '</a>'; }).join(''), src: '#/sources', id: 'example', where: '' } : null;
      if (!m) {
        var reqs = [], b = t.brief, open = BS.isOpen(t), where = t.source === 'fts' ? 'Find a Tender' : 'Contracts Finder';
        if (t.method) reqs.push('How it is run: ' + t.method + '.');
        if (t.sme === true) reqs.push('The buyer marks this as suitable for small and medium firms.');
        if (t.lots > 1) reqs.push('Split into ' + t.lots + ' lots. You can bid for the ones that suit you.');
        var inf = b && b.prepare ? BS.prepareLines(b.prepare) : [];
        var scope = sentences(t.description, 5);
        m = { title: t.title, tag: '<span class="tag yellow">' + (open ? (BS.left(t).cls === 'urgent' ? 'Closing soon' : 'Open tender') : 'Closed') + '</span>', type: BS.buyerTypeLong(t.buyer_kind), region: t.overseas ? BS.OUTSIDE + ' (' + t.overseas + '). The notice text mentions \u201c' + t.overseasWhy + '\u201d; the region it lists (' + (t.noticeRegions || []).join(', ') + ') is likely the buyer\u2019s UK address.' : t.regions.map(function (r) { return BS.ENGLAND.indexOf(r) >= 0 ? 'England (' + r + ')' : r; }).join(', '),
          deadline: t.deadline ? BS.dateTime(t.deadline) + ' (' + BS.left(t).text.split(' \u00b7 ')[0].toLowerCase() + ')' : 'Not given (see notice)', scope: scope.length ? scope : ['The notice gives no description. The source notice has the full pack.'], reqs: reqs, inf: inf,
          buyer: '<div class="meta">' + I('bank') + '<span><b>Buyer:</b> <a class="link" href="#/buyer/' + BS.id(t.buyer_id) + '">' + esc(t.buyer) + '</a></span></div>',
          docs: '<a href="' + esc(t.url) + '" target="_blank" rel="noopener">' + I('page') + '<span class="grow">Tender pack and documents (on ' + where + ')</span>' + I('ext') + '</a>',
          value: '<div class="meta">' + I('coins') + '<span><b>Value:</b> ' + (t.value ? BS.money(t.value) + ' (buyer\u2019s estimate)' : 'Not published (see notice)') + '</span></div>', src: t.url, id: t.id, saved: BS.isSaved(t.id), where: where };
      }
      var href = '/tender/' + BS.id(m.id), P = isEx ? '' : ' ' + BS.prov('pub', 'From the notice');
      var reqHtml = (m.reqs.length ? bullets(m.reqs) : '') + (m.inf.length ? '<p class="small" style="margin:10px 0 4px"><b>From Bidly\u2019s brief</b> ' + BS.prov('inf') + '</p>' + bullets(m.inf) : '') +
        (!m.reqs.length && !m.inf.length ? '<p class="small muted">The notice lists no requirements. They are in the tender pack on the source notice.</p>' : '<p class="tiny muted" style="margin:6px 0 0">The full requirements are in the tender pack on the official notice.</p>');
      var shut = !isEx && !BS.isOpen(t) ? '<div class="portal-note closed-note">' + I('clock') + '<span><b>Closed.</b> The deadline (' + esc(BS.dateTime(t.deadline)) + ') has passed. It is not counted as open work and is not listed in Find work.</span></div>' : '';
      return BS.back('/find', 'Find work') + '<h1 class="ptitle">Tender details</h1>' + shut +
        '<article class="card tdet"><div class="row top-align"><h2 class="grow">' + esc(m.title) + '</h2>' + m.tag + '</div>' + (isEx ? '' : '<p class="tiny" style="margin:6px 0 0">' + BS.prov('pub', 'Published facts from ' + m.where) + '</p>') + (m.buyer || '') +
        '<div class="meta">' + I('building') + '<span><b>Buyer type:</b> ' + esc(m.type) + '</span></div><div class="meta">' + I('pin') + '<span><b>Region:</b> ' + esc(m.region) + (t && t.overseas ? ' ' + BS.prov('inf') : '') + '</span></div>' +
        '<div class="meta">' + I('cal') + '<span><b>Deadline:</b> ' + esc(m.deadline) + '</span></div>' + (m.value || '') +
        eligCard(t, isEx) +
        '<hr class="rule"><h3 class="sec">Scope (summary)' + P + '</h3>' + bullets(m.scope) + '<hr class="rule"><h3 class="sec">Key requirements' + P + '</h3>' + reqHtml +
        '<hr class="rule"><h3 class="sec">Documents</h3><div class="docs">' + m.docs + '</div>' +
        BS.infoRow(m.src, 'Source notice', '', { u: true, nochev: true, cls: 'srcn' }) + portalNote(m.src, m.where) +
        '<div class="row tbtns"><button class="btn save' + (m.saved ? ' line-y' : '') + '" ' + (isEx ? 'data-example="Example tender: save a real one from Find work"' : 'data-save="' + esc(m.id) + '"') + ' aria-pressed="' + !!m.saved + '">' + I('bookmark') + (m.saved ? 'In My bids' : 'Track in My bids') + '</button><a class="btn y grow" href="#' + href + '/brief">View bid brief ' + I('arrow') + '</a></div></article>' +
        '<div class="list" style="margin-top:12px"><a href="#' + href + '/ask">' + I('chat') + '<span class="grow"><b>Ask about this tender</b><span class="sub">Quick answers from the notice</span></span>' + I('chev', 'chev') + '</a>' +
        '<a href="#/costs/estimate' + (isEx ? '' : '?t=' + BS.id(m.id)) + '">' + I('calc') + '<span class="grow"><b>Price it up</b><span class="sub">Start a cost estimate for this job</span></span>' + I('chev', 'chev') + '</a></div>';
    }
  }, tenderFrame));

  // ── bid brief ──
  function comparable(t) {
    var all = BS.data.awards.filter(function (a) { return a.counted && !a.overseas && a.trades.some(function (x) { return t.trades.indexOf(x) >= 0; }); });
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
        var b = t.brief, c = comparable(t), vals = t.overseas ? [] : c.list.map(function (a) { return a.value; }), enough = vals.length >= 8;
        kept = (BS.get('briefs', []) || []).indexOf(t.id) >= 0;
        var wins = b && b.similar_wins && b.similar_wins.length ? b.similar_wins.map(function (w) { return { title: w.title, sub: w.firm, value: w.value, href: w.link, ext: true }; })
          : t.overseas ? [] : c.list.slice(0, 3).map(function (a) { return { title: a.title, sub: a.regions.map(regionWords).join(', ') + ' · ' + BS.date(a.date), value: a.value, href: '#/award/' + BS.id(a.id) }; });
        var extra = '';
        var basis = '<p class="tiny muted ourread-basis" style="margin:4px 0 6px">' + BS.prov('inf') + ' Bidly\u2019s read' + (b && b.researched ? ', written ' + BS.date(b.researched) : '') + ', from the notice and past public awards. It is an opinion, not from the notice: check the tender pack.</p>';
        if (b) extra += '<hr class="rule"><div class="row"><h3 class="grow sec">Our read</h3><span class="tag ' + (b.bid_or_skip === 'bid' ? 'green' : 'outline') + '">' + (b.bid_or_skip === 'bid' ? 'Worth a bid' : b.bid_or_skip === 'skip' ? 'Probably skip' : 'Your call') + '</span></div>' + basis +
          '<p style="margin:6px 0"><b>' + esc(b.summary || '') + '</b></p><p class="muted small" style="margin:0">' + esc(b.reason || '') + '</p>' + (b.angle ? '<p class="small" style="margin:8px 0 0"><b>Angle:</b> ' + esc(b.angle) + '</p>' : '');
        if (b && b.likely_bidders && b.likely_bidders.length) extra += '<hr class="rule"><h3 class="sec">Who you may be up against ' + BS.prov('inf') + '</h3>' + '<ul class="dots">' + b.likely_bidders.map(function (x) { return '<li><b>' + esc(x.firm) + '</b>: ' + esc(x.why || '') + '</li>'; }).join('') + '</ul><p class="tiny muted">Inferred by Bidly from past public awards for similar work. Not a prediction of who will bid.</p>';
        m = { title: t.title, type: BS.buyerTypeLong(t.buyer_kind), region: t.regions.map(regionWords).join(', '), id: t.id,
          range: enough ? BS.moneyShort(quart(vals, 0.25)) + ' to ' + BS.moneyShort(quart(vals, 0.75)) : '£— to £—', pill: t.overseas ? 'Not shown: the work is outside the UK' : enough ? 'Middle half of ' + vals.length + ' past awards' : 'Not enough published data',
          comps: wins.length ? wins.map(function (w) { return '<a href="' + esc(w.href) + '"' + (w.ext ? ' target="_blank" rel="noopener"' : '') + '>' + I('building') + '<span class="grow"><b class="clip2">' + esc(w.title) + '</b><span class="sub clip">' + esc(w.sub || '') + '</span></span><span class="aw">Award: ' + BS.moneyShort(w.value) + '</span>' + I('chev', 'chev') + '</a>'; }).join('') : '',
          caption: t.overseas ? 'No UK comparison: the work appears to be outside the UK.' : 'Past awards for similar work' + (c.local ? ' in the same region' : ' across the UK') + ' (published figures, not a price quote). Work outside the UK is left out.',
          assumptions: ['The range is the middle half of ' + (enough ? vals.length + ' ' : '') + 'past award values for ' + (t.trades.map(BS.shortTrade).join(', ') || 'this work') + (c.local ? ' in ' + t.regions.join(', ') : ' across the UK') + '.',
            'Framework ceilings and one-off very large awards are left out, because they are not what one job pays.', 'Scope, specification, access and programme can vary. Price from the tender pack.',
            t.value ? 'The buyer\u2019s own estimate for this tender is ' + BS.money(t.value) + '.' : 'The buyer gives no estimate for this tender.'],
          src: t.url, extra: extra };
      }
      var href = '/tender/' + BS.id(m.id);
      return BS.back('/find', 'Find work') + '<h1 class="ptitle">Bid brief</h1><article class="card bbrief">' +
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
    title: 'Ask about this tender', tab: 'find', cls: 'ask',
    view: function (ctx) {
      var t = tender(ctx), isEx = ctx.params.id === 'example';
      if (!t && !isEx) return missing();
      var q = ctx.query.q || '', a = q && t ? answer(t, q) : null, href = '/tender/' + BS.id(isEx ? 'example' : t.id);
      var rows = isEx ? EX.ask : [['Title', t.title], ['Region', t.overseas ? BS.regionsLabel(t.regions, t) : t.regions.join(', ') + ' (UK)'], ['Trade(s)', t.trades.map(BS.shortTrade).join(', ') || '—'], ['Contract size', t.value ? BS.money(t.value) : 'See notice'], ['Deadline', t.deadline ? BS.dateTime(t.deadline) : 'Not given']];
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
    title: 'My tender alerts', tab: 'bids', cls: 'alerts', wide: true,
    view: function () {
      var ex = BS.ex, X = EX.alerts, p = BS.prefs();
      var hits = ex ? [] : BS.data.tenders.filter(function (t) { var d = BS.daysTo(t.deadline); return BS.isOpen(t) && BS.matches(t, p) && (!p.window || d == null || d <= +p.window); });
      var sizes = [['', 'Any'], ['10000', '£10,000'], ['25000', '£25,000'], ['50000', '£50,000'], ['100000', '£100,000'], ['250000', '£250,000'], ['500000', '£500,000'], ['1000000', '£1,000,000'], ['5000000', '£5,000,000']];
      var chips = ex ? X.trades.map(function (t) { return '<span class="chip yellow">' + t + '<button type="button" data-example aria-label="Remove ' + t + '">' + I('x') + '</button></span>'; }).join('')
        : p.trades.map(function (t) { return '<span class="chip yellow">' + esc(BS.shortTrade(t)) + '<button type="button" data-drop="' + esc(t) + '" aria-label="Remove ' + esc(BS.shortTrade(t)) + '">' + I('x') + '</button></span>'; }).join('');
      var freq = ex ? X.freq : p.frequency;
      var line1 = ex ? 'Roofing, Groundworks, Electrical • England •' : (p.trades.map(BS.shortTrade).join(', ') || 'All trades') + ' • ' + (p.areas[0] || 'All of the UK') + ' •';
      var line2 = ex ? '£10,000 – £250,000 • Deadlines in next 30 days' : (p.min || p.max ? (p.min ? BS.money(p.min) : '£0') + ' – ' + (p.max ? BS.money(p.max) : 'any size') : 'Any size') + ' • ' + (p.window ? 'Deadlines in next ' + p.window + ' days' : 'Any deadline');
      return BS.back('/bids', 'My bids') + BS.head('My tender alerts', BS.dataTag()) + '<p class="lede i">' + (ex ? 'Get email alerts for new construction tenders that match your trade, area and preferences.' : 'Choose what counts as a match. Matches show on Home and in Find work.') + '</p>' +
        (ex ? '' : '<div class="portal-note unavail" id="alerts-off">' + I('info') + '<span><b>Email alerts: not available yet.</b> Bidly does not send alert emails from this app yet, so the email settings below are switched off. Your trades, areas, sizes and deadline window are saved and used now.</span></div>') +
        '<div class="agrid"><div class="amain"><form id="af" class="card aform">' +
        '<div class="fgroup"><h3>Trades <span class="small muted" style="font-weight:400">(select up to 3)</span></h3><div class="multi">' + (chips || '<span class="ph">All trades</span>') + I('down', 'chevr') +
        (!ex && p.trades.length < 3 ? '<select class="addsel" id="add-trade" aria-label="Add a trade">' + BS.tradeOptions('', 'Add a trade') + '</select>' : '') + '</div></div>' +
        '<div class="fgroup"><h3>Areas</h3><div class="search">' + I('pin') + '<select class="field" id="area">' + (ex ? '<option>' + X.area + '</option>' : BS.regionOptions(p.areas[0], 'All of the UK', true)) + '</select></div></div>' +
        '<div class="fgroup"><h3>Contract size range (GBP)</h3><div class="row sizes"><select class="field" id="min" aria-label="From">' + (ex ? '<option>' + X.min + '</option>' : BS.options(sizes, p.min)) + '</select><span>to</span><select class="field" id="max" aria-label="To">' + (ex ? '<option>' + X.max + '</option>' : BS.options(sizes, p.max)) + '</select></div></div>' +
        '<div class="fgroup cols"><div><h3>Email frequency' + (ex ? '' : ' <span class="tag outline xs">Not available yet</span>') + '</h3><div class="radios"><label class="radio' + (ex ? '' : ' off') + '"><input type="radio" name="freq" value="weekly"' + (freq === 'weekly' ? ' checked' : '') + (ex ? '' : ' disabled') + '>Weekly</label><label class="radio' + (ex ? '' : ' off') + '"><input type="radio" name="freq" value="daily"' + (freq === 'daily' ? ' checked' : '') + (ex ? '' : ' disabled') + '>Daily</label></div></div><i class="vline"></i>' +
        '<div><h3>Deadline window</h3><select class="field" id="win">' + (ex ? '<option>' + X.window + '</option>' : BS.options([['14', 'Next 14 days'], ['30', 'Next 30 days'], ['60', 'Next 60 days'], ['', 'Any time']], p.window)) + '</select></div></div>' +
        '<label class="tglpanel' + (ex ? '' : ' off') + '"><span class="grow"><b>Only send matched alerts</b><span class="sub">' + (ex ? 'Receive emails only for tenders that match all of your selected preferences.' : 'Not available yet: no alert emails are sent.') + '</span></span>' + BS.toggle('only', ex || p.matchedOnly, ex ? '' : ' disabled').replace('class="switch"', 'class="switch lg"') + '</label></form></div><aside class="aside">' +
        '<section class="card mailprev"><div class="row top-align">' + I('mail', 'ico y') + '<span><b>' + (ex ? 'Example email preview' : 'Your matches today') + '</b><span class="sub">' + (ex ? 'How your alert email could look:' : 'What an alert would hold. Nothing is emailed yet.') + '</span></span></div>' +
        '<div class="inbox"><div class="row top-align"><b class="grow">' + (ex ? 'New matched tenders – 3 opportunities' : hits.length ? 'New matched tenders – ' + hits.length + ' opportunit' + (hits.length === 1 ? 'y' : 'ies') : 'No matched tenders today') + '</b>' + BS.dataTag() + '</div>' +
        '<p class="small muted" style="margin:6px 0 0">' + esc(line1) + '<br>' + esc(line2) + '</p>' +
        (ex ? '' : hits.slice(0, 3).map(function (t) { return '<a class="small link" style="display:block;margin-top:6px" href="#/tender/' + BS.id(t.id) + '">' + esc(t.title) + '</a>'; }).join('')) + '</div></section>' +
        BS.sourceRow('Source notice', ex ? 'Tenders are example data for illustration only.' : 'Tenders come from Find a Tender and Contracts Finder.') +
        '<button class="btn y block savep" type="submit" form="af">' + I('save') + 'Save preferences</button>' +
        (ex ? '' : '<p class="tiny muted center" style="margin:10px 0 0">' + (BS.get('email', '') ? 'Saved email: ' + esc(BS.get('email', '')) + '. No alert emails are sent yet.' : 'No alert emails are sent yet. <a class="link" href="#/join">Create a free account</a> to keep these settings on every device.') + '</p>') + '</aside></div>';
    },
    mount: function (el) {
      var $ = function (s) { return el.querySelector(s); };
      if (BS.ex) { $('#af').addEventListener('submit', function (e) { e.preventDefault(); BS.toast('Example data: nothing is saved'); }); return; }
      function read() {
        var p = BS.prefs(), ar = $('#area').value; if (ar !== (p.areas[0] || '')) p.areas = ar ? [ar] : []; p.min = $('#min').value; p.max = $('#max').value;
        p.window = $('#win').value; return p;
      }
      el.addEventListener('change', function (e) {
        var p = read();
        if (e.target.id === 'add-trade' && e.target.value && p.trades.indexOf(e.target.value) < 0) p.trades.push(e.target.value);
        if (p.min && p.max && +p.min > +p.max) { var x = p.min; p.min = p.max; p.max = x; }
        if (e.target.id === 'area') { p.home = p.areas[0] || ''; p.reach = p.home ? 'region' : 'uk'; }
        BS.savePrefs(p); BS.redraw(true);
      });
      el.addEventListener('click', function (e) {
        var d = e.target.closest('[data-drop]'); if (!d) return;
        var p = read(); p.trades = p.trades.filter(function (t) { return t !== d.getAttribute('data-drop'); }); BS.savePrefs(p); BS.redraw(true);
      });
      $('#af').addEventListener('submit', function (e) {
        e.preventDefault(); BS.savePrefs(read());
        BS.toast('Preferences saved' + (BS.auth && BS.auth.signedIn() ? ' to your account' : ' on this device'));
      });
    }
  });

  // ── my bids: tenders the visitor tracks, with the status they set, their shortlist and their alerts ──
  function savedCard(m) {
    return '<article class="card scard"><div class="row top-align"><span class="itile">' + I(m.icon) + '</span><div class="grow"><div class="row top-align"><h3 class="grow">' + (m.href ? '<a class="plain" href="' + m.href + '">' + esc(m.title) + '</a>' : esc(m.title)) + '</h3><span class="tag ' + (m.closed ? 'outline' : 'green') + '">' + m.status + '</span></div>' +
      '<div class="sm-line">' + I('pin') + '<span>' + esc(m.region) + '</span></div><div class="sm-line">' + I('layers') + '<span>' + esc(m.trade) + '</span></div><div class="sm-line">' + I('coins') + '<span>' + esc(m.value) + '</span></div></div></div>' +
      '<label class="bstatus"><span class="small">Your status ' + BS.prov('you') + '</span><select class="field slim' + (m.bid ? ' set' : '') + '" ' + m.statusAttr + ' aria-label="Your bid status">' + BS.options(BS.BID_STATUS, m.bid || '') + '</select></label>' +
      '<div class="dstrip">' + I('cal') + '<span class="grow">' + esc(m.deadline) + '</span><i class="vsep"></i><button class="shl' + (m.short ? ' on' : '') + '" ' + m.shortAttr + ' aria-pressed="' + !!m.short + '">' + I('bookmark') + 'Shortlist: ' + (m.short ? 'Yes' : 'No') + '</button></div>' +
      '<div class="grid-2 sbtns"><a class="btn y" href="' + m.brief + '">' + I('ext') + 'Open bid brief</a><button class="btn" ' + m.removeAttr + '>' + I('trash') + 'Stop tracking</button></div>' + (m.foot || '') + '</article>';
  }
  function alertsCard() {
    var p = BS.prefs(), email = BS.get('email', '');
    return '<section class="card alsum"><div class="row"><h3 class="grow">Tender alerts</h3>' + BS.prov('you', 'Your settings') + '</div>' +
      '<p class="small" style="margin:6px 0 4px">' + esc(BS.profileLine(p)) + '</p><p class="small muted" style="margin:0 0 10px">' + 'Alert emails are not available yet, so nothing is sent' + (email ? ' to ' + esc(email) : '') + '. Matches show on Home.' + '</p>' +
      '<div class="row wrap"><a class="btn y s" href="#/alerts">' + I('bell') + 'Edit alerts</a>' + (email ? '' : '<a class="btn thin s" href="#/join">Create free account</a>') + '</div></section>';
  }
  BS.route('/bids', {
    title: 'My bids', tab: 'bids', cls: 'saved bids', wide: true,
    view: function (ctx) {
      var head = BS.head('My bids', BS.dataTag({ live: 'Your entries' })) + '<p class="lede">Tenders you track, with the status you set yourself. Bidly never changes your status and never submits a bid for you.</p>';
      var pills = function (n, view) {
        return '<div class="pills3 four">' + [['all', 'All', n.all], ['short', 'Shortlist', n.short], ['soon', 'Closing soon', n.soon], ['arch', 'Archived', n.arch]].map(function (x) {
          return '<a href="#/bids' + (x[0] === 'all' ? '' : '?v=' + x[0]) + '"' + (view === x[0] ? ' aria-current="page"' : '') + (BS.ex && x[0] !== 'all' ? ' data-example' : '') + '>' + x[1] + ' (' + x[2] + ')</a>'; }).join('') + '</div>';
      };
      if (BS.ex) {
        return head + '<div class="bids-grid"><section>' + pills({ all: 3, short: 1, soon: 2, arch: 0 }, 'all') +
          EX.saved.map(function (s, i) { return savedCard({ icon: s.icon, title: s.title, status: 'Example', region: s.region, trade: s.trade, value: s.value, deadline: s.deadline, short: s.short, bid: ['reviewing', 'preparing', ''][i], statusAttr: 'data-example="Example data: set a status on a real tender you track"', shortAttr: 'data-example', removeAttr: 'data-example', brief: '#/tender/example/brief', href: '#/tender/example' }); }).join('') +
          BS.sourceRow('Source details', 'Tender details are example data for illustration only.') + '</section><aside>' + alertsCard() + '</aside></div>';
      }
      var s = BS.saved(), view = ctx.query.v || 'all', briefs = BS.get('briefs', []) || [];
      var all = Object.keys(s).map(function (id) { return { t: BS.byId('tenders', id), m: s[id], id: id }; });
      var live = all.filter(function (x) { return !x.m.archived; }), arch = all.filter(function (x) { return x.m.archived; });
      var soon = live.filter(function (x) { var d = x.t && BS.daysTo(x.t.deadline); return d != null && d >= 0 && d <= 14; }), short = live.filter(function (x) { return x.m.shortlist; });
      var rows = view === 'soon' ? soon : view === 'arch' ? arch : view === 'short' ? short : live;
      rows.sort(function (a, b) { return ((a.t && a.t.deadline) || '9999').localeCompare((b.t && b.t.deadline) || '9999'); });
      var counts = {}; live.forEach(function (x) { var k = x.m.status || ''; counts[k] = (counts[k] || 0) + 1; });
      var list = rows.length ? rows.map(function (x) {
        var t = x.t;
        if (!t) return '<article class="card"><b>A tender you tracked is no longer listed.</b><p class="small muted">It has closed or been withdrawn.' + (x.m.status ? ' Your status was: ' + esc(BS.statusName(x.m.status)) + '.' : '') + '</p><button class="btn s" data-remove="' + esc(x.id) + '">' + I('trash', 'ico-s') + 'Stop tracking</button></article>';
        return savedCard({ icon: t.buyer_kind === 'Housing' ? 'house' : t.buyer_kind === 'NHS' ? 'hospital' : t.trades.indexOf('scaffolding') >= 0 ? 'frame' : 'building', title: t.title, href: '#/tender/' + BS.id(t.id), status: BS.isOpen(t) ? 'Open' : 'Closed', closed: !BS.isOpen(t),
          region: t.regions.join(', '), trade: t.trades.map(BS.shortTrade).join(', ') || 'Trade not tagged', value: t.value ? BS.money(t.value) + ' (buyer\u2019s est.)' : 'Value: see notice',
          deadline: 'Deadline: ' + (t.deadline ? BS.date(t.deadline) : 'not given'), short: x.m.shortlist, bid: x.m.status, statusAttr: 'data-status="' + esc(t.id) + '"', shortAttr: 'data-short="' + esc(t.id) + '"', removeAttr: 'data-remove="' + esc(t.id) + '"', brief: '#/tender/' + BS.id(t.id) + '/brief',
          foot: '<p class="tiny" style="margin:8px 0 0"><button class="link" data-arch="' + esc(t.id) + '">' + (x.m.archived ? 'Move back to My bids' : 'Archive') + '</button>' + (briefs.indexOf(t.id) >= 0 ? ' · Brief saved' : '') + (x.m.at ? ' · Tracked since ' + BS.date(x.m.at) : '') + '</p>' });
      }).join('') : '<div class="empty"><b>' + (view === 'all' ? 'You are not tracking any tender yet.' : view === 'soon' ? 'None of your tracked tenders close in the next 14 days.' : view === 'short' ? 'Nothing on your shortlist.' : 'Nothing archived.') + '</b>' + (view === 'all' ? '<br>Tap the bookmark on any tender to track it here.<br><br><a class="btn y" href="#/find">Find work</a>' : '') + '</div>';
      var side = '<section class="card stsum"><div class="row"><h3 class="grow">Your bid status</h3>' + BS.prov('calc', 'Counted from your entries') + '</div>' +
        (live.length ? '<div class="bidsum">' + BS.BID_STATUS.filter(function (x) { return counts[x[0]]; }).map(function (x) { return '<span class="bs-row"><span class="grow">' + esc(x[1]) + '</span><b>' + counts[x[0]] + '</b></span>'; }).join('') + '</div>' : '<p class="small muted" style="margin:6px 0 0">Track a tender to start.</p>') + '</section>' + alertsCard();
      return head + '<div class="bids-grid"><section>' + pills({ all: live.length, short: short.length, soon: soon.length, arch: arch.length }, view) + list +
        (live.length ? '<button class="btn block thin" id="csv" style="margin-top:12px">' + I('save') + 'Export my bids (CSV)</button>' : '') +
        BS.sourceRow('Source details', 'Your list and statuses are kept on this device' + (BS.auth && BS.auth.signedIn() ? ' and in your account.' : '.')) + '</section><aside>' + side + '</aside></div>';
    },
    mount: function (el) {
      if (BS.ex) { el.addEventListener('change', function (e) { if (e.target.closest('[data-example]')) BS.toast('Example data: set a status on a real tender you track'); }); return; }
      el.addEventListener('change', function (e) {
        var b = e.target.closest('[data-status]'); if (!b) return;
        var s = BS.saved(), m = s[b.getAttribute('data-status')]; if (!m) return;
        m.status = b.value; m.statusAt = BS.today(); BS.set('saved', s); BS.toast('Status set: ' + BS.statusName(b.value)); BS.redraw(true);
      });
      el.addEventListener('click', function (e) {
        var s = BS.saved(), b;
        if (e.target.closest('#csv')) {
          var out = [['Title', 'Buyer', 'Region', 'Trades', 'Value (GBP)', 'Deadline', 'Your status', 'Shortlist', 'Source notice']];
          Object.keys(s).forEach(function (id) { var t = BS.byId('tenders', id); if (t && !s[id].archived) out.push([t.title, t.buyer, t.regions.join('; '), t.trades.map(BS.shortTrade).join('; '), t.value || '', (t.deadline || '').slice(0, 10), BS.statusName(s[id].status), s[id].shortlist ? 'Yes' : 'No', t.url]); });
          BS.download('bidly-my-bids.csv', BS.csv(out)); BS.toast('Exported'); return;
        }
        if ((b = e.target.closest('[data-remove]'))) { delete s[b.getAttribute('data-remove')]; BS.toast('No longer tracked'); }
        else if ((b = e.target.closest('[data-short]'))) { var m = s[b.getAttribute('data-short')]; m.shortlist = !m.shortlist; }
        else if ((b = e.target.closest('[data-arch]'))) { var a = s[b.getAttribute('data-arch')]; a.archived = !a.archived; }
        else return;
        BS.set('saved', s); BS.redraw(true);
      });
    }
  });

  // ── old addresses keep working ──
  [['/tenders', '/find'], ['/tenders/map', '/find/map'], ['/tenders/filters', '/find/filters'], ['/saved', '/bids']].forEach(function (r) { BS.route(r[0], { redirect: r[1] }); });
})();
