'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const B = require('../src/bank');
const G = require('../src/grading');

test('jautājumu bankā ir prasītais minimālais uzdevumu skaits katrā blokā', () => {
  for (const [n, min] of Object.entries(B.MIN_BANK)) {
    const c = B.BANK.filter((q) => q.block === Number(n)).length;
    assert.ok(c >= min, `${n}. blokā ir ${c}, vajag vismaz ${min}`);
  }
});

test('bloku punkti summējas līdz 100', () => {
  assert.equal(B.BLOCKS.reduce((s, b) => s + b.points, 0), 100);
});

test('jautājumu ID ir unikāli, katram ir skaidrojums un atslēgas norāda uz esošām opcijām', () => {
  const ids = new Set();
  const has = (list, id) => list.some((x) => x.id === id);
  for (const q of B.BANK) {
    assert.ok(!ids.has(q.id), `dublikāts ${q.id}`); ids.add(q.id);
    assert.ok(q.explain && q.explain.length > 20, `${q.id} bez skaidrojuma`);
    if (q.type === 'single') assert.ok(has(q.options, q.key), q.id);
    if (q.type === 'multi') q.key.forEach((k) => assert.ok(has(q.options, k), q.id));
    if (q.type === 'match') q.rows.forEach((r) => assert.ok(has(q.options, r.key), q.id));
    if (q.type === 'group') q.rows.forEach((r) => assert.ok(has(q.cats, r.key), q.id));
    if (q.type === 'choose_justify') { assert.ok(has(q.choices, q.key.choice), q.id); assert.ok(has(q.reasons, q.key.reason), q.id); }
    if (q.type === 'risk') {
      assert.ok([1, 2, 3].includes(q.key.lik) && [1, 2, 3].includes(q.key.imp), q.id);
      assert.ok(has(B.TREATMENTS, q.key.treat), q.id);
      assert.ok(q.why.lik && q.why.imp && q.why.treat, `${q.id} bez pamatojuma`);
    }
    if (q.type === 'essay') assert.ok(q.rubric.length >= 2, `${q.id} bez kritērijiem`);
    for (const code of G.possibleDiags(q)) assert.ok(B.DIAG[code], `${q.id}: nezināms diagnostikas kods ${code}`);
  }
});

test('katrs variants summējas precīzi 100,00 punktos (10000 simtdaļas)', () => {
  for (let seed = 1; seed <= 500; seed++) {
    const v = G.buildVariant({ questionOrder: seed % 2 ? 'shuffle' : 'blocks' }, seed);
    assert.equal(v.reduce((s, x) => s + x.pts, 0), 10000);
    for (const b of B.BLOCKS) assert.equal(v.filter((x) => x.block === b.n).reduce((s, x) => s + x.pts, 0), b.points * 100);
  }
  const maxCounts = Object.fromEntries(B.BLOCKS.map((b) => [b.n, G.blockCountRange(b.n).max]));
  const minCounts = Object.fromEntries(B.BLOCKS.map((b) => [b.n, G.blockCountRange(b.n).min]));
  for (const bc of [maxCounts, minCounts]) assert.equal(G.buildVariant({ blockCounts: bc }, 7).reduce((s, x) => s + x.pts, 0), 10000);
});

test('variants ir deterministisks; katram audzēknim 5 riska situācijas un abi skaidrojumi', () => {
  assert.deepEqual(G.buildVariant({}, 1234), G.buildVariant({}, 1234));
  const seen = new Set();
  for (let s = 1; s < 80; s++) {
    const v = G.buildVariant({}, s);
    const risks = v.filter((x) => G.BANK_BY_ID.get(x.qid).type === 'risk');
    assert.equal(risks.length, 5);
    risks.forEach((x) => { seen.add(x.qid); assert.equal(x.pts, 500); });
    const essays = v.filter((x) => G.BANK_BY_ID.get(x.qid).type === 'essay').map((x) => x.qid).sort();
    assert.deepEqual(essays, ['E01', 'E02']);
  }
  assert.equal(seen.size, 7, 'dažādiem audzēkņiem tiek izmantotas visas 7 situācijas');
});

