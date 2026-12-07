'use strict';
const B = require('./bank');
const G = require('./grading');

const DEFAULTS = {
  title: 'KIB2 — Riski un to pārvaldība: ISO/IEC 27001, NIST CSF, OWASP, 3×3 matrica',
  classCode: 'KIB2',
  accessCode: '',
  durationMin: 60,
  showTimer: true,
  openAt: null,
  closeAt: null,
  questionOrder: 'blocks',
  shuffleOptions: true,
  selection: 'random',
  blockCounts: Object.fromEntries(B.BLOCKS.map((b) => [b.n, b.defaultCount])),
  revealMode: 'after_submit',
  gradeScale: G.DEFAULT_SCALE,
  classLocked: false,
  reopenMinutes: 15,
  retentionDays: 180,
};

function loadConfig(db) {
  const rows = db.prepare('SELECT key, value FROM config').all();
  const cfg = JSON.parse(JSON.stringify(DEFAULTS));
  for (const r of rows) { try { cfg[r.key] = JSON.parse(r.value); } catch { /* ignorē bojātu vērtību */ } }
  cfg.blockCounts = { ...DEFAULTS.blockCounts, ...(cfg.blockCounts || {}) };
  return cfg;
}

const bad = (m) => { throw new G.ValidationError(m); };
const parseTime = (v, label) => {
  if (v === null || v === '' || v === undefined) return null;
  const t = typeof v === 'number' ? v : Date.parse(v);
  if (!Number.isFinite(t)) bad('Nederīgs laiks: ' + label);
  return t;
};

/** Validē daļēju konfigurācijas atjauninājumu; atgriež normalizētas vērtības. */
function validatePatch(patch) {
  if (!patch || typeof patch !== 'object') bad('Nederīgi dati');
  const out = {};
  for (const [k, v] of Object.entries(patch)) {
    switch (k) {
      case 'classCode': {
        const s = String(v || '').trim().toUpperCase();
        if (!/^[A-Z0-9ĀČĒĢĪĶĻŅŠŪŽ_-]{2,20}$/.test(s)) bad('Klases kodam jābūt 2–20 burtiem/cipariem');
        out[k] = s; break;
      }
      case 'accessCode': {
        const s = String(v || '').trim();
        if (s.length > 40) bad('Piekļuves kods par garu');
        out[k] = s; break;
      }
      case 'durationMin': {
        const n = Number(v);
        if (!Number.isInteger(n) || n < 0 || n > 600) bad('Ilgumam jābūt 0–600 minūtēm (0 = bez limita)');
        out[k] = n; break;
      }
      case 'reopenMinutes': {
        const n = Number(v);
        if (!Number.isInteger(n) || n < 1 || n > 600) bad('Atkārtotas atvēršanas laikam jābūt 1–600 min');
        out[k] = n; break;
      }
      case 'retentionDays': {
        const n = Number(v);
        if (!Number.isInteger(n) || n < 1 || n > 3650) bad('Glabāšanas termiņam jābūt 1–3650 dienām');
        out[k] = n; break;
      }
      case 'showTimer': case 'shuffleOptions': case 'classLocked':
        out[k] = Boolean(v); break;
      case 'openAt': case 'closeAt': out[k] = parseTime(v, k); break;
      case 'questionOrder': if (!['blocks', 'shuffle'].includes(v)) bad('Nederīga secība'); out[k] = v; break;
      case 'selection': if (!['random', 'fixed'].includes(v)) bad('Nederīga atlase'); out[k] = v; break;
      case 'revealMode': if (!['after_submit', 'immediate', 'score_only'].includes(v)) bad('Nederīgs rādīšanas režīms'); out[k] = v; break;
      case 'gradeScale': out[k] = G.validateScale(v); break;
      case 'blockCounts': {
        if (!v || typeof v !== 'object') bad('Nederīgs jautājumu skaits');
        const bc = {};
        for (const b of B.BLOCKS) {
          if (v[b.n] === undefined) continue;
          const n = Number(v[b.n]); const r = G.blockCountRange(b.n);
          if (!Number.isInteger(n) || n < r.min || n > r.max) bad(`${b.n}. blokā jautājumu skaitam jābūt ${r.min}–${r.max}`);
          bc[b.n] = n;
        }
        out[k] = bc; break;
      }
      default: bad('Nezināms iestatījums: ' + k);
    }
  }
  if (out.openAt && out.closeAt && out.openAt >= out.closeAt) bad('Aizvēršanas laikam jābūt pēc atvēršanas laika');
  return out;
}

function saveConfig(db, patch) {
  const stmt = db.prepare('INSERT INTO config(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  for (const [k, v] of Object.entries(patch)) {
    if (k === 'blockCounts') stmt.run(k, JSON.stringify({ ...loadConfig(db).blockCounts, ...v }));
    else stmt.run(k, JSON.stringify(v));
  }
}

module.exports = { DEFAULTS, loadConfig, validatePatch, saveConfig };
