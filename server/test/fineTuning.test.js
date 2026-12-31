import { describe, it, expect } from 'vitest';
import { circleBalance, spellBalance, castImbalance, backlashDamage, extraOxidization, runeKind, LOGIC_RUNES, MODIFIER_RUNES, RUNE_RULES } from '../../shared/fineTuning.js';
import { RUNE_CATEGORIES } from '../../shared/runes.js';
import { redactMessage } from '../../shared/locks.js';
import { createDb, initSchema } from '../db.js';
import { clearPreBalanceSpells, getSheet } from '../sheet.js';

const row = (s) => s.split(' ');
const value = (s) => circleBalance(row(s)).value;
const why = (s) => circleBalance(row(s)).code;

describe('Fine Tuning balance', () => {
  it('Logic and Modifiers come first in the palette, and only they act on the balance', () => {
    expect(RUNE_CATEGORIES.slice(0, 2).map((c) => c.id)).toEqual(['logic', 'modifiers']);
    expect(RUNE_CATEGORIES[0].runes.map((r) => r.id)).toContain('open_bracket');
    expect(runeKind('and')).toBe('logic');
    expect(runeKind('increase')).toBe('modifier');
    expect(runeKind('fire')).toBe('plain');
  });

  it('a run of plain runes adds their values; opposites cancel', () => {
    expect(value('stone_leo fire water water')).toBe(0); // 2 + 2 - 2 - 2
    expect(value('stone_aries fire control find hardness')).toBe(0);
    expect(value('stone_libra death')).toBe(-3);
  });

  it('operators follow the usual precedence, and brackets group', () => {
    expect(value('stone_leo fire energy and not open_bracket summon force close_bracket')).toBe(2); // 6 + -(4)
    expect(value('open_bracket stone_aries fire close_bracket greater_than open_bracket stone_taurus control close_bracket')).toBe(8); // 4 - (-4)
    expect(value('stone_libra fire less_than water')).toBe(-4); // b - a = -2 - 2
    expect(value('stone_libra fire equal_to fire')).toBe(0);
    expect(value('stone_libra fire equal_to water')).toBe(-4); // -|2 - -2|
    expect(value('stone_gemini fire fire or stone_virgo')).toBe(-2); // the smaller in size
    expect(value('stone_libra open_bracket if fire then decrease open_bracket summon force close_bracket else find close_bracket')).toBe(2);
    expect(value('stone_libra open_bracket if water then fire else find close_bracket')).toBe(-1); // the condition is not above 0
    expect(value('stone_leo fire death where open_bracket earth equal_to life close_bracket')).toBe(0); // filtered out: the condition is 0
    // Without brackets the If takes in everything after its Else.
    expect(value('stone_libra if fire then fire else water and water')).toBe(2);
  });

  it('modifiers change the next unit; Recognition repeats it; Separation balances parts on their own', () => {
    expect(value('stone_libra increase fire')).toBe(4);
    expect(value('stone_libra decrease death')).toBe(-1);
    expect(value('stone_libra negative fire')).toBe(-2);
    expect(value('stone_libra positive death')).toBe(3);
    expect(value('stone_libra ignoring fire')).toBe(0);
    expect(value('stone_libra unification death')).toBe(-1);
    expect(value('stone_libra duration death')).toBe(-4);
    expect(value('stone_libra filling death')).toBe(-4);
    expect(value('stone_libra open_bracket fire close_bracket recognition')).toBe(4);
    const sep = circleBalance(row('stone_aries fire separation stone_capricorn control'));
    expect(sep).toMatchObject({ ok: true, imbalance: 8, parts: 2 }); // |4| + |-4|
  });

  it('a Circle without runes is fine and has no Imbalance', () => {
    expect(circleBalance([])).toMatchObject({ ok: true, empty: true, imbalance: 0 });
    expect(spellBalance([row('stone_leo fire'), []])).toMatchObject({ ok: true, imbalance: 4 });
  });

  it('a row with runes that does not read, or names no Spell Stone, cannot be crafted', () => {
    expect(why('fire water')).toBe('noStone');
    expect(why('stone_leo open_bracket fire')).toBe('noClose');
    expect(why('stone_leo close_bracket')).toBe('noOpen');
    expect(why('stone_leo fire and')).toBe('needAfter');
    expect(why('and stone_leo')).toBe('needBefore');
    expect(why('stone_leo if fire')).toBe('noThen');
    expect(why('stone_leo then fire')).toBe('noIf');
    expect(why('recognition stone_leo')).toBe('noPrevious');
    expect(why('stone_leo separation')).toBe('emptyPart');
    expect(why('stone_leo open_bracket fire separation water close_bracket')).toBe('separationInside');
    expect(circleBalance(row('stone_leo open_bracket fire')).at).toBe(1);
  });

  it("a spell's Imbalance is the sum of its Circles; its penalties and backlash element", () => {
    const b = spellBalance([row('stone_leo fire'), row('stone_capricorn water water')]); // 4 and -6
    expect(b).toMatchObject({ ok: true, imbalance: 10, kind: 'cold' }); // Water is used most
    expect(spellBalance([row('stone_leo')]).kind).toBe('bludgeoning'); // no Element rune
    expect(backlashDamage(7)).toBe(0);
    expect(backlashDamage(8)).toBe(4);
    expect(backlashDamage(11)).toBe(5);
    expect(extraOxidization(7)).toBe(1);
    expect(castImbalance([[]])).toBe(0); // a granted spell has no rows: no Imbalance
  });
});

