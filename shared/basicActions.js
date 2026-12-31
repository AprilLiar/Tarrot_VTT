import * as D from './rules-data.js';
import { T } from './localization.js';
import { autoFlag, normalizeEffectRefs, MAX_AP_COST } from './arcane.js';
import { normalizeDefinition } from './effects.js';
import { HELP_SIDES } from './help.js';
import { normalizeApply } from './statuses.js';
import { normalizeActionRoll } from './rollChoice.js';

// Basic Actions (from DC20): the things anybody can do on their turn. A Basic Action costs AP, may make a roll (shown in the chat; contested
// and DC results are judged by the GM, nothing is decided for them), may put Effects (shared/effects.js) on the user or the selected
// targets, and may give a Help Die to the selected targets. The GM edits the list in the general Arcane tab.
//   { id, name, description, icon, ap, roll: null | { kind: 'skill'|'attribute'|'weapon'|'mastery', key }, effects: [{ id, to }],
//     statuses: [{ key, stacks, duration, dc, to }], help: null | { sides } }
// `icon` is one of ACTION_ICON_KEYS ('' for none): the icon the Foundry DC20 system gives that Basic Action (see below).
// `statuses` (conditions) go to the user or the selected targets (`to`), the same way an attack's statuses do: a status with a Save
// is only put on after that Save fails (shared/statuses.js).

export const MAX_ACTIONS = 100;

// The icons a Basic Action can have: the ones the Foundry DC20 system (pazindorb/dc20rpg) assigns to its Basic Actions, by Foundry's file
// names (`icons/svg/<key>.svg`; `grappled` is the DC20 system's own `images/statuses/grappled.svg`). The drawings are in
// client/src/components/effects/basicActionIconData.js.
export const ACTION_ICON_KEYS = [
  'sword', 'wingfoot', 'explosion', 'paralysis', 'combat', 'cowled', 'dice-target', 'chest', 'ice-aura', 'eye', 'terror', 'grappled', 'thrust', 'falling',
  'acid', 'lever', 'book', 'pawprint', 'light', 'item-bag', 'village', 'cave', 'regen', 'door-exit', 'upgrade', 'shield', 'clockwork',
];
// These only tell how the thing is done (from the Arcane tab, the D-pad): there is nothing to use (0.2.61).
export const TOLD_ONLY = ['default:attack', 'default:move', 'default:spell'];
export const DEFAULT_ACTION_PREFIX = 'default:';

const isInt = Number.isInteger;
const clampInt = (v, min, max, fallback) => (isInt(v) ? Math.min(max, Math.max(min, v)) : fallback);
const text = (v, max, fallback = '') => (typeof v === 'string' ? v.slice(0, max) : fallback);

// The rolls an action can make: see shared/rollChoice.js.
export { normalizeActionRoll };

// ---- Contests and DCs (0.2.47, decided with the user; replaces "contests are judged by the GM") ----------------------------------
// `contest`: { against: [choice] } - each selected target defends with one of these (its player picks; the GM's NPCs take their best),
//   a choice being { kind: 'skill' | 'attribute' | 'save', key }. The user must BEAT the defender's total (a tie goes to the defender).
// `dc`: a number - the roll is judged against it (meeting it is a success).
// With either, the action's statuses and Effects only land on a success, with no Save (the contest or DC took its place), and:
//   `options`  [{ name, push?, statuses }]  the user picks one before rolling (Shove: push, or knock Prone); `push` says how far the
//                                          target is pushed (1 Space, 1 more for every 5 over; the token is moved by hand)
//   `success`  { removes: [statusKey], tempPerFive, steps: { fail, success, perFive, text } }  more on a success: statuses taken off the
//                                          target, 1 Temp HP for every 5 over, and a number told in the card (a jump's extra Spaces)
export const CONTEST_KINDS = ['skill', 'attribute', 'save'];
export function normalizeChoice(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.kind === 'save' && ['physical', 'mental', ...D.STATS].includes(raw.key)) return { kind: 'save', key: raw.key };
  if (raw.kind === 'attribute' && D.STATS.includes(raw.key)) return { kind: 'attribute', key: raw.key };
  if (raw.kind === 'skill' && D.SKILLS.some((s) => s.key === raw.key)) return { kind: 'skill', key: raw.key };
  return null;
}
export function normalizeContest(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const seen = new Set();
  const against = [];
  for (const c of Array.isArray(raw.against) ? raw.against : []) {
    const ok = normalizeChoice(c);
    if (!ok || seen.has(`${ok.kind}:${ok.key}`) || against.length >= 6) continue;
    seen.add(`${ok.kind}:${ok.key}`);
    against.push(ok);
  }
  return against.length ? { against } : null;
}
function normalizeOptions(raw) {
  return (Array.isArray(raw) ? raw : []).slice(0, 4).map((o) => ({ name: text(o?.name, D.NAME_MAX, 'Option').trim() || 'Option', push: o?.push === true, statuses: normalizeActionStatuses(o?.statuses) }));
}
function normalizeSuccess(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const removes = (Array.isArray(r.removes) ? r.removes : []).filter((k) => D.STATUSES.some((s) => s.key === k)).slice(0, 10);
  const st = r.steps && typeof r.steps === 'object' ? r.steps : null;
  const steps = st ? { fail: clampInt(st.fail, 0, 99, 0), success: clampInt(st.success, 0, 99, 1), perFive: clampInt(st.perFive, 0, 99, 1), text: text(st.text, D.TEXT_MAX, '{n}') } : null;
  const tempPerFive = clampInt(r.tempPerFive, 0, 99, 0);
  return removes.length || steps || tempPerFive ? { removes, tempPerFive, steps } : null;
}
// What a roll that beat (or met, against a DC) by `over` comes to in steps of 5.
export const fivesOver = (over) => Math.max(0, Math.floor(over / 5));

