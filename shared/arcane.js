import * as D from './rules-data.js';
import { isHeld } from './body.js';
import { normalizeApply } from './statuses.js';
import { T } from './localization.js';
import { normalizeRestores } from './restore.js';
import { rollMods } from './effects.js';

// Weapons, Enhancements and the attack drafted from them (the Arcane tab). Pure functions shared by the
// server (which makes and applies the attack) and the client (which previews it in the footer), so what
// the footer shows is what gets rolled.

export const DICE_SIDES = [4, 6, 8, 10, 12, 20];
export const MAX_LIST = 10; // statuses, dice and unique effects per weapon or Enhancement
export const MAX_ENHANCEMENTS = 100; // per character, and for everyone
export const MAX_COUNT = 10; // times one Repeatable Enhancement can be used in one attack
export const MAX_AP_COST = 20;
export const DEFAULT_ENHANCEMENT_PREFIX = 'default:';

const isInt = Number.isInteger;
const clampInt = (v, min, max, fallback) => (isInt(v) ? Math.min(max, Math.max(min, v)) : fallback);
const text = (v, max, fallback = '') => (typeof v === 'string' ? v.slice(0, max) : fallback);
const isKind = (k) => D.DAMAGE_TYPES.includes(k);

// ---- Normalising (always returns a complete, valid shape) --------------------------------------

// Statuses put on somebody: { key, stacks, duration, dc } (shared/statuses.js). `plain` is for the statuses a character gains by
// itself (an Enhancement's cost): only { key, stacks }, they never need a Save and are Long.
export function normalizeStatuses(raw, { plain = false } = {}) {
  const seen = new Set();
  const out = [];
  for (const s of Array.isArray(raw) ? raw : []) {
    const apply = normalizeApply(s);
    if (!apply || seen.has(apply.key) || out.length >= MAX_LIST) continue;
    seen.add(apply.key);
    out.push(plain ? { key: apply.key, stacks: apply.stacks } : apply);
  }
  return out;
}

// A Dice Roll Bonus: a die rolled next to the d20 and added (sign 1) or subtracted (sign -1).
export function normalizeDice(raw) {
  return (Array.isArray(raw) ? raw : [])
    .filter((d) => DICE_SIDES.includes(d?.sides))
    .slice(0, MAX_LIST)
    .map((d) => ({ sides: d.sides, sign: d.sign === -1 ? -1 : 1 }));
}

// Effects (shared/effects.js) a weapon, an Enhancement or a Stance band puts on somebody: references into the library,
// [{ id, to: 'target' | 'self' }]. They land whether or not the attack hits.
export function normalizeEffectRefs(raw) {
  const seen = new Set();
  const out = [];
  for (const r of Array.isArray(raw) ? raw : []) {
    if (typeof r?.id !== 'string' || !r.id || out.length >= MAX_LIST) continue;
    const to = r.to === 'self' ? 'self' : 'target';
    if (seen.has(`${r.id}:${to}`)) continue;
    seen.add(`${r.id}:${to}`);
    out.push({ id: r.id, to });
  }
  return out;
}

// A Unique Effect: a name and a description shown in the chat, never automated.
export function normalizeUnique(raw) {
  return (Array.isArray(raw) ? raw : [])
    .filter((u) => u && typeof u.name === 'string' && u.name.trim())
    .slice(0, MAX_LIST)
    .map((u) => ({ name: text(u.name, D.NAME_MAX).trim(), text: text(u.text, D.TEXT_MAX) }));
}

// Automatic Critical Hit (0.2.63): the roll of the action counts as a natural 20, no d20 is rolled. The flag is only there when it is on.
export const autoFlag = (raw) => (raw?.autoCrit === true ? { autoCrit: true } : {});

export const defaultWeapon = () => ({ base: 1, kind: 'slashing', defence: 'physical', ap: 1, range: null, statuses: [], dice: [], unique: [], effects: [] });
export const defaultUnarmed = () => ({ ...defaultWeapon(), base: 0, kind: 'bludgeoning' });

export function normalizeWeapon(raw, fallback = defaultWeapon()) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    base: clampInt(r.base, 0, 999, fallback.base),
    kind: isKind(r.kind) ? r.kind : fallback.kind,
    defence: r.defence === 'mental' ? 'mental' : r.defence === 'physical' ? 'physical' : fallback.defence,
    ap: clampInt(r.ap, 0, MAX_AP_COST, fallback.ap),
    range: r.range == null ? null : clampInt(r.range, 0, 999, null),
    statuses: normalizeStatuses(r.statuses),
    dice: normalizeDice(r.dice),
    unique: normalizeUnique(r.unique),
    effects: normalizeEffectRefs(r.effects),
    restores: normalizeRestores(r.restores),
    ...autoFlag(r),
  };
}

