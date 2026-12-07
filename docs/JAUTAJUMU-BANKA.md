# KIB2 jautājumu banka, atbilžu atslēga un pamatojumi

> Šis fails ir paredzēts **tikai pedagogam**. Tas ir ģenerēts no `src/bank.js` ar komandu `node scripts/export-bank.js`.
> Audzēkņu pārlūkam atslēgas netiek sūtītas — vērtēšana notiek serverī.

Kopā: **49** uzdevumi. Katram audzēknim tiek izvēlēta kopa (noklusējumā 33 uzdevumi); punkti katrā blokā tiek sadalīti proporcionāli uzdevumu svaram, un kopsumma vienmēr ir precīzi 100,00.

| Bloks | Punkti | Uzdevumi bankā | Noklusējumā audzēknim |
|---|---:|---:|---:|
| 1. Pamatjēdzieni un riska apstrāde | 12 | 8 | 6 |
| 2. ISO/IEC 27001 un ISMS | 15 | 9 | 6 |
| 3. NIST kiberdrošības ietvars (CSF 2.0) | 15 | 9 | 6 |
| 4. OWASP Top 10:2025 | 18 | 10 | 6 |
| 5. Riska vērtēšana 3×3 matricā | 25 | 7 | 5 |
| 6. Pamatošana un skaidrošana | 15 | 6 | 4 |
| **Kopā** | **100** | **49** | **33** |

## Daļējā vērtēšana

- **Viena atbilde, CIA kombinācija:** pilni punkti vai 0.
- **Vairākas atbildes:** pilni punkti tikai par precīzu kopu; citādi maks. 50 % ar sodu par katru nepareizu atzīmi — „atzīmēt visu” dod ≈ 0.
- **Pāri, grupēšana, CIA matrica, pierādījumi:** proporcionāli pareizajām rindām.
- **Izvēlies + pamato, kontroles 2 dimensijas:** 50 % + 50 %.
- **Riska vērtēšana 3×3:** 25 % varbūtība, 25 % ietekme, 25 % riska līmenis, 25 % apstrādes veids.
- **Skaidrojumi (6. bloks):** vērtē pedagogs pēc kritērijiem; līdz tam rezultāts ir provizorisks.

## Diagnosticētās tipiskās kļūdas

| Kods | Kļūda | Skaidrojums audzēknim |
|---|---|---|
| `THREAT_VULN` | Draudu sajauc ar ievainojamību | Drauds ir cēlonis (uzbrucējs, ļaunatūra, ugunsgrēks); ievainojamība ir vājums, ko drauds izmanto (neatjaunināta programma, kopīga parole, atvērts ports). |
| `RISK_INCIDENT` | Risku sajauc ar incidentu | Risks ir iespējams nākotnes notikums (varbūtība × ietekme). Incidents jau ir noticis un apdraudējis vai pārkāpis drošību. |
| `TREAT_MIX` | Sajauc riska apstrādes veidus | Mazināt = ieviest kontroles; pārnest = nodot vai dalīt risku ar citu pusi (pakalpojuma sniedzējs, apdrošināšana); izvairīties = atteikties no darbības; pieņemt = apzināti neko nedarīt, bet uzraudzīt. |
| `ISO_NIST` | Jauc ISO/IEC 27001 ar NIST CSF | ISO/IEC 27001 ir starptautisks standarts ar prasībām ISMS, pēc kura organizāciju var sertificēt. NIST CSF ir brīvprātīgs ietvars ar 6 funkcijām; sertifikācijas pēc tā nav. |
| `OWASP_STANDARD` | OWASP Top 10 uzskata par pārvaldības standartu vai sertifikātu | OWASP Top 10 ir informatīvs (awareness) dokuments par biežākajiem tīmekļa lietotņu drošības riskiem izstrādātājiem. Tas nav sertificējams standarts un nav pārvaldības sistēma. |
| `ISO_THEME` | Jauc ISO/IEC 27001 A pielikuma kontroļu tēmas | 2022. gada versijā ir 4 tēmas: organizatoriskās (politikas, piegādātāji, procesi), cilvēku (apmācība, līgumi ar darbiniekiem), fiziskās (telpas, iekārtas) un tehnoloģiskās (šifrēšana, ļaunatūras aizsardzība, žurnāli). |
| `PDCA_MIX` | Jauc PDCA cikla posmus | Plan = noteikt mērķus un novērtēt riskus; Do = ieviest kontroles; Check = mērīt, uzraudzīt, iekšējais audits; Act = koriģējošās darbības un uzlabojumi. |
| `CSF_PROTECT_DETECT` | Jauc NIST funkcijas Protect un Detect | Protect novērš vai ierobežo incidentu (MFA, apmācība, šifrēšana). Detect pamana, ka kaut kas notiek (uzraudzība, brīdinājumi, anomāliju meklēšana žurnālos). |
| `CSF_RESPOND_RECOVER` | Jauc NIST funkcijas Respond un Recover | Respond — rīcība incidenta laikā: ierobežot, analizēt, ziņot. Recover — atjaunot darbību pēc incidenta: rezerves kopijas, sistēmu atjaunošana, saziņa par atjaunošanu. |
| `CSF_GOVERN_IDENTIFY` | Jauc NIST funkcijas Govern un Identify | Govern — stratēģija, lomas, atbildība, politikas un piegādātāju prasības. Identify — saprast, kas mums ir un kādi ir riski: aktīvu inventarizācija un riska novērtēšana. |
| `OWASP_AUTH_ACCESS` | Jauc autentifikācijas kļūmes (A07) ar piekļuves kontroles kļūmēm (A01) | A07: sistēma nepārbauda pietiekami, KAS tu esi (vāja parole, nav MFA, nav mēģinājumu ierobežojuma). A01: lietotājs ir pieslēdzies, bet var piekļūt tam, kas viņam NAV atļauts (cita lietotāja dati, administratora funkcijas). |
| `OWASP_MISCONF_SUPPLY` | Jauc nepareizu konfigurāciju (A02) ar piegādes ķēdes kļūmēm (A03) | A02: paša iestatījumi ir nedroši (noklusējuma paroles, lieki pakalpojumi, kļūdu lapas ar detaļām). A03: problēma ir izmantotajās komponentēs — novecojušas vai ievainojamas bibliotēkas, inficētas atkarības, neuzticami avoti. |
| `LIK_IMP_SWAP` | Sajauc varbūtību ar ietekmi | Varbūtība atbild uz jautājumu „cik ticami tas notiks?”, ietekme — „cik liels būs kaitējums, ja notiks?”. Vērtē tās atsevišķi. |
| `RISK_ARITH` | Riska līmenis neatbilst paša izvēlētajai varbūtībai × ietekmei | Riska līmenis = varbūtība × ietekme. 1–2 ir zems, 3–4 vidējs, 6–9 augsts risks. Pārbaudi reizinājumu un robežas. |
| `TREAT_ACCEPT_HIGH` | Vidēju vai augstu risku pieņem bez pasākumiem | Pieņemt bez pasākumiem parasti drīkst tikai zemus riskus, kas atbilst organizācijas riska apetītei. Vidēji un augsti riski jāmazina, jāpārnes vai no tiem jāizvairās. |

