// Race scripts (see the README, "Race scripts"): a character's name can be shown in the script of a race instead of plainly, to keep it
// hidden until the players learn it. Each Russian letter has its own glyph; nothing is translated, the letters are only swapped.
// Any other character (a Latin letter, a digit) gets a made-up glyph of its own (the same one every time).
//
// Human script: written by scratching paper with an iron claw worn on the thumb (no ink: the metal marks the paper), so every glyph is
// straight strokes only, crossing and bent at sharp angles, never a curve. A glyph is a list of strokes; a stroke is a list of points on
// a 10 x 16 grid (x right, y down; 16 is the line the letters stand on).

import { T } from './localization.js';

export const SCRIPTS = ['regular', 'human', 'elven', 'dwarven'];
export const SCRIPT_LABELS = { regular: T('Regular'), human: T('Human'), elven: T('Elven'), dwarven: T('Dwarven') };
export const normalizeScript = (v) => (SCRIPTS.includes(v) ? v : 'regular');

// The letters the user approved (generated once with the rules below, then frozen; never regenerate them).
export const HUMAN_GLYPHS = {
  а: [[[1, 9], [10, 12]], [[5, 14], [6, 0]], [[2, 4], [10, 7]]],
  б: [[[3, 0], [4, 14]], [[10, 15], [0, 10], [7, 1]], [[0, 7], [9, 11]]],
  в: [[[10, 6], [2, 3]], [[5, 10], [9, 2]], [[9, 16], [5, 0]]],
  г: [[[6, 12], [0, 4]], [[1, 10], [5, 4], [10, 10]], [[2, 15], [10, 2]]],
  д: [[[9, 0], [0, 16]], [[9, 14], [1, 8]], [[3, 16], [7, 10]]],
  е: [[[9, 15], [2, 3]], [[3, 13], [4, 1]], [[8, 3], [2, 6]]],
  ё: [[[4, 0], [2, 15]], [[10, 11], [7, 6], [6, 16]], [[10, 16], [2, 3]]],
  ж: [[[1, 15], [8, 0]], [[0, 6], [9, 4]], [[2, 9], [10, 15]]],
  з: [[[3, 15], [9, 2]], [[5, 2], [1, 13], [7, 13]], [[0, 2], [8, 8]]],
  и: [[[9, 0], [0, 15], [5, 16]], [[1, 5], [9, 14]], [[1, 0], [8, 6]]],
  й: [[[6, 8], [0, 3]], [[3, 13], [3, 0]], [[9, 13], [1, 8]]],
  к: [[[7, 6], [3, 15]], [[1, 2], [6, 16]], [[0, 11], [7, 12]]],
  л: [[[7, 14], [0, 2]], [[10, 8], [4, 12]], [[2, 0], [0, 12]]],
  м: [[[0, 3], [9, 15]], [[5, 16], [9, 8]], [[1, 12], [7, 0]]],
  н: [[[9, 13], [0, 12]], [[3, 14], [2, 3]], [[6, 1], [7, 15]]],
  о: [[[0, 0], [8, 12]], [[6, 2], [2, 10]], [[5, 11], [7, 6]]],
  п: [[[3, 8], [3, 16]], [[0, 9], [9, 11]], [[7, 14], [8, 4]]],
  р: [[[10, 0], [3, 9]], [[5, 3], [6, 16]], [[2, 5], [9, 7]]],
  с: [[[10, 15], [3, 0]], [[1, 14], [9, 4]], [[8, 0], [0, 6]]],
  т: [[[7, 12], [0, 16]], [[2, 0], [5, 16]], [[1, 6], [7, 4], [9, 8]]],
  у: [[[9, 13], [1, 7], [6, 1]], [[0, 13], [9, 11]], [[3, 1], [3, 15]]],
  ф: [[[8, 16], [8, 2]], [[10, 7], [4, 5]], [[1, 15], [10, 12]]],
  х: [[[10, 16], [0, 16], [7, 5]], [[8, 10], [3, 7]], [[5, 1], [6, 13]]],
  ц: [[[9, 7], [3, 14]], [[8, 15], [3, 2]], [[0, 11], [10, 13]]],
  ч: [[[0, 16], [9, 1]], [[2, 3], [5, 12]], [[10, 5], [4, 1]]],
  ш: [[[10, 16], [2, 5]], [[9, 2], [1, 14]], [[4, 13], [1, 8]]],
  щ: [[[1, 14], [10, 2]], [[9, 7], [4, 3]], [[0, 11], [6, 10]]],
  ъ: [[[5, 0], [4, 16]], [[10, 4], [3, 1]], [[2, 4], [10, 0]]],
  ы: [[[10, 11], [2, 2]], [[5, 0], [6, 15]], [[10, 0], [4, 8]]],
  ь: [[[2, 5], [10, 3]], [[10, 9], [3, 14]], [[10, 14], [1, 10]], [[5, 1], [10, 5]]],
  э: [[[9, 16], [2, 12]], [[8, 3], [2, 16]], [[1, 1], [8, 9]]],
  ю: [[[1, 8], [8, 14]], [[1, 12], [9, 2]], [[4, 0], [7, 9]]],
  я: [[[2, 8], [9, 2]], [[1, 15], [9, 12]], [[6, 0], [7, 15]]],
};

