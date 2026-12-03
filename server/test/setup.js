import { bodyDice } from '../../shared/body.js';

// Where hits land and which wounds open is left to chance in the game; in the tests it is fixed (every random part is the Head, every
// wound roll the lowest), so the older tests keep their numbers. Tests of the body set their own.
bodyDice.rng = () => 0;
// A Save against a wound rolls a 1 (it fails, and the wound opens as it did before there was a Save).
bodyDice.d20 = () => 1;
