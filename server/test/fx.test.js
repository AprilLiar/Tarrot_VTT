import { describe, it, expect } from 'vitest';
import { dollFx, fxSnapshot, sheetFx } from '../fx.js';
import { normalizeSheet } from '../sheet.js';
import { openWound, recordDamage } from '../../shared/body.js';

describe('board animations from a sheet change', () => {
  const sheet = (hp, statuses = {}) => ({ hp, statuses });
  it('says nothing the first time a sheet is seen', () => {
    expect(sheetFx(1, undefined, sheet({ current: 5, temp: 0 }))).toEqual([]);
  });
  it('HP lost (and the Temp HP part), healing, and statuses gained or lost', () => {
    expect(sheetFx(1, sheet({ current: 10, temp: 3 }), sheet({ current: 6, temp: 0 }))).toEqual([{ kind: 'hp', characterId: 1, loss: 4, tempLoss: 3, heal: 0 }]);
    expect(sheetFx(1, sheet({ current: 2, temp: 0 }), sheet({ current: 7, temp: 0 }))).toEqual([{ kind: 'hp', characterId: 1, loss: 0, tempLoss: 0, heal: 5 }]);
    expect(sheetFx(1, sheet({ current: 5, temp: 0 }, { bleeding: 1, prone: 1 }), sheet({ current: 5, temp: 0 }, { bleeding: 3 }))).toEqual([
      { kind: 'status', characterId: 1, key: 'bleeding', delta: 2 },
      { kind: 'status', characterId: 1, key: 'prone', delta: -1 },
    ]);
    expect(sheetFx(1, sheet({ current: 5, temp: 0 }), sheet({ current: 5, temp: 0 }))).toEqual([]);
  });
});

describe('the damage figure (dollFx)', () => {
  const made = (fn) => {
    const s = normalizeSheet({ hp: { current: 20, max: 20, temp: 0 } });
    fn?.(s);
    return s;
  };
  const hit = (s, part, n) => {
    s.hp.current -= n;
    recordDamage(s, part, n);
  };
  const doll = (a, b, how) => dollFx(1, fxSnapshot(a), fxSnapshot(b), how);

  it('an attack: the part, its damage type and severity, and the body as it was before', () => {
    const a = made((s) => hit(s, 'chest', 5));
    const b = structuredClone(a);
    hit(b, 'head', 4);
    const d = doll(a, b, { hits: [{ part: 'head', kind: 'fire', severity: 'brutal', amount: 4 }] });
    expect(d.hits).toEqual([{ part: 'head', kind: 'fire', severity: 'brutal', amount: 4, wound: false }]);
    expect(d.states.chest).toEqual({ armored: false, hurt: 0.5 });
    expect(d.states.head.hurt).toBe(0);
  });

  it('a loss nobody described is a plain one; a cost brings its damage type; no loss on a part, no figure', () => {
    const a = made();
    const b = made((s) => hit(s, 'left_leg', 3));
    expect(doll(a, b).hits).toEqual([{ part: 'left_leg', kind: 'none', severity: 'regular', amount: 3, wound: false }]);
    expect(doll(a, b, { kind: 'cold' }).hits[0].kind).toBe('cold');
    expect(doll(a, made((s) => (s.hp.temp = 0)))).toBeNull();
    expect(doll(b, a)).toBeNull(); // healed
    expect(dollFx(1, undefined, fxSnapshot(b))).toBeNull();
    // HP that left with a lowered maximum is on no part: the token's own number shows it.
    expect(doll(a, made((s) => (s.hp.current = 15)))).toBeNull();
  });

  it('Bleeding and Burning on one turn are two hits, on the same part or not', () => {
    const a = made();
    const b = made((s) => hit(s, 'chest', 5));
    const hits = [{ part: 'chest', kind: 'true', amount: 2 }, { part: 'chest', kind: 'fire', amount: 3 }];
    expect(doll(a, b, { hits }).hits.map((h) => [h.kind, h.amount])).toEqual([['true', 2], ['fire', 3]]);
  });

  it('an opened wound comes alone when its damage came earlier; the HP its lower maximum took stays with the token', () => {
    const a = made((s) => hit(s, 'chest', 4));
    const b = structuredClone(a);
    delete b.body.damage.chest;
    openWound(b, { slot: 'x', name: 'W', text: '', parts: [], starts: [], hand: null }, { id: 'w1', part: 'chest', kind: 'fire', index: 8, damage: 4 });
    expect(doll(a, b).hits).toEqual([{ part: 'chest', kind: 'none', severity: 'regular', amount: 0, wound: true }]);
    b.hp.current -= 2;
    expect(doll(a, b).hits[0].amount).toBe(0);
  });

  it('the token is told how much the figure shows', () => {
    const s = (current) => ({ hp: { current, temp: 0 }, statuses: {} });
    expect(sheetFx(1, s(9), s(5), 4)).toEqual([{ kind: 'hp', characterId: 1, loss: 4, tempLoss: 0, heal: 0, placed: 4 }]);
  });
});