// Statuses an action puts on: { key, stacks, duration, dc, to: 'self' | 'target' }.
export function normalizeActionStatuses(raw) {
  const seen = new Set();
  const out = [];
  for (const s of Array.isArray(raw) ? raw : []) {
    const apply = normalizeApply(s);
    const to = s?.to === 'self' ? 'self' : 'target';
    if (!apply || seen.has(`${apply.key}:${to}`) || out.length >= 10) continue;
    seen.add(`${apply.key}:${to}`);
    out.push({ ...apply, to });
  }
  return out;
}

export function normalizeAction(raw, id) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    id: typeof r.id === 'string' && r.id ? r.id : id,
    name: text(r.name, D.NAME_MAX, 'Action').trim() || 'Action',
    description: text(r.description, D.TEXT_MAX),
    icon: ACTION_ICON_KEYS.includes(r.icon) ? r.icon : '',
    ap: clampInt(r.ap, 0, MAX_AP_COST, 1),
    roll: normalizeActionRoll(r.roll),
    effects: normalizeEffectRefs(r.effects),
    statuses: normalizeActionStatuses(r.statuses),
    help: r.help && HELP_SIDES.includes(r.help.sides) ? { sides: r.help.sides } : null,
    contest: normalizeContest(r.contest),
    dc: isInt(r.dc) && r.dc >= 1 && r.dc <= 99 ? r.dc : null,
    options: normalizeOptions(r.options),
    success: normalizeSuccess(r.success),
    ...autoFlag(r), // its own roll counts as a natural 20
  };
}

// ---- The defaults (the DC20 Basic Actions, in Tarrot's terms) -------------------------------------------------------------
// The Effects some of them put on are global Effects of their own ('default:...'), which the GM can edit like any other.

const fx = (id, e) => ({ id: `${DEFAULT_ACTION_PREFIX}${id}`, ...e });

export const DEFAULT_EFFECTS = [
  fx('dodge', { name: T('Dodge'), description: T('The next attack made against you before your next turn starts has Disadvantage.'), duration: 'next_turn', uses: 1, parts: [{ type: 'against', adv: -1 }] }),
  fx('full_dodge', { name: T('Full Dodge'), description: T('Every attack made against you until your next turn starts has Disadvantage.'), duration: 'next_turn', uses: null, parts: [{ type: 'against', adv: -1 }] }),
  fx('disengage', { name: T('Disengage'), description: T('Opportunity Attacks against you have Disadvantage until your next turn starts.'), duration: 'next_turn', uses: null, parts: [{ type: 'text', text: T('Opportunity Attacks against you have Disadvantage.') }] }),
  fx('feinted', { name: T('Feinted'), description: T('The next attack against you before the start of the feinter\'s next turn has Advantage and deals 1 more damage.'), duration: 'next_turn', uses: 1, parts: [{ type: 'against', adv: 1 }, { type: 'combat', damageTaken: 1 }] }),
  fx('full_disengage', { name: T('Full Disengage'), description: T('You are immune to Opportunity Attacks until your next turn starts.'), duration: 'next_turn', uses: null, parts: [{ type: 'text', text: T('Immune to Opportunity Attacks.') }] }),
].map((e) => normalizeDefinition(e, e.id));

