'use strict';
/*
 * Deterministiska vērtēšana, validācija, variantu veidošana un diagnostika.
 * Visi punkti tiek glabāti VESELOS SKAITĻOS — simtdaļās (1 punkts = 100),
 * tāpēc summa vienmēr ir precīzi 10000 = 100.00 punkti bez peldošā komata kļūdām.
 */
const B = require('./bank');

const BANK_BY_ID = new Map(B.BANK.map((q) => [q.id, q]));
const TOTAL_CP = 10000;
const MAX_TEXT = 3000;
const ESSAY_MIN = 40; // rakstzīmes, lai teksta atbilde skaitītos kā pilnībā aizpildīta

// ---------------------------------------------------------------- utils
function mulberry32(seed) {
  let a = seed >>> 0;
  return function rnd() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function shuffle(arr, rnd) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
/** Sadala veselu `total` proporcionāli svariem (lielāko atlikumu metode). Summa vienmēr = total. */
function allocate(total, weights) {
  const wsum = weights.reduce((s, w) => s + w, 0);
  if (!weights.length) return [];
  const raw = weights.map((w) => (total * w) / wsum);
  const base = raw.map(Math.floor);
  let rest = total - base.reduce((s, x) => s + x, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i]).sort((x, y) => y[0] - x[0] || x[1] - y[1]);
  for (let k = 0; k < rest; k++) base[order[k % order.length][1]] += 1;
  return base;
}
const fmtPts = (cp) => (cp / 100).toFixed(2);
const sortCIA = (arr) => ['C', 'I', 'A'].filter((x) => arr.includes(x)).join('');
const isStr = (x) => typeof x === 'string';
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const cleanText = (s) => (isStr(s) ? s.replace(/\u0000/g, '').slice(0, MAX_TEXT) : '');

class ValidationError extends Error {}
const bad = (m) => { throw new ValidationError(m); };

// ---------------------------------------------------------------- variant
function blockCountRange(n) {
  const qs = B.BANK.filter((q) => q.block === n);
  const core = qs.filter((q) => q.core).length;
  return { min: Math.max(1, core), max: qs.length };
}

function buildVariant(config, seed) {
  const rnd = mulberry32(seed);
  const items = [];
  for (const blk of B.BLOCKS) {
    const qs = B.BANK.filter((q) => q.block === blk.n);
    const range = blockCountRange(blk.n);
    let count = Number((config.blockCounts || {})[blk.n] ?? blk.defaultCount);
    if (!Number.isInteger(count)) count = blk.defaultCount;
    count = Math.min(range.max, Math.max(range.min, count));
    const core = qs.filter((q) => q.core);
    const rest = qs.filter((q) => !q.core);
    let chosen;
    if (config.selection === 'fixed') {
      chosen = core.concat(rest.slice(0, count - core.length));
      chosen.sort((a, b) => qs.indexOf(a) - qs.indexOf(b));
    } else {
      chosen = core.concat(shuffle(rest, rnd).slice(0, count - core.length));
      chosen.sort((a, b) => qs.indexOf(a) - qs.indexOf(b));
    }
    if (config.questionOrder === 'shuffle') chosen = shuffle(chosen, rnd);
    const pts = allocate(blk.points * 100, chosen.map((q) => q.w || 1));
    chosen.forEach((q, i) => items.push({ qid: q.id, block: blk.n, pts: pts[i] }));
  }
  return items;
}

// ---------------------------------------------------------------- public question (bez atslēgām)
const pickOpt = (x) => ({ id: x.id, text: x.text });

