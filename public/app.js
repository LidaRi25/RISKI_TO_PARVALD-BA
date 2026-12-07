/* KIB2 audzēkņa saskarne. Atbilžu atslēgas šeit NAV — vērtēšana notiek tikai serverī. */
(function () {
  'use strict';
  const { h, fmtPts, fmtPct, fmtClock, describe, compareTable, api } = window.KIB;
  const app = document.getElementById('app');

  const S = {
    info: null, st: null, view: 'home', idx: 0, offset: 0, result: null,
    timers: new Map(), inflight: 0, saveErr: null, lastSaved: null, pendingKey: null,
    navOpen: false, poll: null, tick: null,
  };

  // ------------------------------------------------------------ boot
  async function boot() {
    try { S.info = await api('GET', '/api/public/info'); } catch (e) { return fatal(e.message); }
    try { await loadState(); showApp(); } catch (e) {
      if (e.status === 401) return showLogin();
      fatal(e.message);
    }
  }
  function fatal(msg) {
    app.replaceChildren(h('div', { class: 'login-wrap' }, h('div', { class: 'login-card' },
      h('div', { class: 'notice bad' }, msg), h('button', { class: 'primary', onclick: () => location.reload() }, 'Mēģināt vēlreiz'))));
  }
  async function loadState() {
    S.st = await api('GET', '/api/student/state');
    S.offset = S.st.serverNow - Date.now();
    S.pendingKey = `kib2_pending_${S.st.attempt.id}`;
    restorePending();
    if (S.idx === 0 && S.st.attempt.currentIndex) S.idx = Math.min(S.st.attempt.currentIndex, S.st.questions.length - 1);
  }

  // ------------------------------------------------------------ login
  function brand(sub) {
    return h('div', { class: 'brand' }, h('div', { class: 'brand-mark', 'aria-hidden': 'true' }, 'KIB2'),
      h('div', null, h('b', null, 'KIB2'), h('small', null, sub || 'Riski un to pārvaldība')));
  }
  function showLogin(tab = 'start', msg) {
    stopTimers();
    const info = S.info || {};
    const card = h('div', { class: 'login-card' });
    const tabs = h('div', { class: 'tabs', role: 'tablist' },
      h('button', { role: 'tab', 'aria-selected': String(tab === 'start'), onclick: () => showLogin('start') }, 'Sākt jaunu darbu'),
      h('button', { role: 'tab', 'aria-selected': String(tab === 'resume'), onclick: () => showLogin('resume') }, 'Turpināt darbu'));
    const errBox = h('div', { class: msg ? 'notice bad' : 'hidden', role: 'alert' }, msg || '');
    const showErr = (m) => { errBox.textContent = m; errBox.className = 'notice bad'; };
    const field = (label, name, attrs = {}) => h('label', { class: 'field' }, h('span', null, label), h('input', { type: 'text', name, required: true, autocomplete: 'off', ...attrs }));

    card.append(brand('Valmieras tehnikums · Kiberdrošības tehniķis'));
    if (!info.open && tab === 'start') card.append(h('div', { class: 'notice warn' }, info.reason || 'Pārbaudes darbs pašlaik nav atvērts.', info.opensAt ? ` Atvēršana: ${new Date(info.opensAt).toLocaleString('lv-LV')}.` : ''));
    card.append(tabs, errBox);

    if (tab === 'start') {
      const form = h('form', { novalidate: true },
        field('Vārds', 'firstName', { autocomplete: 'given-name', maxlength: 60 }),
        field('Uzvārds', 'lastName', { autocomplete: 'family-name', maxlength: 60 }),
        field('Klases kods', 'classCode', { placeholder: 'piem., KIB2', maxlength: 20, autocapitalize: 'characters' }),
        info.accessCodeRequired ? field('Piekļuves kods (to pateiks pedagogs)', 'accessCode', { maxlength: 40 }) : null,
        h('p', { class: 'small muted' }, `Darba ilgums: ${info.durationMin ? info.durationMin + ' min' : 'bez laika ierobežojuma'}. Pēc starta saņemsi personīgu atjaunošanas kodu — ar to vari turpināt darbu citā ierīcē.`),
        h('button', { class: 'primary', type: 'submit', style: 'width:100%' }, 'Sākt pārbaudes darbu'));
      form.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const fd = Object.fromEntries(new FormData(form));
        await doStart(fd, false, showErr, form);
      });
      card.append(form);
    } else {
      const form = h('form', { novalidate: true },
        field('Vārds', 'firstName', { maxlength: 60 }), field('Uzvārds', 'lastName', { maxlength: 60 }),
        field('Klases kods', 'classCode', { maxlength: 20, autocapitalize: 'characters' }),
        field('Atjaunošanas kods', 'recoveryCode', { placeholder: 'XXXX-XXXX-XXXX', maxlength: 20, autocapitalize: 'characters', class: 'mono' }),
        h('p', { class: 'small muted' }, 'Ja kodu esi pazaudējis, vērsies pie pedagoga — viņš var izveidot jaunu kodu.'),
        h('button', { class: 'primary', type: 'submit', style: 'width:100%' }, 'Turpināt darbu'));
      form.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const btn = form.querySelector('button[type=submit]'); btn.disabled = true;
        try { await api('POST', '/api/student/resume', Object.fromEntries(new FormData(form))); await loadState(); showApp(); }
        catch (e) { showErr(e.message); btn.disabled = false; }
      });
      card.append(form);
    }
    app.replaceChildren(h('main', { class: 'login-wrap' }, card));
    const first = card.querySelector('input'); if (first) first.focus();
  }

  async function doStart(fd, confirmNew, showErr, form) {
    const btn = form.querySelector('button[type=submit]'); btn.disabled = true;
    try {
      const r = await api('POST', '/api/student/start', { ...fd, confirmNew });
      showCode(r.recoveryCode);
    } catch (e) {
      btn.disabled = false;
      if (e.status === 409 && e.data && e.data.needConfirm) {
        showErr(e.message);
        const again = h('button', { type: 'button', class: 'danger', style: 'width:100%;margin-top:.5rem' }, 'Esmu cits audzēknis — sākt jaunu, atsevišķu darbu');
        again.addEventListener('click', () => doStart(fd, true, showErr, form));
        form.append(again);
      } else showErr(e.message);
    }
  }

  function showCode(code) {
    const chk = h('input', { type: 'checkbox', id: 'saved' });
    const go = h('button', { class: 'primary', disabled: true, style: 'width:100%' }, 'Turpināt uz pārbaudes darbu');
    chk.addEventListener('change', () => { go.disabled = !chk.checked; });
    go.addEventListener('click', async () => { go.disabled = true; try { await loadState(); showApp(); } catch (e) { fatal(e.message); } });
    app.replaceChildren(h('main', { class: 'login-wrap' }, h('div', { class: 'login-card' }, brand(),
      h('h2', null, 'Tavs personīgais atjaunošanas kods'),
      h('p', null, 'Pieraksti šo kodu uz papīra. Ar to (kopā ar vārdu, uzvārdu un klases kodu) vari turpināt darbu, ja pārlūks aizveras vai pāriet uz citu ierīci. Kods tiek rādīts tikai vienu reizi un nevienam citam nav jāzina.'),
      h('div', { class: 'code-box', 'aria-label': 'Atjaunošanas kods' }, code),
      h('label', { class: 'opt', for: 'saved' }, chk, h('span', null, 'Esmu pierakstījis savu atjaunošanas kodu')),
      go)));
  }

  // ------------------------------------------------------------ pending backup (tikai rezerve; galvenā glabātuve ir serveris)
  function readPending() { try { return JSON.parse(localStorage.getItem(S.pendingKey) || '{}'); } catch { return {}; } }
  function writePending(p) { try { if (Object.keys(p).length) localStorage.setItem(S.pendingKey, JSON.stringify(p)); else localStorage.removeItem(S.pendingKey); } catch { /* nav pieejams */ } }
  function restorePending() {
    const p = readPending();
    if (!S.st.editable) { writePending({}); return; }
    for (const [qid, ans] of Object.entries(p)) {
      if (!S.st.questions.some((q) => q.id === qid)) continue;
      S.st.answers[qid] = ans;
      queueSave(qid, 50);
    }
  }

  // ------------------------------------------------------------ saving
  function queueSave(qid, delay = 450) {
    clearTimeout(S.timers.get(qid));
    const p = readPending(); p[qid] = S.st.answers[qid]; writePending(p);
    S.timers.set(qid, setTimeout(() => save(qid), delay));
    renderSaveState();
  }
  async function save(qid, attempt = 0) {
    S.timers.delete(qid);
    S.inflight++; renderSaveState();
    const answer = S.st.answers[qid];
    try {
      const r = await api('PUT', '/api/student/answer', { qid, answer });
      S.st.status[qid] = r.status; S.lastSaved = r.savedAt; S.saveErr = null;
      const p = readPending(); if (JSON.stringify(p[qid]) === JSON.stringify(answer)) { delete p[qid]; writePending(p); }
      updateStatusUI(qid);
    } catch (e) {
      if (e.status === 409 || e.status === 401) {
        S.saveErr = e.message;
        const p = readPending(); delete p[qid]; writePending(p);
        await refresh(true);
      } else if (e.status === 400) {
        S.saveErr = e.message;
      } else {
        S.saveErr = 'Nav savienojuma — atbilde saglabāta pagaidu atmiņā, mēģinu vēlreiz…';
        const wait = Math.min(15000, 1000 * 2 ** attempt);
        S.timers.set(qid, setTimeout(() => { if (S.st.answers[qid] === answer) save(qid, attempt + 1); }, wait));
      }
    } finally { S.inflight--; renderSaveState(); }
  }
  const unsaved = () => S.timers.size > 0 || S.inflight > 0 || Object.keys(readPending()).length > 0;
  window.addEventListener('beforeunload', (e) => { if (S.st && S.st.editable && unsaved()) { e.preventDefault(); e.returnValue = ''; } });

  // ------------------------------------------------------------ shell
  let els = {};
  function showApp() {
    stopTimers();
    const top = h('header', { class: 'topbar' }, h('div', { class: 'topbar-inner' },
      h('button', { class: 'menu-btn sm ghost', 'aria-label': 'Atvērt izvēlni', onclick: () => { S.navOpen = !S.navOpen; els.nav.classList.toggle('open', S.navOpen); } }, '☰'),
      brand('Riski un to pārvaldība'),
      h('span', { class: 'role-tag' }, 'Junior Risk Analyst'),
      els.prog = h('div', { class: 'top-progress' }),
      els.timer = h('div', { class: 'timer hidden', role: 'timer', 'aria-label': 'Atlikušais laiks' }),
      els.save = h('div', { class: 'save-state', role: 'status' })));
    els.nav = h('nav', { class: 'sidenav', 'aria-label': 'Darba sadaļas' });
    els.main = h('main', { class: 'content', id: 'content', tabindex: '-1' });
    app.replaceChildren(top, h('div', { class: 'layout' }, els.nav, els.main));
    if (S.st.attempt.submittedAt && S.view === 'home') S.view = 'result';
    render();
    S.tick = setInterval(tickTimer, 1000);
    S.poll = setInterval(() => refresh(false), 45000);
    tickTimer();
  }
  function stopTimers() { clearInterval(S.tick); clearInterval(S.poll); }

  async function refresh(force) {
    try {
      const prev = S.st;
      const next = await api('GET', '/api/student/state');
      S.offset = next.serverNow - Date.now();
      const changed = force || prev.attempt.status !== next.attempt.status || prev.editable !== next.editable || prev.attempt.deadlineAt !== next.attempt.deadlineAt;
      if (!changed) return;
      // saglabā lokālās vēl nenosūtītās izmaiņas
      for (const qid of S.timers.keys()) next.answers[qid] = prev.answers[qid];
      S.st = next;
      if (S.st.attempt.submittedAt) { S.view = 'result'; S.result = null; }
      render();
    } catch (e) {
      if (e.status === 401) showLogin('resume', 'Sesija beigusies. Turpini darbu ar atjaunošanas kodu.');
    }
  }

  function setView(view, idx) {
    S.view = view;
    if (idx !== undefined) {
      S.idx = idx;
      if (S.st.editable) api('POST', '/api/student/position', { index: idx }).catch(() => {});
    }
    S.navOpen = false; els.nav.classList.remove('open');
    render();
    els.main.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }

  function render() { renderTop(); renderNav(); renderMain(); renderSaveState(); }

  function counts() {
    const qs = S.st.questions;
    const done = qs.filter((q) => S.st.status[q.id] === 'complete').length;
    const partial = qs.filter((q) => S.st.status[q.id] === 'partial').length;
    return { total: qs.length, done, partial, empty: qs.length - done - partial };
  }
  function renderTop() {
    const c = counts();
    els.prog.replaceChildren(h('div', { class: 'bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(c.total), 'aria-valuenow': String(c.done), 'aria-label': 'Progress' }, h('i', { style: `width:${(c.done / c.total) * 100}%` })),
      h('div', { class: 'lbl' }, `${c.done}/${c.total} atbildēti`));
  }
  function renderSaveState() {
    if (!els.save) return;
    let cls = 'save-state'; let t;
    if (!S.st.editable) t = S.st.attempt.submittedAt ? 'Iesniegts' : 'Aizslēgts';
    else if (S.saveErr) { cls += ' error'; t = 'Kļūda saglabājot'; }
    else if (S.timers.size || S.inflight) { cls += ' saving'; t = 'Saglabā…'; }
    else t = S.lastSaved ? `Saglabāts ${fmtClock(S.lastSaved)}` : 'Saglabāts serverī';
    els.save.className = cls;
    els.save.title = S.saveErr || t;
    els.save.replaceChildren(h('span', { class: 'txt' }, t));
  }
  function tickTimer() {
    if (!els.timer) return;
    const d = S.st.attempt.deadlineAt;
    if (!d || !S.st.config.showTimer || !S.st.editable) { els.timer.classList.add('hidden'); if (d && S.st.editable && Date.now() + S.offset > d) refresh(true); return; }
    const left = d - (Date.now() + S.offset);
    els.timer.classList.remove('hidden');
    if (left <= 0) { els.timer.textContent = '00:00'; refresh(true); return; }
    const m = Math.floor(left / 60000); const s = Math.floor((left % 60000) / 1000);
    els.timer.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    els.timer.className = 'timer' + (left < 120000 ? ' crit' : left < 600000 ? ' low' : '');
  }

  function blockStats(n) {
    const qs = S.st.questions.filter((q) => q.block === n);
    const done = qs.filter((q) => S.st.status[q.id] === 'complete').length;
    const pts = qs.reduce((s, q) => s + q.pts, 0);
    return { qs, done, total: qs.length, pts };
  }
  function renderNav() {
    const cur = S.view === 'q' ? S.st.questions[S.idx] : null;
    const item = (label, view, extra, current) => h('button', { class: 'nav-item', 'aria-current': String(!!current), onclick: () => setView(view) }, h('div', { class: 'row' }, h('span', null, label), extra ? h('span', { class: 'meta' }, extra) : null));
    const c = counts();
    const list = [
      h('h4', null, 'Darbs'),
      item('Mans darbs', 'home', null, S.view === 'home'),
      h('h4', null, 'Uzdevumu bloki'),
      ...S.st.blocks.map((b) => {
        const st = blockStats(b.n);
        const first = S.st.questions.findIndex((q) => q.block === b.n);
        return h('button', { class: 'nav-item' + (st.done === st.total ? ' done' : ''), 'aria-current': String(!!(cur && cur.block === b.n)), onclick: () => setView('q', first) },
          h('div', { class: 'row' }, h('span', null, h('span', { class: 'num' }, `${b.n}.`), b.short), h('span', { class: 'meta' }, `${st.done}/${st.total} · ${b.points} p.`)),
          h('div', { class: 'bar' }, h('i', { style: `width:${(st.done / st.total) * 100}%` })));
      }),
      h('h4', null, 'Pabeigšana'),
      item('Melnraksts', 'draft', c.total - c.done ? `${c.total - c.done} nepabeigti` : 'viss aizpildīts', S.view === 'draft'),
      S.st.attempt.submittedAt ? null : item('Iesniegšana', 'submit', null, S.view === 'submit'),
      item('Mans rezultāts', 'result', S.st.attempt.submittedAt ? null : 'pēc iesniegšanas', S.view === 'result'),
      h('h4', null, 'Konts'),
      h('div', { class: 'small muted', style: 'padding:0 .6rem' }, `${S.st.attempt.firstName} ${S.st.attempt.lastName} · ${S.st.attempt.classCode}`),
      h('button', { class: 'nav-item small', onclick: logout }, 'Iziet (darbs paliek saglabāts)'),
    ];
    els.nav.replaceChildren(...list.filter(Boolean));
  }
  async function logout() {
    if (unsaved() && !confirm('Dažas izmaiņas vēl nav saglabātas. Iziet tik un tā?')) return;
    await api('POST', '/api/student/logout').catch(() => {});
    S.st = null; showLogin('resume', null);
  }

  function renderMain() {
    const v = S.view;
    const banner = S.st.lockReason ? h('div', { class: 'notice warn' }, S.st.lockReason) : null;
    let body;
    if (v === 'home') body = viewHome();
    else if (v === 'q') body = viewQuestion();
    else if (v === 'draft') body = viewDraft();
    else if (v === 'submit') body = viewSubmit();
    else body = viewResult();
    els.main.replaceChildren(...[banner, body].flat(Infinity).filter(Boolean));
  }

  // ------------------------------------------------------------ views
  function viewHome() {
    const c = counts(); const a = S.st.attempt;
    const nextIdx = Math.max(0, S.st.questions.findIndex((q) => S.st.status[q.id] !== 'complete'));
    return [
      h('div', { class: 'kicker' }, 'Mans darbs'),
      h('h1', null, `Sveiks, ${a.firstName}!`),
      h('p', { class: 'muted' }, 'Tu esi jaunākais riska analītiķis (Junior Risk Analyst). Tev jāatšķir jēdzieni, jāpiemēro ISO/IEC 27001, NIST CSF 2.0 un OWASP Top 10:2025 reālās situācijās un jānovērtē riski 3×3 matricā. Pamato savas izvēles ar faktiem no situācijas.'),
      h('div', { class: 'grid cols-4' },
        h('div', { class: 'stat' }, h('b', null, `${c.done}/${c.total}`), h('span', null, 'atbildēti uzdevumi')),
        h('div', { class: 'stat' }, h('b', null, String(c.partial)), h('span', null, 'daļēji aizpildīti')),
        h('div', { class: 'stat' }, h('b', null, '100'), h('span', null, 'punkti kopā')),
        h('div', { class: 'stat' }, h('b', null, a.deadlineAt ? new Date(a.deadlineAt).toLocaleTimeString('lv-LV', { hour: '2-digit', minute: '2-digit' }) : '—'), h('span', null, 'darba beigu laiks'))),
      h('div', { style: 'margin:1rem 0' }, S.st.attempt.submittedAt
        ? h('button', { class: 'primary', onclick: () => setView('result') }, 'Skatīt rezultātu')
        : h('button', { class: 'primary', onclick: () => setView('q', nextIdx) }, c.done ? 'Turpināt darbu' : 'Sākt ar 1. uzdevumu')),
      h('h2', null, 'Kompetenču bloki'),
      h('div', { class: 'grid cols-2' }, S.st.blocks.map((b) => {
        const st = blockStats(b.n);
        return h('button', { class: 'block-card', onclick: () => setView('q', S.st.questions.findIndex((q) => q.block === b.n)) },
          h('span', { class: 'kicker' }, `${b.n}. bloks · ${b.points} punkti`), h('span', { class: 't' }, b.title),
          h('div', { class: 'bar' }, h('i', { style: `width:${(st.done / st.total) * 100}%` })),
          h('span', { class: 'small muted' }, `${st.done} no ${st.total} uzdevumiem atbildēti`));
      })),
      h('div', { class: 'card', style: 'margin-top:1rem' },
        h('h3', null, 'Kā notiek darbs'),
        h('ul', null,
          h('li', null, 'Katra atbilde tiek saglabāta serverī uzreiz pēc izmaiņas (augšā redzams „Saglabāts”).'),
          h('li', null, 'Vari brīvi pārvietoties starp uzdevumiem un mainīt atbildes līdz iesniegšanai.'),
          h('li', null, 'Ja pārlūks aizveras, atver lapu vēlreiz — darbs turpināsies tajā pašā vietā. Citā ierīcē izmanto atjaunošanas kodu.'),
          h('li', null, 'Visus uzdevumus var izpildīt ar peli, tastatūru vai skārienekrānu; vilkšana nav obligāta.'),
          h('li', null, S.st.config.revealMode === 'immediate' ? 'Pedagogs ir atļāvis pārbaudīt atbildi uzreiz — pēc pārbaudes atbilde tiek bloķēta.' : 'Pareizās atbildes un skaidrojumi būs redzami pēc iesniegšanas.'),
          h('li', null, 'Skaidrojumu (teksta) atbildes vērtē pedagogs, tāpēc rezultāts līdz tam var būt provizorisks.'))),
    ];
  }

  function viewQuestion() {
    const q = S.st.questions[S.idx];
    const blk = S.st.blocks.find((b) => b.n === q.block);
    const blockQs = S.st.questions.map((x, i) => [x, i]).filter(([x]) => x.block === q.block);
    const checked = S.st.checked[q.id];
    const ro = !S.st.editable || !!checked;
    const local = blockQs.findIndex(([, i]) => i === S.idx) + 1;
    const dots = h('div', { class: 'q-dots', role: 'navigation', 'aria-label': 'Bloka uzdevumi' }, blockQs.map(([x, i], k) => h('button', {
      class: `${S.st.status[x.id] || 'empty'}${i === S.idx ? ' cur' : ''}`, title: `${k + 1}. uzdevums — ${statusText(S.st.status[x.id])}`, 'aria-label': `${k + 1}. uzdevums, ${statusText(S.st.status[x.id])}`, onclick: () => setView('q', i),
    }, String(k + 1))));
    const holder = h('div');
    const draw = () => {
      const node = renderQuestion(q, S.st.answers[q.id], ro, (ans) => { S.st.answers[q.id] = ans; queueSave(q.id); if (q.type === 'group' || q.type === 'mfa_config' || q.type === 'risk') redraw(); });
      holder.replaceChildren(node);
    };
    const redraw = () => {
      const focusId = document.activeElement && document.activeElement.id;
      draw();
      if (focusId) { const el = document.getElementById(focusId); if (el) el.focus(); }
    };
    draw();
    const checkArea = h('div');
    if (S.st.config.revealMode === 'immediate' && q.type !== 'incident' && q.type !== 'essay') {
      if (checked) checkArea.append(feedbackBox(q, S.st.answers[q.id], checked));
      else if (S.st.editable) {
        const b = h('button', { class: 'sm' }, 'Pārbaudīt atbildi (pēc tam to vairs nevarēs mainīt)');
        b.addEventListener('click', async () => {
          if (S.st.status[q.id] !== 'complete') { alert('Vispirms pilnībā atbildi uz jautājumu.'); return; }
          if (!confirm('Pēc pārbaudes šo atbildi vairs nevarēs mainīt. Turpināt?')) return;
          b.disabled = true;
          try { await flush(q.id); const r = await api('POST', '/api/student/check', { qid: q.id }); S.st.checked[q.id] = r.feedback; render(); }
          catch (e) { alert(e.message); b.disabled = false; }
        });
        checkArea.append(b);
      }
    }
    const isLast = S.idx === S.st.questions.length - 1;
    return [
      h('div', { class: 'kicker' }, `${blk.n}. bloks · ${blk.title}`),
      dots,
      h('article', { class: 'card', 'aria-labelledby': `qt-${q.id}` },
        h('div', { class: 'q-head' },
          h('h2', { id: `qt-${q.id}`, style: 'margin:0;font-size:1rem' }, `Uzdevums ${local} no ${blockQs.length}`, h('span', { class: 'muted small' }, `  ·  kopā ${S.idx + 1}/${S.st.questions.length}`)),
          h('span', { class: 'pts' }, `${fmtPts(q.pts)} p.`)),
        holder, checkArea),
      h('div', { class: 'q-nav' },
        h('button', { disabled: S.idx === 0, onclick: () => setView('q', S.idx - 1) }, '← Iepriekšējais'),
        isLast ? h('button', { class: 'primary', onclick: () => setView(S.st.attempt.submittedAt ? 'result' : 'submit') }, S.st.attempt.submittedAt ? 'Uz rezultātu' : 'Uz iesniegšanu →')
          : h('button', { class: 'primary', onclick: () => setView('q', S.idx + 1) }, 'Nākamais →')),
    ];
  }
  const statusText = (s) => (s === 'complete' ? 'atbildēts' : s === 'partial' ? 'daļēji' : 'nav atbildēts');

  async function flush(qid) {
    if (S.timers.has(qid)) { clearTimeout(S.timers.get(qid)); await save(qid); }
    while (S.inflight) await new Promise((r) => setTimeout(r, 100));
  }
  async function flushAll() {
    for (const qid of [...S.timers.keys()]) { clearTimeout(S.timers.get(qid)); await save(qid); }
    while (S.inflight) await new Promise((r) => setTimeout(r, 100));
  }

  function viewDraft() {
    const items = S.st.blocks.map((b) => {
      const rows = S.st.questions.map((q, i) => [q, i]).filter(([q]) => q.block === b.n && S.st.status[q.id] !== 'complete');
      if (!rows.length) return null;
      return h('div', { class: 'card tight' }, h('h3', null, `${b.n}. ${b.title}`),
        h('ul', { style: 'margin:0;padding-left:1.1rem' }, rows.map(([q, i]) => h('li', null,
          h('a', { href: '#', onclick: (e) => { e.preventDefault(); setView('q', i); } }, shortPrompt(q)), ' ',
          h('span', { class: `badge ${S.st.status[q.id] === 'partial' ? 'warn' : 'bad'}` }, statusText(S.st.status[q.id]))))));
    }).filter(Boolean);
    return [h('div', { class: 'kicker' }, 'Melnraksts'), h('h1', null, 'Nepabeigtie uzdevumi'),
      items.length ? items : h('div', { class: 'notice ok' }, 'Visi uzdevumi ir pilnībā aizpildīti. Vari doties uz iesniegšanu.'),
      S.st.attempt.submittedAt ? null : h('button', { class: 'primary', onclick: () => setView('submit') }, 'Uz iesniegšanu')];
  }
  const shortPrompt = (q) => { const t = q.type === 'incident' ? `Incidenta analīze: ${q.title}` : q.type === 'risk' ? `Riska vērtēšana: ${q.title}` : q.prompt; return t.length > 110 ? t.slice(0, 107) + '…' : t; };

  function viewSubmit() {
    const c = counts();
    const inc = S.st.questions.find((q) => q.type === 'incident');
    const ia = inc && S.st.answers[inc.id];
    const missing = [];
    if (inc) {
      if (!ia || !(ia.what || '').trim()) missing.push('„Kas notika?”');
      if (!ia || !(ia.dataJust || '').trim()) missing.push('datu veida pamatojums');
      if (!ia || !(ia.checksText || '').trim()) missing.push('„Ko vēl nepieciešams pārbaudīt?”');
    }
    const err = h('div', { class: 'hidden', role: 'alert' });
    const chk = h('input', { type: 'checkbox', id: 'confirm-sub' });
    const btn = h('button', { class: 'primary', disabled: true }, 'Iesniegt darbu');
    chk.addEventListener('change', () => { btn.disabled = !chk.checked || missing.length > 0 || !S.st.editable; });
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        await flushAll();
        await api('POST', '/api/student/submit', { confirm: true });
        writePending({});
        await refresh(true);
        S.view = 'result'; render();
      } catch (e) { err.className = 'notice bad'; err.textContent = e.message; btn.disabled = false; }
    });
    return [
      h('div', { class: 'kicker' }, 'Iesniegšana'), h('h1', null, 'Pārbaudi un iesniedz darbu'),
      h('div', { class: 'grid cols-4' },
        h('div', { class: 'stat' }, h('b', null, String(c.done)), h('span', null, 'pilnībā atbildēti')),
        h('div', { class: 'stat' }, h('b', null, String(c.partial)), h('span', null, 'daļēji')),
        h('div', { class: 'stat' }, h('b', null, String(c.empty)), h('span', null, 'nav atbildēti'))),
      c.done < c.total ? h('div', { class: 'notice warn', style: 'margin-top:1rem' }, `Tev ir ${c.total - c.done} nepabeigti uzdevumi. Tos var iesniegt, bet par tiem netiks piešķirti (pilni) punkti. `, h('a', { href: '#', onclick: (e) => { e.preventDefault(); setView('draft'); } }, 'Skatīt melnrakstu')) : null,
      missing.length ? h('div', { class: 'notice bad', style: 'margin-top:1rem' }, 'Obligāti jāaizpilda noslēguma incidenta lauki: ', missing.join(', '), '. ',
        h('a', { href: '#', onclick: (e) => { e.preventDefault(); setView('q', S.st.questions.indexOf(inc)); } }, 'Atvērt incidenta analīzi')) : null,
      h('div', { class: 'card', style: 'margin-top:1rem' },
        h('p', null, 'Pēc iesniegšanas atbildes tiks bloķētas. Tās atkārtoti atvērt var tikai pedagogs.'),
        h('label', { class: 'opt', for: 'confirm-sub' }, chk, h('span', null, 'Apstiprinu, ka vēlos iesniegt savu darbu.')),
        err, btn),
    ];
  }

  function viewResult() {
    if (!S.st.attempt.submittedAt) return [h('div', { class: 'kicker' }, 'Mans rezultāts'), h('h1', null, 'Rezultāts vēl nav pieejams'), h('p', { class: 'muted' }, 'Rezultāts un atgriezeniskā saite būs redzama pēc darba iesniegšanas.')];
    const wrap = h('div', null, h('p', { class: 'muted' }, 'Ielādē rezultātu…'));
    const load = async () => {
      try {
        const r = S.result || (S.result = await api('GET', '/api/student/result'));
        wrap.replaceChildren(...resultBody(r).flat(Infinity).filter(Boolean));
      } catch (e) { wrap.replaceChildren(h('div', { class: 'notice bad' }, e.message)); }
    };
    load();
    return [h('div', { class: 'kicker' }, 'Mans rezultāts'), wrap];
  }

  function resultBody(r) {
    const a = S.st.attempt;
    const nodes = [
      h('h1', null, 'KIB2 pārbaudes darbs pabeigts'),
      h('p', { class: 'muted' }, `${a.firstName} ${a.lastName} · ${a.classCode} · iesniegts ${new Date(r.submittedAt).toLocaleString('lv-LV')}${r.autoSubmitted ? ' (automātiski, beidzoties laikam)' : ''}`),
      h('div', { class: 'card' }, h('div', { class: 'result-hero' },
        h('div', null, h('div', { class: 'big-score' }, `${fmtPts(r.total)} / ${fmtPts(r.maxTotal)}`), h('div', { class: 'small muted' }, 'punkti')),
        h('div', null, h('div', { class: 'big-grade' }, String(r.grade)), h('div', { class: 'small muted' }, r.provisional ? 'provizoriska atzīme' : 'atzīme')),
        h('div', { style: 'flex:1;min-width:220px' }, r.provisional
          ? h('div', { class: 'notice warn', style: 'margin:0' }, `Skaidrojumu teksta atbildes (līdz ${fmtPts(r.manualPendingMax)} p.) vēl vērtē pedagogs. Galīgais rezultāts var palielināties.`)
          : h('div', { class: 'notice ok', style: 'margin:0' }, 'Visas daļas ir novērtētas.')))),
      h('div', { class: 'card' }, h('h2', null, 'Rezultāts pa tēmām'),
        r.blocks.map((b) => h('div', { class: 'hbar' }, h('span', null, `${b.n}. ${b.short}`), h('div', { class: 'bar' }, h('i', { style: `width:${b.max ? (b.earned / b.max) * 100 : 0}%` })), h('span', { class: 'v' }, `${fmtPts(b.earned)}/${fmtPts(b.max)}`)))),
      h('div', { class: 'card' }, h('h2', null, 'Atgriezeniskā saite'),
        r.feedback.lines.map((l) => h('p', null, l)),
        r.feedback.topDiag.length ? [h('h3', null, 'Ko vērts atkārtot'), h('ul', null, r.feedback.topDiag.map((d) => h('li', null, h('b', null, d.label + '. '), d.tip)))] : null),
      h('div', { class: 'no-print', style: 'margin-bottom:1rem' }, h('button', { onclick: () => window.print() }, 'Drukāt / saglabāt PDF')),
    ];
    if (r.review) {
      nodes.push(h('h2', null, 'Uzdevumu pārskats'));
      r.review.forEach((fb, i) => {
        const q = S.st.questions.find((x) => x.id === fb.qid);
        nodes.push(h('div', { class: 'card' },
          h('div', { class: 'q-head' }, h('b', null, `${i + 1}. ${shortPrompt(q)}`), h('span', { class: 'pts' }, `${fmtPts(fb.earned)} / ${fmtPts(fb.max)} p.${fb.manualPending ? ' (daļa gaida vērtējumu)' : ''}`)),
          feedbackBody(q, S.st.answers[q.id], fb)));
      });
    } else nodes.push(h('div', { class: 'notice' }, 'Pedagogs ir izvēlējies nerādīt pareizās atbildes. Par tām vari jautāt pedagogam.'));
    return nodes;
  }

  function feedbackBody(q, ans, fb) {
    return [
      compareTable(describe(q, ans, fb.key), true),
      fb.pairExplain ? h('p', { style: 'margin-top:.6rem' }, fb.pairExplain) : null,
      fb.explain ? h('p', { class: 'small', style: 'margin-top:.6rem' }, h('b', null, 'Skaidrojums: '), fb.explain) : null,
      fb.comments && Object.keys(fb.comments).length ? h('div', { class: 'notice' }, h('b', null, 'Pedagoga komentārs: '), Object.values(fb.comments).join(' · ')) : null,
    ];
  }
  function feedbackBox(q, ans, fb) {
    return h('div', { class: 'fb' }, h('h4', null, `Pārbaudīts: ${fmtPts(fb.earned)} / ${fmtPts(fb.max)} p.`), feedbackBody(q, ans, fb));
  }

  // ------------------------------------------------------------ question renderers
  const clone = (x) => JSON.parse(JSON.stringify(x || {}));
  let uid = 0;

  function choiceList(name, options, value, ro, onPick, { multi = false, style = 'opt', legend, srLegend = false } = {}) {
    const fs = h('fieldset', null, legend ? h('legend', { class: srLegend ? 'sr' : null }, legend) : null);
    const wrap = style === 'pill' ? h('div', { class: 'pills' }) : fs;
    options.forEach((o) => {
      const id = `${name}-${o.id}`.replace(/[^A-Za-z0-9_-]/g, '_');
      const checked = multi ? (value || []).includes(o.id) : value === o.id;
      const input = h('input', { type: multi ? 'checkbox' : 'radio', name, id, value: o.id, checked, disabled: ro });
      input.addEventListener('change', () => onPick(o.id, input.checked));
      if (style === 'pill') wrap.append(h('label', { class: 'pill', for: id }, input, h('span', null, o.label || o.text)));
      else wrap.append(h('label', { class: 'opt', for: id }, input, h('span', null, o.text)));
    });
    if (style === 'pill') fs.append(wrap);
    return fs;
  }
  function rowsQuestion(q, a, ro, onChange, rows, values, key = 'v', hint) {
    return [hint ? h('p', { class: 'q-hint' }, hint) : null,
      rows.map((r) => {
        const fs = choiceList(`${q.id}-${key}-${r.id}`, values, (a[key] || {})[r.id], ro, (v) => { a[key] = { ...(a[key] || {}), [r.id]: v }; onChange(clone(a)); }, { style: 'pill', legend: r.text });
        fs.className = 'row-q';
        return fs;
      })];
  }

  function renderQuestion(q, ans, ro, onChange) {
    const a = clone(ans);
    const box = h('div');
    const add = (...xs) => box.append(...xs.flat(Infinity).filter(Boolean));
    if (q.type !== 'incident' && q.type !== 'risk') add(h('p', { class: 'q-prompt' }, q.prompt));
    switch (q.type) {
      case 'single':
        add(choiceList(q.id, q.options, a.v, ro, (v) => onChange({ v }), { legend: 'Atbilžu varianti', srLegend: true }));
        break;
      case 'multi':
        add(h('p', { class: 'q-hint' }, 'Atzīmē visus pareizos variantus. Par nepareizām atzīmēm punkti tiek atņemti.'),
          choiceList(q.id, q.options, a.v || [], ro, (id, on) => { const set = new Set(a.v || []); if (on) set.add(id); else set.delete(id); a.v = [...set]; onChange({ v: a.v }); }, { multi: true, legend: 'Atbilžu varianti', srLegend: true }));
        break;
      case 'cia': {
        const cur = new Set(a.v || []);
        const none = cur.has('NONE');
        const mk = (L, title, sub) => {
          const id = `${q.id}-${L}`;
          const inp = h('input', { type: 'checkbox', id, checked: cur.has(L), disabled: ro });
          inp.addEventListener('change', () => { const s = new Set(a.v || []); s.delete('NONE'); if (inp.checked) s.add(L); else s.delete(L); a.v = [...s]; onChange({ v: a.v }); rerender(); });
          return h('label', { class: 'cia-t', for: id }, inp, h('span', null, h('b', null, L), h('small', null, title), h('br'), h('small', null, sub)));
        };
        const noneId = `${q.id}-NONE`;
        const noneInp = h('input', { type: 'checkbox', id: noneId, checked: none, disabled: ro });
        noneInp.addEventListener('change', () => { a.v = noneInp.checked ? ['NONE'] : []; onChange({ v: a.v }); rerender(); });
        const area = h('fieldset', null, h('legend', null, 'Kurus principus pārkāpj PIERĀDĪTIE fakti? Atzīmē visus atbilstošos.'),
          h('div', { class: 'cia-toggles' }, mk('C', 'Konfidencialitāte', 'Confidentiality'), mk('I', 'Integritāte', 'Integrity'), mk('A', 'Pieejamība', 'Availability')),
          h('label', { class: 'opt', for: noneId }, noneInp, h('span', null, 'Nevienu — nav pietiekamu pierādījumu ietekmei uz C, I vai A')));
        const rerender = () => { box.replaceWith(renderQuestion(q, { v: a.v }, ro, onChange)); };
        add(area);
        break;
      }
      case 'cia_matrix':
        add(rowsQuestion(q, a, ro, onChange, q.rows, q.statuses, 'v',
          'Katram principam izvēlies statusu. „Iespējama” — ir konkrēta pazīme, bet nav apstiprinājuma; „Nav pietiekamu datu” — fakti par šo principu nav zināmi; „Pārbaudīts — ietekmes nav” — aprakstā minēta pārbaude, kas ietekmi izslēdz.'));
        break;
      case 'evidence':
        add(rowsQuestion(q, a, ro, onChange, q.rows, q.levels, 'v'));
        break;
      case 'factors':
        add(rowsQuestion(q, a, ro, onChange, q.rows, q.cats, 'v', 'Katram apliecinājumam nosaki faktora kategoriju, pēc tam izlem, vai kombinācija ir MFA.'));
        {
          const fs = choiceList(`${q.id}-verdict`, [{ id: 'yes', text: 'Jā, tā ir MFA' }, { id: 'no', text: 'Nē, tā nav MFA' }], a.verdict, ro, (v) => { a.verdict = v; onChange(clone(a)); }, { style: 'pill', legend: 'Vai šī kombinācija ir daudzfaktoru autentifikācija (MFA)?' });
          fs.className = 'row-q'; add(fs);
        }
        break;
      case 'match': {
        const letters = q.options.map((o, i) => ({ id: o.id, text: o.text, label: String.fromCharCode(65 + i) }));
        add(h('ol', { class: 'defs', 'aria-label': 'Definīcijas' }, letters.map((l) => h('li', null, h('b', null, l.label), h('span', null, l.text)))));
        add(q.rows.map((r) => {
          const fs = choiceList(`${q.id}-m-${r.id}`, letters, (a.v || {})[r.id], ro, (v) => { a.v = { ...(a.v || {}), [r.id]: v }; onChange(clone(a)); }, { style: 'pill', legend: `${r.text} → definīcija:` });
          fs.className = 'row-q'; return fs;
        }));
        break;
      }
      case 'group': add(groupWidget(q, a, ro, onChange)); break;
      case 'choose_justify':
        add(
          choiceList(`${q.id}-c`, q.choices, a.choice, ro, (v) => { a.choice = v; onChange(clone(a)); }, { legend: '1. solis — izvēlies atbildi' }),
          choiceList(`${q.id}-r`, q.reasons, a.reason, ro, (v) => { a.reason = v; onChange(clone(a)); }, { legend: '2. solis — izvēlies pamatojumu' }),
          textArea(`${q.id}-t`, '3. solis (neobligāti) — savs pamatojums vai precizējums', a.text, ro, (v) => { a.text = v; onChange(clone(a)); }, 600));
        break;
      case 'control2d':
        add(h('p', { class: 'q-hint' }, 'Kontrolei ir divas neatkarīgas dimensijas — atbildi uz katru atsevišķi.'));
        [['type', 'Ieviešanas veids (kā kontrole īstenota?)', q.typeChoices], ['func', 'Funkcija (ko tā dara šajā situācijā?)', q.funcChoices]].forEach(([k, label, list]) => {
          const fs = choiceList(`${q.id}-${k}`, list, a[k], ro, (v) => { a[k] = v; onChange(clone(a)); }, { style: 'pill', legend: label });
          fs.className = 'row-q'; add(fs);
        });
        break;
      case 'mfa_config': {
        const chosen = a.v || [];
        add(h('p', { class: 'counter', 'aria-live': 'polite' }, `Izvēlēti ${chosen.length} no 2`));
        const grid = h('div', { class: 'mfa-items', role: 'group', 'aria-label': 'Apliecinājumi' });
        q.items.forEach((it) => {
          const id = `${q.id}-${it.id}`; const on = chosen.includes(it.id);
          const inp = h('input', { type: 'checkbox', id, checked: on, disabled: ro || (!on && chosen.length >= 2) });
          inp.addEventListener('change', () => { let v = chosen.filter((x) => x !== it.id); if (inp.checked) v = v.concat(it.id); onChange({ v }); });
          grid.append(h('label', { class: 'opt', for: id }, inp, h('span', null, it.text)));
        });
        add(grid);
        break;
      }
      case 'incident': add(incidentWidget(q, a, ro, onChange)); break;
      case 'risk': add(riskWidget(q, a, ro, onChange)); break;
      case 'essay':
        add(h('p', { class: 'q-hint' }, `Raksti pilnos teikumos. Šo atbildi vērtē pedagogs. Lai uzdevums skaitītos aizpildīts, vajag vismaz 40 rakstzīmes.`),
          textArea(`${q.id}-essay`, 'Tava atbilde', a.text, ro, (v) => onChange({ text: v }), q.maxLen || 2000));
        break;
      default: add(h('p', { class: 'err' }, 'Nezināms uzdevuma tips'));
    }
    return box;
  }

  function textArea(id, label, value, ro, onInput, max = 1500, required = false) {
    const ta = h('textarea', { id, maxlength: String(max), disabled: ro, rows: '3' });
    ta.value = value || '';
    const counter = h('span', { class: 'small muted' }, `${ta.value.length}/${max}`);
    ta.addEventListener('input', () => { counter.textContent = `${ta.value.length}/${max}`; onInput(ta.value); });
    return h('label', { class: 'field', for: id }, h('span', null, label, required ? h('b', { class: 'err' }, ' *') : null), ta, counter);
  }

  function groupWidget(q, a, ro, onChange) {
    const v = a.v || {};
    const wrap = h('div');
    const zones = h('div', { class: 'zones', 'aria-hidden': 'true' }, q.cats.map((c) => {
      const z = h('div', { class: 'zone', dataset: { cat: c.id } }, h('h5', null, c.text),
        q.rows.filter((r) => v[r.id] === c.id).map((r) => h('div', { class: 'chip' }, r.text)));
      if (!ro) {
        z.addEventListener('dragover', (e) => { e.preventDefault(); z.classList.add('over'); });
        z.addEventListener('dragleave', () => z.classList.remove('over'));
        z.addEventListener('drop', (e) => { e.preventDefault(); z.classList.remove('over'); const rid = e.dataTransfer.getData('text/plain'); if (q.rows.some((r) => r.id === rid)) onChange({ v: { ...v, [rid]: c.id } }); });
      }
      return z;
    }));
    const list = h('div', { class: 'cards-list' }, q.rows.map((r) => {
      const sel = h('select', { id: `${q.id}-sel-${r.id}`, disabled: ro, 'aria-label': `Grupa kartītei: ${r.text}` },
        h('option', { value: '' }, '— izvēlies grupu —'), q.cats.map((c) => h('option', { value: c.id, selected: v[r.id] === c.id }, c.text)));
      sel.addEventListener('change', () => { const n = { ...v }; if (sel.value) n[r.id] = sel.value; else delete n[r.id]; onChange({ v: n }); });
      const card = h('div', { class: 'dcard' + (v[r.id] ? ' assigned' : ''), draggable: ro ? 'false' : 'true' }, h('span', null, r.text), sel);
      card.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', r.id); });
      return card;
    }));
    const done = q.rows.filter((r) => v[r.id]).length;
    wrap.append(zones, h('p', { class: 'counter' }, `Sagrupētas ${done} no ${q.rows.length} kartītēm`), list);
    return wrap;
  }

  function riskWidget(q, a, ro, onChange) {
    const wrap = h('div');
    const set = (patch) => onChange({ ...clone(a), ...patch });
    wrap.append(
      h('h3', { class: 'risk-title' }, q.title),
      h('div', { class: 'context' }, q.context.map((p) => h('p', null, p))),
      h('p', { class: 'q-prompt' }, q.prompt),
      h('details', { class: 'risk-scale' }, h('summary', null, 'Vērtēšanas skala (atver, ja vajag)'),
        h('div', { class: 'grid cols-2' },
          h('div', null, h('b', null, 'Varbūtība'), h('ul', null, q.likScale.map((x) => h('li', null, x.text)))),
          h('div', null, h('b', null, 'Ietekme'), h('ul', null, q.impScale.map((x) => h('li', null, x.text))))),
        h('p', { class: 'small muted', style: 'margin:.3rem 0 0' }, 'Riska līmenis = varbūtība × ietekme.')));
    const grid = h('div', { class: 'risk-grid', role: 'group', 'aria-label': '3×3 riska matrica: rindas — varbūtība, kolonnas — ietekme' });
    const NAMES = ['', 'zema', 'vidēja', 'augsta'];
    grid.append(h('span', { class: 'ax-y' }, 'Varbūtība ↑'));
    for (const V of [3, 2, 1]) {
      grid.append(h('span', { class: 'lbl' }, `${V} ${NAMES[V]}`));
      for (const I of [1, 2, 3]) {
        const on = a.lik === V && a.imp === I;
        grid.append(h('button', {
          type: 'button', class: 'cell' + (on ? ' on' : ''), disabled: ro, 'aria-pressed': String(on), id: `${q.id}-c${V}${I}`,
          'aria-label': `Varbūtība ${V}, ietekme ${I}, reizinājums ${V * I}`, onclick: () => set({ lik: V, imp: I }),
        }, String(V * I)));
      }
    }
    grid.append(h('span'), h('span'), ...[1, 2, 3].map((I) => h('span', { class: 'lbl' }, `${I} ${NAMES[I]}`)));
    grid.append(h('span'), h('span'), h('span', { class: 'ax-x' }, 'Ietekme →'));
    wrap.append(grid, h('p', { class: 'counter', 'aria-live': 'polite' }, a.lik && a.imp ? `Tava izvēle: varbūtība ${a.lik}, ietekme ${a.imp}` : 'Noklikšķini uz matricas šūnas.'));
    const lv = choiceList(`${q.id}-lvl`, q.levels, a.level, ro, (v) => set({ level: v }), { style: 'pill', legend: 'Kāds ir riska līmenis?' });
    lv.className = 'row-q';
    wrap.append(lv, choiceList(`${q.id}-tr`, q.treatments, a.treat, ro, (v) => set({ treat: v }), { legend: 'Kāda ir piemērotākā riska apstrāde?' }));
    return wrap;
  }

  function incidentWidget(q, a, ro, onChange) {
    const P = q.parts;
    const set = (k, val) => { a[k] = val; onChange(clone(a)); };
    const sec = (title, ...kids) => h('section', { class: 'inc-sec' }, h('h3', null, title), ...kids);
    const ctl = a.control || {};
    const rowsFs = (rows, vals, key) => rows.map((r) => {
      const fs = choiceList(`${q.id}-${key}-${r.id}`, vals, (a[key] || {})[r.id], ro, (v) => set(key, { ...(a[key] || {}), [r.id]: v }), { style: 'pill', legend: r.text });
      fs.className = 'row-q'; return fs;
    });
    return h('div', null,
      h('div', { class: 'kicker' }, `Scenārijs · ${q.setting}`),
      h('h2', null, q.title),
      h('div', { class: 'context' }, q.context.map((p) => h('p', null, p))),
      h('p', { class: 'q-hint' }, 'Aizpildi INCIDENT ASSESSMENT veidlapu. Balsties tikai uz aprakstā dotajiem faktiem. Ar * atzīmētie teksta lauki ir obligāti; tos vērtē pedagogs.'),
      sec('1. Kas notika?', textArea(`${q.id}-what`, q.textPrompts.what, a.what, ro, (v) => set('what', v), 800, true)),
      sec('2. Datu veids un sensitivitāte',
        choiceList(`${q.id}-dt`, P.dataType.options, a.dataType, ro, (v) => set('dataType', v), { legend: P.dataType.prompt }),
        textArea(`${q.id}-dj`, q.textPrompts.dataJust, a.dataJust, ro, (v) => set('dataJust', v), 600, true)),
      sec('3. C? I? A? — katram atsevišķs statuss', h('p', { class: 'q-hint' }, 'Novērtē katru principu atsevišķi, balstoties uz faktiem.'), rowsFs(P.cia.rows, P.cia.statuses, 'cia')),
      sec('4. Autentifikācija / autorizācija', choiceList(`${q.id}-au`, P.auth.options, a.auth, ro, (v) => set('auth', v), { legend: P.auth.prompt })),
      sec('5. MFA', choiceList(`${q.id}-mfa`, P.mfa.options, a.mfa, ro, (v) => set('mfa', v), { legend: P.mfa.prompt })),
      sec('6. Kontrole',
        choiceList(`${q.id}-ctl`, P.control.options, ctl.id, ro, (v) => set('control', { ...(a.control || {}), id: v }), { legend: P.control.prompt }),
        (() => { const fs = choiceList(`${q.id}-ctlt`, P.control.typeChoices, ctl.type, ro, (v) => set('control', { ...(a.control || {}), type: v }), { style: 'pill', legend: 'Izvēlētās kontroles ieviešanas veids' }); fs.className = 'row-q'; return fs; })(),
        (() => { const fs = choiceList(`${q.id}-ctlf`, P.control.funcChoices, ctl.func, ro, (v) => set('control', { ...(a.control || {}), func: v }), { style: 'pill', legend: 'Izvēlētās kontroles funkcija' }); fs.className = 'row-q'; return fs; })()),
      sec('7. Kas ir pierādīts un ko nevar droši secināt?', rowsFs(P.evidence.rows, P.evidence.levels, 'evidence')),
      sec('8. Ko vēl nepieciešams pārbaudīt?',
        choiceList(`${q.id}-chk`, P.checks.options, a.checks || [], ro, (id, on) => { const s = new Set(a.checks || []); if (on) s.add(id); else s.delete(id); set('checks', [...s]); }, { multi: true, legend: P.checks.prompt }),
        textArea(`${q.id}-ct`, q.textPrompts.checksText, a.checksText, ro, (v) => set('checksText', v), 600, true)));
  }

  function updateStatusUI() { renderTop(); renderNav(); renderSaveState(); const dots = els.main.querySelector('.q-dots'); if (dots && S.view === 'q') {
    const q = S.st.questions[S.idx];
    const blockQs = S.st.questions.filter((x) => x.block === q.block);
    [...dots.children].forEach((b, k) => { const x = blockQs[k]; b.className = `${S.st.status[x.id] || 'empty'}${x === q ? ' cur' : ''}`; });
  } }

  // tastatūras saīsnes: Alt+← / Alt+→ pārvietojas starp uzdevumiem
  document.addEventListener('keydown', (e) => {
    if (!S.st || S.view !== 'q' || !e.altKey) return;
    if (e.key === 'ArrowRight' && S.idx < S.st.questions.length - 1) { e.preventDefault(); setView('q', S.idx + 1); }
    if (e.key === 'ArrowLeft' && S.idx > 0) { e.preventDefault(); setView('q', S.idx - 1); }
  });

  boot();
})();
