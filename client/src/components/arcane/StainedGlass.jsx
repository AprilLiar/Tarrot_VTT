import { useMemo } from 'react';
import { DAMAGE_ICONS } from './damageIconData.js';

// The rose window of a Manifestation (0.2.65; see the README, "Manifestations"): lead and coloured glass around the icon of its damage
// type, in that type's colour. `seed` (its id) picks the number of panes, the pattern and the gold panes, so each has a window of its own.

const RINGS = [17, 30, 58, 96, 190];
const LIGHT = [72, 42, 26, 16]; // how much of the colour the glass of a ring has, in percent
const NIGHT = '#140d22';
const LEAD = '#08060c';

const at = (r, deg) => {
  const a = (deg * Math.PI) / 180;
  return `${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)}`;
};

function hash(text) {
  let h = 2166136261;
  for (const ch of String(text)) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return h >>> 0;
}

function panes(seed, color) {
  const h = hash(seed);
  const n = [12, 14, 16, 18][h % 4];
  const pattern = (h >>> 3) % 3; // roundels, petals or points
  const gold = 3 + ((h >>> 6) % 3); // every which pane is gold
  const step = 360 / n;
  const glass = (percent, tint = color) => `color-mix(in srgb, ${tint} ${percent}%, ${NIGHT})`;
  const out = [];
  LIGHT.forEach((light, ring) => {
    const shift = ring % 2 ? step / 2 : 0;
    for (let i = 0; i < n; i++) {
      const [a, b] = [i * step + shift, (i + 1) * step + shift];
      const shade = light + (((h >>> (i % 16)) + i * 7 + ring * 5) % 4) * 6;
      out.push({ d: `M${at(RINGS[ring], a)}L${at(RINGS[ring + 1], a)}L${at(RINGS[ring + 1], b)}L${at(RINGS[ring], b)}Z`, fill: glass(shade, ring && (i + ring) % gold === 0 ? '#d9b866' : color) });
    }
  });
  for (let i = 0; i < n / 2; i++) {
    const a = i * step * 2;
    const fill = glass(i % 2 ? 88 : 62, i % gold === 0 ? '#f1d78a' : color);
    if (pattern === 0) out.push({ circle: at(77, a).split(' '), r: 9, fill });
    else if (pattern === 1) out.push({ d: `M${at(30, a)}Q${at(46, a + step)} ${at(62, a)}Q${at(46, a - step)} ${at(30, a)}Z`, fill });
    else out.push({ d: `M${at(30, a - step * 0.7)}L${at(80, a)}L${at(30, a + step * 0.7)}Z`, fill });
  }
  return out;
}

export function StainedGlass({ kind, seed, className = '' }) {
  const icon = DAMAGE_ICONS[kind] ?? DAMAGE_ICONS.fire;
  const list = useMemo(() => panes(seed, icon.color), [seed, icon.color]);
  return (
    <span className={`glass-window ${className}`} data-testid="stained-glass" data-kind={kind} aria-hidden="true">
      <svg viewBox="-110 -45 220 90" preserveAspectRatio="xMidYMid slice">
        <g stroke={LEAD} strokeWidth="1.6" strokeLinejoin="round">
          {list.map((p, i) => (p.circle ? <circle key={i} cx={p.circle[0]} cy={p.circle[1]} r={p.r} fill={p.fill} /> : <path key={i} d={p.d} fill={p.fill} />))}
        </g>
        <circle r="17.5" fill="#0c0812" stroke="#d9b866" strokeWidth="1.4" />
        <path d={icon.d} fill={icon.color} transform="scale(0.045) translate(-256 -256)" />
      </svg>
    </span>
  );
}

// The colour of a damage type as a style, for what stands on a Manifestation's card.
export const glassTint = (kind) => ({ '--glass': (DAMAGE_ICONS[kind] ?? DAMAGE_ICONS.fire).color });
