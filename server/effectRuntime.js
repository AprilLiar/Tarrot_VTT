import { randomUUID } from 'node:crypto';
import * as sheets from './sheet.js';
import { AppError } from './errors.js';
import { ensureDefaults } from './defaults.js';
import { immuneRow, putStatus, statusMsg } from './saves.js';
import { gainTemp } from '../shared/hp.js';
import * as D from '../shared/rules-data.js';
import { endOnce, instantiate, normalizeDefinition, putEffect, grantDuration, MAX_EFFECTS_LIBRARY } from '../shared/effects.js';

// Effects at run time (the data and the numbers are in shared/effects.js): the GM's global library in the database, putting an
// Effect on a character, and spending Uses. Everything that changes a sheet goes through a journal, so a card can Revert it.

export const EFFECT_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS effect_defs (
     id TEXT PRIMARY KEY,
     data TEXT NOT NULL,
     position INTEGER NOT NULL
   )`,
];

export async function listGlobal(db) {
  await ensureDefaults(db);
  const r = await db.execute('SELECT id, data FROM effect_defs ORDER BY position, id');
  return r.rows.map((row) => {
    let raw = {};
    try {
      raw = JSON.parse(row.data);
    } catch {}
    return { ...normalizeDefinition(raw, row.id), id: row.id };
  });
}

// Adds (no id) or replaces (id) a global Effect.
export async function saveGlobal(db, id, raw) {
  if (id == null) {
    const count = (await db.execute('SELECT COUNT(*) AS n FROM effect_defs')).rows[0].n;
    if (Number(count) >= MAX_EFFECTS_LIBRARY) throw new AppError('limit', 'Too many Effects.');
    const fresh = randomUUID();
    const clean = { ...normalizeDefinition(raw, fresh), id: fresh };
    const pos = (await db.execute('SELECT COALESCE(MAX(position), 0) + 1 AS p FROM effect_defs')).rows[0].p;
    await db.execute({ sql: 'INSERT INTO effect_defs (id, data, position) VALUES (?, ?, ?)', args: [fresh, JSON.stringify(clean), Number(pos)] });
    return clean;
  }
  const have = await db.execute({ sql: 'SELECT id FROM effect_defs WHERE id = ?', args: [String(id)] });
  if (!have.rows.length) throw new AppError('not_found', 'That entry no longer exists.');
  const clean = { ...normalizeDefinition(raw, String(id)), id: String(id) };
  await db.execute({ sql: 'UPDATE effect_defs SET data = ? WHERE id = ?', args: [JSON.stringify(clean), String(id)] });
  return clean;
}

export async function deleteGlobal(db, id) {
  const r = await db.execute({ sql: 'DELETE FROM effect_defs WHERE id = ?', args: [String(id)] });
  if (!r.rowsAffected) throw new AppError('not_found', 'That entry no longer exists.');
}

// Every Effect a character can use: the global ones and its own. `globals` = await listGlobal(db).
export const catalog = (globals, sheet) => [...globals.map((e) => ({ ...e, origin: 'global' })), ...(sheet?.effectDefs ?? []).map((e) => ({ ...e, origin: 'character' }))];

const keyword = (name) => ({ t: name, c: 'effect' });

// An Effect put on a sheet (a pure function): the instance joins the running ones (the same Effect again refreshes), and what the
// Effect starts with is given: statuses (with the Effect's duration, no Save) and Temp HP. -> { sheet, rows }
// `by`: the character putting it on someone else (Applies Once ends after that character's next attack on the bearer); null for oneself.
export function putOn(sheet, def, source, by = null) {
  let next = structuredClone(sheet);
  const inst = instantiate(def, source, randomUUID, by);
  const { effects, replaced } = putEffect(next.effects ?? [], inst);
  next.effects = effects;
  const rows = [
    replaced
      ? { key: '{label} {effect} (started again).', params: { label: { t: 'Refreshes', c: 'effect' }, effect: keyword(inst.name) } }
      : { key: '{label} {effect}.', params: { label: { t: 'Gains', c: 'effect' }, effect: keyword(inst.name) } },
  ];
  for (const p of inst.parts) {
    // An Immunity takes the status away when it starts (normalizeSheet does it).
    if (p.type === 'saves' && p.immune && sheet.statuses?.[p.status]) rows.push({ key: '{label} {list}.', params: { label: { t: 'Ends', c: 'status' }, list: { t: D.STATUSES.find((x) => x.key === p.status).name, c: 'status' } } });
    if (p.type !== 'grant') continue;
    for (const st of p.statuses) {
      const immune = immuneRow(next, st.key);
      if (immune) {
        rows.push(immune);
        continue;
      }
      next = putStatus(next, { key: st.key, stacks: st.stacks, duration: grantDuration(inst) }, 10);
      rows.push({ key: '{label} {list}.', params: { label: { t: 'Adds', c: 'status' }, list: statusMsg({ key: st.key, stacks: st.stacks, duration: grantDuration(inst) }) } });
    }
    if (p.temp) {
      const had = next.hp.temp ?? 0;
      next.hp.temp = gainTemp(had, p.temp);
      if (next.hp.temp > had) rows.push({ key: '{label}: {n}.', params: { label: { t: 'Temp HP', c: 'temp' }, n: { v: next.hp.temp, c: 'temp' } } });
    }
  }
  return { sheet: sheets.normalizeSheet(next), rows, instance: inst };
}

// Effects while equipped (see the README, "Body, equipment and armor"): every equipped item has a running instance of each of its
// `equipEffects`, tagged with the item and its trigger. Adds the missing ones (a pure function; normalizeSheet takes away those whose
// item is no longer equipped, or no longer lists them). An instance that used up its uses comes back only when the item is put on again.
export function addItemEffects(sheet, cat, itemIds = null) {
  const next = structuredClone(sheet);
  for (const it of next.items) {
    if (!it.equipped || (itemIds && !itemIds.includes(it.id))) continue;
    for (const ref of it.equipEffects ?? []) {
      if ((next.effects ?? []).some((e) => e.item?.id === it.id && e.defId === ref.id && e.item.trigger === ref.trigger)) continue;
      const def = cat.find((e) => e.id === ref.id);
      if (!def) continue;
      next.effects = [...(next.effects ?? []), { ...instantiate(def, it.name, randomUUID), item: { id: it.id, trigger: ref.trigger } }];
    }
  }
  return sheets.normalizeSheet(next);
}

// Puts an Effect on a character and notes the change in `journal`. -> { rows }
export async function giveEffect(db, journal, characterId, def, source, emitSheet, by = null) {
  let rows = [];
  const out = await journal.update(db, characterId, (s) => {
    const r = putOn(s, def, source, by === characterId ? null : by);
    rows = r.rows;
    return r.sheet;
  });
  emitSheet(characterId, out);
  return { rows };
}

// A sheet whose Effects have counted for a roll (a pure function, changes `next`): one use of each Effect in `uses` goes (with none left it
// ends). With `attackerId` it was an attack against the character: its Applies Once Effects that this attack ends go (shared/effects.js
// endOnce), and the status stacks that last for one attack (the Exposed of a natural 1). `before`: the sheet the attack was rolled against,
// so what the attack itself has just put on stays.
export function usedUp(next, { uses = [], attackerId, before = next }) {
  for (const id of uses ?? []) {
    const e = (next.effects ?? []).find((x) => x.id === id);
    if (e?.uses && (e.uses.current -= 1) <= 0) next.effects = next.effects.filter((x) => x.id !== id);
  }
  if (attackerId === undefined) return next;
  const ended = new Set(endOnce(before.effects ?? [], attackerId).ended.map((e) => e.id));
  next.effects = (next.effects ?? []).filter((e) => !ended.has(e.id));
  const gone = new Set((before.statusGroups ?? []).filter((g) => g.once).map((g) => g.id));
  if (!gone.size) return next;
  const statuses = { ...next.statuses };
  for (const g of next.statusGroups ?? []) if (gone.has(g.id)) statuses[g.key] = Math.max(0, (statuses[g.key] ?? 0) - g.stacks);
  return { ...next, statuses, statusGroups: next.statusGroups.filter((g) => !gone.has(g.id)) };
}

// Uses up what a roll of a character took (roll.effectsUsed, see server/rolls.js). With a `journal` it can be reverted.
export async function spendRollUses(db, characterId, roll, emitSheet, journal = null) {
  if (!roll?.effectsUsed?.length) return;
  const fn = (s) => sheets.normalizeSheet(usedUp(structuredClone(s), { uses: roll.effectsUsed }));
  emitSheet(characterId, journal ? await journal.update(db, characterId, fn) : await sheets.updateSheet(db, characterId, fn));
}

export const effectKeyword = keyword;