function publicQuestion(q, seed, shuffleOptions) {
  const rnd = mulberry32((seed ^ hashStr(q.id)) >>> 0);
  const sh = (arr) => (shuffleOptions ? shuffle(arr, rnd) : arr.slice());
  const p = { id: q.id, type: q.type, block: q.block, prompt: q.prompt || '' };
  switch (q.type) {
    case 'single':
    case 'multi':
      p.options = sh(q.options).map(pickOpt);
      break;
    case 'cia':
      break;
    case 'cia_matrix':
      p.rows = q.rows.map(pickOpt);
      p.statuses = B.MATRIX_STATUSES.map(pickOpt);
      break;
    case 'match':
      p.rows = q.rows.map(pickOpt);
      p.options = sh(q.options).map(pickOpt);
      break;
    case 'group':
      p.cats = q.cats.map(pickOpt);
      p.rows = sh(q.rows).map(pickOpt);
      break;
    case 'choose_justify':
      p.choices = q.choices.map(pickOpt);
      p.reasons = sh(q.reasons).map(pickOpt);
      break;
    case 'control2d':
      p.typeChoices = q.typeChoices.map(pickOpt);
      p.funcChoices = q.funcChoices.map(pickOpt);
      break;
    case 'factors':
      p.rows = q.rows.map(pickOpt);
      p.cats = q.cats.map(pickOpt);
      break;
    case 'evidence':
      p.rows = q.rows.map(pickOpt);
      p.levels = q.levels.map(pickOpt);
      break;
    case 'mfa_config':
      p.items = sh(q.items).map(pickOpt);
      break;
    case 'risk':
      p.title = q.title;
      p.context = q.context.slice();
      p.levels = B.RISK_LEVELS.map(pickOpt);
      p.treatments = B.TREATMENTS.map(pickOpt);
      p.likScale = B.LIK_SCALE.map((x) => ({ v: x.v, text: x.text }));
      p.impScale = B.IMP_SCALE.map((x) => ({ v: x.v, text: x.text }));
      break;
    case 'essay':
      p.maxLen = 2000;
      break;
    case 'incident': {
      const P = q.parts;
      p.title = q.title;
      p.setting = q.setting;
      p.context = q.context.slice();
      p.textPrompts = { ...B.INC_TEXT_PROMPTS };
      p.parts = {
        dataType: { prompt: P.dataType.prompt, options: P.dataType.options.map(pickOpt) },
        cia: { rows: P.cia.rows.map(pickOpt), statuses: B.MATRIX_STATUSES.map(pickOpt) },
        auth: { prompt: P.auth.prompt, options: sh(P.auth.options).map(pickOpt) },
        mfa: { prompt: P.mfa.prompt, options: P.mfa.options.map(pickOpt) },
        control: {
          prompt: P.control.prompt,
          options: P.control.options.map(pickOpt),
          typeChoices: B.CONTROL_TYPES.map(pickOpt),
          funcChoices: B.CONTROL_FUNCS.map(pickOpt),
        },
        evidence: { rows: P.evidence.rows.map(pickOpt), levels: B.INCIDENT_LEVELS.map(pickOpt) },
        checks: { prompt: P.checks.prompt, options: P.checks.options.map(pickOpt) },
      };
      break;
    }
    default:
      throw new Error('Nezināms jautājuma tips ' + q.type);
  }
  return p;
}

/** Atslēga attēlošanai PĒC vērtēšanas (tiek sūtīta tikai, kad rezultāti ir atklāti). */
function revealKey(q) {
  switch (q.type) {
    case 'single': case 'multi': case 'cia': case 'choose_justify': case 'control2d':
      return q.key;
    case 'cia_matrix': case 'match': case 'group': case 'evidence':
      return { rows: Object.fromEntries(q.rows.map((r) => [r.id, r.key])), why: Object.fromEntries(q.rows.filter((r) => r.why).map((r) => [r.id, r.why])) };
    case 'factors':
      return { rows: Object.fromEntries(q.rows.map((r) => [r.id, r.key])), verdict: q.verdictKey };
    case 'mfa_config':
      return { cats: Object.fromEntries(q.items.map((i) => [i.id, i.cat])), strong: q.items.filter((i) => i.strong).map((i) => i.id) };
    case 'risk':
      return { lik: q.key.lik, imp: q.key.imp, level: B.levelOf(q.key.lik * q.key.imp), treat: q.key.treat, why: { ...q.why } };
    case 'essay':
      return { rubric: q.rubric.slice() };
    case 'incident': {
      const P = q.parts;
      return {
        dataType: P.dataType.key,
        cia: Object.fromEntries(P.cia.rows.map((r) => [r.id, r.key])),
        ciaWhy: Object.fromEntries(P.cia.rows.map((r) => [r.id, r.why])),
        auth: P.auth.key,
        mfa: P.mfa.key,
        control: Object.fromEntries(P.control.options.map((c) => [c.id, { type: c.type, func: c.func, relevant: c.relevant }])),
        evidence: Object.fromEntries(P.evidence.rows.map((r) => [r.id, r.key])),
        checks: P.checks.key,
      };
    }
    default: return null;
  }
}

