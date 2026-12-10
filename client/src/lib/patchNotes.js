import { T } from '../../../shared/localization.js';

// What the picker says about the latest update (see the README, "Patch note"). EVERY push to main bumps `version` (the patch number; both
// package.json files and their lockfiles carry the same) and rewrites `note`: one sentence on what that push changed, with its Russian row
// in LOCALIZATION.md. server/test/patchNotes.test.js checks that the versions match.
export const PATCH = {
  version: '0.2.27',
  note: T('Spontaneous Action is now Improvised Action; Heal and Temp HP (fixed or rolled against a DC) can be given by Improvised Actions, Stance bands, Enhancements and weapons.'),
};
