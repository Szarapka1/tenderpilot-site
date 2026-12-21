/* The shared tender analysis job's number check (tools/analysis.py runs this with node): every number in the AI's
   answer must appear in what the AI was given (the notice text, the comparable awards, the rules card). Digits are
   checked by the advisor's own literal-number rule (app/js/advisor.js checkNumbers / numbersIn), not a copy of it.

   stdin:  { "texts":   [{ "where": "why[0].text", "text": "..." }],   what the AI wrote
             "sources": [["description", "..."], ...],                 every string the AI was given, with its field name
                                                                       (a plain string is read as free text)
             "values":  [{ "v": 10300000, "unit": "gbp" }, ...],       structured numbers it was given (gbp, pct, count, times)
             "names":   ["A1 Roofing Ltd", ...] }                      names that may hold digits, written as given
   stdout: { "ok": true|false, "errors": [{ "where", "code", "detail" }], "ledger": <entries> }

   What a number in the input allows (batch L2: the ledger is narrower, so a number cannot change its kind):
     - in a code, an id, a link or a CPV field: only itself, as written (a CPV code cited as a code), never as money or %;
     - in a date (2027-02-12T10:00:00Z): its year, day, hour and minute, as written, never as money or %;
     - in free text: itself as written; as pounds only when the text wrote it as money (£, GBP, k / m / bn), wrote it with
       thousands commas, or put it next to a money word (value, budget, cost, price...), and never when it is a year, an
       8-digit code or part of a notice number (118229-2026); as a percentage only when written with %, or (up to 100)
       next to a weighting word (weight, quality, price, score...);
     - a structured number: as its unit says (a weight is also allowed bare).
   And in the AI's words (batch L2):
     - number words one to ten (and zero), half, a third, a quarter, double / twice, triple / treble only when the same
       quantity is in the ledger, or the same word is in the input (double and triple need a "times" figure or the word);
     - digits in other scripts are refused; full-width and other compatibility digits (４５) are read as the digits they
       are (Unicode NFKC) and checked like any other; fraction signs (½ ⅓ ¼ ¾) are read as their words.
   And (batch L3, D2): a bare number the AI writes AS MONEY ("valued at 731", "it costs 488", "a budget of 14") must be a
   sum of money it was given (a gbp ledger entry), not merely a count, a year, a day or a notice number. As money means: a
   money word before it in the same sentence (MONEY_BEFORE) or after it (MONEY_AFTER), unless a count noun follows it
   ("up to 24 months"), it is a code or an id ("Lot 2", 2026/27), a year after "in / for / from / by...", or a weighting
   given as one ("price 40" where 40 is a weight). Invisible characters (Unicode Cf) are taken out before reading. */
'use strict';
const path = require('path');
const A = require(path.join(__dirname, '..', 'app', 'js', 'advisor.js'));