## 1. Pamatjēdzieni un riska apstrāde (12 punkti)

### J01 — Savieno pārus · līmenis: definēt · vienmēr iekļauts

Savieno katru jēdzienu ar atbilstošo definīciju. Viena definīcija ir lieka.

- **Aktīvs (asset)** → Jebkas, kam organizācijai ir vērtība: dati, iekārtas, programmatūra, cilvēki, reputācija.
- **Drauds (threat)** → Potenciāls nevēlama notikuma cēlonis, piem., uzbrucējs, ļaunatūra vai ugunsgrēks.
- **Ievainojamība (vulnerability)** → Vājums sistēmā, procesā vai konfigurācijā, ko drauds var izmantot.
- **Risks (risk)** → Iespējama kaitējuma raksturojums: varbūtības un ietekmes kombinācija.
- **Kontrole (control)** → Pasākums, kas samazina risku (tehnisks, organizatorisks vai fizisks).
- **Incidents (incident)** → Jau noticis notikums, kas apdraudējis vai pārkāpis informācijas drošību.

**Pamatojums:** Aktīvs ir tas, ko aizsargājam; drauds — cēlonis; ievainojamība — vājums; risks — varbūtība × ietekme; kontrole — pasākums riska samazināšanai; incidents — jau noticis notikums. Liekā definīcija nav drošības jēdziens.

### J02 — Viena pareizā atbilde · līmenis: atšķirt

LVM sistēmai divus gadus nebija uzstādīti drošības atjauninājumi, un tajā bija publiski zināma kļūda. Kā sauc šo sistēmas stāvokli?

**Pareizi:** Ievainojamība

**Pamatojums:** Neatjaunināta sistēma ar zināmu kļūdu ir vājums — ievainojamība. Drauds būtu uzbrucējs, kas šo vājumu izmanto.

### J03 — Viena pareizā atbilde · līmenis: atšķirt

Ārvalstu izspiedējvīrusu grupējums automātiski skenē internetu, meklējot neatjauninātas sistēmas. Kas ir šis grupējums riska vērtēšanas izpratnē?

**Pareizi:** Drauds (draudu avots)

**Pamatojums:** Uzbrucējs ir draudu avots — tas var izmantot ievainojamību un radīt kaitējumu aktīviem.

### J04 — Viena pareizā atbilde · līmenis: piemērot

Augustā uzbrucējs ieguva CSDD maksājumu kvīšu datus par aptuveni 1,2 miljoniem cilvēku. Kā sauc šo notikumu?

**Pareizi:** Drošības incidents

**Pamatojums:** Notikums jau ir noticis un pārkāpis konfidencialitāti — tas ir drošības incidents. Risks raksturo iespējamu notikumu nākotnē.

### J05 — Viena pareizā atbilde · līmenis: definēt

Skolas vadība nolemj: „Riskus ar līmeni 1–2 pieņemam bez papildu pasākumiem, bet riski ar līmeni 6–9 jānovērš mēneša laikā.” Kā sauc šo lēmumu par to, cik lielu risku organizācija ir gatava pieņemt?

**Pareizi:** Riska apetīte (riska pieņemšanas kritēriji)

**Pamatojums:** Šis vadības lēmums ir riska apetīte jeb riska pieņemšanas kritēriji: tie nosaka, kāds riska līmenis organizācijai ir pieņemams un kad jārīkojas.

### J06 — Viena pareizā atbilde · līmenis: piemērot

Pēc tam, kad skola ieviesa daudzfaktoru autentifikāciju, konta pārņemšanas risks samazinājās no 9 uz 3, taču pilnībā nepazuda. Kā sauc šo atlikušo 3?

**Pareizi:** Atlikušais risks (residual risk)

