import { describe, it, expect } from 'vitest';
import { dollHeight, placeDoll } from '../../client/src/lib/dollPlace.js';

describe('where the damage figure stands', () => {
  const view = { w: 1000, h: 800 };
  it('about 3.5 squares tall, readable on a small map, never more than most of the view', () => {
    expect(dollHeight({ square: 90 }, 800)).toBeCloseTo(324);
    expect(dollHeight({ square: 20 }, 800)).toBe(240);
    expect(dollHeight({ square: 300 }, 800)).toBe(496);
    expect(dollHeight({ figure: 500 }, 800)).toBe(375);
  });
  it('on the right when there is room, else on the left, inside the view', () => {
    expect(placeDoll({ x: 100, y: 300, w: 50, h: 50 }, 300, view).side).toBe(1);
    const left = placeDoll({ x: 940, y: 10, w: 50, h: 50 }, 300, view);
    expect(left.side).toBe(-1);
    expect(left.y).toBe(8);
    expect(left.x + left.w).toBeLessThan(940);
  });
  it('avoids a figure already there when the other side is free', () => {
    const first = placeDoll({ x: 400, y: 300, w: 50, h: 50 }, 300, view);
    expect(placeDoll({ x: 460, y: 300, w: 50, h: 50 }, 300, view, { others: [first] }).side).toBe(-1);
    expect(placeDoll({ x: 640, y: 300, w: 50, h: 50 }, 300, view, { others: [first] }).side).toBe(1);
  });
});