// ---------------------------------------------------------------- validation
const ids = (arr) => new Set(arr.map((x) => x.id));
function oneOf(v, set, label) { if (!isStr(v) || !set.has(v)) bad('Nederīga vērtība: ' + label); return v; }
function rowsMap(v, rows, allowed, label) {
  if (v === undefined || v === null) return {};
  if (!isObj(v)) bad('Nederīgs formāts: ' + label);
  const rowIds = ids(rows); const out = {};
  for (const [k, val] of Object.entries(v)) {
    if (!rowIds.has(k)) bad('Nezināma rinda: ' + label);
    if (val === null || val === '') continue;
    out[k] = oneOf(val, allowed, label);
  }
  return out;
}
function multiArr(v, set, label, max) {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) bad('Nederīgs formāts: ' + label);
  const out = [...new Set(v)];
  out.forEach((x) => oneOf(x, set, label));
  if (max && out.length > max) bad('Pārāk daudz izvēļu: ' + label);
  return out;
}
const optional = (v, set, label) => (v === undefined || v === null || v === '' ? null : oneOf(v, set, label));

/** Validē un normalizē atbildi. Nederīgai atbildei met ValidationError. */
function validateAnswer(q, a) {
  if (!isObj(a)) bad('Atbildei jābūt objektam');
  switch (q.type) {
    case 'single': return { v: optional(a.v, ids(q.options), 'izvēle') };
    case 'multi': return { v: multiArr(a.v, ids(q.options), 'izvēles') };
    case 'cia': {
      const v = multiArr(a.v, new Set(['C', 'I', 'A', 'NONE']), 'CIA');
      if (v.includes('NONE') && v.length > 1) bad('„Nav pierādījumu” nevar kombinēt ar C/I/A');
      return { v };
    }
    case 'cia_matrix': return { v: rowsMap(a.v, q.rows, ids(B.MATRIX_STATUSES), 'statuss') };
    case 'match': return { v: rowsMap(a.v, q.rows, ids(q.options), 'pāris') };
    case 'group': return { v: rowsMap(a.v, q.rows, ids(q.cats), 'grupa') };
    case 'evidence': return { v: rowsMap(a.v, q.rows, ids(q.levels), 'pierādījums') };
    case 'choose_justify':
      return { choice: optional(a.choice, ids(q.choices), 'izvēle'), reason: optional(a.reason, ids(q.reasons), 'pamatojums'), text: cleanText(a.text) };
    case 'control2d':
      return { type: optional(a.type, ids(q.typeChoices), 'veids'), func: optional(a.func, ids(q.funcChoices), 'funkcija') };
    case 'factors':
      return { v: rowsMap(a.v, q.rows, ids(q.cats), 'faktors'), verdict: optional(a.verdict, new Set(['yes', 'no']), 'MFA') };
    case 'mfa_config': return { v: multiArr(a.v, ids(q.items), 'apliecinājumi', 2) };
    case 'risk': {
      const n13 = (v, label) => {
        if (v === undefined || v === null || v === '') return null;
        const x = Number(v);
        if (!Number.isInteger(x) || x < 1 || x > 3) bad('Nederīga vērtība: ' + label);
        return x;
      };
      return {
        lik: n13(a.lik, 'varbūtība'), imp: n13(a.imp, 'ietekme'),
        level: optional(a.level, ids(B.RISK_LEVELS), 'riska līmenis'), treat: optional(a.treat, ids(B.TREATMENTS), 'apstrāde'),
      };
    }
    case 'essay': return { text: cleanText(a.text) };
    case 'incident': {
      const P = q.parts;
      const c = isObj(a.control) ? a.control : {};
      return {
        what: cleanText(a.what),
        dataType: optional(a.dataType, ids(P.dataType.options), 'datu veids'),
        dataJust: cleanText(a.dataJust),
        cia: rowsMap(a.cia, P.cia.rows, ids(B.MATRIX_STATUSES), 'CIA'),
        auth: optional(a.auth, ids(P.auth.options), 'autentifikācija'),
        mfa: optional(a.mfa, ids(P.mfa.options), 'MFA'),
        control: {
          id: optional(c.id, ids(P.control.options), 'kontrole'),
          type: optional(c.type, ids(B.CONTROL_TYPES), 'kontroles veids'),
          func: optional(c.func, ids(B.CONTROL_FUNCS), 'kontroles funkcija'),
        },
        evidence: rowsMap(a.evidence, P.evidence.rows, ids(B.INCIDENT_LEVELS), 'apgalvojums'),
        checks: multiArr(a.checks, ids(P.checks.options), 'pārbaudes'),
        checksText: cleanText(a.checksText),
      };
    }
    default: bad('Nezināms tips');
  }
  return null;
}

// ---------------------------------------------------------------- completeness
const filled = (s) => isStr(s) && s.trim().length > 0;
const allRows = (map, rows) => rows.every((r) => map && map[r.id]);
const someRows = (map) => map && Object.keys(map).length > 0;

