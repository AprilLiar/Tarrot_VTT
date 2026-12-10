import { describe, it, expect } from 'vitest';
import { attackerStatusLevels, targetStatusMods, meleeCritsOn } from '../../shared/status-effects.js';
import { hitResult } from '../../shared/damage.js';
import { addToGroups } from '../../shared/statuses.js';

describe('statuses on attacks (shared/status-effects.js)', () => {
  it('the attacker\'s own: Blinded, Hindered X, Prone, Restrained against; Hidden, Invisible, Unseen, Fully Concealed for', () => {
    expect(attackerStatusLevels({ blinded: 1, hindered: 2 })).toEqual([{ label: 'Blinded', levels: -1 }, { label: 'Hindered 2', levels: -2 }]);
    expect(attackerStatusLevels({ invisible: 1, prone: 1 }).reduce((n, l) => n + l.levels, 0)).toBe(0);
    expect(attackerStatusLevels({ dazed: 3 })).toEqual([]);
  });

  it('the target\'s: Advantage for the helpless and the exposed, Disadvantage for the unseen, cover as a penalty; levels add up', () => {
    const sum = (m) => m.levels.reduce((n, l) => n + l.levels, 0);
    expect(sum(targetStatusMods({ blinded: 1, restrained: 1, exposed: 2 }))).toBe(4);
    expect(sum(targetStatusMods({ stunned: 3 }))).toBe(0);
    expect(sum(targetStatusMods({ stunned: 4 }))).toBe(1);
    expect(sum(targetStatusMods({ hidden: 1, invisible: 1 }))).toBe(-2);
    expect(targetStatusMods({ half_cover: 1 }).terms).toEqual([{ label: 'Half Cover', value: -2 }]);
    expect(targetStatusMods({ '3_4_cover': 1 }).terms[0].value).toBe(-5);
  });

  it('Prone: melee attacks have Advantage, ranged ones Disadvantage; unknown counts for neither', () => {
    const sum = (m) => m.levels.reduce((n, l) => n + l.levels, 0);
    expect(sum(targetStatusMods({ prone: 1 }, { melee: true }))).toBe(1);
    expect(sum(targetStatusMods({ prone: 1 }, { melee: false }))).toBe(-1);
    expect(sum(targetStatusMods({ prone: 1 }))).toBe(0);
  });

  it('a melee hit on a Paralyzed or Unconscious target is a Critical Hit; a miss stays a miss', () => {
    expect(meleeCritsOn({ paralyzed: 1 })).toBe(true);
    expect(meleeCritsOn({ prone: 1 })).toBe(false);
    expect(hitResult({ total: 12, natural: 5, defence: 10, autoCrit: true })).toMatchObject({ critical: true, hit: true });
    expect(hitResult({ total: 8, natural: 5, defence: 10, autoCrit: true })).toMatchObject({ critical: false, hit: false });
  });

  it('a status remembers who put it on; stacks from another source stay apart', () => {
    let { groups } = addToGroups([], { key: 'taunted', stacks: 1, duration: 'round', by: 3 }, 10, () => 'a');
    expect(groups).toEqual([{ id: 'a', key: 'taunted', stacks: 1, duration: 'round', by: 3 }]);
    ({ groups } = addToGroups(groups, { key: 'taunted', stacks: 1, duration: 'round', by: 4 }, 10, () => 'b'));
    expect(groups.map((g) => g.by)).toEqual([3, 4]);
  });
});
