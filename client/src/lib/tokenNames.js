// How a name under a token is written (see the README, "Token names"): only where it would run into the name of a token beside it, it goes
// on up to two lines, in the largest letters with which it still fits whole. It is cut only when it does not fit in the smallest ones.
// Everything is in squares, widths of texts in em.
export const NAME_FONT = 0.32; // the height of the text
export const TIGHT_FONT = 0.22; // the largest of a name that has to share its space
export const MIN_FONT = 0.15; // and the smallest
export const TIGHT_PAD = 0.25; // em on each side of such a name
const PAD = 0.12; // the label's own padding and a hair of space between two labels
const LINE = NAME_FONT * 1.5; // labels closer than this in height are on one line
const MIN = 0.8; // never narrower than this, also for tokens on top of each other

// How wide a text is in the app's own font. Without a page to measure on (the tests) a letter counts as 0.6 em.
const known = new Map();
let pen = null;
function em(text) {
  if (typeof document === 'undefined') return [...text].length * 0.6;
  if (!known.has(text)) {
    if (!pen) {
      pen = document.createElement('canvas').getContext('2d');
      pen.font = `100px ${getComputedStyle(document.body).fontFamily}`;
    }
    if (known.size > 2000) known.clear();
    known.set(text, pen.measureText(text).width / 100);
  }
  return known.get(text);
}

const scripted = (tk) => !!tk.script && tk.script !== 'regular';
const star = (tk) => (tk.tarot ? 1.2 : 0);
// On one line: the letters, or the glyphs of a script (the GM's screen adds the real name after them).
function lineWidth(tk, gm) {
  const name = tk.name ?? '';
  if (!scripted(tk)) return em(name);
  return [...name].length * (tk.script === 'human' ? 1.3 : 0.62) + (gm ? em(name) + 1 : 0);
}
export const nameWidth = (tk, gm) => (lineWidth(tk, gm) + star(tk)) * NAME_FONT + PAD;

// The narrowest it can be on at most two lines without breaking a word. Glyphs of a script break anywhere; the GM's screen is measured by the
// real name, as it shows the glyphs on one row above it (index.css).
function twoLineWidth(tk, gm) {
  if (scripted(tk) && !gm) return (lineWidth(tk, gm) / 2) * 1.1;
  const words = (scripted(tk) ? `(${tk.name ?? ''})` : (tk.name ?? '')).split(/\s+/).filter(Boolean);
  let best = em(words.join(' '));
  for (let i = 1; i < words.length; i++) best = Math.min(best, Math.max(em(words.slice(0, i).join(' ')), em(words.slice(i).join(' '))));
  return best;
}

// -> Map(token id -> { width: the most squares its name may take, font: the height of its text }), only for the names that do not fit on one
// line. Two names share the space between their tokens' middles: half each, or more for the long one when the other needs less than its half.
export function nameLimits(tokens, gm = false) {
  const labels = tokens.map((tk) => ({ tk, x: tk.col + tk.size / 2, y: tk.row + tk.size, half: nameWidth(tk, gm) / 2 }));
  const out = new Map();
  for (const a of labels) {
    let half = Infinity;
    for (const b of labels) {
      if (a === b || Math.abs(a.y - b.y) >= LINE) continue;
      const dx = Math.abs(a.x - b.x);
      if (a.half + b.half > dx) half = Math.min(half, Math.max(dx / 2, dx - b.half));
    }
    if (half >= a.half) continue;
    const width = Math.max(MIN, half * 2 - PAD / 2);
    // 2% less, so that rounding never breaks a line that just fits.
    const font = (width / (twoLineWidth(a.tk, gm) + star(a.tk) + 2 * TIGHT_PAD)) * 0.98;
    out.set(a.tk.id, { width, font: Math.min(TIGHT_FONT, Math.max(MIN_FONT, font)) });
  }
  return out;
}