/** 'empty' | 'partial' | 'complete' */
function completeness(q, a) {
  if (!a) return 'empty';
  const st = (full, any) => (full ? 'complete' : any ? 'partial' : 'empty');
  switch (q.type) {
    case 'single': return a.v ? 'complete' : 'empty';
    case 'multi': case 'cia': return a.v && a.v.length ? 'complete' : 'empty';
    case 'cia_matrix': case 'match': case 'group': case 'evidence':
      return st(allRows(a.v, q.rows), someRows(a.v));
    case 'choose_justify': return st(a.choice && a.reason, a.choice || a.reason || filled(a.text));
    case 'control2d': return st(a.type && a.func, a.type || a.func);
    case 'factors': return st(allRows(a.v, q.rows) && a.verdict, someRows(a.v) || a.verdict);
    case 'mfa_config': return st(a.v && a.v.length === 2, a.v && a.v.length > 0);
    case 'risk': {
      const parts = [!!a.lik, !!a.imp, !!a.level, !!a.treat];
      return st(parts.every(Boolean), parts.some(Boolean));
    }
    case 'essay': {
      const t = isStr(a.text) ? a.text.trim() : '';
      return t.length >= ESSAY_MIN ? 'complete' : t.length ? 'partial' : 'empty';
    }
    case 'incident': {
      const P = q.parts;
      const parts = [
        filled(a.what), !!a.dataType, filled(a.dataJust), allRows(a.cia, P.cia.rows), !!a.auth, !!a.mfa,
        !!(a.control && a.control.id && a.control.type && a.control.func), allRows(a.evidence, P.evidence.rows),
        a.checks && a.checks.length > 0, filled(a.checksText),
      ];
      return st(parts.every(Boolean), parts.some(Boolean));
    }
    default: return 'empty';
  }
}
/** Iztrūkstošie obligātie lauki (iesniegšanas pārbaudei). */
function missingRequired(q, a) {
  if (q.type !== 'incident') return [];
  const miss = [];
  if (!a || !filled(a.what)) miss.push('„Kas notika?”');
  if (!a || !filled(a.dataJust)) miss.push('datu veida pamatojums');
  if (!a || !filled(a.checksText)) miss.push('„Ko vēl nepieciešams pārbaudīt?”');
  return miss;
}

// ---------------------------------------------------------------- grading
function rowFraction(map, rows, keyFn) {
  let ok = 0;
  for (const r of rows) {
    const k = keyFn(r);
    const v = map && map[r.id];
    if (v && (Array.isArray(k) ? k.includes(v) : k === v)) ok++;
  }
  return rows.length ? ok / rows.length : 0;
}
function rowDiags(map, rows) {
  const out = [];
  for (const r of rows) {
    const v = map && map[r.id];
    if (v && r.diag && r.diag[v] && v !== r.key) out.push(r.diag[v]);
  }
  return out;
}
function optDiag(options, chosen, key) {
  const keys = Array.isArray(key) ? key : [key];
  const list = Array.isArray(chosen) ? chosen : chosen ? [chosen] : [];
  const out = [];
  for (const c of list) {
    if (keys.includes(c)) continue;
    const opt = options.find((x) => x.id === c);
    if (opt && opt.diag) out.push(opt.diag);
  }
  return out;
}
function multiFraction(key, chosen) {
  const k = key.length; const set = new Set(key);
  const hits = chosen.filter((x) => set.has(x)).length;
  const fp = chosen.length - hits;
  if (hits === k && fp === 0) return 1;
  // daļēji: maks. 50 %, sods par katru nepareizu atzīmi (nejauša „atzīmē visu” nedod pilnus punktus)
  return Math.max(0, (hits - fp) / k) * 0.5;
}
function matrixDiags(map, rows) {
  const out = [];
  for (const r of rows) {
    const v = map && map[r.id];
    if (!v || r.key.includes(v)) continue;
    if (v === 'confirmed' && !r.key.includes('confirmed')) out.push('EVID_OVERCLAIM');
    if ((v === 'insufficient' && r.key.includes('none')) || (v === 'none' && r.key.includes('insufficient'))) out.push('NOEVID_VS_NONE');
  }
  return out;
}
function ciaDiags(key, ans) {
  const out = [];
  const has = (s, x) => s.includes(x);
  if (ans === key) return out;
  if (key === 'NONE') { if (ans) out.push('EVID_OVERCLAIM'); return out; }
  if (ans === 'NONE' || !ans) return out;
  if ((has(key, 'C') && !has(key, 'A') && has(ans, 'A') && !has(ans, 'C')) || (has(key, 'A') && !has(key, 'C') && has(ans, 'C') && !has(ans, 'A'))) out.push('CONF_AVAIL');
  if ((has(key, 'C') && !has(key, 'I') && has(ans, 'I') && !has(ans, 'C')) || (has(key, 'I') && !has(key, 'C') && has(ans, 'C') && !has(ans, 'I'))) out.push('LEAK_MOD');
  if (ans === 'CIA') out.push('ALL_CIA');
  return out;
}
function typeDiag(keyTypes, ans) {
  if (!ans || keyTypes.includes(ans)) return [];
  if ((keyTypes.includes('admin') && ans === 'tech') || (keyTypes.includes('tech') && ans === 'admin')) return ['ORG_TECH'];
  return [];
}
function sameCategoryPair(q, chosen) {
  const cats = chosen.map((id) => q.items.find((i) => i.id === id).cat);
  return cats.length === 2 && cats[0] === cats[1];
}

