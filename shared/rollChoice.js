import * as D from './rules-data.js';

// A roll something can make (a Basic Action, a Heal or Temp HP): the same kinds as the sheet's rolls (shared/roll-plan.js).
// { kind: 'weapon' | 'attribute' | 'skill' | 'mastery', key } or null.
export function normalizeActionRoll(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.kind === 'weapon') return { kind: 'weapon', key: 'prime' };
  if (raw.kind === 'attribute' && D.STATS.includes(raw.key)) return { kind: 'attribute', key: raw.key };
  if (raw.kind === 'skill' && D.SKILLS.some((s) => s.key === raw.key)) return { kind: 'skill', key: raw.key };
  if (raw.kind === 'mastery' && D.MASTERIES.includes(raw.key)) return { kind: 'mastery', key: raw.key };
  return null;
}
