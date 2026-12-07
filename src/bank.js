'use strict';
/*
 * KIB2 jautājumu banka ar atbilžu atslēgu un pamatojumiem.
 * Tēmas: pamatjēdzieni, ISO/IEC 27001, NIST CSF 2.0, OWASP Top 10:2025, riska vērtēšana 3×3 matricā.
 * ŠIS FAILS TIEK IELĀDĒTS TIKAI SERVERĪ. Audzēkņa pārlūkam tiek nosūtīta
 * tikai attīrīta versija (skat. grading.publicQuestion) bez atslēgām,
 * pamatojumiem un diagnostikas kodiem.
 */

const BLOCKS = [
  { n: 1, title: 'Pamatjēdzieni un riska apstrāde', short: 'Jēdzieni', points: 12, defaultCount: 6 },
  { n: 2, title: 'ISO/IEC 27001 un ISMS', short: 'ISO 27001', points: 15, defaultCount: 6 },
  { n: 3, title: 'NIST kiberdrošības ietvars (CSF 2.0)', short: 'NIST CSF', points: 15, defaultCount: 6 },
  { n: 4, title: 'OWASP Top 10:2025', short: 'OWASP', points: 18, defaultCount: 6 },
  { n: 5, title: 'Riska vērtēšana 3×3 matricā', short: 'Riski 3×3', points: 25, defaultCount: 5 },
  { n: 6, title: 'Pamatošana un skaidrošana', short: 'Pamatošana', points: 15, defaultCount: 4 },
];

// ---------- riska matrica ----------
const RISK_LEVELS = [
  { id: 'low', text: 'Zems (1–2)' },
  { id: 'med', text: 'Vidējs (3–4)' },
  { id: 'high', text: 'Augsts (6–9)' },
];
const levelOf = (score) => (score <= 2 ? 'low' : score <= 4 ? 'med' : 'high');
const TREATMENTS = [
  { id: 'mitigate', text: 'Mazināt — ieviest kontroles, kas samazina varbūtību vai ietekmi' },
  { id: 'transfer', text: 'Pārnest (dalīt) — nodot pakalpojuma sniedzējam vai apdrošināt' },
  { id: 'avoid', text: 'Izvairīties — atteikties no riskantās darbības' },
  { id: 'accept', text: 'Pieņemt — apzināti pieņemt un uzraudzīt' },
];
const LIK_SCALE = [
  { v: 1, text: '1 — zema: maz ticams, gadiem nav noticis' },
  { v: 2, text: '2 — vidēja: var notikt, reizēm ir noticis vai nav zināms' },
  { v: 3, text: '3 — augsta: notiek bieži vai draudi jau ir aktīvi' },
];
const IMP_SCALE = [
  { v: 1, text: '1 — zema: neliela neērtība, personas dati nav skarti' },
  { v: 2, text: '2 — vidēja: traucēts darbs, cieš reputācija vai zūd neliela daļa datu' },
  { v: 3, text: '3 — augsta: skarti daudzu cilvēku personas dati, nopietns kaitējums vai darbs apstājas' },
];

// ---------- KIB1 dzinēja konstantes (šajā bankā netiek izmantotas, bet kods uz tām atsaucas) ----------
const MATRIX_STATUSES = [
  { id: 'confirmed', text: 'Apstiprināta ietekme' },
  { id: 'possible', text: 'Iespējama ietekme' },
  { id: 'insufficient', text: 'Nav pietiekamu datu' },
  { id: 'none', text: 'Pārbaudīts — ietekmes nav' },
];
const FACTOR_CATS = [
  { id: 'know', text: 'Ko zini (zināšanas / knowledge)' },
  { id: 'have', text: 'Kas tev ir (valdījums / possession)' },
  { id: 'are', text: 'Kas tu esi (biometrija / inherence)' },
];
const CONTROL_TYPES = [
  { id: 'admin', text: 'Administratīva / organizatoriska' },
  { id: 'tech', text: 'Tehniska / loģiska' },
  { id: 'phys', text: 'Fiziska' },
];
const CONTROL_FUNCS = [
  { id: 'prev', text: 'Preventīva' },
  { id: 'det', text: 'Detektējoša (atklājoša)' },
  { id: 'corr', text: 'Koriģējoša' },
  { id: 'recov', text: 'Atjaunojoša' },
  { id: 'deter', text: 'Atturoša' },
  { id: 'comp', text: 'Kompensējoša' },
];
const EVIDENCE_LEVELS = [
  { id: 'strong', text: 'Spēcīgs pierādījums' },
  { id: 'hint', text: 'Norāde — jāpārbauda' },
  { id: 'no', text: 'Nepierāda apgalvojumu' },
];
const INCIDENT_LEVELS = [
  { id: 'proven', text: 'Pierādīts' },
  { id: 'unknown', text: 'Nevar droši secināt' },
  { id: 'refuted', text: 'Fakti liecina, ka nē' },
];
const INC_TEXT_PROMPTS = {};
const INC_WEIGHTS = [];

// ---------- tipiskās kļūdas (diagnostika) ----------
const DIAG = {
  THREAT_VULN: { label: 'Draudu sajauc ar ievainojamību', tip: 'Drauds ir cēlonis (uzbrucējs, ļaunatūra, ugunsgrēks); ievainojamība ir vājums, ko drauds izmanto (neatjaunināta programma, kopīga parole, atvērts ports).' },
  RISK_INCIDENT: { label: 'Risku sajauc ar incidentu', tip: 'Risks ir iespējams nākotnes notikums (varbūtība × ietekme). Incidents jau ir noticis un apdraudējis vai pārkāpis drošību.' },
  TREAT_MIX: { label: 'Sajauc riska apstrādes veidus', tip: 'Mazināt = ieviest kontroles; pārnest = nodot vai dalīt risku ar citu pusi (pakalpojuma sniedzējs, apdrošināšana); izvairīties = atteikties no darbības; pieņemt = apzināti neko nedarīt, bet uzraudzīt.' },
  ISO_NIST: { label: 'Jauc ISO/IEC 27001 ar NIST CSF', tip: 'ISO/IEC 27001 ir starptautisks standarts ar prasībām ISMS, pēc kura organizāciju var sertificēt. NIST CSF ir brīvprātīgs ietvars ar 6 funkcijām; sertifikācijas pēc tā nav.' },
  OWASP_STANDARD: { label: 'OWASP Top 10 uzskata par pārvaldības standartu vai sertifikātu', tip: 'OWASP Top 10 ir informatīvs (awareness) dokuments par biežākajiem tīmekļa lietotņu drošības riskiem izstrādātājiem. Tas nav sertificējams standarts un nav pārvaldības sistēma.' },
  ISO_THEME: { label: 'Jauc ISO/IEC 27001 A pielikuma kontroļu tēmas', tip: '2022. gada versijā ir 4 tēmas: organizatoriskās (politikas, piegādātāji, procesi), cilvēku (apmācība, līgumi ar darbiniekiem), fiziskās (telpas, iekārtas) un tehnoloģiskās (šifrēšana, ļaunatūras aizsardzība, žurnāli).' },
  PDCA_MIX: { label: 'Jauc PDCA cikla posmus', tip: 'Plan = noteikt mērķus un novērtēt riskus; Do = ieviest kontroles; Check = mērīt, uzraudzīt, iekšējais audits; Act = koriģējošās darbības un uzlabojumi.' },
  CSF_PROTECT_DETECT: { label: 'Jauc NIST funkcijas Protect un Detect', tip: 'Protect novērš vai ierobežo incidentu (MFA, apmācība, šifrēšana). Detect pamana, ka kaut kas notiek (uzraudzība, brīdinājumi, anomāliju meklēšana žurnālos).' },
  CSF_RESPOND_RECOVER: { label: 'Jauc NIST funkcijas Respond un Recover', tip: 'Respond — rīcība incidenta laikā: ierobežot, analizēt, ziņot. Recover — atjaunot darbību pēc incidenta: rezerves kopijas, sistēmu atjaunošana, saziņa par atjaunošanu.' },
  CSF_GOVERN_IDENTIFY: { label: 'Jauc NIST funkcijas Govern un Identify', tip: 'Govern — stratēģija, lomas, atbildība, politikas un piegādātāju prasības. Identify — saprast, kas mums ir un kādi ir riski: aktīvu inventarizācija un riska novērtēšana.' },
  OWASP_AUTH_ACCESS: { label: 'Jauc autentifikācijas kļūmes (A07) ar piekļuves kontroles kļūmēm (A01)', tip: 'A07: sistēma nepārbauda pietiekami, KAS tu esi (vāja parole, nav MFA, nav mēģinājumu ierobežojuma). A01: lietotājs ir pieslēdzies, bet var piekļūt tam, kas viņam NAV atļauts (cita lietotāja dati, administratora funkcijas).' },
  OWASP_MISCONF_SUPPLY: { label: 'Jauc nepareizu konfigurāciju (A02) ar piegādes ķēdes kļūmēm (A03)', tip: 'A02: paša iestatījumi ir nedroši (noklusējuma paroles, lieki pakalpojumi, kļūdu lapas ar detaļām). A03: problēma ir izmantotajās komponentēs — novecojušas vai ievainojamas bibliotēkas, inficētas atkarības, neuzticami avoti.' },
  LIK_IMP_SWAP: { label: 'Sajauc varbūtību ar ietekmi', tip: 'Varbūtība atbild uz jautājumu „cik ticami tas notiks?”, ietekme — „cik liels būs kaitējums, ja notiks?”. Vērtē tās atsevišķi.' },
  RISK_ARITH: { label: 'Riska līmenis neatbilst paša izvēlētajai varbūtībai × ietekmei', tip: 'Riska līmenis = varbūtība × ietekme. 1–2 ir zems, 3–4 vidējs, 6–9 augsts risks. Pārbaudi reizinājumu un robežas.' },
  TREAT_ACCEPT_HIGH: { label: 'Vidēju vai augstu risku pieņem bez pasākumiem', tip: 'Pieņemt bez pasākumiem parasti drīkst tikai zemus riskus, kas atbilst organizācijas riska apetītei. Vidēji un augsti riski jāmazina, jāpārnes vai no tiem jāizvairās.' },
};

