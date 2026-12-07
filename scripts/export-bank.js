'use strict';
/* Ģenerē docs/JAUTAJUMU-BANKA.md — pilna jautājumu banka ar atbilžu atslēgu un pamatojumiem (pedagogam). */
const fs = require('node:fs');
const path = require('node:path');
const B = require('../src/bank');

const T = {
  single: 'Viena pareizā atbilde', multi: 'Vairākas pareizās atbildes', cia: 'CIA klasificēšana', cia_matrix: 'CIA ietekmes statuss (katram principam)',
  match: 'Savieno pārus', group: 'Grupēšana (vilkšana vai izvēlne)', choose_justify: 'Izvēlies + pamato', control2d: 'Kontrole: ieviešanas veids + funkcija',
  factors: 'Autentifikācijas faktoru pārbaude', evidence: 'Pierādījumu stipruma vērtēšana', mfa_config: 'MFA konfigurators', incident: 'Strukturēta incidenta analīze',
  risk: 'Riska vērtēšana 3×3 matricā', essay: 'Skaidrojums (vērtē pedagogs)',
};
const txt = (list, id) => (list.find((x) => x.id === id) || {}).text || id;
const many = (list, ids) => ids.map((id) => txt(list, id)).join(' vai ');
const ciaT = (k) => (k === 'NONE' ? 'Nav pietiekamu pierādījumu' : k.split('').join(' + '));
const esc = (s) => String(s).replace(/\|/g, '\\|');

function keyLines(q) {
  const L = [];
  switch (q.type) {
    case 'single': L.push(`**Pareizi:** ${txt(q.options, q.key)}`); break;
    case 'multi': L.push('**Pareizi (jāatzīmē visi):**', ...q.key.map((k) => `- ${txt(q.options, k)}`)); break;
    case 'cia': L.push(`**Pareizi:** ${ciaT(q.key)}`); break;
    case 'cia_matrix': q.rows.forEach((r) => L.push(`- **${r.text}:** ${many(B.MATRIX_STATUSES, r.key)} — ${r.why}`)); break;
    case 'match': q.rows.forEach((r) => L.push(`- **${r.text}** → ${txt(q.options, r.key)}`)); break;
    case 'group': q.rows.forEach((r) => L.push(`- ${r.text} → **${txt(q.cats, r.key)}**`)); break;
    case 'evidence': q.rows.forEach((r) => L.push(`- ${r.text} → **${txt(q.levels, r.key)}**`)); break;
    case 'choose_justify': L.push(`**Izvēle:** ${txt(q.choices, q.key.choice)}`, `**Pamatojums:** ${txt(q.reasons, q.key.reason)}`); break;
    case 'control2d': L.push(`**Ieviešanas veids:** ${many(B.CONTROL_TYPES, q.key.type)}  `, `**Funkcija:** ${many(B.CONTROL_FUNCS, q.key.func)}`); break;
    case 'factors': q.rows.forEach((r) => L.push(`- ${r.text} → **${txt(B.FACTOR_CATS, r.key)}**`)); L.push(`- **MFA?** ${q.verdictKey === 'yes' ? 'Jā' : 'Nē'}`); break;
    case 'mfa_config':
      L.push('Apliecinājumu kategorijas:', ...q.items.map((i) => `- ${i.text} → ${txt(B.FACTOR_CATS, i.cat)}${i.strong ? ' (pikšķerēšanai noturīgs)' : ''}`)); break;
    case 'risk': {
      const k = q.key;
      L.push(`- **Varbūtība:** ${k.lik} — ${q.why.lik}`, `- **Ietekme:** ${k.imp} — ${q.why.imp}`,
        `- **Riska līmenis:** ${k.lik} × ${k.imp} = ${k.lik * k.imp} → ${txt(B.RISK_LEVELS, B.levelOf(k.lik * k.imp))}`,
        `- **Apstrāde:** ${txt(B.TREATMENTS, k.treat)} — ${q.why.treat}`);
      break;
    }
    case 'essay': L.push('**Vērtēšanas kritēriji:**', ...q.rubric.map((r) => `- ${r}`)); break;
    case 'incident': {
      const P = q.parts;
      L.push(`**Datu veids:** ${txt(P.dataType.options, P.dataType.key)}`, '', '**C / I / A:**');
      P.cia.rows.forEach((r) => L.push(`- ${r.text}: ${many(B.MATRIX_STATUSES, r.key)} — ${r.why}`));
      L.push('', `**Autentifikācija/autorizācija:** ${txt(P.auth.options, P.auth.key)}`, '', `**MFA:** ${txt(P.mfa.options, P.mfa.key)}`, '', '**Kontroles (atbilstošās un to klasifikācija):**');
      P.control.options.forEach((c) => L.push(`- ${c.text} — ${c.relevant ? `${many(B.CONTROL_TYPES, c.type)}; ${many(B.CONTROL_FUNCS, c.func)}` : '*šim incidentam nepalīdz*'}`));
      L.push('', '**Pierādīts / nav pierādīts:**');
      P.evidence.rows.forEach((r) => L.push(`- ${r.text} → ${txt(B.INCIDENT_LEVELS, r.key)}`));
      L.push('', '**Lietderīgās papildu pārbaudes:**', ...P.checks.key.map((k) => `- ${txt(P.checks.options, k)}`));
      L.push('', '*Teksta lauki („Kas notika?”, datu veida pamatojums, „Ko vēl pārbaudīt?”) — 2,5 no 10 punktiem — vērtē pedagogs manuāli.*');
      break;
    }
    default:
  }
  return L;
}

