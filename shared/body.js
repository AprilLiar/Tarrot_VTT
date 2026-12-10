import { T } from './localization.js';
import { normalizeParts, effectiveMaxHp } from './effects.js';

// The body (see the README, "Body, equipment and armor"): six parts, drawn as a vitruvian man on the sheet. Items are worn on parts or
// held in hands; armor on a part makes attacks on it harder (phase 2 adds called shots, part damage and wounds).

export const PARTS = ['head', 'chest', 'left_hand', 'right_hand', 'left_leg', 'right_leg'];
export const HANDS = ['left_hand', 'right_hand'];
export const PART_LABELS = {
  head: T('Head'),
  chest: T('Chest'),
  left_hand: T('Left Hand'),
  right_hand: T('Right Hand'),
  left_leg: T('Left Leg'),
  right_leg: T('Right Leg'),
};
// Where a generic attack lands: a weighted random part (the chest most often).
export const PART_WEIGHTS = { head: 1, chest: 5, left_hand: 3, right_hand: 3, left_leg: 2, right_leg: 2 };

// The source of chance for where hits land and which wounds open (the tests make it fixed).
// `d20` (unset in the game) fixes the d20 of a Save against a wound.
export const bodyDice = { rng: Math.random, d20: null };

export function randomPart(rng = bodyDice.rng) {
  const total = PARTS.reduce((n, p) => n + PART_WEIGHTS[p], 0);
  let roll = rng() * total;
  for (const p of PARTS) {
    roll -= PART_WEIGHTS[p];
    if (roll < 0) return p;
  }
  return 'chest';
}

// ---- What an item says about equipping ---------------------------------------------------------------------------------
// `equip`: null (cannot be equipped) or { mode, parts, hands }:
//  - 'worn': takes the worn slot of each of `parts` (a full suit: chest, both hands, both legs);
//  - 'held': held in `hands` (1 or 2) hands; for a one-handed item the hand is picked when it is equipped;
//  - 'none': "No slot" (a ring, gloves, an undershirt): equipped without taking a slot, sitting on `parts` (which its armor covers).
export const EQUIP_MODES = ['worn', 'held', 'none'];
export const EQUIP_MODE_LABELS = { worn: T('Worn'), held: T('Held'), none: T('No slot') };
// When an item's "Effects while equipped" count: always, on any attack against the holder, or on attacks to the parts it covers.
export const EQUIP_TRIGGERS = ['constant', 'attacked', 'part'];
export const EQUIP_TRIGGER_LABELS = { constant: T('Constant'), attacked: T('On attacks against the holder'), part: T('On attacks to its parts') };
export const ARMOR_MIN = -2;
export const ARMOR_MAX = 99;

const cleanParts = (list, allowed = PARTS) => [...new Set(Array.isArray(list) ? list.filter((p) => allowed.includes(p)) : [])].sort((a, b) => PARTS.indexOf(a) - PARTS.indexOf(b));
const clampInt = (v, lo, hi, d = 0) => (Number.isInteger(v) ? Math.min(hi, Math.max(lo, v)) : d);

// `weapon`: a weapon item is always held (to attack with it), one-handed unless it says two.
export function normalizeEquip(raw, weapon = false) {
  const r = raw && typeof raw === 'object' ? raw : null;
  if (weapon) return { mode: 'held', parts: [], hands: r?.mode === 'held' && r.hands === 2 ? 2 : 1 };
  if (!r || !EQUIP_MODES.includes(r.mode)) return null;
  if (r.mode === 'held') return { mode: 'held', parts: [], hands: r.hands === 2 ? 2 : 1 };
  const parts = cleanParts(r.parts);
  if (r.mode === 'worn' && !parts.length) return null;
  return { mode: r.mode, parts, hands: 0 };
}

// Armor: two scores added to the Defence of that kind when an equipped part is attacked (-2 makes it easier to hit).
export function normalizeArmor(raw) {
  if (!raw || typeof raw !== 'object') return null;
  return { physical: clampInt(raw.physical, ARMOR_MIN, ARMOR_MAX), mental: clampInt(raw.mental, ARMOR_MIN, ARMOR_MAX) };
}

export const MAX_EQUIP_EFFECTS = 10;
export function normalizeEquipEffects(raw) {
  const out = [];
  for (const r of Array.isArray(raw) ? raw : []) {
    if (typeof r?.id !== 'string' || !r.id || out.some((x) => x.id === r.id)) continue;
    out.push({ id: r.id, trigger: EQUIP_TRIGGERS.includes(r.trigger) ? r.trigger : 'constant' });
    if (out.length >= MAX_EQUIP_EFFECTS) break;
  }
  return out;
}

