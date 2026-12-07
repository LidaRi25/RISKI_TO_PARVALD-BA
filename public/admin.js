/* KIB2 pedagoga panelis. Visi dati nāk no servera pēc pedagoga autentifikācijas. */
(function () {
  'use strict';
  const { h, fmtPts, fmtPct, fmtTime, describe, compareTable, api, TYPE_LABELS, PART_LABELS } = window.KIB;
  const root = document.getElementById('admin');
  const A = { user: null, tab: 'students', overview: null, basis: 'submitted', auto: true, timer: null, attemptId: null, cfg: null, sort: 'name', filter: '' };

  const pctCls = (x) => (x === null || x === undefined ? 'pct' : x < 50 ? 'pct lo' : x < 75 ? 'pct mid' : 'pct hi');
  const pct = (x) => h('span', { class: pctCls(x) }, fmtPct(x));
  const errPct = (x) => h('span', { class: x === null ? 'pct' : x >= 50 ? 'pct lo' : x >= 25 ? 'pct mid' : 'pct hi' }, fmtPct(x));
  const toast = (msg, kind = 'ok') => { const n = h('div', { class: `notice ${kind}`, role: 'status', style: 'position:fixed;right:1rem;bottom:1rem;z-index:99;max-width:420px' }, msg); document.body.append(n); setTimeout(() => n.remove(), 4000); };

  async function boot() {
    try { const me = await api('GET', '/api/admin/me'); A.user = me.user; shell(); } catch (e) { if (e.status === 401) login(); else root.replaceChildren(h('div', { class: 'notice bad' }, e.message)); }
  }

  function login(msg) {
    const err = h('div', { class: msg ? 'notice bad' : 'hidden', role: 'alert' }, msg || '');
    const form = h('form', null,
      h('label', { class: 'field' }, h('span', null, 'Lietotājvārds'), h('input', { type: 'text', name: 'username', autocomplete: 'username', required: true, value: 'pedagogs' })),
      h('label', { class: 'field' }, h('span', null, 'Parole'), h('input', { type: 'password', name: 'password', autocomplete: 'current-password', required: true })),
      h('button', { class: 'primary', type: 'submit', style: 'width:100%' }, 'Pieslēgties'));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      try { const r = await api('POST', '/api/admin/login', Object.fromEntries(new FormData(form))); A.user = r.user; shell(); }
      catch (ex) { err.className = 'notice bad'; err.textContent = ex.message; }
    });
    root.replaceChildren(h('main', { class: 'login-wrap' }, h('div', { class: 'login-card' },
      h('div', { class: 'brand' }, h('div', { class: 'brand-mark' }, 'KIB2'), h('div', null, h('b', null, 'Pedagoga panelis'), h('small', null, 'Riski un to pārvaldība'))),
      err, form)));
    form.querySelector('input[type=password]').focus();
  }

  let mainEl; let tabsEl;
  const put = (...xs) => mainEl.replaceChildren(...xs.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false));
  const TABS = [['students', 'Audzēkņi'], ['analytics', 'Klases analītika'], ['manual', 'Manuālā vērtēšana'], ['settings', 'Iestatījumi'], ['bank', 'Jautājumu banka'], ['data', 'Dati un audits']];
  function shell() {
    const top = h('header', { class: 'topbar' }, h('div', { class: 'topbar-inner' },
      h('div', { class: 'brand' }, h('div', { class: 'brand-mark' }, 'KIB2'), h('div', null, h('b', null, 'Pedagoga panelis'), h('small', null, `Pieslēdzies: ${A.user}`))),
      h('div', { style: 'flex:1' }),
      h('a', { class: 'btn sm', href: '/', target: '_blank', rel: 'noopener' }, 'Audzēkņa skats'),
      h('button', { class: 'sm', onclick: async () => { await api('POST', '/api/admin/logout').catch(() => {}); stopAuto(); login(); } }, 'Iziet')));
    tabsEl = h('nav', { class: 'admin-tabs', role: 'tablist' });
    mainEl = h('main', { class: 'admin-main' });
    root.replaceChildren(top, tabsEl, mainEl);
    go('students');
  }
  function renderTabs() {
    tabsEl.replaceChildren(...TABS.map(([id, label]) => h('button', { role: 'tab', 'aria-selected': String(A.tab === id), onclick: () => go(id) }, label)));
  }
  function stopAuto() { clearInterval(A.timer); A.timer = null; }
  async function go(tab, arg) {
    A.tab = tab; stopAuto(); renderTabs();
    put(h('p', { class: 'muted' }, 'Ielādē…'));
    try {
      if (tab === 'students') { await loadOverview(); viewStudents(); A.timer = setInterval(async () => { if (!A.auto || document.hidden) return; await loadOverview(); if (A.tab === 'students') viewStudents(); }, 15000); }
      else if (tab === 'analytics') { await loadOverview(); viewAnalytics(); }
      else if (tab === 'manual') { await loadOverview(); viewManual(); }
      else if (tab === 'settings') await viewSettings();
      else if (tab === 'bank') await viewBank();
      else if (tab === 'data') await viewData();
      else if (tab === 'attempt') await viewAttempt(arg);
    } catch (e) {
      if (e.status === 401) { stopAuto(); login('Sesija beigusies — pieslēdzies vēlreiz.'); return; }
      put(h('div', { class: 'notice bad' }, e.message));
    }
  }
  async function loadOverview() { A.overview = await api('GET', `/api/admin/overview?basis=${A.basis}`); }

  // ------------------------------------------------------------ audzēkņi
  function viewStudents() {
    const o = A.overview; const s = o.analytics.summary;
    let rows = o.rows.slice();
    if (A.filter) { const f = A.filter.toLocaleLowerCase('lv'); rows = rows.filter((r) => `${r.firstName} ${r.lastName}`.toLocaleLowerCase('lv').includes(f)); }
    const sorters = { name: (a, b) => a.lastName.localeCompare(b.lastName, 'lv') || a.firstName.localeCompare(b.firstName, 'lv'), points: (a, b) => b.total - a.total, started: (a, b) => a.startedAt - b.startedAt, status: (a, b) => a.statusText.localeCompare(b.statusText, 'lv') };
    rows.sort(sorters[A.sort]);
    const search = h('input', { type: 'text', placeholder: 'Meklēt audzēkni…', value: A.filter, style: 'max-width:240px', 'aria-label': 'Meklēt audzēkni' });
    search.addEventListener('input', () => { A.filter = search.value; const pos = search.selectionStart; viewStudents(); const n = mainEl.querySelector('input[aria-label="Meklēt audzēkni"]'); n.focus(); n.setSelectionRange(pos, pos); });
    const sortSel = h('select', { style: 'max-width:200px', 'aria-label': 'Kārtot' }, [['name', 'Kārtot: uzvārds'], ['points', 'Kārtot: punkti'], ['started', 'Kārtot: sākšanas laiks'], ['status', 'Kārtot: statuss']].map(([v, t]) => h('option', { value: v, selected: A.sort === v }, t)));
    sortSel.addEventListener('change', () => { A.sort = sortSel.value; viewStudents(); });
    const auto = h('input', { type: 'checkbox', id: 'auto', checked: A.auto });
    auto.addEventListener('change', () => { A.auto = auto.checked; });
    const locked = o.config.classLocked;
    put(
      h('div', { class: 'pager-head' }, h('div', null, h('h1', { style: 'margin:0' }, `Klase ${o.config.classCode}`), h('span', { class: 'muted small' }, `Atjaunots ${fmtTime(o.serverNow)} · atbilžu rādīšana: ${o.config.revealMode === 'after_submit' ? 'pēc iesniegšanas' : o.config.revealMode === 'immediate' ? 'uzreiz' : 'tikai punkti'}`)),
        h('div', { class: 'toolbar', style: 'margin:0' },
          h('button', { class: locked ? 'primary' : 'danger', onclick: () => classLock(!locked) }, locked ? 'Atslēgt klasi' : 'Aizslēgt visu klasi'),
          h('a', { class: 'btn', href: '/api/admin/export.xlsx' }, 'Eksportēt XLSX'),
          h('a', { class: 'btn', href: '/api/admin/export.csv' }, 'CSV (Excel)'))),
      locked ? h('div', { class: 'notice warn' }, 'Klase ir aizslēgta: audzēkņi nevar sākt jaunus darbus vai mainīt atbildes.') : null,
      h('div', { class: 'grid cols-4', style: 'margin-bottom:1rem' },
        stat(s.started, 'pieslēgušies (sākti darbi)'), stat(s.inProgress, 'pilda pašlaik'), stat(s.submitted, 'iesniegti'), stat(s.locked, 'aizslēgti'),
        stat(s.avgPointsSubmitted === null ? '—' : String(s.avgPointsSubmitted).replace('.', ','), `vidējie punkti iesniegtajiem (n=${s.nSubmitted})`),
        stat(s.avgPointsAll === null ? '—' : String(s.avgPointsAll).replace('.', ','), `vidēji visiem sāktajiem, ieskaitot nepabeigtos (n=${s.nAll})`)),
      h('div', { class: 'toolbar' }, search, sortSel, h('span', { class: 'spacer' }), h('label', { class: 'small muted', for: 'auto', style: 'display:flex;gap:.4rem;align-items:center' }, auto, 'Automātiski atjaunot ik 15 s'), h('button', { class: 'sm', onclick: () => go('students') }, 'Atjaunot')),
      rows.length ? h('div', { class: 'table-wrap' }, h('table', null,
        h('thead', null, h('tr', null, ['Audzēknis', 'Sākts', 'Progress', 'Punkti', 'Atzīme', ...o.blocks.map((b) => `${b.short} %`), 'Statuss', ''].map((t, i) => h('th', { class: i >= 3 && i < 5 + o.blocks.length ? 'num' : null }, t)))),
        h('tbody', null, rows.map((r) => h('tr', null,
          h('td', null, h('button', { class: 'linkish', onclick: () => go('attempt', r.id) }, `${r.lastName} ${r.firstName}`), r.duplicateName ? h('span', { class: 'badge warn', title: 'Vairāki darbi ar vienādu vārdu' }, ' vienāds vārds') : null),
          h('td', { class: 'small' }, fmtTime(r.startedAt)),
          h('td', null, h('div', { class: 'bar', style: 'min-width:80px' }, h('i', { style: `width:${(r.progress.done / r.progress.total) * 100}%` })), h('span', { class: 'small muted mono' }, `${r.progress.done}/${r.progress.total}`)),
          h('td', { class: 'num' }, fmtPts(r.total), r.provisional ? h('span', { class: 'muted', title: 'Gaida manuālo vērtējumu' }, '*') : null),
          h('td', { class: 'num' }, r.status === 'in_progress' ? h('span', { class: 'muted' }, '—') : String(r.grade) + (r.provisional ? '*' : '')),
          o.blocks.map((b) => h('td', { class: 'num' }, pct(r.blocks[b.n] ? r.blocks[b.n].pct : null))),
          h('td', null, h('span', { class: `badge ${r.status === 'in_progress' ? 'blue' : r.status === 'locked' ? 'bad' : r.provisional ? 'warn' : 'ok'}` }, r.statusText), r.autoSubmitted ? h('div', { class: 'small muted' }, 'laiks beidzās') : null),
          h('td', null, h('button', { class: 'sm', onclick: () => go('attempt', r.id) }, 'Atvērt'))))))) :
        h('div', { class: 'notice' }, A.filter ? 'Neviens audzēknis neatbilst meklējumam.' : 'Neviens audzēknis vēl nav pieslēdzies. Kad audzēkņi sāks darbu, viņi parādīsies šeit.'),
      h('p', { class: 'small muted', style: 'margin-top:.6rem' }, '* — provizorisks rezultāts: skaidrojumu teksta atbildes vēl nav novērtētas (sadaļa „Manuālā vērtēšana”). Procenti ir no attiecīgā bloka maksimālajiem punktiem.'));
  }
  const stat = (v, label) => h('div', { class: 'stat' }, h('b', null, String(v)), h('span', null, label));
  async function classLock(locked) {
    if (!confirm(locked ? 'Aizslēgt visu klasi? Audzēkņi nevarēs mainīt atbildes.' : 'Atslēgt klasi?')) return;
    await api('POST', '/api/admin/class-lock', { locked }); toast(locked ? 'Klase aizslēgta' : 'Klase atslēgta'); go('students');
  }

  // ------------------------------------------------------------ analītika
  function basisSelect(onchange) {
    const sel = h('select', { style: 'max-width:340px', 'aria-label': 'Aprēķina bāze' }, h('option', { value: 'submitted', selected: A.basis === 'submitted' }, 'Bāze: tikai iesniegtie darbi'), h('option', { value: 'all', selected: A.basis === 'all' }, 'Bāze: visi sāktie darbi (ieskaitot nepabeigtos)'));
    sel.addEventListener('change', async () => { A.basis = sel.value; await loadOverview(); onchange(); });
    return sel;
  }
  function viewAnalytics() {
    const an = A.overview.analytics; const s = an.summary;
    const hbar = (label, v, n, onclick) => h('div', { class: 'hbar' }, onclick ? h('button', { class: 'linkish', onclick }, label) : h('span', null, label), h('div', { class: 'bar' }, h('i', { style: `width:${v || 0}%` })), h('span', { class: 'v' }, v === null ? '—' : fmtPct(v), h('span', { class: 'muted' }, ` n=${n}`)));
    put(
      h('div', { class: 'pager-head' }, h('h1', { style: 'margin:0' }, 'Klases analītika'), basisSelect(viewAnalytics)),
      h('p', { class: 'muted small' }, `Visi rādītāji aprēķināti no reāliem datiem. Pašreizējā bāze: ${an.basis === 'all' ? 'visi sāktie darbi' : 'iesniegtie darbi'} (n=${an.nBasis}). Iesniegto un visu sākto darbu vidējie tiek rādīti atsevišķi.`),
      h('div', { class: 'grid cols-4', style: 'margin-bottom:1rem' },
        stat(s.submitted, `iesniegti (no ${s.started} sāktajiem)`), stat(s.started - s.submitted, 'neiesniegti'),
        stat(s.avgPointsSubmitted === null ? '—' : String(s.avgPointsSubmitted).replace('.', ','), `vid. punkti, iesniegtie (n=${s.nSubmitted})`),
        stat(s.avgGradeSubmitted === null ? '—' : String(s.avgGradeSubmitted).replace('.', ','), `vid. atzīme, iesniegtie (n=${s.nSubmitted}${s.provisionalSubmitted ? `, ${s.provisionalSubmitted} provizoriskas` : ''})`),
        stat(s.avgPointsAll === null ? '—' : String(s.avgPointsAll).replace('.', ','), `vid. punkti, visi sāktie (n=${s.nAll})`)),
      an.nBasis === 0 ? h('div', { class: 'notice' }, an.basis === 'submitted' ? 'Vēl nav iesniegtu darbu. Izvēlies bāzi „visi sāktie darbi”, lai redzētu starprezultātus.' : 'Vēl nav sāktu darbu.') : [
        h('div', { class: 'card' }, h('h2', null, 'Vidējais rezultāts katrā tēmā'), an.blocks.map((b) => hbar(`${b.n}. ${b.title}`, b.avgPct, b.n_))),
        h('div', { class: 'split' },
          h('div', { class: 'card' }, h('h2', null, '10 sarežģītākie uzdevumi'), an.hardest.length ? h('div', { class: 'table-wrap' }, h('table', null,
            h('thead', null, h('tr', null, h('th', null, 'Uzdevums'), h('th', { class: 'num' }, 'Vid. %'), h('th', { class: 'num' }, 'n'))),
            h('tbody', null, an.hardest.map((x) => h('tr', null, h('td', null, h('button', { class: 'linkish', onclick: () => openQuestion(x.qid) }, `${x.qid}: ${x.prompt}`)), h('td', { class: 'num' }, pct(x.avgPct)), h('td', { class: 'num' }, String(x.n))))))) : h('p', { class: 'muted' }, 'Nav datu.')),
          h('div', { class: 'card' }, h('h2', null, '5 biežākās jēdzienu sajaukšanas kļūdas'), an.topConfusions.length ? h('ol', null, an.topConfusions.map((d) => h('li', { style: 'margin-bottom:.4rem' }, h('b', null, d.label), h('div', { class: 'small muted' }, `${d.errors} kļūdas no ${d.opportunities} atbildēm (${fmtPct(d.pct)}); ${d.studentsWithError} no ${d.studentsAnswered} audzēkņiem`)))) : h('p', { class: 'muted' }, 'Sajaukšanas kļūdas nav konstatētas.'))),
        h('div', { class: 'card' }, h('h2', null, 'Tipisko kļūdu diagnostika'),
          h('p', { class: 'small muted' }, 'Kļūdas — cik atbildēs konstatēta šī sajaukšana; Atbildes — atbildes uz jautājumiem, kuros šo kļūdu var pieļaut; Audzēkņi — cik audzēkņiem kļūda bija vismaz vienreiz / cik atbildēja uz attiecīgajiem jautājumiem.'),
          h('div', { class: 'table-wrap' }, h('table', null,
            h('thead', null, h('tr', null, h('th', null, 'Kļūda'), h('th', { class: 'num' }, 'Kļūdas'), h('th', { class: 'num' }, 'Atbildes (n)'), h('th', { class: 'num' }, 'Kļūdu %'), h('th', { class: 'num' }, 'Audzēkņi'), h('th', null, 'Jautājumi'))),
            h('tbody', null, an.diag.map((d) => h('tr', null, h('td', null, d.label), h('td', { class: 'num' }, String(d.errors)), h('td', { class: 'num' }, String(d.opportunities)), h('td', { class: 'num' }, errPct(d.pct)),
              h('td', { class: 'num' }, `${d.studentsWithError}/${d.studentsAnswered}`),
              h('td', { class: 'small' }, d.qids.slice(0, 12).map((qid) => h('button', { class: 'linkish', style: 'margin-right:.4rem', onclick: () => openQuestion(qid) }, qid)))))))),
          h('p', { class: 'small muted' }, 'Kļūdu % = kļūdas / atbildes. Sarkans — vismaz 50 %, dzeltens — 25–49 %.')),
        h('div', { class: 'split' },
          h('div', { class: 'card' }, h('h2', null, 'Riska vērtēšanas uzdevumi'), an.riskQs.length ? h('div', { class: 'table-wrap' }, h('table', null,
            h('thead', null, h('tr', null, h('th', null, 'Situācija'), h('th', { class: 'num' }, 'Pareizi'), h('th', { class: 'num' }, 'Daļēji'), h('th', { class: 'num' }, 'Nepareizi'), h('th', { class: 'num' }, 'Nav atb.'), h('th', { class: 'num' }, 'n'))),
            h('tbody', null, an.riskQs.map((x) => h('tr', null, h('td', null, h('button', { class: 'linkish', onclick: () => openQuestion(x.qid) }, x.qid), h('div', { class: 'small muted' }, x.prompt)), h('td', { class: 'num' }, String(x.full)), h('td', { class: 'num' }, String(x.partial)), h('td', { class: 'num' }, String(x.wrong)), h('td', { class: 'num' }, String(x.unanswered)), h('td', { class: 'num' }, String(x.n))))))) : h('p', { class: 'muted' }, 'Nav datu.')),
          h('div', { class: 'card' }, h('h2', null, '3×3 matricas kļūdu analīze'),
            h('p', null, `Pilnībā aizpildīti riska vērtējumi (n=${an.risk.n}):`),
            (() => { const r = an.risk; const p = (x) => (r.n ? ` (${fmtPct((x / r.n) * 100)})` : ''); return h('ul', null,
              h('li', null, `Nepareiza varbūtība: ${r.likWrong}${p(r.likWrong)}`),
              h('li', null, `Nepareiza ietekme: ${r.impWrong}${p(r.impWrong)}`),
              h('li', null, `Varbūtība un ietekme samainītas vietām: ${r.swap}${p(r.swap)}`),
              h('li', null, `Nepareizs riska līmenis: ${r.levelWrong}${p(r.levelWrong)}`),
              h('li', null, `Līmenis neatbilst paša izvēlētajam V × I (aprēķina kļūda): ${r.arithWrong}${p(r.arithWrong)}`),
              h('li', null, `Nepareiza apstrāde: ${r.treatWrong}${p(r.treatWrong)}`),
              h('li', null, `Vidēju vai augstu risku „pieņem”: ${r.acceptHigh}${p(r.acceptHigh)}`)); })())),
      ]);
  }

  async function openQuestion(qid) {
    const d = await api('GET', `/api/admin/question/${qid}?basis=${A.basis}`);
    const q = d.q;
    const keyRows = describe(d.public, {}, d.key).filter((r) => r.correct !== null);
    const dlg = h('dialog', { 'aria-label': `Jautājums ${qid}` },
      h('button', { class: 'sm close-x', onclick: () => dlg.close() }, 'Aizvērt'),
      h('div', { class: 'kicker' }, `${qid} · ${q.block}. bloks · ${TYPE_LABELS[q.type]} · līmenis: ${q.level}`),
      h('h2', null, q.type === 'incident' || q.type === 'risk' ? q.title : q.prompt),
      q.type === 'incident' || q.type === 'risk' ? h('div', { class: 'context' }, q.context.map((p) => h('p', null, p))) : null,
      q.type === 'essay' ? rubricBox(q) : null,
      h('h3', null, 'Pareizā atbilde'),
      h('div', { class: 'table-wrap' }, h('table', null, h('tbody', null, keyRows.map((r) => h('tr', null, h('td', null, r.label), h('td', null, r.correct)))))),
      h('p', { style: 'margin-top:.7rem' }, h('b', null, 'Mācību skaidrojums: '), q.explain),
      q.diagLabels.length ? h('p', { class: 'small muted' }, 'Diagnosticē: ', q.diagLabels.map((x) => x.label).join('; ')) : null,
      h('h3', null, `Atbilžu sadalījums (atbildējuši ${d.distribution.n}; jautājums piešķirts ${d.served} darbos; bāze: ${d.basis === 'all' ? 'visi sāktie' : 'iesniegtie'})`),
      d.distribution.n ? d.distribution.rows.map((r) => {
        const total = r.values.reduce((s, v) => s + v.count, 0);
        return h('div', { class: 'dist-row' }, h('h5', null, r.row), r.values.map((v) => h('div', { class: 'dist-item' },
          h('span', null, v.correct ? h('span', { class: 'mark-ok' }, '✓ ') : h('span', { class: 'mark-bad' }, '✗ '), v.value),
          h('div', { class: 'bar' }, h('i', { class: v.correct ? '' : 'bad', style: `width:${(v.count / total) * 100}%` })),
          h('span', { class: 'mono small' }, `${v.count} (${Math.round((v.count / total) * 100)}%)`))));
      }) : h('p', { class: 'muted' }, 'Uz šo jautājumu vēl neviens nav atbildējis.'));
    document.body.append(dlg); dlg.addEventListener('close', () => dlg.remove()); dlg.showModal();
  }

  // ------------------------------------------------------------ manuālā vērtēšana
  function viewManual() {
    const q = A.overview.analytics.manualQueue;
    put(h('h1', null, 'Manuāli jāizvērtē'),
      h('p', { class: 'muted' }, 'Skaidrojumu teksta atbildes netiek vērtētas automātiski pēc atslēgvārdiem. Šeit redzami iesniegtie darbi, kuros tās vēl nav novērtētas. Spied „Vērtēt”, izlasi atbildi un ieraksti punktus.'),
      q.length ? h('div', { class: 'table-wrap' }, h('table', null, h('thead', null, h('tr', null, h('th', null, 'Audzēknis'), h('th', null, 'Scenārijs'), h('th', null, 'Neizvērtētās daļas'), h('th', null, ''))),
        h('tbody', null, q.map((x) => h('tr', null, h('td', null, x.name), h('td', null, x.qid), h('td', null, x.pending.map((p) => PART_LABELS[p]).join(', ')), h('td', null, h('button', { class: 'sm primary', onclick: () => go('attempt', x.attemptId) }, 'Vērtēt'))))))) :
        h('div', { class: 'notice ok' }, 'Nav neizvērtētu teksta atbilžu.'));
  }

  // ------------------------------------------------------------ viens darbs
  async function viewAttempt(id) {
    A.attemptId = id;
    const d = await api('GET', `/api/admin/attempt/${id}`);
    const a = d.attempt; const s = d.score;
    const act = async (action, body = {}, confirmMsg) => {
      if (confirmMsg && !confirm(confirmMsg)) return;
      try {
        const r = await api('POST', `/api/admin/attempt/${id}/${action}`, body);
        if (action === 'reset-code') { alert(`Jaunais atjaunošanas kods: ${r.recoveryCode}\n\nIedod to audzēknim. Vecais kods vairs nedarbojas.`); }
        if (action === 'delete') { toast('Darbs dzēsts'); return go('students'); }
        toast('Izpildīts'); go('attempt', id);
      } catch (e) { alert(e.message); }
    };
    const reopenMin = h('input', { type: 'number', min: '1', max: '600', value: '15', style: 'width:90px', 'aria-label': 'Minūtes' });
    const statusBadge = a.status === 'in_progress' ? h('span', { class: 'badge blue' }, 'pilda') : a.status === 'locked' ? h('span', { class: 'badge bad' }, 'aizslēgts') : h('span', { class: 'badge ok' }, 'iesniegts');
    const items = d.items.map((it) => {
      const q = it.q; const row = it.row;
      const rows = describe(it.public, it.answer, it.key);
      const card = h('div', { class: 'card' },
        h('div', { class: 'q-head' }, h('b', null, `${it.index + 1}. ${q.id} · ${TYPE_LABELS[q.type]}`),
          h('span', { class: 'pts' }, `${fmtPts(row.earned)} / ${fmtPts(row.max)} p. `, h('span', { class: `badge ${row.status === 'complete' ? 'ok' : row.status === 'partial' ? 'warn' : 'bad'}` }, row.status === 'complete' ? 'atbildēts' : row.status === 'partial' ? 'daļēji' : 'nav atbildēts'))),
        h('p', null, q.type === 'incident' || q.type === 'risk' ? h('b', null, q.title) : q.prompt),
        q.type === 'incident' || q.type === 'risk' ? h('details', null, h('summary', { class: 'small muted' }, 'Scenārija apraksts'), h('div', { class: 'context' }, q.context.map((p) => h('p', null, p)))) : null,
        q.type === 'essay' ? rubricBox(q) : null,
        compareTable(rows, true),
        it.pairExplain ? h('p', { class: 'small', style: 'margin-top:.5rem' }, it.pairExplain) : null,
        h('p', { class: 'small', style: 'margin-top:.5rem' }, h('b', null, 'Skaidrojums: '), q.explain),
        row.diag.length ? h('p', { class: 'small' }, h('span', { class: 'badge warn' }, 'Diagnostika'), ' ', [...new Set(row.diag)].map((c) => d.feedback && q.diagLabels.find((x) => x.code === c) ? q.diagLabels.find((x) => x.code === c).label : c).join('; ')) : null,
        q.type === 'incident' || q.type === 'essay' ? manualGrading(it, id) : null,
        h('details', { class: 'hist' }, h('summary', null, `Atbilžu vēsture: ${it.history.length} izmaiņas${it.updatedAt ? `, pēdējā ${fmtTime(it.updatedAt)}` : ''}${it.checked ? ' · pārbaudīta (bloķēta)' : ''}`),
          it.history.length ? h('ol', { class: 'small' }, it.history.map((ev) => h('li', null, h('span', { class: 'mono' }, fmtTime(ev.ts)), h('pre', { class: 'json' }, JSON.stringify(ev.answer, null, 1))))) : h('p', { class: 'small muted' }, 'Nav izmaiņu.')));
      return card;
    });
    put(
      h('div', { class: 'toolbar no-print' }, h('button', { class: 'sm', onclick: () => go('students') }, '← Atpakaļ uz sarakstu'), h('span', { class: 'spacer' }), h('button', { class: 'sm', onclick: () => window.print() }, 'Drukāt rezultātu lapu')),
      h('div', { class: 'kicker' }, 'KIB2 pārbaudes darbs · individuālais rezultāts'),
      h('h1', null, `${a.firstName} ${a.lastName} `, statusBadge),
      h('p', { class: 'muted small' }, `Klase ${a.classCode} · sākts ${fmtTime(a.startedAt)} · iesniegts ${fmtTime(a.submittedAt)}${a.autoSubmitted ? ' (automātiski, beidzās laiks)' : ''} · termiņš ${fmtTime(a.deadlineAt)} · atkārtoti atvērts ${a.reopenCount}× · darba ID ${a.id}`),
      h('div', { class: 'card' }, h('div', { class: 'result-hero' },
        h('div', null, h('div', { class: 'big-score' }, `${fmtPts(s.total)} / ${fmtPts(s.maxTotal)}`), h('div', { class: 'small muted' }, `automātiski ${fmtPts(s.autoTotal)} · manuāli ${fmtPts(s.manualTotal)}${s.manualPendingMax ? ` · gaida vērtējumu līdz ${fmtPts(s.manualPendingMax)}` : ''}`)),
        h('div', null, h('div', { class: 'big-grade' }, String(d.grade)), h('div', { class: 'small muted' }, s.manualPendingMax ? 'provizoriska atzīme' : 'atzīme'))),
        h('div', { style: 'margin-top:1rem' }, Object.values(s.blocks).map((b) => h('div', { class: 'hbar' }, h('span', null, `${b.n}. ${b.short}`), h('div', { class: 'bar' }, h('i', { style: `width:${b.max ? (b.earned / b.max) * 100 : 0}%` })), h('span', { class: 'v' }, `${fmtPts(b.earned)}/${fmtPts(b.max)}`)))),
        h('h3', null, 'Atgriezeniskā saite audzēknim'), d.feedback.lines.map((l) => h('p', { class: 'small' }, l)),
        d.feedback.topDiag.length ? h('ul', { class: 'small' }, d.feedback.topDiag.map((x) => h('li', null, h('b', null, x.label), ' — ', x.tip))) : null),
      h('div', { class: 'card no-print' }, h('h3', null, 'Darbības'),
        h('div', { class: 'toolbar', style: 'margin:0' },
          a.status === 'in_progress' ? h('button', { class: 'danger', onclick: () => act('lock', {}, 'Aizslēgt šo darbu? Audzēknis nevarēs mainīt atbildes.') }, 'Aizslēgt darbu') : null,
          a.status === 'in_progress' ? h('button', { onclick: () => act('submit', {}, 'Iesniegt darbu audzēkņa vietā?') }, 'Iesniegt audzēkņa vietā') : null,
          a.status !== 'in_progress' ? h('span', { style: 'display:flex;gap:.4rem;align-items:center' }, h('button', { class: 'primary', onclick: () => act('reopen', { minutes: Number(reopenMin.value) }, 'Atkārtoti atvērt darbu? Tas tiks reģistrēts auditā.') }, 'Atkārtoti atvērt uz'), reopenMin, 'min') : null,
          h('button', { onclick: () => act('reset-code', {}, 'Ģenerēt jaunu atjaunošanas kodu? Vecais kods un aktīvās sesijas vairs nedarbosies.') }, 'Jauns atjaunošanas kods'),
          h('button', { class: 'danger', onclick: () => act('delete', { confirm: true }, 'NEATGRIEZENISKI dzēst šo darbu un visas atbildes?') }, 'Dzēst darbu'))),
      h('h2', null, 'Atbildes'), items,
      d.audit.length ? h('div', { class: 'card' }, h('h3', null, 'Audita žurnāls šim darbam'), h('div', { class: 'table-wrap' }, h('table', null, h('tbody', null, d.audit.map((x) => h('tr', null, h('td', { class: 'small mono' }, fmtTime(x.ts)), h('td', null, x.actor), h('td', null, x.action), h('td', { class: 'small' }, x.details))))))) : null);
  }

  function rubricBox(q) {
    return h('div', { class: 'notice' }, h('b', null, 'Vērtēšanas kritēriji'), h('ul', { style: 'margin:.3rem 0 0' }, (q.rubric || []).map((r) => h('li', null, r))));
  }
  function manualGrading(it, id) {
    const parts = Object.entries(it.row.parts).filter(([, p]) => p.kind === 'manual');
    const a = it.answer || {};
    return h('div', null, parts.map(([name, p]) => {
      const ptsIn = h('input', { type: 'number', step: '0.25', min: '0', max: String(p.max / 100), value: p.graded ? String(p.earned / 100) : '', 'aria-label': 'Punkti' });
      const comment = h('input', { type: 'text', value: p.comment || '', maxlength: '2000', placeholder: 'Komentārs audzēknim (neobligāts)', 'aria-label': 'Komentārs' });
      const btn = h('button', { class: 'primary sm' }, 'Saglabāt');
      btn.addEventListener('click', async () => {
        try { await api('POST', `/api/admin/attempt/${id}/grade`, { qid: it.q.id, part: name, points: ptsIn.value === '' ? null : Number(ptsIn.value.replace(',', '.')), comment: comment.value }); toast('Vērtējums saglabāts'); go('attempt', id); }
        catch (e) { alert(e.message); }
      });
      return h('div', { class: `manual-box${p.graded ? ' done' : ''}` },
        h('b', null, `${PART_LABELS[name]} — manuāls vērtējums (maks. ${fmtPts(p.max)} p.) `), p.graded ? h('span', { class: 'badge ok' }, 'novērtēts') : h('span', { class: 'badge warn' }, 'gaida'),
        h('div', { class: 'ans' }, a[name] && a[name].trim() ? a[name] : '(nav atbildes)'),
        h('div', { class: 'manual-grid' }, h('label', { class: 'field', style: 'margin:0' }, h('span', null, 'Punkti'), ptsIn), h('label', { class: 'field', style: 'margin:0' }, h('span', null, 'Komentārs'), comment), btn));
    }));
  }

  // ------------------------------------------------------------ iestatījumi
  async function viewSettings() {
    const d = await api('GET', '/api/admin/config');
    const c = d.config;
    const toLocal = (t) => { if (!t) return ''; const x = new Date(t); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 16); };
    const inp = (name, val, attrs = {}) => h('input', { name, value: val === null || val === undefined ? '' : String(val), ...attrs });
    const sel = (name, val, opts) => h('select', { name }, opts.map(([v, t]) => h('option', { value: v, selected: val === v }, t)));
    const fld = (label, el, hint) => h('label', { class: 'field' }, h('span', null, label), el, hint ? h('span', { class: 'small muted', style: 'display:block;margin-top:.25rem' }, hint) : null);
    const chk = (name, val, label) => h('label', { class: 'opt' }, h('input', { type: 'checkbox', name, checked: !!val }), h('span', null, label));
    const scaleBody = h('tbody');
    const addScaleRow = (min, grade) => {
      const tr = h('tr', null, h('td', null, h('input', { type: 'number', step: '0.5', min: '0', max: '100', value: String(min), 'aria-label': 'No punktiem' })), h('td', null, h('input', { type: 'number', min: '0', max: '10', value: String(grade), 'aria-label': 'Atzīme' })), h('td', null, h('button', { type: 'button', class: 'sm ghost', onclick: () => tr.remove() }, 'Dzēst')));
      scaleBody.append(tr);
    };
    c.gradeScale.forEach((x) => addScaleRow(x.min, x.grade));
    const counts = h('div', { class: 'grid cols-4' }, d.blocks.map((b) => fld(`${b.n}. ${b.short} (${b.min}–${b.max}, bankā ${b.bankSize})`, h('input', { type: 'number', name: `bc_${b.n}`, min: String(b.min), max: String(b.max), value: String(c.blockCounts[b.n]) }))));
    const err = h('div', { class: 'hidden', role: 'alert' });
    const form = h('form', null,
      h('div', { class: 'card' }, h('h2', null, 'Piekļuve un laiks'),
        h('div', { class: 'grid cols-2' },
          fld('Klases kods', inp('classCode', c.classCode, { type: 'text', maxlength: '20' })),
          fld('Papildu piekļuves kods (neobligāts)', inp('accessCode', c.accessCode, { type: 'text', maxlength: '40' }), 'Ja aizpildīts, audzēkņiem to jāievada, sākot darbu.'),
          fld('Darba ilgums, min (0 = bez limita)', inp('durationMin', c.durationMin, { type: 'number', min: '0', max: '600' }), 'Attiecas uz jauniem darbiem.'),
          fld('Atkārtotas atvēršanas noklusētais laiks, min', inp('reopenMinutes', c.reopenMinutes, { type: 'number', min: '1', max: '600' })),
          fld('Darba atvēršanas laiks (neobligāts)', inp('openAt', toLocal(c.openAt), { type: 'datetime-local' })),
          fld('Darba aizvēršanas laiks (neobligāts)', inp('closeAt', toLocal(c.closeAt), { type: 'datetime-local' }), 'Pēc šī laika nepabeigtie darbi tiek iesniegti automātiski.')),
        chk('showTimer', c.showTimer, 'Rādīt audzēkņiem atlikušo laiku')),
      h('div', { class: 'card' }, h('h2', null, 'Jautājumi un atbildes'),
        h('div', { class: 'grid cols-2' },
          fld('Jautājumu atlase', sel('selection', c.selection, [['random', 'Nejauša kopa katram audzēknim'], ['fixed', 'Vienāda, iepriekš noteikta kopa visiem']])),
          fld('Jautājumu secība blokā', sel('questionOrder', c.questionOrder, [['blocks', 'Bankas secībā'], ['shuffle', 'Sajaukta']])),
          fld('Pareizo atbilžu rādīšana', sel('revealMode', c.revealMode, [['after_submit', 'Pēc iesniegšanas (noklusējums)'], ['immediate', 'Uzreiz pēc katras pārbaudes (atbilde tiek bloķēta)'], ['score_only', 'Tikai punkti, bez pareizajām atbildēm']]))),
        chk('shuffleOptions', c.shuffleOptions, 'Sajaukt atbilžu variantu secību'),
        h('h3', null, 'Jautājumu skaits katrā blokā'),
        h('p', { class: 'small muted' }, 'Bloka punkti (10/10/20/15/15/10/10/10) vienmēr paliek nemainīgi un summējas līdz 100,00. Izmaiņas attiecas tikai uz darbiem, kas tiks sākti pēc saglabāšanas.'), counts),
      h('div', { class: 'card' }, h('h2', null, 'Vērtējuma skala (10 ballu)'),
        h('p', { class: 'small muted' }, 'Atzīme = augstākā rinda, kuras robeža ≤ iegūtajiem punktiem. Noklusētā skala ir tikai piemērs — pirms lietošanas pārbaudi atbilstību iestādes vērtēšanas kārtībai.'),
        h('div', { class: 'table-wrap grade-scale' }, h('table', null, h('thead', null, h('tr', null, h('th', null, 'No punktiem'), h('th', null, 'Atzīme'), h('th', null, ''))), scaleBody)),
        h('button', { type: 'button', class: 'sm', style: 'margin-top:.5rem', onclick: () => addScaleRow(0, 1) }, '+ Pievienot rindu')),
      h('div', { class: 'card' }, h('h2', null, 'Datu glabāšana'),
        fld('Glabāšanas termiņš, dienas', inp('retentionDays', c.retentionDays, { type: 'number', min: '1', max: '3650' }), 'Izmanto sadaļā „Dati un audits”, lai dzēstu vecākus darbus.')),
      err, h('button', { class: 'primary', type: 'submit' }, 'Saglabāt iestatījumus'));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const blockCounts = {}; d.blocks.forEach((b) => { blockCounts[b.n] = Number(fd.get(`bc_${b.n}`)); });
      const gradeScale = [...scaleBody.querySelectorAll('tr')].map((tr) => { const [m, g] = tr.querySelectorAll('input'); return { min: Number(m.value), grade: Number(g.value) }; });
      const toTs = (v) => (v ? new Date(v).getTime() : null);
      const body = {
        classCode: fd.get('classCode'), accessCode: fd.get('accessCode'), durationMin: Number(fd.get('durationMin')), reopenMinutes: Number(fd.get('reopenMinutes')),
        openAt: toTs(fd.get('openAt')), closeAt: toTs(fd.get('closeAt')), showTimer: fd.get('showTimer') === 'on', selection: fd.get('selection'), questionOrder: fd.get('questionOrder'),
        revealMode: fd.get('revealMode'), shuffleOptions: fd.get('shuffleOptions') === 'on', blockCounts, gradeScale, retentionDays: Number(fd.get('retentionDays')),
      };
      try { await api('PUT', '/api/admin/config', body); toast('Iestatījumi saglabāti'); go('settings'); }
      catch (ex) { err.className = 'notice bad'; err.textContent = ex.message; }
    });
    put(h('h1', null, 'Iestatījumi'), form);
  }

  // ------------------------------------------------------------ banka
  async function viewBank() {
    const d = await api('GET', '/api/admin/bank');
    const byBlock = d.blocks.map((b) => [b, d.questions.filter((q) => q.block === b.n)]);
    put(h('h1', null, 'Jautājumu banka, atbilžu atslēga un pamatojumi'),
      h('p', { class: 'muted' }, `Bankā ir ${d.questions.length} uzdevumi. Atslēga glabājas tikai serverī un nav pieejama audzēkņu pārlūkā. Līmeņi: atpazīt → definēt → atšķirt → piemērot → pamatot.`),
      byBlock.map(([b, qs]) => h('details', { class: 'card' }, h('summary', null, h('b', null, `${b.n}. ${b.title} — ${b.points} p., ${qs.length} uzdevumi`)),
        qs.map((q) => h('div', { style: 'border-top:1px solid var(--line);padding-top:.8rem;margin-top:.8rem' },
          h('div', { class: 'kicker' }, `${q.id} · ${TYPE_LABELS[q.type]} · ${q.level}${q.core ? ' · vienmēr iekļauts' : ''}${q.w ? ` · svars ${q.w}` : ''}`),
          h('p', null, q.type === 'incident' ? h('b', null, `${q.title} (${q.setting})`) : q.type === 'risk' ? h('b', null, q.title) : q.prompt),
          q.type === 'incident' || q.type === 'risk' ? h('div', { class: 'context' }, q.context.map((p) => h('p', null, p))) : null,
          q.type === 'essay' ? rubricBox(q) : null,
          h('div', { class: 'table-wrap' }, h('table', null, h('tbody', null, describe(q.public, {}, q.key).filter((r) => r.correct !== null).map((r) => h('tr', null, h('td', null, r.label), h('td', null, r.correct)))))),
          h('p', { class: 'small', style: 'margin-top:.5rem' }, h('b', null, 'Pamatojums: '), q.explain),
          h('button', { class: 'sm', onclick: () => openQuestion(q.id) }, 'Atbilžu sadalījums'))))));
  }

  // ------------------------------------------------------------ dati un audits
  async function viewData() {
    const [cfg, au] = await Promise.all([api('GET', '/api/admin/config'), api('GET', '/api/admin/audit')]);
    const days = h('input', { type: 'number', min: '1', value: String(cfg.config.retentionDays), style: 'width:110px', 'aria-label': 'Dienas' });
    const confirmAll = h('input', { type: 'text', placeholder: 'ieraksti DZĒST', style: 'max-width:200px', 'aria-label': 'Apstiprinājums' });
    put(h('h1', null, 'Dati, privātums un audits'),
      h('div', { class: 'card' }, h('h2', null, 'Eksports'),
        h('div', { class: 'toolbar', style: 'margin:0' },
          h('a', { class: 'btn primary', href: '/api/admin/export.xlsx' }, 'Rezultāti un jautājumi (XLSX)'),
          h('a', { class: 'btn', href: '/api/admin/export.csv' }, 'Rezultāti (CSV, Excel)'),
          h('a', { class: 'btn', href: '/api/admin/export.csv?what=questions' }, 'Punkti pa jautājumiem (CSV)')),
        h('p', { class: 'small muted', style: 'margin-top:.6rem' }, 'CSV ir UTF-8 ar BOM un semikolu atdalītāju, lai Excel pareizi parādītu latviešu burtus un decimālkomatu.')),
      h('div', { class: 'card' }, h('h2', null, 'Personas datu aizsardzība'),
        h('ul', null,
          h('li', null, 'Sistēma glabā tikai: vārdu, uzvārdu, klases kodu, IP adresi darba sākumā, atbildes, to vēsturi un punktus.'),
          h('li', null, 'Atjaunošanas kodi un pedagoga parole glabājas tikai kā scrypt jaucējvērtības.'),
          h('li', null, 'Lokālajā tīklā HTTP ir pieņemams tikai skolas iekšējā tīklā; publiskai izvietošanai obligāti jāizmanto HTTPS.'),
          h('li', null, 'Pēc vērtējumu ievadīšanas e-klasē eksportē rezultātus un dzēs datus atbilstoši iestādes glabāšanas kārtībai.')),
        h('div', { class: 'toolbar' }, 'Dzēst darbus, kas sākti pirms vairāk nekā', days, 'dienām',
          h('button', { class: 'danger', onclick: async () => { if (!confirm(`Dzēst darbus, kas vecāki par ${days.value} dienām?`)) return; try { const r = await api('POST', '/api/admin/purge', { mode: 'older', days: Number(days.value) }); toast(`Dzēsti ${r.deleted} darbi`); go('data'); } catch (e) { alert(e.message); } } }, 'Dzēst vecos')),
        h('div', { class: 'toolbar' }, 'Dzēst VISUS audzēkņu darbus:', confirmAll,
          h('button', { class: 'danger', onclick: async () => { if (!confirm('Neatgriezeniski dzēst visus darbus?')) return; try { const r = await api('POST', '/api/admin/purge', { mode: 'all', confirm: confirmAll.value.trim() }); toast(`Dzēsti ${r.deleted} darbi`); go('data'); } catch (e) { alert(e.message); } } }, 'Dzēst visu'))),
      h('div', { class: 'card' }, h('h2', null, 'Audita žurnāls (pēdējie 500 ieraksti)'),
        au.rows.length ? h('div', { class: 'table-wrap' }, h('table', null, h('thead', null, h('tr', null, h('th', null, 'Laiks'), h('th', null, 'Kas'), h('th', null, 'Darbība'), h('th', null, 'Darbs'), h('th', null, 'Detaļas'))),
          h('tbody', null, au.rows.map((x) => h('tr', null, h('td', { class: 'small mono' }, fmtTime(x.ts)), h('td', null, x.actor), h('td', null, x.action), h('td', { class: 'small' }, x.first_name ? `${x.first_name} ${x.last_name}` : (x.attempt_id ? x.attempt_id.slice(0, 8) : '—')), h('td', { class: 'small' }, x.details)))))) : h('p', { class: 'muted' }, 'Ierakstu nav.')));
  }

  boot();
})();
