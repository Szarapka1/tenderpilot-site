/* Drawings: the home page building with its yellow scaffold, the sign-up scaffold tower, corner line art,
   the hand-drawn underline. All inline SVG, nothing loaded from elsewhere. */
(function () {
  var ART = window.ART = {};
  var Y = '#ffc907';

  /* Hand-drawn yellow swoosh, rising slightly to the right. */
  ART.swoosh = function (w) {
    return '<svg class="swoosh" viewBox="0 0 160 12" width="' + (w || 160) + '" preserveAspectRatio="none" aria-hidden="true"><path d="M2 9.5C40 7.2 90 5.4 158 2.6" stroke="' + Y + '" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M14 10.6C60 8.6 104 7 150 5.4" stroke="' + Y + '" stroke-width="2" fill="none" stroke-linecap="round" opacity=".7"/></svg>';
  };

  /* Home hero: blueprint building, yellow scaffold over its right side, construction lines fading left. */
  ART.hero = function () {
    var s = '<svg class="hero-art" viewBox="0 0 210 360" aria-hidden="true"><defs>' +
      '<linearGradient id="hfade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#9cc6ee" stop-opacity="0"/><stop offset=".55" stop-color="#9cc6ee" stop-opacity=".55"/><stop offset="1" stop-color="#9cc6ee" stop-opacity=".8"/></linearGradient>' +
      '<linearGradient id="hbot" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="1"/><stop offset=".86" stop-color="#fff" stop-opacity="1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>' +
      '<mask id="hmask"><rect width="210" height="360" fill="url(#hbot)"/></mask></defs><g mask="url(#hmask)">';
    // construction lines to the left (perspective) and the target mark
    s += '<g stroke="url(#hfade)" stroke-width=".8" fill="none"><path d="M70 40 -10 92M70 40 -10 160M70 352 -10 300M70 120 -10 150" stroke-dasharray="3 4"/><path d="M70 40 18 70 18 352"/><path d="M18 70 70 92M18 120h52M18 170h52M18 220h52M18 270h52"/></g>';
    s += '<g stroke="#9cc6ee" stroke-opacity=".35" fill="none" stroke-width=".9"><circle cx="16" cy="120" r="9"/><path d="M16 106v28M2 120h28"/></g>';
    // the building: front face with a grid of windows
    s += '<g stroke="#a9cff2" stroke-opacity=".75" stroke-width="1.1" fill="none"><path d="M70 40h112v312H70z"/><path d="M70 40 96 26h104l-18 14M200 26v326"/><path d="M70 64h112"/>';
    for (var r = 0; r < 11; r++) for (var c = 0; c < 4; c++) s += '<rect x="' + (78 + c * 26) + '" y="' + (74 + r * 25) + '" width="16" height="15"/>';
    s += '</g>';
    // the yellow scaffold: poles, boarded lifts, braces, over about four levels on the right side
    var poles = [118, 146, 174, 202], lifts = [70, 140, 210, 280, 348];
    s += '<g stroke="' + Y + '" fill="none" stroke-linecap="square">';
    poles.forEach(function (x) { s += '<path d="M' + x + ' 52V356" stroke-width="2.6"/>'; });
    lifts.forEach(function (y, i) {
      s += '<path d="M112 ' + (y - 34) + 'H206" stroke-width="1.4"/>';
      if (i < 4) s += '<rect x="112" y="' + y + '" width="96" height="6" fill="' + Y + '" stroke-width="0"/>';
      if (i < 4) for (var k = 0; k < 3; k++) s += '<path d="M' + poles[k] + ' ' + (y + 6) + 'L' + poles[k + 1] + ' ' + (lifts[i + 1] || 352) + '" stroke-width="1.5"/>';
    });
    s += '<path d="M112 52H208" stroke-width="2"/></g>';
    // a ladder in the second bay
    s += '<g stroke="' + Y + '" stroke-width="1.2" opacity=".9"><path d="M152 76V140M160 76V140"/><path d="M152 88h8M152 100h8M152 112h8M152 124h8"/></g>';
    return s + '</g></svg>';
  };

  /* Sign-up: blue wireframe scaffold tower, three bays, seen in perspective, fading into the page. */
  ART.join = function () {
    var L = '#8ec0f0', s = '<svg class="join-art" viewBox="0 0 390 250" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>' +
      '<linearGradient id="jf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".7" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><mask id="jm"><rect width="390" height="250" fill="url(#jf)"/></mask>' +
      '<pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0v6" stroke="#4f86bd" stroke-width="1.4" stroke-opacity=".55"/></pattern></defs><g mask="url(#jm)">';
    // dashed construction lines to the top right
    s += '<g stroke="' + L + '" stroke-opacity=".35" stroke-width=".8" stroke-dasharray="4 5" fill="none"><path d="M300 30 390 -10M330 60 400 20M120 22 390 4M60 250 390 120"/></g>';
    var fx = [40, 125, 210, 295], dx = 56, dy = -34, lv = [236, 186, 136, 86, 40];
    var g = '<g stroke="' + L + '" stroke-opacity=".75" stroke-width="1.4" fill="none" stroke-linecap="round">';
    // decks first (hatched), then poles and ledgers on top
    for (var i = 1; i < lv.length; i++) {
      var y = lv[i];
      s += '<path d="M' + fx[0] + ' ' + y + 'L' + fx[3] + ' ' + y + 'L' + (fx[3] + dx) + ' ' + (y + dy) + 'L' + (fx[0] + dx) + ' ' + (y + dy) + 'Z" fill="url(#hatch)" stroke="none"/>';
      s += '<path d="M' + fx[0] + ' ' + y + 'L' + fx[3] + ' ' + y + 'L' + (fx[3] + dx) + ' ' + (y + dy) + 'L' + (fx[0] + dx) + ' ' + (y + dy) + 'Z" fill="#2a5d8f" fill-opacity=".25" stroke="none"/>';
    }
    fx.forEach(function (x) { g += '<path d="M' + x + ' 250V' + (lv[4] - 6) + '"/><path d="M' + (x + dx) + ' ' + (250 + dy) + 'V' + (lv[4] + dy - 6) + '" stroke-opacity=".45"/>'; });
    lv.forEach(function (y) {
      g += '<path d="M' + (fx[0] - 6) + ' ' + y + 'H' + (fx[3] + 6) + '"/><path d="M' + (fx[0] + dx) + ' ' + (y + dy) + 'H' + (fx[3] + dx) + '" stroke-opacity=".45"/>';
      g += '<path d="M' + fx[0] + ' ' + y + 'l' + dx + ' ' + dy + 'M' + fx[3] + ' ' + y + 'l' + dx + ' ' + dy + '" stroke-opacity=".6"/>';
    });
    for (var j = 0; j < lv.length - 1; j++) for (var b = 0; b < 3; b++) if ((j + b) % 2 === 0) g += '<path d="M' + fx[b] + ' ' + lv[j] + 'L' + fx[b + 1] + ' ' + lv[j + 1] + '" stroke-opacity=".5"/>';
    // guard rails half a lift up on the top deck
    g += '<path d="M' + fx[0] + ' ' + (lv[4] + 20) + 'H' + fx[3] + '" stroke-opacity=".5"/>';
    return s + g + '</g></g></svg>';
  };

  /* Faint building and crane line art for the bottom corners of the home page. */
  ART.cornerL = function () {
    return '<svg class="corner l" viewBox="0 0 120 120" aria-hidden="true"><g stroke="#9cc6ee" stroke-opacity=".28" stroke-width="1" fill="none"><path d="M20 120V20h4V120M22 22h86l-8 8H22M22 30l78-8M40 30v22M36 52h8v10h-8z"/><path d="M20 20l2-14 2 14M8 120h40"/><path d="M60 120V78h34v42M66 86h6v6h-6zM80 86h6v6h-6zM66 100h6v6h-6zM80 100h6v6h-6z"/></g></svg>';
  };
  ART.cornerR = function () {
    return '<svg class="corner r" viewBox="0 0 140 130" aria-hidden="true"><g stroke="#9cc6ee" stroke-opacity=".28" stroke-width="1" fill="none"><path d="M10 130V60h40v70M16 68h8v8h-8zM32 68h8v8h-8zM16 84h8v8h-8zM32 84h8v8h-8zM16 100h8v8h-8zM32 100h8v8h-8z"/><path d="M60 130V40h50v90M60 40l25-14 25 14"/><path d="M68 50h10v10H68zM92 50h10v10H92zM68 70h10v10H68zM92 70h10v10H92zM68 90h10v10H68zM92 90h10v10H92z"/><path d="M120 130V30h3v100M121 32h-60M121 32l-50 8"/></g></svg>';
  };

  /* A little rising line with four dots, for the home page's cost card. */
  ART.mini = function () {
    return '<svg class="mini" viewBox="0 0 60 26" aria-hidden="true"><rect width="60" height="26" rx="4" fill="#fff3c2"/><path d="M6 20 20 15 34 16 52 6" stroke="#e0a800" stroke-width="2" fill="none"/><g fill="#e0a800"><circle cx="6" cy="20" r="2.2"/><circle cx="20" cy="15" r="2.2"/><circle cx="34" cy="16" r="2.2"/><circle cx="52" cy="6" r="2.2"/></g></svg>';
  };

  /* Envelope with a check badge, for the confirm screen. */
  ART.mailCheck = function () {
    return '<svg class="mailcheck" viewBox="0 0 84 70" aria-hidden="true"><g fill="none" stroke="' + Y + '" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"><rect x="4" y="6" width="64" height="46" rx="4"/><path d="M6 10 36 34 66 10"/></g><circle cx="66" cy="52" r="14" fill="#0f2b47" stroke="' + Y + '" stroke-width="3.5"/><path d="m59 52 5 5 9-10" fill="none" stroke="' + Y + '" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  };
})();