// Where an item is equipped: { parts } (the parts it takes or sits on), or null when it is in the bag.
export function normalizeEquipped(raw, equip) {
  if (!equip || !raw || typeof raw !== 'object') return null;
  if (equip.mode === 'held') {
    const parts = cleanParts(raw.parts, HANDS);
    if (equip.hands === 2) return parts.length === 2 ? { parts: [...HANDS] } : null;
    return parts.length >= 1 ? { parts: [parts[0]] } : null;
  }
  return { parts: [...equip.parts] };
}

export const isEquipped = (item) => !!item?.equipped;
export const isHeld = (item) => !!item?.equipped && item.equip?.mode === 'held';
export const equippedItems = (sheet) => (sheet?.items ?? []).filter(isEquipped);

// The slot an equipped item fills on each of its parts: 'worn', 'held' or null (No slot fills nothing).
const slotOf = (item) => (item.equip?.mode === 'none' ? null : item.equip?.mode);

// Equipping `item` (in `hand` for a one-handed item): -> { parts } or { problem, blocking: [names] }. A slot that is taken refuses
// (take the other item off first); a one-handed item with no hand given goes to a free hand.
export function planEquip(sheet, item, hand = null) {
  const equip = item.equip;
  if (!equip) return { problem: 'not_equippable' };
  let parts;
  if (equip.mode === 'held') {
    if (equip.hands === 2) parts = [...HANDS];
    else {
      const free = HANDS.filter((h) => !heldIn(sheet, h, item.id));
      const chosen = HANDS.includes(hand) ? hand : (free[0] ?? 'right_hand');
      parts = [chosen];
    }
  } else parts = [...equip.parts];
  const unusable = parts.filter((p) => (sheet.body?.disabledHands ?? []).includes(p) || (equip.hands === 2 && (sheet.body?.noTwoHands ?? []).includes(p)));
  if (equip.mode === 'held' && unusable.length) return { problem: 'hand_unusable' };
  const slot = slotOf(item);
  const blocking = slot ? (sheet.items ?? []).filter((o) => o.id !== item.id && o.equipped && slotOf(o) === slot && o.equipped.parts.some((p) => parts.includes(p))) : [];
  if (blocking.length) return { problem: 'slot_taken', blocking: blocking.map((o) => o.name) };
  return { parts };
}

// What is equipped on a hand, for the figure's badge: { held: bool, names: [item names] } or null (nothing there).
export function handGear(sheet, hand) {
  const items = (sheet?.items ?? []).filter((o) => o.equipped && o.equipped.parts.includes(hand));
  if (!items.length) return null;
  return { held: items.some(isHeld), names: items.map((o) => o.name) };
}

// The item held in a hand (ignoring `exceptId`), or null.
export function heldIn(sheet, hand, exceptId = null) {
  return (sheet?.items ?? []).find((o) => o.id !== exceptId && isHeld(o) && o.equipped.parts.includes(hand)) ?? null;
}

// Keeps the equipment consistent on every read: each worn slot and each hand holds one item (the first in the list wins), and a hand a
// wound has disabled holds nothing (nor helps hold a two-handed item, when the wound says so).
export function cleanEquipment(items, body = null) {
  const taken = new Set();
  for (const it of items) {
    if (!it.equipped) continue;
    if (it.equip?.mode === 'held') {
      const blocked = it.equipped.parts.some((h) => (body?.disabledHands ?? []).includes(h) || (it.equip.hands === 2 && (body?.noTwoHands ?? []).includes(h)));
      if (blocked) {
        it.equipped = null;
        continue;
      }
    }
    const slot = slotOf(it);
    if (!slot) continue;
    const keys = it.equipped.parts.map((p) => `${slot}:${p}`);
    if (keys.some((k) => taken.has(k))) it.equipped = null;
    else keys.forEach((k) => taken.add(k));
  }
  return items;
}

// The armor of a part: every equipped armor item on it adds its score of that kind ('physical' | 'mental').
export function partArmor(sheet, part, kind) {
  return armorOn(sheet, part).reduce((n, it) => n + (it.armor[kind] ?? 0), 0);
}
export const armorOn = (sheet, part) => equippedItems(sheet).filter((it) => it.armor && it.equipped.parts.includes(part));