const CODE_KEYS = new Set(['id', 'ids', 'cpv', 'cpvs', 'ocid', 'ref', 'url', 'notice_url', 'link', 'legal_basis', 'source', 'scheme',
  'category', 'tag', 'h', 'f', 'client_id', 'key', 'postcode']);
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?)?(?:Z|[+-]\d{2}:?\d{2})?$/;
const FRACTION_SIGNS = { '\u00bd': ' half ', '\u2153': ' a third ', '\u2154': ' two thirds ', '\u00bc': ' a quarter ', '\u00be': ' three quarters ' };
const MONEY_BEFORE = /(?:value|valued|budget|worth|cost|costs|price|priced|estimate|estimated|gbp|\u00a3|sum|amount|total|fee|fees|spend|turnover|insurance|indemnity|cover|up to|maximum of|minimum of|limit)\W+(?:[a-z]+\W+){0,4}$/i;
const MONEY_AFTER = /^\s*(?:gbp|pounds|sterling|ex(?:cluding|cl)?\.?\s+vat|inc(?:luding|l)?\.?\s+vat|\+\s?vat|vat\b|per (?:annum|year|month))/i;
const PCT_BEFORE = /(?:weight\w*|percent\w*|per cent|quality|price|cost|social value|score\w*|marks?|points?|criteri\w*|technical|commercial)\W+(?:[a-z]+\W+){0,2}$/i;
const PCT_AFTER = /^\s*(?:%|per ?cent|percent|marks?|points?)/i;
const ID_BEFORE = /\b(?:notice|ref|reference|id|no\.?|number|cpv|code|lot|tel|phone|ocds|item|section|clause|paragraph|page|version|v)\s*[:#.]?\s*$/i;

function normal(s) {
  return String(s == null ? '' : s).replace(/[\u00bd\u2153\u2154\u00bc\u00be]/g, c => FRACTION_SIGNS[c]).normalize('NFKC').replace(/\p{Cf}/gu, '');
}

function ledgerOf(sources, values) {
  const seen = new Set(), out = [];
  function add(unit, v) {
    if (typeof v !== 'number' || !isFinite(v)) return;
    const k = unit + ':' + v;
    if (seen.has(k)) return;
    seen.add(k);
    out.push({ id: 'n' + out.length, v, unit });
  }
  (Array.isArray(sources) ? sources : []).forEach(src => {
    let key = '', s = src;
    if (Array.isArray(src)) { key = String(src[0] || ''); s = src[1]; } else if (src && typeof src === 'object') { key = String(src.k || ''); s = src.s; }
    s = normal(s);
    const d = ISO_DATE.exec(s.trim());
    if (d) { [d[1], d[3], d[4], d[5]].forEach(x => { if (x != null) add('count', parseInt(x, 10)); }); return; }
    const toks = A.numbersIn(s);
    if (!CODE_KEYS.has(key)) (s.toLowerCase().match(/[a-z]+/g) || []).forEach(w => { if (SMALL.hasOwnProperty(w)) add('count', SMALL[w]); });
    if (CODE_KEYS.has(key)) { toks.forEach(t => add('count', t.v)); return; }
    let from = 0;
    toks.forEach(t => {
      const i = s.indexOf(t.text, from), at = i >= 0 ? i : from, end = at + t.text.length;
      from = end;
      if (t.pct) { add('pct', t.v); return; }
      if (t.times) { add('times', t.v); return; }
      if (t.money) { add('gbp', t.v); return; }
      add('count', t.v);
      const before = s.slice(Math.max(0, at - 40), at), after = s.slice(end, end + 30);
      const grouped = /\d,\d{3}/.test(t.text);
      const yearLike = !grouped && /^\d{4}$/.test(t.text) && t.v >= 1900 && t.v <= 2100;
      const codeLike = (!grouped && /^\d{7,}$/.test(t.text)) || /^[-\/]\d/.test(after) || /\d[-\/]$/.test(before);
      const idLike = ID_BEFORE.test(before);
      if (!yearLike && !codeLike && !idLike && (grouped || MONEY_BEFORE.test(before) || MONEY_AFTER.test(after))) add('gbp', t.v);
      if (t.v <= 100 && !idLike && !codeLike && (PCT_BEFORE.test(before) || PCT_AFTER.test(after))) add('pct', t.v);
    });
  });
  (Array.isArray(values) ? values : []).forEach(x => {
    if (!x || !['gbp', 'pct', 'count', 'times'].includes(x.unit)) return;
    add(x.unit, Number(x.v));
    if (x.unit === 'pct') add('count', Number(x.v));     // a weighting may be written bare: "Quality 60, Price 40"
  });
  return out;
}

// ── number words ──
const SMALL = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const FAMILY = {
  half: ['half', 'halves', 'halve', 'halved', 'halving'],
  double: ['double', 'doubled', 'doubles', 'doubling', 'twice'],
  triple: ['triple', 'tripled', 'triples', 'tripling', 'treble', 'trebled', 'thrice'],
  third: ['third', 'thirds'], quarter: ['quarter', 'quarters']
};
const FAMILY_OF = {};
Object.keys(FAMILY).forEach(f => FAMILY[f].forEach(w => { FAMILY_OF[w] = f; }));
const FRACTION_RE = /\b(a|an|one|two|three)[\s-]+(thirds?|quarters?)\b(?![\s-]*part(?:y|ies)\b)/gi;
const WORD_RE = new RegExp('\\b(' + Object.keys(SMALL).concat(Object.keys(FAMILY_OF)).join('|') + ')\\b', 'gi');
const near = (a, b, t) => Math.abs(a - b) <= t;

function wordsIn(sourceText) {
  const out = new Set();
  (sourceText.toLowerCase().match(/[a-z]+/g) || []).forEach(w => out.add(w));
  return out;
}

function numberWords(text, ledger, sourceWords) {
  const errs = [], has = (unit, v, tol) => ledger.some(x => x.unit === unit && near(x.v, v, tol || 1e-9));
  function refuse(w) { errs.push({ code: 'number_words', detail: '"' + w + '": a number in words that is not in what you were given: write it as the notice writes it, or leave it out' }); }
  const famSeen = f => FAMILY[f].some(w => sourceWords.has(w));
  let rest = text.replace(FRACTION_RE, (m, n, f) => {
    const third = /^third/i.test(f), num = /^(two)$/i.test(n) ? 2 : /^(three)$/i.test(n) ? 3 : 1;
    const v = (third ? 1 / 3 : 1 / 4) * num, pct = v * 100;
    const ok = famSeen(third ? 'third' : 'quarter') || has('pct', Math.round(pct), 0.5) || has('pct', pct, 0.05) || has('count', Math.round(v * 100) / 100, 0.005);
    if (!ok) refuse(m);
    return ' ';
  });
  let m;
  WORD_RE.lastIndex = 0;
  while ((m = WORD_RE.exec(rest))) {
    const w = m[1].toLowerCase(), before = rest.slice(Math.max(0, m.index - 12), m.index), after = rest.slice(m.index + m[0].length, m.index + m[0].length + 12);
    if (SMALL.hasOwnProperty(w)) {
      if (w === 'one' && (/\bno[\s-]$/i.test(before) || /^(?:-off|-stop|\s+or more|\s+another)\b/i.test(after))) continue;
      if (sourceWords.has(w) || has('count', SMALL[w])) continue;
      refuse(m[1]);
      continue;
    }
    const f = FAMILY_OF[w];
    if (f === 'third' || f === 'quarter') continue;    // an ordinal or a period (third party, each quarter): fractions are above
    if (famSeen(f)) continue;
    if (f === 'half' && (has('pct', 50) || has('count', 0.5))) continue;
    if (f === 'double' && has('times', 2)) continue;
    if (f === 'triple' && has('times', 3)) continue;
    refuse(m[1]);
  }
  return errs;
}

// ── batch L3 (D2): a bare number written as money must be money that was given ──
const MONEY_FOLLOW = new Set(['per', 'a', 'an', 'the', 'each', 'for', 'in', 'on', 'at', 'to', 'with', 'plus', 'and', 'or', 'of', 'from', 'excluding',
  'including', 'ex', 'excl', 'inc', 'incl', 'vat', 'gbp', 'pounds', 'pound', 'sterling', 'net', 'gross', 'over', 'across', 'which', 'that', 'is', 'was',
  'are', 'were', 'but', 'so', 'total', 'overall', 'annually', 'as', 'by', 'under', 'before', 'after', 'when', 'if', 'this', 'its', 'their', 'all']);
const YEAR_BEFORE = /\b(?:in|for|from|by|until|till|since|during|before|after|of|to|and|year|years|fy|financial year)\s+$/i;

function bareMoney(text, ledger) {
  const errs = [], gbp = ledger.filter(x => x.unit === 'gbp'), pct = ledger.filter(x => x.unit === 'pct');
  let from = 0;
  A.numbersIn(text).forEach(t => {
    const i = text.indexOf(t.text, from), at = i >= 0 ? i : from, end = at + t.text.length;
    from = end;
    if (t.money || t.pct || t.times) return;                        // written with its own unit: the advisor's rule has it
    const before = text.slice(Math.max(0, at - 40), at).split(/[.!?;:]\s/).pop(), after = text.slice(end, end + 30);
    if (!(MONEY_BEFORE.test(before) || MONEY_AFTER.test(after))) return;
    if (/^[-\/]\d/.test(after) || /\d[-\/]$/.test(before) || ID_BEFORE.test(before)) return;   // a code, a range, an id
    const next = /^\s*-?\s*([a-z]+)/i.exec(after);
    if (next && !MONEY_FOLLOW.has(next[1].toLowerCase()) && !MONEY_AFTER.test(after)) return;      // a count of something
    if (/^\d{4}$/.test(t.text) && t.v >= 1900 && t.v <= 2100 && YEAR_BEFORE.test(before)) return;  // a year
    if (PCT_BEFORE.test(before) && pct.some(x => near(x.v, t.v, 1e-9))) return;                    // a weighting given as one
    if (gbp.some(x => near(x.v, t.v, 0.5))) return;
    errs.push({ code: 'number', detail: '"' + t.text + '" is written as money but is not a sum of money in what you were given: write the sum as given (for example the estimated value), or leave it out' });
  });
  return errs;
}

function check(req) {
  const ledger = ledgerOf(req.sources, req.values), errors = [];
  const srcText = (Array.isArray(req.sources) ? req.sources : []).map(x => normal(Array.isArray(x) ? x[1] : (x && typeof x === 'object' ? x.s : x))).join('\n');
  const sourceWords = wordsIn(srcText);
  const names = (Array.isArray(req.names) ? req.names : []).map(normal);
  (Array.isArray(req.texts) ? req.texts : []).forEach(t => {
    const where = String(t && t.where || ''), raw = String(t && t.text || ''), text = normal(raw);
    const push = e => errors.push({ where, code: e.code, detail: e.detail });
    const other = (text.match(/\p{Nd}/gu) || []).filter(c => !/[0-9]/.test(c));
    if (other.length) push({ code: 'number', detail: '"' + other.slice(0, 3).join('') + '": write numbers in plain digits 0-9' });
    A.checkNumbers(text, ledger, names).forEach(push);
    let bare = text;
    names.filter(n => n && n.length > 2).sort((p, q) => q.length - p.length).forEach(n => { bare = bare.split(n).join(' \u0003 '); });
    numberWords(bare, ledger, sourceWords).forEach(push);
    bareMoney(bare, ledger).forEach(push);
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
module.exports = { check, ledgerOf, numberWords, bareMoney, normal };
