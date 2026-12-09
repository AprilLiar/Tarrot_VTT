import { T } from '../../../shared/localization.js';

// What the picker says about the latest update (see the README, "Patch note"). EVERY push to main bumps `version` (the patch number; both
// package.json files and their lockfiles carry the same) and rewrites `note`: one sentence on what that push changed, with its Russian row
// in LOCALIZATION.md. server/test/patchNotes.test.js checks that the versions match.
export const PATCH = {
  version: '0.2.19',
  note: T('Fine Tuning is now balanced: runes have values, Logic and Modifiers combine them, every Circle must name a Spell Stone, and Imbalance makes spells harder to keep and can lash back. Older drafts and Created Spells were cleared.'),
};
