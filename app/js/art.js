/* The splash page drawing: a blueprint building with its yellow scaffold. Inline SVG, nothing loaded from elsewhere.
   Colours are the design tokens in css/tokens.css. */
(function () {
  var ART = window.ART = {};
  var Y = 'var(--accent)';

  /* Home hero: blueprint building, yellow scaffold over its right side, construction lines fading left. */
  ART.hero = function () {
    var s = '<svg class="hero-art" viewBox="0 0 210 360" aria-hidden="true"><defs>' +
      '<linearGradient id="hfade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="var(--muted)" stop-opacity="0"/><stop offset=".55" stop-color="var(--muted)" stop-opacity=".55"/><stop offset="1" stop-color="var(--muted)" stop-opacity=".8"/></linearGradient>' +
      '<linearGradient id="hbot" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--white)" stop-opacity="1"/><stop offset=".86" stop-color="var(--white)" stop-opacity="1"/><stop offset="1" stop-color="var(--white)" stop-opacity="0"/></linearGradient>' +
      '<mask id="hmask"><rect width="210" height="360" fill="url(#hbot)"/></mask></defs><g mask="url(#hmask)">';
    // construction lines to the left (perspective) and the target mark
    s += '<g stroke="url(#hfade)" stroke-width=".8" fill="none"><path d="M70 40 -10 92M70 40 -10 160M70 352 -10 300M70 120 -10 150" stroke-dasharray="3 4"/><path d="M70 40 18 70 18 352"/><path d="M18 70 70 92M18 120h52M18 170h52M18 220h52M18 270h52"/></g>';
    s += '<g stroke="var(--muted)" stroke-opacity=".35" fill="none" stroke-width=".9"><circle cx="16" cy="120" r="9"/><path d="M16 106v28M2 120h28"/></g>';
    // the building: front face with a grid of windows
    s += '<g stroke="var(--body)" stroke-opacity=".75" stroke-width="1.1" fill="none"><path d="M70 40h112v312H70z"/><path d="M70 40 96 26h104l-18 14M200 26v326"/><path d="M70 64h112"/>';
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
})();
