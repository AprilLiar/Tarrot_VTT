// Stone Balancing (see the README, "Stone Balancing (Ether)"): every Circle of a spell has a pool of 100% Ether, spread over its stones
// in whole percents (`stone.ether`, kept by normalizeScheme). A Circle must hold exactly 100% to be crafted. In that Circle's Fine Tuning
// row the rune of a stone moves 1 away from zero for every full 20% on the stones of its sign (shared/fineTuning.js); Libra stays 0.
import { circleOf, circlesOf, normalizeRows } from './spells.js';
import { spellBalance } from './fineTuning.js';

export const ETHER_FULL = 100;
export const ETHER_RATE = 20; // percent poured in a second while a stone is held

const inCircle = (scheme, circle) => (scheme?.stones ?? []).filter((s) => circleOf(s) === circle);

// What is still in the orb of a Circle.
export const etherLeft = (scheme, circle) => ETHER_FULL - inCircle(scheme, circle).reduce((n, s) => n + (s.ether ?? 0), 0);
export const hasEther = (scheme) => (scheme?.stones ?? []).some((s) => s.ether > 0);

// The Ether of each Circle by sign, twins added together: [{ aries: 40, leo: 60 }, ...].
export function etherRows(scheme) {
  return Array.from({ length: circlesOf(scheme) }, (_, i) => {
    const row = {};
    for (const s of inCircle(scheme, i + 1)) if (s.ether > 0) row[s.sign] = (row[s.sign] ?? 0) + s.ether;
    return row;
  });
}

// The first Circle (of the first `circles`) whose orb is not empty: { circle, left }, or null when all are balanced.
export function etherMissing(scheme, circles = circlesOf(scheme)) {
  for (let circle = 1; circle <= circles; circle++) {
    const left = etherLeft(scheme, circle);
    if (left > 0) return { circle, left };
  }
  return null;
}

export const withoutEther = (scheme) => ({ ...scheme, stones: scheme.stones.map(({ ether: _, ...s }) => s) });

// `to` with the Ether its stones have in `from` (stones are matched by id).
export function keepEther(from, to) {
  const had = new Map((from?.stones ?? []).map((s) => [s.id, s.ether ?? 0]));
  return { ...to, stones: withoutEther(to).stones.map((s) => (had.get(s.id) ? { ...s, ether: had.get(s.id) } : s)) };
}

// The Ether of a draft or a spell for its balance. `etherKept`: what the server says when Stone Balancing is locked and the scheme comes
// without its Ether (it still counts).
export const draftEther = (draft) => draft.etherKept ?? etherRows(draft.scheme);

// A crafted spell follows the draft it came from, for the Circles the spell has: its rows of runes as long as they read and name a Spell
// Stone, its Ether as long as every one of those Circles is balanced. A draft edited into less leaves the spell as it was. Changes `spell`.
export function followDraft(spell, draft) {
  const rows = normalizeRows(draft.runes, spell.circles);
  if (spellBalance(rows).ok) spell.runes = rows;
  if (draft.scheme.circles >= spell.circles && !etherMissing(draft.scheme, spell.circles)) {
    spell.ether = etherRows(draft.scheme).slice(0, spell.circles);
    if (spell.scheme) spell.scheme = keepEther(draft.scheme, spell.scheme);
  }
}