/**
 * 3×3 riska vērtējums: varbūtība, ietekme, riska līmenis un apstrāde — katra 25 %.
 * Riska līmeni salīdzina ar pareizo līmeni (varbūtība × ietekme pēc atslēgas).
 */
function gradeRisk(q, a) {
  const k = q.key; const keyLevel = B.levelOf(k.lik * k.imp);
  const diag = [];
  let f = 0;
  if (a.lik === k.lik) f += 0.25;
  if (a.imp === k.imp) f += 0.25;
  if (a.level === keyLevel) f += 0.25;
  if (a.treat === k.treat) f += 0.25;
  if (a.lik && a.imp && k.lik !== k.imp && a.lik === k.imp && a.imp === k.lik) diag.push('LIK_IMP_SWAP');
  if (a.lik && a.imp && a.level && a.level !== B.levelOf(a.lik * a.imp)) diag.push('RISK_ARITH');
  if (a.treat && a.treat !== k.treat) diag.push(a.treat === 'accept' && keyLevel !== 'low' ? 'TREAT_ACCEPT_HIGH' : 'TREAT_MIX');
  return { frac: f, diag };
}

/**
 * Novērtē vienu atbildi. Atgriež {frac, diag[], parts?}.
 * incident gadījumā `parts` satur automātisko daļu frakcijas.
 */
function gradeAnswer(q, a) {
  if (!a) return { frac: 0, diag: [] };
  switch (q.type) {
    case 'single':
      return { frac: a.v === q.key ? 1 : 0, diag: optDiag(q.options, a.v, q.key) };
    case 'multi':
      return { frac: a.v.length ? multiFraction(q.key, a.v) : 0, diag: optDiag(q.options, a.v, q.key) };
    case 'cia': {
      const ans = a.v.includes('NONE') ? 'NONE' : sortCIA(a.v);
      return { frac: ans && ans === q.key ? 1 : 0, diag: a.v.length ? ciaDiags(q.key, ans) : [] };
    }
    case 'cia_matrix':
      return { frac: rowFraction(a.v, q.rows, (r) => r.key), diag: matrixDiags(a.v, q.rows) };
    case 'match': case 'group': case 'evidence':
      return { frac: rowFraction(a.v, q.rows, (r) => r.key), diag: rowDiags(a.v, q.rows) };
    case 'choose_justify': {
      const f = (a.choice === q.key.choice ? 0.5 : 0) + (a.reason === q.key.reason ? 0.5 : 0);
      return { frac: f, diag: optDiag(q.choices, a.choice, q.key.choice).concat(optDiag(q.reasons, a.reason, q.key.reason)) };
    }
    case 'control2d': {
      const tOk = a.type && q.key.type.includes(a.type);
      const fOk = a.func && q.key.func.includes(a.func);
      const diag = typeDiag(q.key.type, a.type);
      if (a.func && !fOk && q.funcDiag) diag.push(q.funcDiag);
      return { frac: (tOk ? 0.5 : 0) + (fOk ? 0.5 : 0), diag };
    }
    case 'factors': {
      const rf = rowFraction(a.v, q.rows, (r) => r.key);
      const vOk = a.verdict === q.verdictKey;
      const diag = rowDiags(a.v, q.rows);
      if (a.verdict && !vOk && q.verdictDiag) diag.push(q.verdictDiag);
      return { frac: rf * 0.5 + (vOk ? 0.5 : 0), diag };
    }
    case 'mfa_config': {
      if (a.v.length !== 2) return { frac: 0, diag: [] };
      const diag = [];
      if (sameCategoryPair(q, a.v)) {
        diag.push(a.v.includes('pw') && a.v.includes('pin') ? 'PASS_PIN_MFA' : 'SAME_CAT_MFA');
        return { frac: 0, diag };
      }
      const strong = a.v.some((id) => q.items.find((i) => i.id === id).strong);
      return { frac: strong ? 1 : 0.5, diag };
    }
    case 'risk': return gradeRisk(q, a);
    case 'essay': return { frac: null, parts: {}, diag: [] };
    case 'incident': {
      const P = q.parts;
      const parts = {};
      const diag = [];
      parts.dataType = a.dataType === P.dataType.key ? 1 : 0;
      diag.push(...optDiag(P.dataType.options, a.dataType, P.dataType.key));
      parts.cia = rowFraction(a.cia, P.cia.rows, (r) => r.key);
      diag.push(...matrixDiags(a.cia, P.cia.rows));
      parts.auth = a.auth === P.auth.key ? 1 : 0;
      diag.push(...optDiag(P.auth.options, a.auth, P.auth.key));
      parts.mfa = a.mfa === P.mfa.key ? 1 : 0;
      diag.push(...optDiag(P.mfa.options, a.mfa, P.mfa.key));
      const c = a.control || {};
      const ctl = P.control.options.find((x) => x.id === c.id);
      if (ctl) {
        parts.control = ((ctl.relevant ? 1 : 0) + (c.type && ctl.type.includes(c.type) ? 1 : 0) + (c.func && ctl.func.includes(c.func) ? 1 : 0)) / 3;
        diag.push(...typeDiag(ctl.type, c.type));
      } else parts.control = 0;
      parts.evidence = rowFraction(a.evidence, P.evidence.rows, (r) => r.key);
      parts.checks = a.checks && a.checks.length ? multiFraction(P.checks.key, a.checks) : 0;
      return { frac: null, parts, diag };
    }
    default: return { frac: 0, diag: [] };
  }
}

