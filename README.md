# KIB2 — Riski un to pārvaldība

Interaktīvs pārbaudes darbs programmas **“Kiberdrošības tehniķis”** audzēkņiem.
Audzēknis darbojas kā *Junior Risk Analyst*: atšķir jēdzienus, piemēro **ISO/IEC 27001**, **NIST CSF 2.0** un **OWASP Top 10:2025**
reālās situācijās (LVM, CSDD, skolas IT) un vērtē riskus **3×3 matricā**. Kopā **100 punkti**, noklusējumā **60 minūtes**.

| Bloks | Punkti | Uzdevumu veidi |
|---|---:|---|
| 1. Pamatjēdzieni un riska apstrāde | 12 | definīciju savienošana, grupēšana, situācijas |
| 2. ISO/IEC 27001 un ISMS | 15 | A pielikuma tēmas, PDCA, SoA, sertifikācija |
| 3. NIST CSF 2.0 | 15 | 6 funkcijas, darbību klasificēšana, LVM/CSDD gadījumi |
| 4. OWASP Top 10:2025 | 18 | 5 situāciju analīze, kategoriju atpazīšana |
| 5. Riska vērtēšana 3×3 | 25 | **5 situācijas**: varbūtība, ietekme, riska līmenis, apstrāde |
| 6. Pamatošana un skaidrošana | 15 | 2 skaidrojumi (vērtē pedagogs) + izvēlies un pamato |

Bankā ir 49 uzdevumi, katram audzēknim tiek izvēlēti 33 (atšķirīgi varianti mazina norakstīšanu). Riska blokā katrs audzēknis
saņem 5 no 7 situācijām, un tajās ir pārstāvēti visi apstrādes veidi: mazināt, pārnest, izvairīties, pieņemt.

> ⚠️ **Repozitoriju glabā kā PRIVĀTU (Private).** Fails `src/bank.js` un `docs/JAUTAJUMU-BANKA.md` satur atbilžu atslēgu.
> Audzēkņu pārlūkam tā netiek sūtīta, bet publiskā repozitorijā ikviens to varētu izlasīt.

## Palaišana GitHub Codespaces (bez instalēšanas)

1. Repozitorijā spied **Code → Codespaces → Create codespace on main** (vai atver esošo).
2. Terminālī raksti:
   ```bash
   npm run codespace
   ```
3. Pirmajā reizē tiks **ģenerēta pedagoga parole — pieraksti to** (lietotājs `pedagogs`).
4. Terminālī parādīsies saites:
   ```
   Audzēkņiem:        https://<codespace>-3000.app.github.dev
   Pedagoga panelis:  https://<codespace>-3000.app.github.dev/admin
   ```
   Skripts mēģina portu 3000 padarīt **publisku**. Ja neizdodas: cilne **PORTS** → labā peles poga uz `3000` →
   **Port Visibility → Public**. Saites atver parastā pārlūka cilnē, nevis VS Code iebūvētajā priekšskatījumā.
5. Audzēkņi atver saiti, ievada vārdu, uzvārdu un klases kodu **KIB2** un pieraksta savu atjaunošanas kodu.

**Lai darbotos 2 stundas un ilgāk:** Codespace aizmieg pēc neaktivitātes (noklusējumā 30 min). Pirms stundas iestati
**github.com → Settings → Codespaces → Default idle timeout**, piem., **120–240 min**. Terminālim ar serveri jābūt atvērtam.
Ja Node.js versija ir par vecu, palaid `nvm install 22 && nvm use 22` (vai izveido jaunu Codespace — `.devcontainer` izmanto Node 22).

Pēc stundas pedagoga panelī **eksportē rezultātus (XLSX)**, jo dati glabājas Codespace iekšienē (`data/kib2.sqlite`).

## Palaišana pedagoga datorā (skolas tīklā)

