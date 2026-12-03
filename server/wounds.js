import { AppError } from './errors.js';
import { WOUND_SLOTS, WOUND_DEFAULTS, normalizeWoundDef } from '../shared/wounds.js';

// The Wounds library (see shared/wounds.js): 80 fixed slots. The defaults live in the code; a slot the GM edits is stored here and wins
// over its default. Reset drops the stored one.
export const WOUND_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS wound_defs (
     slot TEXT PRIMARY KEY,
     data TEXT NOT NULL
   )`,
];

// -> { [slot]: definition } (`edited` marks the slots the GM changed)
export async function listWounds(db) {
  const r = await db.execute('SELECT slot, data FROM wound_defs');
  const out = Object.fromEntries(WOUND_SLOTS.map((s) => [s, { ...WOUND_DEFAULTS[s], edited: false }]));
  for (const row of r.rows) {
    if (!WOUND_SLOTS.includes(row.slot)) continue;
    let raw = {};
    try {
      raw = JSON.parse(row.data);
    } catch {}
    out[row.slot] = { ...normalizeWoundDef(raw, row.slot), edited: true };
  }
  return out;
}

const check = (slot) => {
  if (!WOUND_SLOTS.includes(slot)) throw new AppError('not_found', 'That entry no longer exists.');
  return slot;
};

export async function saveWound(db, slot, raw) {
  const clean = normalizeWoundDef(raw, check(slot));
  await db.execute({ sql: 'INSERT INTO wound_defs (slot, data) VALUES (?, ?) ON CONFLICT(slot) DO UPDATE SET data = excluded.data', args: [slot, JSON.stringify(clean)] });
  return clean;
}

export async function resetWound(db, slot) {
  await db.execute({ sql: 'DELETE FROM wound_defs WHERE slot = ?', args: [check(slot)] });
}