/** Kādus diagnostikas kodus šis jautājums vispār var radīt (saucējam). */
function possibleDiags(q) {
  const s = new Set();
  const fromOpts = (opts) => (opts || []).forEach((x) => x.diag && s.add(x.diag));
  const fromRows = (rows) => (rows || []).forEach((r) => r.diag && Object.values(r.diag).forEach((d) => s.add(d)));
  const fromMatrix = (rows) => rows.forEach((r) => {
    if (!r.key.includes('confirmed')) s.add('EVID_OVERCLAIM');
    if (r.key.includes('none') !== r.key.includes('insufficient')) s.add('NOEVID_VS_NONE');
  });
  switch (q.type) {
    case 'single': case 'multi': fromOpts(q.options); break;
    case 'choose_justify': fromOpts(q.choices); fromOpts(q.reasons); break;
    case 'match': case 'group': case 'evidence': fromRows(q.rows); break;
    case 'cia_matrix': fromMatrix(q.rows); break;
    case 'cia': {
      const k = q.key;
      if (k === 'NONE') { s.add('EVID_OVERCLAIM'); break; }
      if (k.includes('C') !== k.includes('A')) s.add('CONF_AVAIL');
      if (k.includes('C') !== k.includes('I')) s.add('LEAK_MOD');
      if (k !== 'CIA') s.add('ALL_CIA');
      break;
    }
    case 'control2d':
      if (q.key.type.includes('admin') || q.key.type.includes('tech')) s.add('ORG_TECH');
      if (q.funcDiag) s.add(q.funcDiag);
      break;
    case 'factors': fromRows(q.rows); if (q.verdictDiag) s.add(q.verdictDiag); break;
    case 'mfa_config': s.add('PASS_PIN_MFA'); s.add('SAME_CAT_MFA'); break;
    case 'risk': {
      const k = q.key;
      if (k.lik !== k.imp) s.add('LIK_IMP_SWAP');
      s.add('RISK_ARITH');
      if (B.levelOf(k.lik * k.imp) !== 'low') s.add('TREAT_ACCEPT_HIGH');
      s.add('TREAT_MIX');
      break;
    }
    case 'incident': {
      const P = q.parts;
      fromOpts(P.dataType.options); fromOpts(P.auth.options); fromOpts(P.mfa.options);
      fromMatrix(P.cia.rows);
      if (P.control.options.some((c) => c.type.includes('admin') || c.type.includes('tech'))) s.add('ORG_TECH');
      break;
    }
    default:
  }
  return s;
}

