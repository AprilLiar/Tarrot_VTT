// Fine Tuning balance (see the README, "Fine Tuning balance"). Each Circle's row of runes is read as one expression:
//  - every plain rune has a value: + chaotic, weird or massive; - calm, controlled or small; 0 neutral (RUNE_VALUES);
//  - a run of plain runes side by side counts as the sum of their values; a [ ] group as what is inside;
//  - Logic runes are operators with the usual precedence (tightest first): Not; Greater than, Less than, Equal to; And (also two units
//    side by side); Or; If ... Then ... Else; Where;
//  - Modifier runes change the next unit (a run of plain runes or a group); Recognition is a unit of its own; Separation splits the row
//    into parts balanced on their own.
// A Circle's Imbalance is its distance from 0 (a row with Separations: the sum of its parts' distances); a spell's is the sum over its
// Circles. Imbalance only costs (penalties below); 0 gives nothing. Fine Tuning is optional (0.2.64): a row without runes is fine and has no
// Imbalance. A row with runes that does not read, or that names no Spell Stone, cannot be crafted.

import { T } from './localization.js';
import { runeInfo } from './runes.js';

export const LOGIC_RUNES = ['open_bracket', 'close_bracket', 'not', 'greater_than', 'less_than', 'equal_to', 'and', 'or', 'if', 'then', 'else', 'where'];
export const MODIFIER_RUNES = ['separation', 'positive', 'negative', 'increase', 'decrease', 'ignoring', 'recognition', 'unification', 'duration', 'filling'];

export const RUNE_VALUES = {
  force: 2, counteraction: -1, speed: 1, weight: 0, time: 1, space: 1, sound: 1, size: 0, form: 0, hardness: -1, pressure: 1, consciousness: -1, temperature: 0, emotion: 2, control: -2,
  range: 0, attack: 0, avoidance: 0, chance: 0, movement: 0, radius: 0, cone: 0, square: 0, surround: 0,
  apply: 0, create: 1, summon: 2, transform: 0, find: -1, enchant: -2,
  earth: -1, fire: 2, energy: 2, life: -1, light: -1, metal: -2, water: -2, air: -1, wood: -1, darkness: -1, death: -3,
  stone_aries: 2, stone_taurus: -2, stone_gemini: 1, stone_cancer: -1, stone_leo: 2, stone_virgo: -2, stone_libra: 0, stone_scorpio: 1, stone_sagittarius: 1, stone_capricorn: -2, stone_aquarius: 1, stone_pisces: -1,
};

// The damage an Element rune gives the backlash (the one used most in the spell; Bludgeoning when there is none).
export const ELEMENT_DAMAGE = { fire: 'fire', water: 'cold', earth: 'bludgeoning', air: 'sound', energy: 'lightning', light: 'psychic', metal: 'slashing', wood: 'piercing', life: 'poison', darkness: 'soul', death: 'decay' };

export const BACKLASH_FROM = 8; // an Imbalance this big hurts the caster on every cast
export const backlashDamage = (imbalance) => (imbalance >= BACKLASH_FROM ? Math.floor(imbalance / 2) : 0);
export const extraOxidization = (imbalance) => Math.floor(imbalance / 4); // a Learned Spell's extra Blood Oxidization per cast

export const runeKind = (id) => (LOGIC_RUNES.includes(id) ? 'logic' : MODIFIER_RUNES.includes(id) ? 'modifier' : 'plain');
const isStone = (id) => typeof id === 'string' && id.startsWith('stone_');
// The value of a rune. `ether`: the Ether of its Circle by sign ({ aries: 40 }): a stone's rune grows 1 away from zero for every full 20%
// (Aries +2 to +4, Taurus -2 to -4); Libra, the scales, stays 0.
export const ETHER_PER_POINT = 20;
export function runeValue(id, ether = null) {
  const v = RUNE_VALUES[id] ?? 0;
  if (!ether || !isStone(id)) return v;
  return v + Math.sign(v) * Math.floor((ether[id.slice('stone_'.length)] ?? 0) / ETHER_PER_POINT);
}
const nameOf = (id) => runeInfo(id)?.name ?? id;