// ---------- palīgfunkcijas ----------
const o = (id, text, diag) => (diag ? { id, text, diag } : { id, text });

const BANK = [];
const add = (q) => { BANK.push(q); return q; };

const OW = {
  a01: 'A01 Broken Access Control — bojāta piekļuves kontrole',
  a02: 'A02 Security Misconfiguration — nedroša konfigurācija',
  a03: 'A03 Software Supply Chain Failures — piegādes ķēdes kļūmes',
  a04: 'A04 Cryptographic Failures — kriptogrāfijas kļūmes',
  a05: 'A05 Injection — injekcija',
  a06: 'A06 Insecure Design — nedrošs dizains',
  a07: 'A07 Authentication Failures — autentifikācijas kļūmes',
  a08: 'A08 Software or Data Integrity Failures — programmatūras vai datu integritātes kļūmes',
  a09: 'A09 Security Logging & Alerting Failures — žurnalēšanas un brīdināšanas kļūmes',
  a10: 'A10 Mishandling of Exceptional Conditions — izņēmuma situāciju nepareiza apstrāde',
};
const ow = (id, diag) => o(id, OW[id], diag);

const CSF = [
  o('gv', 'Govern (GV) — pārvaldīt'),
  o('id', 'Identify (ID) — identificēt'),
  o('pr', 'Protect (PR) — aizsargāt'),
  o('de', 'Detect (DE) — atklāt'),
  o('rs', 'Respond (RS) — reaģēt'),
  o('rc', 'Recover (RC) — atjaunot'),
];
const csfOpts = (diagMap = {}) => CSF.map((x) => o(x.id, x.text, diagMap[x.id]));