// What using something costs: AP, damage taken by the user, statuses put on the user, uses spent from an item. Shared by
// Enhancements and Stances.
export function normalizeCost(raw) {
  const cost = raw && typeof raw === 'object' ? raw : {};
  const damage = cost.damage && typeof cost.damage === 'object' && isInt(cost.damage.amount) && cost.damage.amount > 0
    ? { amount: clampInt(cost.damage.amount, 1, 999, 1), kind: D.DAMAGE_TYPES.includes(cost.damage.kind) || cost.damage.kind === 'true' ? cost.damage.kind : 'true' }
    : null;
  const item = cost.item && typeof cost.item === 'object' && typeof cost.item.itemId === 'string' && cost.item.itemId
    ? { itemId: cost.item.itemId, uses: clampInt(cost.item.uses, 1, D.ITEM_USES_MAX, 1) }
    : null;
  return {
    ap: clampInt(cost.ap, 0, MAX_AP_COST, 0),
    damage,
    statuses: normalizeStatuses(cost.statuses, { plain: true }),
    item,
    // On the attack itself (0.2.34): a penalty to its roll, levels of Disadvantage, less damage, less range (all 0 = none).
    roll: clampInt(cost.roll, 0, 99, 0),
    disadvantage: clampInt(cost.disadvantage, 0, 10, 0),
    lessDamage: clampInt(cost.lessDamage, 0, 99, 0),
    lessRange: clampInt(cost.lessRange, 0, 99, 0),
    // Effects from the library put on the user, paid like the other costs.
    effects: normalizeEffectRefs(cost.effects).map((r) => ({ id: r.id, to: 'self' })).filter((r, i, a) => a.findIndex((x) => x.id === r.id) === i),
  };
}

const blankEffect = () => ({ damage: 0, range: 0, advantage: 0, statuses: [], dice: [], unique: [], effects: [], restores: [] });

// An Enhancement: an augmentation of an attack with a cost and an effect.
//   cost:   ap, damage (taken by the user), statuses (put on the user), item (uses spent from an item)
//   effect: damage (added to the weapon's damage of its own type), range (Spaces), advantage (levels),
//           statuses, dice (Dice Roll Bonuses), unique (Unique Effects)
export function normalizeEnhancement(raw, id) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const eff = r.effect && typeof r.effect === 'object' ? r.effect : {};
  return {
    id: typeof r.id === 'string' && r.id ? r.id : id,
    name: text(r.name, D.NAME_MAX, 'Enhancement').trim() || 'Enhancement',
    description: text(r.description, D.TEXT_MAX),
    repeatable: r.repeatable === true,
    cost: normalizeCost(r.cost),
    effect: {
      ...blankEffect(),
      damage: clampInt(eff.damage, -99, 99, 0),
      range: clampInt(eff.range, -99, 99, 0),
      advantage: clampInt(eff.advantage, -10, 10, 0),
      statuses: normalizeStatuses(eff.statuses),
      dice: normalizeDice(eff.dice),
      unique: normalizeUnique(eff.unique),
      effects: normalizeEffectRefs(eff.effects),
      restores: normalizeRestores(eff.restores),
      ...autoFlag(eff),
    },
  };
}

// Available to every character, and not removable.
export const DEFAULT_ENHANCEMENTS = [
  {
    ...normalizeEnhancement({ name: 'Power Attack', description: 'Adds 1 damage of the weapon\'s damage type.', repeatable: true, cost: { ap: 1 }, effect: { damage: 1 } }, `${DEFAULT_ENHANCEMENT_PREFIX}power`),
    origin: 'default',
  },
  {
    ...normalizeEnhancement({ name: 'Precise Attack', description: 'Adds 1 Advantage to the attack.', repeatable: true, cost: { ap: 1 }, effect: { advantage: 1 } }, `${DEFAULT_ENHANCEMENT_PREFIX}precise`),
    origin: 'default',
  },
];

// A spell can be used while it is not destroyed and has uses left (a Learned Spell has no uses: it is used at will).
export const spellUsable = (sp) => !sp.destroyed && (sp.learned || sp.uses.current > 0);
export const SPELL_PREFIX = 'spell:';
export const MANIFEST_PREFIX = 'manifest:';

