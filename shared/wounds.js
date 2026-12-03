import * as D from './rules-data.js';
import { T } from './localization.js';
import { normalizeParts } from './effects.js';
import { normalizeApply } from './statuses.js';
import { bodyDice } from './body.js';

// Wounds (see the README, "Body, equipment and armor"). A Heavy Hit or better opens one on the part it hit. The wound index is rolled
// (Heavy 1d10, Brutal 2d10 keeping the higher, Critical 7 + d3); 1-5 come from the part's list, 6-10 from the damage type's list
// (True damage uses Bludgeoning). The 80 slots are a fixed library the GM can edit; these are the defaults.
//
//   slot definition: { slot, name, text, parts: [Effect parts], starts: [{ key, stacks, duration }], hand, healFactor }
//     parts       penalties while the wound is open (run as an Effect instance on the sheet)
//     starts      statuses put on once, when it opens (no Save)
//     hand        { bonus, adv, disable, noTwo } for Hand wounds: attacks with what that hand holds; `disable` drops the held item
//                 and the hand holds nothing until healed; `noTwo` the hand cannot help hold a two-handed item
//     healFactor  1, or 2: the wound needs twice its damage healed to close

export const PART_LISTS = ['head', 'chest', 'hand', 'leg'];
export const PART_LIST_LABELS = { head: T('Head'), chest: T('Chest'), hand: T('Hand'), leg: T('Leg') };
export const listOfPart = (part) => (part === 'left_hand' || part === 'right_hand' ? 'hand' : part === 'left_leg' || part === 'right_leg' ? 'leg' : part);
export const WOUND_SLOTS = [...PART_LISTS.flatMap((l) => [1, 2, 3, 4, 5].map((i) => `${l}:${i}`)), ...D.DAMAGE_TYPES.flatMap((k) => [6, 7, 8, 9, 10].map((i) => `${k}:${i}`))];

// The slot a wound comes from: 1-5 by the part's list, 6-10 by the damage type.
export function woundSlot(part, kind, index) {
  if (index <= 5) return `${listOfPart(part)}:${index}`;
  return `${D.DAMAGE_TYPES.includes(kind) ? kind : 'bludgeoning'}:${index}`;
}

// The wound index for a hit: -> { index, dice: [numbers], rule } or null when the hit opens no wound.
export function woundIndex(result, rng = bodyDice.rng) {
  const d = (n) => 1 + Math.floor(rng() * n);
  if (result.critical) {
    const r = d(3);
    return { index: 7 + r, dice: [r], rule: 'crit' };
  }
  if (result.severity === 'brutal') {
    const a = d(10);
    const b = d(10);
    return { index: Math.max(a, b), dice: [a, b], rule: 'brutal' };
  }
  if (result.severity === 'heavy') {
    const a = d(10);
    return { index: a, dice: [a], rule: 'heavy' };
  }
  return null;
}

const clampInt = (v, lo, hi, d = 0) => (Number.isInteger(v) ? Math.min(hi, Math.max(lo, v)) : d);
const str = (v, max, d = '') => (typeof v === 'string' ? v.slice(0, max) : d);

export function normalizeHand(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const h = { bonus: clampInt(raw.bonus, -20, 20), adv: clampInt(raw.adv, -5, 5), disable: raw.disable === true, noTwo: raw.noTwo === true };
  return h.bonus || h.adv || h.disable || h.noTwo ? h : null;
}

export function normalizeStarts(raw) {
  const out = [];
  for (const s of Array.isArray(raw) ? raw : []) {
    const a = normalizeApply(s);
    if (!a || out.some((x) => x.key === a.key) || out.length >= 6) continue;
    out.push({ key: a.key, stacks: a.stacks, duration: a.duration === 'repeated' ? 'long' : a.duration });
  }
  return out;
}

export function normalizeWoundDef(raw, slot) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    slot,
    name: str(r.name, D.NAME_MAX, 'Wound').trim() || 'Wound',
    text: str(r.text, D.TEXT_MAX),
    parts: normalizeParts(r.parts),
    starts: normalizeStarts(r.starts),
    hand: listOfPart(slot.split(':')[0]) === 'hand' || slot.startsWith('hand:') ? normalizeHand(r.hand) : null,
    healFactor: r.healFactor === 2 ? 2 : 1,
  };
}

