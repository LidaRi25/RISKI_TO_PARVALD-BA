'use strict';
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const [maj, min] = process.versions.node.split('.').map(Number);
if (maj < 22 || (maj === 22 && min < 13)) {
  console.error(`\nKĻŪDA: nepieciešams Node.js 22.13 vai jaunāks (tev ir ${process.versions.node}).\nLejupielādē LTS versiju no https://nodejs.org un palaid vēlreiz.\n`);
  process.exit(1);
}

const ROOT = path.join(__dirname, '..');
const { loadEnv } = require('./env');
loadEnv(path.join(ROOT, '.env'));

const S = require('./security');
const { createApp } = require('./server');

let hash = process.env.ADMIN_PASSWORD_HASH;
if (!hash && process.env.ADMIN_PASSWORD) {
  const problems = S.passwordProblems(process.env.ADMIN_PASSWORD);
  if (problems.length) {
    console.error(`\nKĻŪDA: ADMIN_PASSWORD failā .env ir par vāju (${problems.join(', ')}).\nPalaid „npm run setup”, lai iestatītu drošu paroli.\n`);
    process.exit(1);
  }
  hash = S.hashSecret(process.env.ADMIN_PASSWORD);
}
if (!hash) {
  console.error('\nPedagoga parole vēl nav iestatīta.\nPalaid:  npm run setup   (vai Windows: start.bat to izdarīs automātiski)\n');
  process.exit(1);
}

const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '0.0.0.0';
let tls = null;
if (process.env.TLS_CERT && process.env.TLS_KEY) {
  tls = { cert: fs.readFileSync(path.resolve(ROOT, process.env.TLS_CERT)), key: fs.readFileSync(path.resolve(ROOT, process.env.TLS_KEY)) };
}

const app = createApp({
  dbFile: path.resolve(ROOT, process.env.DB_FILE || 'data/kib2.sqlite'),
  adminUser: process.env.ADMIN_USER || 'pedagogs',
  adminPasswordHash: hash,
  secureCookies: !!tls || process.env.SECURE_COOKIES === '1',
  trustProxy: process.env.TRUST_PROXY === '1',
  tls,
});

app.server.listen(port, host, () => {
  const proto = tls ? 'https' : 'http';
  const ips = Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
  console.log('\n==============================================================');
  console.log(' KIB2 — Riski un to pārvaldība: pārbaudes darbs darbojas');
  console.log('==============================================================');
  console.log(` Šajā datorā:        ${proto}://localhost:${port}`);
  for (const ip of ips) console.log(` Audzēkņiem (tīklā): ${proto}://${ip}:${port}`);
  console.log(` Pedagoga panelis:   ${proto}://localhost:${port}/admin  (lietotājs: ${process.env.ADMIN_USER || 'pedagogs'})`);
  if (!tls) console.log('\n Piezīme: HTTP ir paredzēts tikai skolas lokālajam tīklam. Publiskai\n izvietošanai izmanto HTTPS (TLS_CERT un TLS_KEY failā .env).');
  console.log('\n Lai apturētu serveri, nospied Ctrl+C.\n');
});

const stop = () => { console.log('\nAptur serveri…'); app.close().then(() => process.exit(0)); setTimeout(() => process.exit(0), 3000).unref(); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
