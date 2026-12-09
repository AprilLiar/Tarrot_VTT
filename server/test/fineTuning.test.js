import { describe, it, expect } from 'vitest';
import { circleBalance, spellBalance, castImbalance, backlashDamage, extraOxidization, runeKind } from '../../shared/fineTuning.js';
import { RUNE_CATEGORIES } from '../../shared/runes.js';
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

  it('a row that does not read, or names no Spell Stone, cannot be crafted', () => {
    expect(why('fire water')).toBe('noStone');
    expect(circleBalance([]).code).toBe('empty');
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
