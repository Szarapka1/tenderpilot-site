/* The example content drawn in the design pictures, word for word. Shown only in the example view (?example=1),
   where every page carries the pictures' own "Example ..." labels. None of it is ever mixed into real data. */
(function () {
  'use strict';
  window.EX = {
    dashboard: {
      trade: 'Scaffolding & access', region: 'South East (UK)', stats: [12, 4, 7],
      rows: [
        { t: 'School refurbishment – access works', s: 'Scaffold erection, hire and dismantle', m: 'South East | Est. value: £25,000 – £65,000', c: 'Closes 12 Feb', i: 'building' },
        { t: 'Residential development – scaffolding', s: 'Full scaffold to new build blocks', m: 'South East | Est. value: £40,000 – £120,000', c: 'Closes 15 Feb', i: 'building' },
        { t: 'Hospital maintenance – access package', s: 'Temporary access for façade and roof works', m: 'South East | Est. value: £15,000 – £50,000', c: 'Closes 20 Feb', i: 'hospital' }
      ],
      award: { t: 'Building access works (example)', s: 'South East | Award: £58,000 (example)' },
      watch: { t: 'Scaffold tube (example)', s: 'Indicative: £2.40 – £3.10 per metre (ex. VAT)' }
    },
    tenders: [
      { id: 'ex1', isNew: true, title: 'School roof works', type: 'Local authority', region: 'North West (England)', rkey: 'North West' },
      { id: 'ex2', title: 'Community centre fit-out', type: 'Public sector', region: 'South East (England)', rkey: 'South East' },
      { id: 'ex3', title: 'Housing repairs programme', type: 'Registered provider', region: 'West Midlands (England)', rkey: 'West Midlands' }
    ],
    mapPins: [['Scotland', 'Scotland'], ['North East', 'North East'], ['Northern Ireland', 'N. Ireland'], ['North West', 'North West'], ['Yorkshire and the Humber', 'Yorkshire'], ['West Midlands', 'West Midlands'], ['Wales', 'Wales'], ['East of England', 'East'], ['South West', 'South West'], ['South East', 'South East'], ['London', 'London']],
    mapSheet: [
      { isNew: true, t: 'School roof works', s: 'Local authority • North West' },
      { t: 'Housing repairs programme', s: 'Registered provider • North West' }
    ],
    filters: { trades: ['Scaffolding', 'Access & Temporary Works'], regions: ['London'], min: '£100,000', max: '£250,000' },
    tender: {
      title: 'School roof refurbishment', buyerType: 'Public sector (education)', region: 'England (South East)', deadline: 'TBC (example)',
      scope: ['Refurbishment of existing school roof.', 'Removal of existing covering and associated works.', 'New roof covering, insulation and rainwater goods.', 'Make good and reinstate affected areas.'],
      reqs: ['Relevant trade experience (roofing / refurbishment).', 'Health & safety compliance (e.g. RAMS, risk assessments).', 'Appropriate insurance (e.g. public liability).', 'Ability to work in a live school environment.'],
      docs: ['Tender pack (example).pdf (1.2 MB)', 'Specification (example).pdf (420 KB)', 'Drawings (example).pdf (2.8 MB)']
    },
    brief: {
      comps: [['Secondary school roof works (example)', 'England (South East)'], ['School refurbishment – roof (example)', 'England (East)'], ['Education building roof upgrade (example)', 'England (South West)']],
      assumptions: ['Indicative range based on broadly similar, past awards.', 'Scope, specification, access and programme can vary.', 'Includes typical preliminaries for a school environment.', 'Excludes any unknowns (e.g. structural repairs, asbestos).']
    },
    ask: [['Title', 'Scaffolding Works – Building Refurbishment'], ['Region', 'London (UK)'], ['Trade(s)', 'Scaffolding'], ['Contract size', '£100,000 – £250,000 (example)'], ['Deadline', 'Fri 28 Mar 2025, 17:00 (example)']],
    alerts: { trades: ['Roofing', 'Groundworks', 'Electrical'], area: 'England (all regions)', min: '£10,000', max: '£250,000', freq: 'daily', window: 'Next 30 days' },
    saved: [
      { icon: 'frame', title: 'School roof and façade scaffolding', region: 'West Midlands', trade: 'Scaffolding (roof & elevation)', value: '£50,000 – £150,000 (est.)', deadline: 'Deadline: 24 Feb 2025', short: true },
      { icon: 'building', title: 'Commercial unit refurbishment (scaffolding access)', region: 'South East', trade: 'Access & temporary scaffolding', value: '£20,000 – £80,000 (est.)', deadline: 'Deadline: 03 Mar 2025', short: false },
      { icon: 'house', title: 'Housing maintenance programme (scaffolding package)', region: 'North West', trade: 'Scaffolding (multiple sites)', value: '£30,000 – £120,000 (est.)', deadline: 'Deadline: 10 Mar 2025', short: true }
    ],
    awards: [['School roof works', 'South East'], ['Hospital façade access', 'North West'], ['Council building maintenance', 'Yorkshire']],
    related: [['School façade repairs', 'Scaffolding | South East | Awarded: DD MMM YYYY'], ['College maintenance works', 'Scaffolding | South East | Awarded: DD MMM YYYY']],
    compare: {
      picks: ['Building refurbishment – scaffolding (Example)', 'School works – scaffolding (Example)', 'Public building – scaffolding (Example)'],
      rows: [['Scope', 'Building refurbishment', 'School works', 'Public building'], ['Trade', 'Scaffolding', 'Scaffolding', 'Scaffolding'], ['Region', 'South East', 'North West', 'Midlands'],
        ['Award value (GBP)', '£250,000', '£180,000', '£420,000'], ['Year', '2023', '2022', '2024'], ['Buyer', 'Local authority (Example)', 'Education buyer (Example)', 'Public sector buyer (Example)']]
    },
    companies: [
      { name: 'Supplier from award notice', chips: ['Scaffolding', 'Access'], loc: 'England (Multiple regions)', n: 12 },
      { name: 'Contractor profile', chips: ['Scaffolding', 'Temporary works'], loc: 'London', n: 8 },
      { name: 'Supplier from award notice', chips: ['Access', 'Fall protection'], loc: 'South East', n: 6 },
      { name: 'Contractor profile', chips: ['Scaffolding', 'Access'], loc: 'North West', n: 5 }
    ],
    supplierAwards: [['Scaffolding services', 'London'], ['Access and scaffolding works', 'South East'], ['Temporary access systems', 'North West']],
    buyers: [
      { icon: 'bank', name: 'Local council', meta: 'Public sector • Council', cats: 'Scaffolding, Access systems, Temporary works' },
      { icon: 'cross', name: 'NHS trust', meta: 'Public sector • NHS', cats: 'Scaffolding, Façade access, Maintenance works' },
      { icon: 'school', name: 'School authority', meta: 'Public sector • Education', cats: 'Scaffolding, Roof works, Building refurbishment' }
    ],
    trend: [['2020', 1.0], ['2021', 2.1], ['2022', 3.0], ['2023', 2.6], ['2024', 3.9]],
    mix: [['Scaffolding', 60], ['Access systems', 20], ['Temporary works', 10], ['Other', 10]],
    buyerAwards: [['Scaffolding – roof refurbishment', 'Building works (scaffolding)', '£250,000'], ['Scaffolding – façade works', 'Building works (scaffolding)', '£120,000'], ['Scaffolding – maintenance access', 'Maintenance works (scaffolding)', '£75,000']],
    /* the timber index line as drawn: low at the left, a mild peak near 45%, a dip near 70%, a final rise (shape only, no values) */
    index: [[0, 20], [1, 24], [2, 23], [3, 30], [4, 36], [5, 42], [6, 40], [7, 46], [8, 52], [9, 49], [10, 44], [11, 47], [12, 58], [13, 66]],
    spark: [[0, 4], [1, 6], [2, 5], [3, 8], [4, 7], [5, 10], [6, 12]],
    labour: [['roof', 'Roofer', 'Roofing and roof materials'], ['bolt', 'Electrician', 'Electrical installation and fit-out'], ['digger', 'Groundworker', 'Site preparation and groundworks']],
    account: { email: 'member@example.co.uk', trades: 'Scaffolding (access, design, hire & install)', areas: 'England, Scotland, Wales' }
  };
})();