// What each Logic and Modifier rune does, in one line (the picker and the selected rune of the editor).
export const RUNE_RULES = {
  if: T('Checks the next one: above 0, the Then side counts, otherwise the Else side.'),
  then: T('Starts what counts when the If is above 0.'),
  else: T('Starts what counts when the If is not above 0. Without it: 0.'),
  or: T('Takes the smaller of its two sides, whatever the sign.'),
  and: T('Adds its two sides.'),
  equal_to: T('0 when its two sides are equal, otherwise minus their difference.'),
  greater_than: T('The left side minus the right side.'),
  less_than: T('The right side minus the left side.'),
  not: T('Turns the sign of the next one around.'),
  where: T('Keeps the left side when the right side is not 0, otherwise 0.'),
  open_bracket: T('Starts a group that counts as one.'),
  close_bracket: T('Ends the group.'),
  separation: T('Splits the row: each part is balanced on its own.'),
  positive: T('Makes the next one positive.'),
  negative: T('Makes the next one negative.'),
  increase: T('Doubles the next one.'),
  decrease: T('Halves the next one, toward 0.'),
  ignoring: T('The next one counts as 0.'),
  recognition: T('Repeats the one before it.'),
  unification: T('Makes the next one 1, with its sign.'),
  duration: T('Makes the next one bigger by 1, away from 0.'),
  filling: T('Raises the next one to the next even number, away from 0.'),
};

// Why a row cannot be read. `at` is the index of the rune at fault.
export const FT_ERRORS = {
  noClose: T('This [ has no ].'),
  noOpen: T('This ] has no [.'),
  needAfter: T('{rune} needs something after it.'),
  needBefore: T('{rune} needs something before it.'),
  noThen: T('If needs a Then.'),
  noIf: T('{rune} without an If.'),
  noPrevious: T('Recognition needs a unit before it to repeat.'),
  emptyPart: T('An empty part between Separations.'),
  separationInside: T('Separation cannot be inside [ ].'),
  noStone: T('A row of runes must name a Spell Stone.'),
};
class Unreadable extends Error {
  constructor(code, at, rune = null) {
    super(code);
    this.code = code;
    this.at = at;
    this.rune = rune;
  }
}

// `acts[i]`: the pieces of the row ([from, to] pairs, `to` not included) the Logic or Modifier rune at i works on, for the editor to show.
function evalPart(row, from, to, ann, ether, acts) {
  let p = from;
  let last = null;
  let lastAt = null; // where that unit is
  const peek = () => (p < to ? row[p] : null);
  const startsUnit = (id) => id != null && (runeKind(id) === 'plain' || id === 'open_bracket' || id === 'not' || id === 'if' || (runeKind(id) === 'modifier' && id !== 'separation'));
  const need = (at) => {
    if (!startsUnit(peek())) throw new Unreadable('needAfter', at, row[at]);
  };
  function where() {
    const s = p;
    let a = iff();
    while (peek() === 'where') {
      const i = p++;
      need(i);
      const c = iff();
      acts[i] = [[s, i], [i + 1, p]];
      a = c !== 0 ? a : 0;
      ann[i] = a;
    }
    return a;
  }
  function iff() {
    if (peek() !== 'if') return or();
    const i = p++;
    need(i);
    const c = or();
    acts[i] = [[i + 1, p]];
    if (peek() !== 'then') throw new Unreadable('noThen', i, 'if');
    const j = p++;
    need(j);
    const a = or();
    acts[j] = [[j + 1, p]];
    let b = 0;
    if (peek() === 'else') {
      const k = p++;
      need(k);
      b = or();
      acts[k] = [[k + 1, p]];
      ann[k] = b;
    }
    ann[i] = c;
    ann[j] = a;
    return c > 0 ? a : b;
  }
  function or() {
    const s = p;
    let a = and();
    while (peek() === 'or') {
      const i = p++;
      need(i);
      const b = and();
      acts[i] = [[s, i], [i + 1, p]];
      a = Math.abs(b) < Math.abs(a) ? b : a;
      ann[i] = a;
    }
    return a;
  }
  function and() {
    const s = p;
    let a = cmp();
    for (;;) {
      if (peek() === 'and') {
        const i = p++;
        need(i);
        a += cmp();
        acts[i] = [[s, i], [i + 1, p]];
        ann[i] = a;
      } else if (startsUnit(peek())) a += cmp();
      else break;
    }
    return a;
  }
  function cmp() {
    const s = p;
    let a = unary();
    while (['greater_than', 'less_than', 'equal_to'].includes(peek())) {
      const id = row[p];
      const i = p++;
      need(i);
      const b = unary();
      acts[i] = [[s, i], [i + 1, p]];
      a = id === 'greater_than' ? a - b : id === 'less_than' ? b - a : a === b ? 0 : -Math.abs(a - b);
      ann[i] = a;
    }
    return a;
  }
  function unary() {
    const id = peek();
    const i = p;
    if (id === 'not') {
      p++;
      need(i);
      const v = -unary();
      acts[i] = [[i + 1, p]];
      ann[i] = v;
      return v;
    }
    if (id === 'recognition') {
      p++;
      if (last == null) throw new Unreadable('noPrevious', i, id);
      ann[i] = last;
      acts[i] = [lastAt];
      return last;
    }
    if (runeKind(id) === 'modifier' && id !== 'separation') {
      p++;
      need(i);
      const n = unary();
      acts[i] = [[i + 1, p]];
      const sg = Math.sign(n);
      const m = Math.abs(n);
      const v = { increase: n * 2, decrease: Math.trunc(n / 2), positive: m, negative: -m, ignoring: 0, unification: sg, duration: n === 0 ? 1 : sg * (m + 1), filling: sg * (m % 2 ? m + 1 : m) }[id];
      ann[i] = v;
      last = v;
      lastAt = [i, p];
      return v;
    }
    if (id === 'if') return iff(); // an If right after an operator (e.g. "Not If ... Then ...")
    return prim();
  }
  function prim() {
    const id = peek();
    if (id === 'open_bracket') {
      const i = p++;
      const v = where();
      if (peek() !== 'close_bracket') throw new Unreadable('noClose', i, id);
      const j = p++;
      ann[j] = v;
      acts[i] = acts[j] = [[i + 1, j]];
      last = v;
      lastAt = [i, p];
      return v;
    }
    if (id != null && runeKind(id) === 'plain') {
      let n = 0;
      const s = p;
      while (peek() != null && runeKind(peek()) === 'plain') n += runeValue(row[p++], ether);
      last = n;
      lastAt = [s, p];
      return n;
    }
    if (id === 'close_bracket') throw new Unreadable('noOpen', p, id);
    if (id === 'then' || id === 'else') throw new Unreadable('noIf', p, id);
    throw new Unreadable('needBefore', p, id);
  }
  if (from === to) throw new Unreadable('emptyPart', Math.max(0, from - 1), null);
  const v = where();
  if (p < to) {
    const id = row[p];
    throw new Unreadable(id === 'close_bracket' ? 'noOpen' : id === 'then' || id === 'else' ? 'noIf' : 'needBefore', p, id);
  }
  return v;
}

