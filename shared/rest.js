import { healAfterDoom } from './status-rules.js';
import { healRoom } from './body.js';

// Rests and Rest Points (see the README, "Rests"): a character has Rest Points (RP) up to its Strength score (at least 1). A Short Rest
// or a Long Rest spends RP to heal, 1 RP for 1 HP (never past the maximum HP); a Long Rest then gives back 1 RP at its end. Rests are
// taken outside combat, by the character's player or the GM.
export const REST_KINDS = ['short', 'long'];

export const restMax = (sheet) => Math.max(1, sheet?.stats?.strength ?? 0);

// The most RP a rest can spend now (each heals 1 HP, up to the maximum HP, and on into the HP held by max-HP wounds; see shared/body.js).
export const restSpendMax = (sheet) => Math.max(0, Math.min(sheet.rest?.current ?? 0, healRoom(sheet)));

// -> { hp, rp } after the rest, or a problem: 'bad_kind' | 'bad_spend'.
export function takeRest(sheet, kind, spend) {
  if (!REST_KINDS.includes(kind)) return { problem: 'bad_kind' };
  if (!Number.isInteger(spend) || spend < 0 || spend > restSpendMax(sheet)) return { problem: 'bad_spend' };
  // A rest is one healing: Doomed X heals X less (shared/status-rules.js).
  const hp = sheet.hp.current + healAfterDoom(sheet.statuses, spend);
  let rp = sheet.rest.current - spend;
  if (kind === 'long') rp = Math.min(restMax(sheet), rp + 1);
  return { hp, rp };
}
