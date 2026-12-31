import { AppError } from './errors.js';
import { randomUUID } from 'node:crypto';
import { WOUND_SLOTS, WOUND_DEFAULTS, normalizeWoundDef, woundIndex, woundSlot } from '../shared/wounds.js';
import { openWound, PART_LABELS } from '../shared/body.js';
import { addToGroups, totalsOf } from '../shared/statuses.js';
import { joinMsgs } from '../shared/localization.js';
import { statusImmunity } from '../shared/effects.js';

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

// ---- The Save against a wound ------------------------------------------------------------------------------------------------
// A hit that could open a wound (a Heavy Hit or better that took HP) first records its damage as plain damage on the part; the target
// then makes a Save: Mental against Psychic, Soul, Sound and Decay damage, Physical against the rest, DC 10 + twice the HP the hit took
// (so a light Heavy Hit rarely wounds). A failure turns that damage into the wound the wound roll picks; a pass leaves plain damage.
export const MENTAL_WOUND_KINDS = ['psychic', 'soul', 'sound', 'decay'];
export const woundSave = (kind) => (MENTAL_WOUND_KINDS.includes(kind) ? 'mental' : 'physical');
export const woundDc = (damage) => 10 + 2 * damage;
export const canWound = (result) => result.hit && (result.critical || result.severity === 'heavy' || result.severity === 'brutal');

// Opens the wound of a failed Save on a sheet (changed in place): up to `damage` of the part's plain damage moves into the wound (less
// when some was healed since), its statuses start (no Save). -> { roll, wound, starts } or null when nothing is left to wound.
export function openHitWound(sheet, defs, { part, kind, damage, result }) {
  const plain = sheet.body?.damage?.[part] ?? 0;
  const take = Math.min(plain, damage);
  if (take <= 0) return null;
  const roll = woundIndex(result);
  if (!roll) return null;
  sheet.body.damage = { ...sheet.body.damage, [part]: plain - take };
  if (!sheet.body.damage[part]) delete sheet.body.damage[part];
  const def = defs[woundSlot(part, kind, roll.index)];
  const wound = openWound(sheet, def, { id: randomUUID(), part, kind, index: roll.index, damage: take });
  let groups = sheet.statusGroups ?? [];
  const starts = def.starts.filter((st) => !statusImmunity(sheet, st.key));
  for (const st of starts) groups = addToGroups(groups, { ...st, part }, 10, randomUUID).groups;
  sheet.statusGroups = groups;
  sheet.statuses = totalsOf(groups);
  return { roll, wound, starts };
}

// The chat rows of an opened wound: the wound roll, the wound and the statuses it starts with.
export function woundRows({ roll, wound: w, starts }, statusMsg) {
  const rows = [];
  if (roll.rule === 'crit') rows.push({ key: 'Wound roll for a Critical Hit, 7 + d3: {index}.', params: { index: { v: roll.index, c: 'crit' } } });
  else if (roll.rule === 'brutal') rows.push({ key: 'Wound roll 2d10, the worse counts: {a} and {b}, so {index}.', params: { a: roll.dice[0], b: roll.dice[1], index: { v: roll.index, c: 'damage' } } });
  else rows.push({ key: 'Wound roll d10: {index}.', params: { index: { v: roll.index, c: 'damage' } } });
  rows.push({ key: 'Wound on the {part}: {wound} ({n} damage). {text}', params: { part: { t: PART_LABELS[w.part] }, wound: { t: w.name, c: 'status' }, n: { v: w.damage, c: 'damage' }, text: { t: w.text } } });
  if (starts.length) rows.push({ key: '{label} {list}.', params: { label: { t: 'Adds', c: 'status' }, list: joinMsgs(starts.map((x) => statusMsg(x))) } });
  return rows;
}