// =====================================================================
// 1. BLOKS — PAMATJĒDZIENI UN RISKA APSTRĀDE
// =====================================================================
add({
  id: 'J01', block: 1, type: 'match', level: 'definēt', w: 2, core: true,
  prompt: 'Savieno katru jēdzienu ar atbilstošo definīciju. Viena definīcija ir lieka.',
  rows: [
    { id: 'r1', text: 'Aktīvs (asset)', key: 'o1' },
    { id: 'r2', text: 'Drauds (threat)', key: 'o2', diag: { o3: 'THREAT_VULN' } },
    { id: 'r3', text: 'Ievainojamība (vulnerability)', key: 'o3', diag: { o2: 'THREAT_VULN' } },
    { id: 'r4', text: 'Risks (risk)', key: 'o4', diag: { o6: 'RISK_INCIDENT' } },
    { id: 'r5', text: 'Kontrole (control)', key: 'o5' },
    { id: 'r6', text: 'Incidents (incident)', key: 'o6', diag: { o4: 'RISK_INCIDENT' } },
  ],
  options: [
    o('o1', 'Jebkas, kam organizācijai ir vērtība: dati, iekārtas, programmatūra, cilvēki, reputācija.'),
    o('o2', 'Potenciāls nevēlama notikuma cēlonis, piem., uzbrucējs, ļaunatūra vai ugunsgrēks.'),
    o('o3', 'Vājums sistēmā, procesā vai konfigurācijā, ko drauds var izmantot.'),
    o('o4', 'Iespējama kaitējuma raksturojums: varbūtības un ietekmes kombinācija.'),
    o('o5', 'Pasākums, kas samazina risku (tehnisks, organizatorisks vai fizisks).'),
    o('o6', 'Jau noticis notikums, kas apdraudējis vai pārkāpis informācijas drošību.'),
    o('o7', 'Dokuments, kurā organizācija apraksta savu darbības stratēģiju.'),
  ],
  explain: 'Aktīvs ir tas, ko aizsargājam; drauds — cēlonis; ievainojamība — vājums; risks — varbūtība × ietekme; kontrole — pasākums riska samazināšanai; incidents — jau noticis notikums. Liekā definīcija nav drošības jēdziens.',
});
add({
  id: 'J02', block: 1, type: 'single', level: 'atšķirt',
  prompt: 'LVM sistēmai divus gadus nebija uzstādīti drošības atjauninājumi, un tajā bija publiski zināma kļūda. Kā sauc šo sistēmas stāvokli?',
  options: [o('a', 'Drauds', 'THREAT_VULN'), o('b', 'Ievainojamība'), o('c', 'Kontrole'), o('d', 'Riska apetīte')],
  key: 'b',
  explain: 'Neatjaunināta sistēma ar zināmu kļūdu ir vājums — ievainojamība. Drauds būtu uzbrucējs, kas šo vājumu izmanto.',
});
add({
  id: 'J03', block: 1, type: 'single', level: 'atšķirt',
  prompt: 'Ārvalstu izspiedējvīrusu grupējums automātiski skenē internetu, meklējot neatjauninātas sistēmas. Kas ir šis grupējums riska vērtēšanas izpratnē?',
  options: [o('a', 'Ievainojamība', 'THREAT_VULN'), o('b', 'Aktīvs'), o('c', 'Drauds (draudu avots)'), o('d', 'Atlikušais risks')],
  key: 'c',
  explain: 'Uzbrucējs ir draudu avots — tas var izmantot ievainojamību un radīt kaitējumu aktīviem.',
});
add({
  id: 'J04', block: 1, type: 'single', level: 'piemērot',
  prompt: 'Augustā uzbrucējs ieguva CSDD maksājumu kvīšu datus par aptuveni 1,2 miljoniem cilvēku. Kā sauc šo notikumu?',
  options: [o('a', 'Risks', 'RISK_INCIDENT'), o('b', 'Ievainojamība'), o('c', 'Drošības incidents'), o('d', 'Riska apstrāde')],
  key: 'c',
  explain: 'Notikums jau ir noticis un pārkāpis konfidencialitāti — tas ir drošības incidents. Risks raksturo iespējamu notikumu nākotnē.',
});
add({
  id: 'J05', block: 1, type: 'single', level: 'definēt',
  prompt: 'Skolas vadība nolemj: „Riskus ar līmeni 1–2 pieņemam bez papildu pasākumiem, bet riski ar līmeni 6–9 jānovērš mēneša laikā.” Kā sauc šo lēmumu par to, cik lielu risku organizācija ir gatava pieņemt?',
  options: [o('a', 'Riska apetīte (riska pieņemšanas kritēriji)'), o('b', 'Atlikušais risks'), o('c', 'Incidenta reaģēšanas plāns'), o('d', 'Ievainojamību skenēšana')],
  key: 'a',
  explain: 'Šis vadības lēmums ir riska apetīte jeb riska pieņemšanas kritēriji: tie nosaka, kāds riska līmenis organizācijai ir pieņemams un kad jārīkojas.',
});
add({
  id: 'J06', block: 1, type: 'single', level: 'piemērot',
  prompt: 'Pēc tam, kad skola ieviesa daudzfaktoru autentifikāciju, konta pārņemšanas risks samazinājās no 9 uz 3, taču pilnībā nepazuda. Kā sauc šo atlikušo 3?',
  options: [o('a', 'Atlikušais risks (residual risk)'), o('b', 'Raksturīgais risks pirms kontrolēm'), o('c', 'Incidents', 'RISK_INCIDENT'), o('d', 'Drauds')],
  key: 'a',
  explain: 'Risks, kas paliek pēc kontroļu ieviešanas, ir atlikušais risks. Vadībai tas jāapzinās un jāpieņem vai jāmazina tālāk.',
});
add({
  id: 'J07', block: 1, type: 'group', level: 'atšķirt', w: 2,
  prompt: 'Sagrupē kartītes: kas ir aktīvs, kas drauds, kas ievainojamība un kas kontrole? Datorā vari vilkt kartīti uz grupu vai izmantot izvēlni.',
  cats: [o('asset', 'Aktīvs'), o('threat', 'Drauds'), o('vuln', 'Ievainojamība'), o('ctrl', 'Kontrole')],
  rows: [
    { id: 'c1', text: 'Skolēnu atzīmju datubāze', key: 'asset' },
    { id: 'c2', text: 'Ugunsgrēks serveru telpā', key: 'threat', diag: { vuln: 'THREAT_VULN' } },
    { id: 'c3', text: 'Visi skolotāji lieto vienu kopīgu paroli', key: 'vuln', diag: { threat: 'THREAT_VULN' } },
    { id: 'c4', text: 'Daudzfaktoru autentifikācija', key: 'ctrl' },
    { id: 'c5', text: 'Pikšķerēšanas e-pastu kampaņa', key: 'threat', diag: { vuln: 'THREAT_VULN' } },
    { id: 'c6', text: 'Spraudnis, kas divus gadus nav atjaunināts', key: 'vuln', diag: { threat: 'THREAT_VULN' } },
    { id: 'c7', text: 'Skolas reputācija', key: 'asset' },
    { id: 'c8', text: 'Pārbaudītas rezerves kopijas', key: 'ctrl' },
  ],
  explain: 'Aktīvi ir tas, kam ir vērtība (dati, reputācija). Draudi ir cēloņi (ugunsgrēks, pikšķerēšana). Ievainojamības ir vājumi (kopīga parole, neatjaunināts spraudnis). Kontroles samazina risku (MFA, rezerves kopijas).',
});
add({
  id: 'J08', block: 1, type: 'match', level: 'definēt', w: 2,
  prompt: 'Savieno katru riska apstrādes veidu ar piemēru.',
  rows: [
    { id: 'r1', text: 'Mazināt (mitigate)', key: 'o1', diag: { o2: 'TREAT_MIX', o3: 'TREAT_MIX' } },
    { id: 'r2', text: 'Pārnest / dalīt (transfer)', key: 'o2', diag: { o1: 'TREAT_MIX' } },
    { id: 'r3', text: 'Izvairīties (avoid)', key: 'o3', diag: { o1: 'TREAT_MIX' } },
    { id: 'r4', text: 'Pieņemt (accept)', key: 'o4' },
  ],
  options: [
    o('o1', 'Visiem kontiem ievieš MFA un regulāri atjaunina programmatūru.'),
    o('o2', 'E-pasta serveri vairs neuztur paši, bet nodod profesionālam pakalpojuma sniedzējam ar līgumā noteiktu darbspēju.'),
    o('o3', 'Atsakās no nepārbaudīta tiešsaistes rīka un izmanto skolas oficiālo platformu.'),
    o('o4', 'Zemu risku dokumentē, vadība to apstiprina un reizi gadā pārskata.'),
  ],
  explain: 'Mazināt nozīmē ieviest kontroles; pārnest — nodot risku citai pusei (pakalpojuma sniedzējam, apdrošinātājam); izvairīties — atteikties no darbības; pieņemt — apzināti neko nedarīt, bet uzraudzīt.',
});

