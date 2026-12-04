import { T } from '../../../shared/localization.js';

// What the picker says about the latest update (see the README, "Patch note"). EVERY push to main bumps `version` (the patch number; both
// package.json files and their lockfiles carry the same) and rewrites `note`: one sentence on what that push changed, with its Russian row
// in LOCALIZATION.md. server/test/patchNotes.test.js checks that the versions match.
export const PATCH = {
  version: '0.2.16',
  note: T('A phone polish: an iPhone-style sheet with a smoother section rail, icons across the app, square portrait cards in the roster, areas placed on a clear map, and pop-ups that close on a tap outside.'),
};