describe('clearing the spells made before Fine Tuning balance', () => {
  it('deletes every draft and Created Spell once, and keeps Learned Spells', async () => {
    const db = createDb({ url: 'file::memory:' });
    await initSchema(db);
    const sheet = { spellDrafts: [{ id: 'd', name: 'Old' }], spells: [{ id: 'a', name: 'Made' }, { id: 'b', name: 'Known', learned: true }], stones: { leo: 2 } };
    await db.execute({ sql: "INSERT INTO characters (name, type, sheet) VALUES ('Mage', 'pc', ?)", args: [JSON.stringify(sheet)] });
    const id = Number((await db.execute('SELECT id FROM characters')).rows[0].id);
    expect(await clearPreBalanceSpells(db)).toBe(1);
    const after = await getSheet(db, id);
    expect(after.spellDrafts).toEqual([]);
    expect(after.spells.map((s) => s.name)).toEqual(['Known']);
    expect(after.stones.leo).toBe(2);
    // Only once: what is made afterwards stays.
    await db.execute({ sql: 'UPDATE characters SET sheet = ? WHERE id = ?', args: [JSON.stringify({ ...sheet, spellDrafts: [{ id: 'n', name: 'New' }] }), id] });
    expect(await clearPreBalanceSpells(db)).toBe(0);
    expect((await getSheet(db, id)).spellDrafts).toHaveLength(1);
  });
});

describe('hiding from the players (shared/locks.js redactMessage)', () => {
  const card = {
    type: 'effects',
    secret: ['spells'],
    secretTitle: { key: '{name} attacks.', params: { name: 'Mira' } },
    title: { key: '{name} attacks with {weapon}', params: { name: 'Mira', weapon: 'Fire Lance' } },
    text: 'Mira attacks with Fire Lance',
    blocks: [
      { name: 'Ogre', rows: [{ keep: true, key: '{total} vs {defence} {value}: {result}.', params: {} }, { key: '{n} damage.', params: { n: 5 } }] },
      { name: 'Mira', rows: [{ secret: 'imbalance', plain: { key: '{spell} rolls against {dc}.', params: { dc: 12 } }, key: 'Imbalance {n}: {spell} rolls against {dc}.', params: { n: 4, dc: 12 } }, { secret: 'imbalance', key: 'Imbalance {n}: +{add} of it.', params: { n: 4 } }] },
    ],
  };
  it('leaves a message alone when nothing it is about is hidden', () => {
    expect(redactMessage(card, [])).toBe(card);
    expect(redactMessage(card, ['hide:stances'])).toBe(card);
  });
  it('keeps only the hit rows and the plain title when Spell details are hidden', () => {
    const out = redactMessage(card, ['hide:spells']);
    expect(out.redacted).toBe(true);
    expect(out.title).toEqual(card.secretTitle);
    expect(out.text).toBe('');
    expect(out.blocks[0].rows).toHaveLength(1);
    expect(out.blocks[0].redacted).toBe(true);
    expect(out.blocks[1].rows).toEqual([]);
  });
  it('drops the Imbalance from the rows (keeping the plain total) when the Fine Tuning values are hidden', () => {
    const out = redactMessage(card, ['fine_tuning_values']);
    expect(out.redacted).toBeUndefined();
    expect(out.blocks[1].rows).toEqual([{ key: '{spell} rolls against {dc}.', params: { dc: 12 } }]);
  });
  it('a roll keeps its total and what it rolled against; a spell\'s name there is dropped', () => {
    const roll = { type: 'roll', secret: ['spells'], roll: { title: 'Magic Roll', total: 17, natural: 12, dice: [12, 4], flags: [], terms: [{ label: 'Magic', value: 5 }], against: { label: 'Stabilization', targets: [{ name: 'Fire Lance', value: 14 }], secretNames: true } } };
    const out = redactMessage(roll, ['hide:spells']);
    expect(out.roll).toMatchObject({ title: '', total: 17, terms: [], dice: [12], against: { label: 'Stabilization', targets: [{ name: '', value: 14 }] } });
  });
});

describe('what a Logic or Modifier rune works on (the tint in the editor)', () => {
  const acts = (...row) => circleBalance(row).acts;
  it('a Modifier: the next unit, a whole group too', () => {
    expect(acts('increase', 'stone_leo', 'fire', 'not', 'open_bracket', 'water', 'earth', 'close_bracket')).toEqual({ 0: [[1, 3]], 3: [[4, 8]], 4: [[5, 7]], 7: [[5, 7]] });
  });
  it('an operator: its two sides; If, Then and Else: what follows each', () => {
    expect(acts('stone_leo', 'greater_than', 'fire')[1]).toEqual([[0, 1], [2, 3]]);
    expect(acts('if', 'fire', 'then', 'increase', 'stone_aries', 'else', 'water')).toEqual({ 0: [[1, 2]], 2: [[3, 5]], 3: [[4, 5]], 5: [[6, 7]] });
  });
  it('Recognition: the unit it repeats; Separation: the parts on its sides', () => {
    expect(acts('stone_leo', 'and', 'recognition')[2]).toEqual([[0, 1]]);
    expect(acts('stone_leo', 'separation', 'fire', 'water')[1]).toEqual([[0, 1], [2, 4]]);
  });
  it('every Logic and Modifier rune has its line', () => {
    expect(Object.keys(RUNE_RULES).sort()).toEqual([...LOGIC_RUNES, ...MODIFIER_RUNES].sort());
  });
});