// Every Enhancement a character can pick: the defaults, the global ones, the character's own, and its
// finished spells whose effect is an Enhancement (used like any other, once per attack).
export function enhancementCatalog(globals, sheet) {
  return [
    ...DEFAULT_ENHANCEMENTS,
    ...(globals ?? []).map((e) => ({ ...e, origin: 'global' })),
    ...(sheet?.enhancements ?? []).map((e) => ({ ...e, origin: 'character' })),
    ...(sheet?.spells ?? [])
      .filter((sp) => sp.effect.kind === 'enhancement' && spellUsable(sp))
      .map((sp) => ({ ...sp.effect.enhancement, id: `${SPELL_PREFIX}${sp.id}`, name: sp.name, description: sp.description, repeatable: false, origin: 'spell', spellId: sp.id })),
  ];
}

// ---- Distance -------------------------------------------------------------------------------------

// Squares between two cells when diagonals alternate 1 and 2 (what the Ruler shows).
export function distanceSquares(a, b) {
  const dx = Math.abs(b.col - a.col);
  const dy = Math.abs(b.row - a.row);
  const diagonals = Math.min(dx, dy);
  const straight = Math.max(dx, dy) - diagonals;
  return straight + diagonals + Math.floor(diagonals / 2);
}

// Spaces between two tokens ({ col, row, size, height }), measured between their NEAREST squares (0.2.61, decided: standing next to any
// side of a large creature is 1 Space). At the same height it is what the Ruler shows between those squares; at different heights it is
// the straight line (Pythagoras, 1 height = 1 Space), rounded to the nearest whole Space.
export function tokenDistance(a, b, free = false) {
  const up = Math.abs((a.height ?? 0) - (b.height ?? 0));
  // From the last square of one to the first square of the other along an axis (0 where they overlap). With the grid on, a token that was
  // left between squares counts as standing on its nearest square.
  const at = (v) => (free ? v : Math.round(v));
  const gap = (k) => Math.max(0, at(b[k]) - (at(a[k]) + (a.size ?? 1) - 1), at(a[k]) - (at(b[k]) + (b.size ?? 1) - 1));
  // The grid is off: the straight line between the middles of those squares (and of their heights), rounded to a whole Space.
  if (free) return Math.round(Math.hypot(gap('col'), gap('row'), up));
  const flat = distanceSquares({ col: 0, row: 0 }, { col: gap('col'), row: gap('row') });
  return up === 0 ? flat : Math.round(Math.hypot(flat, up));
}

// The roll an attack with this weapon makes, as the Effects see it (shared/effects.js scopeMatches).
export const weaponRequest = (w) => ({ kind: w.mastery ? 'mastery' : 'weapon', key: w.mastery ?? 'prime', attack: w.mastery ?? 'weapon' });
// An Enhancement that costs AP and gives nothing but Advantage (Precise Attack).
export function onlyAdvantage({ cost, effect: x }) {
  return cost.ap > 0 && x.advantage > 0 && !x.damage && !x.range && !x.autoCrit && ['statuses', 'dice', 'unique', 'effects', 'restores'].every((k) => !x[k]?.length);
}

// ---- Planning an attack ------------------------------------------------------------------------

// The weapon a choice points at: { name, cfg, ... } or null. A spell rolls the Magic Mastery (`mastery`),
// the others the Prime stat.
export function findWeapon(sheet, weapon) {
  if (weapon?.kind === 'manifestation') {
    const m = (sheet.manifestations ?? []).find((x) => x.id === weapon.manifestationId);
    if (m) return { name: m.name, cfg: m.effect.weapon, manifestationId: m.id, mastery: 'manifestation' };
    return null;
  }
  if (weapon?.kind === 'spell') {
    const sp = (sheet.spells ?? []).find((x) => x.id === weapon.spellId);
    if (sp && sp.effect.kind === 'weapon' && spellUsable(sp)) return { name: sp.name, cfg: sp.effect.weapon, spellId: sp.id, mastery: 'magic' };
    return null;
  }
  if (weapon?.kind === 'unarmed') return { name: T('Unarmed Attack'), cfg: sheet.unarmed, unarmed: true };
  if (weapon?.kind === 'item') {
    const item = sheet.items.find((i) => i.id === weapon.itemId);
    if (item?.weapon) return { name: item.name, cfg: item.weapon, itemId: item.id, held: isHeld(item) };
  }
  return null;
}