// =====================================================================
// 2. BLOKS — ISO/IEC 27001
// =====================================================================
add({
  id: 'I01', block: 2, type: 'single', level: 'definēt',
  prompt: 'Kas ir ISO/IEC 27001?',
  options: [
    o('a', 'Starptautisks standarts ar prasībām informācijas drošības pārvaldības sistēmai (ISMS): tās izveidei, ieviešanai, uzturēšanai un nepārtrauktai uzlabošanai'),
    o('b', 'Saraksts ar 10 biežākajām tīmekļa lietotņu ievainojamībām', 'OWASP_STANDARD'),
    o('c', 'ASV valdības brīvprātīgs ietvars ar sešām funkcijām', 'ISO_NIST'),
    o('d', 'Antivīrusu programmatūras testēšanas metodika'),
  ],
  key: 'a',
  explain: 'ISO/IEC 27001 nosaka prasības ISMS. Tīmekļa lietotņu risku saraksts ir OWASP Top 10, bet ietvars ar sešām funkcijām — NIST CSF 2.0.',
});
add({
  id: 'I02', block: 2, type: 'single', level: 'atpazīt',
  prompt: 'Cik kontroļu un tēmu ir ISO/IEC 27001:2022 A pielikumā?',
  options: [o('a', '114 kontroles 14 grupās'), o('b', '93 kontroles 4 tēmās'), o('c', '10 kategorijas'), o('d', '6 funkcijas un 22 kategorijas', 'ISO_NIST')],
  key: 'b',
  explain: '2022. gada versijā ir 93 kontroles 4 tēmās: organizatoriskās, cilvēku, fiziskās un tehnoloģiskās. 114 kontroles 14 grupās bija 2013. gada versijā.',
});
add({
  id: 'I03', block: 2, type: 'group', level: 'atšķirt', w: 2, core: true,
  prompt: 'Kurai ISO/IEC 27001:2022 A pielikuma tēmai pieder katra kontrole?',
  cats: [o('org', 'Organizatoriskās kontroles'), o('ppl', 'Cilvēku kontroles'), o('phy', 'Fiziskās kontroles'), o('tec', 'Tehnoloģiskās kontroles')],
  rows: [
    { id: 'c1', text: 'Vadības apstiprināta informācijas drošības politika', key: 'org', diag: { tec: 'ISO_THEME' } },
    { id: 'c2', text: 'Ikgadēja darbinieku drošības apmācība', key: 'ppl', diag: { org: 'ISO_THEME' } },
    { id: 'c3', text: 'Piekļuves kartes serveru telpai', key: 'phy' },
    { id: 'c4', text: 'Datu šifrēšana (kriptogrāfijas izmantošana)', key: 'tec', diag: { org: 'ISO_THEME' } },
    { id: 'c5', text: 'Drošības prasības līgumos ar IT piegādātājiem', key: 'org', diag: { tec: 'ISO_THEME' } },
    { id: 'c6', text: 'Aizsardzība pret ļaunatūru', key: 'tec' },
    { id: 'c7', text: '„Tīrs galds un tukšs ekrāns” darba vietās', key: 'phy', diag: { org: 'ISO_THEME' } },
    { id: 'c8', text: 'Konfidencialitātes līgums, ko paraksta jauns darbinieks', key: 'ppl', diag: { org: 'ISO_THEME' } },
  ],
  explain: 'Politika un piegādātāju prasības ir organizatoriskās kontroles; apmācība un darbinieku konfidencialitātes līgumi — cilvēku kontroles; piekļuves kartes un „tīrs galds” — fiziskās; šifrēšana un ļaunatūras aizsardzība — tehnoloģiskās.',
});
add({
  id: 'I04', block: 2, type: 'single', level: 'piemērot',
  prompt: 'ISMS darbojas pēc PDCA cikla. Kurā posmā notiek iekšējais audits, kas pārbauda, vai ieviestās kontroles darbojas?',
  options: [o('a', 'Plan — plānot', 'PDCA_MIX'), o('b', 'Do — darīt', 'PDCA_MIX'), o('c', 'Check — pārbaudīt'), o('d', 'Act — rīkoties', 'PDCA_MIX')],
  key: 'c',
  explain: 'Mērīšana, uzraudzība un iekšējais audits ir Check posms.',
});
add({
  id: 'I05', block: 2, type: 'single', level: 'piemērot',
  prompt: 'Iekšējais audits atklāja, ka paroļu politika netiek ievērota. Vadība ievieš koriģējošu darbību un pārstrādā procedūru. Kurš PDCA posms tas ir?',
  options: [o('a', 'Plan — plānot', 'PDCA_MIX'), o('b', 'Do — darīt', 'PDCA_MIX'), o('c', 'Check — pārbaudīt', 'PDCA_MIX'), o('d', 'Act — rīkoties (uzlabot)')],
  key: 'd',
  explain: 'Koriģējošās darbības un uzlabojumi pēc audita rezultātiem ir Act posms.',
});
add({
  id: 'I06', block: 2, type: 'single', level: 'definēt',
  prompt: 'Kas ir piemērojamības paziņojums (Statement of Applicability, SoA)?',
  options: [
    o('a', 'Dokuments, kurā norāda, kuras A pielikuma kontroles organizācija piemēro, kuras ne un kāpēc'),
    o('b', 'Sertifikāts, ko izsniedz pēc veiksmīga audita'),
    o('c', 'Darbinieku parakstīta konfidencialitātes vienošanās'),
    o('d', 'Incidentu žurnāls'),
  ],
  key: 'a',
  explain: 'SoA sasaista riska novērtējumu ar izvēlētajām kontrolēm un pamato, kāpēc kāda kontrole nav piemērota.',
});
add({
  id: 'I07', block: 2, type: 'single', level: 'atšķirt',
  prompt: 'Ko nozīmē, ka uzņēmums ir sertificēts pēc ISO/IEC 27001?',
  options: [
    o('a', 'Neatkarīga sertifikācijas institūcija auditā ir apstiprinājusi, ka uzņēmuma ISMS atbilst standarta prasībām'),
    o('b', 'Uzņēmumu nav iespējams uzlauzt'),
    o('c', 'Uzņēmums ir ieviesis visas 93 kontroles neatkarīgi no saviem riskiem'),
    o('d', 'Uzņēmums ir izpildījis OWASP Top 10 prasības', 'OWASP_STANDARD'),
  ],
  key: 'a',
  explain: 'Sertifikāts apliecina, ka pārvaldības sistēma atbilst prasībām. Tas negarantē, ka incidenti nenotiks, un kontroles izvēlas pēc riska novērtējuma.',
});
add({
  id: 'I08', block: 2, type: 'multi', level: 'atpazīt', w: 1.5,
  prompt: 'Kuras no šīm ir ISO/IEC 27001 prasības ISMS? Atzīmē visas pareizās.',
  options: [
    o('a', 'Informācijas drošības risku novērtēšana un apstrāde'),
    o('b', 'Vadības apņemšanās un noteiktas atbildības'),
    o('c', 'Regulārs iekšējais audits'),
    o('d', 'Nepārtraukta uzlabošana'),
    o('e', 'Konkrēta antivīrusa ražotāja izmantošana'),
    o('f', 'Garantija, ka incidenti nekad nenotiks'),
  ],
  key: ['a', 'b', 'c', 'd'],
  explain: 'Standarts prasa riska vērtēšanu un apstrādi, vadības iesaisti, iekšējo auditu un nepārtrauktu uzlabošanu. Tas nenosaka konkrētus produktus un negarantē, ka incidentu nebūs.',
});
add({
  id: 'I09', block: 2, type: 'choose_justify', level: 'pamatot', w: 1.5,
  prompt: 'Neliela skola ievieš ISMS pēc ISO/IEC 27001. Vai tai obligāti jāievieš visas 93 A pielikuma kontroles?',
  choices: [o('a', 'Nē, ne obligāti visas'), o('b', 'Jā, visas bez izņēmuma'), o('c', 'Nevienu, jo skolas nav uzņēmumi')],
  reasons: [
    o('r1', 'Kontroles izvēlas pēc riska novērtējuma, un SoA pamato, kāpēc kāda kontrole netiek piemērota.'),
    o('r2', 'Sertifikācijas auditors pieņem tikai pilnu 93 kontroļu sarakstu.'),
    o('r3', 'ISO/IEC 27001 attiecas tikai uz bankām.'),
    o('r4', 'Kontroļu skaitu nosaka OWASP Top 10.', 'OWASP_STANDARD'),
  ],
  key: { choice: 'a', reason: 'r1' },
  explain: 'ISO/IEC 27001 ir uz risku balstīts. Organizācija izvēlas atbilstošās kontroles un piemērojamības paziņojumā pamato izņēmumus.',
});

