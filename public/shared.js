/* KIB2 kopīgās palīgfunkcijas (audzēknis + pedagogs). Šeit NAV atbilžu atslēgu — tās atnāk no servera tikai pēc vērtēšanas. */
(function () {
  'use strict';

  function h(tag, attrs, ...children) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === null || v === undefined || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'style') el.style.cssText = v; // CSSOM — atļauts arī ar stingru CSP
        else if (k === 'text') el.textContent = v;
        else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else if (k === 'dataset') Object.assign(el.dataset, v);
        else if (v === true) el.setAttribute(k, '');
        else el.setAttribute(k, v);
      }
    }
    for (const c of children.flat(Infinity)) {
      if (c === null || c === undefined || c === false) continue;
      el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return el;
  }

  const fmtPts = (cp) => (Math.round(cp) / 100).toFixed(2).replace('.', ',');
  const fmtPct = (x) => (x === null || x === undefined ? '—' : `${String(Math.round(x * 10) / 10).replace('.', ',')} %`);
  const fmtTime = (t) => (t ? new Date(t).toLocaleString('lv-LV', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : '—');
  const fmtClock = (t) => (t ? new Date(t).toLocaleTimeString('lv-LV', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }) : '');

  const FACTOR_LABELS = { know: 'Ko zini (zināšanas)', have: 'Kas tev ir (valdījums)', are: 'Kas tu esi (biometrija)' };
  const TYPE_LABELS = {
    single: 'Viena pareizā atbilde', multi: 'Vairākas pareizās atbildes', cia: 'CIA klasificēšana', cia_matrix: 'CIA ietekmes statuss',
    match: 'Savieno pārus', group: 'Grupēšana', choose_justify: 'Izvēlies un pamato', control2d: 'Kontroles klasifikācija (2 dimensijas)',
    factors: 'Autentifikācijas faktoru pārbaude', evidence: 'Pierādījumu stipruma vērtēšana', mfa_config: 'MFA konfigurators', incident: 'Incidenta analīze',
    risk: 'Riska vērtēšana 3×3', essay: 'Skaidrojums (vērtē pedagogs)',
  };
  const PART_LABELS = { what: 'Kas notika?', dataType: 'Datu veids', dataJust: 'Datu veida pamatojums', cia: 'C / I / A', auth: 'Autentifikācija / autorizācija', mfa: 'MFA', control: 'Kontrole', evidence: 'Pierādīts / nav pierādīts', checks: 'Papildu pārbaudes (izvēle)', checksText: 'Ko vēl pārbaudīt (teksts)', text: 'Teksta atbilde' };

  const txt = (list, id) => { const x = (list || []).find((o) => o.id === id); return x ? x.text : (id || '—'); };
  const many = (list, ids) => (ids && ids.length ? ids.map((id) => txt(list, id)).join(' / ') : '—');
  const inK = (k, v) => (Array.isArray(k) ? k.includes(v) : k === v);
  const ciaText = (s) => (!s ? '—' : s === 'NONE' ? 'Nav pietiekamu pierādījumu' : s.split('').join(' + '));
  const sortCIA = (arr) => ['C', 'I', 'A'].filter((x) => arr.includes(x)).join('');

  /** Atbilde + atslēga → rindas salīdzināšanai [{label, yours, correct, ok}] */
  function describe(q, a, key) {
    const out = [];
    const row = (label, yours, correct, ok) => out.push({ label, yours, correct, ok });
    a = a || {};
    switch (q.type) {
      case 'single': row('Atbilde', txt(q.options, a.v), key ? txt(q.options, key) : null, key ? a.v === key : null); break;
      case 'multi':
        q.options.forEach((o) => {
          const sel = (a.v || []).includes(o.id);
          const should = key ? key.includes(o.id) : null;
          if (sel || should) row(o.text, sel ? 'atzīmēts' : '—', key ? (should ? 'jāatzīmē' : 'nav jāatzīmē') : null, key ? sel === should : null);
        });
        if (!out.length) row('Atbilde', '—', null, null);
        break;
      case 'cia': {
        const s = (a.v || []).includes('NONE') ? 'NONE' : sortCIA(a.v || []);
        row('Ietekmētie principi', ciaText(s), key ? ciaText(key) : null, key ? s === key : null); break;
      }
      case 'cia_matrix': case 'match': case 'group': case 'evidence': {
        const vals = q.type === 'cia_matrix' ? q.statuses : q.type === 'match' ? q.options : q.type === 'group' ? q.cats : q.levels;
        q.rows.forEach((r) => {
          const v = (a.v || {})[r.id]; const k = key && key.rows[r.id];
          row(r.text, txt(vals, v), k ? many(vals, Array.isArray(k) ? k : [k]) : null, key ? inK(k, v) : null);
        });
        break;
      }
      case 'choose_justify':
        row('Izvēle', txt(q.choices, a.choice), key ? txt(q.choices, key.choice) : null, key ? a.choice === key.choice : null);
        row('Pamatojums', txt(q.reasons, a.reason), key ? txt(q.reasons, key.reason) : null, key ? a.reason === key.reason : null);
        if (a.text) row('Tavs papildu pamatojums', a.text, null, null);
        break;
      case 'control2d':
        row('Ieviešanas veids', txt(q.typeChoices, a.type), key ? many(q.typeChoices, key.type) : null, key ? inK(key.type, a.type) : null);
        row('Funkcija', txt(q.funcChoices, a.func), key ? many(q.funcChoices, key.func) : null, key ? inK(key.func, a.func) : null);
        break;
      case 'factors':
        q.rows.forEach((r) => { const v = (a.v || {})[r.id]; const k = key && key.rows[r.id]; row(r.text, txt(q.cats, v), k ? txt(q.cats, k) : null, key ? v === k : null); });
        row('Vai tā ir MFA?', a.verdict ? (a.verdict === 'yes' ? 'Jā' : 'Nē') : '—', key ? (key.verdict === 'yes' ? 'Jā' : 'Nē') : null, key ? a.verdict === key.verdict : null);
        break;
      case 'mfa_config':
        (a.v || []).forEach((id) => row(txt(q.items, id), 'izvēlēts', key ? FACTOR_LABELS[key.cats[id]] + (key.strong.includes(id) ? ' · pikšķerēšanai noturīgs' : '') : null, null));
        if (!(a.v || []).length) row('Izvēle', '—', null, null);
        break;
      case 'risk': {
        const lv = (x) => (x ? String(x) : '—');
        const lvl = (id) => txt(q.levels, id);
        const why = (k) => (key && key.why && key.why[k] ? ` — ${key.why[k]}` : '');
        row('Varbūtība (1–3)', lv(a.lik), key ? lv(key.lik) + why('lik') : null, key ? a.lik === key.lik : null);
        row('Ietekme (1–3)', lv(a.imp), key ? lv(key.imp) + why('imp') : null, key ? a.imp === key.imp : null);
        row('Riska līmenis', a.level ? lvl(a.level) + (a.lik && a.imp ? ` (tava izvēle ${a.lik} × ${a.imp} = ${a.lik * a.imp})` : '') : '—', key ? `${lvl(key.level)} (${key.lik} × ${key.imp} = ${key.lik * key.imp})` : null, key ? a.level === key.level : null);
        row('Apstrāde', txt(q.treatments, a.treat), key ? txt(q.treatments, key.treat) + why('treat') : null, key ? a.treat === key.treat : null);
        break;
      }
      case 'essay':
        row('Tava atbilde', a.text || '—', null, null);
        break;
      case 'incident': {
        const P = q.parts;
        row(PART_LABELS.what, a.what || '—', null, null);
        row(PART_LABELS.dataType, txt(P.dataType.options, a.dataType), key ? txt(P.dataType.options, key.dataType) : null, key ? a.dataType === key.dataType : null);
        row(PART_LABELS.dataJust, a.dataJust || '—', null, null);
        P.cia.rows.forEach((r) => { const v = (a.cia || {})[r.id]; const k = key && key.cia[r.id]; row(r.text, txt(P.cia.statuses, v), k ? many(P.cia.statuses, k) + (key.ciaWhy && key.ciaWhy[r.id] ? ` — ${key.ciaWhy[r.id]}` : '') : null, key ? inK(k, v) : null); });
        row(PART_LABELS.auth, txt(P.auth.options, a.auth), key ? txt(P.auth.options, key.auth) : null, key ? a.auth === key.auth : null);
        row(PART_LABELS.mfa, txt(P.mfa.options, a.mfa), key ? txt(P.mfa.options, key.mfa) : null, key ? a.mfa === key.mfa : null);
        const c = a.control || {};
        const ck = key && c.id ? key.control[c.id] : null;
        row('Izvēlētā kontrole', txt(P.control.options, c.id), key ? (ck ? (ck.relevant ? 'atbilstoša šim incidentam' : 'šim incidentam nepalīdz') : 'jāizvēlas viena no atbilstošajām') : null, key ? !!(ck && ck.relevant) : null);
        row('Kontroles ieviešanas veids', txt(P.control.typeChoices, c.type), ck ? many(P.control.typeChoices, ck.type) : null, ck ? inK(ck.type, c.type) : null);
        row('Kontroles funkcija', txt(P.control.funcChoices, c.func), ck ? many(P.control.funcChoices, ck.func) : null, ck ? inK(ck.func, c.func) : null);
        P.evidence.rows.forEach((r) => { const v = (a.evidence || {})[r.id]; const k = key && key.evidence[r.id]; row(r.text, txt(P.evidence.levels, v), k ? txt(P.evidence.levels, k) : null, key ? v === k : null); });
        P.checks.options.forEach((o) => {
          const sel = (a.checks || []).includes(o.id); const should = key ? key.checks.includes(o.id) : null;
          if (sel || should) row(`Pārbaude: ${o.text}`, sel ? 'atzīmēts' : '—', key ? (should ? 'lietderīga' : 'nav lietderīga') : null, key ? sel === should : null);
        });
        row(PART_LABELS.checksText, a.checksText || '—', null, null);
        break;
      }
      default:
    }
    return out;
  }

  function compareTable(rows, showKey) {
    return h('div', { class: 'table-wrap' }, h('table', null,
      h('thead', null, h('tr', null, h('th', null, 'Daļa'), h('th', null, 'Atbilde'), showKey ? h('th', null, 'Pareizi') : null, showKey ? h('th', { class: 'num' }, '') : null)),
      h('tbody', null, rows.map((r) => h('tr', null,
        h('td', null, r.label), h('td', null, r.yours),
        showKey ? h('td', null, r.correct === null ? h('span', { class: 'muted' }, '(vērtē pedagogs)') : r.correct) : null,
        showKey ? h('td', { class: 'num' }, r.ok === null ? '' : r.ok ? h('span', { class: 'mark-ok', title: 'Pareizi' }, '✓') : h('span', { class: 'mark-bad', title: 'Nepareizi' }, '✗')) : null)))));
  }

  async function api(method, path, body) {
    const opts = { method, headers: { 'x-kib1': '1' }, credentials: 'same-origin' };
    if (method !== 'GET') { opts.headers['content-type'] = 'application/json'; opts.body = JSON.stringify(body || {}); }
    let res;
    try { res = await fetch(path, opts); } catch (e) { const err = new Error('Nav savienojuma ar serveri.'); err.network = true; throw err; }
    let data = null;
    try { data = await res.json(); } catch { data = null; }
    if (!res.ok) { const err = new Error((data && data.error) || `Kļūda ${res.status}`); err.status = res.status; err.data = data; throw err; }
    return data;
  }

  window.KIB = { h, fmtPts, fmtPct, fmtTime, fmtClock, describe, compareTable, api, TYPE_LABELS, PART_LABELS, FACTOR_LABELS, txt };
})();
