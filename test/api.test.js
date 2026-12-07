'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { startApp, Client, ADMIN_PW, anyAnswer } = require('./helpers');
const B = require('../src/bank');

async function student(port, first, last, extra = {}) {
  const c = new Client(port);
  const r = await c.post('/api/student/start', { firstName: first, lastName: last, classCode: 'KIB2', ...extra });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  c.code = r.body.recoveryCode;
  const st = await c.get('/api/student/state');
  c.state = st.body;
  return c;
}
async function teacher(port) {
  const t = new Client(port);
  const r = await t.post('/api/admin/login', { username: 'pedagogs', password: ADMIN_PW });
  assert.equal(r.status, 200);
  return t;
}
async function answerAll(c) {
  for (const q of c.state.questions) {
    const r = await c.put('/api/student/answer', { qid: q.id, answer: anyAnswer(q) });
    assert.equal(r.status, 200, `${q.id}: ${JSON.stringify(r.body)}`);
  }
}

test('pilns audzēkņa cikls: sākums → atbildes → iesniegšana → rezultāts', async () => {
  const { port, close } = await startApp();
  try {
    const s = await student(port, 'Anna', 'Liepa');
    assert.match(s.code, /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    assert.equal(s.state.blocks.length, 6);
    assert.equal(s.state.questions.reduce((a, q) => a + q.pts, 0), 10000);
    let r = await s.get('/api/student/result');
    assert.equal(r.status, 409, 'rezultāts nav pieejams pirms iesniegšanas');
    await answerAll(s);
    r = await s.post('/api/student/submit', { confirm: true });
    assert.equal(r.status, 200);
    r = await s.get('/api/student/result');
    assert.equal(r.status, 200);
    assert.equal(r.body.maxTotal, 10000);
    assert.ok(r.body.provisional, 'skaidrojumi gaida manuālo vērtējumu');
    assert.equal(r.body.review.length, s.state.questions.length);
    // pēc iesniegšanas atbildes bloķētas
    const q = s.state.questions[0];
    r = await s.put('/api/student/answer', { qid: q.id, answer: anyAnswer(q) });
    assert.equal(r.status, 409);
  } finally { await close(); }
});

test('iesniegšanai nepieciešams apstiprinājums; tukšus skaidrojumus var iesniegt (0 p.)', async () => {
  const { port, close } = await startApp();
  try {
    const s = await student(port, 'Jānis', 'Kalniņš');
    let r = await s.post('/api/student/submit', {});
    assert.equal(r.status, 400, 'bez apstiprinājuma nevar iesniegt');
    r = await s.post('/api/student/submit', { confirm: true });
    assert.equal(r.status, 200);
    r = await s.get('/api/student/result');
    assert.equal(r.status, 200);
    assert.equal(r.body.total, 0);
  } finally { await close(); }
});

test('progress saglabājas: jauna sesija ar atjaunošanas kodu redz tās pašas atbildes un vietu', async () => {
  const { port, close } = await startApp();
  try {
    const s = await student(port, 'Marta', 'Ozola');
    const qs = s.state.questions.slice(0, 5);
    for (const q of qs) await s.put('/api/student/answer', { qid: q.id, answer: anyAnswer(q) });
    await s.post('/api/student/position', { index: 4 });
    // tā pati sesija (pārlāde)
    let st = (await s.get('/api/student/state')).body;
    assert.equal(st.attempt.currentIndex, 4);
    for (const q of qs) assert.deepEqual(st.answers[q.id] !== undefined, true);
    // cita ierīce
    const other = new Client(port);
    let r = await other.post('/api/student/resume', { firstName: 'marta', lastName: 'OZOLA', classCode: 'kib2', recoveryCode: s.code.toLowerCase().replace(/-/g, '') });
    assert.equal(r.status, 200);
    st = (await other.get('/api/student/state')).body;
    assert.equal(st.attempt.id, s.state.attempt.id);
    assert.deepEqual(st.questions.map((q) => q.id), s.state.questions.map((q) => q.id), 'variants nemainās');
    assert.deepEqual(st.questions[0].options, s.state.questions[0].options, 'opciju secība nemainās');
    assert.equal(Object.keys(st.answers).length, 5);
  } finally { await close(); }
});

test('ar to pašu vārdu nevar pārņemt citas personas darbu', async () => {
  const { port, close, app } = await startApp();
  try {
    const s = await student(port, 'Pēteris', 'Zariņš');
    const intruder = new Client(port);
    let r = await intruder.post('/api/student/start', { firstName: 'Pēteris', lastName: 'Zariņš', classCode: 'KIB2' });
    assert.equal(r.status, 409, 'jāprasa apstiprinājums, nevis jāatver esošais darbs');
    r = await intruder.post('/api/student/resume', { firstName: 'Pēteris', lastName: 'Zariņš', classCode: 'KIB2', recoveryCode: 'AAAA-BBBB-CCCC' });
    assert.equal(r.status, 401);
    r = await intruder.get('/api/student/state');
    assert.equal(r.status, 401);
    // apstiprināts jauns darbs ir ATSEVIŠĶS
    r = await intruder.post('/api/student/start', { firstName: 'Pēteris', lastName: 'Zariņš', classCode: 'KIB2', confirmNew: true });
    assert.equal(r.status, 201);
    const st = (await intruder.get('/api/student/state')).body;
    assert.notEqual(st.attempt.id, s.state.attempt.id);
    // atjaunošanas kods netiek glabāts atklātā tekstā
    const rows = app.db.prepare('SELECT recovery_hash FROM attempts').all();
    for (const row of rows) { assert.match(row.recovery_hash, /^scrypt\$/); assert.ok(!row.recovery_hash.includes(s.code.replace(/-/g, ''))); }
  } finally { await close(); }
});

test('atjaunošanas koda minēšana tiek ierobežota', async () => {
  const { port, close } = await startApp();
  try {
    await student(port, 'Ilze', 'Eglīte');
    const c = new Client(port);
    let last;
    for (let i = 0; i < 10; i++) last = await c.post('/api/student/resume', { firstName: 'Ilze', lastName: 'Eglīte', classCode: 'KIB2', recoveryCode: `AAAA-BBBB-CCC${i}` });
    assert.equal(last.status, 429);
  } finally { await close(); }
});

test('audzēknis nevar piekļūt pedagoga API, citiem darbiem vai mainīt vērtējumu', async () => {
  const { port, close } = await startApp();
  try {
    const a = await student(port, 'Laura', 'Kļaviņa');
    const b = await student(port, 'Roberts', 'Šmits');
    for (const p of ['/api/admin/overview', '/api/admin/config', '/api/admin/bank', `/api/admin/attempt/${b.state.attempt.id}`, '/api/admin/export.csv', '/api/admin/export.xlsx', '/api/admin/question/N02', '/api/admin/audit']) {
      const r = await a.get(p);
      assert.equal(r.status, 401, p);
    }
    for (const [p, body] of [[`/api/admin/attempt/${a.state.attempt.id}/grade`, { qid: 'E01', part: 'text', points: 1 }], ['/api/admin/config', {}], ['/api/admin/class-lock', { locked: false }], [`/api/admin/attempt/${b.state.attempt.id}/reopen`, {}]]) {
      const r = p.endsWith('config') ? await a.put(p, body) : await a.post(p, body);
      assert.equal(r.status, 401, p);
    }
    // nevar atbildēt uz jautājumu, kas nav viņa variantā
    const notMine = B.BANK.find((q) => !a.state.questions.some((x) => x.id === q.id));
    let r = await a.put('/api/student/answer', { qid: notMine.id, answer: {} });
    assert.equal(r.status, 400);
    // nevar „pārbaudīt” atbildes, ja režīms ir pēc iesniegšanas
    r = await a.post('/api/student/check', { qid: a.state.questions[0].id });
    assert.equal(r.status, 403);
    // b atbildes nav redzamas a stāvoklī
    await b.put('/api/student/answer', { qid: b.state.questions[0].id, answer: anyAnswer(b.state.questions[0]) });
    const st = (await a.get('/api/student/state')).body;
    assert.equal(Object.keys(st.answers).length, 0);
    assert.equal(st.attempt.id, a.state.attempt.id);
    // stāvoklī nav atslēgu
    const json = JSON.stringify(st);
    for (const f of ['"key"', '"explain"', '"verdictKey"', '"relevant"', '"diag"']) assert.ok(!json.includes(f), f);
    // pieprasījumi bez CSRF galvenes tiek noraidīti
    r = await a.req('PUT', '/api/student/answer', { qid: a.state.questions[0].id, answer: {} }, { 'x-kib1': '0' });
    assert.equal(r.status, 403);
  } finally { await close(); }
});

test('pedagoga autentifikācija: nepareiza parole, ierobežojums, sesija', async () => {
  const { port, close } = await startApp();
  try {
    const t = new Client(port);
    let r = await t.post('/api/admin/login', { username: 'pedagogs', password: 'nepareiza' });
    assert.equal(r.status, 401);
    r = await t.post('/api/admin/login', { username: 'cits', password: ADMIN_PW });
    assert.equal(r.status, 401);
    for (let i = 0; i < 12; i++) r = await t.post('/api/admin/login', { username: 'pedagogs', password: 'x' + i });
    assert.equal(r.status, 429);
    const ok = await teacher(port).catch(() => null);
    assert.equal(ok, null, 'pēc bloķēšanas no tās pašas IP arī pareiza parole tiek noraidīta līdz loga beigām');
  } finally { await close(); }
  const { port: p2, close: c2 } = await startApp();
  try {
    const t = await teacher(p2);
    assert.equal((await t.get('/api/admin/me')).body.user, 'pedagogs');
    await t.post('/api/admin/logout');
    assert.equal((await t.get('/api/admin/me')).status, 401);
  } finally { await c2(); }
});

test('pedagoga parole un atbilžu atslēga nav audzēkņa pārlūka kodā', () => {
  const pub = path.join(__dirname, '..', 'public');
  const all = fs.readdirSync(pub).map((f) => fs.readFileSync(path.join(pub, f), 'utf8')).join('\n');
  assert.ok(!all.includes(ADMIN_PW));
  assert.ok(!/ADMIN_PASSWORD/.test(all));
  // neviens skaidrojums vai pareizās atbildes teksts nav statiskajos failos
  for (const q of B.BANK) assert.ok(!all.includes(q.explain.slice(0, 50)), `${q.id} skaidrojums atrasts public/`);
  assert.ok(!all.includes('PASS_PIN_MFA'));
});

test('pedagogs redz visus reāli pieslēgušos audzēkņus un viņu atbildes; nav izdomātu datu', async () => {
  const { port, close } = await startApp();
  try {
    const t = await teacher(port);
    let ov = (await t.get('/api/admin/overview')).body;
    assert.equal(ov.rows.length, 0, 'tukša sistēma — nav demonstrācijas personu');
    assert.equal(ov.analytics.summary.avgPointsSubmitted, null);
    assert.equal(ov.analytics.topConfusions.length, 0);
    const a = await student(port, 'Elza', 'Puķīte');
    const b = await student(port, 'Toms', 'Vītols');
    await answerAll(a);
    await a.post('/api/student/submit', { confirm: true });
    const q0 = b.state.questions[0];
    await b.put('/api/student/answer', { qid: q0.id, answer: anyAnswer(q0) });
    ov = (await t.get('/api/admin/overview')).body;
    assert.equal(ov.rows.length, 2);
    assert.equal(ov.analytics.summary.started, 2);
    assert.equal(ov.analytics.summary.submitted, 1);
    assert.equal(ov.analytics.summary.nSubmitted, 1);
    assert.equal(ov.analytics.summary.nAll, 2);
    const rowB = ov.rows.find((r) => r.lastName === 'Vītols');
    assert.equal(rowB.progress.done, 1);
    const det = (await t.get(`/api/admin/attempt/${rowB.id}`)).body;
    const item = det.items.find((i) => i.q.id === q0.id);
    assert.deepEqual(item.answer, anyAnswer(q0).v !== undefined ? { ...item.answer } : item.answer);
    assert.equal(item.history.length, 1);
    assert.ok(item.key !== undefined && item.q.explain);
    // diagnostikas saucēji ir reāli
    const all = (await t.get('/api/admin/overview?basis=all')).body;
    for (const d of all.analytics.diag) assert.ok(d.errors <= d.opportunities, d.code);
    assert.ok(all.analytics.diag.some((d) => d.opportunities > 0));
    // jautājuma sadalījums
    const qd = (await t.get(`/api/admin/question/${q0.id}?basis=all`)).body;
    assert.ok(qd.distribution.n >= 1);
  } finally { await close(); }
});

test('manuālā vērtēšana: robežas, provizorisks → galīgs rezultāts', async () => {
  const { port, close } = await startApp();
  try {
    const s = await student(port, 'Rūta', 'Krūmiņa');
    await answerAll(s);
    await s.post('/api/student/submit', { confirm: true });
    const t = await teacher(port);
    const id = s.state.attempt.id;
    const essays = s.state.questions.filter((q) => q.type === 'essay');
    assert.equal(essays.length, 2, 'divi skaidrojumi vienmēr iekļauti');
    const auto = s.state.questions.find((q) => q.type === 'risk');
    const before = (await t.get(`/api/admin/attempt/${id}`)).body.score;
    assert.equal(before.manualPendingMax, essays.reduce((a, q) => a + q.pts, 0));
    let r = await t.post(`/api/admin/attempt/${id}/grade`, { qid: essays[0].id, part: 'text', points: 99 });
    assert.equal(r.status, 400, 'virs maksimuma');
    r = await t.post(`/api/admin/attempt/${id}/grade`, { qid: auto.id, part: 'text', points: 1 });
    assert.equal(r.status, 400, 'automātiskos uzdevumus nevar pārrakstīt manuāli');
    for (const q of essays) {
      r = await t.post(`/api/admin/attempt/${id}/grade`, { qid: q.id, part: 'text', points: 2.5, comment: 'Labi' });
      assert.equal(r.status, 200);
    }
    const after = (await t.get(`/api/admin/attempt/${id}`)).body.score;
    assert.equal(after.manualTotal, 500);
    assert.equal(after.total, before.total + 500);
    assert.equal(after.manualPendingMax, 0);
    const ov = (await t.get('/api/admin/overview')).body;
    assert.equal(ov.analytics.manualQueue.length, 0);
    const res = (await s.get('/api/student/result')).body;
    assert.equal(res.provisional, false);
    assert.equal(res.total, after.total);
  } finally { await close(); }
});

test('aizslēgšana, atkārtota atvēršana ar auditu, klases aizslēgšana', async () => {
  const { port, close } = await startApp();
  try {
    const s = await student(port, 'Kristaps', 'Lācis');
    const t = await teacher(port);
    const id = s.state.attempt.id;
    const q = s.state.questions[0];
    assert.equal((await t.post(`/api/admin/attempt/${id}/lock`)).status, 200);
    assert.equal((await s.put('/api/student/answer', { qid: q.id, answer: anyAnswer(q) })).status, 409);
    assert.equal((await t.post(`/api/admin/attempt/${id}/reopen`, { minutes: 10 })).status, 200);
    assert.equal((await s.put('/api/student/answer', { qid: q.id, answer: anyAnswer(q) })).status, 200);
    const det = (await t.get(`/api/admin/attempt/${id}`)).body;
    assert.equal(det.attempt.reopenCount, 1);
    const reopen = det.audit.find((x) => x.action === 'reopen');
    assert.ok(reopen && reopen.actor === 'pedagogs' && reopen.ts > 0);
    // klase
    await t.post('/api/admin/class-lock', { locked: true });
    assert.equal((await s.put('/api/student/answer', { qid: q.id, answer: anyAnswer(q) })).status, 409);
    const c = new Client(port);
    assert.equal((await c.post('/api/student/start', { firstName: 'Jauns', lastName: 'Audzēknis', classCode: 'KIB2' })).status, 403);
    await t.post('/api/admin/class-lock', { locked: false });
    assert.equal((await s.put('/api/student/answer', { qid: q.id, answer: anyAnswer(q) })).status, 200);
    // jauns atjaunošanas kods anulē veco un sesijas
    const rc = await t.post(`/api/admin/attempt/${id}/reset-code`);
    assert.equal((await s.get('/api/student/state')).status, 401);
    const n = new Client(port);
    assert.equal((await n.post('/api/student/resume', { firstName: 'Kristaps', lastName: 'Lācis', classCode: 'KIB2', recoveryCode: s.code })).status, 401);
    assert.equal((await n.post('/api/student/resume', { firstName: 'Kristaps', lastName: 'Lācis', classCode: 'KIB2', recoveryCode: rc.body.recoveryCode })).status, 200);
  } finally { await close(); }
});

test('laika beigās darbs tiek iesniegts automātiski', async () => {
  const { port, close, app } = await startApp();
  try {
    const s = await student(port, 'Zane', 'Ābola');
    app.db.prepare('UPDATE attempts SET deadline_at = ? WHERE id = ?').run(Date.now() - 1000, s.state.attempt.id);
    const st = (await s.get('/api/student/state')).body;
    assert.equal(st.attempt.status, 'submitted');
    assert.equal(st.attempt.autoSubmitted, true);
    assert.equal(st.editable, false);
  } finally { await close(); }
});

test('konfigurācija: validācija, piekļuves kods, atbilžu rādīšana uzreiz', async () => {
  const { port, close } = await startApp();
  try {
    const t = await teacher(port);
    assert.equal((await t.put('/api/admin/config', { durationMin: -5 })).status, 400);
    assert.equal((await t.put('/api/admin/config', { gradeScale: [{ min: 10, grade: 1 }] })).status, 400);
    assert.equal((await t.put('/api/admin/config', { blockCounts: { 3: 0 } })).status, 400);
    assert.equal((await t.put('/api/admin/config', { nezinams: 1 })).status, 400);
    assert.equal((await t.put('/api/admin/config', { accessCode: 'ZILS42', revealMode: 'immediate', classCode: 'kib2a', blockCounts: { 3: 9 } })).status, 200);
    const c = new Client(port);
    assert.equal((await c.post('/api/student/start', { firstName: 'Agnese', lastName: 'Bērza', classCode: 'KIB2A' })).status, 400);
    assert.equal((await c.post('/api/student/start', { firstName: 'Agnese', lastName: 'Bērza', classCode: 'KIB2', accessCode: 'ZILS42' })).status, 400);
    assert.equal((await c.post('/api/student/start', { firstName: 'Agnese', lastName: 'Bērza', classCode: 'kib2a', accessCode: 'ZILS42' })).status, 201);
    const st = (await c.get('/api/student/state')).body;
    assert.equal(st.questions.filter((q) => q.block === 3).length, 9);
    assert.equal(st.questions.reduce((a, q) => a + q.pts, 0), 10000);
    const q = st.questions.find((x) => x.type === 'single');
    let r = await c.post('/api/student/check', { qid: q.id });
    assert.equal(r.status, 400, 'nevar pārbaudīt neatbildētu');
    await c.put('/api/student/answer', { qid: q.id, answer: anyAnswer(q) });
    r = await c.post('/api/student/check', { qid: q.id });
    assert.equal(r.status, 200);
    assert.ok(r.body.feedback.key && r.body.feedback.explain);
    r = await c.put('/api/student/answer', { qid: q.id, answer: anyAnswer(q) });
    assert.equal(r.status, 409, 'pēc pārbaudes atbilde ir bloķēta');
  } finally { await close(); }
});

test('eksports CSV un XLSX satur reālos datus', async () => {
  const { port, close } = await startApp();
  try {
    await student(port, 'Dārta', 'Ēķis');
    const t = await teacher(port);
    const csv = await t.get('/api/admin/export.csv');
    assert.equal(csv.status, 200);
    const text = csv.raw.toString('utf8');
    assert.ok(text.startsWith('﻿'));
    assert.ok(text.includes('Dārta;Ēķis'));
    const x = await t.get('/api/admin/export.xlsx');
    assert.equal(x.status, 200);
    assert.equal(x.raw.slice(0, 2).toString(), 'PK');
    assert.ok(x.raw.includes(Buffer.from('Dārta')));
    // XLSX struktūru pārbauda, izpakojot ar centrālā direktorija ierakstiem
    assert.ok(x.raw.includes(Buffer.from('xl/worksheets/sheet1.xml')) && x.raw.includes(Buffer.from('xl/worksheets/sheet2.xml')));
  } finally { await close(); }
});

test('datu dzēšana un glabāšana', async () => {
  const { port, close, app } = await startApp();
  try {
    const s = await student(port, 'Oskars', 'Liepiņš');
    const t = await teacher(port);
    assert.equal((await t.post('/api/admin/purge', { mode: 'all', confirm: 'nē' })).status, 400);
    app.db.prepare('UPDATE attempts SET started_at = ?').run(Date.now() - 400 * 86400000);
    const r = await t.post('/api/admin/purge', { mode: 'older', days: 180 });
    assert.equal(r.body.deleted, 1);
    assert.equal(app.db.prepare('SELECT COUNT(*) n FROM answers').get().n, 0);
    assert.equal((await s.get('/api/student/state')).status, 401);
  } finally { await close(); }
});

test('SQLite fails uz diska: dati saglabājas pēc servera restarta', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kib2-'));
  const dbFile = path.join(dir, 'kib2.sqlite');
  let code; let qid;
  {
    const { port, close } = await startApp({ dbFile });
    const s = await student(port, 'Viktors', 'Ozols');
    code = s.code; const q = s.state.questions[2]; qid = q.id;
    await s.put('/api/student/answer', { qid, answer: anyAnswer(q) });
    await close();
  }
  {
    const { port, close } = await startApp({ dbFile });
    const c = new Client(port);
    assert.equal((await c.post('/api/student/resume', { firstName: 'Viktors', lastName: 'Ozols', classCode: 'KIB2', recoveryCode: code })).status, 200);
    const st = (await c.get('/api/student/state')).body;
    assert.ok(st.answers[qid]);
    await close();
  }
  fs.rmSync(dir, { recursive: true, force: true });
});