// =====================================================================
// 3. BLOKS — NIST CSF 2.0
// =====================================================================
add({
  id: 'N01', block: 3, type: 'single', level: 'atpazīt',
  prompt: 'Cik funkciju ir NIST CSF 2.0, un kura no tām ir jauna salīdzinājumā ar 1.1 versiju?',
  options: [o('a', '5 funkcijas, jaunā ir Recover'), o('b', '6 funkcijas, jaunā ir Govern'), o('c', '6 funkcijas, jaunā ir Detect'), o('d', '4 tēmas, jaunā ir tehnoloģiskās kontroles', 'ISO_NIST')],
  key: 'b',
  explain: 'CSF 2.0 (2024) pievienoja Govern funkciju, kas aptver stratēģiju, lomas, politikas un piegādes ķēdes risku pārvaldību. Tagad ir 6 funkcijas: GV, ID, PR, DE, RS, RC.',
});
add({
  id: 'N02', block: 3, type: 'group', level: 'piemērot', w: 2.5, core: true,
  prompt: 'Kurai NIST CSF 2.0 funkcijai atbilst katra darbība?',
  cats: CSF,
  rows: [
    { id: 'c1', text: 'Vadība apstiprina kiberdrošības stratēģiju un sadala atbildību', key: 'gv', diag: { id: 'CSF_GOVERN_IDENTIFY' } },
    { id: 'c2', text: 'Tiek sastādīts visu serveru, datoru un lietotņu saraksts', key: 'id', diag: { gv: 'CSF_GOVERN_IDENTIFY' } },
    { id: 'c3', text: 'Darbiniekiem tiek ieviesta daudzfaktoru autentifikācija', key: 'pr', diag: { de: 'CSF_PROTECT_DETECT' } },
    { id: 'c4', text: 'Uzraudzības sistēma brīdina par neparastām pieslēgšanās reizēm naktī', key: 'de', diag: { pr: 'CSF_PROTECT_DETECT' } },
    { id: 'c5', text: 'Inficēto datoru atvieno no tīkla un par incidentu ziņo Cert.lv', key: 'rs', diag: { rc: 'CSF_RESPOND_RECOVER' } },
    { id: 'c6', text: 'Sistēmas tiek atjaunotas no pārbaudītām rezerves kopijām', key: 'rc', diag: { rs: 'CSF_RESPOND_RECOVER' } },
  ],
  explain: 'Govern — stratēģija un atbildība; Identify — aktīvu un risku apzināšana; Protect — aizsardzība (MFA); Detect — pamanīšana (brīdinājumi); Respond — rīcība incidenta laikā (izolēšana, ziņošana); Recover — atjaunošana.',
});
add({
  id: 'N03', block: 3, type: 'single', level: 'piemērot',
  prompt: 'Pēc uzbrukuma konstatēšanas LVM drošības apsvērumu dēļ atslēdza ārējās sistēmas un sāka sadarbību ar Cert.lv. Kurai CSF funkcijai atbilst šī rīcība?',
  options: csfOpts({ rc: 'CSF_RESPOND_RECOVER', de: 'CSF_PROTECT_DETECT' }),
  key: 'rs',
  explain: 'Uzbrukuma ierobežošana un sadarbība ar Cert.lv incidenta laikā ir Respond.',
});
add({
  id: 'N04', block: 3, type: 'single', level: 'piemērot',
  prompt: 'CSDD speciālisti pamanīja neparastu aktivitāti sistēmā un tā atklāja uzbrukumu. Kurai CSF funkcijai atbilst šī spēja?',
  options: csfOpts({ pr: 'CSF_PROTECT_DETECT', rs: 'CSF_RESPOND_RECOVER' }),
  key: 'de',
  explain: 'Anomāliju pamanīšana un uzbrukuma konstatēšana ir Detect.',
});
add({
  id: 'N05', block: 3, type: 'single', level: 'piemērot',
  prompt: 'CSDD lietotne med.csdd.lv nebija iekļauta IT partnera uzraudzības līgumā, tāpēc neviens neuzraudzīja tās žurnālus. Kura CSF funkcija ietver visu sistēmu un lietotņu apzināšanu (inventarizāciju), lai zinātu, kas jāaizsargā?',
  options: csfOpts({ gv: 'CSF_GOVERN_IDENTIFY' }),
  key: 'id',
  explain: 'Aktīvu pārvaldība un inventarizācija ir Identify. Ja organizācija nezina, kādas lietotnes tai ir, tā nevar tās aizsargāt un uzraudzīt.',
});
add({
  id: 'N06', block: 3, type: 'single', level: 'atšķirt',
  prompt: 'Kurš apgalvojums par NIST CSF ir pareizs?',
  options: [
    o('a', 'Tas ir brīvprātīgs ietvars, ko var izmantot jebkura organizācija; sertifikācijas pēc tā nav'),
    o('b', 'Tas ir sertificējams standarts, un sertifikātu izsniedz pēc audita', 'ISO_NIST'),
    o('c', 'Tas ir saraksts ar 10 biežākajām tīmekļa lietotņu ievainojamībām', 'OWASP_STANDARD'),
    o('d', 'Tas ir obligāts likums visām ES organizācijām'),
  ],
  key: 'a',
  explain: 'NIST CSF ir brīvprātīgs ietvars. Sertificēt organizāciju var pēc ISO/IEC 27001, nevis pēc NIST CSF.',
});
add({
  id: 'N07', block: 3, type: 'single', level: 'piemērot',
  prompt: 'Pēc izspiedējvīrusa uzbrukuma uzņēmums atjauno sistēmas no rezerves kopijām un informē klientus par atjaunošanas gaitu. Kura CSF funkcija tā ir?',
  options: csfOpts({ rs: 'CSF_RESPOND_RECOVER' }),
  key: 'rc',
  explain: 'Darbības atjaunošana un saziņa par atjaunošanu ir Recover.',
});
add({
  id: 'N08', block: 3, type: 'single', level: 'piemērot',
  prompt: 'Valde nosaka, kurš atbild par kiberdrošību, un apstiprina drošības prasības visiem IT piegādātājiem. Kura CSF funkcija tā ir?',
  options: csfOpts({ id: 'CSF_GOVERN_IDENTIFY' }),
  key: 'gv',
  explain: 'Lomas, atbildība, politikas un piegādes ķēdes riska pārvaldība ir Govern.',
});
add({
  id: 'N09', block: 3, type: 'single', level: 'definēt',
  prompt: 'Kas NIST CSF ir organizācijas profils (Current Profile un Target Profile)?',
  options: [
    o('a', 'Pašreizējā un vēlamā kiberdrošības stāvokļa apraksts, lai redzētu nepilnības un plānotu uzlabojumus'),
    o('b', 'Darbinieka personīgā lapa uzņēmuma iekštīklā'),
    o('c', 'Sertifikāts, kas apliecina atbilstību', 'ISO_NIST'),
    o('d', 'Saraksts ar uzbrucēju grupējumiem'),
  ],
  key: 'a',
  explain: 'Salīdzinot pašreizējo profilu ar mērķa profilu, organizācija redz, kur ir nepilnības, un plāno, kurus uzlabojumus ieviest vispirms.',
});

