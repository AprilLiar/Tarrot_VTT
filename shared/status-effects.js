import * as D from './rules-data.js';
import { activeStatuses } from './status-rules.js';

// How statuses change Attribute, Save and Skill rolls. Used by the server (which
// makes every roll) and by the client (to preview the effects in the roll dialog).
// Effects that need judgement (auto-fail, attacks, "against the source") are not
// automated; attack-related statuses arrive with attacks in Phase 6.
//
// Advantage and Disadvantage work in levels, as in DC20: each level adds one
// d20 to the roll, and the roll keeps the highest (net Advantage) or the lowest
// (net Disadvantage). Advantage and Disadvantage levels cancel each other out.

const PHYSICAL = ['strength', 'dexterity'];
const MENTAL = ['intelligence', 'spirit'];

// `scales`: the effect is X levels for a stack of X; otherwise it is 1 level.
// `kinds` are roll kinds; `stats` restricts by the stat the roll ends up using.
// `levels` is negative for Disadvantage. `modifier` is a flat change (negative = penalty).
const EFFECTS = [
  { status: 'dazed', kinds: ['attribute', 'skill'], stats: MENTAL, levels: -1, scales: true },
  { status: 'disoriented', kinds: ['save'], stats: MENTAL, levels: -1, scales: true },
  { status: 'impaired', kinds: ['attribute', 'skill'], stats: PHYSICAL, levels: -1, scales: true },
  { status: 'weakened', kinds: ['save'], stats: PHYSICAL, levels: -1, scales: true },
  { status: 'grappled', kinds: ['save'], stats: ['dexterity'], levels: -1 },
  { status: 'immobilized', kinds: ['save'], stats: ['dexterity'], levels: -1 },
  { status: 'restrained', kinds: ['save'], stats: ['dexterity'], levels: -1 },
  { status: 'exhaustion', kinds: ['attribute', 'save', 'skill'], masteries: ['stances', 'manifestation'], modifier: -1, scales: true },
  // Combat Mastery rolls: Impaired and Hindered weigh on Stance rolls (the physical ones), Dazed on Manifest rolls
  // (the mental ones). No status here changes a Magic roll, and Exhaustion reaches the Stance and Manifest rolls but not Magic; only Blood
  // Oxidization does (shared/oxidization.js, applied in shared/roll-plan.js).
  { status: 'impaired', kinds: [], masteries: ['stances'], levels: -1, scales: true },
  { status: 'hindered', kinds: [], masteries: ['stances'], levels: -1, scales: true },
  { status: 'dazed', kinds: [], masteries: ['manifestation'], levels: -1, scales: true },
];

// The stat a roll ends up using (after "higher of" and Prime rules), or null.
export function resolveStat(sheet, kind, key) {
  if (kind === 'attribute') return D.STATS.includes(key) ? key : null;
  if (kind === 'save') {
    const group = D.GROUP_SAVES[key];
    if (group) {
      const total = (s) => sheet.stats[s] + sheet.xDefence[s];
      return group.stats.reduce((best, s) => (total(s) > total(best) ? s : best), group.stats[0]);
    }
    return D.SAVE_STATS.includes(key) ? key : null;
  }
  if (kind === 'skill') {
    const skill = D.SKILLS.find((s) => s.key === key);
    return skill ? D.skillStat(sheet.stats, skill).stat : null;
  }
  return null;
}

// `key` is the Combat Mastery of a 'mastery' roll ('magic', 'stances', 'manifestation').
// -> { levels: [{ label, levels }], modifiers: [{ label, value }] }
export function statusEffects(all, kind, stat, key) {
  const statuses = activeStatuses(all); // under Petrified the others do nothing
  const out = { levels: [], modifiers: [] };
  for (const e of EFFECTS) {
    const stacks = statuses?.[e.status];
    if (!stacks) continue;
    if (kind === 'mastery') {
      if (!e.masteries?.includes(key)) continue;
    } else {
      if (!e.kinds.includes(kind)) continue;
      if (e.stats && !e.stats.includes(stat)) continue;
    }
    const info = D.STATUSES.find((s) => s.key === e.status);
    const n = e.scales ? stacks : 1;
    const label = info.stackable ? `${info.name} ${stacks}` : info.name;
    if (e.levels) out.levels.push({ label, levels: e.levels * n });
    if (e.modifier) out.modifiers.push({ label: info.name, value: e.modifier * n });
  }
  return out;
}