// choice: { weapon: { kind: 'unarmed' } | { kind: 'item', itemId } | { kind: 'spell', spellId }, enhancements: [{ id, count }] }
// -> { ok: true, weapon, ap, base, kind, defence, range, advantage, statuses, dice, unique, costs, chosen }
//  | { ok: false, error, params }
// `extras` are effects that join the attack without being chosen from the list: [{ name, effect, cost? }], such as the
// band a Stance roll landed in (its effect may also carry a roll `bonus`; `rolled: true`, as it is only known after the AP is paid) and
// the Stance's own Cost.
// `autoCrit` in the result: the name of what makes the attack an Automatic Critical Hit, or null.
export function planAttack(sheet, catalog, choice, extras = []) {
  const fail = (error, params) => ({ ok: false, error, params });
  const w = findWeapon(sheet, choice?.weapon);
  if (!w) return fail('Choose a weapon first.');
  // A weapon item is used only while it is held (see the README, "Body, equipment and armor").
  if (w.itemId && !w.held) return fail('Hold {name} to attack with it.', { name: w.name });

  const picked = [];
  const seen = new Set();
  for (const c of Array.isArray(choice?.enhancements) ? choice.enhancements : []) {
    const e = catalog.find((x) => x.id === c?.id);
    if (!e) return fail('That Enhancement no longer exists.');
    if (seen.has(e.id)) return fail('Each Enhancement is listed once; set how many times to use it.');
    seen.add(e.id);
    const count = c.count ?? 1;
    if (!isInt(count) || count < 1 || count > (e.repeatable ? MAX_COUNT : 1)) {
      return fail('{name} can be used at most {max} times per attack.', { name: e.name, max: e.repeatable ? MAX_COUNT : 1 });
    }
    picked.push({ e, count });
  }

  // An Automatic Critical Hit known before the roll: Advantage would do nothing, so no AP is taken for it.
  const known =
    (w.cfg.autoCrit && w.name) ||
    picked.find(({ e }) => e.effect.autoCrit)?.e.name ||
    extras.find((x) => x.effect.autoCrit && !x.rolled)?.name ||
    rollMods(sheet, weaponRequest(w)).auto ||
    null;
  const wasted = known && picked.find(({ e }) => onlyAdvantage(e));
  if (wasted) return fail('It is already an Automatic Critical Hit ({source}): {name} would change nothing.', { source: known, name: wasted.e.name });
  const autoCrit = known ?? extras.find((x) => x.effect.autoCrit)?.name ?? null;

  let ap = w.cfg.ap;
  let base = w.cfg.base;
  let range = w.cfg.range;
  const advantage = 0; // (kept for old callers: every level now comes as a named source in `levels`)
  const statuses = [...w.cfg.statuses.map((s) => ({ ...s }))];
  const dice = w.cfg.dice.map((d) => ({ ...d, source: w.name }));
  const unique = w.cfg.unique.map((u) => ({ ...u, source: w.name }));
  const effectRefs = (w.cfg.effects ?? []).map((r) => ({ ...r }));
  const inline = []; // Effects made inside a Stance band: [{ to, def }]
  const restores = [...(w.cfg.restores ?? [])]; // Heal and Temp HP (shared/restore.js), given hit or not
  const costs = { damage: [], statuses: [], items: [] };
  const bonuses = [];
  const levels = []; // Advantage and Disadvantage of the parts, by name (an Enhancement, a Stance, a cost): [{ label, levels }]
  // A cost on the attack itself (a roll penalty, Disadvantage, less damage or range, Effects on the user), `count` times.
  const onAttack = (name, cost, count) => {
    if (cost.roll) bonuses.push({ label: name, value: -cost.roll * count });
    if (cost.disadvantage) levels.push({ label: name, levels: -cost.disadvantage * count });
    base -= (cost.lessDamage ?? 0) * count;
    if (range != null) range -= (cost.lessRange ?? 0) * count;
    for (const r of cost.effects ?? []) effectRefs.push({ id: r.id, to: 'self' });
  };

  for (const { e, count } of picked) {
    ap += e.cost.ap * count;
    base += e.effect.damage * count;
    if (range != null) range += e.effect.range * count;
    // Advantage an Enhancement gives is a named source on the roll ("Precise Attack +2"), not part of the levels chosen by hand.
    if (e.effect.advantage) levels.push({ label: e.name, levels: e.effect.advantage * count });
    for (const s of e.effect.statuses) statuses.push({ ...s });
    for (let i = 0; i < count; i++) for (const d of e.effect.dice) dice.push({ ...d, source: e.name });
    for (const u of e.effect.unique) unique.push({ ...u, source: e.name });
    for (const r of e.effect.effects ?? []) effectRefs.push({ ...r });
    for (let i = 0; i < count; i++) for (const r of e.effect.restores ?? []) restores.push({ ...r });
    if (e.cost.damage) costs.damage.push({ amount: e.cost.damage.amount * count, kind: e.cost.damage.kind });
    for (const s of e.cost.statuses) costs.statuses.push({ ...s });
    if (e.cost.item) costs.items.push({ itemId: e.cost.item.itemId, uses: e.cost.item.uses * count });
    onAttack(e.name, e.cost, count);
  }

  for (const x of extras) {
    // A Stance's own Cost, paid like an Enhancement's.
    if (x.cost) {
      ap += x.cost.ap;
      if (x.cost.damage) costs.damage.push({ ...x.cost.damage });
      for (const s of x.cost.statuses) costs.statuses.push({ ...s });
      if (x.cost.item) costs.items.push({ ...x.cost.item });
      onAttack(x.name, x.cost, 1);
    }
    base += x.effect.damage ?? 0;
    if (range != null) range += x.effect.range ?? 0;
    if (x.effect.advantage) levels.push({ label: x.name, levels: x.effect.advantage });
    if (x.effect.bonus) bonuses.push({ label: x.name, value: x.effect.bonus });
    for (const st of x.effect.statuses ?? []) statuses.push({ ...st });
    for (const d of x.effect.dice ?? []) dice.push({ ...d, source: x.name });
    for (const u of x.effect.unique ?? []) unique.push({ ...u, source: x.name });
    for (const r of x.effect.effects ?? []) effectRefs.push({ ...r });
    for (const g of x.effect.inline ?? []) inline.push({ to: g.to, def: g.def });
    for (const r of x.effect.restores ?? []) restores.push({ ...r });
  }

  // Each item must exist and have enough uses left for everything that spends from it.
  const spent = new Map();
  for (const c of costs.items) spent.set(c.itemId, (spent.get(c.itemId) ?? 0) + c.uses);
  for (const [itemId, uses] of spent) {
    const item = sheet.items.find((i) => i.id === itemId);
    if (!item) return fail('An item this Enhancement needs is no longer on the sheet.');
    if (!item.uses) return fail('{name} has no uses.', { name: item.name });
    if (item.uses.current < uses) return fail('{name} has {have} uses left and this attack needs {need}.', { name: item.name, have: item.uses.current, need: uses });
  }
  if (ap > MAX_AP_COST) return fail('That is too much AP for one attack.');

  // The same status from several sources, lasting the same way and with the same DC, adds up (a status that does not stack
  // stays at 1); another Duration or DC stays an application of its own.
  const merged = [];
  for (const s of statuses) {
    const info = D.STATUSES.find((x) => x.key === s.key);
    const have = merged.find((m) => m.key === s.key && m.duration === s.duration && m.dc === s.dc);
    if (have) have.stacks = info.stackable ? Math.min(10, have.stacks + s.stacks) : 1;
    else merged.push({ ...s });
  }

  return {
    ok: true,
    weapon: w,
    ap,
    base: Math.max(0, base),
    kind: w.cfg.kind,
    defence: w.cfg.defence,
    range: range == null ? null : Math.max(0, range),
    advantage,
    autoCrit,
    levels,
    statuses: merged,
    dice,
    bonuses,
    unique,
    effectRefs: effectRefs.filter((r, i) => effectRefs.findIndex((x) => x.id === r.id && x.to === r.to) === i),
    inline,
    restores,
    costs,
    chosen: picked.map(({ e, count }) => ({ id: e.id, name: e.name, count })),
    // The spells this attack uses up a little of (durability is checked when the attack is applied).
    manifestationIds: w.manifestationId ? [w.manifestationId] : [],
    spellIds: [...(w.spellId ? [w.spellId] : []), ...picked.filter(({ e }) => e.spellId).map(({ e }) => e.spellId)],
  };
}

// The roll a weapon makes: default weapons and Unarmed use the Prime stat and the Experience Modifier.
export const weaponRoll = () => ({ kind: 'weapon', key: 'prime' });