// =====================================================================
// 4. BLOKS — OWASP TOP 10:2025
// =====================================================================
add({
  id: 'O01', block: 4, type: 'single', level: 'atpazīt',
  prompt: 'Kura kategorija ir 1. vietā OWASP Top 10:2025?',
  options: [ow('a05'), ow('a01'), ow('a04'), ow('a03')],
  key: 'a01',
  explain: 'Broken Access Control saglabāja 1. vietu, un tajā 2025. gadā iekļauts arī SSRF.',
});
add({
  id: 'O02', block: 4, type: 'multi', level: 'atpazīt', w: 1.5,
  prompt: 'Kuras divas kategorijas OWASP Top 10:2025 ir pilnīgi jaunas? Atzīmē abas.',
  options: [ow('a03'), ow('a01'), ow('a10'), ow('a05'), ow('a07')],
  key: ['a03', 'a10'],
  explain: 'Jaunas ir A03 Software Supply Chain Failures (paplašināta agrākā kategorija par novecojušām komponentēm) un A10 Mishandling of Exceptional Conditions.',
});
add({
  id: 'O03', block: 4, type: 'match', level: 'piemērot', w: 3, core: true,
  prompt: 'Nosaki, kurai OWASP Top 10:2025 kategorijai atbilst katra situācija.',
  rows: [
    { id: 'r1', text: 'E-klasē nomainot adresē ?id=1045 uz ?id=1046, skolēns redz cita skolēna atzīmes', key: 'a01', diag: { a07: 'OWASP_AUTH_ACCESS' } },
    { id: 'r2', text: 'Pieteikšanās laukā ievadot \' OR \'1\'=\'1, var ienākt bez paroles', key: 'a05' },
    { id: 'r3', text: 'Serverim pēc uzstādīšanas palicis lietotājs admin/admin, un kļūdu lapas rāda programmatūras versijas', key: 'a02', diag: { a03: 'OWASP_MISCONF_SUPPLY' } },
    { id: 'r4', text: 'Izstrādātāji izmantoja bibliotēku, kurā uzbrucējs bija iepludinājis ļaunprātīgu kodu', key: 'a03', diag: { a02: 'OWASP_MISCONF_SUPPLY' } },
    { id: 'r5', text: 'Ja maksājumu serviss nestrādā, e-veikals kļūdas gadījumā vienkārši apstiprina pasūtījumu bez samaksas', key: 'a10' },
  ],
  options: ['a01', 'a02', 'a03', 'a04', 'a05', 'a06', 'a07', 'a08', 'a09', 'a10'].map((id) => ow(id)),
  explain: 'Galvenais jautājums ir: kas tieši nogāja greizi? Cita lietotāja dati — piekļuves kontrole (A01); ievade kļūst par komandu — injekcija (A05); paša iestatījumi — konfigurācija (A02); ārēja komponente — piegādes ķēde (A03); kļūdas apstrāde „atver durvis” — A10.',
});
add({
  id: 'O04', block: 4, type: 'single', level: 'definēt',
  prompt: 'Kas ir OWASP Top 10?',
  options: [
    o('a', 'Informatīvs dokuments par biežākajiem un nopietnākajiem tīmekļa lietotņu drošības riskiem, kas paredzēts izstrādātājiem un drošības speciālistiem'),
    o('b', 'Sertificējams standarts, pēc kura auditē uzņēmuma pārvaldības sistēmu', 'OWASP_STANDARD'),
    o('c', 'Informācijas drošības pārvaldības sistēma', 'OWASP_STANDARD'),
    o('d', 'ES regula par personas datu aizsardzību'),
  ],
  key: 'a',
  explain: 'OWASP Top 10 ir izpratnes (awareness) dokuments tīmekļa lietotņu drošībai. Tas nav ne sertificējams standarts, ne ISMS.',
});
add({
  id: 'O05', block: 4, type: 'single', level: 'piemērot',
  prompt: 'Pieņemsim, ka uzbrucējs ieguva piekļuvi lietotnei, automātiski izmēģinot tūkstošiem nopludinātu paroļu, jo lietotnē nebija ne daudzfaktoru autentifikācijas, ne mēģinājumu ierobežojuma. Kura OWASP kategorija tā ir?',
  options: [ow('a07'), ow('a01', 'OWASP_AUTH_ACCESS'), ow('a05'), ow('a09')],
  key: 'a07',
  explain: 'Sistēma nepietiekami pārbaudīja, KAS pieslēdzas (nav MFA, nav ierobežojuma) — tā ir autentifikācijas kļūme A07.',
});
add({
  id: 'O06', block: 4, type: 'single', level: 'piemērot',
  prompt: 'LVM uzbrukums notika caur sistēmu, kurā divus gadus nebija atjaunināta programmatūra ar publiski zināmu ievainojamību. Kurai OWASP Top 10:2025 kategorijai tas visvairāk atbilst?',
  options: [ow('a03'), ow('a02', 'OWASP_MISCONF_SUPPLY'), ow('a06'), ow('a04')],
  key: 'a03',
  explain: '2025. gadā novecojušas un ievainojamas komponentes ietilpst A03 Software Supply Chain Failures.',
});
add({
  id: 'O07', block: 4, type: 'single', level: 'piemērot',
  prompt: 'IT partnerim nebija piekļuves lietotnes žurnālfailiem, tāpēc uzbrukumu nevarēja pamanīt un brīdināt par to. Kura OWASP kategorija tā ir?',
  options: [ow('a09'), ow('a02'), ow('a01'), ow('a08')],
  key: 'a09',
  explain: 'Ja notikumi netiek žurnalēti, uzraudzīti un par tiem netiek brīdināts, tā ir A09 Security Logging & Alerting Failures.',
});
add({
  id: 'O08', block: 4, type: 'single', level: 'piemērot',
  prompt: 'Lietotāju paroles datubāzē glabājas atklātā tekstā, un dati starp lietotni un serveri tiek sūtīti pa HTTP bez šifrēšanas. Kura OWASP kategorija tā ir?',
  options: [ow('a04'), ow('a07'), ow('a05'), ow('a10')],
  key: 'a04',
  explain: 'Šifrēšanas un jaukšanas trūkums vai nepareiza izmantošana ir A04 Cryptographic Failures.',
});
add({
  id: 'O09', block: 4, type: 'single', level: 'atšķirt',
  prompt: 'Paroles atjaunošana tīmekļa vietnē ir veidota tā, ka pietiek atbildēt uz jautājumu „Kāds ir tavas mātes pirmslaulību uzvārds?”. Kods ir uzrakstīts bez kļūdām, bet pats process ir nedrošs. Kura OWASP kategorija tā ir?',
  options: [ow('a06'), ow('a05'), ow('a02'), ow('a08')],
  key: 'a06',
  explain: 'Ja problēma ir pašā procesa vai arhitektūras plānā, nevis koda kļūdā, tas ir A06 Insecure Design.',
});
add({
  id: 'O10', block: 4, type: 'single', level: 'piemērot',
  prompt: 'Skolas foruma komentāru laukā kāds ievadīja <script> kodu, kas tagad izpildās katra apmeklētāja pārlūkā. Kura OWASP kategorija tā ir?',
  options: [ow('a05'), ow('a04'), ow('a09'), ow('a07')],
  key: 'a05',
  explain: 'Starpvietņu skriptošana (XSS) ir injekcijas veids: lietotāja ievade tiek izpildīta kā kods. OWASP to iekļauj A05 Injection.',
});

