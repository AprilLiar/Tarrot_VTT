import { describe, it, expect } from 'vitest';
import { incapacitatedBy, autoFailPhysicalBy, rootedBy, extraPerSpace, refusedStep, activeStatuses } from '../../shared/status-rules.js';
import { effectiveMovement } from '../../shared/effects.js';
import { autoDc } from '../../shared/statuses.js';
import { defaultSheet } from '../sheet.js';

describe('statuses beyond the roll', () => {
  it('who cannot act, whose Physical Saves fail, who cannot move', () => {
    expect(incapacitatedBy({ paralyzed: 1 })).toBe('paralyzed');
    expect(incapacitatedBy({ stunned: 3 })).toBe(null);
    expect(incapacitatedBy({ stunned: 4 })).toBe('stunned');
    expect(autoFailPhysicalBy({ unconscious: 1 })).toBe('unconscious');
    expect(autoFailPhysicalBy({ incapacitated: 1 })).toBe(null);
    expect(rootedBy({ grappled: 1 })).toBe('grappled');
    expect(rootedBy({ incapacitated: 1 })).toBe('incapacitated');
    expect(rootedBy({ prone: 1 })).toBe(null);
  });

  it('the extra cost of a Space: Slowed X, Prone, Blinded unless guided', () => {
    expect(extraPerSpace({ slowed: 2, prone: 1, blinded: 1 }).extra).toBe(4);
    expect(extraPerSpace({ blinded: 1 }, [{ key: 'blinded', guided: true }]).extra).toBe(0);
  });

  it('Exhaustion lowers Movement and the Save DCs the character sets', () => {
    const sheet = defaultSheet();
    const before = [effectiveMovement(sheet), autoDc(sheet)];
    sheet.statuses = { exhaustion: 2 };
    expect([effectiveMovement(sheet), autoDc(sheet)]).toEqual([before[0] - 2, before[1] - 2]);
  });

  it('Terrified must end farther from its source; Tethered stays within reach', () => {
    const dist = (a, b) => Math.max(Math.abs(a.col - b.col), Math.abs(a.row - b.row));
    const placeOf = () => ({ col: 0, row: 0 });
    const terrified = [{ kind: 'terrified', by: 1 }];
    expect(refusedStep(terrified, { from: { col: 2, row: 0 }, to: { col: 2, row: 1 }, dist, placeOf })).toBeTruthy(); // not farther
    expect(refusedStep(terrified, { from: { col: 2, row: 0 }, to: { col: 3, row: 0 }, dist, placeOf })).toBe(null);
    const tether = [{ kind: 'tethered', tether: { col: 0, row: 0, distance: 2 } }];
    expect(refusedStep(tether, { from: { col: 2, row: 0 }, to: { col: 3, row: 0 }, dist, placeOf })).toBeTruthy();
    expect(refusedStep(tether, { from: { col: 3, row: 0 }, to: { col: 2, row: 0 }, dist, placeOf })).toBe(null); // coming back
  });

  it('Petrified leaves only itself active', () => {
    expect(activeStatuses({ petrified: 1, blinded: 1 })).toEqual({ petrified: 1 });
  });
});
