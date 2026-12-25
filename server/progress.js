import { randomUUID } from 'node:crypto';
import { AppError } from './errors.js';
import * as sheets from './sheet.js';
import { BARS, GRANT_MAX, MAX_CUSTOM, SIZE_MAX, barInfo, barOf, fillBar, normalizeCustom, normalizeProgress, raiseSheet, sheetValue } from '../shared/progress.js';

// Progress of player characters (see the README, "Progress"), in a table of its own: the GM's sizes and points never travel with the sheet.
export const PROGRESS_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS progress (
     character_id INTEGER PRIMARY KEY,
     data TEXT NOT NULL
   )`,
];

export async function getProgress(db, characterId) {
  const r = await db.execute({ sql: 'SELECT data FROM progress WHERE character_id = ?', args: [characterId] });
  let raw = null;
  try {
    raw = JSON.parse(r.rows[0]?.data ?? 'null');
  } catch {
    // An unreadable row counts as none.
  }
  return normalizeProgress(raw);
}
const save = (db, characterId, data) =>
  db.execute({ sql: 'INSERT INTO progress (character_id, data) VALUES (?, ?) ON CONFLICT(character_id) DO UPDATE SET data = excluded.data', args: [characterId, JSON.stringify(data)] });
export const deleteProgress = (db, characterId) => db.execute({ sql: 'DELETE FROM progress WHERE character_id = ?', args: [characterId] });

const whole = (v, min, max, what) => {
  if (!Number.isInteger(v) || v < min || v > max) throw new AppError('bad_value', '{what} must be a whole number from {min} to {max}.', { what: { t: what }, min, max });
  return v;
};

// Every change of a character's progress runs under the lock of its sheet (updateSheet), so a grant and a raised number stay together.
// `fn(progress, sheet)` changes both in place. -> { progress, sheet, ...what fn returned }
async function change(db, characterId, fn) {
  let out = null;
  const sheet = await sheets.updateSheet(db, characterId, async (s) => {
    const next = structuredClone(s);
    const progress = await getProgress(db, characterId);
    const extra = fn(progress, next);
    await save(db, characterId, progress);
    out = { progress, ...extra };
    return sheets.normalizeSheet(next);
  });
  return { ...out, sheet };
}

// Points to several values of one character at once: `gains` [{ key, points }], where `key` is a bar's key or a custom bar's id.
// -> { progress, sheet, given: [{ name, points }], raised: [{ key, name, value }], filled: [name] }; `name` is { t } for a rule's name.
export function grant(db, characterId, gains) {
  if (!Array.isArray(gains) || !gains.length || gains.length > BARS.length + MAX_CUSTOM || new Set(gains.map((g) => g?.key)).size !== gains.length) throw new AppError('bad_value', 'Nothing to grant.');
  return change(db, characterId, (progress, sheet) => {
    const given = [];
    const raised = [];
    const filled = [];
    for (const g of gains) {
      const points = whole(g.points, 1, GRANT_MAX, 'Points');
      const info = barInfo(g.key);
      if (info) {
        const value = sheetValue(sheet, g.key);
        if (value >= info.max) throw new AppError('at_max', '{name} is at its maximum.', { name: { t: info.label } });
        const r = fillBar(barOf(progress, g.key), value, info.max, points);
        progress.bars[g.key] = r.bar;
        given.push({ name: { t: info.label }, points });
        if (r.raised) {
          raiseSheet(sheet, g.key, r.raised);
          raised.push({ key: g.key, by: r.raised, name: { t: info.label }, value: value + r.raised });
        }
        continue;
      }
      const custom = progress.custom.find((c) => c.id === g.key);
      if (!custom) throw new AppError('not_found', 'That bar no longer exists.');
      if (custom.points >= custom.size) throw new AppError('full', '{name} is already full.', { name: custom.name });
      custom.points = Math.min(custom.size, custom.points + points);
      given.push({ name: custom.name, points });
      if (custom.points === custom.size) filled.push(custom.name);
    }
    return { given, raised, filled };
  });
}

// The GM's edit by hand: points, size and step of a bar. Points that fill the bar work like granted ones: the number is raised, as often as they
// allow, and what is left over stays. A size alone never raises a number, so it must stay above the points. -> as `grant`, nothing in `given`
export function editBar(db, characterId, p) {
  const info = barInfo(p.key);
  if (!info) throw new AppError('bad_value', 'Unknown bar.');
  return change(db, characterId, (progress, sheet) => {
    const bar = { ...barOf(progress, p.key) };
    if (p.size !== undefined) bar.size = whole(p.size, 1, SIZE_MAX, 'Bar size');
    if (p.step !== undefined) bar.step = whole(p.step, 0, SIZE_MAX, 'Growth');
    if (p.points === undefined) {
      if (bar.points >= bar.size) throw new AppError('bad_value', 'The size of the bar must stay above its points.');
      progress.bars[p.key] = bar;
      return { given: [], raised: [], filled: [] };
    }
    const points = whole(p.points, 0, SIZE_MAX, 'Points');
    const value = sheetValue(sheet, p.key);
    if (points && value >= info.max) throw new AppError('at_max', '{name} is at its maximum.', { name: { t: info.label } });
    const r = fillBar({ ...bar, points: 0 }, value, info.max, points);
    progress.bars[p.key] = r.bar;
    if (!r.raised) return { given: [], raised: [], filled: [] };
    raiseSheet(sheet, p.key, r.raised);
    return { given: [], raised: [{ key: p.key, by: r.raised, name: { t: info.label }, value: value + r.raised }], filled: [] };
  });
}

function customFrom(p, base) {
  const next = { ...base };
  if (p.name !== undefined) {
    if (typeof p.name !== 'string' || !p.name.trim()) throw new AppError('bad_name', 'A name is required.');
    next.name = p.name;
  }
  if (p.description !== undefined) next.description = p.description;
  if (p.size !== undefined) next.size = whole(p.size, 1, SIZE_MAX, 'Bar size');
  // More points than the bar holds fill it (normalizeCustom keeps them at its size).
  if (p.points !== undefined) next.points = whole(p.points, 0, SIZE_MAX, 'Points');
  return normalizeCustom(next);
}
// Adds a custom bar (no `id`) or changes one.
export function saveCustom(db, characterId, p) {
  return change(db, characterId, (progress) => {
    if (p.id == null) {
      if (progress.custom.length >= MAX_CUSTOM) throw new AppError('limit', 'Too many bars.');
      if (typeof p.name !== 'string') throw new AppError('bad_name', 'A name is required.');
      progress.custom.push(customFrom({ ...p, points: 0 }, { id: randomUUID(), description: '' }));
      return { given: [], raised: [], filled: [] };
    }
    const i = progress.custom.findIndex((c) => c.id === p.id);
    if (i < 0) throw new AppError('not_found', 'That bar no longer exists.');
    const was = progress.custom[i];
    const now = customFrom(p, was);
    progress.custom[i] = now;
    return { given: [], raised: [], filled: now.points === now.size && was.points < was.size ? [now.name] : [] };
  });
}
export function deleteCustom(db, characterId, id) {
  return change(db, characterId, (progress) => {
    if (!progress.custom.some((c) => c.id === id)) throw new AppError('not_found', 'That bar no longer exists.');
    progress.custom = progress.custom.filter((c) => c.id !== id);
  });
}

// A Rewind puts back whole sheets: the numbers raised since then are raised in what it saved too, or the points would be gone for nothing.
export function raiseInRewind(shared, characterId, raised) {
  for (const step of shared.rewind ?? []) {
    const saved = step.sheets?.[characterId];
    if (!saved || !raised.length) continue;
    const sheet = sheets.normalizeSheet(typeof saved === 'string' ? JSON.parse(saved) : saved);
    for (const r of raised) raiseSheet(sheet, r.key, r.by);
    step.sheets[characterId] = typeof saved === 'string' ? JSON.stringify(sheet) : sheet;
  }
}
