'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const SCHEMA = `
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS config (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS attempts (
  id             TEXT PRIMARY KEY,
  first_name     TEXT NOT NULL,
  last_name      TEXT NOT NULL,
  name_norm      TEXT NOT NULL,
  class_code     TEXT NOT NULL,
  recovery_hash  TEXT NOT NULL,
  seed           INTEGER NOT NULL,
  variant        TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress','submitted','locked')),
  current_index  INTEGER NOT NULL DEFAULT 0,
  started_at     INTEGER NOT NULL,
  deadline_at    INTEGER,
  submitted_at   INTEGER,
  auto_submitted INTEGER NOT NULL DEFAULT 0,
  reopen_count   INTEGER NOT NULL DEFAULT 0,
  created_ip     TEXT,
  updated_at     INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_attempts_name ON attempts(class_code, name_norm);
CREATE TABLE IF NOT EXISTS answers (
  attempt_id TEXT NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
  qid        TEXT NOT NULL,
  answer     TEXT NOT NULL,
  checked    INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (attempt_id, qid)
);
CREATE TABLE IF NOT EXISTS answer_events (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  attempt_id TEXT NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
  qid        TEXT NOT NULL,
  answer     TEXT NOT NULL,
  ts         INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_events_attempt ON answer_events(attempt_id, ts);
CREATE TABLE IF NOT EXISTS manual_grades (
  attempt_id TEXT NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
  qid        TEXT NOT NULL,
  part       TEXT NOT NULL,
  points     INTEGER NOT NULL,
  comment    TEXT NOT NULL DEFAULT '',
  graded_by  TEXT NOT NULL,
  graded_at  INTEGER NOT NULL,
  PRIMARY KEY (attempt_id, qid, part)
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  role       TEXT NOT NULL CHECK (role IN ('student','admin')),
  attempt_id TEXT REFERENCES attempts(id) ON DELETE CASCADE,
  admin_user TEXT,
  ip         TEXT,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  ts         INTEGER NOT NULL,
  actor      TEXT NOT NULL,
  action     TEXT NOT NULL,
  attempt_id TEXT,
  details    TEXT NOT NULL DEFAULT ''
);
`;

function openDb(file) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA synchronous = NORMAL;');
  db.exec(SCHEMA);
  return db;
}

/** Vienkārša transakcija ap sinhronu funkciju. */
function tx(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}

module.exports = { openDb, tx, SCHEMA };