const eff = (id) => [{ id: `${DEFAULT_ACTION_PREFIX}${id}`, to: 'self' }];
const skill = (key) => ({ kind: 'skill', key });
const vs = (...keys) => ({ against: keys.map((k) => (k === 'mental' || k === 'physical' ? { kind: 'save', key: k } : { kind: 'skill', key: k })) });
const on = (key, duration = 'long', to = 'target') => ({ key, stacks: 1, duration, dc: 10, to });
// The icon the Foundry DC20 system gives each of them (its Dodge and Disengage icons are shared with their Full versions).
export const DEFAULT_ACTION_ICONS = {
  attack: 'sword', move: 'wingfoot', spell: 'explosion', dodge: 'paralysis', full_dodge: 'paralysis', disengage: 'combat', full_disengage: 'combat',
  hide: 'cowled', help: 'dice-target', object: 'chest', feint: 'ice-aura', taunt: 'eye', intimidate: 'terror', grapple: 'grappled', shove: 'thrust',
  tackle: 'falling', throw: 'acid', disarm: 'lever', analyze: 'book', calm_animal: 'pawprint', combat_insight: 'light', conceal: 'item-bag',
  investigate: 'village', search: 'cave', medicine: 'regen', pass_through: 'door-exit', extend_jump: 'upgrade',
};
const a = (id, name, description, ap, extra = {}) =>
  normalizeAction({ id: `${DEFAULT_ACTION_PREFIX}${id}`, name, description, ap, icon: DEFAULT_ACTION_ICONS[id], ...extra }, `${DEFAULT_ACTION_PREFIX}${id}`);