// =====================================================================
// 5. BLOKS — RISKA VĒRTĒŠANA 3×3
// =====================================================================
const RISK_PROMPT = 'Novērtē risku: izvēlies varbūtību un ietekmi matricā, nosaki riska līmeni un piemērotāko apstrādes veidu.';
add({
  id: 'R01', block: 5, type: 'risk', level: 'piemērot', w: 2,
  title: 'Neatjaunināts mājaslapas spraudnis',
  context: ['Skolas mājaslapā izmantots spraudnis, kas nav atjaunināts divus gadus. Tā ievainojamība internetā tiek aktīvi izmantota.', 'Lapā ir tikai publiska informācija, bet uzlaušanas gadījumā tajā var parādīties svešs saturs, kas kaitēs skolas reputācijai.'],
  prompt: RISK_PROMPT,
  key: { lik: 3, imp: 2, treat: 'mitigate' },
  why: { lik: 'Ievainojamība tiek aktīvi izmantota — varbūtība augsta (3).', imp: 'Dati ir publiski, bet cieš reputācija — ietekme vidēja (2).', treat: 'Spraudni var vienkārši atjaunināt vai nomainīt — risks jāmazina.' },
  explain: '3 × 2 = 6, augsts risks. Labākā rīcība ir mazināt risku: atjaunināt vai nomainīt spraudni un ieviest regulāru atjaunināšanu.',
});
add({
  id: 'R02', block: 5, type: 'risk', level: 'piemērot', w: 2,
  title: 'Kopīga skolotāju parole',
  context: ['Visi skolotāji skolvadības sistēmā lieto vienu kopīgu paroli „Skola2026”. Sistēmā ir 600 skolēnu personas dati un atzīmes.', 'Paroli zina arī daži skolēni.'],
  prompt: RISK_PROMPT,
  key: { lik: 3, imp: 3, treat: 'mitigate' },
  why: { lik: 'Paroli jau zina nepiederošas personas — varbūtība augsta (3).', imp: 'Apdraudēti 600 skolēnu personas dati un atzīmju integritāte — ietekme augsta (3).', treat: 'Jāievieš individuāli konti, stipras paroles un MFA — risks jāmazina.' },
  explain: '3 × 3 = 9, augstākais iespējamais risks. Pieņemt to nedrīkst; jāievieš individuāli konti, MFA un piekļuves tiesību pārskatīšana.',
});
add({
  id: 'R03', block: 5, type: 'risk', level: 'piemērot', w: 2,
  title: 'Serveru telpa bez ugunsdzēsības sistēmas',
  context: ['Serveru telpā nav automātiskās ugunsdzēšanas sistēmas, taču ēkā 20 gadu laikā nav bijis ugunsgrēka.', 'Serverī glabājas skolas grāmatvedība. Rezerves kopijas reizi nedēļā tiek saglabātas mākonī.'],
  prompt: RISK_PROMPT,
  key: { lik: 1, imp: 2, treat: 'accept' },
  why: { lik: '20 gados nav bijis ugunsgrēka — varbūtība zema (1).', imp: 'Rezerves kopijas ir, bet var zaudēt līdz nedēļas datiem un darbs uz laiku apstāsies — ietekme vidēja (2).', treat: 'Zems risks, ko jau mazina rezerves kopijas — to var pieņemt un uzraudzīt.' },
  explain: '1 × 2 = 2, zems risks. To var dokumentēt, pieņemt un periodiski pārskatīt, jo rezerves kopijas jau samazina ietekmi.',
});
add({
  id: 'R04', block: 5, type: 'risk', level: 'piemērot', w: 2,
  title: 'E-pasta serveris, ko uztur viens cilvēks',
  context: ['Skolas e-pasta serveri uztur viens IT skolotājs ar nepilnu slodzi. Pēdējā gadā serveris divas reizes nebija pieejams pa pusdienai, jo nebija, kas to salabo.', 'Dati netika zaudēti, bet skolotāji nevarēja sazināties ar vecākiem. Skolai nav naudas pieņemt darbā vēl vienu IT speciālistu.'],
  prompt: RISK_PROMPT,
  key: { lik: 2, imp: 2, treat: 'transfer' },
  why: { lik: 'Kļūmes notiek reizēm — varbūtība vidēja (2).', imp: 'Darbs traucēts, bet dati nav zaudēti — ietekme vidēja (2).', treat: 'Skolai trūkst resursu pašai uzturēt serveri, tāpēc e-pastu var nodot pakalpojuma sniedzējam ar līgumā noteiktu darbspēju.' },
  explain: '2 × 2 = 4, vidējs risks. Piemērotākais ir pārnest risku profesionālam e-pasta pakalpojuma sniedzējam.',
});
add({
  id: 'R05', block: 5, type: 'risk', level: 'piemērot', w: 2,
  title: 'Nepārbaudīts tiešsaistes rīks',
  context: ['Skolotājs vēlas, lai skolēni viktorīnas reģistrācijai augšupielādē savu personas kodu un ID kartes foto nezināmā bezmaksas tiešsaistes rīkā ārpus ES, kuram nav privātuma politikas.', 'Par incidentiem šajā rīkā nekas nav zināms. Tieši tādu pašu viktorīnu var izveidot arī skolas oficiālajā platformā.'],
  prompt: RISK_PROMPT,
  key: { lik: 2, imp: 3, treat: 'avoid' },
  why: { lik: 'Nav zināms, kur un kā dati tiek glabāti — varbūtība vidēja (2).', imp: 'Tiek nodoti nepilngadīgo personas kodi un dokumentu attēli — ietekme augsta (3).', treat: 'Rīks nav vajadzīgs, jo ir droša alternatīva — no riskantās darbības jāizvairās.' },
  explain: '2 × 3 = 6, augsts risks. Labākā rīcība ir izvairīties: neizmantot šo rīku un viktorīnu veidot skolas oficiālajā platformā.',
});
add({
  id: 'R06', block: 5, type: 'risk', level: 'piemērot', w: 2,
  title: 'Nešifrēti klēpjdatori',
  context: ['Skolotāji nēsā skolas klēpjdatorus uz mājām. Datoru diski nav šifrēti.', 'Pēdējos trīs gados ir pazaudēti divi datori. Datoros glabājas skolēnu vērtējumi un daļā arī personas dati.'],
  prompt: RISK_PROMPT,
  key: { lik: 2, imp: 3, treat: 'mitigate' },
  why: { lik: 'Datori ir pazaudēti reizēm — varbūtība vidēja (2).', imp: 'Pazaudētā datorā var nolasīt skolēnu personas datus — ietekme augsta (3).', treat: 'Disku šifrēšana un attālināta bloķēšana būtiski samazina ietekmi — risks jāmazina.' },
  explain: '2 × 3 = 6, augsts risks. Jāmazina: jāieslēdz disku šifrēšana, ekrāna bloķēšana un, ja iespējams, attālināta datora bloķēšana.',
});
add({
  id: 'R07', block: 5, type: 'risk', level: 'piemērot', w: 2,
  title: 'Skolas kafejnīcas kases sistēma',
  context: ['Skolas kafejnīcas kases sistēma pēdējo piecu gadu laikā nav strādājusi vienu reizi uz pusstundu.', 'Ja tā nestrādā, var pieņemt skaidru naudu. Sistēmā nav personas datu.'],
  prompt: RISK_PROMPT,
  key: { lik: 1, imp: 1, treat: 'accept' },
  why: { lik: 'Piecos gados viena īsa kļūme — varbūtība zema (1).', imp: 'Ir vienkāršs aizvietotājs, personas dati nav skarti — ietekme zema (1).', treat: 'Ļoti zems risks — to var pieņemt un uzraudzīt.' },
  explain: '1 × 1 = 1, zems risks. Papildu pasākumi izmaksātu vairāk nekā iespējamais kaitējums, tāpēc risku pieņem.',
});

