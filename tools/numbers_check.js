/* The shared tender analysis job's number check (tools/analysis.py runs this with node): every number in the AI's
   answer must appear in what the AI was given (the notice text, the comparable awards, the rules card). It is the
   advisor's own literal-number rule (app/js/advisor.js checkNumbers / numbersIn), not a copy of it.

   stdin:  { "texts":   [{ "where": "why[0].text", "text": "..." }],   what the AI wrote
             "sources": ["...", ...],                                  every string the AI was given
             "values":  [{ "v": 10300000, "unit": "gbp" }, ...],       structured numbers it was given (gbp, pct, count, times)
             "names":   ["A1 Roofing Ltd", ...] }                      names that may hold digits, written as given
   stdout: { "ok": true|false, "errors": [{ "where", "code", "detail" }], "ledger": <entries> }

   A number in the input is allowed in the form it was written, and a bare number also as pounds (a notice writes
   "250,000" for a value) or, up to 100, as a percentage (a weighting written "70"). */
'use strict';
const path = require('path');
const A = require(path.join(__dirname, '..', 'app', 'js', 'advisor.js'));

function ledgerOf(sources, values) {
  const seen = new Set(), out = [];
  function add(unit, v) {
    if (typeof v !== 'number' || !isFinite(v)) return;
    const k = unit + ':' + v;
    if (seen.has(k)) return;
    seen.add(k);
    out.push({ id: 'n' + out.length, v, unit });
  }
  (Array.isArray(sources) ? sources : []).forEach(s => A.numbersIn(s).forEach(t => {
    if (t.pct) add('pct', t.v);
    else if (t.times) add('times', t.v);
    else if (t.money) add('gbp', t.v);
    else { add('count', t.v); add('gbp', t.v); if (t.v <= 100) add('pct', t.v); }
  }));
  (Array.isArray(values) ? values : []).forEach(x => { if (x && ['gbp', 'pct', 'count', 'times'].includes(x.unit)) add(x.unit, Number(x.v)); });
  return out;
}

function check(req) {
  const ledger = ledgerOf(req.sources, req.values), errors = [];
  (Array.isArray(req.texts) ? req.texts : []).forEach(t => {
    A.checkNumbers(String(t && t.text || ''), ledger, req.names).forEach(e => errors.push({ where: String(t.where || ''), code: e.code, detail: e.detail }));
  });
  return { ok: !errors.length, errors, ledger: ledger.length };
}

if (require.main === module) {
  let raw = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', d => { raw += d; });
  process.stdin.on('end', () => {
    let req;
    try { req = JSON.parse(raw); } catch (e) { process.stdout.write(JSON.stringify({ ok: false, errors: [{ where: 'request', code: 'no_json', detail: 'not JSON' }] })); return; }
    process.stdout.write(JSON.stringify(check(req)));
  });
}
module.exports = { check, ledgerOf };