// What sits on each part: { worn: [items], held: item|null, noSlot: [items], armor: { physical, mental } }.
export function partContents(sheet, part) {
  const on = equippedItems(sheet).filter((it) => it.equipped.parts.includes(part));
  return {
    worn: on.filter((it) => it.equip.mode === 'worn'),
    held: on.find((it) => it.equip.mode === 'held') ?? null,
    noSlot: on.filter((it) => it.equip.mode === 'none'),
    armor: { physical: partArmor(sheet, part, 'physical'), mental: partArmor(sheet, part, 'mental') },
  };
}

// ---- Damage, wounds and held HP ---------------------------------------------------------------------------------------------
// sheet.body = { disabledHands, noTwoHands, damage: { [part]: n }, wounds: [wound], heal: n, heldHp: n }
//   damage   plain HP damage on each part (no wound holds it)
//   wound    { id, slot, name, text, part, kind, index, damage, healed, need, parts, hand, maxHp }: it holds `damage` HP and closes when
//            `need` (damage x its heal factor) is healed; `parts` run as an Effect instance on the sheet while it is open
//   heal     healing points still to place on the body (phase 3)
//   heldHp   HP a max-HP wound pushed out of the character's HP; it flows back when such a wound closes (never more than they take)
// `disabledHands` (a wound that disables the hand: it holds nothing) and `noTwoHands` (it cannot help hold a two-handed item) follow
// from the open wounds.

const MAX_WOUNDS = 40;
const str = (v, max, d = '') => (typeof v === 'string' ? v.slice(0, max) : d);

export function normalizeWound(raw) {
  const r = raw && typeof raw === 'object' ? raw : null;
  if (!r || typeof r.id !== 'string' || !r.id || !PARTS.includes(r.part)) return null;
  const damage = clampInt(r.damage, 0, 9999);
  const need = clampInt(r.need, 0, 99999, damage);
  const healed = clampInt(r.healed, 0, need);
  const parts = normalizeParts(r.parts);
  const h = r.hand && typeof r.hand === 'object' ? r.hand : null;
  return {
    id: r.id,
    slot: str(r.slot, 40),
    name: str(r.name, 80, 'Wound') || 'Wound',
    text: str(r.text, 2000),
    part: r.part,
    kind: str(r.kind, 20),
    index: clampInt(r.index, 1, 10, 1),
    damage,
    healed,
    need,
    parts,
    hand: h && HANDS.includes(r.part) ? { bonus: clampInt(h.bonus, -20, 20), adv: clampInt(h.adv, -5, 5), disable: h.disable === true, noTwo: h.noTwo === true } : null,
  };
}

// The max HP a wound takes away (its `stats` parts; 0 when it gives).
export const woundMaxHp = (w) => -Math.min(0, w.parts.reduce((n, p) => n + (p.type === 'stats' ? p.maxHp ?? 0 : 0), 0));
export const woundsMaxHp = (body) => (body?.wounds ?? []).reduce((n, w) => n + woundMaxHp(w), 0);

export function normalizeBody(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const damage = {};
  for (const p of PARTS) {
    const n = clampInt(r.damage?.[p], 0, 99999);
    if (n) damage[p] = n;
  }
  const wounds = (Array.isArray(r.wounds) ? r.wounds : []).map(normalizeWound).filter((w) => w && w.healed < w.need).slice(0, MAX_WOUNDS);
  const body = {
    disabledHands: HANDS.filter((h) => wounds.some((w) => w.part === h && w.hand?.disable)),
    noTwoHands: HANDS.filter((h) => wounds.some((w) => w.part === h && (w.hand?.noTwo || w.hand?.disable))),
    damage,
    wounds,
    heal: clampInt(r.heal, 0, 99999),
    heldHp: 0,
  };
  body.heldHp = Math.min(clampInt(r.heldHp, 0, 99999), woundsMaxHp(body));
  return body;
}

// The HP damage recorded on a part: plain, and in open wounds (what is still unhealed).
export const woundLeft = (w) => Math.max(0, Math.ceil((w.need - w.healed) / Math.max(1, w.need / Math.max(1, w.damage))));
export function partDamage(body, part) {
  const wounds = (body?.wounds ?? []).filter((w) => w.part === part);
  return { plain: body?.damage?.[part] ?? 0, wounds, total: (body?.damage?.[part] ?? 0) + wounds.reduce((n, w) => n + woundLeft(w), 0) };
}
export const totalDamage = (body) => PARTS.reduce((n, p) => n + partDamage(body, p).total, 0);

