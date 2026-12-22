/* Set-up in three short steps: trades (up to 3), home region (and the regions next to it), usual job size. Every step
   can be skipped; the choices are kept in prefs (and in the account when signed in). */
(function () {
  'use strict';
  var BS = window.BS, U = BS.ui, esc = BS.esc;
  var unlocked = U.unlocked, lockHtml = U.lockHtml;

  BS.route('/start', { cls: 'setup', bare: true, title: 'Set up', view: function (ctx) {
    if (!unlocked()) return '<section class="start">' + lockHtml('start', '#/start?s=1') + '<a class="link center-link" href="#/">Not now</a></section>';
    var p = BS.prefs(), step = Math.min(3, Math.max(1, +(ctx.query.s || 1) || 1)), body;
    var dots = '<p class="steps" aria-label="Step ' + step + ' of 3"><span class="sdots">' + [1, 2, 3].map(function (n) { return '<i' + (n <= step ? ' class="on"' : '') + '></i>'; }).join('') + '</span>Step ' + step + ' of 3</p>';
    if (step === 1) body = '<h1 class="w-h1">What work do you do?</h1><p class="lead">Pick up to 3.</p><div class="pickg" id="trades">' +
      BS.data.meta.trades.map(function (t) { var on = p.trades.indexOf(t[0]) >= 0; return '<button type="button" data-t="' + t[0] + '" aria-pressed="' + on + '">' + esc(BS.shortTrade(t[0])) + '</button>'; }).join('') + '</div>';
    else if (step === 2) body = '<h1 class="w-h1">Where do you work?</h1><p class="lead">Your home region.</p><div class="pickg one" id="areas">' +
      [['', 'Anywhere in the UK']].concat(BS.data.meta.regions.map(function (r) { return [r, r]; })).map(function (r) { var on = p.reach === 'uk' ? r[0] === '' : p.home === r[0] && !!r[0]; return '<button type="button" data-a="' + esc(r[0]) + '" aria-pressed="' + on + '">' + esc(r[1]) + '</button>'; }).join('') + '</div>' +
      '<label class="cbig"><input type="checkbox" id="near"' + (p.reach === 'near' ? ' checked' : '') + '><span>Also show the regions next to mine</span></label>';
    else body = '<h1 class="w-h1">What size of job suits you?</h1><p class="lead">The contract value you usually go for.</p><div class="pickg one" id="sizes">' +
      BS.SIZES.map(function (z) { var cur = (p.min || p.max) ? (p.min || '0') + '-' + (p.max || '') : (p.anySize || BS.get('setup', false) ? '' : null); return '<button type="button" data-size="' + z[0] + '" aria-pressed="' + (cur === z[0]) + '">' + esc(z[1]) + '</button>'; }).join('') + '</div>';
    return '<section class="start">' + dots + body + '<div class="stbtns">' + (step < 3 ? '<button class="btn y big block" id="next" type="button">Next</button>' : '<button class="btn y big block" id="go" type="button">Show my work</button>') +
      (step > 1 ? '<a class="btn big block" href="#/start?s=' + (step - 1) + '">Back</a>' : '') + '<a class="link center-link" href="#/" id="skip">Skip for now</a></div>' +
      '<p class="center small muted">' + (BS.ex ? 'An example: your picks are kept for this tab only, nothing is saved on your phone.' : 'Kept on this phone' + (BS.auth && BS.auth.signedIn() ? ' and in your account' : '') + '. Change it any time in More.') + '</p></section>';
  }, mount: function (el, ctx) {
    if (!unlocked()) return;
    var step = Math.min(3, Math.max(1, +(ctx.query.s || 1) || 1)), p = BS.prefs(), picked = p.trades.slice(), area = p.reach === 'uk' ? '' : p.home, size = null;
    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-t]');
      if (b) { var t = b.getAttribute('data-t'), i = picked.indexOf(t); if (i >= 0) picked.splice(i, 1); else if (picked.length >= 3) { BS.toast('Up to 3. Tap one to remove it.'); return; } else picked.push(t); b.setAttribute('aria-pressed', picked.indexOf(t) >= 0); return; }
      b = e.target.closest('[data-a]');
      if (b) { area = b.getAttribute('data-a'); el.querySelectorAll('[data-a]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); return; }
      b = e.target.closest('[data-size]');
      if (b) { size = b.getAttribute('data-size'); el.querySelectorAll('[data-size]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); }
    });
    function save() {
      var q = BS.prefs();
      if (step === 1) q.trades = picked;
      if (step === 2) { q.home = area || ''; q.reach = !area ? 'uk' : el.querySelector('#near').checked ? 'near' : 'region'; q.areas = BS.areasFor(q.home, q.reach); }
      if (step === 3 && size != null) { var z = size.split('-'); q.min = size && z[0] !== '0' ? z[0] : ''; q.max = size ? (z[1] || '') : ''; q.anySize = !size; }
      if (BS.ex) { BS.example.setPrefs(q); BS.forget('tenders'); return; }   // batch M2: an example keeps its picks for this tab only
      BS.savePrefs(q);
    }
    var next = el.querySelector('#next'), go = el.querySelector('#go');
    if (next) next.addEventListener('click', function () { save(); BS.go('/start?s=' + (step + 1)); });
    var place = function () { var pl = BS.auth ? BS.auth.takePlace() : ''; return pl || '#/'; };
    // an example keeps nothing on the device, so it marks nothing as seen or set up (batch M2: no "nothing is saved" note)
    var done = function () { if (!BS.ex) { BS.set('seen', true); BS.set('setup', true); } };
    if (go) go.addEventListener('click', function () { save(); done(); if (!BS.ex) BS.toast('Saved. Nudge now picks work for you.'); location.hash = BS.ex ? '#/' : place(); });
    el.querySelector('#skip').addEventListener('click', function (e) { e.preventDefault(); done(); location.hash = BS.ex ? '#/' : place(); });
  } });
})();