Vajadzīgs **Node.js 22.13 vai jaunāks** (<https://nodejs.org>). Ārējas atkarības nav (`npm install` nav vajadzīgs).

- **Windows:** dubultklikšķis uz `start.bat` (pirmajā reizē jautās pedagoga paroli; ugunsmūrim atļauj *Privātos tīklus*).
- **Komandrinda:**
  ```bash
  npm run setup     # vienreiz: pedagoga parole (.env)
  npm start         # palaiž serveri
  npm test          # automātiskie testi
  ```
Audzēkņi atver `http://<pedagoga-IP>:3000`, pedagogs — `http://localhost:3000/admin`.

## Pedagoga panelis (`/admin`)

- **Audzēkņi** — progress reāllaikā (ik 15 s), punkti, atzīme, % katrā blokā, statuss; klases aizslēgšana; eksports XLSX/CSV.
- **Audzēkņa darbs** — visas atbildes ar pareizajām atbildēm, atbilžu vēsture, skaidrojumu vērtēšana pēc kritērijiem, atkārtota atvēršana, jauns atjaunošanas kods.
- **Klases analītika** — vidējie rezultāti pa tēmām, 10 grūtākie uzdevumi, **tipiskās kļūdas** (piem., drauds ↔ ievainojamība, Protect ↔ Detect, A01 ↔ A07,
  varbūtība ↔ ietekme, augsta riska „pieņemšana”), riska situāciju sadalījums un **3×3 matricas kļūdu analīze**.
- **Manuālā vērtēšana** — saraksts ar neizvērtētajiem skaidrojumiem.
- **Iestatījumi** — klases kods, piekļuves kods, ilgums, atvēršanas laiks, uzdevumu skaits blokos, atbilžu rādīšana, 10 ballu skala.
- **Jautājumu banka** — visi uzdevumi ar atslēgu un pamatojumiem.

## Vērtēšana

- Slēgtie uzdevumi tiek vērtēti **serverī**; kopsumma vienmēr ir precīzi 100,00.
- **Riska situācija (5 p.):** 25 % varbūtība, 25 % ietekme, 25 % riska līmenis, 25 % apstrāde.
- **Vairākas atbildes:** „atzīmēt visu” nedod punktus. **Pāri un grupēšana:** proporcionāli pareizajām rindām.
- **Skaidrojumi (2 × 5 p.)** vērtē pedagogs pēc kritērijiem; līdz tam rezultāts ir *provizorisks*.
- Noklusētā skala: 0–14 = 1; 15–24 = 2; … 85–94 = 9; 95–100 = 10 (maināma iestatījumos).

Pilna atbilžu atslēga: [`docs/JAUTAJUMU-BANKA.md`](docs/JAUTAJUMU-BANKA.md) (ģenerē ar `node scripts/export-bank.js`).
Jēdzienu pārskats: [`docs/JEDZIENI.md`](docs/JEDZIENI.md).

## Drošība un privātums

- Atbilžu atslēga ir tikai serverī; pedagoga parole un atjaunošanas kodi glabājas kā **scrypt** jaucējvērtības.
- `HttpOnly`, `SameSite=Strict` sīkdatnes, stingra CSP, pieprasījumu ierobežošana; ar to pašu vārdu nevar pārņemt cita darbu.
- Codespaces vidē savienojums notiek pa HTTPS (`npm run codespace` ieslēdz `TRUST_PROXY` un `SECURE_COOKIES`).
- Glabātie dati: vārds, uzvārds, klases kods, IP adrese, atbildes un punkti. Pēc vērtējumu ievadīšanas eksportē un dzēs datus (**Dati un audits**).

## Projekta struktūra

```
src/bank.js        uzdevumu banka + atbilžu atslēga (tikai serverī)
src/grading.js     vērtēšana (t. sk. 3×3 riska un skaidrojumu tipi), variantu veidošana, diagnostika
src/server.js      HTTP serveris, API, sesijas, piekļuves kontrole
src/analytics.js   klases analītika (tikai no reāliem datiem)
public/            audzēkņa (index.html, app.js) un pedagoga (admin.html, admin.js) saskarne
scripts/           setup.js (parole), codespace.js (palaišana Codespaces), export-bank.js (atslēgas dokuments)
test/              automātiskie testi (node:test) — `npm test`
.devcontainer/     Codespaces vide ar Node.js 22
```

Sistēma veidota uz pārbaudes darba **KIB1** dzinēja bāzes. Fails `parbaudes-darbs-skoleniem.html` ir agrākā vienkāršā
versija (viena HTML lapa bez servera), un šai sistēmai tas nav vajadzīgs.
