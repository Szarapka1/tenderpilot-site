/* Example mode (?example=1, see data.js). Made-up tenders, every one labelled "(example)", so anyone can tap
   through every screen without signing in. Never mixed with real notices: in example mode the real list is not loaded.
   Dates are set relative to today so the screens always look current.
   Batch M2 (tester 4, a first-time visitor): example mode starts with no profile and nothing saved. It opens on the
   three set-up steps, so the visitor picks their own trade, area and job size; the made-up tenders are then of that
   trade and in that area. The picks are kept for this tab only (sessionStorage "bs:exprefs"), never on the device.
   Awards, prices and who won are always the real published data, in example mode too. */
(function () {
  'use strict';
  var DAY = 864e5, now = Date.now(), KEY = 'bs:exprefs';
  function at(days) { return new Date(now + days * DAY).toISOString().slice(0, 10) + 'T12:00:00Z'; }
  function pub(days) { return new Date(now - days * DAY).toISOString().slice(0, 10); }
  var URL = '';   // batch O: a made-up tender has no notice (the link went to Find a Tender's front page)
  var EMPTY = { trades: [], areas: [], home: '', reach: '', min: '', max: '' };
  /* The made-up jobs: a place, then the trade picked ("School: Groundworks & concrete (example)"). */
  var JOBS = [
    ['ex:1', 'Primary school', 'Example Council', 'ex-council', 'Councils', 140000, 16, 2, 'Open procedure', true, null, 'Example notice. Work at a primary school during the summer holidays. Bidders must hold CHAS or Constructionline Silver. Public liability insurance of \u00a35m is required.'],
    ['ex:2', 'Housing repairs, 3 year term', 'Example Housing Association', 'ex-housing', 'Housing', 220000, 2, 4, 'Open procedure', null, 2, 'Example notice. Reactive and planned repairs to about 600 homes. There is no guarantee of work.'],
    ['ex:3', 'Leisure centre', 'Example Leisure Trust', 'ex-leisure', 'Other', null, 24, 1, 'Restricted procedure', null, null, ''],
    ['ex:4', 'Hospital works framework call-off', 'Example NHS Board', 'ex-nhs', 'NHS', 180000, 30, 9, 'Call-off from a framework agreement', null, null, 'Example notice. Call-off under an existing framework.'],
    ['ex:5', 'Library', 'Example Borough Council', 'ex-borough', 'Councils', 90000, 12, 3, 'Open procedure', true, null, 'Example notice. Work at a library.']
  ];
  var B = window.BS.example = {
    /* The visitor's own picks for this tab (none until they make them). */
    prefs: function () {
      try { var p = JSON.parse(sessionStorage.getItem(KEY) || 'null'); return p && typeof p === 'object' ? Object.assign({}, EMPTY, p) : Object.assign({}, EMPTY); } catch (e) { return Object.assign({}, EMPTY); }
    },
    setPrefs: function (p) { try { sessionStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* private mode: the picks last until the next screen */ } },
    /* Nothing saved in an example: My bids starts empty, as it does for a new account. */
    saved: {},
    /* The made-up tenders for the picks: the first trade picked (or general building), in the home region picked (or the
       next one along when "Anywhere in the UK"); one in another region, so the area filter shows something. */
    tendersFor: function (p) {
      // meta.json may still be on its way (it loads beside the tenders), so the names come from whichever is here
      var meta = (window.BS.data.meta && window.BS.data.meta.trades) ? window.BS.data.meta : B.meta, trade = (p.trades || [])[0] || 'building', regions = meta.regions || B.meta.regions;
      var hit = (meta.trades || []).concat(B.meta.trades).filter(function (x) { return x[0] === trade; })[0];
      var name = hit ? hit[1] : trade, home = p.home || (p.areas || [])[0] || 'North West';
      var other = regions[(regions.indexOf(home) + 1) % regions.length] || 'Wales';
      return JOBS.map(function (j, i) {
        return { id: j[0], title: j[1] + ': ' + name + ' (example)', buyer: j[2], buyer_id: j[3], buyer_kind: j[4], regions: [i === 4 ? other : home], trades: [trade].concat(i === 1 && trade !== 'repairs-maintenance' ? ['repairs-maintenance'] : []),
          value: j[5], deadline: at(j[6]), published: pub(j[7]), method: j[8], sme: j[9], lots: j[10], url: URL, description: j[11], read_whole: true };
      });
    },
    /* Used only when the real meta.json cannot load. */
    meta: { updated: pub(0), trades: [['roofing', 'Roofing'], ['groundworks', 'Groundworks & concrete'], ['electrical', 'Electrical'], ['building', 'General building & new build'], ['repairs-maintenance', 'Repairs & maintenance']],   // and the names example tenders use before meta.json is in
      regions: ['North East', 'North West', 'Yorkshire and the Humber', 'East Midlands', 'West Midlands', 'East of England', 'London', 'South East', 'South West', 'Wales', 'Scotland', 'Northern Ireland'] }
  };
})();
