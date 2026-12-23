import { T } from './localization.js';
import { BANDS } from './stances.js';

// Races of NPCs (see the README, "Races"): picked by the GM on an NPC's sheet, never on a player character's.
//  - Elf: may let blood with a Rest Point instead of HP, for no AP.
//  - Iarch: has one Zodiac. It knows every Stance of it (also ones made later) and no other, and always reaches the last band, without a roll.
//  - The others do nothing for now.
export const RACES = ['human', 'elf', 'dwarf', 'other', 'iarch'];
export const RACE_LABELS = { human: T('Human [race]'), elf: T('Elf'), dwarf: T('Dwarf'), other: T('Other [race]'), iarch: T('Iarch') };

export const isElf = (sheet) => sheet?.race === 'elf';
export const isIarch = (sheet) => sheet?.race === 'iarch';

// Whether a character may use a Stance (the whole Stance, with its list of who learned it).
export const canUseStance = (stance, characterId, sheet) => (isIarch(sheet) ? sheet.iarchSign === stance.sign : stance.learned.includes(characterId));

// The Stance total a character reaches without rolling, or null when it rolls.
export const fixedStanceTotal = (sheet) => (isIarch(sheet) ? BANDS.at(-1).min : null);
