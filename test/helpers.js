'use strict';
const http = require('node:http');
const { createApp } = require('../src/server');
const S = require('../src/security');

const ADMIN_PW = 'Testa-Parole-Droša-123';
let cachedHash;
const adminHash = () => (cachedHash ||= S.hashSecret(ADMIN_PW));

async function startApp(opts = {}) {
  const app = createApp({ dbFile: ':memory:', adminPasswordHash: adminHash(), log: () => {}, ...opts });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  const port = app.server.address().port;
  return { app, port, close: () => app.close() };
}

/** HTTP klients ar atsevišķu sīkdatņu „burku” katram lietotājam. */
class Client {
  constructor(port) { this.port = port; this.cookies = {}; }
  req(method, path, body, extraHeaders = {}) {
    return new Promise((resolve, reject) => {
      const data = body === undefined ? null : Buffer.from(JSON.stringify(body));
      const headers = { 'x-kib1': '1', ...extraHeaders };
      if (data) { headers['content-type'] = 'application/json'; headers['content-length'] = data.length; } else if (method !== 'GET') { headers['content-type'] = 'application/json'; }
      const cookie = Object.entries(this.cookies).map(([k, v]) => `${k}=${v}`).join('; ');
      if (cookie) headers.cookie = cookie;
      const r = http.request({ host: '127.0.0.1', port: this.port, method, path, headers, agent: false }, (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          for (const sc of res.headers['set-cookie'] || []) {
            const [kv] = sc.split(';'); const i = kv.indexOf('=');
            const k = kv.slice(0, i); const v = kv.slice(i + 1);
            if (v) this.cookies[k] = v; else delete this.cookies[k];
          }
          const buf = Buffer.concat(chunks);
          let json = null;
          if ((res.headers['content-type'] || '').includes('json')) json = JSON.parse(buf.toString('utf8'));
          resolve({ status: res.statusCode, headers: res.headers, body: json, raw: buf });
        });
      });
      r.on('error', reject);
      if (data) r.write(data);
      r.end();
    });
  }
  get(p) { return this.req('GET', p); }
  post(p, b = {}) { return this.req('POST', p, b); }
  put(p, b = {}) { return this.req('PUT', p, b); }
}

/** Atbilde, kas pilnībā aizpilda publisko jautājumu (pirmās opcijas). */
function anyAnswer(q) {
  const first = (arr) => arr[0].id;
  const rows = (rs, vals) => Object.fromEntries(rs.map((r) => [r.id, vals[0].id]));
  switch (q.type) {
    case 'single': return { v: first(q.options) };
    case 'multi': return { v: [first(q.options)] };
    case 'cia': return { v: ['C'] };
    case 'cia_matrix': return { v: rows(q.rows, q.statuses) };
    case 'match': return { v: rows(q.rows, q.options) };
    case 'group': return { v: rows(q.rows, q.cats) };
    case 'evidence': return { v: rows(q.rows, q.levels) };
    case 'choose_justify': return { choice: first(q.choices), reason: first(q.reasons), text: '' };
    case 'control2d': return { type: first(q.typeChoices), func: first(q.funcChoices) };
    case 'factors': return { v: rows(q.rows, q.cats), verdict: 'no' };
    case 'mfa_config': return { v: [q.items[0].id, q.items[1].id] };
    case 'risk': return { lik: 2, imp: 2, level: q.levels[1].id, treat: q.treatments[0].id };
    case 'essay': return { text: 'Šis ir mans skaidrojums ar konkrētiem piemēriem un pamatojumu.' };
    case 'incident': {
      const P = q.parts;
      return {
        what: 'Notika konta pārņemšana.', dataType: first(P.dataType.options), dataJust: 'Personas dati.',
        cia: rows(P.cia.rows, P.cia.statuses), auth: first(P.auth.options), mfa: first(P.mfa.options),
        control: { id: first(P.control.options), type: 'tech', func: 'prev' },
        evidence: rows(P.evidence.rows, P.evidence.levels), checks: [first(P.checks.options)], checksText: 'Pārbaudīt žurnālus.',
      };
    }
    default: throw new Error(q.type);
  }
}

module.exports = { startApp, Client, ADMIN_PW, anyAnswer };
