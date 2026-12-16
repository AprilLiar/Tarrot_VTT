import { T } from '../../../shared/localization.js';

// What the picker says about the latest update (see the README, "Patch note"). EVERY push to main bumps `version` (the patch number; both
// package.json files and their lockfiles carry the same) and rewrites `note`: one sentence on what that push changed, with its Russian row
// in LOCALIZATION.md. server/test/patchNotes.test.js checks that the versions match.
export const PATCH = {
  version: '0.2.35',
  note: T('The Arcane tab now looks like a grimoire: gilded frames and engraved lettering, a zodiac wheel for Stances, tall Tarot Cards, spell scrolls with wax seals and gem stones.'),
};
