import { describe, it, expect } from 'vitest';
import { draw, under, nextRoll, here, onTape } from '../tape.js';

describe('the tape (server/tape.js)', () => {
  it('off a tape, numbers are drawn as always', () => {
    expect(draw(() => 7)).toBe(7);
    expect(nextRoll()).toEqual({ key: null, extra: [] });
  });

  it('a second run gives the same numbers for the same labels, and fresh ones past them', async () => {
    let n = 0;
    const fresh = () => ++n;
    const first = await onTape(null, async () => [under('a', () => draw(fresh)), under('b', () => [draw(fresh), draw(fresh)])]);
    expect(first.result).toEqual([1, [2, 3]]);
    // Run again with 'b' asking for one more and 'a' asked later: each label keeps its own numbers.
    const second = await onTape(first.tape, async () => [under('b', () => [draw(fresh), draw(fresh), draw(fresh)]), under('a', () => draw(fresh))]);
    expect(second.result).toEqual([[2, 3, 4], 1]);
  });

  it('a Help Die added to a roll key comes back as an extra term; here() says which card and label is being made', async () => {
    const first = await onTape(null, async () => under('save', () => [nextRoll(), here()]), { chain: 'card' });
    expect(first.result).toEqual([{ key: 'save#0', extra: [] }, { chain: 'card', label: 'save' }]);
    expect(here()).toBe(null);
    first.tape.extra['save#0'] = [{ label: 'Help Die (d6)', value: 4 }];
    const second = await onTape(first.tape, async () => under('save', () => nextRoll()));
    expect(second.result).toEqual({ key: 'save#0', extra: [{ label: 'Help Die (d6)', value: 4 }] });
  });
});