test('riska situācijās pārstāvēti visi apstrādes veidi un visi līmeņi', () => {
  const risks = B.BANK.filter((q) => q.type === 'risk');
  assert.deepEqual([...new Set(risks.map((q) => q.key.treat))].sort(), ['accept', 'avoid', 'mitigate', 'transfer']);
  assert.deepEqual([...new Set(risks.map((q) => B.levelOf(q.key.lik * q.key.imp)))].sort(), ['high', 'low', 'med']);
});

test('publiskajā jautājumā nav atslēgu, skaidrojumu, kritēriju vai diagnostikas', () => {
  const forbidden = new Set(['key', 'explain', 'diag', 'verdictKey', 'why', 'relevant', 'strong', 'cat', 'funcDiag', 'verdictDiag', 'func', 'core', 'w', 'level', 'rubric']);
  const walk = (x, path, qid) => {
    if (Array.isArray(x)) return x.forEach((y, i) => walk(y, `${path}[${i}]`, qid));
    if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) {
      assert.ok(!forbidden.has(k), `${qid}: publiskajā versijā ir lauks ${path}.${k}`);
      walk(v, `${path}.${k}`, qid);
    }
  };
  for (const q of B.BANK) {
    const p = G.publicQuestion(q, 99, true);
    walk(p, '', q.id);
    const json = JSON.stringify(p);
    assert.ok(!json.includes(q.explain.slice(0, 40)), `${q.id}: skaidrojums publisks`);
    if (q.type === 'risk') for (const w of Object.values(q.why)) assert.ok(!json.includes(w.slice(0, 30)), `${q.id}: pamatojums publisks`);
    if (q.type === 'essay') for (const r of q.rubric) assert.ok(!json.includes(r.slice(0, 30)), `${q.id}: kritērijs publisks`);
  }
});

const Q = (id) => G.BANK_BY_ID.get(id);
const grade = (id, a) => G.gradeAnswer(Q(id), G.validateAnswer(Q(id), a));

test('3×3 riska vērtēšana: daļēji punkti un tipiskās kļūdas', () => {
  // R01: V3 × I2 = 6 augsts, mazināt
  assert.equal(grade('R01', { lik: 3, imp: 2, level: 'high', treat: 'mitigate' }).frac, 1);
  assert.deepEqual(grade('R01', { lik: 3, imp: 2, level: 'high', treat: 'mitigate' }).diag, []);
  const swap = grade('R01', { lik: 2, imp: 3, level: 'high', treat: 'mitigate' });
  assert.equal(swap.frac, 0.5); assert.ok(swap.diag.includes('LIK_IMP_SWAP'));
  const arith = grade('R01', { lik: 3, imp: 2, level: 'med', treat: 'mitigate' });
  assert.equal(arith.frac, 0.75); assert.ok(arith.diag.includes('RISK_ARITH'));
  const acc = grade('R02', { lik: 3, imp: 3, level: 'high', treat: 'accept' });
  assert.equal(acc.frac, 0.75); assert.ok(acc.diag.includes('TREAT_ACCEPT_HIGH'));
  assert.ok(grade('R04', { lik: 2, imp: 2, level: 'med', treat: 'mitigate' }).diag.includes('TREAT_MIX'));
  // zemu risku var pieņemt
  assert.equal(grade('R03', { lik: 1, imp: 2, level: 'low', treat: 'accept' }).frac, 1);
  // nepilna atbilde
  assert.equal(G.completeness(Q('R01'), G.validateAnswer(Q('R01'), { lik: 3 })), 'partial');
  assert.throws(() => G.validateAnswer(Q('R01'), { lik: 4 }), G.ValidationError);
  assert.throws(() => G.validateAnswer(Q('R01'), { treat: 'ignore' }), G.ValidationError);
});