// ---------------------------------------------------------------- attempt scoring
function incidentPartMax(pts) {
  const alloc = allocate(pts, B.INC_WEIGHTS.map((x) => x[1]));
  const out = {};
  B.INC_WEIGHTS.forEach(([name, , kind], i) => { out[name] = { max: alloc[i], kind }; });
  return out;
}
/** Daļas, kuras vērtē pa daļām (incidents) vai manuāli (teksta atbilde). null — vērtē kā vienu veselu. */
function partMax(q, pts) {
  if (q.type === 'incident') return incidentPartMax(pts);
  if (q.type === 'essay') return { text: { max: pts, kind: 'manual' } };
  return null;
}

/**
 * @param variant [{qid, block, pts}]
 * @param answers Map qid -> normalized answer
 * @param manual  Map `${qid}:${part}` -> {points, comment}
 */
function scoreAttempt(variant, answers, manual) {
  const questions = [];
  const blocks = {};
  for (const b of B.BLOCKS) blocks[b.n] = { n: b.n, title: b.title, short: b.short, max: 0, earned: 0, manualPendingMax: 0 };
  let total = 0; let autoTotal = 0; let manualTotal = 0; let manualPendingMax = 0; let manualPendingCount = 0;
  for (const it of variant) {
    const q = BANK_BY_ID.get(it.qid);
    const a = answers.get(it.qid) || null;
    const g = gradeAnswer(q, a);
    const status = completeness(q, a);
    const row = { qid: it.qid, block: it.block, type: q.type, max: it.pts, status, diag: g.diag, auto: 0, manual: 0, manualMax: 0, manualPending: 0, parts: null };
    const pm = partMax(q, it.pts);
    if (pm) {
      row.parts = {};
      for (const [name, info] of Object.entries(pm)) {
        if (info.kind === 'auto') {
          const e = Math.round(info.max * ((g.parts || {})[name] || 0));
          row.parts[name] = { kind: 'auto', max: info.max, earned: e };
          row.auto += e;
        } else {
          const m = manual.get(`${it.qid}:${name}`);
          row.manualMax += info.max;
          if (m) { row.parts[name] = { kind: 'manual', max: info.max, earned: m.points, comment: m.comment || '', graded: true }; row.manual += m.points; }
          else { row.parts[name] = { kind: 'manual', max: info.max, earned: 0, comment: '', graded: false }; row.manualPending += info.max; }
        }
      }
    } else {
      row.auto = Math.round(it.pts * g.frac);
    }
    row.earned = row.auto + row.manual;
    row.frac = it.pts ? row.earned / it.pts : 0;
    questions.push(row);
    const bl = blocks[it.block];
    bl.max += it.pts; bl.earned += row.earned; bl.manualPendingMax += row.manualPending;
    total += row.earned; autoTotal += row.auto; manualTotal += row.manual; manualPendingMax += row.manualPending;
    if (row.manualPending) manualPendingCount += Object.values(row.parts).filter((p) => p.kind === 'manual' && !p.graded).length;
  }
  for (const b of Object.values(blocks)) b.pct = b.max ? Math.round((b.earned / b.max) * 1000) / 10 : 0;
  const maxTotal = variant.reduce((s, x) => s + x.pts, 0);
  return { questions, blocks, total, autoTotal, manualTotal, manualPendingMax, manualPendingCount, maxTotal };
}

// ---------------------------------------------------------------- grade scale
const DEFAULT_SCALE = [
  { min: 0, grade: 1 }, { min: 15, grade: 2 }, { min: 25, grade: 3 }, { min: 35, grade: 4 }, { min: 45, grade: 5 },
  { min: 55, grade: 6 }, { min: 65, grade: 7 }, { min: 75, grade: 8 }, { min: 85, grade: 9 }, { min: 95, grade: 10 },
];
function validateScale(scale) {
  if (!Array.isArray(scale) || scale.length < 2 || scale.length > 20) bad('Skalai jābūt 2–20 robežām');
  const s = scale.map((x) => ({ min: Number(x.min), grade: Number(x.grade) }));
  for (const x of s) {
    if (!Number.isFinite(x.min) || x.min < 0 || x.min > 100) bad('Robežai jābūt 0–100');
    if (!Number.isInteger(x.grade) || x.grade < 0 || x.grade > 10) bad('Atzīmei jābūt 0–10');
  }
  s.sort((a, b) => a.min - b.min);
  if (s[0].min !== 0) bad('Pirmajai robežai jāsākas ar 0');
  for (let i = 1; i < s.length; i++) if (s[i].min === s[i - 1].min) bad('Robežas nedrīkst atkārtoties');
  return s;
}
function gradeFor(totalCp, scale) {
  const pts = totalCp / 100;
  let g = scale[0].grade;
  for (const x of scale) if (pts + 1e-9 >= x.min) g = x.grade;
  return g;
}