**Pamatojums:** Risks, kas paliek pēc kontroļu ieviešanas, ir atlikušais risks. Vadībai tas jāapzinās un jāpieņem vai jāmazina tālāk.

### J07 — Grupēšana (vilkšana vai izvēlne) · līmenis: atšķirt

Sagrupē kartītes: kas ir aktīvs, kas drauds, kas ievainojamība un kas kontrole? Datorā vari vilkt kartīti uz grupu vai izmantot izvēlni.

- Skolēnu atzīmju datubāze → **Aktīvs**
- Ugunsgrēks serveru telpā → **Drauds**
- Visi skolotāji lieto vienu kopīgu paroli → **Ievainojamība**
- Daudzfaktoru autentifikācija → **Kontrole**
- Pikšķerēšanas e-pastu kampaņa → **Drauds**
- Spraudnis, kas divus gadus nav atjaunināts → **Ievainojamība**
- Skolas reputācija → **Aktīvs**
- Pārbaudītas rezerves kopijas → **Kontrole**

**Pamatojums:** Aktīvi ir tas, kam ir vērtība (dati, reputācija). Draudi ir cēloņi (ugunsgrēks, pikšķerēšana). Ievainojamības ir vājumi (kopīga parole, neatjaunināts spraudnis). Kontroles samazina risku (MFA, rezerves kopijas).

### J08 — Savieno pārus · līmenis: definēt

Savieno katru riska apstrādes veidu ar piemēru.

- **Mazināt (mitigate)** → Visiem kontiem ievieš MFA un regulāri atjaunina programmatūru.
- **Pārnest / dalīt (transfer)** → E-pasta serveri vairs neuztur paši, bet nodod profesionālam pakalpojuma sniedzējam ar līgumā noteiktu darbspēju.
- **Izvairīties (avoid)** → Atsakās no nepārbaudīta tiešsaistes rīka un izmanto skolas oficiālo platformu.
- **Pieņemt (accept)** → Zemu risku dokumentē, vadība to apstiprina un reizi gadā pārskata.

**Pamatojums:** Mazināt nozīmē ieviest kontroles; pārnest — nodot risku citai pusei (pakalpojuma sniedzējam, apdrošinātājam); izvairīties — atteikties no darbības; pieņemt — apzināti neko nedarīt, bet uzraudzīt.

## 2. ISO/IEC 27001 un ISMS (15 punkti)

### I01 — Viena pareizā atbilde · līmenis: definēt

Kas ir ISO/IEC 27001?

**Pareizi:** Starptautisks standarts ar prasībām informācijas drošības pārvaldības sistēmai (ISMS): tās izveidei, ieviešanai, uzturēšanai un nepārtrauktai uzlabošanai

**Pamatojums:** ISO/IEC 27001 nosaka prasības ISMS. Tīmekļa lietotņu risku saraksts ir OWASP Top 10, bet ietvars ar sešām funkcijām — NIST CSF 2.0.

### I02 — Viena pareizā atbilde · līmenis: atpazīt

Cik kontroļu un tēmu ir ISO/IEC 27001:2022 A pielikumā?

**Pareizi:** 93 kontroles 4 tēmās

**Pamatojums:** 2022. gada versijā ir 93 kontroles 4 tēmās: organizatoriskās, cilvēku, fiziskās un tehnoloģiskās. 114 kontroles 14 grupās bija 2013. gada versijā.

### I03 — Grupēšana (vilkšana vai izvēlne) · līmenis: atšķirt · vienmēr iekļauts

Kurai ISO/IEC 27001:2022 A pielikuma tēmai pieder katra kontrole?

- Vadības apstiprināta informācijas drošības politika → **Organizatoriskās kontroles**
- Ikgadēja darbinieku drošības apmācība → **Cilvēku kontroles**
- Piekļuves kartes serveru telpai → **Fiziskās kontroles**
- Datu šifrēšana (kriptogrāfijas izmantošana) → **Tehnoloģiskās kontroles**
- Drošības prasības līgumos ar IT piegādātājiem → **Organizatoriskās kontroles**
- Aizsardzība pret ļaunatūru → **Tehnoloģiskās kontroles**
- „Tīrs galds un tukšs ekrāns” darba vietās → **Fiziskās kontroles**
- Konfidencialitātes līgums, ko paraksta jauns darbinieks → **Cilvēku kontroles**

**Pamatojums:** Politika un piegādātāju prasības ir organizatoriskās kontroles; apmācība un darbinieku konfidencialitātes līgumi — cilvēku kontroles; piekļuves kartes un „tīrs galds” — fiziskās; šifrēšana un ļaunatūras aizsardzība — tehnoloģiskās.

### I04 — Viena pareizā atbilde · līmenis: piemērot

ISMS darbojas pēc PDCA cikla. Kurā posmā notiek iekšējais audits, kas pārbauda, vai ieviestās kontroles darbojas?

**Pareizi:** Check — pārbaudīt

**Pamatojums:** Mērīšana, uzraudzība un iekšējais audits ir Check posms.

### I05 — Viena pareizā atbilde · līmenis: piemērot

Iekšējais audits atklāja, ka paroļu politika netiek ievērota. Vadība ievieš koriģējošu darbību un pārstrādā procedūru. Kurš PDCA posms tas ir?

**Pareizi:** Act — rīkoties (uzlabot)

**Pamatojums:** Koriģējošās darbības un uzlabojumi pēc audita rezultātiem ir Act posms.

### I06 — Viena pareizā atbilde · līmenis: definēt

Kas ir piemērojamības paziņojums (Statement of Applicability, SoA)?