// ---- Made-up glyphs for anything that is not a Russian letter ---------------------------------------------------------------
// The same rules the Human letters were made with: 3 or 4 straight strokes (some bent at 35 to 100 degrees), 2 to 4 clear crossings
// (at 35 degrees or more, away from every line end), strokes that do not cross keep 2.5 apart, every stroke crosses another. Seeded by
// the character, so it is the same glyph every time.
function seeded(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const turn = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
const crosses = ([a, b], [c, d]) => turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0;
function ptSeg(p, [a, b]) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
const segGap = (s, t) => Math.min(ptSeg(s[0], t), ptSeg(s[1], t), ptSeg(t[0], s), ptSeg(t[1], s));
function crossAngle(s, t) {
  const u = [s[1][0] - s[0][0], s[1][1] - s[0][1]];
  const v = [t[1][0] - t[0][0], t[1][1] - t[0][1]];
  return (Math.acos(Math.min(1, Math.abs(u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v)))) * 180) / Math.PI;
}
function sharpBend(p, q, r) {
  const v1 = [p[0] - q[0], p[1] - q[1]];
  const v2 = [r[0] - q[0], r[1] - q[1]];
  const c = (v1[0] * v2[0] + v1[1] * v2[1]) / (Math.hypot(...v1) * Math.hypot(...v2));
  return c > -0.17 && c < 0.82;
}
export function madeUpGlyph(seed) {
  const rnd = seeded(seed * 7919 + 17);
  const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  for (let tries = 0; tries < 20000; tries++) {
    const st = [];
    for (let i = ri(3, 4); i > 0; i--) {
      const pts = [[ri(0, 10), ri(0, 16)], [ri(0, 10), ri(0, 16)]];
      if (rnd() < 0.4) pts.push([ri(0, 10), ri(0, 16)]);
      st.push(pts);
    }
    const segs = st.flatMap((x) => x.slice(1).map((p, i) => [x[i], p]));
    const owner = st.flatMap((x, k) => x.slice(1).map(() => k));
    if (segs.some(([a, b]) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 4)) continue;
    if (st.some((x) => x.length === 3 && !sharpBend(...x))) continue;
    let n = 0;
    let bad = false;
    const touched = new Set();
    for (let i = 0; i < segs.length && !bad; i++) {
      for (let j = i + 1; j < segs.length && !bad; j++) {
        if (owner[i] === owner[j]) continue;
        if (crosses(segs[i], segs[j])) {
          n++;
          touched.add(owner[i]).add(owner[j]);
          if (crossAngle(segs[i], segs[j]) < 35) bad = true;
          for (const p of segs[i]) if (ptSeg(p, segs[j]) < 1.5) bad = true;
          for (const p of segs[j]) if (ptSeg(p, segs[i]) < 1.5) bad = true;
        } else if (segGap(segs[i], segs[j]) < 2.5) bad = true;
      }
    }
    if (bad || n < 2 || n > 4 || touched.size < st.length) continue;
    const xs = st.flat().map((p) => p[0]);
    const ys = st.flat().map((p) => p[1]);
    if (Math.max(...xs) - Math.min(...xs) < 7 || Math.max(...ys) - Math.min(...ys) < 12) continue;
    return st;
  }
  return HUMAN_GLYPHS.х;
}
const madeUp = new Map();

// The Human glyph of one character: a Russian letter's own, a made-up one for anything else, null for a space.
export function humanGlyph(ch) {
  const c = ch.toLowerCase();
  if (HUMAN_GLYPHS[c]) return HUMAN_GLYPHS[c];
  if (/\s/.test(c)) return null;
  if (!madeUp.has(c)) madeUp.set(c, madeUpGlyph(c.codePointAt(0)));
  return madeUp.get(c);
}

// ---- Placeholders: Elven and Dwarven are not designed yet; their letters are odd symbols, only to see the switch work ---------------
const RU = 'абвгдеёжзийклмнопрстуфхцчшщъыьэюя';
const ELVEN = '~^`|/\\<>{}[]()*#@%&+=?!;:_$\'"~^`|/';
const DWARVEN = '#%&@$*+=<>|/\\[]{}^~?!:;_#%&@$*+=<>|';
export function placeholderText(script, name) {
  const set = script === 'elven' ? ELVEN : DWARVEN;
  return [...name]
    .map((ch) => {
      if (/\s/.test(ch)) return ch;
      const i = RU.indexOf(ch.toLowerCase());
      return set[(i >= 0 ? i : ch.codePointAt(0)) % set.length];
    })
    .join('');
}
