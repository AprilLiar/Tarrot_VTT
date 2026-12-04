import { T } from '../../../shared/localization.js';

// What the picker says about the latest update (see the README, "Patch note"). EVERY push to main bumps `version` (the patch number; both
// package.json files and their lockfiles carry the same) and rewrites `note`: one sentence on what that push changed, with its Russian row
// in LOCALIZATION.md. server/test/patchNotes.test.js checks that the versions match.
export const PATCH = {
  version: '0.2.13',
  note: T('Targeting from the map with right click and T, coloured target markers for every user, your own colour in Settings and the chat, targets on the small sheet, and centred numbers on the bars.'),
};