**Pareizi:** Dokuments, kurā norāda, kuras A pielikuma kontroles organizācija piemēro, kuras ne un kāpēc

**Pamatojums:** SoA sasaista riska novērtējumu ar izvēlētajām kontrolēm un pamato, kāpēc kāda kontrole nav piemērota.

### I07 — Viena pareizā atbilde · līmenis: atšķirt

Ko nozīmē, ka uzņēmums ir sertificēts pēc ISO/IEC 27001?

**Pareizi:** Neatkarīga sertifikācijas institūcija auditā ir apstiprinājusi, ka uzņēmuma ISMS atbilst standarta prasībām

**Pamatojums:** Sertifikāts apliecina, ka pārvaldības sistēma atbilst prasībām. Tas negarantē, ka incidenti nenotiks, un kontroles izvēlas pēc riska novērtējuma.

### I08 — Vairākas pareizās atbildes · līmenis: atpazīt

Kuras no šīm ir ISO/IEC 27001 prasības ISMS? Atzīmē visas pareizās.

**Pareizi (jāatzīmē visi):**
- Informācijas drošības risku novērtēšana un apstrāde
- Vadības apņemšanās un noteiktas atbildības
- Regulārs iekšējais audits
- Nepārtraukta uzlabošana

**Pamatojums:** Standarts prasa riska vērtēšanu un apstrādi, vadības iesaisti, iekšējo auditu un nepārtrauktu uzlabošanu. Tas nenosaka konkrētus produktus un negarantē, ka incidentu nebūs.

### I09 — Izvēlies + pamato · līmenis: pamatot

Neliela skola ievieš ISMS pēc ISO/IEC 27001. Vai tai obligāti jāievieš visas 93 A pielikuma kontroles?

**Izvēle:** Nē, ne obligāti visas
**Pamatojums:** Kontroles izvēlas pēc riska novērtējuma, un SoA pamato, kāpēc kāda kontrole netiek piemērota.

**Pamatojums:** ISO/IEC 27001 ir uz risku balstīts. Organizācija izvēlas atbilstošās kontroles un piemērojamības paziņojumā pamato izņēmumus.

## 3. NIST kiberdrošības ietvars (CSF 2.0) (15 punkti)

### N01 — Viena pareizā atbilde · līmenis: atpazīt

Cik funkciju ir NIST CSF 2.0, un kura no tām ir jauna salīdzinājumā ar 1.1 versiju?

**Pareizi:** 6 funkcijas, jaunā ir Govern

**Pamatojums:** CSF 2.0 (2024) pievienoja Govern funkciju, kas aptver stratēģiju, lomas, politikas un piegādes ķēdes risku pārvaldību. Tagad ir 6 funkcijas: GV, ID, PR, DE, RS, RC.

### N02 — Grupēšana (vilkšana vai izvēlne) · līmenis: piemērot · vienmēr iekļauts

Kurai NIST CSF 2.0 funkcijai atbilst katra darbība?

- Vadība apstiprina kiberdrošības stratēģiju un sadala atbildību → **Govern (GV) — pārvaldīt**
- Tiek sastādīts visu serveru, datoru un lietotņu saraksts → **Identify (ID) — identificēt**
- Darbiniekiem tiek ieviesta daudzfaktoru autentifikācija → **Protect (PR) — aizsargāt**
- Uzraudzības sistēma brīdina par neparastām pieslēgšanās reizēm naktī → **Detect (DE) — atklāt**
- Inficēto datoru atvieno no tīkla un par incidentu ziņo Cert.lv → **Respond (RS) — reaģēt**
- Sistēmas tiek atjaunotas no pārbaudītām rezerves kopijām → **Recover (RC) — atjaunot**

**Pamatojums:** Govern — stratēģija un atbildība; Identify — aktīvu un risku apzināšana; Protect — aizsardzība (MFA); Detect — pamanīšana (brīdinājumi); Respond — rīcība incidenta laikā (izolēšana, ziņošana); Recover — atjaunošana.

### N03 — Viena pareizā atbilde · līmenis: piemērot

Pēc uzbrukuma konstatēšanas LVM drošības apsvērumu dēļ atslēdza ārējās sistēmas un sāka sadarbību ar Cert.lv. Kurai CSF funkcijai atbilst šī rīcība?

**Pareizi:** Respond (RS) — reaģēt

**Pamatojums:** Uzbrukuma ierobežošana un sadarbība ar Cert.lv incidenta laikā ir Respond.

### N04 — Viena pareizā atbilde · līmenis: piemērot

CSDD speciālisti pamanīja neparastu aktivitāti sistēmā un tā atklāja uzbrukumu. Kurai CSF funkcijai atbilst šī spēja?

**Pareizi:** Detect (DE) — atklāt

**Pamatojums:** Anomāliju pamanīšana un uzbrukuma konstatēšana ir Detect.

### N05 — Viena pareizā atbilde · līmenis: piemērot

CSDD lietotne med.csdd.lv nebija iekļauta IT partnera uzraudzības līgumā, tāpēc neviens neuzraudzīja tās žurnālus. Kura CSF funkcija ietver visu sistēmu un lietotņu apzināšanu (inventarizāciju), lai zinātu, kas jāaizsargā?

**Pareizi:** Identify (ID) — identificēt

**Pamatojums:** Aktīvu pārvaldība un inventarizācija ir Identify. Ja organizācija nezina, kādas lietotnes tai ir, tā nevar tās aizsargāt un uzraudzīt.

### N06 — Viena pareizā atbilde · līmenis: atšķirt

