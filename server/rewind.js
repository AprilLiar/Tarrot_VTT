import { AppError } from './errors.js';
import * as scenes from './scenes.js';
import * as sheets from './sheet.js';

// GM Rewind (see the README): before every applied attack, token move and Next turn, the active battle is saved: its tokens (squares,
// banked Movement, height, hidden...), its drawings and areas, the sheets of every character on the map, the combat (order, round, whose
// turn), the chat's cards and the Saves being asked. Rewind puts the newest back; up to REWIND_STEPS in a row. The moves one character makes
// in a row are one step (0.2.61, decided). Held in server memory; cleared when a combat ends or another scene is activated.
export const REWIND_STEPS = 5;

const rowsOf = async (db, sql, args) => (await db.execute({ sql, args })).rows.map((r) => ({ ...r }));

async function snapshot(db, shared, sceneId) {
  const tokens = await rowsOf(db, 'SELECT * FROM battle_tokens WHERE scene_id = ?', [sceneId]);
  const marks = await rowsOf(db, 'SELECT * FROM battle_marks WHERE scene_id = ?', [sceneId]);
  const found = await Promise.all(
    tokens.filter((t) => t.character_id != null).map(async (t) => [Number(t.character_id), await sheets.getSheet(db, Number(t.character_id)).catch(() => null)]),
  );
  return { sceneId, tokens, marks, sheets: found.filter(([, s]) => s), combat: shared.combat ? structuredClone(shared.combat) : null, cards: shared.undo?.snapshot() ?? null };
}

async function putBack(db, table, sceneId, rows) {
  await db.execute({ sql: `DELETE FROM ${table} WHERE scene_id = ?`, args: [sceneId] });
  for (const row of rows) {
    const cols = Object.keys(row);
    await db.execute({ sql: `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, args: cols.map((c) => row[c]) });
  }
}

// Saves the active battle before a step. `label` is a chat-style message ({ key, params }) naming the step; `move`: the token it moves.
// -> the step, or null when there is no battle or the move only goes on with the last step
export async function record(db, shared, label, { move = null } = {}) {
  const sceneId = await scenes.getActiveSceneId(db);
  if (sceneId == null || (await scenes.getMode(db)) !== 'battle') return null;
  const list = (shared.rewind ??= []);
  const last = list.at(-1);
  const actions = shared.actions ?? 0;
  if (move != null && last?.move === move && last.sceneId === sceneId && last.actions === actions) return null;
  const step = { label, move, actions, ...(await snapshot(db, shared, sceneId)) };
  list.push(step);
  while (list.length > REWIND_STEPS) list.shift();
  return step;
}

// Forgets a saved step again (what it was saved for did not happen after all).
export function drop(shared, step) {
  if (step) shared.rewind = (shared.rewind ?? []).filter((s) => s !== step);
}

// Saves, runs `fn`, and forgets the save again when `fn` fails.
export async function around(db, shared, label, fn, opts) {
  const step = await record(db, shared, label, opts);
  try {
    return await fn(step);
  } catch (err) {
    drop(shared, step);
    throw err;
  }
}

export const labels = (shared) => [...(shared.rewind ?? [])].reverse().map((s) => s.label);

export function clear(shared) {
  shared.rewind = [];
}

// A sheet as it is `now` with the state of the fight as it was `then` (0.2.61, decided): HP, AP, statuses, Effects, the body and its wounds,
// uses, what is equipped, Help Dice, the stored action and the numbers kept for the next attack. Everything typed on the sheet, its items,
// spells and features stay as they are now.
export function fightBack(now, then) {
  const next = structuredClone(now);
  const old = structuredClone(then);
  next.hp = { ...next.hp, current: old.hp.current, temp: old.hp.temp };
  next.ap = { ...next.ap, current: old.ap.current };
  next.rest = old.rest;
  for (const k of ['apHeld', 'doomTaken', 'statuses', 'statusGroups', 'oxApplied', 'nextAttack', 'cast', 'stored', 'helpDice', 'body']) next[k] = old[k];
  const itemThen = new Map(old.items.map((it) => [it.id, it]));
  for (const it of next.items) {
    const was = itemThen.get(it.id);
    if (!was) continue;
    if (it.uses && was.uses) it.uses.current = Math.min(it.uses.max, was.uses.current);
    if (JSON.stringify(it.equip) === JSON.stringify(was.equip)) it.equipped = was.equipped;
  }
  const spellThen = new Map(old.spells.map((sp) => [sp.id, sp]));
  for (const sp of next.spells) {
    const was = spellThen.get(sp.id);
    if (!was) continue;
    sp.uses.current = Math.min(sp.uses.max, was.uses.current);
    sp.stabilization = was.stabilization;
    sp.destroyed = was.destroyed;
  }
  // Effects while equipped of items that came since stay on.
  next.effects = [...old.effects, ...next.effects.filter((e) => e.item && !itemThen.has(e.item.id))];
  return sheets.normalizeSheet(next);
}

// Puts the newest saved step back. Returns the ids of the characters whose sheets changed.
export async function rewind(db, shared) {
  const list = shared.rewind ?? [];
  const snap = list.at(-1);
  if (!snap) throw new AppError('nothing_to_rewind', 'There is nothing to rewind.');
  if (snap.sceneId !== (await scenes.getActiveSceneId(db))) {
    clear(shared);
    throw new AppError('nothing_to_rewind', 'There is nothing to rewind.');
  }
  list.pop();
  const changed = [];
  const alive = new Set();
  for (const [id, then] of snap.sheets) {
    // Characters deleted since then are left out.
    const now = await sheets.getSheet(db, id).catch(() => null);
    if (!now) continue;
    alive.add(id);
    await sheets.withLock(id, async () => sheets.saveSheet(db, id, fightBack(await sheets.getSheet(db, id), then)));
    shared.healUndo?.delete(id);
    changed.push(id);
  }
  await putBack(db, 'battle_tokens', snap.sceneId, snap.tokens.filter((t) => t.character_id == null || alive.has(Number(t.character_id))));
  await putBack(db, 'battle_marks', snap.sceneId, snap.marks);
  shared.combat = snap.combat;
  if (snap.cards) await shared.undo.restore(snap.cards);
  shared.actions = (shared.actions ?? 0) + 1;
  return changed;
}
