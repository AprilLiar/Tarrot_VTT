import { T } from '../../../shared/localization.js';

// What the picker says about the latest update (see the README, "Patch note"). EVERY push to main bumps `version` (the patch number; both
// package.json files and their lockfiles carry the same) and rewrites `note`: one sentence on what that push changed, with its Russian row
// in LOCALIZATION.md. server/test/patchNotes.test.js checks that the versions match.
export const PATCH = {
  version: '0.2.43',
  note: T('Phone sheet: the Sheet | Arcane bar stays pinned and forms a gilded frame with the section rail; the Arcane footer fits the screen; the Action Builder names the chosen Action and shows Stance Effects by name.'),
};