Kurš apgalvojums par NIST CSF ir pareizs?

**Pareizi:** Tas ir brīvprātīgs ietvars, ko var izmantot jebkura organizācija; sertifikācijas pēc tā nav

**Pamatojums:** NIST CSF ir brīvprātīgs ietvars. Sertificēt organizāciju var pēc ISO/IEC 27001, nevis pēc NIST CSF.

### N07 — Viena pareizā atbilde · līmenis: piemērot

Pēc izspiedējvīrusa uzbrukuma uzņēmums atjauno sistēmas no rezerves kopijām un informē klientus par atjaunošanas gaitu. Kura CSF funkcija tā ir?

**Pareizi:** Recover (RC) — atjaunot

**Pamatojums:** Darbības atjaunošana un saziņa par atjaunošanu ir Recover.

### N08 — Viena pareizā atbilde · līmenis: piemērot

Valde nosaka, kurš atbild par kiberdrošību, un apstiprina drošības prasības visiem IT piegādātājiem. Kura CSF funkcija tā ir?

**Pareizi:** Govern (GV) — pārvaldīt

**Pamatojums:** Lomas, atbildība, politikas un piegādes ķēdes riska pārvaldība ir Govern.

### N09 — Viena pareizā atbilde · līmenis: definēt

Kas NIST CSF ir organizācijas profils (Current Profile un Target Profile)?

**Pareizi:** Pašreizējā un vēlamā kiberdrošības stāvokļa apraksts, lai redzētu nepilnības un plānotu uzlabojumus

**Pamatojums:** Salīdzinot pašreizējo profilu ar mērķa profilu, organizācija redz, kur ir nepilnības, un plāno, kurus uzlabojumus ieviest vispirms.

## 4. OWASP Top 10:2025 (18 punkti)

### O01 — Viena pareizā atbilde · līmenis: atpazīt

Kura kategorija ir 1. vietā OWASP Top 10:2025?

**Pareizi:** A01 Broken Access Control — bojāta piekļuves kontrole

**Pamatojums:** Broken Access Control saglabāja 1. vietu, un tajā 2025. gadā iekļauts arī SSRF.

### O02 — Vairākas pareizās atbildes · līmenis: atpazīt

Kuras divas kategorijas OWASP Top 10:2025 ir pilnīgi jaunas? Atzīmē abas.

**Pareizi (jāatzīmē visi):**
- A03 Software Supply Chain Failures — piegādes ķēdes kļūmes
- A10 Mishandling of Exceptional Conditions — izņēmuma situāciju nepareiza apstrāde

**Pamatojums:** Jaunas ir A03 Software Supply Chain Failures (paplašināta agrākā kategorija par novecojušām komponentēm) un A10 Mishandling of Exceptional Conditions.

### O03 — Savieno pārus · līmenis: piemērot · vienmēr iekļauts

Nosaki, kurai OWASP Top 10:2025 kategorijai atbilst katra situācija.

- **E-klasē nomainot adresē ?id=1045 uz ?id=1046, skolēns redz cita skolēna atzīmes** → A01 Broken Access Control — bojāta piekļuves kontrole
- **Pieteikšanās laukā ievadot ' OR '1'='1, var ienākt bez paroles** → A05 Injection — injekcija
- **Serverim pēc uzstādīšanas palicis lietotājs admin/admin, un kļūdu lapas rāda programmatūras versijas** → A02 Security Misconfiguration — nedroša konfigurācija
- **Izstrādātāji izmantoja bibliotēku, kurā uzbrucējs bija iepludinājis ļaunprātīgu kodu** → A03 Software Supply Chain Failures — piegādes ķēdes kļūmes
- **Ja maksājumu serviss nestrādā, e-veikals kļūdas gadījumā vienkārši apstiprina pasūtījumu bez samaksas** → A10 Mishandling of Exceptional Conditions — izņēmuma situāciju nepareiza apstrāde

**Pamatojums:** Galvenais jautājums ir: kas tieši nogāja greizi? Cita lietotāja dati — piekļuves kontrole (A01); ievade kļūst par komandu — injekcija (A05); paša iestatījumi — konfigurācija (A02); ārēja komponente — piegādes ķēde (A03); kļūdas apstrāde „atver durvis” — A10.

### O04 — Viena pareizā atbilde · līmenis: definēt

Kas ir OWASP Top 10?

**Pareizi:** Informatīvs dokuments par biežākajiem un nopietnākajiem tīmekļa lietotņu drošības riskiem, kas paredzēts izstrādātājiem un drošības speciālistiem

**Pamatojums:** OWASP Top 10 ir izpratnes (awareness) dokuments tīmekļa lietotņu drošībai. Tas nav ne sertificējams standarts, ne ISMS.

### O05 — Viena pareizā atbilde · līmenis: piemērot

Pieņemsim, ka uzbrucējs ieguva piekļuvi lietotnei, automātiski izmēģinot tūkstošiem nopludinātu paroļu, jo lietotnē nebija ne daudzfaktoru autentifikācijas, ne mēģinājumu ierobežojuma. Kura OWASP kategorija tā ir?

**Pareizi:** A07 Authentication Failures — autentifikācijas kļūmes

**Pamatojums:** Sistēma nepietiekami pārbaudīja, KAS pieslēdzas (nav MFA, nav ierobežojuma) — tā ir autentifikācijas kļūme A07.

### O06 — Viena pareizā atbilde · līmenis: piemērot