// =====================================================================
// 6. BLOKS — PAMATOŠANA UN SKAIDROŠANA
// =====================================================================
add({
  id: 'E01', block: 6, type: 'essay', level: 'pamatot', w: 2, core: true,
  prompt: 'Izskaidro, kam paredzēts ISO/IEC 27001, NIST CSF un OWASP Top 10 un kā tie var papildināt viens otru vienā organizācijā. (4–6 teikumi)',
  rubric: [
    'Pilns punktu skaits: pareizi raksturoti visi trīs — ISO/IEC 27001 kā sertificējams ISMS standarts, NIST CSF kā brīvprātīgs ietvars ar 6 funkcijām, OWASP Top 10 kā tīmekļa lietotņu risku saraksts izstrādātājiem — un parādīts, kā tos lieto kopā.',
    'Apmēram puse punktu: divi raksturoti pareizi vai nav parādīta sasaiste.',
    'Mazāk: pareizi raksturots tikai viens vai atbilde ir vispārīga.',
  ],
  explain: 'Paraugs: ISO/IEC 27001 nosaka, kā organizācija pārvalda informācijas drošību (ISMS, riska vērtēšana, kontroles), un to var sertificēt. NIST CSF palīdz strukturēt un novērtēt kiberdrošības darbības sešās funkcijās (GV, ID, PR, DE, RS, RC). OWASP Top 10 palīdz izstrādātājiem izvairīties no biežākajām tīmekļa lietotņu kļūdām. Kopā: ISMS nosaka risku pārvaldību, CSF palīdz novērtēt pašreizējo un mērķa stāvokli, bet OWASP konkretizē, kā aizsargāt pašu izstrādātās lietotnes.',
});
add({
  id: 'E02', block: 6, type: 'essay', level: 'pamatot', w: 2, core: true,
  prompt: 'Skolā visi skolotāji lieto vienu kopīgu paroli skolvadības sistēmā (risks 3 × 3 = 9). Piedāvā vismaz trīs konkrētus pasākumus un paskaidro, kā pēc tiem mainītos varbūtība un ietekme un kāds būtu atlikušais risks matricā. (4–6 teikumi)',
  rubric: [
    'Pilns punktu skaits: 3 piemēroti pasākumi (piem., individuāli konti, MFA, paroļu politika, tiesību pārskatīšana, žurnalēšana un uzraudzība) un pamatots jaunais vērtējums, piem., 1 × 3 = 3 (vidējs).',
    'Apmēram puse punktu: pasākumi ir piemēroti, bet nav pārvērtēta varbūtība un ietekme, vai pasākumu ir mazāk par 3.',
    'Mazāk: pasākumi ir vispārīgi vai nepiemēroti.',
  ],
  explain: 'Paraugs: ievieš individuālus kontus, MFA un paroļu politiku, pārskata piekļuves tiesības un ieslēdz pieslēgšanās žurnālus. Varbūtība samazinās no 3 uz 1, jo nozagta parole vairs nepietiek. Ietekme paliek 3, jo dati joprojām ir sensitīvi. Atlikušais risks ir 1 × 3 = 3 (vidējs), un vadībai tas jāapstiprina.',
});
add({
  id: 'P01', block: 6, type: 'choose_justify', level: 'pamatot',
  prompt: 'Uzņēmums grib klientiem pierādīt, ka informācijas drošība tiek pārvaldīta sistemātiski, un saņemt neatkarīgu apliecinājumu. Kuru ietvaru izvēlēties?',
  choices: [o('a', 'ISO/IEC 27001'), o('b', 'NIST CSF', 'ISO_NIST'), o('c', 'OWASP Top 10', 'OWASP_STANDARD')],
  reasons: [
    o('r1', 'Tikai pēc ISO/IEC 27001 neatkarīga institūcija var veikt sertifikācijas auditu un izsniegt sertifikātu.'),
    o('r2', 'NIST CSF ir obligāts likums, tāpēc to klienti uzskata par apliecinājumu.', 'ISO_NIST'),
    o('r3', 'OWASP Top 10 izsniedz sertifikātus drošām tīmekļa vietnēm.', 'OWASP_STANDARD'),
    o('r4', 'Visi trīs ir vienādi, tāpēc izvēlei nav nozīmes.'),
  ],
  key: { choice: 'a', reason: 'r1' },
  explain: 'Neatkarīgu apliecinājumu dod ISO/IEC 27001 sertifikācija. NIST CSF un OWASP Top 10 ir noderīgi rīki, bet sertifikātus pēc tiem neizsniedz.',
});
add({
  id: 'P02', block: 6, type: 'choose_justify', level: 'pamatot',
  prompt: 'Tīmekļa izstrādātāju komanda grib zināt, kādām lietotņu kļūdām pievērst uzmanību koda pārskatīšanā. Kuru ietvaru izmantot vispirms?',
  choices: [o('a', 'OWASP Top 10'), o('b', 'ISO/IEC 27001 A pielikums'), o('c', 'NIST CSF funkcijas')],
  reasons: [
    o('r1', 'OWASP Top 10 apraksta biežākos tīmekļa lietotņu drošības riskus un to novēršanu tieši izstrādātājiem.'),
    o('r2', 'OWASP Top 10 ir obligāts sertifikācijas standarts.', 'OWASP_STANDARD'),
    o('r3', 'ISO/IEC 27001 satur programmēšanas valodu sintakses noteikumus.'),
    o('r4', 'NIST CSF uzskaita konkrētas koda kļūdas katrā programmēšanas valodā.'),
  ],
  key: { choice: 'a', reason: 'r1' },
  explain: 'Koda līmeņa tīmekļa drošībai vispraktiskākais ir OWASP Top 10. ISO/IEC 27001 un NIST CSF darbojas organizācijas pārvaldības līmenī.',
});
add({
  id: 'P03', block: 6, type: 'choose_justify', level: 'pamatot',
  prompt: 'Divi riski 3×3 matricā iegūst vienādu vērtību 3: viens ir 3 × 1 (bieži, bet maza ietekme), otrs 1 × 3 (reti, bet nopietna ietekme). Vai tie ir vienlīdz svarīgi?',
  choices: [o('a', 'Ne obligāti — jāizvērtē arī riska raksturs'), o('b', 'Jā, vienmēr pilnīgi vienādi'), o('c', 'Matricu vispār nedrīkst izmantot')],
  reasons: [
    o('r1', '3×3 matrica ir vienkāršots, daļēji subjektīvs rīks: vienāds reizinājums var slēpt atšķirīgus riskus, tāpēc retus, bet ļoti nopietnus notikumus bieži vērtē atsevišķi.'),
    o('r2', 'Reizinājums precīzi parāda zaudējumus eiro, tāpēc citi apsvērumi nav vajadzīgi.'),
    o('r3', 'Ietekmi drīkst vērtēt tikai pēc tā, cik bieži notikums notiek.', 'LIK_IMP_SWAP'),
    o('r4', 'Matrica der tikai bankām.'),
  ],
  key: { choice: 'a', reason: 'r1' },
  explain: 'Matrica ir noderīga ātrai prioritizēšanai, bet tā ir rupja. Vienāds skaitlis neliecina, ka riski ir identiski — svarīgs ir arī iespējamo seku raksturs.',
});
add({
  id: 'P04', block: 6, type: 'choose_justify', level: 'pamatot',
  prompt: 'Uzņēmums jau ir sertificēts pēc ISO/IEC 27001. Vai tam var noderēt arī NIST CSF?',
  choices: [o('a', 'Jā, var noderēt'), o('b', 'Nē, abus lietot nedrīkst', 'ISO_NIST'), o('c', 'Nē, jo NIST CSF aizstāj ISO sertifikātu', 'ISO_NIST')],
  reasons: [
    o('r1', 'NIST CSF var izmantot pašnovērtējumam un vadības saziņai (pašreizējais un mērķa profils), un tā funkcijas var sasaistīt ar ISO kontrolēm.'),
    o('r2', 'NIST CSF dod otru sertifikātu, kas ir vērtīgāks par ISO.', 'ISO_NIST'),
    o('r3', 'Abi ietvari ir pretrunīgi, tāpēc jāizvēlas viens.'),
    o('r4', 'NIST CSF ir tīmekļa ievainojamību saraksts.', 'OWASP_STANDARD'),
  ],
  key: { choice: 'a', reason: 'r1' },
  explain: 'Ietvari nav savstarpēji izslēdzoši. NIST CSF var papildināt ISMS kā novērtēšanas un saziņas rīks.',
});

const MIN_BANK = { 1: 8, 2: 9, 3: 9, 4: 10, 5: 7, 6: 6 };

module.exports = {
  BLOCKS, BANK, DIAG, MATRIX_STATUSES, FACTOR_CATS, CONTROL_TYPES, CONTROL_FUNCS,
  EVIDENCE_LEVELS, INCIDENT_LEVELS, INC_WEIGHTS, INC_TEXT_PROMPTS, MIN_BANK,
  RISK_LEVELS, TREATMENTS, LIK_SCALE, IMP_SCALE, levelOf,
};
