import { describe, it, expect } from 'vitest';
import { normalizeSheet, applyList, takeItem, giveItem } from '../sheet.js';
import { randomPart, partArmor, partContents, heldIn, PART_WEIGHTS } from '../../shared/body.js';
import { addItemEffects } from '../effectRuntime.js';

// The error a refused equip throws, with the names of what is in the way.
const blocked = (fn) => {
  try {
    fn();
  } catch (e) {
    return { code: e.code, names: e.params?.names };
  }
  return null;
};
import { effectiveDefence, attackList } from '../../shared/effects.js';

const add = (s, p) => applyList(s, 'items', 'add', p);
const last = (s) => s.items[s.items.length - 1];
const equip = (s, id, hand) => applyList(s, 'items', 'equip', { id, hand });

describe('the body: parts and where a generic attack lands', () => {
  it('weights the parts 1 / 5 / 3 / 3 / 2 / 2', () => {
    expect(PART_WEIGHTS).toEqual({ head: 1, chest: 5, left_hand: 3, right_hand: 3, left_leg: 2, right_leg: 2 });
    // rng in [0, 1) walks the parts in order: head is the first 1/16, the chest the next 5/16.
    expect(randomPart(() => 0)).toBe('head');
    expect(randomPart(() => 1 / 16)).toBe('chest');
    expect(randomPart(() => 6 / 16)).toBe('left_hand');
    expect(randomPart(() => 0.999)).toBe('right_leg');
  });

  it('a sheet has a body; a figure saved before there was one figure for everyone is dropped', () => {
    const blank = { disabledHands: [], noTwoHands: [], damage: {}, wounds: [], heal: 0, heldHp: 0 };
    expect(normalizeSheet({}).body).toEqual(blank);
    expect(normalizeSheet({ body: { figure: 'female' } }).body).toEqual(blank);
  });
});

describe('equipping items', () => {
  it('a weapon is held, one hand by default; a one-handed item goes to the hand asked for, or the free one', () => {
    let s = add(normalizeSheet({}), { name: 'Sword', weapon: { base: 2 } });
    expect(last(s).equip).toEqual({ mode: 'held', parts: [], hands: 1 });
    s = equip(s, last(s).id, 'left_hand');
    expect(heldIn(s, 'left_hand').name).toBe('Sword');
    s = add(s, { name: 'Dagger', weapon: { base: 1 } });
    s = equip(s, last(s).id);
    expect(heldIn(s, 'right_hand').name).toBe('Dagger');
  });

  it('a two-handed item takes both hands; a slot that is taken refuses until it is free', () => {
    let s = add(normalizeSheet({}), { name: 'Dagger', weapon: { base: 1 } });
    const dagger = last(s).id;
    s = equip(s, dagger, 'right_hand');
    s = add(s, { name: 'Greatsword', weapon: { base: 4 }, equip: { mode: 'held', hands: 2 } });
    const sword = last(s).id;
    expect(blocked(() => equip(s, sword))).toEqual({ code: 'slot_taken', names: 'Dagger' });
    s = applyList(s, 'items', 'unequip', { id: dagger });
    s = equip(s, sword);
    expect(s.items.find((i) => i.id === sword).equipped.parts).toEqual(['left_hand', 'right_hand']);
    // Both hands full: a one-handed item with no hand given refuses too.
    s = add(s, { name: 'Torch', equip: { mode: 'held', hands: 1 } });
    expect(blocked(() => equip(s, last(s).id))).toEqual({ code: 'slot_taken', names: 'Greatsword' });
  });

  it('worn armor takes its parts; a No-slot item takes none; armor adds up on a part', () => {
    let s = add(normalizeSheet({}), { name: 'Plate', equip: { mode: 'worn', parts: ['chest', 'left_leg', 'right_leg'] }, armor: { physical: 3, mental: 0 } });
    s = equip(s, last(s).id);
    s = add(s, { name: 'Warded Shirt', equip: { mode: 'none', parts: ['chest'] }, armor: { physical: 1, mental: 2 } });
    s = equip(s, last(s).id);
    s = add(s, { name: 'Cuirass', equip: { mode: 'worn', parts: ['chest'] }, armor: { physical: 5, mental: 0 } });
    expect(partArmor(s, 'chest', 'physical')).toBe(4);
    expect(partArmor(s, 'chest', 'mental')).toBe(2);
    expect(partArmor(s, 'head', 'physical')).toBe(0);
    expect(partContents(s, 'chest').worn.map((i) => i.name)).toEqual(['Plate']);
    // A worn item on a taken part refuses; once the Plate is off, the Cuirass goes on.
    expect(blocked(() => equip(s, last(s).id))).toEqual({ code: 'slot_taken', names: 'Plate' });
    s = applyList(s, 'items', 'unequip', { id: s.items.find((i) => i.name === 'Plate').id });
    s = equip(s, last(s).id);
    expect(partArmor(s, 'chest', 'physical')).toBe(6);
    expect(partArmor(s, 'left_leg', 'physical')).toBe(0);
    // Armor scores go from -2 up.
    expect(add(normalizeSheet({}), { name: 'X', equip: { mode: 'none', parts: [] }, armor: { physical: -9, mental: 3 } }).items[0].armor).toEqual({ physical: -2, mental: 3 });
  });

  it('an item that cannot be equipped refuses; unequip; giving it away or copying takes it off', () => {
    let s = add(normalizeSheet({}), { name: 'Rope' });
    expect(() => equip(s, last(s).id)).toThrow(/cannot be equipped/);
    s = add(s, { name: 'Helmet', equip: { mode: 'worn', parts: ['head'] }, armor: { physical: 2, mental: 0 } });
    const id = last(s).id;
    s = equip(s, id);
    expect(applyList(s, 'items', 'copy', { id }).items.filter((i) => i.equipped)).toHaveLength(1);
    const { item } = takeItem(s, id);
    expect(item.equipped).toBeNull();
    expect(giveItem(normalizeSheet({}), item).items[0].equipped).toBeNull();
    s = applyList(s, 'items', 'unequip', { id });
    expect(partArmor(s, 'head', 'physical')).toBe(0);
    // Changing where it goes takes it off.
    s = equip(s, id);
    s = applyList(s, 'items', 'update', { id, equip: { mode: 'worn', parts: ['head', 'chest'] } });
    expect(s.items.find((i) => i.id === id).equipped).toBeNull();
  });
});