LVM uzbrukums notika caur sistēmu, kurā divus gadus nebija atjaunināta programmatūra ar publiski zināmu ievainojamību. Kurai OWASP Top 10:2025 kategorijai tas visvairāk atbilst?

**Pareizi:** A03 Software Supply Chain Failures — piegādes ķēdes kļūmes

**Pamatojums:** 2025. gadā novecojušas un ievainojamas komponentes ietilpst A03 Software Supply Chain Failures.

### O07 — Viena pareizā atbilde · līmenis: piemērot

IT partnerim nebija piekļuves lietotnes žurnālfailiem, tāpēc uzbrukumu nevarēja pamanīt un brīdināt par to. Kura OWASP kategorija tā ir?

**Pareizi:** A09 Security Logging & Alerting Failures — žurnalēšanas un brīdināšanas kļūmes

**Pamatojums:** Ja notikumi netiek žurnalēti, uzraudzīti un par tiem netiek brīdināts, tā ir A09 Security Logging & Alerting Failures.

### O08 — Viena pareizā atbilde · līmenis: piemērot

Lietotāju paroles datubāzē glabājas atklātā tekstā, un dati starp lietotni un serveri tiek sūtīti pa HTTP bez šifrēšanas. Kura OWASP kategorija tā ir?

**Pareizi:** A04 Cryptographic Failures — kriptogrāfijas kļūmes

**Pamatojums:** Šifrēšanas un jaukšanas trūkums vai nepareiza izmantošana ir A04 Cryptographic Failures.

### O09 — Viena pareizā atbilde · līmenis: atšķirt

Paroles atjaunošana tīmekļa vietnē ir veidota tā, ka pietiek atbildēt uz jautājumu „Kāds ir tavas mātes pirmslaulību uzvārds?”. Kods ir uzrakstīts bez kļūdām, bet pats process ir nedrošs. Kura OWASP kategorija tā ir?

**Pareizi:** A06 Insecure Design — nedrošs dizains

**Pamatojums:** Ja problēma ir pašā procesa vai arhitektūras plānā, nevis koda kļūdā, tas ir A06 Insecure Design.

### O10 — Viena pareizā atbilde · līmenis: piemērot

Skolas foruma komentāru laukā kāds ievadīja <script> kodu, kas tagad izpildās katra apmeklētāja pārlūkā. Kura OWASP kategorija tā ir?

**Pareizi:** A05 Injection — injekcija

**Pamatojums:** Starpvietņu skriptošana (XSS) ir injekcijas veids: lietotāja ievade tiek izpildīta kā kods. OWASP to iekļauj A05 Injection.

## 5. Riska vērtēšana 3×3 matricā (25 punkti)

### R01 — Riska vērtēšana 3×3 matricā · līmenis: piemērot

**Neatjaunināts mājaslapas spraudnis**

> Skolas mājaslapā izmantots spraudnis, kas nav atjaunināts divus gadus. Tā ievainojamība internetā tiek aktīvi izmantota.
> Lapā ir tikai publiska informācija, bet uzlaušanas gadījumā tajā var parādīties svešs saturs, kas kaitēs skolas reputācijai.

- **Varbūtība:** 3 — Ievainojamība tiek aktīvi izmantota — varbūtība augsta (3).
- **Ietekme:** 2 — Dati ir publiski, bet cieš reputācija — ietekme vidēja (2).
- **Riska līmenis:** 3 × 2 = 6 → Augsts (6–9)
- **Apstrāde:** Mazināt — ieviest kontroles, kas samazina varbūtību vai ietekmi — Spraudni var vienkārši atjaunināt vai nomainīt — risks jāmazina.

**Pamatojums:** 3 × 2 = 6, augsts risks. Labākā rīcība ir mazināt risku: atjaunināt vai nomainīt spraudni un ieviest regulāru atjaunināšanu.

### R02 — Riska vērtēšana 3×3 matricā · līmenis: piemērot

**Kopīga skolotāju parole**

> Visi skolotāji skolvadības sistēmā lieto vienu kopīgu paroli „Skola2026”. Sistēmā ir 600 skolēnu personas dati un atzīmes.
> Paroli zina arī daži skolēni.

- **Varbūtība:** 3 — Paroli jau zina nepiederošas personas — varbūtība augsta (3).
- **Ietekme:** 3 — Apdraudēti 600 skolēnu personas dati un atzīmju integritāte — ietekme augsta (3).
- **Riska līmenis:** 3 × 3 = 9 → Augsts (6–9)
- **Apstrāde:** Mazināt — ieviest kontroles, kas samazina varbūtību vai ietekmi — Jāievieš individuāli konti, stipras paroles un MFA — risks jāmazina.

**Pamatojums:** 3 × 3 = 9, augstākais iespējamais risks. Pieņemt to nedrīkst; jāievieš individuāli konti, MFA un piekļuves tiesību pārskatīšana.

### R03 — Riska vērtēšana 3×3 matricā · līmenis: piemērot

**Serveru telpa bez ugunsdzēsības sistēmas**

> Serveru telpā nav automātiskās ugunsdzēšanas sistēmas, taču ēkā 20 gadu laikā nav bijis ugunsgrēka.
> Serverī glabājas skolas grāmatvedība. Rezerves kopijas reizi nedēļā tiek saglabātas mākonī.

- **Varbūtība:** 1 — 20 gados nav bijis ugunsgrēka — varbūtība zema (1).
- **Ietekme:** 2 — Rezerves kopijas ir, bet var zaudēt līdz nedēļas datiem un darbs uz laiku apstāsies — ietekme vidēja (2).
- **Riska līmenis:** 1 × 2 = 2 → Zems (1–2)
- **Apstrāde:** Pieņemt — apzināti pieņemt un uzraudzīt — Zems risks, ko jau mazina rezerves kopijas — to var pieņemt un uzraudzīt.

