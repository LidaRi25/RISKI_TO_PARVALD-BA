'use strict';
/* Klases analītika un jautājumu sadalījumi — aprēķināti TIKAI no reāliem datiem datubāzē. */
const B = require('./bank');
const G = require('./grading');

const optText = (opts, id) => (opts.find((x) => x.id === id) || {}).text || id;
const keyHas = (k, v) => (Array.isArray(k) ? k.includes(v) : k === v);

/** Atbilde → saraksts ar [rinda, vērtība, pareizi?] sadalījuma tabulai. */
function flatten(q, a) {
  if (!a) return [];
  const out = [];
  const rows = (map, list, vals, keyOf) => list.forEach((r) => { if (map && map[r.id]) out.push([r.text, optText(vals, map[r.id]), keyHas(keyOf(r), map[r.id])]); });
  switch (q.type) {
    case 'single': if (a.v) out.push(['Atbilde', optText(q.options, a.v), a.v === q.key]); break;
    case 'multi': a.v.forEach((id) => out.push(['Atzīmēts', optText(q.options, id), q.key.includes(id)])); break;
    case 'cia': if (a.v.length) { const s = a.v.includes('NONE') ? 'NONE' : G.sortCIA(a.v); out.push(['Kombinācija', s === 'NONE' ? 'Nav pierādījumu' : s.split('').join('+'), s === q.key]); } break;
    case 'cia_matrix': rows(a.v, q.rows, B.MATRIX_STATUSES, (r) => r.key); break;
    case 'match': rows(a.v, q.rows, q.options, (r) => r.key); break;
    case 'group': rows(a.v, q.rows, q.cats, (r) => r.key); break;
    case 'evidence': rows(a.v, q.rows, q.levels, (r) => r.key); break;
    case 'choose_justify':
      if (a.choice) out.push(['Izvēle', optText(q.choices, a.choice), a.choice === q.key.choice]);
      if (a.reason) out.push(['Pamatojums', optText(q.reasons, a.reason), a.reason === q.key.reason]);
      break;
    case 'control2d':
      if (a.type) out.push(['Ieviešanas veids', optText(q.typeChoices, a.type), q.key.type.includes(a.type)]);
      if (a.func) out.push(['Funkcija', optText(q.funcChoices, a.func), q.key.func.includes(a.func)]);
      break;
    case 'factors':
      rows(a.v, q.rows, q.cats, (r) => r.key);
      if (a.verdict) out.push(['Vai tā ir MFA?', a.verdict === 'yes' ? 'Jā' : 'Nē', a.verdict === q.verdictKey]);
      break;
    case 'mfa_config':
      if (a.v.length === 2) {
        const g = G.gradeAnswer(q, a);
        out.push(['Izvēlētais pāris', a.v.map((id) => optText(q.items, id)).sort().join(' + '), g.frac === 1]);
      }
      break;
    case 'risk': {
      if (a.lik) out.push(['Varbūtība', String(a.lik), a.lik === q.key.lik]);
      if (a.imp) out.push(['Ietekme', String(a.imp), a.imp === q.key.imp]);
      if (a.level) out.push(['Riska līmenis', optText(B.RISK_LEVELS, a.level), a.level === B.levelOf(q.key.lik * q.key.imp)]);
      if (a.treat) out.push(['Apstrāde', optText(B.TREATMENTS, a.treat), a.treat === q.key.treat]);
      break;
    }
    case 'essay': break;
    case 'incident': {
      const P = q.parts;
      if (a.dataType) out.push(['Datu veids', optText(P.dataType.options, a.dataType), a.dataType === P.dataType.key]);
      P.cia.rows.forEach((r) => { if (a.cia[r.id]) out.push([r.text, optText(B.MATRIX_STATUSES, a.cia[r.id]), r.key.includes(a.cia[r.id])]); });
      if (a.auth) out.push(['Autentifikācija/autorizācija', optText(P.auth.options, a.auth), a.auth === P.auth.key]);
      if (a.mfa) out.push(['MFA', optText(P.mfa.options, a.mfa), a.mfa === P.mfa.key]);
      if (a.control && a.control.id) {
        const c = P.control.options.find((x) => x.id === a.control.id);
        out.push(['Kontrole', c.text, c.relevant]);
        if (a.control.type) out.push(['Kontroles veids', optText(B.CONTROL_TYPES, a.control.type), c.type.includes(a.control.type)]);
        if (a.control.func) out.push(['Kontroles funkcija', optText(B.CONTROL_FUNCS, a.control.func), c.func.includes(a.control.func)]);
      }
      P.evidence.rows.forEach((r) => { if (a.evidence[r.id]) out.push([r.text, optText(B.INCIDENT_LEVELS, a.evidence[r.id]), a.evidence[r.id] === r.key]); });
      a.checks.forEach((id) => out.push(['Pārbaudes', optText(P.checks.options, id), P.checks.key.includes(id)]));
      break;
    }
    default:
  }
  return out;
}