// Records `amount` HP damage as plain damage on a part (mutates the sheet).
export function recordDamage(sheet, part, amount) {
  if (!(amount > 0) || !PARTS.includes(part)) return;
  sheet.body = sheet.body ?? normalizeBody({});
  sheet.body.damage = { ...sheet.body.damage, [part]: (sheet.body.damage?.[part] ?? 0) + amount };
}

// The Effect instance a wound runs as (its id follows from the wound's, so it is made again the same on every read).
export const woundEffectId = (w) => `wound-${w.id}`;
export function woundEffect(w) {
  return { id: woundEffectId(w), defId: '', name: w.name, description: w.text, icon: '', duration: 'long', rounds: null, uses: null, parts: w.parts, source: '', wound: { id: w.id } };
}

// Every HP loss lands on a part. A change that lowered HP without recording it on a part itself (a cost, letting blood, typing a
// lower HP...) has the rest put on a weighted random part. HP that only left because the maximum fell, or that a wound moved into the
// held HP, is not damage. -> the sheet to save (`next`, changed in place)
export function recordUnplaced(prev, next, rng = bodyDice.rng) {
  const loss = (prev?.hp?.current ?? 0) - (next?.hp?.current ?? 0);
  if (loss <= 0 || !next.body) return next;
  const recorded = totalDamage(next.body) - totalDamage(prev.body);
  const held = (next.body.heldHp ?? 0) - (prev.body?.heldHp ?? 0);
  // HP that left because the maximum fell (a max-HP wound takes its HP off first, see openWound) is not damage either.
  const maxFell = Math.max(0, effectiveMaxHp(prev) - effectiveMaxHp(next));
  const capped = Math.max(Math.max(0, prev.hp.current - effectiveMaxHp(next) - Math.max(0, held)), Math.min(maxFell, loss - Math.max(0, recorded)));
  // Healing taken back (a Revert of a heal) shrinks the points to place: that HP was not damage.
  const unhealed = Math.max(0, (prev.body?.heal ?? 0) - (next.body.heal ?? 0));
  const rest = loss - Math.max(0, recorded) - Math.max(0, held) - capped - unhealed;
  if (rest > 0) recordDamage(next, randomPart(rng), rest);
  return next;
}

// Opens a wound on a sheet (mutates it): the wound holds `damage` HP (already taken off HP and NOT recorded as plain damage) and its
// penalties start. A max-HP penalty lowers the maximum first and takes the same HP off with it (0.2.28, decided): 10/10 hit for 3 by a
// wound of max HP -2 is 5/8; healing the 3 closes it and leaves 8/10. A hand it disables lets go of what it holds (normalizeSheet
// unequips it). -> the wound
export function openWound(sheet, def, { id, part, kind, index, damage }) {
  sheet.body = sheet.body ?? normalizeBody({});
  const wound = normalizeWound({ id, slot: def.slot, name: def.name, text: def.text, part, kind, index, damage, healed: 0, need: damage * (def.healFactor ?? 1), parts: def.parts, hand: def.hand });
  sheet.body.wounds = [...(sheet.body.wounds ?? []), wound];
  const r = woundMaxHp(wound);
  // The wound's Effect (the lower maximum) is made on the next normalize.
  if (r > 0) sheet.hp.current = Math.max(-99, sheet.hp.current - r);
  return wound;
}

// What the wounds on the hand(s) holding an item do to attacks made with it: { terms: [{ label, value }], levels: [{ label, levels }] }.
export function handWoundMods(sheet, itemId) {
  const out = { terms: [], levels: [] };
  const item = (sheet?.items ?? []).find((i) => i.id === itemId);
  if (!item || !isHeld(item)) return out;
  for (const w of sheet.body?.wounds ?? []) {
    if (!w.hand || !item.equipped.parts.includes(w.part)) continue;
    if (w.hand.bonus) out.terms.push({ label: w.name, value: w.hand.bonus });
    if (w.hand.adv) out.levels.push({ label: w.name, levels: w.hand.adv });
  }
  return out;
}

// ---- Healing ------------------------------------------------------------------------------------------------------------------
// HP comes back at once; the points healed (never more than is recorded on the body) wait in `body.heal` to be placed on parts, one at
// a time (placeHeal). A wound closes when all it needs is healed; a max-HP wound that closes lets the HP it held flow back.

// How many heal points the body can still take: plain damage, and what each wound still needs.
export const healCapacity = (body) => PARTS.reduce((n, p) => n + (body?.damage?.[p] ?? 0), 0) + (body?.wounds ?? []).reduce((n, w) => n + Math.max(0, w.need - w.healed), 0);

