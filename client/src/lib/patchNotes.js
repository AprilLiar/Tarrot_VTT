import { T } from '../../../shared/localization.js';

// What the picker says about the latest update (see the README, "Patch note"). EVERY push to main bumps `version` (the patch number; both
// package.json files and their lockfiles carry the same) and rewrites `note`: one sentence on what that push changed, with its Russian row
// in LOCALIZATION.md. server/test/patchNotes.test.js checks that the versions match.
export const PATCH = {
  version: '0.2.15',
  note: T('A pass over the interface: a section rail on the phone sheet, a foldable map tool bar, targets beside Done, a roster grid with search, (i) help, loading placeholders and clearer hover, focus and touch targets.'),
};
