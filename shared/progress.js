import * as D from './rules-data.js';

// Progress (see the README, "Progress"): points a player character collects toward raising a number of its sheet. Every Stat, Stat Defence,
// Skill, Combat Mastery and the Experience Modifier has a bar of its own; the GM can add custom bars, which only tell when they are full.
// A character's progress: { bars: { [key]: { points, size, step } }, custom: [{ id, name, description, points, size }] }; a bar the GM
// never touched is not stored.
export const DEFAULT_SIZE = 10;
export const SIZE_MAX = 9999;
export const GRANT_MAX = 9999;
export const MAX_CUSTOM = 50;

const EXPERIENCE = 'experience';
// The bars, in the order of the sheet. `key` is where the number is on the sheet.
export const BARS = [
  ...D.STATS.map((k) => ({ key: `stats.${k}`, group: 'stats', label: D.STAT_LABELS[k], max: D.STAT_MAX })),
  ...D.SAVE_STATS.map((k) => ({ key: `xDefence.${k}`, group: 'defences', label: `${D.STAT_LABELS[k]} Defence`, max: D.X_DEFENCE_MAX })),
  ...D.SKILLS.map((k) => ({ key: `skills.${k.key}`, group: 'skills', label: k.label, max: D.SKILL_TIER_MAX })),
  ...D.MASTERIES.map((k) => ({ key: `masteries.${k}`, group: 'masteries', label: D.MASTERY_LABELS[k], max: D.MASTERY_MAX })),
  { key: EXPERIENCE, group: 'masteries', label: 'Experience Modifier', max: D.EXPERIENCE_MAX },
];
const BY_KEY = new Map(BARS.map((b) => [b.key, b]));
export const barInfo = (key) => BY_KEY.get(key) ?? null;

export function sheetValue(sheet, key) {
  const [a, b] = key.split('.');
  return b === undefined ? sheet[a] : sheet[a][b];
}
export function raiseSheet(sheet, key, by) {
  const [a, b] = key.split('.');
  if (b === undefined) sheet[a] += by;
  else sheet[a][b] += by;
}

const int = (v, min, max, fallback) => (Number.isInteger(v) ? Math.min(max, Math.max(min, v)) : fallback);
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

const normalizeBar = (r) => {
  const size = int(r?.size, 1, SIZE_MAX, DEFAULT_SIZE);
  return { points: int(r?.points, 0, size - 1, 0), size, step: int(r?.step, 0, SIZE_MAX, 0) };
};
export const normalizeCustom = (r) => {
  const size = int(r?.size, 1, SIZE_MAX, DEFAULT_SIZE);
  return { id: String(r?.id ?? ''), name: str(r?.name, 60), description: str(r?.description, 500), size, points: int(r?.points, 0, size, 0) };
};
export function normalizeProgress(raw) {
  const bars = {};
  for (const b of BARS) if (raw?.bars?.[b.key]) bars[b.key] = normalizeBar(raw.bars[b.key]);
  return { bars, custom: (Array.isArray(raw?.custom) ? raw.custom : []).slice(0, MAX_CUSTOM).map(normalizeCustom).filter((c) => c.id && c.name) };
}
export const barOf = (progress, key) => progress.bars[key] ?? normalizeBar(null);

// Adds points to one bar whose number is `value` now: a full bar raises the number by 1 and starts again with the points left over, longer
// by its step. At the number's maximum the points left over are dropped. -> { bar, raised }
export function fillBar(bar, value, max, points) {
  const next = { ...bar, points: bar.points + points };
  let raised = 0;
  while (value + raised < max && next.points >= next.size) {
    next.points -= next.size;
    next.size = Math.min(SIZE_MAX, next.size + next.step);
    raised += 1;
  }
  if (value + raised >= max) next.points = 0;
  return { bar: next, raised };
}

// What a viewer gets: the GM every bar; the player only those with at least 1 point, without the step.
export function progressView(progress, { gm }) {
  const bars = BARS.map((b) => ({ key: b.key, ...barOf(progress, b.key) }));
  if (gm) return { bars, custom: progress.custom };
  return { bars: bars.filter((b) => b.points > 0).map(({ key, points, size }) => ({ key, points, size })), custom: progress.custom.filter((c) => c.points > 0) };
}