// ---- Statuses and attacks (0.2.32, see the README, "Statuses on attacks") ------------------------------------------------------
// The attacker's own statuses on its attack rolls, and the target's on the attacks against it. Each status is a level of Advantage
// (+) or Disadvantage (-); a stackable one with `scales` counts its stacks. Levels from several statuses add up (decided).
const ATTACKER = [
  { status: 'blinded', levels: -1 },
  { status: 'hindered', levels: -1, scales: true },
  { status: 'prone', levels: -1 },
  { status: 'restrained', levels: -1 },
  { status: 'hidden', levels: 1 },
  { status: 'invisible', levels: 1 },
  { status: 'unseen', levels: 1 },
  { status: 'fully_concealed', levels: 1 },
];
const TARGET = [
  { status: 'exposed', levels: 1, scales: true },
  { status: 'blinded', levels: 1 },
  { status: 'restrained', levels: 1 },
  { status: 'fully_stunned', levels: 1 },
  { status: 'paralyzed', levels: 1 },
  { status: 'unconscious', levels: 1 },
  { status: 'stunned', levels: 1, from: 4 }, // Stunned 4 or more is Incapacitated
  { status: 'hidden', levels: -1 },
  { status: 'invisible', levels: -1 },
  { status: 'unseen', levels: -1 },
  { status: 'fully_concealed', levels: -1 },
];
// Cover is a flat penalty to attacks against the character.
const COVER = { half_cover: -2, '3_4_cover': -5 };

const labelOf = (key, stacks) => {
  const info = D.STATUSES.find((s) => s.key === key);
  return info?.stackable ? `${info.name} ${stacks}` : info?.name ?? key;
};
const levelsFrom = (list, statuses) =>
  list
    .filter((e) => (statuses?.[e.status] ?? 0) >= (e.from ?? 1))
    .map((e) => ({ label: labelOf(e.status, statuses[e.status]), levels: e.levels * (e.scales ? statuses[e.status] : 1) }));

// The attacker's statuses on its attack roll: [{ label, levels }].
export const attackerStatusLevels = (statuses) => levelsFrom(ATTACKER, activeStatuses(statuses));

// The target's statuses on an attack against it. `melee`: true for a melee weapon (no Range, or Range 1), false for a ranged one, null
// when unknown (Prone then counts for neither). -> { levels: [{ label, levels }], terms: [{ label, value }] }
export function targetStatusMods(all, { melee = null } = {}) {
  const statuses = activeStatuses(all);
  const levels = levelsFrom(TARGET, statuses);
  if (statuses?.prone && melee != null) levels.push({ label: labelOf('prone', 1), levels: melee ? 1 : -1 });
  const terms = Object.entries(COVER)
    .filter(([key]) => statuses?.[key])
    .map(([key, value]) => ({ label: labelOf(key, 1), value }));
  return { levels, terms };
}

// A melee hit from within 1 Space on a Paralyzed or Unconscious character is a Critical Hit.
export const meleeCritsOn = (all) => {
  const statuses = activeStatuses(all);
  return !!(statuses?.paralyzed || statuses?.unconscious);
};

// The statuses that count against the one who put them on (`by` on the status group): a status added by hand asks who that is.
export const SOURCED_STATUSES = ['taunted', 'frightened', 'intimidated', 'charmed', 'terrified', 'grappled'];
// A target with one of these makes it matter whether an attack is melee or ranged (Prone; the melee Critical Hit on the helpless).
export const meleeMatters = (statuses) => !!(statuses?.prone || meleeCritsOn(statuses));