/**
 * @param data [{attempt, answers: Map, score}] — visi sāktie darbi
 * @param basis 'submitted' | 'all'
 */
function classAnalytics(data, basis, scale) {
  const submitted = data.filter((d) => d.attempt.submitted_at);
  const set = basis === 'all' ? data : submitted;
  const avg = (arr) => (arr.length ? arr.reduce((s, x) => s + x, 0) / arr.length : null);
  const r2 = (x) => (x === null ? null : Math.round(x * 100) / 100);

  const summary = {
    started: data.length,
    submitted: submitted.length,
    inProgress: data.filter((d) => d.attempt.status === 'in_progress').length,
    locked: data.filter((d) => d.attempt.status === 'locked').length,
    avgPointsSubmitted: r2(avg(submitted.map((d) => d.score.total / 100))),
    avgGradeSubmitted: r2(avg(submitted.map((d) => G.gradeFor(d.score.total, scale)))),
    nSubmitted: submitted.length,
    avgPointsAll: r2(avg(data.map((d) => d.score.total / 100))),
    nAll: data.length,
    provisionalSubmitted: submitted.filter((d) => d.score.manualPendingMax > 0).length,
  };

  const blocks = B.BLOCKS.map((b) => {
    const vals = set.map((d) => d.score.blocks[b.n]).filter((x) => x.max > 0);
    return { n: b.n, title: b.title, short: b.short, avgPct: vals.length ? r2(avg(vals.map((x) => (x.earned / x.max) * 100))) : null, n_: vals.length };
  });

  // jautājumu grūtība: vērtē tikai jautājumus, uz kuriem atbildēts, vai iesniegtā darbā neatbildētus (0)
  const perQ = new Map();
  for (const d of set) {
    for (const row of d.score.questions) {
      const answered = row.status !== 'empty';
      if (!answered && !d.attempt.submitted_at) continue;
      const q = G.BANK_BY_ID.get(row.qid);
      if (q.type === 'essay') continue; // teksta atbildes vērtē pedagogs — grūtības statistikā neiekļauj
      const autoMax = row.max - row.manualMax;
      const frac = q.type === 'incident' ? (autoMax ? row.auto / autoMax : 0) : row.frac;
      let e = perQ.get(row.qid);
      if (!e) { e = { qid: row.qid, block: row.block, n: 0, sum: 0, full: 0, partial: 0, wrong: 0, unanswered: 0 }; perQ.set(row.qid, e); }
      e.n++; e.sum += frac;
      if (!answered) e.unanswered++;
      else if (frac >= 0.999) e.full++; else if (frac > 0) e.partial++; else e.wrong++;
    }
  }
  const qStats = [...perQ.values()].map((e) => ({ ...e, avgPct: r2((e.sum / e.n) * 100), prompt: shortPrompt(G.BANK_BY_ID.get(e.qid)) }));
  const hardest = qStats.filter((x) => x.n > 0).sort((a, b) => a.avgPct - b.avgPct || b.n - a.n).slice(0, 10);

  // diagnostika
  const diag = {};
  for (const code of Object.keys(B.DIAG)) diag[code] = { code, label: B.DIAG[code].label, errors: 0, opportunities: 0, studentsWithError: new Set(), studentsAnswered: new Set(), qids: new Set() };
  for (const d of set) {
    for (const row of d.score.questions) {
      if (row.status === 'empty') continue;
      const q = G.BANK_BY_ID.get(row.qid);
      for (const code of G.possibleDiags(q)) {
        diag[code].opportunities++; diag[code].studentsAnswered.add(d.attempt.id); diag[code].qids.add(row.qid);
      }
      for (const code of new Set(row.diag)) {
        diag[code].errors++; diag[code].studentsWithError.add(d.attempt.id);
      }
    }
  }
  const diagList = Object.values(diag).map((x) => ({
    code: x.code, label: x.label, errors: x.errors, opportunities: x.opportunities,
    studentsWithError: x.studentsWithError.size, studentsAnswered: x.studentsAnswered.size,
    pct: x.opportunities ? r2((x.errors / x.opportunities) * 100) : null, qids: [...x.qids],
  }));
  const topConfusions = diagList.filter((x) => x.errors > 0).sort((a, b) => b.errors - a.errors || (b.pct || 0) - (a.pct || 0)).slice(0, 5);

  const riskQs = qStats.filter((x) => G.BANK_BY_ID.get(x.qid).type === 'risk').sort((a, b) => a.qid.localeCompare(b.qid));

  // 3×3 riska matricas kļūdu analīze (tikai pilnībā aizpildītas riska atbildes)
  const risk = { n: 0, likWrong: 0, impWrong: 0, swap: 0, levelWrong: 0, arithWrong: 0, treatWrong: 0, acceptHigh: 0 };
  for (const d of set) {
    for (const row of d.score.questions) {
      const q = G.BANK_BY_ID.get(row.qid);
      if (q.type !== 'risk') continue;
      const a = d.answers.get(row.qid);
      if (!a || !a.lik || !a.imp || !a.level || !a.treat) continue;
      const k = q.key; const kl = B.levelOf(k.lik * k.imp);
      risk.n++;
      if (a.lik !== k.lik) risk.likWrong++;
      if (a.imp !== k.imp) risk.impWrong++;
      if (k.lik !== k.imp && a.lik === k.imp && a.imp === k.lik) risk.swap++;
      if (a.level !== kl) risk.levelWrong++;
      if (a.level !== B.levelOf(a.lik * a.imp)) risk.arithWrong++;
      if (a.treat !== k.treat) risk.treatWrong++;
      if (a.treat === 'accept' && kl !== 'low') risk.acceptHigh++;
    }
  }

  const manualQueue = [];
  for (const d of submitted) {
    for (const row of d.score.questions) {
      if (!row.parts) continue;
      const pending = Object.entries(row.parts).filter(([, p]) => p.kind === 'manual' && !p.graded).map(([k]) => k);
      if (pending.length) manualQueue.push({ attemptId: d.attempt.id, name: `${d.attempt.first_name} ${d.attempt.last_name}`, qid: row.qid, pending });
    }
  }

  return { basis, nBasis: set.length, summary, blocks, hardest, diag: diagList, topConfusions, riskQs, risk, manualQueue };
}

function shortPrompt(q) {
  const t = q.type === 'incident' ? `Incidents: ${q.title}` : q.type === 'risk' ? `Riska vērtēšana: ${q.title}` : q.prompt;
  return t.length > 140 ? t.slice(0, 137) + '…' : t;
}

/** Viena jautājuma atbilžu sadalījums. */
function questionDistribution(q, answersList) {
  const dist = new Map();
  let n = 0;
  for (const a of answersList) {
    const flat = flatten(q, a);
    if (!flat.length) continue;
    n++;
    for (const [row, val, ok] of flat) {
      if (!dist.has(row)) dist.set(row, new Map());
      const m = dist.get(row);
      const e = m.get(val) || { value: val, count: 0, correct: ok };
      e.count++; m.set(val, e);
    }
  }
  return { n, rows: [...dist.entries()].map(([row, m]) => ({ row, values: [...m.values()].sort((a, b) => b.count - a.count) })) };
}

module.exports = { classAnalytics, questionDistribution, flatten, shortPrompt };
