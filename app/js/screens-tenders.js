/* Screens: welcome, join, confirm, dashboard, find tenders, map, filters, tender, bid brief, ask, alerts, saved. */
(function () {
  'use strict';
  var BS = window.BS, esc = BS.esc;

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
  function countActive(f) { return f.trades.length + f.regions.length + (f.min ? 1 : 0) + (f.max ? 1 : 0) + (f.deadline ? 1 : 0) + (f.kind ? 1 : 0) + (f.isNew ? 1 : 0) + (f.hasBrief ? 1 : 0); }
  function regionLine(t) { return t.regions.join(', '); }
  function closes(t) { return t.deadline ? 'Closes ' + BS.date(t.deadline, true) : 'No closing date given'; }

  function tenderCard(t) {
    var saved = BS.isSaved(t.id), left = BS.left(t), href = '/tender/' + BS.id(t.id);
    return '<article class="card tender" data-go="' + href + '">' +
      '<div class="row top-align"><div class="grow">' + ((BS.isNew(t) || t.brief) ? '<div class="pills tiny">' + (BS.isNew(t) ? '<span class="tag yellow">NEW</span>' : '') + (t.brief ? '<span class="tag green">Bid brief ready</span>' : '') + '</div>' : '') +
      '<h3><a class="plain" href="#' + href + '">' + esc(t.title) + '</a></h3><p class="by clip">' + esc(t.buyer || 'Buyer not named') + '</p></div>' +
      '<button class="icon-btn mark' + (saved ? ' on' : '') + '" data-save="' + esc(t.id) + '" aria-pressed="' + saved + '" aria-label="' + (saved ? 'Remove from saved' : 'Save this tender') + '">' + I('bookmark') + '</button></div>' +
      '<div class="facts"><span>' + I('pin', 'ico-s') + esc(regionLine(t)) + '</span><span>' + I('coins', 'ico-s') + (t.value ? BS.moneyShort(t.value) : 'Value not given') + '</span></div>' +
      '<div class="row foot"><span class="left ' + left.cls + '">' + I('clock', 'ico-s') + esc(left.text) + '</span><a class="link y right" href="#' + href + '">View ' + I('chev', 'ico-s') + '</a></div></article>';
  }

  // ── welcome ──
  BS.route('/welcome', {
    title: 'Win the work, not the paperwork', bare: true, login: true,
    view: function () {
      var c = BS.data.meta.counts;
      var open = BS.data.tenders.filter(BS.isOpen).length;
      var feats = [['bell', 'Tender alerts', 'Matched to your trade, area and contract size', '/alerts'], ['trophy', 'Award intelligence', 'See who won past contracts and the award value', '/awards'],
        ['doc', 'Bid briefs', 'What to know before you bid, from comparable awards', '/tenders'], ['layers', 'Materials & labour', 'Track cost trends and price your own bid', '/costs'], ['pin', 'Buyer insights', 'Explore past awards by buyer, trade and area', '/buyers']];
      return '<section class="hero"><h1>Win the work, not the <span class="ul">paperwork.</span></h1>' +
        '<p>Find public-sector construction tenders for your trade, your area and your business.</p>' +
        '<div class="row wrap"><a class="btn y big" href="#/start">Find tenders ' + I('arrow') + '</a><a class="btn big" href="#/join">Get free alerts</a></div>' +
        '<div class="hero-art" aria-hidden="true">' + I('scaffold', 'art') + '</div></section>' +
        '<div class="previews">' +
        '<a class="pv" href="#/tenders" data-seen><b>' + I('search') + 'Matching tenders</b><span class="tag grey">' + open + ' open now</span></a>' +
        '<a class="pv" href="#/awards" data-seen><b>' + I('chart') + 'Past winners</b><span class="tag grey">' + c.awards.toLocaleString('en-GB') + ' awards</span></a>' +
        '<a class="pv" href="#/costs" data-seen><b>' + I('layers') + 'Materials &amp; labour costs</b><span class="tag grey">Official indices</span></a></div>' +
        '<h2 class="center big">Know what to bid. Know what it’s worth.</h2>' +
        '<div class="list feats">' + feats.map(function (f) { return '<a href="#' + f[3] + '" data-seen>' + I(f[0], 'ico y') + '<span><b>' + f[1] + '</b><span class="sub">' + f[2] + '</span></span></a>'; }).join('') + '</div>' +
        '<h2 class="center big">Built for UK builders and <span class="ul">subcontractors.</span></h2>' +
        '<p class="center"><a class="btn y big" href="#/join">Get free alerts ' + I('arrow') + '</a></p>' +
        '<p class="center small muted">Source-linked data · Prices are guides, not quotes</p>';
    },
    mount: function (el) { el.addEventListener('click', function (e) { if (e.target.closest('[data-seen]')) BS.set('seen', true); }); }
  });

  // ── join and confirm ──
  function emailOk(s) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s); }
  /* Sends the sign-up to the business's own sign-up service. With no service address set, the sign-up is
     written as an email from the visitor's own mail app, the way the live site's waiting list does it. */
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
  BS.route('/join', {
    title: 'Join', bare: true,
    view: function () {
      return '<section class="join"><div class="join-art" aria-hidden="true">' + I('scaffold', 'art') + '</div>' +
        '<h1>Join Bidly</h1><span class="bar"></span><p class="lede">Get tenders that match your trade.</p>' +
        '<form id="join" novalidate class="stack"><label class="sr" for="em">Email address</label>' +
        '<div class="search">' + I('mail') + '<input class="field tall" id="em" type="email" autocomplete="email" inputmode="email" placeholder="Enter your email address" value="' + esc(BS.get('email', '')) + '"></div>' +
        '<label class="row small" style="align-items:flex-start"><input type="checkbox" id="ok" style="width:20px;height:20px;accent-color:#ffcc00;flex:none"> <span>I agree to receive tender alerts by email. I can stop them at any time.</span></label>' +
        '<p class="err" id="err" role="alert"></p>' +
        '<button class="btn y big block" type="submit">Get free alerts ' + I('arrow') + '</button></form>' +
        '<p class="center" style="margin-top:22px">Already a member? Enter your email and we\u2019ll send your sign-in link.</p><p class="center"><a class="link y" href="#/" id="login">Look around first</a></p>' +
        '<p class="center"><a class="link small" href="#/privacy">Privacy &amp; terms</a></p></section>';
    },
    mount: function (el) {
      var form = el.querySelector('#join'), err = el.querySelector('#err'), busy = false;
      el.querySelector('#login').addEventListener('click', function () { BS.set('seen', true); });
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (busy) return;
        var email = el.querySelector('#em').value.trim();
        if (!emailOk(email)) { err.textContent = 'Enter a valid email address (it needs an @ and a domain name).'; return; }
        if (!el.querySelector('#ok').checked) { err.textContent = 'Tick the box to agree to receive the alerts. We cannot send anything without it.'; return; }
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
    title: 'Confirm your email', bare: true,
    view: function () {
      var email = BS.get('email', ''), s = BS.get('signup', {}) || {};
      if (!email) { BS.go('/join'); return null; }
      var byMail = s.state === 'mail';
      return '<section class="card confirm"><div class="big-ico">' + I('mail') + '</div><h1>' + (byMail ? 'Send your sign-up' : 'Check your email') + '</h1><span class="bar mid"></span>' +
        '<p class="lede">' + (byMail ? 'Your email app has opened with your sign-up written out. Press send there to finish.' : 'Open the link we sent to sign in. It works once and lasts an hour.') + '</p>' +
        '<p class="muted">' + (byMail ? 'Nothing is sent until you press send.' : 'Check your junk or spam folder if you can’t see it.') + '</p>' +
        '<div class="search">' + I('mail') + '<input class="field tall" readonly value="' + esc(email) + '" aria-label="Your email address"></div>' +
        '<button class="btn y big block" id="again" style="margin-top:14px">' + I('refresh') + (byMail ? 'Open my email app again' : 'Send the link again') + '</button>' +
        '<p class="center"><a class="link" href="#/join">Change email</a></p>' +
        '<p class="center"><a class="link y" href="#/">Go to my dashboard</a></p></section>';
    },
    mount: function (el) {
      el.querySelector('#again').addEventListener('click', function () {
        sendSignup(BS.get('email', '')).then(function (res) { BS.toast(res && res.ok === false ? (res.error || 'Could not resend just now') : 'Sent again'); }).catch(function () { BS.toast('Could not resend just now'); });
      });
    }
  });

  // ── first-time set-up: one screen, two answers ──
  BS.route('/start', {
    title: 'Set up', bare: true,
    view: function () {
      var p = BS.prefs();
      return '<section class="start"><h1>What work do you do?</h1><p class="lede">Pick up to 3. We\u2019ll show the tenders that fit.</p>' +
        '<div class="chips" id="trades">' + BS.data.meta.trades.map(function (t) { var on = p.trades.indexOf(t[0]) >= 0; return '<button type="button" data-t="' + t[0] + '" aria-pressed="' + on + '">' + esc(BS.shortTrade(t[0])) + '</button>'; }).join('') + '</div>' +
        '<h2>Where do you work?</h2><div class="search">' + I('pin') + '<select class="field tall" id="area">' + BS.regionOptions(p.areas[0], 'Anywhere in the UK') + '</select></div>' +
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
  BS.route('/', {
    title: 'Your work dashboard', tab: 'home', needs: ['awards', 'series', 'materials'],
    view: function () {
      BS.set('seen', true);
      var p = BS.prefs(), trade = p.trades[0] || '', area = p.areas[0] || '';
      var mine = BS.data.tenders.filter(function (t) { return BS.isOpen(t) && (!trade || t.trades.indexOf(trade) >= 0) && BS.inRegion(t, area); });
      var fresh = mine.filter(BS.isNew), soon = mine.filter(function (t) { var d = BS.daysTo(t.deadline); return d != null && d <= 14; });
      var savedN = Object.keys(BS.saved()).filter(BS.isSaved).length;
      /* Soonest first, but a tender closing within 3 days is too late to start on, so it goes after the rest. */
      var late = function (t) { var d = BS.daysTo(t.deadline); return d != null && d < 3 ? 1 : 0; };
      var latest = mine.slice().sort(function (a, b) { return late(a) - late(b) || (a.deadline || '9999').localeCompare(b.deadline || '9999'); }).slice(0, 3);
      var award = BS.data.awards.filter(function (a) { return a.value && a.counted && (!trade || a.trades.indexOf(trade) >= 0) && BS.inRegion(a, area); })[0];
      var watch = BS.get('watch', ['W:All Work']) || [], ser = BS.seriesById(watch[0]) || BS.costSeries()[0];
      var out = BS.head('Your work dashboard') + '<p class="lede">' + (fresh.length ? fresh.length + ' new this week' : 'Nothing new this week') + ' \u00b7 ' + soon.length + ' closing in 14 days' + (trade || area ? ' \u00b7 for ' + esc([trade && BS.shortTrade(trade), area].filter(Boolean).join(', ')) : '') + '</p>' +
        (!trade && !area && !BS.get('setup', false) ? '<a class="card hl row" href="#/start">' + I('wrench', 'ico y') + '<span class="grow"><b>Tell us your trade and area</b><span class="small" style="display:block">10 seconds. Then this page shows only work that fits you.</span></span>' + I('chev', 'chev') + '</a><div style="height:10px"></div>' : '') +
        '<div class="grid-2"><label class="fl"><span>Trade</span><select class="field labelled" id="h-trade">' + BS.tradeOptions(trade, 'All trades') + '</select></label>' +
        '<label class="fl"><span>Region</span><select class="field labelled" id="h-area">' + BS.regionOptions(area, 'All of the UK') + '</select></label></div>' +
        '<div class="grid-3" style="margin-top:10px">' +
        '<a class="stat hl row" href="#/tenders?new=1">' + I('doc') + '<span><span class="l">New tenders</span><span class="n" style="display:block">' + fresh.length + '</span></span></a>' +
        '<a class="stat row" href="#/tenders?closing=1">' + I('clock') + '<span><span class="l">Closing soon</span><span class="n" style="display:block">' + soon.length + '</span></span></a>' +
        '<a class="stat row" href="#/saved">' + I('bookmark') + '<span><span class="l">Saved</span><span class="n" style="display:block">' + savedN + '</span></span></a></div>' +
        '<h2>Latest tender opportunities</h2>';
      out += latest.length ? '<div class="stack">' + latest.map(function (t) {
        return '<a class="card tight row" href="#/tender/' + BS.id(t.id) + '">' + I('building') + '<span class="grow"><b class="clip">' + esc(t.title) + '</b><span class="small muted clip" style="display:block">' + esc(t.buyer) + '</span>' +
          '<span class="small" style="display:block">' + esc(regionLine(t)) + ' &nbsp;|&nbsp; ' + (t.value ? BS.moneyShort(t.value) : 'Value not given') + '</span></span>' +
          '<span class="left tagish ' + BS.left(t).cls + '">' + esc(BS.left(t).text.split(' \u00b7 ')[0]) + '</span>' + I('chev', 'chev') + '</a>';
      }).join('') + '</div>' : '<div class="empty">No open tenders for this trade and region today. Try a wider region.</div>';
      out += '<a class="card tight row" style="margin-top:10px" href="#/tenders"><b class="grow">View all tenders</b>' + I('chev', 'chev') + '</a>';
      out += '<div class="row"><h2 class="grow">Recent comparable awards</h2>' + (award ? '<a class="tag" href="' + esc(award.url) + '" target="_blank" rel="noopener">Source notice</a>' : '') + '</div>';
      out += award ? '<a class="card tight row" href="#/award/' + BS.id(award.id) + '">' + I('scaffold') + '<span class="grow"><b class="clip">' + esc(award.title) + '</b><span class="small" style="display:block">' + esc(award.regions.join(', ')) + ' &nbsp;|&nbsp; Award: ' + BS.money(award.value) + '</span></span>' + I('chev', 'chev') + '</a>'
        : '<div class="empty">No award with a published value for this trade and region yet.</div>';
      if (ser) {
        var pts = ser.points, last = pts[pts.length - 1], prev = pts[pts.length - 2] || last, up = last[1] > prev[1], flat = last[1] === prev[1];
        out += '<div class="row"><h2 class="grow">Materials watch</h2><a class="tag" href="' + esc(ser.url || '#/sources') + '" target="_blank" rel="noopener">Source notice</a></div>' +
          '<a class="card tight row" href="#/costs?s=' + BS.id(ser.id) + '">' + I('layers') + '<span class="grow"><b>' + esc(BS.seriesName(ser)) + '</b><span class="small" style="display:block">Index ' + last[1] + ' in ' + BS.date(last[0]) + ' (' + esc(ser.base || '') + ')' + (last[2] ? ', provisional' : '') + '</span></span>' +
          '<span class="trend ' + (flat ? '' : up ? 'up' : 'dn') + '">' + (flat ? 'No change' : I(up ? 'up' : 'dn', 'ico-s') + (up ? 'Up' : 'Down')) + '<small>vs. last update</small></span>' + I('chev', 'chev') + '</a>';
      }
      return out + '<a class="btn y big block" style="margin-top:14px;justify-content:flex-start" href="#/alerts">' + I('bell') + '<span class="grow" style="text-align:left">Update my alerts</span>' + I('chev') + '</a>';
    },
    mount: function (el) {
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

  // ── find tenders ──
  var tenderSeg = function (cur) { return function () { return '<div style="padding:8px 16px 0">' + BS.seg([['/tenders', 'Find tenders'], ['/tenders/map', 'Tender map']], cur) + '</div>'; }; };
  BS.route('/tenders', {
    title: 'Find tenders', tab: 'tenders', tabs: tenderSeg('/tenders'),
    view: function (ctx) {
      var f = filters();
      if (ctx.query['new']) { f.isNew = true; setFilters(f); BS.go('/tenders'); return null; }
      if (ctx.query.closing) { f.deadline = '14'; f.sort = 'closing'; setFilters(f); BS.go('/tenders'); return null; }
      var rows = apply(f), n = countActive(f), extra = n - (f.trades.length ? 1 : 0) - (f.regions.length ? 1 : 0) + Math.max(0, f.trades.length - 1) + Math.max(0, f.regions.length - 1);
      var pg = BS.page(rows, ctx, 20);
      return BS.head('Find tenders') + '<p class="lede">Open public-sector construction work across the UK.</p>' +
        '<form id="sf" class="row" role="search"><div class="search grow">' + I('search') + '<input class="field" id="q" type="search" enterkeyhint="search" placeholder="Search (e.g. roof, school, repairs)" value="' + esc(f.q) + '" aria-label="Search tenders"></div><button class="btn y" type="submit">Search</button></form>' +
        '<div class="grid-3 quick" style="margin-top:10px">' +
        '<select class="field' + (f.trades.length ? ' set' : '') + '" id="f-trade" aria-label="Trade">' + BS.tradeOptions(f.trades[0], 'Any trade') + '</select>' +
        '<select class="field' + (f.regions.length ? ' set' : '') + '" id="f-area" aria-label="Area">' + BS.regionOptions(f.regions[0], 'Anywhere') + '</select>' +
        '<a class="btn' + (extra > 0 ? ' line-y' : '') + '" href="#/tenders/filters">' + I('list', 'ico-s') + 'Filters' + (extra > 0 ? ' (' + extra + ')' : '') + '</a></div>' +
        '<div class="row" style="margin:12px 0 8px"><b class="grow">' + rows.length + ' open tender' + (rows.length === 1 ? '' : 's') + '</b>' + (n || f.q ? '<button class="link" id="clear">Clear</button>' : '') +
        '<select class="field slim" id="f-sort" aria-label="Sort">' + BS.options([['relevant', 'Best match'], ['closing', 'Closing soonest'], ['newest', 'Newest'], ['value', 'Highest value']], f.sort) + '</select></div>' +
        (rows.length ? pg.rows.map(tenderCard).join('') + BS.pager(pg, '/tenders')
          : '<div class="empty"><b>No open tenders match.</b><br>Try a wider area or fewer filters.<br><br><button class="btn y" id="clear2">Clear all filters</button></div>');
    },
    mount: function (el, ctx) {
      var $ = function (s) { return el.querySelector(s); };
      function keep() {
        var f = filters();
        f.q = $('#q').value;
        f.trades = $('#f-trade').value ? [$('#f-trade').value].concat(f.trades.slice(1).filter(function (x) { return x !== $('#f-trade').value; })) : [];
        f.regions = $('#f-area').value ? [$('#f-area').value].concat(f.regions.slice(1).filter(function (x) { return x !== $('#f-area').value; })) : [];
        f.sort = $('#f-sort').value;
        setFilters(f); BS.refilter('/tenders');
      }
      ['#f-trade', '#f-area', '#f-sort'].forEach(function (s) { $(s).addEventListener('change', keep); });
      $('#sf').addEventListener('submit', function (e) { e.preventDefault(); keep(); });
      [$('#clear'), $('#clear2')].forEach(function (b) { if (b) b.addEventListener('click', function () { setFilters({}); BS.refilter('/tenders'); }); });
      if (ctx.query.focus) $('#q').focus();
    }
  });

  // ── tender filters (the full page) ──
  BS.route('/tenders/filters', {
    title: 'Tender filters', tab: 'tenders',
    view: function () {
      var f = filters();
      function chips(list, name, label) { return list.map(function (v) { return '<span class="chip">' + esc(label(v)) + '<button type="button" data-drop="' + name + '" data-v="' + esc(v) + '" aria-label="Remove ' + esc(label(v)) + '">×</button></span>'; }).join(''); }
      return BS.back('/tenders', 'Tenders') + BS.head('Tender filters', BS.liveTag(), { caps: true }) + '<p class="lede">Refine the tender list to find relevant opportunities.</p>' +
        '<form id="ff" class="card stack">' +
        '<div><div class="row"><h3 class="grow">Trades</h3><span class="small muted">Select one or more</span></div><div class="multi">' + chips(f.trades, 'trades', BS.tradeName) +
        '<select class="field bare" data-add="trades" aria-label="Add a trade">' + BS.tradeOptions('', f.trades.length ? 'Add another' : 'Any trade') + '</select></div></div>' +
        '<div><div class="row"><h3 class="grow">Regions</h3><span class="small muted">Select one or more</span></div><div class="multi">' + chips(f.regions, 'regions', function (v) { return v; }) +
        '<select class="field bare" data-add="regions" aria-label="Add a region">' + BS.regionOptions('', f.regions.length ? 'Add another' : 'Any region') + '</select></div></div>' +
        '<div><h3>Contract size (GBP)</h3><div class="grid-2"><label class="fl"><span>Min (e.g. £50,000)</span><input class="field labelled" id="min" inputmode="numeric" value="' + esc(f.min ? BS.money(f.min) : '') + '"></label>' +
        '<label class="fl"><span>Max (e.g. £500,000)</span><input class="field labelled" id="max" inputmode="numeric" value="' + esc(f.max ? BS.money(f.max) : '') + '"></label></div></div>' +
        '<div><h3>Deadline</h3><div class="search">' + I('cal') + '<select class="field" id="dead">' + BS.options([['', 'Any time'], ['7', 'Next 7 days'], ['14', 'Next 14 days'], ['30', 'Next 30 days'], ['60', 'Next 60 days']], f.deadline) + '</select></div></div>' +
        '<div><h3>Buyer type</h3><select class="field" id="kind">' + BS.options(['Councils', 'NHS', 'Education', 'Housing', 'Other'], f.kind, 'Any buyer') + '</select></div>' +
        '<label class="row">' + I('star') + '<span class="grow"><b>New</b><span class="small" style="display:block">Show only tenders published in the last 7 days.</span></span><span class="switch"><input type="checkbox" id="new"' + (f.isNew ? ' checked' : '') + '><i></i></span></label><hr class="rule">' +
        '<label class="row">' + I('doc') + '<span class="grow"><b>Has bid brief</b><span class="small" style="display:block">Show only tenders with a bid brief (scope, similar wins and what to prepare).</span></span><span class="switch"><input type="checkbox" id="brief"' + (f.hasBrief ? ' checked' : '') + '><i></i></span></label>' +
        '<div class="row"><button class="btn" type="button" id="clear">Clear all</button><button class="btn y grow" type="submit">Show matching tenders</button></div></form>';
    },
    mount: function (el) {
      var $ = function (s) { return el.querySelector(s); }, num = function (s) { var n = String(s).replace(/[^\d.]/g, ''); return n ? String(Math.round(+n)) : ''; };
      function read() { var f = filters(); f.min = num($('#min').value); f.max = num($('#max').value); f.deadline = $('#dead').value; f.kind = $('#kind').value; f.isNew = $('#new').checked; f.hasBrief = $('#brief').checked; return f; }
      el.addEventListener('change', function (e) {
        var add = e.target.getAttribute('data-add');
        if (!add || !e.target.value) return;
        var f = read(); if (f[add].indexOf(e.target.value) < 0) f[add].push(e.target.value);
        setFilters(f); BS.redraw(true);
      });
      el.addEventListener('click', function (e) {
        var d = e.target.closest('[data-drop]');
        if (d) { var f = read(), k = d.getAttribute('data-drop'); f[k] = f[k].filter(function (v) { return v !== d.getAttribute('data-v'); }); setFilters(f); BS.redraw(true); }
      });
      $('#clear').addEventListener('click', function () { setFilters({}); BS.redraw(); });
      $('#ff').addEventListener('submit', function (e) { e.preventDefault(); setFilters(read()); BS.go('/tenders'); });
    }
  });

  // ── tender map: the UK drawn from the official region outlines, one pin per region ──
  function drawMap(rows, region) {
    var g = BS.data.regions, short = { 'Yorkshire and the Humber': 'Yorkshire', 'East of England': 'East', 'Northern Ireland': 'N. Ireland' };
    var count = function (r) { return rows.filter(function (t) { return t.regions.indexOf(r) >= 0; }).length; };
    return '<svg class="ukmap" viewBox="-6 -6 ' + (g.w + 12) + ' ' + (g.h + 12) + '" role="group" aria-label="Map of the UK by region">' +
      g.regions.map(function (r) { return '<a href="#/tenders/map?r=' + encodeURIComponent(r.name) + '" aria-label="' + esc(r.name) + ': ' + count(r.name) + ' open tenders"><path class="reg' + (r.name === region ? ' on' : '') + '" d="' + r.d + '"/></a>'; }).join('') +
      g.regions.map(function (r) {
        var n = count(r.name), on = r.name === region;
        return '<a href="#/tenders/map?r=' + encodeURIComponent(r.name) + '" class="pin' + (on ? ' on' : '') + (n ? '' : ' none') + '" aria-hidden="true" tabindex="-1"><path d="M' + r.cx + ' ' + r.cy + 'c-9 -11 -13 -17 -13 -23a13 13 0 0 1 26 0c0 6 -4 12 -13 23z"/><text x="' + r.cx + '" y="' + (r.cy - 18) + '" text-anchor="middle">' + n + '</text>' +
          '<text class="lbl" x="' + r.cx + '" y="' + (r.cy + 13) + '" text-anchor="middle">' + esc(short[r.name] || r.name) + '</text></a>';
      }).join('') + '</svg>';
  }
  BS.route('/tenders/map', {
    title: 'Tender map', tab: 'tenders', tabs: tenderSeg('/tenders/map'), needs: ['regions'],
    view: function (ctx) {
      var f = filters(), region = ctx.query.r || '', rows = apply(f);
      var here = region ? rows.filter(function (t) { return t.regions.indexOf(region) >= 0; }) : rows.filter(function (t) { return t.regions.indexOf('UK-wide') >= 0; });
      return BS.head('Tender map', BS.liveTag(), { caps: false }) + '<p class="lede">Explore UK tenders by region and trade.</p>' +
        '<div class="row"><select class="field grow" id="m-area" aria-label="Go to an area">' + BS.regionOptions(region, 'Choose an area') + '</select>' +
        '<select class="field" id="m-trade" style="width:38%" aria-label="Trade">' + BS.tradeOptions(f.trades[0], 'Trade') + '</select>' +
        '<a class="btn s" href="#/tenders">' + I('list', 'ico-s') + 'List view</a></div>' +
        '<div class="mapbox">' + drawMap(rows, region) + '<div class="mapnote">' + I('info', 'ico-s') + '<span>Pins count open tenders by region. They mark the region, not the site.</span></div></div>' +
        '<p class="small muted" style="margin:6px 0 0">' + esc(BS.data.regions.credit) + '</p>' +
        '<section class="card sheet" id="sheet"><div class="row"><span class="grow">' + (region ? 'Selected region: <b>' + esc(region) + '</b>' : '<b>UK-wide tenders</b> (no single region)') + '</span><span class="small">' + here.length + ' tender' + (here.length === 1 ? '' : 's') + '</span></div>' +
        (here.length ? '<div class="stack" style="margin-top:10px">' + here.slice(0, 12).map(function (t) {
          return '<a class="card tight row" href="#/tender/' + BS.id(t.id) + '">' + (BS.isNew(t) ? '<span class="tag yellow">NEW</span>' : '') + '<span class="grow"><b class="clip">' + esc(t.title) + '</b><span class="small muted clip" style="display:block">' + esc(t.buyer) + ' \u00b7 ' + esc(closes(t)) + '</span></span><span class="small">' + (t.value ? BS.moneyShort(t.value) : 'See notice') + '</span>' + I('chev', 'chev') + '</a>';
        }).join('') + '</div>' + (here.length > 12 ? '<p class="small muted" style="margin:10px 0 0">Showing 12 of ' + here.length + '. <a class="link" href="#/tenders">Open the list</a> for all of them.</p>' : '')
          : '<p class="muted" style="margin:10px 0 0">No open tenders here with the current filters.</p>') + '</section>';
    },
    mount: function (el, ctx) {
      var f = filters();
      el.querySelector('#m-area').addEventListener('change', function (e) { BS.go('/tenders/map' + (e.target.value ? '?r=' + encodeURIComponent(e.target.value) : '')); });
      el.querySelector('#m-trade').addEventListener('change', function (e) { f.trades = e.target.value ? [e.target.value] : []; setFilters(f); BS.redraw(true); });
    }
  });

  // ── one tender ──
  function tender(ctx) { return BS.byId('tenders', ctx.params.id); }
  function missing() { return BS.back('/tenders', 'Tenders') + '<div class="empty"><b>This tender is no longer listed.</b><br>It may have closed or been withdrawn.</div>'; }
  function sentences(text, most) { return (text.match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g) || []).map(function (s) { return s.trim(); }).filter(function (s) { return s.length > 12; }).slice(0, most); }
  BS.route('/tender/:id', {
    title: function (ctx) { var t = tender(ctx); return t ? t.title : 'Tender'; }, tab: 'tenders',
    view: function (ctx) {
      var t = tender(ctx); if (!t) return missing();
      var saved = BS.isSaved(t.id), b = t.brief, scope = sentences(t.description, 5), left = BS.left(t), open = BS.isOpen(t);
      var reqs = [];
      if (t.method) reqs.push('How it is run: ' + t.method + '.');
      if (t.sme === true) reqs.push('The buyer marks this as suitable for small and medium firms.');
      if (t.lots > 1) reqs.push('Split into ' + t.lots + ' lots. You can bid for the ones that suit you.');
      if (b && b.prepare) reqs = reqs.concat((Array.isArray(b.prepare) ? b.prepare : [b.prepare]).map(String));
      var where = t.source === 'fts' ? 'Find a Tender' : 'Contracts Finder';
      return BS.back('/tenders', 'Tenders') +
        '<article class="tender-page"><div class="pills tiny">' + (open ? '<span class="tag ' + (left.cls === 'urgent' ? 'soft' : 'green') + '">' + (left.cls === 'urgent' ? 'Closing soon' : 'Open') + '</span>' : '<span class="tag grey">Closed</span>') + (BS.isNew(t) ? '<span class="tag yellow">NEW</span>' : '') + t.trades.slice(0, 3).map(function (x) { return '<span class="tag">' + esc(BS.shortTrade(x)) + '</span>'; }).join('') + '</div>' +
        '<h1 class="h1s" style="margin:8px 0 4px">' + esc(t.title) + '</h1>' +
        '<p style="margin:0 0 12px">' + I('bank', 'ico-s') + ' <a class="link" href="#/buyer/' + BS.id(t.buyer_id) + '">' + esc(t.buyer) + '</a></p>' +
        '<div class="keyfacts"><div class="' + left.cls + '"><span class="l">Closes</span><b>' + (t.deadline ? BS.date(t.deadline) : 'Not given') + '</b><span class="s">' + (t.deadline ? esc(left.text.split(' \u00b7 ')[0]) + (open ? ', ' + t.deadline.slice(11, 16) : '') : 'Check the notice') + '</span></div>' +
        '<div><span class="l">Value</span><b>' + (t.value ? BS.moneyShort(t.value) : 'Not given') + '</b><span class="s">' + (t.value ? 'buyer\u2019s estimate' : 'see the notice') + '</span></div>' +
        '<div><span class="l">Where</span><b>' + esc(t.regions[0]) + '</b><span class="s">' + (t.regions.length > 1 ? '+' + (t.regions.length - 1) + ' more' : esc(t.buyer_kind === 'Other' ? 'public sector' : t.buyer_kind)) + '</span></div></div>' +
        '<a class="btn y big block" style="margin-top:12px" href="' + esc(t.url) + '" target="_blank" rel="noopener">' + I('ext') + (open ? 'Open the official notice to bid' : 'Open the official notice') + '</a>' +
        '<p class="small muted center" style="margin:6px 0 0">The tender pack and how to bid are on ' + where + '.</p>' +
        '<div class="grid-2" style="margin-top:12px"><button class="btn' + (saved ? ' line-y' : '') + '" data-save="' + esc(t.id) + '">' + I('bookmark') + (saved ? 'Saved' : 'Save') + '</button>' +
        '<a class="btn" href="#/tender/' + BS.id(t.id) + '/brief">' + I('doc') + 'Bid brief</a></div>' +
        '<section class="card" style="margin-top:14px"><h3>What the work is</h3>' + (scope.length ? '<ul class="bullets">' + scope.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul>' : '<p class="muted">The notice gives no description. The official notice has the full pack.</p>') +
        (reqs.length ? '<hr class="rule"><h3>Good to know</h3><ul class="bullets">' + reqs.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul>' : '') +
        (t.notice_title && t.notice_title !== t.title ? '<hr class="rule"><p class="small muted" style="margin:0">Title on the notice: ' + esc(t.notice_title) + '</p>' : '') + '</section>' +
        '<div class="list" style="margin-top:10px"><a href="#/tender/' + BS.id(t.id) + '/ask">' + I('chat') + '<span class="grow"><b>Ask about this tender</b><span class="sub">Quick answers from the notice</span></span>' + I('chev', 'chev') + '</a>' +
        '<a href="#/costs/estimate?t=' + BS.id(t.id) + '">' + I('calc') + '<span class="grow"><b>Price it up</b><span class="sub">Start a cost estimate for this job</span></span>' + I('chev', 'chev') + '</a></div></article>';
    }
  });

  // ── bid brief ──
  function comparable(t) {
    var all = BS.data.awards.filter(function (a) { return a.counted && a.trades.some(function (x) { return t.trades.indexOf(x) >= 0; }); });
    var near = all.filter(function (a) { return a.regions.some(function (r) { return t.regions.indexOf(r) >= 0; }); });
    return { list: near.length >= 3 ? near : all, local: near.length >= 3 };
  }
  function quart(vals, q) { var s = vals.slice().sort(function (a, b) { return a - b; }), i = (s.length - 1) * q, lo = Math.floor(i); return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo); }
  BS.route('/tender/:id/brief', {
    title: 'Bid brief', tab: 'tenders', needs: ['awards'],
    view: function (ctx) {
      var t = tender(ctx); if (!t) return missing();
      var b = t.brief, c = comparable(t), vals = c.list.map(function (a) { return a.value; }), enough = vals.length >= 8;
      var kept = (BS.get('briefs', []) || []).indexOf(t.id) >= 0;
      var out = BS.back('/tender/' + BS.id(t.id), 'Tender') + '<div class="head"><h1>Bid brief</h1></div><article class="card">' +
        '<div class="row top-align"><h2 class="grow" style="margin:0">' + esc(t.title) + '</h2><span class="tag soft">Guide, not a quote</span></div>' +
        '<div class="meta-line">' + I('bank') + '<span>' + esc(t.buyer) + '</span></div><div class="meta-line">' + I('pin') + '<span>' + esc(regionLine(t)) + '</span></div>' +
        '<div class="card tight row" style="margin-top:10px"><span class="grow"><span class="small">Guide price range ' + '</span><span class="n" style="display:block;font-size:26px;font-weight:800">' +
        (enough ? BS.moneyShort(quart(vals, 0.25)) + ' to ' + BS.moneyShort(quart(vals, 0.75)) : '£— to £—') + '</span></span>' +
        '<span class="tag ' + (enough ? 'green' : 'grey') + '" style="white-space:normal;text-align:center;max-width:42%">' + (enough ? 'Middle half of ' + vals.length + ' past awards' : 'Not enough verified data') + '</span></div>';
      if (b) {
        out += '<hr class="rule"><div class="row"><h3 class="grow">Our read</h3><span class="tag ' + (b.bid_or_skip === 'bid' ? 'green' : 'grey') + '">' + (b.bid_or_skip === 'bid' ? 'Worth a bid' : b.bid_or_skip === 'skip' ? 'Probably skip' : 'Your call') + '</span></div>' +
          '<p style="margin:6px 0"><b>' + esc(b.summary || '') + '</b></p><p class="muted" style="margin:0">' + esc(b.reason || '') + '</p>' + (b.angle ? '<p style="margin:8px 0 0"><b>Angle:</b> ' + esc(b.angle) + '</p>' : '');
      }
      var wins = b && b.similar_wins && b.similar_wins.length ? b.similar_wins.map(function (w) { return { title: w.title, sub: w.firm, value: w.value, href: w.link, ext: true }; })
        : c.list.slice(0, 3).map(function (a) { return { title: a.title, sub: a.regions.join(', ') + ' · ' + BS.date(a.date), value: a.value, href: '#/award/' + BS.id(a.id) }; });
      out += '<hr class="rule"><h3>Comparable awards</h3><p class="small muted" style="margin:0 0 6px">Past awards for similar work' + (c.local ? ' in the same region' : ' across the UK') + '. Published figures, not a price quote.</p>' +
        (wins.length ? '<div class="list">' + wins.map(function (w) { return '<a href="' + esc(w.href) + '"' + (w.ext ? ' target="_blank" rel="noopener"' : '') + '>' + I('bank') + '<span class="grow"><b class="clip">' + esc(w.title) + '</b><span class="sub clip">' + esc(w.sub || '') + '</span></span><span class="small">Award: ' + BS.moneyShort(w.value) + '</span>' + I('chev', 'chev') + '</a>'; }).join('') + '</div>' : '<div class="empty small">No comparable award with a published value yet.</div>');
      if (b && b.likely_bidders && b.likely_bidders.length) out += '<hr class="rule"><h3>Who you may be up against</h3><ul class="bullets">' + b.likely_bidders.map(function (x) { return '<li><b>' + esc(x.firm) + '</b>: ' + esc(x.why || '') + '</li>'; }).join('') + '</ul><p class="small muted">From past public awards. Not a prediction of who will bid.</p>';
      out += '<hr class="rule"><h3>Pricing assumptions</h3><ul class="bullets"><li>The range is the middle half of ' + (enough ? vals.length + ' ' : '') + 'past award values for ' + esc(t.trades.map(BS.shortTrade).join(', ') || 'this work') + (c.local ? ' in ' + esc(regionLine(t)) : ' across the UK') + '.</li>' +
        '<li>Framework ceilings and one-off very large awards are left out, because they are not what one job pays.</li><li>Scope, specification, access and programme vary. Price from the tender pack.</li>' +
        (t.value ? '<li>The buyer’s own estimate for this tender is ' + BS.money(t.value) + '.</li>' : '<li>The buyer gives no estimate for this tender.</li>') + '</ul>' +
        '<div class="grid-2" style="margin-top:10px"><a class="card tight row" href="#/costs">' + I('layers') + '<span class="grow"><b>Materials</b><span class="small" style="display:block">(index)</span></span>' + I('chev', 'chev') + '</a>' +
        '<a class="card tight row" href="#/costs/estimate?t=' + BS.id(t.id) + '">' + I('calc') + '<span class="grow"><b>Estimate</b><span class="small" style="display:block">(your figures)</span></span>' + I('chev', 'chev') + '</a></div>' +
        '<a class="card tight row" style="margin-top:10px" href="' + esc(t.url) + '" target="_blank" rel="noopener">' + I('info') + '<span class="link grow">View source notice</span>' + I('ext', 'chev') + '</a>' +
        '<button class="btn block' + (kept ? ' line-y' : '') + '" id="keep" style="margin-top:12px">' + I('bookmark') + (kept ? 'Brief saved' : 'Save brief') + '</button></article>';
      return out;
    },
    mount: function (el, ctx) {
      var k = el.querySelector('#keep'); if (!k) return;
      k.addEventListener('click', function () {
        var list = BS.get('briefs', []) || [], id = ctx.params.id, i = list.indexOf(id);
        if (i >= 0) list.splice(i, 1); else { list.push(id); if (!BS.isSaved(id)) BS.toggleSaved(id); }
        BS.set('briefs', list); BS.toast(i >= 0 ? 'Brief removed' : 'Brief saved with the tender'); BS.redraw(true);
      });
    }
  });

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
    title: 'Ask about this tender', tab: 'tenders',
    view: function (ctx) {
      var t = tender(ctx); if (!t) return missing();
      var q = ctx.query.q || '', a = q ? answer(t, q) : null;
      var qs = [['docs', 'What documents are required?'], ['scope', 'What is the scope?'], ['close', 'When does it close?']];
      return BS.back('/tender/' + BS.id(t.id), 'Back to tender') + BS.head('Ask about this tender', BS.liveTag(), { caps: true }) + '<p class="lede">Get quick answers from the tender notice.</p>' +
        '<section class="card"><h3>Tender summary</h3><table class="kv"><tr><th>Title</th><td>' + esc(t.title) + '</td></tr><tr><th>Region</th><td>' + esc(regionLine(t)) + '</td></tr><tr><th>Trade(s)</th><td>' + esc(t.trades.map(BS.shortTrade).join(', ') || '—') + '</td></tr>' +
        '<tr><th>Contract size</th><td>' + (t.value ? BS.money(t.value) : 'Not given') + '</td></tr><tr><th>Deadline</th><td>' + (t.deadline ? BS.date(t.deadline) + ', ' + t.deadline.slice(11, 16) : 'Not given') + '</td></tr></table></section>' +
        '<h2 class="caps">Ask a question</h2><p class="muted" style="margin-top:0">Choose a question. Answers come from the published notice.</p>' +
        '<div class="pills">' + qs.map(function (x) { return '<a class="askq' + (q === x[0] ? ' on' : '') + '" href="#/tender/' + BS.id(t.id) + '/ask?q=' + x[0] + '">' + x[1] + '</a>'; }).join('') + '</div>' +
        '<section class="card dashed" style="margin-top:12px" aria-live="polite"><div class="row top-align">' + I('chat') + '<div class="grow"><h3>Answer</h3><p style="margin:4px 0 0" class="' + (a ? '' : 'muted') + '">' + (a ? esc(a.text) : 'Pick a question above and the answer shows here, with where it came from.') + '</p></div></div>' +
        '<hr class="rule"><div class="row top-align">' + I('doc') + '<div class="grow"><h3>Source citation</h3><p class="small muted" style="margin:2px 0 0">' + (a ? esc(a.cite) : 'The notice field the answer was taken from.') + '</p></div>' +
        '<a class="tag" href="' + esc(t.url) + '" target="_blank" rel="noopener">' + I('info', 'ico-s') + ' Source details</a></div></section>' +
        '<div class="row" style="margin-top:12px"><div class="search grow">' + I('chat') + '<input class="field" disabled placeholder="Typed questions need the tender documents" aria-label="Typed questions are not available"></div><button class="btn" disabled aria-label="Send">' + I('send') + '</button></div>';
    }
  });

  // ── my tender alerts ──
  BS.route('/alerts', {
    title: 'My tender alerts', tab: 'more',
    view: function () {
      var p = BS.prefs(), hits = BS.data.tenders.filter(function (t) { var d = BS.daysTo(t.deadline); return BS.isOpen(t) && BS.matches(t, p) && (!p.window || d == null || d <= +p.window); });
      var sizes = [['', 'Any'], ['10000', '£10,000'], ['50000', '£50,000'], ['100000', '£100,000'], ['250000', '£250,000'], ['500000', '£500,000'], ['1000000', '£1,000,000'], ['5000000', '£5,000,000']];
      return BS.head('My tender alerts', BS.liveTag()) + '<p class="lede"><i>Get email alerts for new tenders that match your trade, area and preferences.</i></p>' +
        '<form id="af" class="card stack"><div><h3>Trades <span class="small muted" style="font-weight:400">(select up to 3)</span></h3><div class="multi">' +
        p.trades.map(function (t) { return '<span class="chip yellow">' + esc(BS.shortTrade(t)) + '<button type="button" data-drop="' + esc(t) + '" aria-label="Remove ' + esc(BS.shortTrade(t)) + '">×</button></span>'; }).join('') +
        (p.trades.length < 3 ? '<select class="field bare" id="add-trade" aria-label="Add a trade">' + BS.tradeOptions('', p.trades.length ? 'Add another' : 'All trades') + '</select>' : '') + '</div></div>' +
        '<div><h3>Areas</h3><div class="search">' + I('pin') + '<select class="field" id="area">' + BS.regionOptions(p.areas[0], 'All of the UK') + '</select></div></div>' +
        '<div><h3>Contract size range (GBP)</h3><div class="row"><select class="field" id="min">' + BS.options(sizes, p.min) + '</select><span>to</span><select class="field" id="max">' + BS.options(sizes, p.max) + '</select></div></div>' +
        '<div class="grid-2"><div><h3>Email frequency</h3><label class="radio"><input type="radio" name="freq" value="weekly"' + (p.frequency === 'weekly' ? ' checked' : '') + '>Weekly</label><label class="radio"><input type="radio" name="freq" value="daily"' + (p.frequency === 'daily' ? ' checked' : '') + '>Daily</label></div>' +
        '<div><h3>Deadline window</h3><select class="field" id="win">' + BS.options([['14', 'Next 14 days'], ['30', 'Next 30 days'], ['60', 'Next 60 days'], ['', 'Any time']], p.window) + '</select></div></div>' +
        '<label class="card tight row"><span class="grow"><b>Only send matched alerts</b><span class="small" style="display:block">Receive emails only for tenders that match all of your selected preferences.</span></span><span class="switch"><input type="checkbox" id="only"' + (p.matchedOnly ? ' checked' : '') + '><i></i></span></label>' +
        '<div class="card tight"><div class="row">' + I('mail', 'ico y') + '<span><b>Email preview</b><span class="small" style="display:block">What your next alert would hold today:</span></span></div>' +
        '<div class="card tight" style="margin-top:8px"><b>' + (hits.length ? 'New matched tenders – ' + hits.length + ' opportunit' + (hits.length === 1 ? 'y' : 'ies') : 'No matched tenders today') + '</b>' +
        '<p class="small" style="margin:4px 0 0">' + esc((p.trades.map(BS.shortTrade).join(', ') || 'All trades') + ' · ' + (p.areas[0] || 'All of the UK') + ' · ' + (p.min || p.max ? (p.min ? BS.money(p.min) : '£0') + ' – ' + (p.max ? BS.money(p.max) : 'any size') : 'Any size') + ' · ' + (p.window ? 'Deadlines in next ' + p.window + ' days' : 'Any deadline')) + '</p>' +
        (hits.slice(0, 3).map(function (t) { return '<a class="small link" style="display:block;margin-top:5px" href="#/tender/' + BS.id(t.id) + '">' + esc(t.title) + '</a>'; }).join('')) + '</div></div>' +
        BS.sourceRow('Source notice', 'Tenders come from Find a Tender and Contracts Finder.') +
        '<button class="btn y big block" type="submit">' + I('save') + 'Save preferences</button>' +
        '<p class="small muted center" style="margin:0">' + (BS.get('email', '') ? 'Alerts go to ' + esc(BS.get('email', '')) + '.' : 'Add your email to get these by email: <a class="link" href="#/join">join free</a>.') + '</p></form>';
    },
    mount: function (el) {
      var $ = function (s) { return el.querySelector(s); };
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
        else BS.toast('Preferences saved on this device');
      });
    }
  });

  // ── saved tenders ──
  BS.route('/saved', {
    title: 'Saved tenders', tab: 'tenders',
    view: function (ctx) {
      var s = BS.saved(), view = ctx.query.v || 'all', briefs = BS.get('briefs', []) || [];
      var all = Object.keys(s).map(function (id) { return { t: BS.byId('tenders', id), m: s[id], id: id }; });
      var live = all.filter(function (x) { return !x.m.archived; }), arch = all.filter(function (x) { return x.m.archived; });
      var soon = live.filter(function (x) { var d = x.t && BS.daysTo(x.t.deadline); return d != null && d >= 0 && d <= 14; });
      var rows = view === 'soon' ? soon : view === 'arch' ? arch : live;
      rows.sort(function (a, b) { return ((a.t && a.t.deadline) || '9999').localeCompare((b.t && b.t.deadline) || '9999'); });
      return BS.head('Saved tenders', BS.liveTag()) + '<p class="lede"><i>Tenders you’ve saved to review, price or bid for.</i></p>' +
        '<div class="pills three"><a href="#/saved"' + (view === 'all' ? ' aria-current="page"' : '') + '>All (' + live.length + ')</a><a href="#/saved?v=soon"' + (view === 'soon' ? ' aria-current="page"' : '') + '>Closing soon (' + soon.length + ')</a><a href="#/saved?v=arch"' + (view === 'arch' ? ' aria-current="page"' : '') + '>Archived (' + arch.length + ')</a></div>' +
        '<div style="margin-top:12px">' + (rows.length ? rows.map(function (x) {
          var t = x.t;
          if (!t) return '<article class="card"><b>A tender you saved is no longer listed.</b><p class="small muted">It has closed or been withdrawn.</p><button class="btn s" data-remove="' + esc(x.id) + '">' + I('trash', 'ico-s') + 'Remove saved</button></article>';
          return '<article class="card"><div class="row top-align">' + I('building', 'ico boxed') + '<div class="grow"><h3><a class="plain" href="#/tender/' + BS.id(t.id) + '">' + esc(t.title) + '</a></h3>' +
            '<div class="meta-line">' + I('pin') + '<span>' + esc(regionLine(t)) + '</span></div><div class="meta-line">' + I('layers') + '<span>' + esc(t.trades.map(BS.shortTrade).join(', ') || 'Construction') + '</span></div>' +
            '<div class="meta-line">' + I('coins', 'ico y') + '<span>' + (t.value ? BS.money(t.value) + ' (buyer’s estimate)' : 'Value: see notice') + '</span></div></div>' +
            '<span class="tag ' + (BS.isOpen(t) ? 'green' : 'grey') + '">' + (BS.isOpen(t) ? 'Tender active' : 'Closed') + '</span></div>' +
            '<div class="card tight row" style="margin-top:10px">' + I('cal') + '<span class="grow">Deadline: ' + (t.deadline ? BS.date(t.deadline) : 'not given') + '</span>' +
            '<button class="link ' + (x.m.shortlist ? 'y' : '') + ' row" style="gap:6px" data-short="' + esc(t.id) + '" aria-pressed="' + !!x.m.shortlist + '">' + I('bookmark', 'ico-s') + 'Shortlist: ' + (x.m.shortlist ? 'Yes' : 'No') + '</button></div>' +
            '<div class="grid-2" style="margin-top:10px"><a class="btn y" href="#/tender/' + BS.id(t.id) + '/brief">' + I('ext') + 'Open bid brief</a><button class="btn" data-remove="' + esc(t.id) + '">' + I('trash') + 'Remove saved</button></div>' +
            '<p class="small" style="margin:8px 0 0"><button class="link" data-arch="' + esc(t.id) + '">' + (x.m.archived ? 'Move back to saved' : 'Archive') + '</button>' + (briefs.indexOf(t.id) >= 0 ? ' · Brief saved' : '') + '</p></article>';
        }).join('') : '<div class="empty"><b>' + (view === 'all' ? 'Nothing saved yet.' : view === 'soon' ? 'None of your saved tenders close in the next 14 days.' : 'Nothing archived.') + '</b>' + (view === 'all' ? '<br>Tap the bookmark on any tender to keep it here.<br><br><a class="btn y" href="#/tenders">Find tenders</a>' : '') + '</div>') + '</div>' +
        (live.length ? '<button class="btn block" id="csv" style="margin-top:12px">' + I('save') + 'Export saved tenders (CSV)</button>' : '') +
        '<div style="margin-top:12px">' + BS.sourceRow('Source details', 'Saved tenders are kept on this device.') + '</div>';
    },
    mount: function (el) {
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
