import { T } from '../../../shared/localization.js';

// What the picker says about the latest update (see the README, "Patch note"). EVERY push to main bumps `version` (the patch number; both
// package.json files and their lockfiles carry the same) and rewrites `note`: one sentence on what that push changed, with its Russian row
// in LOCALIZATION.md. server/test/patchNotes.test.js checks that the versions match.
export const PATCH = {
  version: '0.2.11',
  note: T('Names can be written in a race script: the GM picks Human (claw-scratched runes), Elven or Dwarven when summoning, and players see the name in that script on the stage and the battle token.'),
};
