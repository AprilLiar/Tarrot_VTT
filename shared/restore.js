import { normalizeActionRoll } from './rollChoice.js';
import { T } from './localization.js';

// Heal and Temp HP (see the README, "Heal and Temp HP"): what an Improvised Action, an action Stance's band, an Enhancement or a weapon
// gives back. Each is
//   { kind: 'heal' | 'temp', to: 'target' | 'self', roll: null | { kind, key }, dc: n | 'auto', fail, pass, per5 }
// Without a roll it gives `pass`. With one, the user rolls it once (for all who get it) against the DC: below it gives `fail`; at or
// above it gives `pass`, plus `per5` for every full 5 over the DC. Healing goes through the usual healing rules (the healing popup);
// Temp HP does not stack (the higher stays).

export const RESTORE_KINDS = ['heal', 'temp'];
export const RESTORE_LABELS = { heal: T('Heal'), temp: T('Temp HP') };
export const MAX_RESTORES = 4;
const MAX_AMOUNT = 999;

const clampInt = (v, min, max, fallback) => (Number.isInteger(v) ? Math.min(max, Math.max(min, v)) : fallback);

export function normalizeRestore(raw) {
  if (!raw || typeof raw !== 'object' || !RESTORE_KINDS.includes(raw.kind)) return null;
  const roll = normalizeActionRoll(raw.roll);
  const out = {
    kind: raw.kind,
    to: raw.to === 'self' ? 'self' : 'target',
    roll,
    dc: raw.dc === 'auto' ? 'auto' : clampInt(raw.dc, 0, 99, 10),
    fail: clampInt(raw.fail, 0, MAX_AMOUNT, 0),
    pass: clampInt(raw.pass, 0, MAX_AMOUNT, 0),
    per5: clampInt(raw.per5, 0, MAX_AMOUNT, 0),
  };
  if (!roll && !out.pass) return null; // nothing to give
  if (roll && !out.fail && !out.pass && !out.per5) return null;
  return out;
}

export const normalizeRestores = (raw) => (Array.isArray(raw) ? raw : []).map(normalizeRestore).filter(Boolean).slice(0, MAX_RESTORES);

// How much a restore gives: without a roll its `pass`; with one, by the roll's total against the DC.
export function restoreAmount(r, total = null, dc = null) {
  if (!r.roll || total == null) return r.pass;
  if (total < dc) return r.fail;
  return r.pass + r.per5 * Math.floor((total - dc) / 5);
}
