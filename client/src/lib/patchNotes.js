import { T } from '../../../shared/localization.js';

// What the picker says about the latest update (see the README, "Patch note"). EVERY push to main bumps `version` (the patch number; both
// package.json files and their lockfiles carry the same) and rewrites `note`: one sentence on what that push changed, with its Russian row
// in LOCALIZATION.md. server/test/patchNotes.test.js checks that the versions match.
export const PATCH = {
  version: '0.2.34',
  note: T('Stances and Enhancements can now cost an Attack roll penalty, Disadvantage, less damage or range, or an Effect on yourself; Effects pick the targets or the user with a clear choice; windows no longer shrink when you switch tabs or bands.'),
};
