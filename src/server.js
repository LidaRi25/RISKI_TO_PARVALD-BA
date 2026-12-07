'use strict';
const http = require('node:http');
const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const B = require('./bank');
const G = require('./grading');
const S = require('./security');
const A = require('./analytics');
const X = require('./xlsx');
const { openDb, tx } = require('./db');
const C = require('./config');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8' };
const STUDENT_COOKIE = 'kib_s';
const ADMIN_COOKIE = 'kib_a';
const STUDENT_TTL = 12 * 3600 * 1000;
const ADMIN_TTL = 8 * 3600 * 1000;

class HttpError extends Error { constructor(status, msg, extra) { super(msg); this.status = status; this.extra = extra; } }
const fail = (status, msg, extra) => { throw new HttpError(status, msg, extra); };

function normName(s) { return String(s || '').normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('lv'); }
function cleanName(s) { return String(s || '').normalize('NFC').trim().replace(/\s+/g, ' '); }
const NAME_RE = /^[\p{L}][\p{L}\p{M} '’.-]{0,59}$/u;

function createApp(opts = {}) {
  const db = openDb(opts.dbFile || path.join(__dirname, '..', 'data', 'kib2.sqlite'));
  const adminUser = opts.adminUser || 'pedagogs';
  const adminHash = opts.adminPasswordHash;
  if (!adminHash) throw new Error('Nav konfigurēta pedagoga parole');
  const secureCookies = !!opts.secureCookies;
  const limits = { login: 200, loginWindow: 10 * 60 * 1000, resumeFail: 8, adminLogin: 10, api: 6000, ...(opts.limits || {}) };
  const rl = new S.RateLimiter();
  const log = opts.log || ((...a) => console.log(new Date().toISOString(), ...a));

  // ---------------------------------------------------------------- helpers
  const now = () => Date.now();
  const cfg = () => C.loadConfig(db);
  const audit = (actor, action, attemptId, details) => db.prepare('INSERT INTO audit_log(ts, actor, action, attempt_id, details) VALUES (?,?,?,?,?)').run(now(), actor, action, attemptId || null, typeof details === 'string' ? details : JSON.stringify(details || {}));

  function parseCookies(req) {
    const out = {};
    for (const part of String(req.headers.cookie || '').split(';')) {
      const i = part.indexOf('=');
      if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
    }
    return out;
  }
  function setCookie(res, name, value, maxAgeMs) {
    const attrs = [`${name}=${value}`, 'Path=/', 'HttpOnly', 'SameSite=Strict', `Max-Age=${Math.floor(maxAgeMs / 1000)}`];
    if (secureCookies) attrs.push('Secure');
    const prev = res.getHeader('Set-Cookie') || [];
    res.setHeader('Set-Cookie', [...(Array.isArray(prev) ? prev : [prev]), attrs.join('; ')]);
  }
  function createSession(res, role, { attemptId = null, adminUser: au = null, ip }) {
    const token = S.randomToken();
    const ttl = role === 'admin' ? ADMIN_TTL : STUDENT_TTL;
    db.prepare('INSERT INTO sessions(token_hash, role, attempt_id, admin_user, ip, created_at, expires_at) VALUES (?,?,?,?,?,?,?)')
      .run(S.sha256(token), role, attemptId, au, ip, now(), now() + ttl);
    setCookie(res, role === 'admin' ? ADMIN_COOKIE : STUDENT_COOKIE, token, ttl);
  }
  function getSession(req, role) {
    const token = parseCookies(req)[role === 'admin' ? ADMIN_COOKIE : STUDENT_COOKIE];
    if (!token || token.length > 100) return null;
    const s = db.prepare('SELECT * FROM sessions WHERE token_hash = ? AND role = ?').get(S.sha256(token), role);
    if (!s) return null;
    if (s.expires_at < now()) { db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(s.token_hash); return null; }
    return s;
  }
  function destroySession(req, res, role) {
    const name = role === 'admin' ? ADMIN_COOKIE : STUDENT_COOKIE;
    const token = parseCookies(req)[name];
    if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(S.sha256(token));
    setCookie(res, name, '', 0);
  }

  const getAttempt = (id) => db.prepare('SELECT * FROM attempts WHERE id = ?').get(id);
  function loadAnswers(attemptId) {
    const m = new Map(); const checked = new Set(); const updated = new Map();
    for (const r of db.prepare('SELECT qid, answer, checked, updated_at FROM answers WHERE attempt_id = ?').all(attemptId)) {
      m.set(r.qid, JSON.parse(r.answer)); if (r.checked) checked.add(r.qid); updated.set(r.qid, r.updated_at);
    }
    return { answers: m, checked, updated };
  }
  function loadManual(attemptId) {
    const m = new Map();
    for (const r of db.prepare('SELECT * FROM manual_grades WHERE attempt_id = ?').all(attemptId)) m.set(`${r.qid}:${r.part}`, { points: r.points, comment: r.comment, by: r.graded_by, at: r.graded_at });
    return m;
  }
  const variantOf = (attempt) => JSON.parse(attempt.variant);

  function effectiveDeadline(attempt, c) {
    let d = attempt.deadline_at || null;
    if (c.closeAt && !attempt.reopen_count) d = d ? Math.min(d, c.closeAt) : c.closeAt;
    return d;
  }
  /** Ja termiņš beidzies — automātiski iesniedz. */
  function enforceDeadline(attempt, c) {
    if (attempt.status !== 'in_progress') return attempt;
    const d = effectiveDeadline(attempt, c);
    if (d && now() > d) {
      db.prepare("UPDATE attempts SET status = 'submitted', submitted_at = ?, auto_submitted = 1, updated_at = ? WHERE id = ? AND status = 'in_progress'").run(d, now(), attempt.id);
      audit('sistēma', 'auto_submit', attempt.id, 'Laiks beidzās');
      return getAttempt(attempt.id);
    }
    return attempt;
  }
  function sweepDeadlines(c) {
    for (const a of db.prepare("SELECT * FROM attempts WHERE status = 'in_progress'").all()) enforceDeadline(a, c);
  }

  function readBody(req, limit = 64 * 1024) {
    return new Promise((resolve, reject) => {
      let size = 0; const chunks = [];
      req.on('data', (c) => { size += c.length; if (size > limit) { reject(new HttpError(413, 'Pieprasījums par lielu')); req.destroy(); } else chunks.push(c); });
      req.on('end', () => {
        if (!chunks.length) return resolve({});
        try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new HttpError(400, 'Nederīgs JSON')); }
      });
      req.on('error', reject);
    });
  }

  function securityHeaders(res) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    if (secureCookies) res.setHeader('Strict-Transport-Security', 'max-age=15552000');
  }
  function json(res, status, obj) {
    const body = JSON.stringify(obj);
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(body);
  }
  const clientIp = (req) => (opts.trustProxy && req.headers['x-forwarded-for'] ? String(req.headers['x-forwarded-for']).split(',')[0].trim() : req.socket.remoteAddress) || '?';

  function limit(key, max, windowMs) {
    const r = rl.hit(key, max, windowMs);
    if (!r.ok) fail(429, `Pārāk daudz mēģinājumu. Mēģini vēlreiz pēc ${r.retryAfter} s.`, { retryAfter: r.retryAfter });
  }

  // ---------------------------------------------------------------- student views
  function examWindowState(c) {
    const t = now();
    if (c.classLocked) return { open: false, reason: 'Pedagogs ir aizslēdzis pārbaudes darbu.' };
    if (c.openAt && t < c.openAt) return { open: false, reason: 'Pārbaudes darbs vēl nav atvērts.', opensAt: c.openAt };
    if (c.closeAt && t > c.closeAt) return { open: false, reason: 'Pārbaudes darba laiks ir beidzies.' };
    return { open: true };
  }

  function questionFeedback(q, item, answer, row, includeKey, extra = {}) {
    const fb = { qid: q.id, earned: row.earned, max: row.max, auto: row.auto, manual: row.manual, manualPending: row.manualPending, status: row.status, parts: row.parts };
    if (includeKey) {
      fb.key = G.revealKey(q);
      fb.explain = q.explain;
      if (q.type === 'mfa_config') fb.pairExplain = G.explainMfaPair(q, answer && answer.v);
    }
    return { ...fb, ...extra };
  }

  function studentState(attempt, c) {
    const variant = variantOf(attempt);
    const { answers, checked } = loadAnswers(attempt.id);
    const qs = variant.map((it, i) => ({ ...G.publicQuestion(G.BANK_BY_ID.get(it.qid), attempt.seed, c.shuffleOptions), pts: it.pts, index: i }));
    const status = {}; const ansOut = {};
    for (const it of variant) {
      const q = G.BANK_BY_ID.get(it.qid);
      const a = answers.get(it.qid) || null;
      status[it.qid] = G.completeness(q, a);
      if (a) ansOut[it.qid] = a;
    }
    let checkedOut = {};
    if (c.revealMode === 'immediate' && checked.size) {
      const score = G.scoreAttempt(variant, answers, loadManual(attempt.id));
      for (const row of score.questions) if (checked.has(row.qid)) checkedOut[row.qid] = questionFeedback(G.BANK_BY_ID.get(row.qid), null, answers.get(row.qid), row, true);
    }
    const blocks = B.BLOCKS.map((b) => ({ n: b.n, title: b.title, short: b.short, points: b.points, count: variant.filter((x) => x.block === b.n).length }));
    const win = examWindowState(c);
    return {
      attempt: {
        id: attempt.id, firstName: attempt.first_name, lastName: attempt.last_name, classCode: attempt.class_code,
        status: attempt.status, startedAt: attempt.started_at, submittedAt: attempt.submitted_at,
        deadlineAt: effectiveDeadline(attempt, c), currentIndex: attempt.current_index, autoSubmitted: !!attempt.auto_submitted,
      },
      serverNow: now(),
      config: { title: c.title, revealMode: c.revealMode, showTimer: c.showTimer },
      editable: attempt.status === 'in_progress' && !c.classLocked,
      lockReason: attempt.status === 'locked' ? 'Pedagogs ir aizslēdzis tavu darbu.' : (c.classLocked && attempt.status === 'in_progress' ? win.reason : null),
      blocks, questions: qs, answers: ansOut, status, checked: checkedOut,
    };
  }

  function studentResult(attempt, c) {
    const variant = variantOf(attempt);
    const { answers } = loadAnswers(attempt.id);
    const manual = loadManual(attempt.id);
    const score = G.scoreAttempt(variant, answers, manual);
    const includeKey = c.revealMode !== 'score_only';
    const out = {
      total: score.total, maxTotal: score.maxTotal, grade: G.gradeFor(score.total, c.gradeScale),
      provisional: score.manualPendingMax > 0, manualPendingMax: score.manualPendingMax,
      blocks: Object.values(score.blocks), feedback: G.buildFeedback(score),
      submittedAt: attempt.submitted_at, autoSubmitted: !!attempt.auto_submitted, revealMode: c.revealMode,
    };
    if (includeKey) {
      out.review = score.questions.map((row) => {
        const q = G.BANK_BY_ID.get(row.qid);
        const comments = row.parts ? Object.fromEntries(Object.entries(row.parts).filter(([, p]) => p.kind === 'manual' && p.comment).map(([k, p]) => [k, p.comment])) : null;
        return questionFeedback(q, null, answers.get(row.qid), row, true, { comments });
      });
    }
    return out;
  }

  // ---------------------------------------------------------------- student handlers
  async function studentStart(req, res) {
    const ip = clientIp(req);
    limit(`start:${ip}`, limits.login, limits.loginWindow);
    const body = await readBody(req);
    const c = cfg();
    const firstName = cleanName(body.firstName); const lastName = cleanName(body.lastName);
    if (!NAME_RE.test(firstName) || !NAME_RE.test(lastName)) fail(400, 'Ievadi korektu vārdu un uzvārdu (tikai burti, atstarpes, defise).');
    if (String(body.classCode || '').trim().toUpperCase() !== c.classCode) fail(400, 'Nepareizs klases kods.');
    if (c.accessCode && String(body.accessCode || '').trim() !== c.accessCode) fail(400, 'Nepareizs piekļuves kods.');
    const win = examWindowState(c);
    if (!win.open) fail(403, win.reason);
    const nameNorm = `${normName(firstName)}|${normName(lastName)}`;
    const existing = db.prepare('SELECT COUNT(*) AS n FROM attempts WHERE class_code = ? AND name_norm = ?').get(c.classCode, nameNorm).n;
    if (existing && body.confirmNew !== true) {
      fail(409, 'Darbs ar šādu vārdu un uzvārdu jau ir sākts. Ja tas ir tavs darbs — izmanto „Turpināt ar atjaunošanas kodu”. Ja esi cits audzēknis ar tādu pašu vārdu — apstiprini jauna darba izveidi.', { needConfirm: true });
    }
    const id = S.randomId();
    const code = S.recoveryCode();
    const seed = crypto.randomInt(1, 2 ** 31 - 1);
    const variant = G.buildVariant(c, seed);
    const t = now();
    const deadline = c.durationMin > 0 ? t + c.durationMin * 60000 : null;
    db.prepare(`INSERT INTO attempts(id, first_name, last_name, name_norm, class_code, recovery_hash, seed, variant, status, current_index, started_at, deadline_at, created_ip, updated_at)
      VALUES (?,?,?,?,?,?,?,?, 'in_progress', 0, ?, ?, ?, ?)`).run(id, firstName, lastName, nameNorm, c.classCode, S.hashSecret(S.normalizeCode(code)), seed, JSON.stringify(variant), t, deadline, ip, t);
    audit(`audzēknis:${firstName} ${lastName}`, 'start', id, { ip, duplicateName: !!existing });
    createSession(res, 'student', { attemptId: id, ip });
    json(res, 201, { ok: true, recoveryCode: code });
  }

  async function studentResume(req, res) {
    const ip = clientIp(req);
    limit(`start:${ip}`, limits.login, limits.loginWindow);
    const body = await readBody(req);
    const c = cfg();
    const firstName = cleanName(body.firstName); const lastName = cleanName(body.lastName);
    const nameNorm = `${normName(firstName)}|${normName(lastName)}`;
    const classCode = String(body.classCode || '').trim().toUpperCase();
    limit(`resume:${classCode}:${nameNorm}`, limits.resumeFail, 15 * 60 * 1000);
    const code = S.normalizeCode(body.recoveryCode);
    if (code.length !== 12) fail(400, 'Atjaunošanas kodam jābūt 12 simboliem (piem., ABCD-EFGH-JKMN).');
    const candidates = db.prepare('SELECT * FROM attempts WHERE class_code = ? AND name_norm = ?').all(classCode, nameNorm);
    const match = candidates.find((a) => S.verifySecret(code, a.recovery_hash));
    if (!match) { audit('nezināms', 'resume_failed', null, { ip, name: `${firstName} ${lastName}` }); fail(401, 'Vārds, uzvārds, klases kods vai atjaunošanas kods nav pareizs.'); }
    rl.clear(`resume:${classCode}:${nameNorm}`);
    createSession(res, 'student', { attemptId: match.id, ip });
    audit(`audzēknis:${match.first_name} ${match.last_name}`, 'resume', match.id, { ip });
    json(res, 200, { ok: true });
  }

  function requireStudent(req) {
    const s = getSession(req, 'student');
    if (!s) fail(401, 'Sesija nav aktīva. Piesakies vēlreiz ar atjaunošanas kodu.');
    let a = getAttempt(s.attempt_id);
    if (!a) fail(401, 'Darbs nav atrasts.');
    const c = cfg();
    a = enforceDeadline(a, c);
    return { session: s, attempt: a, c };
  }

  async function studentAnswer(req, res) {
    const { attempt, c, session } = requireStudent(req);
    limit(`save:${session.token_hash}`, 400, 60000);
    const body = await readBody(req);
    if (attempt.status !== 'in_progress') fail(409, attempt.status === 'locked' ? 'Pedagogs ir aizslēdzis tavu darbu.' : 'Darbs jau ir iesniegts — atbildes vairs nevar mainīt.');
    if (c.classLocked) fail(409, 'Pedagogs ir aizslēdzis pārbaudes darbu.');
    const variant = variantOf(attempt);
    const qid = String(body.qid || '');
    if (!variant.some((x) => x.qid === qid)) fail(400, 'Šis jautājums nav tavā darbā.');
    const q = G.BANK_BY_ID.get(qid);
    const prev = db.prepare('SELECT checked FROM answers WHERE attempt_id = ? AND qid = ?').get(attempt.id, qid);
    if (prev && prev.checked) fail(409, 'Šī atbilde jau ir pārbaudīta un bloķēta.');
    const norm = G.validateAnswer(q, body.answer);
    const t = now(); const js = JSON.stringify(norm);
    tx(db, () => {
      db.prepare(`INSERT INTO answers(attempt_id, qid, answer, checked, updated_at) VALUES (?,?,?,0,?)
        ON CONFLICT(attempt_id, qid) DO UPDATE SET answer = excluded.answer, updated_at = excluded.updated_at`).run(attempt.id, qid, js, t);
      db.prepare('INSERT INTO answer_events(attempt_id, qid, answer, ts) VALUES (?,?,?,?)').run(attempt.id, qid, js, t);
      db.prepare('UPDATE attempts SET updated_at = ? WHERE id = ?').run(t, attempt.id);
    });
    json(res, 200, { ok: true, savedAt: t, status: G.completeness(q, norm) });
  }

  async function studentPosition(req, res) {
    const { attempt } = requireStudent(req);
    const body = await readBody(req);
    const idx = Number(body.index);
    const n = variantOf(attempt).length;
    if (!Number.isInteger(idx) || idx < 0 || idx >= n) fail(400, 'Nederīgs jautājuma numurs');
    if (attempt.status === 'in_progress') db.prepare('UPDATE attempts SET current_index = ? WHERE id = ?').run(idx, attempt.id);
    json(res, 200, { ok: true });
  }

  async function studentCheck(req, res) {
    const { attempt, c } = requireStudent(req);
    if (c.revealMode !== 'immediate') fail(403, 'Pareizās atbildes tiek rādītas tikai pēc iesniegšanas.');
    if (attempt.status !== 'in_progress' || c.classLocked) fail(409, 'Darbs nav rediģējams.');
    const body = await readBody(req);
    const qid = String(body.qid || '');
    const variant = variantOf(attempt);
    if (!variant.some((x) => x.qid === qid)) fail(400, 'Šis jautājums nav tavā darbā.');
    const q = G.BANK_BY_ID.get(qid);
    if (q.type === 'incident' || q.type === 'essay') fail(400, 'Teksta atbildes vērtē pedagogs pēc iesniegšanas.');
    const row = db.prepare('SELECT answer FROM answers WHERE attempt_id = ? AND qid = ?').get(attempt.id, qid);
    if (!row || G.completeness(q, JSON.parse(row.answer)) !== 'complete') fail(400, 'Vispirms pilnībā atbildi uz jautājumu.');
    db.prepare('UPDATE answers SET checked = 1 WHERE attempt_id = ? AND qid = ?').run(attempt.id, qid);
    const { answers } = loadAnswers(attempt.id);
    const score = G.scoreAttempt(variant, answers, new Map());
    const srow = score.questions.find((x) => x.qid === qid);
    json(res, 200, { ok: true, feedback: questionFeedback(q, null, answers.get(qid), srow, true) });
  }

  async function studentSubmit(req, res) {
    const { attempt, c } = requireStudent(req);
    const body = await readBody(req);
    if (attempt.status === 'submitted') return json(res, 200, { ok: true, already: true });
    if (attempt.status !== 'in_progress') fail(409, 'Pedagogs ir aizslēdzis tavu darbu.');
    if (c.classLocked) fail(409, 'Pedagogs ir aizslēdzis pārbaudes darbu.');
    if (body.confirm !== true) fail(400, 'Iesniegšana jāapstiprina.');
    const variant = variantOf(attempt);
    const { answers } = loadAnswers(attempt.id);
    const missing = [];
    for (const it of variant) {
      const m = G.missingRequired(G.BANK_BY_ID.get(it.qid), answers.get(it.qid));
      if (m.length) missing.push({ qid: it.qid, fields: m });
    }
    if (missing.length) fail(400, 'Aizpildi obligātos noslēguma incidenta laukus: ' + missing.flatMap((m) => m.fields).join(', ') + '.', { missing });
    const t = now();
    db.prepare("UPDATE attempts SET status = 'submitted', submitted_at = ?, updated_at = ? WHERE id = ? AND status = 'in_progress'").run(t, t, attempt.id);
    audit(`audzēknis:${attempt.first_name} ${attempt.last_name}`, 'submit', attempt.id, '');
    json(res, 200, { ok: true });
  }

  // ---------------------------------------------------------------- admin
  function requireAdmin(req) {
    const s = getSession(req, 'admin');
    if (!s) fail(401, 'Nepieciešama pedagoga pieslēgšanās.');
    return s;
  }

  async function adminLogin(req, res) {
    const ip = clientIp(req);
    limit(`admin:${ip}`, limits.adminLogin, 15 * 60 * 1000);
    const body = await readBody(req);
    const userOk = typeof body.username === 'string' && body.username.length < 100 &&
      crypto.timingSafeEqual(Buffer.from(S.sha256(body.username)), Buffer.from(S.sha256(adminUser)));
    const passOk = S.verifySecret(String(body.password || '').slice(0, 200), adminHash);
    if (!userOk || !passOk) { audit('nezināms', 'admin_login_failed', null, { ip }); fail(401, 'Nepareizs lietotājvārds vai parole.'); }
    rl.clear(`admin:${ip}`);
    createSession(res, 'admin', { adminUser, ip });
    audit(adminUser, 'admin_login', null, { ip });
    json(res, 200, { ok: true, user: adminUser });
  }

  function loadAllData(c) {
    sweepDeadlines(c);
    const attempts = db.prepare('SELECT * FROM attempts ORDER BY started_at').all();
    const ansRows = db.prepare('SELECT attempt_id, qid, answer FROM answers').all();
    const manRows = db.prepare('SELECT * FROM manual_grades').all();
    const ans = new Map(); const man = new Map();
    for (const r of ansRows) { if (!ans.has(r.attempt_id)) ans.set(r.attempt_id, new Map()); ans.get(r.attempt_id).set(r.qid, JSON.parse(r.answer)); }
    for (const r of manRows) { if (!man.has(r.attempt_id)) man.set(r.attempt_id, new Map()); man.get(r.attempt_id).set(`${r.qid}:${r.part}`, { points: r.points, comment: r.comment }); }
    return attempts.map((a) => {
      const answers = ans.get(a.id) || new Map();
      const score = G.scoreAttempt(variantOf(a), answers, man.get(a.id) || new Map());
      return { attempt: a, answers, score };
    });
  }

  function attemptRow(d, c, dupNames) {
    const a = d.attempt; const s = d.score;
    const total = s.questions.length; const done = s.questions.filter((q) => q.status === 'complete').length;
    let status = 'Pilda';
    if (a.status === 'locked') status = 'Aizslēgts';
    else if (a.status === 'submitted') status = s.manualPendingMax > 0 ? 'Iesniegts — gaida manuālo vērtējumu' : 'Iesniegts — novērtēts';
    return {
      id: a.id, firstName: a.first_name, lastName: a.last_name, classCode: a.class_code, startedAt: a.started_at, submittedAt: a.submitted_at,
      deadlineAt: effectiveDeadline(a, c), status: a.status, statusText: status, autoSubmitted: !!a.auto_submitted, reopenCount: a.reopen_count,
      progress: { done, total }, total: s.total, autoTotal: s.autoTotal, manualTotal: s.manualTotal, manualPendingMax: s.manualPendingMax,
      grade: G.gradeFor(s.total, c.gradeScale), provisional: s.manualPendingMax > 0 && a.status !== 'in_progress',
      blocks: Object.fromEntries(Object.values(s.blocks).map((b) => [b.n, { earned: b.earned, max: b.max, pct: b.pct }])),
      duplicateName: dupNames.has(a.name_norm), updatedAt: a.updated_at,
    };
  }

  function adminOverview(req, res, url) {
    requireAdmin(req);
    const c = cfg();
    const basis = url.searchParams.get('basis') === 'all' ? 'all' : 'submitted';
    const data = loadAllData(c);
    const counts = new Map(); data.forEach((d) => counts.set(d.attempt.name_norm, (counts.get(d.attempt.name_norm) || 0) + 1));
    const dup = new Set([...counts].filter(([, n]) => n > 1).map(([k]) => k));
    json(res, 200, {
      serverNow: now(), config: { classLocked: c.classLocked, classCode: c.classCode, revealMode: c.revealMode },
      blocks: B.BLOCKS.map((b) => ({ n: b.n, title: b.title, short: b.short, points: b.points })),
      rows: data.map((d) => attemptRow(d, c, dup)),
      analytics: A.classAnalytics(data, basis, c.gradeScale),
    });
  }

  function fullQuestion(q) {
    return { ...q, diagLabels: [...G.possibleDiags(q)].map((code) => ({ code, label: B.DIAG[code].label })) };
  }

  function adminAttempt(req, res, id) {
    requireAdmin(req);
    const c = cfg();
    let a = getAttempt(id); if (!a) fail(404, 'Darbs nav atrasts');
    a = enforceDeadline(a, c);
    const variant = variantOf(a);
    const { answers, checked, updated } = loadAnswers(a.id);
    const manual = loadManual(a.id);
    const score = G.scoreAttempt(variant, answers, manual);
    const events = db.prepare('SELECT qid, answer, ts FROM answer_events WHERE attempt_id = ? ORDER BY ts, id').all(a.id);
    const evByQ = new Map(); for (const e of events) { if (!evByQ.has(e.qid)) evByQ.set(e.qid, []); evByQ.get(e.qid).push({ ts: e.ts, answer: JSON.parse(e.answer) }); }
    const items = variant.map((it, i) => {
      const q = G.BANK_BY_ID.get(it.qid);
      const row = score.questions[i];
      return {
        index: i, q: fullQuestion(q), key: G.revealKey(q), public: G.publicQuestion(q, a.seed, c.shuffleOptions), answer: answers.get(it.qid) || null, row,
        checked: checked.has(it.qid), updatedAt: updated.get(it.qid) || null, history: evByQ.get(it.qid) || [],
        manual: Object.fromEntries([...manual].filter(([k]) => k.startsWith(it.qid + ':')).map(([k, v]) => [k.split(':')[1], v])),
        pairExplain: q.type === 'mfa_config' ? G.explainMfaPair(q, answers.get(it.qid) && answers.get(it.qid).v) : undefined,
      };
    });
    const auditRows = db.prepare('SELECT ts, actor, action, details FROM audit_log WHERE attempt_id = ? ORDER BY ts').all(a.id);
    json(res, 200, {
      attempt: { id: a.id, firstName: a.first_name, lastName: a.last_name, classCode: a.class_code, status: a.status, startedAt: a.started_at, submittedAt: a.submitted_at, deadlineAt: effectiveDeadline(a, c), autoSubmitted: !!a.auto_submitted, reopenCount: a.reopen_count, currentIndex: a.current_index, ip: a.created_ip },
      score, grade: G.gradeFor(score.total, c.gradeScale), feedback: G.buildFeedback(score), items, audit: auditRows,
      blocksMeta: B.BLOCKS, statuses: B.MATRIX_STATUSES, controlTypes: B.CONTROL_TYPES, controlFuncs: B.CONTROL_FUNCS, incidentLevels: B.INCIDENT_LEVELS, factorCats: B.FACTOR_CATS, textPrompts: B.INC_TEXT_PROMPTS,
    });
  }

  async function adminGrade(req, res, id) {
    const s = requireAdmin(req);
    const body = await readBody(req);
    const a = getAttempt(id); if (!a) fail(404, 'Darbs nav atrasts');
    const variant = variantOf(a);
    const it = variant.find((x) => x.qid === body.qid);
    if (!it) fail(400, 'Jautājums nav šajā darbā');
    const pm = (G.partMax(G.BANK_BY_ID.get(it.qid), it.pts) || {})[body.part];
    if (!pm || pm.kind !== 'manual') fail(400, 'Šo daļu nevērtē manuāli');
    const comment = String(body.comment || '').slice(0, 2000);
    if (body.points === null || body.points === '') {
      db.prepare('DELETE FROM manual_grades WHERE attempt_id = ? AND qid = ? AND part = ?').run(id, body.qid, body.part);
      audit(s.admin_user, 'manual_grade_cleared', id, { qid: body.qid, part: body.part });
      return json(res, 200, { ok: true });
    }
    const pts = Number(body.points);
    if (!Number.isFinite(pts)) fail(400, 'Punktiem jābūt skaitlim');
    const cp = Math.round(pts * 100);
    if (cp < 0 || cp > pm.max) fail(400, `Punktiem jābūt no 0 līdz ${G.fmtPts(pm.max)}`);
    db.prepare(`INSERT INTO manual_grades(attempt_id, qid, part, points, comment, graded_by, graded_at) VALUES (?,?,?,?,?,?,?)
      ON CONFLICT(attempt_id, qid, part) DO UPDATE SET points = excluded.points, comment = excluded.comment, graded_by = excluded.graded_by, graded_at = excluded.graded_at`)
      .run(id, body.qid, body.part, cp, comment, s.admin_user, now());
    audit(s.admin_user, 'manual_grade', id, { qid: body.qid, part: body.part, points: G.fmtPts(cp) });
    json(res, 200, { ok: true });
  }

  async function adminAttemptAction(req, res, id, action) {
    const s = requireAdmin(req);
    const body = await readBody(req);
    const c = cfg();
    const a = getAttempt(id); if (!a) fail(404, 'Darbs nav atrasts');
    const t = now(); const ip = clientIp(req);
    switch (action) {
      case 'lock':
        if (a.status !== 'in_progress') fail(409, 'Aizslēgt var tikai darbu, kas tiek pildīts.');
        db.prepare("UPDATE attempts SET status = 'locked', updated_at = ? WHERE id = ?").run(t, id);
        audit(s.admin_user, 'lock', id, { ip });
        return json(res, 200, { ok: true });
      case 'reopen': {
        const minutes = body.minutes === undefined ? c.reopenMinutes : Number(body.minutes);
        if (!Number.isInteger(minutes) || minutes < 1 || minutes > 600) fail(400, 'Minūtēm jābūt 1–600');
        if (a.status === 'in_progress') fail(409, 'Darbs jau ir atvērts.');
        db.prepare("UPDATE attempts SET status = 'in_progress', submitted_at = NULL, auto_submitted = 0, deadline_at = ?, reopen_count = reopen_count + 1, updated_at = ? WHERE id = ?").run(t + minutes * 60000, t, id);
        db.prepare('UPDATE answers SET checked = 0 WHERE attempt_id = ?').run(id);
        audit(s.admin_user, 'reopen', id, { ip, minutes, previousStatus: a.status, previousSubmittedAt: a.submitted_at });
        return json(res, 200, { ok: true });
      }
      case 'submit':
        if (a.status === 'submitted') fail(409, 'Darbs jau ir iesniegts.');
        db.prepare("UPDATE attempts SET status = 'submitted', submitted_at = ?, updated_at = ? WHERE id = ?").run(t, t, id);
        audit(s.admin_user, 'submit_by_teacher', id, { ip });
        return json(res, 200, { ok: true });
      case 'reset-code': {
        const code = S.recoveryCode();
        db.prepare('UPDATE attempts SET recovery_hash = ? WHERE id = ?').run(S.hashSecret(S.normalizeCode(code)), id);
        db.prepare("DELETE FROM sessions WHERE role = 'student' AND attempt_id = ?").run(id);
        audit(s.admin_user, 'reset_recovery_code', id, { ip });
        return json(res, 200, { ok: true, recoveryCode: code });
      }
      case 'delete':
        if (body.confirm !== true) fail(400, 'Dzēšana jāapstiprina');
        db.prepare('DELETE FROM attempts WHERE id = ?').run(id);
        purgeOrphanAudit();
        audit(s.admin_user, 'delete_attempt', id, { ip });
        return json(res, 200, { ok: true });
      default: fail(404, 'Nezināma darbība');
    }
    return null;
  }

  async function adminConfig(req, res) {
    const s = requireAdmin(req);
    if (req.method === 'GET') {
      const c = cfg();
      return json(res, 200, { config: c, blocks: B.BLOCKS.map((b) => ({ ...b, ...G.blockCountRange(b.n), bankSize: B.BANK.filter((q) => q.block === b.n).length })) });
    }
    const body = await readBody(req);
    const patch = C.validatePatch(body);
    const merged = { ...cfg(), ...patch };
    if (merged.openAt && merged.closeAt && merged.openAt >= merged.closeAt) fail(400, 'Aizvēršanas laikam jābūt pēc atvēršanas laika');
    C.saveConfig(db, patch);
    audit(s.admin_user, 'config', null, patch);
    json(res, 200, { ok: true, config: cfg() });
  }

  function adminQuestion(req, res, qid, url) {
    requireAdmin(req);
    const q = G.BANK_BY_ID.get(qid); if (!q) fail(404, 'Jautājums nav atrasts');
    const c = cfg();
    const basis = url.searchParams.get('basis') === 'all' ? 'all' : 'submitted';
    const data = loadAllData(c).filter((d) => basis === 'all' || d.attempt.submitted_at);
    const list = data.map((d) => d.answers.get(qid)).filter(Boolean);
    const served = data.filter((d) => variantOf(d.attempt).some((x) => x.qid === qid)).length;
    json(res, 200, { q: fullQuestion(q), public: G.publicQuestion(q, 0, false), key: G.revealKey(q), served, basis, distribution: A.questionDistribution(q, list) });
  }

  function adminBank(req, res) {
    requireAdmin(req);
    json(res, 200, { blocks: B.BLOCKS, questions: B.BANK.map((q) => ({ ...fullQuestion(q), public: G.publicQuestion(q, 0, false), key: G.revealKey(q) })), diag: B.DIAG, statuses: B.MATRIX_STATUSES, controlTypes: B.CONTROL_TYPES, controlFuncs: B.CONTROL_FUNCS, incidentLevels: B.INCIDENT_LEVELS, factorCats: B.FACTOR_CATS });
  }

  const fmtDate = (t) => (t ? new Date(t).toLocaleString('lv-LV', { hour12: false }) : '');
  function exportRows(c) {
    const data = loadAllData(c);
    const head = ['ID', 'Vārds', 'Uzvārds', 'Klase', 'Sākts', 'Iesniegts', 'Statuss', 'Automātiski iesniegts', 'Atbildēti', 'Jautājumi', 'Automātiskie punkti', 'Manuālie punkti', 'Gaida manuālo (maks. p.)', 'Kopā punkti', 'Atzīme', 'Provizoriska atzīme',
      ...B.BLOCKS.map((b) => `${b.n}. ${b.short} (p. no ${b.points})`)];
    const rows = [head];
    for (const d of data) {
      const a = d.attempt; const s = d.score;
      rows.push([a.id, a.first_name, a.last_name, a.class_code, fmtDate(a.started_at), fmtDate(a.submitted_at),
        a.status === 'in_progress' ? 'pilda' : a.status === 'locked' ? 'aizslēgts' : 'iesniegts', a.auto_submitted ? 'jā' : 'nē',
        s.questions.filter((q) => q.status === 'complete').length, s.questions.length,
        s.autoTotal / 100, s.manualTotal / 100, s.manualPendingMax / 100, s.total / 100, G.gradeFor(s.total, c.gradeScale), s.manualPendingMax > 0 ? 'jā' : 'nē',
        ...B.BLOCKS.map((b) => s.blocks[b.n].earned / 100)]);
    }
    const qhead = ['Darba ID', 'Vārds', 'Uzvārds', 'Nr.', 'Jautājums', 'Bloks', 'Tips', 'Statuss', 'Maks. punkti', 'Automātiskie', 'Manuālie', 'Kopā', 'Diagnostika'];
    const qrows = [qhead];
    for (const d of data) {
      d.score.questions.forEach((r, i) => qrows.push([d.attempt.id, d.attempt.first_name, d.attempt.last_name, i + 1, r.qid, r.block, r.type,
        r.status === 'complete' ? 'atbildēts' : r.status === 'partial' ? 'daļēji' : 'nav atbildēts', r.max / 100, r.auto / 100, r.manual / 100, r.earned / 100,
        [...new Set(r.diag)].map((code) => B.DIAG[code].label).join('; ')]));
    }
    return { rows, qrows };
  }
  function adminExport(req, res, kind, url) {
    const s = requireAdmin(req);
    const c = cfg();
    const { rows, qrows } = exportRows(c);
    const stamp = new Date().toISOString().slice(0, 10);
    audit(s.admin_user, 'export', null, { kind });
    if (kind === 'xlsx') {
      const buf = X.buildXlsx([{ name: 'Rezultāti', rows }, { name: 'Jautājumi', rows: qrows }]);
      res.writeHead(200, { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="KIB2-rezultati-${stamp}.xlsx"`, 'Cache-Control': 'no-store' });
      return res.end(buf);
    }
    const which = url.searchParams.get('what') === 'questions' ? qrows : rows;
    const name = url.searchParams.get('what') === 'questions' ? 'jautajumi' : 'rezultati';
    res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="KIB2-${name}-${stamp}.csv"`, 'Cache-Control': 'no-store' });
    return res.end(X.buildCsv(which));
  }

  async function adminPurge(req, res) {
    const s = requireAdmin(req);
    const body = await readBody(req);
    let n = 0;
    if (body.mode === 'older') {
      const days = Number(body.days);
      if (!Number.isInteger(days) || days < 1) fail(400, 'Norādi dienu skaitu');
      n = db.prepare('DELETE FROM attempts WHERE started_at < ?').run(now() - days * 86400000).changes;
    } else if (body.mode === 'all') {
      if (body.confirm !== 'DZĒST') fail(400, 'Lai dzēstu visus datus, ieraksti DZĒST');
      n = db.prepare('DELETE FROM attempts').run().changes;
      db.prepare("DELETE FROM sessions WHERE role = 'student'").run();
    } else fail(400, 'Nezināms režīms');
    purgeOrphanAudit(body.mode === 'all');
    audit(s.admin_user, 'purge', null, { mode: body.mode, days: body.days, deleted: n });
    json(res, 200, { ok: true, deleted: n });
  }

  /** Dzēš audita ierakstus ar personas datiem par jau dzēstiem darbiem. */
  function purgeOrphanAudit(all) {
    db.prepare("DELETE FROM audit_log WHERE attempt_id IS NOT NULL AND attempt_id NOT IN (SELECT id FROM attempts) AND action NOT IN ('delete_attempt')").run();
    if (all) db.prepare("DELETE FROM audit_log WHERE action = 'resume_failed'").run();
  }

  function adminAudit(req, res) {
    requireAdmin(req);
    const rows = db.prepare(`SELECT l.ts, l.actor, l.action, l.attempt_id, l.details, a.first_name, a.last_name FROM audit_log l
      LEFT JOIN attempts a ON a.id = l.attempt_id ORDER BY l.id DESC LIMIT 500`).all();
    json(res, 200, { rows });
  }

  // ---------------------------------------------------------------- static
  function serveStatic(req, res, pathname) {
    let rel = pathname === '/' ? 'index.html' : pathname === '/admin' || pathname === '/admin/' ? 'admin.html' : pathname.slice(1);
    rel = path.normalize(rel).replace(/^([.][.][/\\])+/, '');
    const file = path.join(PUBLIC_DIR, rel);
    if (!file.startsWith(PUBLIC_DIR + path.sep)) return notFound(res);
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) return notFound(res);
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': rel.endsWith('.html') ? 'no-cache' : 'public, max-age=300' });
      fs.createReadStream(file).pipe(res);
    });
  }
  function notFound(res) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Nav atrasts'); }

  // ---------------------------------------------------------------- router
  async function route(req, res) {
    securityHeaders(res);
    const url = new URL(req.url, 'http://localhost');
    const p = url.pathname;
    const m = req.method;
    if (!p.startsWith('/api/')) {
      if (m !== 'GET' && m !== 'HEAD') return notFound(res);
      return serveStatic(req, res, p);
    }
    limit(`api:${clientIp(req)}`, limits.api, 60000);
    if (m !== 'GET' && !(req.headers['content-type'] || '').startsWith('application/json')) fail(415, 'Nepieciešams JSON');
    if (m !== 'GET' && req.headers['x-kib1'] !== '1') fail(403, 'Pieprasījums noraidīts');

    if (p === '/api/health' && m === 'GET') return json(res, 200, { ok: true });
    if (p === '/api/public/info' && m === 'GET') {
      const c = cfg(); const w = examWindowState(c);
      return json(res, 200, { title: c.title, accessCodeRequired: !!c.accessCode, open: w.open, reason: w.reason || null, opensAt: w.opensAt || null, durationMin: c.durationMin });
    }
    // audzēknis
    if (p === '/api/student/start' && m === 'POST') return studentStart(req, res);
    if (p === '/api/student/resume' && m === 'POST') return studentResume(req, res);
    if (p === '/api/student/state' && m === 'GET') { const { attempt, c } = requireStudent(req); return json(res, 200, studentState(attempt, c)); }
    if (p === '/api/student/answer' && m === 'PUT') return studentAnswer(req, res);
    if (p === '/api/student/position' && m === 'POST') return studentPosition(req, res);
    if (p === '/api/student/check' && m === 'POST') return studentCheck(req, res);
    if (p === '/api/student/submit' && m === 'POST') return studentSubmit(req, res);
    if (p === '/api/student/result' && m === 'GET') {
      const { attempt, c } = requireStudent(req);
      if (!attempt.submitted_at) fail(409, 'Rezultāts būs pieejams pēc iesniegšanas.');
      return json(res, 200, studentResult(attempt, c));
    }
    if (p === '/api/student/logout' && m === 'POST') { destroySession(req, res, 'student'); return json(res, 200, { ok: true }); }
    // pedagogs
    if (p === '/api/admin/login' && m === 'POST') return adminLogin(req, res);
    if (p === '/api/admin/logout' && m === 'POST') { destroySession(req, res, 'admin'); return json(res, 200, { ok: true }); }
    if (p === '/api/admin/me' && m === 'GET') { const s = requireAdmin(req); return json(res, 200, { user: s.admin_user }); }
    if (p === '/api/admin/overview' && m === 'GET') return adminOverview(req, res, url);
    if (p === '/api/admin/config' && (m === 'GET' || m === 'PUT')) return adminConfig(req, res);
    if (p === '/api/admin/bank' && m === 'GET') return adminBank(req, res);
    if (p === '/api/admin/audit' && m === 'GET') return adminAudit(req, res);
    if (p === '/api/admin/purge' && m === 'POST') return adminPurge(req, res);
    if (p === '/api/admin/class-lock' && m === 'POST') {
      const s = requireAdmin(req); const body = await readBody(req);
      C.saveConfig(db, { classLocked: !!body.locked }); audit(s.admin_user, body.locked ? 'class_lock' : 'class_unlock', null, '');
      return json(res, 200, { ok: true });
    }
    if (p === '/api/admin/export.csv' && m === 'GET') return adminExport(req, res, 'csv', url);
    if (p === '/api/admin/export.xlsx' && m === 'GET') return adminExport(req, res, 'xlsx', url);
    let mm;
    if ((mm = p.match(/^\/api\/admin\/question\/([A-Z0-9]{2,6})$/)) && m === 'GET') return adminQuestion(req, res, mm[1], url);
    if ((mm = p.match(/^\/api\/admin\/attempt\/([0-9a-f-]{36})$/)) && m === 'GET') return adminAttempt(req, res, mm[1]);
    if ((mm = p.match(/^\/api\/admin\/attempt\/([0-9a-f-]{36})\/grade$/)) && m === 'POST') return adminGrade(req, res, mm[1]);
    if ((mm = p.match(/^\/api\/admin\/attempt\/([0-9a-f-]{36})\/(lock|reopen|submit|reset-code|delete)$/)) && m === 'POST') return adminAttemptAction(req, res, mm[1], mm[2]);
    return fail(404, 'Nav atrasts');
  }

  function handler(req, res) {
    route(req, res).catch((err) => {
      if (res.headersSent) { res.end(); return; }
      if (err instanceof HttpError) {
        if (err.status === 429 && err.extra && err.extra.retryAfter) res.setHeader('Retry-After', String(err.extra.retryAfter));
        return json(res, err.status, { error: err.message, ...(err.extra || {}) });
      }
      if (err instanceof G.ValidationError) return json(res, 400, { error: err.message });
      log('KĻŪDA', err && err.stack ? err.stack : err);
      return json(res, 500, { error: 'Servera kļūda' });
    });
  }

  const server = opts.tls ? https.createServer(opts.tls, handler) : http.createServer(handler);
  server.keepAliveTimeout = 65000;
  const cleanup = setInterval(() => { try { db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now()); sweepDeadlines(cfg()); } catch (e) { log('cleanup', e.message); } }, 60000);
  cleanup.unref();
  server.on('close', () => clearInterval(cleanup));

  return { server, db, close: () => new Promise((r) => server.close(() => { db.close(); r(); })) };
}

module.exports = { createApp };
