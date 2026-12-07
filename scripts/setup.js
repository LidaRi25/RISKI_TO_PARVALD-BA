'use strict';
/*
 * Sākotnējā iestatīšana: izveido .env ar pedagoga paroles scrypt jaucējvērtību.
 * Lietošana:
 *   npm run setup                       — jautās paroli interaktīvi
 *   node scripts/setup.js --generate    — ģenerēs drošu paroli un parādīs to vienreiz
 *   node scripts/setup.js --password "..."  (piem., automatizācijai)
 */
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const S = require('../src/security');

const ENV = path.join(__dirname, '..', '.env');
const args = process.argv.slice(2);
const force = args.includes('--force');

function upsert(text, key, value) {
  const re = new RegExp(`^${key}=.*$`, 'm');
  return re.test(text) ? text.replace(re, `${key}=${value}`) : `${text.trimEnd()}\n${key}=${value}\n`;
}

function write(password, user) {
  let text = fs.existsSync(ENV) ? fs.readFileSync(ENV, 'utf8') : fs.readFileSync(path.join(__dirname, '..', '.env.example'), 'utf8');
  text = text.replace(/^ADMIN_PASSWORD=.*$/m, '# ADMIN_PASSWORD= (netiek lietots — parole glabājas kā jaucējvērtība zemāk)');
  text = upsert(text, 'ADMIN_USER', user);
  text = upsert(text, 'ADMIN_PASSWORD_HASH', S.hashSecret(password));
  fs.writeFileSync(ENV, text, { mode: 0o600 });
}

async function main() {
  if (fs.existsSync(ENV) && /^ADMIN_PASSWORD_HASH=scrypt/m.test(fs.readFileSync(ENV, 'utf8')) && !force) {
    console.log('Pedagoga parole jau ir iestatīta (.env). Lai to mainītu: node scripts/setup.js --force');
    return;
  }
  const user = (args[args.indexOf('--user') + 1] && args.includes('--user')) ? args[args.indexOf('--user') + 1] : 'pedagogs';
  if (args.includes('--generate')) {
    const pw = S.strongPassword(18);
    write(pw, user);
    console.log('\n==============================================================');
    console.log(' Izveidota pedagoga pieeja. PIERAKSTI ŠO PAROLI — tā netiks rādīta vēlreiz!');
    console.log(`   Lietotājs: ${user}`);
    console.log(`   Parole:    ${pw}`);
    console.log('==============================================================\n');
    return;
  }
  if (args.includes('--password')) {
    const pw = args[args.indexOf('--password') + 1] || '';
    const p = S.passwordProblems(pw);
    if (p.length) { console.error('Parole par vāju: ' + p.join(', ')); process.exit(1); }
    write(pw, user); console.log('Pedagoga parole saglabāta (.env).'); return;
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ask = (q) => new Promise((r) => rl.question(q, r));
  console.log('\nKIB2 sākotnējā iestatīšana');
  console.log('Izvēlies pedagoga paroli (vismaz 12 rakstzīmes). Atstāj tukšu, lai ģenerētu automātiski.\n');
  for (;;) {
    const pw = (await ask('Pedagoga parole: ')).trim();
    if (!pw) {
      const gen = S.strongPassword(18);
      write(gen, user);
      console.log(`\nĢenerētā parole: ${gen}\nPIERAKSTI TO — tā netiks rādīta vēlreiz. Lietotājs: ${user}\n`);
      break;
    }
    const p = S.passwordProblems(pw);
    if (p.length) { console.log('Parole par vāju: ' + p.join(', ') + '. Mēģini vēlreiz.'); continue; }
    const again = (await ask('Atkārto paroli: ')).trim();
    if (again !== pw) { console.log('Paroles nesakrīt. Mēģini vēlreiz.'); continue; }
    write(pw, user);
    console.log(`\nParole saglabāta (.env kā scrypt jaucējvērtība). Lietotājs: ${user}\n`);
    break;
  }
  rl.close();
}
main();
