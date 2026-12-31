import { AppError } from './errors.js';
import { isCasting } from '../shared/manifest.js';
import { STATUS_NAMES, TERRIFIED_ACTIONS, incapacitatedBy } from '../shared/status-rules.js';

// Refuses an action of a character whose statuses forbid it (0.2.37, decided: refused for everyone, the GM included).
//  - Incapacitated, Paralyzed, Unconscious, Petrified, Fully Stunned and Stunned 4 or more: nothing at all.
//  - Terrified: only the Basic Actions Move and Dodge (`basicId`); no attack, Improvised Action or Stance.
//  - Casting a Manifestation (0.2.63): nothing at all until it is ready to be released.
export function requireCanAct(name, sheet, { basicId = null } = {}) {
  const by = incapacitatedBy(sheet.statuses);
  if (by) throw new AppError('incapacitated', '{name} is {status} and cannot act.', { name, status: { t: STATUS_NAMES[by] } });
  if (isCasting(sheet)) throw new AppError('casting', '{name} is casting a Manifestation and can do nothing else until it is ready.', { name });
  if (sheet.statuses?.terrified && !TERRIFIED_ACTIONS.includes(basicId)) {
    throw new AppError('terrified', '{name} is Terrified: it can only Move away or Dodge.', { name });
  }
}
