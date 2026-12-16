import { T } from '../../../shared/localization.js';

// What the picker says about the latest update (see the README, "Patch note"). EVERY push to main bumps `version` (the patch number; both
// package.json files and their lockfiles carry the same) and rewrites `note`: one sentence on what that push changed, with its Russian row
// in LOCALIZATION.md. server/test/patchNotes.test.js checks that the versions match.
export const PATCH = {
  version: '0.2.37',
  note: T('Statuses now stop actions and moves: Incapacitated and the like cannot act, Physical Saves fail on their own, Slowed, Prone and Blinded cost Movement, Tethered and fear limit where you go, and Prone has Stand up.'),
};