describe('Effects while equipped', () => {
  const ward = { id: 'ward', name: 'Ward', duration: 'turn_end', parts: [{ type: 'defence', physical: 2 }] };
  const thorns = { id: 'thorns', name: 'Thorns', parts: [{ type: 'defence', mental: 1 }] };

  it('a constant one counts while equipped and goes when the item comes off; the on-attack ones count only on attacks', () => {
    let s = add(normalizeSheet({}), { name: 'Amulet', equip: { mode: 'none', parts: ['chest'] }, equipEffects: [{ id: 'ward', trigger: 'constant' }, { id: 'thorns', trigger: 'part' }] });
    const id = last(s).id;
    s = equip(s, id);
    s = addItemEffects(s, [ward, thorns], [id]);
    expect(s.effects.map((e) => [e.name, e.item.trigger, e.duration])).toEqual([
      ['Ward', 'constant', 'long'],
      ['Thorns', 'part', 'long'],
    ]);
    expect(effectiveDefence(s)).toEqual({ physical: 2, mental: 0 });
    expect(attackList(s, 'chest').map((e) => e.name)).toEqual(['Ward', 'Thorns']);
    expect(attackList(s, 'head').map((e) => e.name)).toEqual(['Ward']);
    // Adding again does not double them.
    expect(addItemEffects(s, [ward, thorns], [id]).effects).toHaveLength(2);
    s = applyList(s, 'items', 'unequip', { id });
    expect(s.effects).toEqual([]);
  });
});

describe('items with and without uses', () => {
  const code = (fn) => blocked(fn)?.code;
  it('a new item has no uses unless asked; without uses it has no Use and no on-Use Effects', () => {
    let s = add(normalizeSheet({}), { name: 'Ring', effects: [{ id: 'x' }] });
    expect(last(s).uses).toBeNull();
    expect(last(s).effects).toEqual([]);
    expect(code(() => applyList(s, 'items', 'use', { id: last(s).id }))).toBe('no_uses');
    expect(code(() => applyList(s, 'items', 'update', { id: last(s).id, usesCurrent: 0 }))).toBe('no_uses');
    s = add(s, { name: 'Potion', hasUses: true, usesMax: 3 });
    expect(last(s).uses).toEqual({ current: 3, max: 3 });
    expect(add(s, { name: 'Arrows', usesMax: 5 }).items.at(-1).uses).toEqual({ current: 5, max: 5 });
  });

  it('uses switch on and off; an item saved before keeps 1 / 1; an Enhancement cannot spend an item with no uses', () => {
    let s = add(normalizeSheet({}), { name: 'Lamp' });
    const id = last(s).id;
    s = applyList(s, 'items', 'update', { id, hasUses: true, usesMax: 2 });
    expect(last(s).uses).toEqual({ current: 2, max: 2 });
    s = applyList(s, 'items', 'update', { id, hasUses: false });
    expect(last(s).uses).toBeNull();
    expect(normalizeSheet({ items: [{ id: 'old', name: 'Old' }] }).items[0].uses).toEqual({ current: 1, max: 1 });
  });
});
