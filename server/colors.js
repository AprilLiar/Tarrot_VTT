import { randomInt } from 'node:crypto';
import { AppError } from './errors.js';
import { listPcs } from './roster.js';

// Every user's colour (see the README, "Targeting"): the GM ('gm') and each PC's player ('pc:<id>'). It colours their name in the
// chat and their target markers on the map. A user without one gets a random colour, far from the ones already taken; each user can
// change their own in Settings.
export const COLOR_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS user_colors (
     key TEXT PRIMARY KEY,
     color TEXT NOT NULL
   )`,
];

const HEX = /^#[0-9a-f]{6}$/;
export const cleanColor = (c) => (typeof c === 'string' && HEX.test(c.toLowerCase()) ? c.toLowerCase() : null);

function hslHex(h, s, l) {
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
      .toString(16)
      .padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}
const hueOf = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (!d) return 0;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
};
// A bright colour whose hue is as far as can be from those taken (the best of 24 random tries).
function freshColor(taken) {
  const hues = taken.map(hueOf);
  let best = null;
  for (let i = 0; i < 24; i++) {
    const h = randomInt(0, 360);
    const gap = hues.length ? Math.min(...hues.map((x) => Math.min(Math.abs(x - h), 360 - Math.abs(x - h)))) : 360;
    if (!best || gap > best.gap) best = { h, gap };
  }
  return hslHex(best.h, 0.75, 0.6);
}

// -> { [key]: '#rrggbb' } for the GM and every PC (missing ones are made and saved).
export async function listColors(db) {
  const r = await db.execute('SELECT key, color FROM user_colors');
  const out = Object.fromEntries(r.rows.map((row) => [row.key, row.color]));
  const keys = ['gm', ...(await listPcs(db)).map((c) => `pc:${c.id}`)];
  for (const key of keys) {
    if (out[key]) continue;
    out[key] = freshColor(Object.values(out));
    await db.execute({ sql: 'INSERT OR IGNORE INTO user_colors (key, color) VALUES (?, ?)', args: [key, out[key]] });
  }
  return out;
}

export async function setColor(db, key, color) {
  const c = cleanColor(color);
  if (!c) throw new AppError('bad_value', 'Choose a colour.');
  await db.execute({ sql: 'INSERT INTO user_colors (key, color) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET color = excluded.color', args: [key, c] });
}
