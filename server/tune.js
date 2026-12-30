import { randomInt } from 'node:crypto';
import { adjustLevels } from './rolls.js';
import { MAX_NET_LEVELS } from '../shared/roll-plan.js';
import { T } from '../shared/localization.js';
import { AppError } from './errors.js';

// What the GM changed about a roll from its chat card (see the README, "Change on a card"): `state` = { levels, shift, spare }.
//   levels: Advantage (+) or Disadvantage (-) given to it: the d20 that counted stays and that many d20s join it. The joining d20s are kept in
//           `spare`, so the same levels always give the same dice, and 0 gives the roll back as it was.
//   shift:  what the GM added to (or took off) its total.
export function tuned(state, roll) {
  if (!state || !roll) return roll;
  let out = roll;
  if (state.levels) {
    let i = 0;
    out = adjustLevels(roll, state.levels, () => (state.spare[i] ??= randomInt(1, 21)) && state.spare[i++]);
  }
  // `shifted`: a total the GM set counts as it is, also on a natural 1 (shared/damage.js).
  if (state.shift) out = { ...out, shifted: true, terms: [...out.terms, { label: T('Set by the GM'), value: state.shift }], total: out.total + state.shift };
  return out;
}
export const blankTune = () => ({ levels: 0, shift: 0, spare: [] });

export const intIn = (v, min, max, what) => {
  if (!Number.isInteger(v) || v < min || v > max) throw new AppError('bad_value', '{what} must be a whole number from {min} to {max}.', { what: { t: what }, min, max });
  return v;
};
export const cleanLevels = (levels) => intIn(levels, -MAX_NET_LEVELS, MAX_NET_LEVELS, 'Advantage levels');

// Sets the levels and the total the GM asked for on `state`, for the roll `roll` (as it was rolled).
export function setTune(state, roll, { levels, total }) {
  const next = { ...state, levels: levels === undefined ? state.levels : cleanLevels(levels) };
  if (total !== undefined) next.shift = intIn(total, -999, 999, 'Total') - tuned({ ...next, shift: 0 }, roll).total;
  state.levels = next.levels;
  state.shift = next.shift;
}

// The GM's side of a card with one roll (a Basic Action, an action Stance, a Save, a contest, an instant Improvised Action):
//   state = { ...blankTune(), roll: the roll as it was made (null: none), ap: the AP it cost (null: none to change) }
// -> { menu, set, preview } for effects:edit, effects:change and effects:preview. `show()` runs after a change (a roll card to update).
export function rollGm(state, { title, name, show = null }) {
  return {
    menu: () => ({ type: 'roll', title, name, roll: state.roll ? tuned(state, state.roll) : null, levels: state.levels, ap: state.ap }),
    set(p) {
      const ap = p.ap === undefined || state.ap == null ? state.ap : intIn(p.ap, 0, 20, 'AP cost');
      if (state.roll) setTune(state, state.roll, p);
      state.ap = ap;
      show?.();
    },
    preview: (levels) => ({ roll: state.roll ? tuned({ ...state, levels: cleanLevels(levels) }, state.roll) : null }),
  };
}
