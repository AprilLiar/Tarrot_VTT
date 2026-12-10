import { T } from '../../../shared/localization.js';

// What the picker says about the latest update (see the README, "Patch note"). EVERY push to main bumps `version` (the patch number; both
// package.json files and their lockfiles carry the same) and rewrites `note`: one sentence on what that push changed, with its Russian row
// in LOCALIZATION.md. server/test/patchNotes.test.js checks that the versions match.
export const PATCH = {
  version: '0.2.28',
  note: T('A wound that lowers max HP now takes that HP off with the maximum (10/10 hit for 3 with -2 max is 5/8; healing the 3 leaves 8/10); the Action Builder shows what each card does and the damage of a hit.'),
};
