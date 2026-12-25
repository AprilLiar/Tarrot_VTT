import { describe, it, expect } from 'vitest';
import { MIN_FONT, TIGHT_FONT, nameLimits } from '../../client/src/lib/tokenNames.js';

const tk = (id, name, col, row = 0, extra = {}) => ({ id, name, col, row, size: 1, ...extra });

describe('names under tokens', () => {
  it('take the largest letters that fit the whole name on two lines, and are cut only below the smallest', () => {
    const font = (name) => nameLimits([tk(1, name, 0), tk(2, 'Another long name', 1)]).get(1).font;
    expect(font('Red Boar Two')).toBeGreaterThan(font('Skeleton Archer 12')); // "Red Boar / Two" needs less than "Skeleton / Archer 12"
    expect(font('Skeleton Archer 12')).toBeGreaterThan(MIN_FONT);
    expect(font('Skeleton Archer 12') * ('Archer 12'.length * 0.6 + 0.5)).toBeLessThan(0.94); // its longer line fits
    expect(font('Ancient Red Dragon of the Far North')).toBe(MIN_FONT);
    expect(font('Oak Elf Nine')).toBeLessThanOrEqual(TIGHT_FONT);
  });
  it('are not cut when alone, in another row, or when they fit', () => {
    expect(nameLimits([tk(1, 'A very long name indeed', 0)]).size).toBe(0);
    expect(nameLimits([tk(1, 'A very long name', 0, 0), tk(2, 'A very long name', 1, 1)]).size).toBe(0);
    expect(nameLimits([tk(1, 'Bo', 0), tk(2, 'Ada', 1)]).size).toBe(0);
  });
  it('two long names side by side get a square each; a short neighbour leaves more room', () => {
    const both = nameLimits([tk(1, 'Audit Archer', 0), tk(2, 'Target Dummy', 1)]);
    expect(both.get(1).width).toBeCloseTo(0.94);
    expect(both.get(2).width).toBeCloseTo(0.94);
    const uneven = nameLimits([tk(1, 'Audit Archer', 0), tk(2, 'Bo', 1)]);
    expect(uneven.has(2)).toBe(false);
    expect(uneven.get(1).width).toBeGreaterThan(1.3);
  });
  it('a big token is measured from its middle; tokens on one spot keep a readable name', () => {
    expect(nameLimits([tk(1, 'Ancient Dragon', 0, 0, { size: 3 }), tk(2, 'Audit Archer', 3, 2)]).get(1).width).toBeCloseTo(1.94);
    expect(nameLimits([tk(1, 'Audit Archer', 0), tk(2, 'Target Dummy', 0)]).get(1).width).toBe(0.8);
  });
});