// One Circle's row -> { ok: true, value, imbalance, ann } or { ok: false, error: { key, params }, at, ann }. `ann[i]` is the number the
// Logic or Modifier rune at i gave (shown under it in the editor), `acts[i]` what it works on. `ether`: the Circle's Ether by sign, or null.
export function circleBalance(row, ether = null) {
  const ann = {};
  const acts = {};
  const unread = (code, at, rune) => ({ ok: false, code, error: { key: FT_ERRORS[code], params: rune ? { rune: { t: nameOf(rune) } } : {} }, at, ann, acts });
  if (!row.length) return { ok: true, empty: true, value: 0, imbalance: 0, ann, acts, parts: 0 };
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < row.length; i++) {
    if (row[i] === 'open_bracket') depth++;
    if (row[i] === 'close_bracket') depth--;
    if (row[i] === 'separation') {
      if (depth > 0) return unread('separationInside', i, null);
      parts.push([start, i]);
      start = i + 1;
    }
  }
  parts.push([start, row.length]);
  parts.slice(1).forEach((part, i) => {
    acts[part[0] - 1] = [parts[i], part];
  });
  try {
    const values = parts.map(([a, b]) => evalPart(row, a, b, ann, ether, acts));
    const imbalance = values.reduce((n, v) => n + Math.abs(v), 0);
    if (!row.some(isStone)) return unread('noStone', null, null);
    return { ok: true, value: values.length === 1 ? values[0] : imbalance, imbalance, ann, acts, parts: values.length };
  } catch (e) {
    if (e instanceof Unreadable) return unread(e.code, e.at, e.rune);
    throw e;
  }
}

// A spell's rows -> { ok, imbalance, circles: [circleBalance], kind } (kind = the backlash damage type). `ok` is false when any row
// cannot be crafted.
export function spellBalance(rows, ether = []) {
  const circles = rows.map((row, i) => circleBalance(row, ether?.[i] ?? null));
  const counts = {};
  let best = null;
  for (const id of rows.flat()) {
    if (!ELEMENT_DAMAGE[id]) continue;
    counts[id] = (counts[id] ?? 0) + 1;
    if (best == null || counts[id] > counts[best]) best = id;
  }
  return {
    ok: circles.every((c) => c.ok),
    imbalance: circles.reduce((n, c) => n + (c.ok ? c.imbalance : 0), 0),
    circles,
    kind: best ? ELEMENT_DAMAGE[best] : 'bludgeoning',
    element: best,
  };
}

// The Imbalance a spell ({ runes, ether }) carries when it is used. Rows that do not read (a spell granted by the GM has none) count 0: only a crafted
// spell, whose rows were checked when it was crafted, has an Imbalance.
export const castImbalance = (spell) => spellBalance(spell?.runes ?? [], spell?.ether).circles.reduce((n, c) => n + (c.ok ? c.imbalance : 0), 0);
