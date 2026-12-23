import { AppError } from './errors.js';
import { isLockKey, LOCK_KEYS } from '../shared/locks.js';

// The locks the GM set in the Arcane tab (see shared/locks.js): one row per locked key.
export const LOCK_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS arcane_locks (
     key TEXT PRIMARY KEY
   )`,
];

export async function listLocks(db) {
  const rows = (await db.execute('SELECT key FROM arcane_locks')).rows.map((r) => r.key);
  return LOCK_KEYS.filter((k) => rows.includes(k));
}

// Flips a lock; returns the new list.
export async function toggleLock(db, key) {
  if (!isLockKey(key)) throw new AppError('bad_value', 'Unknown lock.');
  const have = (await db.execute({ sql: 'SELECT key FROM arcane_locks WHERE key = ?', args: [key] })).rows.length > 0;
  if (have) await db.execute({ sql: 'DELETE FROM arcane_locks WHERE key = ?', args: [key] });
  else await db.execute({ sql: 'INSERT INTO arcane_locks (key) VALUES (?)', args: [key] });
  return listLocks(db);
}

// Stone Balancing starts locked (the user's decision): set once, at the first start with it, so the GM's own choice stays afterwards.
const ETHER_KEY = 'ether_locked_v1';
export async function lockEtherOnce(db) {
  if ((await db.execute({ sql: 'SELECT value FROM meta WHERE key = ?', args: [ETHER_KEY] })).rows.length) return false;
  await db.execute("INSERT OR IGNORE INTO arcane_locks (key) VALUES ('ether')");
  await db.execute({ sql: 'INSERT OR IGNORE INTO meta (key, value) VALUES (?, ?)', args: [ETHER_KEY, '1'] });
  return true;
}

export const lockedError = () => new AppError('locked', 'That part of the Arcane tab is locked.');
