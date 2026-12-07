# KIB2 jēdzienu pārskats

Īss atkārtojums audzēkņiem pirms pārbaudes darba un pedagogam pārrunām pēc tā.

## Pamatjēdzieni

| Jēdziens | Nozīme | Piemērs |
|---|---|---|
| Aktīvs (asset) | Viss, kam ir vērtība un kas jāaizsargā | skolēnu datubāze, serveris, reputācija |
| Drauds (threat) | Iespējamais kaitējuma cēlonis | izspiedējvīrusu grupējums, ugunsgrēks, pikšķerēšana |
| Ievainojamība (vulnerability) | Vājums, ko drauds var izmantot | neatjaunināta sistēma, kopīga parole |
| Risks (risk) | Varbūtība × ietekme | 3 × 3 = 9 — augsts risks |
| Kontrole (control) | Pasākums, kas samazina risku | MFA, šifrēšana, rezerves kopijas, apmācība |
| Incidents | Jau noticis drošības pārkāpums | CSDD datu noplūde 2026. gada augustā |
| Riska apetīte | Cik lielu risku organizācija ir gatava pieņemt | „1–2 pieņemam, 6–9 novēršam mēneša laikā” |
| Atlikušais risks | Risks, kas paliek pēc kontrolēm | pēc MFA risks samazinās no 9 uz 3 |

**Riska apstrāde:** *mazināt* (ieviest kontroles) · *pārnest/dalīt* (pakalpojuma sniedzējs, apdrošināšana) ·
*izvairīties* (atteikties no darbības) · *pieņemt* (apzināti, ar uzraudzību — parasti tikai zemiem riskiem).

## ISO/IEC 27001

- Starptautisks **standarts** ar prasībām **ISMS** (informācijas drošības pārvaldības sistēmai); organizāciju var **sertificēt**.
- 2022. gada versijas A pielikumā ir **93 kontroles 4 tēmās**: organizatoriskās, cilvēku, fiziskās, tehnoloģiskās.
- **PDCA:** Plan (riski, mērķi) → Do (ieviest) → Check (mērīt, iekšējais audits) → Act (uzlabot).
- **SoA (piemērojamības paziņojums):** kuras kontroles piemēro, kuras ne un kāpēc. Kontroles izvēlas pēc riska novērtējuma.

## NIST CSF 2.0

Brīvprātīgs ietvars (sertifikācijas nav) ar **6 funkcijām**:

| Funkcija | Jautājums | Piemērs |
|---|---|---|
| Govern (GV) — jauna 2.0 versijā | Kas atbild, kāda ir stratēģija? | valde apstiprina politiku un piegādātāju prasības |
| Identify (ID) | Kas mums ir, kādi riski? | sistēmu un lietotņu inventarizācija |
| Protect (PR) | Kā novērst? | MFA, apmācība, šifrēšana |
| Detect (DE) | Kā pamanīt? | brīdinājumi par anomālijām žurnālos |
| Respond (RS) | Ko darīt incidenta laikā? | atvienot sistēmu, ziņot Cert.lv |
| Recover (RC) | Kā atjaunot? | atjaunošana no rezerves kopijām |

**Profili:** pašreizējais (Current) un mērķa (Target) — salīdzinot redz nepilnības.

## OWASP Top 10:2025

Informatīvs dokuments izstrādātājiem par biežākajiem **tīmekļa lietotņu** riskiem (nav sertificējams standarts).

| Nr. | Kategorija | Atpazīšanas jautājums |
|---|---|---|
| A01 | Broken Access Control (+SSRF) | Vai pieslēdzies lietotājs redz vai dara to, kas viņam NAV atļauts? |
| A02 | Security Misconfiguration | Vai problēma ir paša iestatījumos (admin/admin, kļūdu detaļas)? |
| A03 | Software Supply Chain Failures — **jauna** | Vai problēma ir izmantotajās komponentēs (novecojušas, inficētas)? |
| A04 | Cryptographic Failures | Vai trūkst šifrēšanas vai tā ir vāja? |
| A05 | Injection (t. sk. XSS) | Vai lietotāja ievade tiek izpildīta kā komanda vai kods? |
| A06 | Insecure Design | Vai nedrošs ir pats process vai plāns? |
| A07 | Authentication Failures | Vai vāja ir pieslēgšanās pārbaude (nav MFA, nav ierobežojuma)? |
| A08 | Software or Data Integrity Failures | Vai netiek pārbaudīta atjauninājumu vai datu integritāte? |
| A09 | Security Logging & Alerting Failures | Vai notikumi netiek žurnalēti un par tiem nebrīdina? |
| A10 | Mishandling of Exceptional Conditions — **jauna** | Vai kļūdas gadījumā sistēma „atveras” vai nonāk nedrošā stāvoklī? |

## Riska vērtēšana 3×3

| Varbūtība ↓ / Ietekme → | 1 zema | 2 vidēja | 3 augsta |
|---|---|---|---|
| **3 augsta** | 3 vidējs | 6 augsts | 9 augsts |
| **2 vidēja** | 2 zems | 4 vidējs | 6 augsts |
| **1 zema** | 1 zems | 2 zems | 3 vidējs |

- **Varbūtība:** 1 — maz ticams, gadiem nav noticis; 2 — reizēm noticis vai nav zināms; 3 — notiek bieži vai draudi jau aktīvi.
- **Ietekme:** 1 — neliela neērtība; 2 — traucēts darbs, cieš reputācija; 3 — daudzu cilvēku personas dati, nopietns kaitējums.
- **Ierobežojumi:** skala ir rupja un daļēji subjektīva; vienāds reizinājums (3 × 1 un 1 × 3) var slēpt atšķirīgus riskus.
