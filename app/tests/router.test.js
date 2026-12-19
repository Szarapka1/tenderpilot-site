/* Ask Bidly router: how typed requests are classified. Plain Node, no browser, no network, no AI.
   Run:  node app/next/tests/router.test.js
   "code" = answered by plain code on Bidly's data (zero AI tokens); "worker" = needs the AI assistant (switched off). */
'use strict';
const R = require('../js/router.js');
const META = { trades: [['building', 'General building & new build'], ['roofing', 'Roofing'], ['electrical', 'Electrical'], ['asbestos', 'Asbestos'], ['scaffolding', 'Scaffolding & access']], regions: [] };
const out = []; let fail = 0;
const ok = (name, c) => { out.push((c ? 'PASS ' : 'FAIL ') + name); if (!c) fail++; };
const P = q => R.parse(q, META);
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// [phrase, route, intent, subject, check(parsed) or null]
const CASES = [
  ['roofing tenders in Scotland over £100k closing this week', 'code', 'list', 'tenders', p => eq(p.f.trades, ['roofing']) && eq(p.f.regions, ['Scotland']) && p.f.min === '100000' && p.f.days === 7],
  ['how many open tenders', 'code', 'count', 'tenders', p => !p.f.trades.length && !p.f.regions.length],
  ['median award for electrical', 'code', 'stat', 'awards', p => p.stat === 'median' && eq(p.f.trades, ['electrical'])],
  ['How many roofing tenders are there in Wales?', 'code', 'count', 'tenders', p => eq(p.f.trades, ['roofing']) && eq(p.f.regions, ['Wales'])],
  ['electrical work in London under 50k', 'code', 'list', 'tenders', p => p.f.max === '50000' && eq(p.f.regions, ['London'])],
  ['scaffolding jobs between £50k and £250k', 'code', 'list', 'tenders', p => p.f.min === '50000' && p.f.max === '250000'],
  ['council tenders closing in the next 14 days', 'code', 'list', 'tenders', p => p.f.kind === 'Councils' && p.f.days === 14],
  ['NHS contracts closing today', 'code', 'list', 'tenders', p => p.f.kind === 'NHS' && p.f.today],
  ['biggest tenders in the North West', 'code', 'list', 'tenders', p => p.f.sort === 'value' && eq(p.f.regions, ['North West'])],
  ['new roofing tenders', 'code', 'list', 'tenders', p => p.f.isNew && eq(p.f.trades, ['roofing'])],
  ['tenders closing soonest in the midlands', 'code', 'list', 'tenders', p => p.f.sort === 'closing' && eq(p.f.regions, ['East Midlands', 'West Midlands'])],
  ['average award value for roofing in Scotland', 'code', 'stat', 'awards', p => p.stat === 'mean' && eq(p.f.regions, ['Scotland'])],
  ['total awarded for asbestos in 2025', 'code', 'stat', 'awards', p => p.stat === 'total' && p.f.year === '2025' && eq(p.f.trades, ['asbestos'])],
  ['largest award in Wales', 'code', 'stat', 'awards', p => p.stat === 'max'],
  ['how many awards for plastering in the last 12 months', 'code', 'count', 'awards', p => p.f.months === 12],
  ['who wins most roofing work in London', 'code', 'top', 'winners', p => eq(p.f.trades, ['roofing'])],
  ['top buyers of electrical work', 'code', 'top', 'buyers', null],
  ['tenders that match my profile', 'code', 'list', 'tenders', p => p.f.mine],
  ['how many bids am I tracking', 'code', 'count', 'bids', null],
  ['remind me 3 days before my bids close', 'code', 'remind', 'bids', p => p.daysBefore === 3],
  ['add tender deadlines to my calendar', 'code', 'remind', 'bids', p => p.daysBefore === 2],
  ['alert me when new roofing tenders come up in Wales', 'code', 'alerts', 'tenders', null],
  ['20% of £45,000', 'code', 'calc', '', p => p.calc.value === 9000],
  ['what is 1200 * 1.15?', 'code', 'calc', '', p => Math.abs(p.calc.value - 1380) < 1e-9],
  ['vat on £12,500', 'code', 'calc', '', p => p.calc.value === 15000 && p.calc.vat === 2500],
  ['add 10% overhead to £40k', 'code', 'calc', '', p => Math.abs(p.calc.value - 44000) < 1e-6],
  ['day rate 220 to hourly', 'code', 'calc', '', p => p.calc.value === 27.5],
  ['(250 + 1000) * 1.1', 'code', 'calc', '', p => Math.abs(p.calc.value - 1375) < 1e-9],
  ['SME friendly fencing tenders', 'code', 'list', 'tenders', p => p.f.sme && eq(p.f.trades, ['fencing'])],
  ['median value of open roofing tenders', 'code', 'stat', 'tenders', p => p.stat === 'median'],
  ['tenders mentioning "solar"', 'code', 'list', 'tenders', p => p.f.q === 'solar'],
  ['help', 'code', 'help', '', null],
  // needs interpretation, reasoning or a summary: the Worker (switched off)
  ['summarise the roofing tenders in Scotland', 'worker', 'reason', '', null],
  ['should I bid on the Leeds school roof?', 'worker', 'reason', '', null],
  ['explain what a dynamic purchasing system is', 'worker', 'reason', '', null],
  ['write a cover letter for this tender', 'worker', 'reason', '', null],
  ['which tender is best for a small roofing firm', 'worker', 'reason', '', null],
  ['what are my chances of winning the Glasgow contract', 'worker', 'reason', '', null],
  ['is it worth going for framework work?', 'worker', 'reason', '', null],
  ['what does social value mean in a tender', 'worker', 'reason', '', null],
  ['tell me about Kier', 'worker', 'reason', '', null],
  ['what is the weather in Leeds', 'worker', 'unknown', '', null],
  ['', 'empty', 'empty', '', null]
];
for (const [q, route, intent, subject, check] of CASES) {
  const p = P(q);
  const good = p.route === route && p.intent === intent && (!subject || p.subject === subject) && (!check || !!check(p));
  ok('"' + q + '" -> ' + route + '/' + intent + (subject ? '/' + subject : ''), good);
  if (!good) out.push('     got ' + p.route + '/' + p.intent + '/' + p.subject + ' ' + JSON.stringify(p.f) + (p.calc ? ' calc=' + JSON.stringify(p.calc) : ''));
}
// honesty of the reading itself
ok('a town Bidly cannot place is reported, not silently dropped', P('roofing tenders in Cornwall').unknown.some(x => /cornwall/.test(x)));
ok('a bare amount with no over/under is reported', P('roofing tenders £100k').unknown.length === 1 && !P('roofing tenders £100k').f.min);
ok('a year is not read as an amount of money', P('awards for roofing in 2025').f.min === '' && P('awards for roofing in 2025').f.year === '2025');
ok('"new build" is a trade, not "new tenders"', P('new build tenders').f.trades.includes('building') && !P('new build tenders').f.isNew);
ok('a sum never runs code: letters are refused', R.arith('alert(1)') === null && R.arith('2+2;process.exit()') === null && R.arith('1/0') === null);
ok('money words: 1.5m, 2 million, 250,000', R.money('1.5m') === 1500000 && R.money('2 million') === 2000000 && R.money('250,000') === 250000);
ok('the router file never calls the network or an AI service', !/fetch\(|XMLHttpRequest|sendBeacon|WebSocket|anthropic|openai|api\.|https?:\/\/(?!www\.)/.test(require('fs').readFileSync(__dirname + '/../js/router.js', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')));
ok('at least 25 phrasings are checked', CASES.length >= 25);
console.log(out.join('\n') + '\n' + fail + ' FAIL of ' + out.filter(x => /^(PASS|FAIL)/.test(x)).length);
process.exitCode = fail ? 1 : 0;
