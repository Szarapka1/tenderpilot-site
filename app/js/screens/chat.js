/* The Nudge tab: a chat that opens with the briefing. Searches, counts, statistics, who wins, reminders and sums are
   answered in plain code (reader.js, nudge/*.js); anything else says so, and only then may Nudge's note be added. */
(function () {
  'use strict';
  var BS = window.BS, N = BS.nudge, R = BS.reader, U = BS.ui, esc = BS.esc;
  var all = U.all, tlink = U.tlink, nmark = U.nmark, unlocked = U.unlocked, lockHtml = U.lockHtml, closesLine = U.closesLine, valueText = U.valueText, EXAMPLES = U.EXAMPLES;

  var CHAT = 'bs:chat';
  function chat() { try { return JSON.parse(sessionStorage.getItem(CHAT) || '[]'); } catch (e) { return []; } }
  function keepChat(c) { try { sessionStorage.setItem(CHAT, JSON.stringify(c.slice(-30))); } catch (e) { /* nothing kept */ } }
  var lastIcs = null;   // the reminders of the last answer, for its "Add these to my calendar" button
  var PUB_EXAMPLES = ['Roofing under 150k in Scotland', 'Closing this week', 'Small jobs', 'How many open tenders?', 'Painting in Wales', 'Jobs in London'];
  BS.route('/nudge', { cls: 'nudge', tab: 'nudge', title: 'Nudge', ask: false, needs: ['bid-cards'], view: function (ctx) {
    if (!unlocked()) {
      var pb = N.publicBriefing(all());
      var firstOut = '<div class="msg nudge" id="pubbrief">' + nmark() + '<div class="bubble">' + pb.lines.map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') + '<p class="tiny muted">Counted from today\u2019s notices in plain code. Tap a question to try it.</p></div></div>';
      return '<h1 class="s-h1">Nudge</h1><div class="chat" id="chat" aria-live="polite">' + firstOut + chat().map(msgHtml).join('') + '</div>' +
        '<div class="sugg" id="pubsugg" aria-label="Things to ask">' + PUB_EXAMPLES.filter(U.answers).map(function (x) { return '<button type="button" class="schip" data-ask="' + esc(x) + '">' + esc(x) + '</button>'; }).join('') + '</div>' +
        lockHtml('nudge', '#/nudge');
    }
    var b = N.briefing(all(), BS.prefs(), BS.saved());
    var first = '<div class="msg nudge">' + nmark() + '<div class="bubble"><p>' + b.lines.map(esc).join(' ') + '</p>' + (b.pick ? '<p>First pick: <a class="link y" href="' + tlink(b.pick.t) + '">' + esc(b.pick.t.title) + '</a>.</p>' : '') + '<p class="tiny muted">Ask me for work in plain words, a count, a reminder or a sum. I work these out in plain code from Bidly\u2019s data.</p></div></div>';
    return '<h1 class="s-h1">Nudge</h1><div class="chat" id="chat" aria-live="polite">' + first + chat().map(msgHtml).join('') + '</div>' +
      '<div class="sugg" aria-label="Things to ask">' + EXAMPLES.filter(U.answers).map(function (x) { return '<button type="button" class="schip" data-ask="' + esc(x) + '">' + esc(x) + '</button>'; }).join('') + '</div>' +
      '<form class="askbar" id="askbar"><label class="sr" for="askin">Ask Nudge</label><input class="field big" id="askin" type="text" maxlength="200" autocomplete="off" placeholder="Ask Nudge in plain words"><button class="btn y big" type="submit" aria-label="Send">' + I('send') + '</button></form>';
  }, mount: function (el, ctx) {
    var form = el.querySelector('#askbar');
    if (form) form.addEventListener('submit', function (e) { e.preventDefault(); var v = el.querySelector('#askin').value.trim(); if (!v) return; el.querySelector('#askin').value = ''; converse(v); });
    el.querySelector('.sugg').addEventListener('click', function (e) { var b = e.target.closest('[data-ask]'); if (b) converse(b.getAttribute('data-ask')); });
    if (ctx.query.q) { history.replaceState(null, '', location.pathname + location.search + '#/nudge'); converse(ctx.query.q); }
    else { var c = el.querySelector('#chat'); if (chat().length) c.lastElementChild.scrollIntoView({ block: 'end' }); }
  } });
  function msgHtml(m, i) { return m.who === 'me' ? '<div class="msg me"><div class="bubble">' + esc(m.text) + '</div></div>' : '<div class="msg nudge" data-msg="' + i + '">' + nmark() + '<div class="bubble">' + m.html + '</div></div>'; }
  /* One question in the Nudge chat, answered in plain code (and, only where the router allows, a note from the AI). */
  function converse(text) {
    var c = chat(); c.push({ who: 'me', text: text }); keepChat(c); BS.redraw();
    return answer(text).then(function (html) { var c2 = chat(); c2.push({ who: 'nudge', html: html, q: text }); keepChat(c2); BS.redraw(); var ch = document.getElementById('chat'); if (ch && ch.lastElementChild) ch.lastElementChild.scrollIntoView({ block: 'end' }); });
  }
  /* Retry after "Nudge is busy": the same question again, in the same place in the chat. */
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-chat-retry]'); if (!b) return;
    var m = b.closest('[data-msg]'), i = m ? +m.getAttribute('data-msg') : -1, c = chat();
    if (!c[i] || !c[i].q) return;
    b.disabled = true;
    answer(c[i].q).then(function (html) { var c2 = chat(); if (c2[i]) { c2[i].html = html; keepChat(c2); } BS.redraw(); });
  });
  function answer(text) {
    var route = N.route(text, BS.data.meta), p = route.parsed;
    if (route.route === 'search') {
      var fell = N.fallback(all(), p, BS.prefs()), rows = N.rank(N.filter(all(), fell || p.f), BS.prefs());   // batch S
      return Promise.resolve('<p><b>' + N.plural(rows.length, 'open tender') + ' found.</b> ' + (fell ? (fell.unfound ? '' : 'Searched the words ' + esc(N.quoted(fell.words)) + '.') + '</p><p class="small">' + esc(N.fellBack(p, fell)) + '</p>' : 'Read as: ' + esc(N.readAs(p).join(' \u00b7 ')) + '.</p>') +
        (fell ? [] : p.notes).map(function (n) { return '<p class="tiny muted">' + esc(n) + '</p>'; }).join('') + (p.unknown.length ? '<p class="tiny muted">Not used: ' + esc(p.unknown.join('; ')) + '.</p>' : '') +
        (rows.length ? '<ul class="alist">' + rows.slice(0, 3).map(function (x) { return '<li><a href="' + tlink(x.t) + '">' + esc(x.t.title) + '</a><span class="tiny muted">' + esc(valueText(x.t)) + ' \u00b7 ' + esc(closesLine(x.t)) + '</span></li>'; }).join('') + '</ul>' : '') +
        (rows.length ? '<a class="btn y block" href="#/find?ask=' + encodeURIComponent(text) + '">Show ' + (rows.length > 3 ? 'all ' + rows.length : 'them') + ' in Find work</a>' : '<a class="btn y block" href="#/find?t=0&a=0">Look through all open work</a>'));
    }
    return R.answer(text, p).then(function (A) {
      if (route.route === 'ai' || A.route === 'ai') {
        var plain = '<p>I can\u2019t answer that in plain code yet: ' + esc((A.why || '').replace(/the AI assistant/g, 'an AI helper')) + '</p><p class="small">Things I can do now: find work (\u201croofing under 150k in Scotland\u201d), count, remind you before deadlines, and do sums.</p>';
        return BS.ai.nudgeAI('understand', null, { text: text }).then(function (ai) {
          return plain + U.aiHtml(ai, 'understand', 'data-chat-retry');
        });
      }
      var h = '<p><b>' + esc(A.headline || '') + '</b></p>';
      if (A.read && A.read.length) h += '<p class="tiny muted">Read as: ' + esc(A.read.join(' \u00b7 ')) + '</p>';
      if (A.items && A.items.length) h += '<ul class="alist">' + A.items.slice(0, 5).map(function (i) { return '<li><a href="' + BS.href(i.href) + '">' + esc(i.title) + '</a><span class="tiny muted">' + esc(i.sub) + (i.right ? ' \u00b7 ' + esc(i.right) : '') + '</span></li>'; }).join('') + '</ul>';
      (A.notes || []).forEach(function (n) { h += '<p class="tiny muted">' + esc(n) + '</p>'; });
      if (A.unknown && A.unknown.length) h += '<p class="tiny muted">Not used: ' + esc(A.unknown.join('; ')) + '.</p>';
      if (A.examples) h += '<p class="small">Try: ' + A.examples.map(function (x) { return '\u201c' + esc(x) + '\u201d'; }).join(', ') + '</p>';
      if (A.ics && A.ics.tenders.length) { lastIcs = A.ics; h += '<button type="button" class="btn line-y block" data-chat-ics>' + I('cal') + 'Add these to my calendar</button>'; }
      if (A.find) h += '<a class="btn line-y block" href="#/find?ask=' + encodeURIComponent(text) + '">Show in Find work</a>';
      return h;
    });
  }
  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-chat-ics]')) {
      var ics = lastIcs; if (!ics) { BS.toast('Ask again to make the calendar file'); return; }
      BS.download('bidly-deadlines.ics', R.ics(ics.tenders, ics.daysBefore), 'text/calendar');
    }
  });
})();
