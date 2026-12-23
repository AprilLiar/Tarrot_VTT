import { describe, it, expect } from 'vitest';
import { nameLimits } from '../../client/src/lib/tokenNames.js';

const tk = (id, name, col, row = 0, extra = {}) => ({ id, name, col, row, size: 1, ...extra });

describe('names under tokens', () => {
  it('are not cut when alone, in another row, or when they fit', () => {
    expect(nameLimits([tk(1, 'A very long name indeed', 0)]).size).toBe(0);
    expect(nameLimits([tk(1, 'A very long name', 0, 0), tk(2, 'A very long name', 1, 1)]).size).toBe(0);
    expect(nameLimits([tk(1, 'Bo', 0), tk(2, 'Ada', 1)]).size).toBe(0);
  });
  it('two long names side by side get a square each; a short neighbour leaves more room', () => {
    const both = nameLimits([tk(1, 'Audit Archer', 0), tk(2, 'Target Dummy', 1)]);
    expect(both.get(1)).toBeCloseTo(0.94);
    expect(both.get(2)).toBeCloseTo(0.94);
    const uneven = nameLimits([tk(1, 'Audit Archer', 0), tk(2, 'Bo', 1)]);
    expect(uneven.has(2)).toBe(false);
    expect(uneven.get(1)).toBeGreaterThan(1.3);
  });
  it('a big token is measured from its middle; tokens on one spot keep a readable name', () => {
    expect(nameLimits([tk(1, 'Ancient Dragon', 0, 0, { size: 3 }), tk(2, 'Audit Archer', 3, 2)]).get(1)).toBeCloseTo(1.94);
    expect(nameLimits([tk(1, 'Audit Archer', 0), tk(2, 'Target Dummy', 0)]).get(1)).toBe(0.8);
  });
});
