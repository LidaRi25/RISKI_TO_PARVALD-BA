'use strict';
const crypto = require('node:crypto');

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 32 };

function hashSecret(secret) {
  const salt = crypto.randomBytes(16);
  const h = crypto.scryptSync(String(secret), salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return `scrypt$${salt.toString('base64')}$${h.toString('base64')}`;
}
function verifySecret(secret, stored) {
  if (typeof stored !== 'string' || !stored.startsWith('scrypt$')) return false;
  const [, saltB64, hB64] = stored.split('$');
  const salt = Buffer.from(saltB64, 'base64');
  const expected = Buffer.from(hB64, 'base64');
  const h = crypto.scryptSync(String(secret), salt, expected.length, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return h.length === expected.length && crypto.timingSafeEqual(h, expected);
}
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const randomToken = () => crypto.randomBytes(32).toString('base64url');
const randomId = () => crypto.randomUUID();

// Atjaunošanas kods: 12 simboli bez viegli sajaucamiem (0/O, 1/I/L) ≈ 60 biti
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function recoveryCode() {
  const bytes = crypto.randomBytes(12);
  let s = '';
  for (let i = 0; i < 12; i++) s += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
}
const normalizeCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const formatCode = (c) => { const n = normalizeCode(c); return `${n.slice(0, 4)}-${n.slice(4, 8)}-${n.slice(8, 12)}`; };

function strongPassword(len = 18) {
  const a = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const b = crypto.randomBytes(len);
  return Array.from(b, (x) => a[x % a.length]).join('');
}
function passwordProblems(pw) {
  const p = [];
  if (typeof pw !== 'string' || pw.length < 12) p.push('vismaz 12 rakstzīmes');
  if (/^(mainit|change|parole|password|admin|1234)/i.test(pw || '')) p.push('nedrīkst būt piemēra/vienkārša parole');
  return p;
}

/** Vienkāršs atmiņas ierobežotājs (fiksēta loga skaitītājs). */
class RateLimiter {
  constructor() { this.map = new Map(); setInterval(() => this.sweep(), 60000).unref(); }
  hit(key, limit, windowMs) {
    const now = Date.now();
    let e = this.map.get(key);
    if (!e || e.reset <= now) { e = { count: 0, reset: now + windowMs }; this.map.set(key, e); }
    e.count++;
    return { ok: e.count <= limit, retryAfter: Math.ceil((e.reset - now) / 1000) };
  }
  clear(key) { this.map.delete(key); }
  sweep() { const now = Date.now(); for (const [k, e] of this.map) if (e.reset <= now) this.map.delete(k); }
}

module.exports = { hashSecret, verifySecret, sha256, randomToken, randomId, recoveryCode, normalizeCode, formatCode, strongPassword, passwordProblems, RateLimiter };