export const DEFAULT_ACTIONS = [
  a('attack', T('Attack'), T('Make an attack from the footer of the Arcane tab. Its AP is the cost of the weapon and the Enhancements you choose.'), 0),
  a('move', T('Move'), T('Spend 1 AP to move up to your Movement in Spaces. Use the D-pad or drag your token; the AP is spent for you.'), 0),
  a('spell', T('Spell'), T('Spend AP to cast a crafted spell: choose it as the weapon in the Magic tab and attack.'), 0),
  a('dodge', T('Dodge'), T('Spend 1 AP: the next attack made against you before the start of your next turn has Disadvantage.'), 1, { effects: eff('dodge') }),
  a('full_dodge', T('Full Dodge'), T('Spend 2 AP: all attacks made against you until the start of your next turn have Disadvantage.'), 2, { effects: eff('full_dodge') }),
  a('disengage', T('Disengage'), T('Spend 1 AP: Opportunity Attacks against you have Disadvantage until the start of your next turn.'), 1, { effects: eff('disengage') }),
  a('full_disengage', T('Full Disengage'), T('Spend 2 AP: you are immune to Opportunity Attacks until the start of your next turn.'), 2, { effects: eff('full_disengage') }),
  a('hide', T('Hide'), T('Spend 1 AP to hide from creatures that cannot see you. Roll against their Awareness; on a success you become Hidden (add the status).'), 1, { roll: skill('concealment') }),
  a('help', T('Help'), T('Spend 1 AP to give another creature a d8 Help Die until the start of your next turn. Select the creature first.'), 1, { help: { sides: 8 } }),
  a('object', T('Object'), T('Spend 1 AP to drink or give a potion, work a lock or a mechanism, or hand an item to another creature.'), 1, { roll: skill('fine_motor_skills') }),
  a('feint', T('Feint'), T('Spend 1 AP and roll against the target\'s Awareness. On a success the next attack against the target before the start of your next turn has Advantage and +1 damage.'), 1, { roll: skill('fine_motor_skills'), contest: vs('awareness'), effects: [{ id: `${DEFAULT_ACTION_PREFIX}feinted`, to: 'target' }] }),
  a('taunt', T('Taunt'), T('Spend 1 AP to taunt a creature that can see or hear you within 10 Spaces. Roll against its Mental Save; on a success it is Taunted for 1 Round.'), 1, { roll: skill('likability'), contest: vs('mental'), statuses: [on('taunted', 'round')] }),
  a('intimidate', T('Intimidate'), T('Spend 1 AP to intimidate a creature that can see or hear you within 10 Spaces. Roll against its Mental Save; on a success it is Intimidated until the end of your next turn.'), 1, { roll: skill('likability'), contest: vs('mental'), statuses: [on('intimidated', 'round')] }),
  a('grapple', T('Grapple'), T('With a free hand, spend 1 AP to grab a creature within 1 Space. Roll against its Body Movement or Weight Manipulation; on a success it is Grappled.'), 1, { roll: skill('weight_manipulation'), contest: vs('body_movement', 'weight_manipulation'), statuses: [on('grappled')] }),
  a('shove', T('Shove'), T('Spend 1 AP to push a creature within 1 Space. Roll against its Body Movement or Weight Manipulation; on a success it is pushed 1 Space (1 more for every 5 over), or knocked Prone instead.'), 1, { roll: skill('weight_manipulation'), contest: vs('body_movement', 'weight_manipulation'), options: [{ name: T('Push'), push: true, statuses: [] }, { name: T('Knock Prone'), statuses: [on('prone')] }] }),
  a('tackle', T('Tackle'), T('After moving at least 2 Spaces in a straight line, spend 1 AP to tackle a creature your size or smaller. Roll against its Body Movement or Weight Manipulation; on a success you Grapple it and you both fall Prone.'), 1, { roll: skill('weight_manipulation'), contest: vs('body_movement', 'weight_manipulation'), statuses: [on('grappled'), on('prone'), on('prone', 'long', 'self')] }),
  a('throw', T('Throw'), T('Spend 1 AP to throw an object, or a creature you have Grappled. The distance depends on your Strength; a throw at a target is a ranged attack.'), 1, { roll: skill('weight_manipulation') }),
  a('disarm', T('Disarm'), T('Spend 1 AP to make an attack roll against a creature\'s Body Movement, Weight Manipulation or Fine Motor Skills (its choice). On a success the object it holds falls within 1 Space.'), 1, { roll: { kind: 'weapon', key: 'prime' }, contest: vs('body_movement', 'weight_manipulation', 'fine_motor_skills') }),
  a('analyze', T('Analyze Creature'), T('Spend 1 AP to recall or discern information about a creature you can see or hear. Roll a DC 10 Symbolism check; each 5 over teaches one more statistic.'), 1, { roll: skill('symbolism'), dc: 10, success: { steps: { fail: 0, success: 1, perFive: 1, text: T('Statistics learned: {n}.') } } }),
  a('calm_animal', T('Calm Animal'), T('Spend 1 AP to beguile a beast that can see or hear you. Roll against its Mental Save; on a success it is Taunted by you for 1 minute.'), 1, { roll: skill('likability'), contest: vs('mental'), statuses: [on('taunted', 'minute')] }),
  a('combat_insight', T('Combat Insight'), T('Spend 1 AP to discern what a creature will do on its next turn. Roll against its Likability or Fine Motor Skills; on a success you learn whether it attacks, casts or flees.'), 1, { roll: skill('awareness'), contest: vs('likability', 'fine_motor_skills') }),
  a('conceal', T('Conceal'), T('Spend 1 AP to hide an object on yourself or nearby. Roll Fine Motor Skills against the Awareness of creatures that can see you; on a success it is Hidden from those you beat.'), 1, { roll: skill('fine_motor_skills') }),
  a('investigate', T('Investigate'), T('Spend 1 AP to uncover a concealed object, a secret compartment or the function of a mechanism within 1 Space. Roll Awareness against the concealing roll or a DC.'), 1, { roll: skill('awareness') }),
  a('search', T('Search'), T('Spend 1 AP to locate hidden creatures and concealed objects in your line of sight. Roll Awareness against their hiding roll.'), 1, { roll: skill('awareness') }),
  a('medicine', T('Medicine'), T('Spend 1 AP to tend to a creature you touch. Roll a DC 10 Symbolism check. Success: you stop its Bleeding or stabilize it; each 5 over gives it 1 Temp HP.'), 1, { roll: skill('symbolism'), dc: 10, success: { removes: ['bleeding'], tempPerFive: 1 } }),
  a('pass_through', T('Pass Through'), T('Spend 1 AP to move through the Space of a hostile creature within 1 size of you. Roll against it; on a success its Space is difficult terrain for you (no penalty if you beat it by 5).'), 1, { roll: skill('body_movement'), contest: vs('body_movement', 'weight_manipulation') }),
  a('extend_jump', T('Extend Jump'), T('When you jump, spend 1 AP to increase the distance. Roll a DC 10 Body Movement check: on a failure +1, on a success +2, and +1 more for every 5 over.'), 1, { roll: skill('body_movement'), dc: 10, success: { steps: { fail: 1, success: 2, perFive: 1, text: T('Jump distance +{n} Spaces.') } } }),
];