**Pamatojums:** 1 × 2 = 2, zems risks. To var dokumentēt, pieņemt un periodiski pārskatīt, jo rezerves kopijas jau samazina ietekmi.

### R04 — Riska vērtēšana 3×3 matricā · līmenis: piemērot

**E-pasta serveris, ko uztur viens cilvēks**

> Skolas e-pasta serveri uztur viens IT skolotājs ar nepilnu slodzi. Pēdējā gadā serveris divas reizes nebija pieejams pa pusdienai, jo nebija, kas to salabo.
> Dati netika zaudēti, bet skolotāji nevarēja sazināties ar vecākiem. Skolai nav naudas pieņemt darbā vēl vienu IT speciālistu.

- **Varbūtība:** 2 — Kļūmes notiek reizēm — varbūtība vidēja (2).
- **Ietekme:** 2 — Darbs traucēts, bet dati nav zaudēti — ietekme vidēja (2).
- **Riska līmenis:** 2 × 2 = 4 → Vidējs (3–4)
- **Apstrāde:** Pārnest (dalīt) — nodot pakalpojuma sniedzējam vai apdrošināt — Skolai trūkst resursu pašai uzturēt serveri, tāpēc e-pastu var nodot pakalpojuma sniedzējam ar līgumā noteiktu darbspēju.

**Pamatojums:** 2 × 2 = 4, vidējs risks. Piemērotākais ir pārnest risku profesionālam e-pasta pakalpojuma sniedzējam.

### R05 — Riska vērtēšana 3×3 matricā · līmenis: piemērot

**Nepārbaudīts tiešsaistes rīks**

> Skolotājs vēlas, lai skolēni viktorīnas reģistrācijai augšupielādē savu personas kodu un ID kartes foto nezināmā bezmaksas tiešsaistes rīkā ārpus ES, kuram nav privātuma politikas.
> Par incidentiem šajā rīkā nekas nav zināms. Tieši tādu pašu viktorīnu var izveidot arī skolas oficiālajā platformā.

- **Varbūtība:** 2 — Nav zināms, kur un kā dati tiek glabāti — varbūtība vidēja (2).
- **Ietekme:** 3 — Tiek nodoti nepilngadīgo personas kodi un dokumentu attēli — ietekme augsta (3).
- **Riska līmenis:** 2 × 3 = 6 → Augsts (6–9)
- **Apstrāde:** Izvairīties — atteikties no riskantās darbības — Rīks nav vajadzīgs, jo ir droša alternatīva — no riskantās darbības jāizvairās.

**Pamatojums:** 2 × 3 = 6, augsts risks. Labākā rīcība ir izvairīties: neizmantot šo rīku un viktorīnu veidot skolas oficiālajā platformā.

### R06 — Riska vērtēšana 3×3 matricā · līmenis: piemērot

**Nešifrēti klēpjdatori**

> Skolotāji nēsā skolas klēpjdatorus uz mājām. Datoru diski nav šifrēti.
> Pēdējos trīs gados ir pazaudēti divi datori. Datoros glabājas skolēnu vērtējumi un daļā arī personas dati.

- **Varbūtība:** 2 — Datori ir pazaudēti reizēm — varbūtība vidēja (2).
- **Ietekme:** 3 — Pazaudētā datorā var nolasīt skolēnu personas datus — ietekme augsta (3).
- **Riska līmenis:** 2 × 3 = 6 → Augsts (6–9)
- **Apstrāde:** Mazināt — ieviest kontroles, kas samazina varbūtību vai ietekmi — Disku šifrēšana un attālināta bloķēšana būtiski samazina ietekmi — risks jāmazina.

**Pamatojums:** 2 × 3 = 6, augsts risks. Jāmazina: jāieslēdz disku šifrēšana, ekrāna bloķēšana un, ja iespējams, attālināta datora bloķēšana.

### R07 — Riska vērtēšana 3×3 matricā · līmenis: piemērot

**Skolas kafejnīcas kases sistēma**

> Skolas kafejnīcas kases sistēma pēdējo piecu gadu laikā nav strādājusi vienu reizi uz pusstundu.
> Ja tā nestrādā, var pieņemt skaidru naudu. Sistēmā nav personas datu.

- **Varbūtība:** 1 — Piecos gados viena īsa kļūme — varbūtība zema (1).
- **Ietekme:** 1 — Ir vienkāršs aizvietotājs, personas dati nav skarti — ietekme zema (1).
- **Riska līmenis:** 1 × 1 = 1 → Zems (1–2)
- **Apstrāde:** Pieņemt — apzināti pieņemt un uzraudzīt — Ļoti zems risks — to var pieņemt un uzraudzīt.

**Pamatojums:** 1 × 1 = 1, zems risks. Papildu pasākumi izmaksātu vairāk nekā iespējamais kaitējums, tāpēc risku pieņem.

## 6. Pamatošana un skaidrošana (15 punkti)

### E01 — Skaidrojums (vērtē pedagogs) · līmenis: pamatot · vienmēr iekļauts

Izskaidro, kam paredzēts ISO/IEC 27001, NIST CSF un OWASP Top 10 un kā tie var papildināt viens otru vienā organizācijā. (4–6 teikumi)