test('jēdzienu un ietvaru sajaukšanas diagnostika', () => {
  assert.ok(grade('J02', { v: 'a' }).diag.includes('THREAT_VULN'));
  assert.ok(grade('J04', { v: 'a' }).diag.includes('RISK_INCIDENT'));
  assert.ok(grade('N06', { v: 'b' }).diag.includes('ISO_NIST'));
  assert.ok(grade('O04', { v: 'b' }).diag.includes('OWASP_STANDARD'));
  assert.ok(grade('N03', { v: 'rc' }).diag.includes('CSF_RESPOND_RECOVER'));
  assert.ok(grade('O05', { v: 'a01' }).diag.includes('OWASP_AUTH_ACCESS'));
  assert.ok(grade('O06', { v: 'a02' }).diag.includes('OWASP_MISCONF_SUPPLY'));
  assert.ok(grade('I04', { v: 'd' }).diag.includes('PDCA_MIX'));
  const csf = grade('N02', { v: { c1: 'gv', c2: 'id', c3: 'de', c4: 'pr', c5: 'rs', c6: 'rc' } });
  assert.ok(Math.abs(csf.frac - 4 / 6) < 1e-9); assert.ok(csf.diag.includes('CSF_PROTECT_DETECT'));
  assert.ok(grade('I03', { v: { c1: 'tec' } }).diag.includes('ISO_THEME'));
});

test('„atzīmē visu” nedod punktus', () => {
  for (const q of B.BANK.filter((x) => x.type === 'multi')) {
    const r = grade(q.id, { v: q.options.map((o) => o.id) });
    assert.ok(r.frac < 0.5, `${q.id}: ${r.frac}`);
  }
});

test('pareizās atbildes dod pilnus punktus visiem automātiskajiem tipiem', () => {
  for (const q of B.BANK) {
    let a;
    switch (q.type) {
      case 'single': case 'multi': a = { v: q.key }; break;
      case 'match': case 'group': a = { v: Object.fromEntries(q.rows.map((r) => [r.id, r.key])) }; break;
      case 'choose_justify': a = { choice: q.key.choice, reason: q.key.reason }; break;
      case 'risk': a = { lik: q.key.lik, imp: q.key.imp, level: B.levelOf(q.key.lik * q.key.imp), treat: q.key.treat }; break;
      case 'essay': continue;
      default: throw new Error(q.type);
    }
    const r = grade(q.id, a);
    assert.equal(r.frac, 1, `${q.id}`);
    assert.deepEqual(r.diag, [], `${q.id} pareizai atbildei nedrīkst būt diagnostika`);
  }
});

test('skaidrojumi netiek vērtēti automātiski; līdz vērtējumam rezultāts ir provizorisks', () => {
  const v = G.buildVariant({}, 3);
  const e = v.find((x) => x.qid === 'E01');
  const a = G.validateAnswer(Q('E01'), { text: 'ISO 27001 NIST CSF OWASP Top 10 ISMS sertifikācija Govern Identify Protect' });
  assert.equal(G.completeness(Q('E01'), a), 'complete');
  let s = G.scoreAttempt(v, new Map([['E01', a]]), new Map());
  let row = s.questions.find((x) => x.qid === 'E01');
  assert.equal(row.auto, 0);
  assert.equal(row.manualPending, e.pts);
  assert.equal(s.manualPendingMax, 1000);
  s = G.scoreAttempt(v, new Map([['E01', a]]), new Map([['E01:text', { points: 400, comment: '' }]]));
  row = s.questions.find((x) => x.qid === 'E01');
  assert.equal(row.earned, 400);
  assert.equal(s.manualPendingMax, 500);
  assert.equal(G.completeness(Q('E01'), { text: 'Īss.' }), 'partial');
});

test('atzīmju skala un validācija', () => {
  const sc = G.DEFAULT_SCALE;
  assert.equal(G.gradeFor(1499, sc), 1); assert.equal(G.gradeFor(1500, sc), 2);
  assert.equal(G.gradeFor(8200, sc), 8); assert.equal(G.gradeFor(9500, sc), 10); assert.equal(G.gradeFor(10000, sc), 10);
  assert.throws(() => G.validateScale([{ min: 5, grade: 1 }, { min: 50, grade: 5 }]));
});

test('nederīgas atbildes tiek noraidītas', () => {
  assert.throws(() => G.validateAnswer(Q('J02'), { v: 'zz' }), G.ValidationError);
  assert.throws(() => G.validateAnswer(Q('N02'), { v: { X: 'gv' } }), G.ValidationError);
  assert.throws(() => G.validateAnswer(Q('J02'), 'teksts'), G.ValidationError);
  assert.equal(G.validateAnswer(Q('E01'), { text: 'a'.repeat(5000) }).text.length, 3000);
});