// ---------------------------------------------------------------- feedback
const BLOCK_TIPS = {
  1: 'Atkārto pamatjēdzienus: aktīvs — kas jāaizsargā; drauds — cēlonis; ievainojamība — vājums; risks — varbūtība × ietekme; incidents — jau noticis notikums; kontrole — pasākums riska samazināšanai.',
  2: 'Atkārto ISO/IEC 27001: tas ir sertificējams ISMS standarts; A pielikumā ir 93 kontroles 4 tēmās; ISMS darbojas pēc PDCA cikla; SoA pamato kontroļu izvēli.',
  3: 'Atkārto NIST CSF 2.0 sešas funkcijas: Govern → Identify → Protect → Detect → Respond → Recover. Jautā sev: vai darbība novērš, pamana, ierobežo vai atjauno?',
  4: 'Atkārto OWASP Top 10:2025: nosaki, kas tieši nogāja greizi — piekļuve (A01), iestatījumi (A02), komponentes (A03), šifrēšana (A04), ievade (A05), dizains (A06), pieslēgšanās (A07), žurnāli (A09), kļūdu apstrāde (A10).',
  5: 'Riska vērtēšanā vērtē varbūtību un ietekmi atsevišķi, sareizini tās (1–2 zems, 3–4 vidējs, 6–9 augsts) un tikai tad izvēlies apstrādi: mazināt, pārnest, izvairīties vai pieņemt.',
  6: 'Pamatojot atbildi, nosauc konkrētu ietvaru vai pasākumu un paskaidro, KĀPĒC tas der tieši šai situācijai.',
};
function buildFeedback(score) {
  const strong = []; const weak = [];
  for (const b of Object.values(score.blocks)) {
    if (!b.max) continue;
    const autoMax = b.max - b.manualPendingMax;
    const pct = autoMax > 0 ? (b.earned / autoMax) * 100 : 0;
    if (pct >= 80) strong.push(b.short); else if (pct < 60) weak.push(b);
  }
  const counts = {};
  for (const q of score.questions) for (const d of q.diag) counts[d] = (counts[d] || 0) + 1;
  const topDiag = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([code]) => ({ code, label: B.DIAG[code].label, tip: B.DIAG[code].tip }));
  const lines = [];
  if (strong.length) lines.push(`Pārliecinoši: ${strong.join(', ')}.`);
  if (weak.length) lines.push(...weak.slice(0, 3).map((b) => BLOCK_TIPS[b.n]));
  if (!weak.length && !topDiag.length) lines.push('Ļoti labs darbs — būtiskas jēdzienu sajaukšanas kļūdas nav konstatētas.');
  return { strong, weak: weak.map((b) => b.short), lines, topDiag };
}

/** Teksts MFA konfiguratora pārskatam. */
function explainMfaPair(q, chosen) {
  if (!chosen || chosen.length !== 2) return 'Netika izvēlēti tieši divi apliecinājumi.';
  const catText = Object.fromEntries(B.FACTOR_CATS.map((c) => [c.id, c.text]));
  const it = chosen.map((id) => q.items.find((i) => i.id === id));
  const desc = it.map((i) => `„${i.text}” → ${catText[i.cat]}`).join('; ');
  if (it[0].cat === it[1].cat) return `${desc}. Abi pieder vienai kategorijai, tāpēc tas NAV MFA.`;
  const strong = it.some((i) => i.strong);
  return `${desc}. Kategorijas ir atšķirīgas — tas ir MFA. ${strong ? 'Viens no apliecinājumiem ir pikšķerēšanai noturīgs.' : 'Taču neviens no apliecinājumiem nav pikšķerēšanai noturīgs (piem., FIDO2 atslēga vai viedkarte būtu stiprāka izvēle).'}`;
}

module.exports = {
  BANK_BY_ID, TOTAL_CP, DEFAULT_SCALE, ValidationError,
  allocate, mulberry32, hashStr, buildVariant, blockCountRange, publicQuestion, revealKey,
  validateAnswer, completeness, missingRequired, gradeAnswer, possibleDiags, scoreAttempt,
  incidentPartMax, partMax, ESSAY_MIN, validateScale, gradeFor, buildFeedback, explainMfaPair, fmtPts, sortCIA,
};
