import { T } from './localization.js';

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
export const FIGURES = ['male', 'female'];

export function randomPart(rng = Math.random) {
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
  const unusable = parts.filter((p) => (sheet.body?.disabledHands ?? []).includes(p));
  if (equip.mode === 'held' && unusable.length) return { problem: 'hand_unusable' };
  const slot = slotOf(item);
  const blocking = slot ? (sheet.items ?? []).filter((o) => o.id !== item.id && o.equipped && slotOf(o) === slot && o.equipped.parts.some((p) => parts.includes(p))) : [];
  if (blocking.length) return { problem: 'slot_taken', blocking: blocking.map((o) => o.name) };
  return { parts };
}

// The item held in a hand (ignoring `exceptId`), or null.
export function heldIn(sheet, hand, exceptId = null) {
  return (sheet?.items ?? []).find((o) => o.id !== exceptId && isHeld(o) && o.equipped.parts.includes(hand)) ?? null;
}

// Keeps the equipment consistent on every read: each worn slot and each hand holds one item (the first in the list wins).
export function cleanEquipment(items) {
  const taken = new Set();
  for (const it of items) {
    if (!it.equipped) continue;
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

// The body on a sheet: the figure the GM picked (the rest arrives with damage and wounds).
export function normalizeBody(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    figure: FIGURES.includes(r.figure) ? r.figure : 'male',
    disabledHands: cleanParts(r.disabledHands, HANDS),
  };
}