// How much HP healing can still add: up to the maximum, and then into the held HP while max-HP wounds are open.
export const healRoom = (sheet) => Math.max(0, effectiveMaxHp(sheet) - (sheet.hp?.current ?? 0)) + Math.max(0, woundsMaxHp(sheet.body) - (sheet.body?.heldHp ?? 0));

// After a change (`next`, changed in place): HP raised past the maximum goes into the held HP while max-HP wounds are open (the rest is
// lost, as past any maximum), and what was healed joins the points to place. Healing that only undoes recorded damage (a Revert) adds
// nothing. -> next
export function settleHealing(prev, next) {
  if (!next?.body || !prev?.hp) return next;
  const body = next.body;
  const max = effectiveMaxHp(next);
  if (next.hp.current > max && next.hp.current > prev.hp.current) {
    const take = Math.min(next.hp.current - Math.max(max, prev.hp.current), Math.max(0, woundsMaxHp(body) - body.heldHp));
    body.heldHp += Math.max(0, take);
    next.hp.current = Math.max(max, prev.hp.current);
  }
  const gain = next.hp.current - prev.hp.current + (body.heldHp - (prev.body?.heldHp ?? 0));
  const removed = Math.max(0, totalDamage(prev.body) - totalDamage(body));
  if (gain - removed > 0) body.heal = (body.heal ?? 0) + gain - removed;
  body.heal = Math.min(body.heal ?? 0, healCapacity(body));
  return next;
}

// Where 1 point placed on `part` goes: a wound (`choice` its id), plain damage (`choice` 'plain'), or by itself when it is clear (only
// plain damage or one wound; plain damage and one wound: the wound first). -> { woundId } | { plain: true } | { problem }
export function healTarget(body, part, choice = null) {
  const d = partDamage(body, part);
  if (choice === 'plain') return d.plain > 0 ? { plain: true } : { problem: 'nothing' };
  if (choice) return d.wounds.some((w) => w.id === choice) ? { woundId: choice } : { problem: 'nothing' };
  if (d.wounds.length > 1) return { problem: 'choose' };
  if (d.wounds.length === 1) return { woundId: d.wounds[0].id };
  return d.plain > 0 ? { plain: true } : { problem: 'nothing' };
}

// Places 1 heal point (mutates the sheet). -> { problem } | { closed: wound | null }
export function placeHeal(sheet, part, choice = null) {
  const body = sheet.body;
  if (!body || !(body.heal > 0)) return { problem: 'no_heal' };
  const target = healTarget(body, part, choice);
  if (target.problem) return target;
  body.heal -= 1;
  if (target.plain) {
    body.damage = { ...body.damage, [part]: body.damage[part] - 1 };
    if (!body.damage[part]) delete body.damage[part];
    return { closed: null };
  }
  const w = body.wounds.find((x) => x.id === target.woundId);
  w.healed += 1;
  if (w.healed < w.need) return { closed: null };
  // It closes: the maximum rises again, and up to what the wound took flows back from the held HP.
  const r = woundMaxHp(w);
  body.wounds = body.wounds.filter((x) => x.id !== w.id);
  const flow = Math.min(body.heldHp ?? 0, r);
  if (flow > 0) {
    body.heldHp -= flow;
    sheet.hp.current += flow;
  }
  return { closed: w };
}

// Where "Place all" puts the next point (the usual rule): the worst open wound first (the highest index, then the one with most left),
// then plain damage, part by part. -> { part, choice } | null
export function nextHealTarget(body) {
  const wounds = [...(body?.wounds ?? [])].filter((w) => w.healed < w.need).sort((a, b) => b.index - a.index || (b.need - b.healed) - (a.need - a.healed));
  if (wounds.length) return { part: wounds[0].part, choice: wounds[0].id };
  const part = PARTS.find((p) => (body?.damage?.[p] ?? 0) > 0);
  return part ? { part, choice: 'plain' } : null;
}

// Places every waiting point by that rule (mutates the sheet). -> the wounds that closed
export function placeAllHeal(sheet) {
  const closed = [];
  for (let guard = 0; guard < 9999 && (sheet.body?.heal ?? 0) > 0; guard++) {
    const next = nextHealTarget(sheet.body);
    if (!next) break;
    const r = placeHeal(sheet, next.part, next.choice);
    if (r.problem) break;
    if (r.closed) closed.push(r.closed);
  }
  return closed;
}
