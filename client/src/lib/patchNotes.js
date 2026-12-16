import { T } from '../../../shared/localization.js';

// What the picker says about the latest update (see the README, "Patch note"). EVERY push to main bumps `version` (the patch number; both
// package.json files and their lockfiles carry the same) and rewrites `note`: one sentence on what that push changed, with its Russian row
// in LOCALIZATION.md. server/test/patchNotes.test.js checks that the versions match.
export const PATCH = {
  version: '0.2.38',
  note: T('More statuses work on their own: Doomed lowers HP and healing, healing ends Bleeding, Petrified resists and takes no new statuses, flanking with Deafened and Unheard, and checks against the source of fear and charm.'),
};
