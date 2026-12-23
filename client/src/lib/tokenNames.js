// How wide the name under a token may be (see the README, "Token names"): only where it would run into the name of a token
// beside it a name is written smaller, on up to two lines, and cut if it still does not fit. Everything is in squares.
export const NAME_FONT = 0.32; // the height of the text
export const TIGHT_FONT = 0.22; // of a name that has to share its space
const PAD = 0.12; // the label's own padding and a hair of space between two labels
const LINE = NAME_FONT * 1.5; // labels closer than this in height are on one line
const MIN = 0.8; // never narrower than this, also for tokens on top of each other

// About how wide a name is written: a letter, a claw glyph of the Human script (the GM's screen adds the real name after it).
export function nameWidth(tk, gm) {
  const n = [...(tk.name ?? '')].length;
  const human = tk.script === 'human';
  const em = n * (human ? 1.3 : 0.6) + (gm && tk.script && tk.script !== 'regular' ? n * 0.6 + 1 : 0) + (tk.tarot ? 1.2 : 0);
  return em * NAME_FONT + PAD;
}

// -> Map(token id -> the most squares its name may take), only for the names that do not fit on one line. Two names share the space between their
// tokens' middles: half each, or more for the long one when the other needs less than its half.
export function nameLimits(tokens, gm = false) {
  const labels = tokens.map((tk) => ({ id: tk.id, x: tk.col + tk.size / 2, y: tk.row + tk.size, half: nameWidth(tk, gm) / 2 }));
  const out = new Map();
  for (const a of labels) {
    let half = Infinity;
    for (const b of labels) {
      if (a === b || Math.abs(a.y - b.y) >= LINE) continue;
      const dx = Math.abs(a.x - b.x);
      if (a.half + b.half > dx) half = Math.min(half, Math.max(dx / 2, dx - b.half));
    }
    if (half < a.half) out.set(a.id, Math.max(MIN, half * 2 - PAD / 2));
  }
  return out;
}