const out = [];
out.push('# KIB2 jautājumu banka, atbilžu atslēga un pamatojumi', '',
  '> Šis fails ir paredzēts **tikai pedagogam**. Tas ir ģenerēts no `src/bank.js` ar komandu `node scripts/export-bank.js`.',
  '> Audzēkņu pārlūkam atslēgas netiek sūtītas — vērtēšana notiek serverī.', '',
  `Kopā: **${B.BANK.length}** uzdevumi. Katram audzēknim tiek izvēlēta kopa (noklusējumā ${B.BLOCKS.reduce((s, b) => s + b.defaultCount, 0)} uzdevumi); punkti katrā blokā tiek sadalīti proporcionāli uzdevumu svaram, un kopsumma vienmēr ir precīzi 100,00.`, '',
  '| Bloks | Punkti | Uzdevumi bankā | Noklusējumā audzēknim |', '|---|---:|---:|---:|',
  ...B.BLOCKS.map((b) => `| ${b.n}. ${b.title} | ${b.points} | ${B.BANK.filter((q) => q.block === b.n).length} | ${b.defaultCount} |`),
  `| **Kopā** | **100** | **${B.BANK.length}** | **${B.BLOCKS.reduce((s, b) => s + b.defaultCount, 0)}** |`, '');

out.push('## Daļējā vērtēšana', '',
  '- **Viena atbilde, CIA kombinācija:** pilni punkti vai 0.',
  '- **Vairākas atbildes:** pilni punkti tikai par precīzu kopu; citādi maks. 50 % ar sodu par katru nepareizu atzīmi — „atzīmēt visu” dod ≈ 0.',
  '- **Pāri, grupēšana, CIA matrica, pierādījumi:** proporcionāli pareizajām rindām.',
  '- **Izvēlies + pamato, kontroles 2 dimensijas:** 50 % + 50 %.',
  '- **Riska vērtēšana 3×3:** 25 % varbūtība, 25 % ietekme, 25 % riska līmenis, 25 % apstrādes veids.',
  '- **Skaidrojumi (6. bloks):** vērtē pedagogs pēc kritērijiem; līdz tam rezultāts ir provizorisks.', '');

out.push('## Diagnosticētās tipiskās kļūdas', '', '| Kods | Kļūda | Skaidrojums audzēknim |', '|---|---|---|',
  ...Object.entries(B.DIAG).map(([k, d]) => `| \`${k}\` | ${esc(d.label)} | ${esc(d.tip)} |`), '');

for (const b of B.BLOCKS) {
  out.push(`## ${b.n}. ${b.title} (${b.points} punkti)`, '');
  for (const q of B.BANK.filter((x) => x.block === b.n)) {
    out.push(`### ${q.id} — ${T[q.type]} · līmenis: ${q.level}${q.core ? ' · vienmēr iekļauts' : ''}`, '');
    if (q.type === 'incident') { out.push(`**${q.title}** (${q.setting})`, '', ...q.context.map((p) => `> ${p}`), ''); }
    else if (q.type === 'risk') { out.push(`**${q.title}**`, '', ...q.context.map((p) => `> ${p}`), ''); }
    else out.push(q.prompt, '');
    out.push(...keyLines(q), '', `**Pamatojums:** ${q.explain}`, '');
  }
}

const file = path.join(__dirname, '..', 'docs', 'JAUTAJUMU-BANKA.md');
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, out.join('\n'));
console.log(`Saglabāts: ${path.relative(process.cwd(), file)} (${B.BANK.length} uzdevumi)`);