**Vērtēšanas kritēriji:**
- Pilns punktu skaits: pareizi raksturoti visi trīs — ISO/IEC 27001 kā sertificējams ISMS standarts, NIST CSF kā brīvprātīgs ietvars ar 6 funkcijām, OWASP Top 10 kā tīmekļa lietotņu risku saraksts izstrādātājiem — un parādīts, kā tos lieto kopā.
- Apmēram puse punktu: divi raksturoti pareizi vai nav parādīta sasaiste.
- Mazāk: pareizi raksturots tikai viens vai atbilde ir vispārīga.

**Pamatojums:** Paraugs: ISO/IEC 27001 nosaka, kā organizācija pārvalda informācijas drošību (ISMS, riska vērtēšana, kontroles), un to var sertificēt. NIST CSF palīdz strukturēt un novērtēt kiberdrošības darbības sešās funkcijās (GV, ID, PR, DE, RS, RC). OWASP Top 10 palīdz izstrādātājiem izvairīties no biežākajām tīmekļa lietotņu kļūdām. Kopā: ISMS nosaka risku pārvaldību, CSF palīdz novērtēt pašreizējo un mērķa stāvokli, bet OWASP konkretizē, kā aizsargāt pašu izstrādātās lietotnes.

### E02 — Skaidrojums (vērtē pedagogs) · līmenis: pamatot · vienmēr iekļauts

Skolā visi skolotāji lieto vienu kopīgu paroli skolvadības sistēmā (risks 3 × 3 = 9). Piedāvā vismaz trīs konkrētus pasākumus un paskaidro, kā pēc tiem mainītos varbūtība un ietekme un kāds būtu atlikušais risks matricā. (4–6 teikumi)

**Vērtēšanas kritēriji:**
- Pilns punktu skaits: 3 piemēroti pasākumi (piem., individuāli konti, MFA, paroļu politika, tiesību pārskatīšana, žurnalēšana un uzraudzība) un pamatots jaunais vērtējums, piem., 1 × 3 = 3 (vidējs).
- Apmēram puse punktu: pasākumi ir piemēroti, bet nav pārvērtēta varbūtība un ietekme, vai pasākumu ir mazāk par 3.
- Mazāk: pasākumi ir vispārīgi vai nepiemēroti.

**Pamatojums:** Paraugs: ievieš individuālus kontus, MFA un paroļu politiku, pārskata piekļuves tiesības un ieslēdz pieslēgšanās žurnālus. Varbūtība samazinās no 3 uz 1, jo nozagta parole vairs nepietiek. Ietekme paliek 3, jo dati joprojām ir sensitīvi. Atlikušais risks ir 1 × 3 = 3 (vidējs), un vadībai tas jāapstiprina.

### P01 — Izvēlies + pamato · līmenis: pamatot

Uzņēmums grib klientiem pierādīt, ka informācijas drošība tiek pārvaldīta sistemātiski, un saņemt neatkarīgu apliecinājumu. Kuru ietvaru izvēlēties?

**Izvēle:** ISO/IEC 27001
**Pamatojums:** Tikai pēc ISO/IEC 27001 neatkarīga institūcija var veikt sertifikācijas auditu un izsniegt sertifikātu.

**Pamatojums:** Neatkarīgu apliecinājumu dod ISO/IEC 27001 sertifikācija. NIST CSF un OWASP Top 10 ir noderīgi rīki, bet sertifikātus pēc tiem neizsniedz.

### P02 — Izvēlies + pamato · līmenis: pamatot

Tīmekļa izstrādātāju komanda grib zināt, kādām lietotņu kļūdām pievērst uzmanību koda pārskatīšanā. Kuru ietvaru izmantot vispirms?

**Izvēle:** OWASP Top 10
**Pamatojums:** OWASP Top 10 apraksta biežākos tīmekļa lietotņu drošības riskus un to novēršanu tieši izstrādātājiem.

**Pamatojums:** Koda līmeņa tīmekļa drošībai vispraktiskākais ir OWASP Top 10. ISO/IEC 27001 un NIST CSF darbojas organizācijas pārvaldības līmenī.

### P03 — Izvēlies + pamato · līmenis: pamatot

Divi riski 3×3 matricā iegūst vienādu vērtību 3: viens ir 3 × 1 (bieži, bet maza ietekme), otrs 1 × 3 (reti, bet nopietna ietekme). Vai tie ir vienlīdz svarīgi?

**Izvēle:** Ne obligāti — jāizvērtē arī riska raksturs
**Pamatojums:** 3×3 matrica ir vienkāršots, daļēji subjektīvs rīks: vienāds reizinājums var slēpt atšķirīgus riskus, tāpēc retus, bet ļoti nopietnus notikumus bieži vērtē atsevišķi.

**Pamatojums:** Matrica ir noderīga ātrai prioritizēšanai, bet tā ir rupja. Vienāds skaitlis neliecina, ka riski ir identiski — svarīgs ir arī iespējamo seku raksturs.

### P04 — Izvēlies + pamato · līmenis: pamatot

Uzņēmums jau ir sertificēts pēc ISO/IEC 27001. Vai tam var noderēt arī NIST CSF?

**Izvēle:** Jā, var noderēt
**Pamatojums:** NIST CSF var izmantot pašnovērtējumam un vadības saziņai (pašreizējais un mērķa profils), un tā funkcijas var sasaistīt ar ISO kontrolēm.

**Pamatojums:** Ietvari nav savstarpēji izslēdzoši. NIST CSF var papildināt ISMS kā novērtēšanas un saziņas rīks.