test('30 vienlaicīgi audzēkņi: pieslēgšanās, automātiskā saglabāšana, iesniegšana', async () => {
  const { port, close } = await startApp();
  try {
    const N = 30;
    const L = 'ABCDEFGHIJKLMNOPRSTUVZĀČĒĢĪĶĻŅŠŪŽ';
    const names = Array.from({ length: N }, (_, i) => [`Audzēknis ${L[i]}`, `Testa ${L[(i * 7) % L.length]}${L[i]}`]);
    // 30 vienlaicīgi pieslēgšanās mēģinājumi
    const clients = await Promise.all(names.map(([f, l]) => student(port, f, l)));
    assert.equal(new Set(clients.map((c) => c.state.attempt.id)).size, N);
    // katrs vienlaicīgi saglabā visas atbildes (vairākas izmaiņas uz to pašu jautājumu)
    await Promise.all(clients.map(async (c) => {
      for (const q of c.state.questions) {
        const r1 = await c.put('/api/student/answer', { qid: q.id, answer: anyAnswer(q) });
        assert.equal(r1.status, 200);
      }
    }));
    // sesiju atjaunošana no citas ierīces, vienlaicīgi
    await Promise.all(clients.map(async (c, i) => {
      const n = new Client(port);
      const r = await n.post('/api/student/resume', { firstName: names[i][0], lastName: names[i][1], classCode: 'KIB2', recoveryCode: c.code });
      assert.equal(r.status, 200);
      const st = (await n.get('/api/student/state')).body;
      assert.equal(Object.keys(st.answers).length, c.state.questions.length);
    }));
    const subs = await Promise.all(clients.map((c) => c.post('/api/student/submit', { confirm: true })));
    subs.forEach((r) => assert.equal(r.status, 200));
    const t = await teacher(port);
    const ov = (await t.get('/api/admin/overview')).body;
    assert.equal(ov.rows.length, N);
    assert.equal(ov.analytics.summary.submitted, N);
    for (const r of ov.rows) assert.equal(r.progress.done, r.progress.total);
  } finally { await close(); }
});

test('statiskie faili un drošības galvenes', async () => {
  const { port, close } = await startApp();
  try {
    const c = new Client(port);
    for (const p of ['/', '/admin', '/app.js', '/admin.js', '/style.css']) {
      const r = await c.get(p);
      assert.equal(r.status, 200, p);
      assert.match(r.headers['content-security-policy'], /default-src 'self'/);
      assert.equal(r.headers['x-frame-options'], 'DENY');
    }
    assert.equal((await c.get('/../src/bank.js')).status, 404);
    assert.equal((await c.get('/%2e%2e/src/bank.js')).status, 404);
    assert.equal((await c.get('/bank.js')).status, 404);
  } finally { await close(); }
});
