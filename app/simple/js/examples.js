/* Example mode for Bidly Simple (?example=1). Made-up tenders, every one labelled "(example)", so anyone can tap
   through every screen without signing in. Never mixed with real notices: in example mode the real list is not loaded.
   Dates are set relative to today so the screens always look current. */
(function () {
  'use strict';
  var DAY = 864e5, now = Date.now();
  function at(days) { return new Date(now + days * DAY).toISOString().slice(0, 10) + 'T12:00:00Z'; }
  function pub(days) { return new Date(now - days * DAY).toISOString().slice(0, 10); }
  var URL = 'https://www.find-tender.service.gov.uk/';
  window.SIMPLE_EX = {
    prefs: { trades: ['roofing'], areas: ['Scotland'], home: 'Scotland', reach: 'region', min: '50000', max: '250000' },
    tenders: [
      { id: 'ex:1', title: 'School roof replacement (example)', buyer: 'Example Council', buyer_id: 'ex-council', buyer_kind: 'Councils', regions: ['Scotland'], trades: ['roofing'],
        value: 140000, deadline: at(16), published: pub(2), method: 'Open procedure', sme: true, lots: null, url: URL,
        description: 'Example notice. Replacement of the pitched roof at a primary school during the summer holidays. Bidders must hold CHAS or Constructionline Silver. Public liability insurance of £5m is required.' },
      { id: 'ex:2', title: 'Housing roof repairs, 3 year term (example)', buyer: 'Example Housing Association', buyer_id: 'ex-housing', buyer_kind: 'Housing', regions: ['Scotland'], trades: ['roofing', 'repairs-maintenance'],
        value: 220000, deadline: at(2), published: pub(4), method: 'Open procedure', sme: null, lots: 2, url: URL,
        description: 'Example notice. Reactive and planned roof repairs to about 600 homes. There is no guarantee of work.' },
      { id: 'ex:3', title: 'Leisure centre flat roof (example)', buyer: 'Example Leisure Trust', buyer_id: 'ex-leisure', buyer_kind: 'Other', regions: ['Scotland'], trades: ['roofing'],
        value: null, deadline: at(24), published: pub(1), method: 'Restricted procedure', sme: null, lots: null, url: URL, description: '' },
      { id: 'ex:4', title: 'Hospital roof works framework call-off (example)', buyer: 'Example NHS Board', buyer_id: 'ex-nhs', buyer_kind: 'NHS', regions: ['Scotland'], trades: ['roofing'],
        value: 180000, deadline: at(30), published: pub(9), method: 'Call-off from a framework agreement', sme: null, lots: null, url: URL, description: 'Example notice. Call-off under an existing framework.' },
      { id: 'ex:5', title: 'Library roof and gutters (example)', buyer: 'Example Borough Council', buyer_id: 'ex-borough', buyer_kind: 'Councils', regions: ['North West'], trades: ['roofing'],
        value: 90000, deadline: at(12), published: pub(3), method: 'Open procedure', sme: true, lots: null, url: URL, description: 'Example notice. Re-roofing of a library.' }
    ],
    saved: { 'ex:1': { at: pub(1), shortlist: true, archived: false, status: 'preparing' }, 'ex:2': { at: pub(3), shortlist: false, archived: false, status: 'reviewing' } },
    meta: { updated: pub(0), trades: [['roofing', 'Roofing'], ['repairs-maintenance', 'Repairs & maintenance'], ['building', 'General building & new build'], ['electrical', 'Electrical']],
      regions: ['North East', 'North West', 'Yorkshire and the Humber', 'East Midlands', 'West Midlands', 'East of England', 'London', 'South East', 'South West', 'Wales', 'Scotland', 'Northern Ireland'] }
  };
})();