// ---- The defaults ---------------------------------------------------------------------------------------------------------
const dis = (scope, n = 1) => ({ type: 'roll', scope, adv: -n, bonus: 0, dice: [] });
const rolls = (stat, n = 1) => [dis(`stat:${stat}`, n), dis(`save:${stat}`, n)]; // "Strength rolls": the Attribute roll and the Save
const skill = (key, n = 1) => dis(`skill:${key}`, n);
const def = (physical, mental = 0) => ({ type: 'defence', physical, mental });
const move = (n) => ({ type: 'stats', movement: n, maxAp: 0, maxHp: 0 });
const maxHp = (n) => ({ type: 'stats', movement: 0, maxAp: 0, maxHp: n });
const maxAp = (n) => ({ type: 'stats', movement: 0, maxAp: n, maxHp: 0 });
const vuln = (kind, n = 1) => ({ type: 'resist', kind, mode: 'flat', flat: -n });
const st = (key, stacks = 1, duration = 'long') => ({ key, stacks, duration });
const w = (name, text, parts = [], starts = [], extra = {}) => ({ name, text, parts, starts, ...extra });

const DEFAULTS = {
  'head:1': w(T('Ringing Ears'), T('Disadvantage 1 on Awareness.'), [skill('awareness')]),
  'head:2': w(T('Split Brow'), T('Disadvantage 1 on Awareness and Symbolism.'), [skill('awareness'), skill('symbolism')]),
  'head:3': w(T('Concussion'), T('Disadvantage 1 on Intelligence and Spirit rolls. Starts with Dazed 1.'), [...rolls('intelligence'), ...rolls('spirit')], [st('dazed')]),
  'head:4': w(T('Cracked Jaw'), T('Disadvantage 1 on Likability, Mental Defence -1. Starts with Dazed 1.'), [skill('likability'), def(0, -1)], [st('dazed')]),
  'head:5': w(T('Skull Fracture'), T('Disadvantage 1 on all attacks and on Mental Saves. Starts with Dazed 2.'), [dis('attacks'), dis('save:mental')], [st('dazed', 2)]),
  'chest:1': w(T('Bruised Ribs'), T('Disadvantage 1 on Stamina.'), [skill('stamina')]),
  'chest:2': w(T('Cracked Ribs'), T('Disadvantage 1 on Strength rolls.'), rolls('strength')),
  'chest:3': w(T('Torn Muscles'), T('Disadvantage 1 on Strength rolls and Weight Manipulation, Physical Defence -1.'), [...rolls('strength'), skill('weight_manipulation'), def(-1)]),
  'chest:4': w(T('Punctured Lung'), T('Disadvantage 1 on Stamina and Physical Saves. Starts with Bleeding 1.'), [skill('stamina'), dis('save:physical')], [st('bleeding')]),
  'chest:5': w(T('Crushed Chest'), T('Maximum AP -1.'), [maxAp(-1)]),
  'hand:1': w(T('Jammed Fingers'), T('-1 to attacks with what this hand holds.'), [], [], { hand: { bonus: -1 } }),
  'hand:2': w(T('Sprained Wrist'), T('-2 to attacks with what this hand holds.'), [], [], { hand: { bonus: -2 } }),
  'hand:3': w(T('Deep Gash'), T('-2 to attacks with what this hand holds. Starts with Bleeding 1.'), [], [st('bleeding')], { hand: { bonus: -2 } }),
  'hand:4': w(T('Broken Fingers'), T('Disadvantage 1 on attacks with what this hand holds; it cannot help hold a two-handed item.'), [], [], { hand: { adv: -1, noTwo: true } }),
  'hand:5': w(T('Shattered Arm'), T('Drops what this hand holds; the hand cannot hold anything until healed (worn items stay).'), [], [], { hand: { disable: true } }),
  'leg:1': w(T('Twisted Ankle'), T('Movement -1.'), [move(-1)]),
  'leg:2': w(T('Torn Calf'), T('Movement -1, Disadvantage 1 on Dexterity rolls.'), [move(-1), ...rolls('dexterity')]),
  'leg:3': w(T('Deep Thigh Cut'), T('Movement -2.'), [move(-2)]),
  'leg:4': w(T('Dislocated Knee'), T('Movement -2, Disadvantage 1 on Dexterity rolls.'), [move(-2), ...rolls('dexterity')]),
  'leg:5': w(T('Shattered Leg'), T('Movement -3.'), [move(-3)]),

  'fire:6': w(T('Scorched Skin'), T('Fire vulnerability 1.'), [vuln('fire')]),
  'fire:7': w(T('Blistered Burns'), T('Disadvantage 1 on Stamina. Starts with Burning 1.'), [skill('stamina')], [st('burning')]),
  'fire:8': w(T('Charred Flesh'), T('Physical Defence -1, maximum HP -2.'), [def(-1), maxHp(-2)]),
  'fire:9': w(T('Seared Nerves'), T('Disadvantage 1 on all attacks. Starts with Burning 2.'), [dis('attacks')], [st('burning', 2)]),
  'fire:10': w(T('Immolated'), T('Maximum HP -5. Starts with Burning 3 and Exhaustion 1.'), [maxHp(-5)], [st('burning', 3), st('exhaustion')]),
  'cold:6': w(T('Frostnip'), T('Disadvantage 1 on Fine Motor Skills.'), [skill('fine_motor_skills')]),
  'cold:7': w(T('Numb Limbs'), T('Movement -1.'), [move(-1)]),
  'cold:8': w(T('Frostbite'), T('Maximum HP -2. Starts with Slowed 1.'), [maxHp(-2)], [st('slowed')]),
  'cold:9': w(T('Frozen Blood'), T('Disadvantage 1 on Physical Saves and Speed.'), [dis('save:physical'), skill('speed')]),
  'cold:10': w(T('Deep Freeze'), T('Maximum AP -1. Starts with Immobilized (1 Minute).'), [maxAp(-1)], [st('immobilized', 1, 'minute')]),
  'acid:6': w(T('Etched Skin'), T('Acid vulnerability 1.'), [vuln('acid')]),
  'acid:7': w(T('Corroded Gear'), T('Physical Defence -1.'), [def(-1)]),
  'acid:8': w(T('Melting Flesh'), T('Disadvantage 1 on Stamina. Starts with Bleeding 1.'), [skill('stamina')], [st('bleeding')]),
  'acid:9': w(T('Burned Eyes'), T('Disadvantage 1 on Awareness. Starts with Blinded (1 Minute).'), [skill('awareness')], [st('blinded', 1, 'minute')]),
  'acid:10': w(T('Dissolving'), T('Maximum HP -4, Physical Defence -2. Starts with Blood Oxidization 1.'), [maxHp(-4), def(-2)], [st('blood_oxidization')]),
  'poison:6': w(T('Nausea'), T('Disadvantage 1 on Stamina.'), [skill('stamina')]),
  'poison:7': w(T('Tainted Blood'), T('Starts with Weakened 1.'), [], [st('weakened')]),
  'poison:8': w(T('Fever'), T('Disadvantage 1 on Intelligence and Spirit rolls.'), [...rolls('intelligence'), ...rolls('spirit')]),
  'poison:9': w(T('Toxic Shock'), T('Disadvantage 1 on Physical Saves. Starts with Dazed 1.'), [dis('save:physical')], [st('dazed')]),
  'poison:10': w(T('Lethal Dose'), T('Maximum HP -3. Starts with Doomed 1 and Weakened 2.'), [maxHp(-3)], [st('doomed'), st('weakened', 2)]),
  'lightning:6': w(T('Static Jolt'), T('Disadvantage 1 on Initiative.'), [dis('initiative')]),
  'lightning:7': w(T('Twitching Muscles'), T('Disadvantage 1 on Fine Motor Skills and Speed.'), [skill('fine_motor_skills'), skill('speed')]),
  'lightning:8': w(T('Arc Burns'), T('Lightning vulnerability 1, maximum HP -2.'), [vuln('lightning'), maxHp(-2)]),
  'lightning:9': w(T('Seizure'), T('Starts with Stunned 1.'), [], [st('stunned')]),
  'lightning:10': w(T('Arrhythmia'), T('Maximum AP -1. Starts with Stunned 2.'), [maxAp(-1)], [st('stunned', 2)]),
  'sound:6': w(T('Ringing'), T('Disadvantage 1 on Awareness.'), [skill('awareness')]),
  'sound:7': w(T('Burst Eardrum'), T('Starts with Deafened.'), [], [st('deafened')]),
  'sound:8': w(T('Rattled Bones'), T('Disadvantage 1 on Physical Saves.'), [dis('save:physical')]),
  'sound:9': w(T('Disorientation'), T('Disadvantage 1 on all attacks. Starts with Disoriented 1.'), [dis('attacks')], [st('disoriented')]),
  'sound:10': w(T('Shattered Resonance'), T('Maximum HP -3. Starts with Deafened and Stunned 1.'), [maxHp(-3)], [st('deafened'), st('stunned')]),
  'bludgeoning:6': w(T('Bruise'), T('Disadvantage 1 on Stamina.'), [skill('stamina')]),
  'bludgeoning:7': w(T('Deep Bruise'), T('Movement -1.'), [move(-1)]),
  'bludgeoning:8': w(T('Fractured Bone'), T('Disadvantage 1 on Strength rolls, Physical Defence -1.'), [...rolls('strength'), def(-1)]),
  'bludgeoning:9': w(T('Dazing Blow'), T('Starts with Dazed 2.'), [], [st('dazed', 2)]),
  'bludgeoning:10': w(T('Crushed'), T('Maximum HP -3. Starts with Prone and Impaired 2.'), [maxHp(-3)], [st('prone'), st('impaired', 2)]),
  'slashing:6': w(T('Shallow Cut'), T('Starts with Bleeding 1.'), [], [st('bleeding')]),
  'slashing:7': w(T('Gash'), T('Starts with Bleeding 2.'), [], [st('bleeding', 2)]),
  'slashing:8': w(T('Torn Muscle'), T('Disadvantage 1 on Strength rolls. Starts with Bleeding 1.'), rolls('strength'), [st('bleeding')]),
  'slashing:9': w(T('Severed Tendon'), T('Movement -2, Disadvantage 2 on Speed. Starts with Bleeding 2.'), [move(-2), skill('speed', 2)], [st('bleeding', 2)]),
  'slashing:10': w(T('Mangled'), T('Maximum HP -4. Starts with Bleeding 3 and Impaired 1.'), [maxHp(-4)], [st('bleeding', 3), st('impaired')]),
  'piercing:6': w(T('Puncture'), T('Starts with Bleeding 1.'), [], [st('bleeding')]),
  'piercing:7': w(T('Embedded Shard'), T('Disadvantage 1 on Speed and Body Movement.'), [skill('speed'), skill('body_movement')]),
  'piercing:8': w(T('Deep Puncture'), T('Physical Defence -1. Starts with Bleeding 2.'), [def(-1)], [st('bleeding', 2)]),
  'piercing:9': w(T('Pierced Organ'), T('Disadvantage 1 on Stamina and Physical Saves. Starts with Bleeding 2.'), [skill('stamina'), dis('save:physical')], [st('bleeding', 2)]),
  'piercing:10': w(T('Impaled'), T('Maximum HP -3. Starts with Immobilized (1 Minute) and Bleeding 3.'), [maxHp(-3)], [st('immobilized', 1, 'minute'), st('bleeding', 3)]),
  'soul:6': w(T('Faded Spirit'), T('Disadvantage 1 on Soul Control.'), [skill('soul_control')]),
  'soul:7': w(T('Hollow Echo'), T('Disadvantage 1 on Spirit rolls.'), rolls('spirit')),
  'soul:8': w(T('Withering'), T('Maximum HP -3. Starts with Weakened 1.'), [maxHp(-3)], [st('weakened')]),
  'soul:9': w(T('Soul Tear'), T('Mental Defence -1, Disadvantage 1 on Magic and Manifest attacks.'), [def(0, -1), dis('attack:magic'), dis('attack:manifestation')]),
  'soul:10': w(T('Soul Rend'), T('Mental Defence -2, Disadvantage 2 on Spirit rolls. Starts with Doomed 1.'), [def(0, -2), ...rolls('spirit', 2)], [st('doomed')]),
  'decay:6': w(T('Grey Patches'), T('Disadvantage 1 on Likability.'), [skill('likability')]),
  'decay:7': w(T('Rot'), T('Decay vulnerability 1, maximum HP -1.'), [vuln('decay'), maxHp(-1)]),
  'decay:8': w(T('Necrosis'), T('Needs twice its damage healed to close. Maximum HP -2.'), [maxHp(-2)], [], { healFactor: 2 }),
  'decay:9': w(T('Wasting'), T('Disadvantage 1 on Stamina. Starts with Exhaustion 1.'), [skill('stamina')], [st('exhaustion')]),
  'decay:10': w(T('Decomposing'), T('Maximum HP -5, needs twice its damage healed to close. Starts with Doomed 1 and Weakened 1.'), [maxHp(-5)], [st('doomed'), st('weakened')], { healFactor: 2 }),
  'psychic:6': w(T('Headache'), T('Disadvantage 1 on Intelligence rolls.'), rolls('intelligence')),
  'psychic:7': w(T('Intrusive Thoughts'), T('Disadvantage 1 on Astrology and Symbolism.'), [skill('astrology'), skill('symbolism')]),
  'psychic:8': w(T('Paranoia'), T('Mental Defence -1. Starts with Frightened (1 Minute).'), [def(0, -1)], [st('frightened', 1, 'minute')]),
  'psychic:9': w(T('Fractured Mind'), T('Disadvantage 1 on Mental Saves. Starts with Dazed 1.'), [dis('save:mental')], [st('dazed')]),
  'psychic:10': w(T('Mind Break'), T('Disadvantage 2 on Intelligence and Spirit rolls, Mental Defence -2. Starts with Terrified (1 Minute).'), [...rolls('intelligence', 2), ...rolls('spirit', 2), def(0, -2)], [st('terrified', 1, 'minute')]),
};

export const defaultWound = (slot) => normalizeWoundDef(DEFAULTS[slot], slot);
export const WOUND_DEFAULTS = Object.fromEntries(WOUND_SLOTS.map((s) => [s, defaultWound(s)]));
