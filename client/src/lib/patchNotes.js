import { T } from '../../../shared/localization.js';

// What the picker says about the latest update (see the README, "Patch note"). EVERY push to main bumps `version` (the patch number; both
// package.json files and their lockfiles carry the same) and rewrites `note`: one sentence on what that push changed, with its Russian row
// in LOCALIZATION.md. server/test/patchNotes.test.js checks that the versions match.
export const PATCH = {
  version: '0.2.25',
  note: T('New Action Builder (Arcane tab, sheet and combat card) with costs as icons and presets of action Stances; players can make Spontaneous Actions; smaller presets on the combat card; Combat Masteries and the Resistances, Statuses and Effects moved to the middle column on a computer.'),
};
