'use strict';
/*
 * Palaiž KIB2 GitHub Codespaces vidē ar vienu komandu:  npm run codespace
 *  1) pārbauda Node.js versiju;
 *  2) ja pedagoga parole vēl nav iestatīta — ģenerē to un parāda VIENU reizi;
 *  3) palaiž serveri ar HTTPS starpniekservera iestatījumiem (TRUST_PROXY, SECURE_COOKIES);
 *  4) mēģina padarīt portu 3000 publisku un parāda saites audzēkņiem un pedagogam.
 * Ārpus Codespaces darbojas kā parasts `npm start`.
 */
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const [maj, min] = process.versions.node.split('.').map(Number);
if (maj < 22 || (maj === 22 && min < 13)) {
  console.error(`\nNepieciešams Node.js 22.13 vai jaunāks (tev ir ${process.versions.node}).`);
  console.error('Terminālī palaid:\n\n  nvm install 22 && nvm use 22\n\nun pēc tam vēlreiz:  npm run codespace\n');
  process.exit(1);
}

const ENV = path.join(ROOT, '.env');
if (!fs.existsSync(ENV) || !/^ADMIN_PASSWORD_HASH=scrypt/m.test(fs.readFileSync(ENV, 'utf8'))) {
  const r = spawnSync(process.execPath, [path.join(__dirname, 'setup.js'), '--generate'], { stdio: 'inherit' });
  if (r.status) process.exit(r.status);
}

const port = Number(process.env.PORT || 3000);
const cs = process.env.CODESPACE_NAME;
const domain = process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN || 'app.github.dev';
const base = cs ? `https://${cs}-${port}.${domain}` : `http://localhost:${port}`;

const env = { ...process.env, PORT: String(port) };
if (cs) { env.TRUST_PROXY = '1'; env.SECURE_COOKIES = '1'; }
const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'src', 'index.js')], { stdio: 'inherit', env });

if (cs) {
  setTimeout(() => {
    const r = spawnSync('gh', ['codespace', 'ports', 'visibility', `${port}:public`, '-c', cs], { encoding: 'utf8' });
    const ok = r.status === 0;
    console.log('\n==============================================================');
    console.log(' GitHub Codespaces saites');
    console.log('==============================================================');
    console.log(` Audzēkņiem:        ${base}`);
    console.log(` Pedagoga panelis:  ${base}/admin`);
    console.log(ok
      ? ' Ports 3000 ir PUBLISKS — audzēkņi var atvērt saiti bez GitHub konta.'
      : ' UZMANĪBU: portu neizdevās automātiski padarīt publisku.\n Atver cilni PORTS → ar labo peles pogu uz 3000 → Port Visibility → Public.');
    console.log(' Atver saites parastā pārlūka cilnē (ne VS Code iebūvētajā priekšskatījumā).');
    console.log(' Codespace aizmieg pēc neaktivitātes: GitHub → Settings → Codespaces →');
    console.log(' Default idle timeout iestati, piem., 120–240 minūtes.');
    console.log(' Apturēt: Ctrl+C. Pēc stundas eksportē rezultātus (XLSX) pedagoga panelī.');
    console.log('==============================================================\n');
  }, 1500);
}

const stop = () => child.kill('SIGINT');
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
child.on('exit', (code) => process.exit(code ?? 0));
