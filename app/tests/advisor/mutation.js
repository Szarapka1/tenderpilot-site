/* Code mutation check: each line below breaks one rule in advisor.js (a copy in a temp folder); the advisor and
   client tests must then fail. A mutation the tests do not notice is a rule they do not really test.
   Run: node app/tests/advisor/mutation.js   (exit 1 if any mutation survives) */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const SRC = path.join(__dirname, '..', '..', 'js', 'advisor.js');   // batch E: app/js/advisor.js in the repo
const TESTS = [path.join(__dirname, 'advisor.test.js'), path.join(__dirname, 'client.test.js')];
const M = [
  ['literal number check off', "if (!id) err('number'", "if (false) err('number'"],
  ['any literal matches the ledger', 'function ledgerMatch(tok, by) {', "function ledgerMatch(tok, by) { return Object.keys(by)[0] || 'x';"],
  ['money tolerance 20% instead of 0.5%', 'Math.abs(v) * 0.005', 'Math.abs(v) * 0.2'],
  ['times literal matches any unit', "else if (tok.times) ok = x.unit === 'times' &&", 'else if (tok.times) ok = true ||'],
  ['orphan currency or percent sign allowed', "if (/[\\u00a3$\\u20ac%]/.test(rest)) err(", 'if (false) err('],
  ['numbers in words allowed', "if (w) err('number_words'", "if (false) err('number_words'"],
  ['unknown stat placeholder allowed', "if (!by[id]) err('stat_unknown'", "if (false) err('stat_unknown'"],
  ['unknown inline notice allowed', "if (!ctx.refs[ref]) err('notice_unknown'", "if (false) err('notice_unknown'"],
  ['unknown cited notice allowed', "r.cites.forEach(function (c) { if (!refs[c]) errs.push(", 'r.cites.forEach(function (c) { if (false) errs.push('],
  ['awards not sent accepted as refs', '.slice(0, MAX_USED).forEach', '.slice(0, MAX_USED + 50).forEach'],
  ['raw links allowed', "if (RAW_REF.test(bare)) err(", 'if (false) err('],
  ['markup allowed', "if (MARKUP.test(bare)) err(", 'if (false) err('],
  ['other braces allowed', "if (/[{}]/.test(bare)) err('brace'", "if (false) err('brace'"],
  ['confidence may rise', 'if (CONF_RANK[answer.confidence] > cardConf)', 'if (CONF_RANK[answer.confidence] > cardConf + 5)'],
  ['framework may be go', "if (framework && answer.verdict === 'go')", 'if (false)'],
  ['verdict may rise', 'else if (RANK[answer.verdict] < cardRank)', 'else if (RANK[answer.verdict] < cardRank - 5)'],
  ['"Worth a bid" words allowed', 'if (wm && !ctx.goAllowed', 'if (false && wm'],
  ['negation after the advice excuses it', 'NEGATION.test(sn.slice(0, mm.index))', 'NEGATION.test(sn)'],
  ['copy-the-lowest advice allowed', 'if (mm && !NEGATION.test', 'if (false && mm && !NEGATION.test'],
  ['invented ranges allowed', "if (!own && !notice) err('range_invented'", "if (false) err('range_invented'"],
  ['shape: unknown fields allowed', "if (!SCHEMA.properties.hasOwnProperty(k)) err(k, 'unknown field')", 'void 0'],
  ['fill shows text with a gap', '    return bad ? null : out;\n  }\n  function citeOf', '    return out;\n  }\n  function citeOf'],
  ['fallback says go', "source: 'rules', verdict: v,", "source: 'rules', verdict: 'go',"],
  ['tender text leaks into the instructions', "].join('\\n') + retryText(opts.retry);", "].join('\\n') + retryText(opts.retry) + str(tender && tender.description);"],
  ['braces survive in untrusted text', '.replace(/[{}]/g, function', '.replace(/[]/g, function'],
  ['retry codes not filtered', 'return e && CODES.indexOf(e.code) >= 0;', 'return !!e;'],
  ['no retry', 'if (attempts >= 2) return done', 'if (attempts >= 1) return done'],
  ['two retries', 'if (attempts >= 2) return done', 'if (attempts >= 3) return done'],
  ['non-200 done accepted', 'function isDone(r) { return r.http === 200 &&', 'function isDone(r) { return r.http >= 200 &&'],
  ['ok:false done accepted', "r.body.ok === true && r.body.status === 'done'", "r.body.status === 'done'"],
  ['needs polled like working', 'var TERMINAL_WAIT = { queued: 1, working: 1, waiting_parent: 1 };', 'var TERMINAL_WAIT = { queued: 1, working: 1, waiting_parent: 1, needs: 1 };'],
  ['deadline ignored by 5 s', "res({ http: 0, body: null, reason: 'timeout' }); }, left);", "res({ http: 0, body: null, reason: 'timeout' }); }, left + 5000);"],
  ['abort not fired', 'if (ctl) { try { ctl.abort(); }', 'if (false) { try { ctl.abort(); }'],
  ['poll wait 25 not 20', 'Math.min(20, Math.max(1, opts.pollWaitS || 20))', 'Math.min(25, Math.max(1, opts.pollWaitS || 25))']
];

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'advisor-mut-'));
const src = fs.readFileSync(SRC, 'utf8');
let caught = 0;
const lines = [];
for (const [name, from, to] of M) {
  if (!src.includes(from)) { lines.push('MISSING  ' + name + ' (pattern not found: fix the mutation list)'); continue; }
  const file = path.join(dir, 'advisor.js');
  fs.writeFileSync(file, src.split(from).join(to));
  const r = spawnSync(process.execPath, ['--test', ...TESTS], { env: { ...process.env, ADVISOR_PATH: file }, encoding: 'utf8', timeout: 120000 });
  const fail = /# fail (\d+)/.exec(r.stdout || '');
  const failed = r.status !== 0;
  if (failed) caught++;
  lines.push((failed ? 'CAUGHT   ' : 'SURVIVED ') + name + (fail ? ' (' + fail[1] + ' tests failed)' : ''));
}
fs.rmSync(dir, { recursive: true, force: true });
const clean = spawnSync(process.execPath, ['--test', ...TESTS], { encoding: 'utf8' });
lines.push('Unmutated advisor.js: ' + (clean.status === 0 ? 'all tests pass' : 'TESTS FAIL'));
lines.push(caught + ' of ' + M.length + ' rule breaks caught');
console.log(lines.join('\n'));
process.exit(caught === M.length && clean.status === 0 ? 0 : 1);
