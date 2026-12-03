import { T } from '../../../shared/localization.js';

// What the picker says about the latest update (see the README, "Patch note"). EVERY push to main bumps `version` (the patch number; both
// package.json files and their lockfiles carry the same) and rewrites `note`: one sentence on what that push changed, with its Russian row
// in LOCALIZATION.md. server/test/patchNotes.test.js checks that the versions match.
export const PATCH = {
  version: '0.2.6',
  note: T('Called shots and wounds: one target lets you pick a body part or attack generically for +2, armor on the part adds to its Defence, damage is recorded on body parts, Heavy Hits open wounds, and the GM can edit the Wounds library.'),
};
