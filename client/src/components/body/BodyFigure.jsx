import { useState } from 'react';
import { useT } from '../../i18n.jsx';
import { PARTS, PART_LABELS } from '../../../../shared/body.js';

// The body figure (see the README, "Body, equipment and armor"): one figure for every character, in a bold flat style: a standing man
// with his arms hanging at his sides, a thick dark outline drawn in straight angular strokes, flat colors (skin, a grey tunic with a
// belt, dark trousers with grey knee patches, brown boots). Six clickable parts; each keeps its own colors, and its state is laid over
// it: hovered or picked lights it violet, armored shades and outlines it gold, `tint` (0 to 1) reddens it by how hurt it is, `dim`
// fades it. The character's left is on the viewer's right, as when facing someone; left-side shapes are the right side mirrored.
// `states`: { [part]: { armored?: bool, tint?: number, dim?: bool } }.

const MIRROR = 'translate(200 0) scale(-1 1)';
const LINE = '#231b17';
const SKIN = '#f2c992';
const TUNIC = '#8f8274';
const TUNIC_LIGHT = '#b7a68e';
const TROUSERS = '#2e2420';
const PANEL = '#574539';
const PATCH = '#8f8274';
const LEATHER = '#7a5646';

// Each part: `shapes` are filled and outlined (their union is the part, used for the state overlay and the tap area); `details` are
// drawn on top (seams, face, buckle) and take no taps. Arms and legs are the character's right side (the viewer's left).
const PART_ART = {
  head: {
    shapes: [
      { d: 'M92 40 L92 53 L100 60 L108 53 L108 40 Z', fill: SKIN },
      { d: 'M86 21 L80 22 L82 31 L87 35 Z', fill: SKIN },
      { d: 'M114 21 L120 22 L118 31 L113 35 Z', fill: SKIN },
      { d: 'M100 7 L90 9 L85 16 L84 26 L86 37 L94 46 L100 50 L106 46 L114 37 L116 26 L115 16 L110 9 Z', fill: SKIN },
    ],
    details: [
      { d: 'M88 23 L97 25.5 L95.5 27.5 Z M112 23 L103 25.5 L104.5 27.5 Z', fill: LINE },
      { d: 'M99 26 L101 26 L100.6 35 L99.4 35 Z', fill: LINE },
      { d: 'M95 43 L100 47 L105 43', stroke: LINE, width: 1.4 },
    ],
  },
  chest: {
    shapes: [
      // The tunic skirt (under the belt), then the body of the tunic, then the belt.
      { d: 'M74 113 L126 113 L137 150 L103 158 L100 154 L97 158 L63 150 Z', fill: TUNIC },
      { d: 'M92 51 L77 56 L66 60 L63 70 L68 79 L72 92 L74 104 L126 104 L128 92 L132 79 L137 70 L134 60 L123 56 L108 51 L100 61 Z', fill: TUNIC },
      { d: 'M72 103 L128 103 L129 115 L71 115 Z', fill: LEATHER },
    ],
    details: [
      { d: 'M92 51 L100 66 L108 51 L100 61 Z', fill: SKIN, stroke: LINE, width: 1.6 },
      { d: 'M73 70 L80 98 L82 72 Z M127 70 L120 98 L118 72 Z', fill: LINE, opacity: 0.55 },
      { d: 'M66 146 L77 120 L96 154 Z M134 146 L123 120 L104 154 Z', fill: TUNIC_LIGHT, opacity: 0.55 },
      { d: 'M100 116 L100 154', stroke: LINE, width: 1.2 },
      { d: 'M93 104 L107 104 L107 114 L93 114 Z', fill: SKIN, stroke: LINE, width: 1.6 },
      { d: 'M96.5 106.5 L103.5 106.5 L103.5 111.5 L96.5 111.5 Z', fill: LINE },
    ],
  },
  right_hand: {
    shapes: [
      // The arm, the clawed hand, then the short sleeve over the shoulder.
      { d: 'M50 90 L61 94 L58 108 L59 119 L53 131 L50 143 L51 157 L41 159 L39 147 L38 131 L41 116 L45 102 Z', fill: SKIN },
      { d: 'M40 156 L51 155 L57 165 L59 176 L55.5 177 L53 169.5 L51 170.5 L52 182 L47.5 183 L45.5 172.5 L43 173.5 L43 184 L38.5 182 L37.5 172 L34.5 177 L32 173 L35 162 Z', fill: SKIN },
      { d: 'M66 59 L60 64 L55 75 L47 91 L62 96 L66 84 L69 71 Z', fill: TUNIC },
    ],
    details: [
      { d: 'M47 91 L62 96', stroke: LINE, width: 1.8 },
      { d: 'M44 118 L50 121', stroke: LINE, width: 1 },
    ],
  },
  right_leg: {
    shapes: [
      // The trouser leg (its top hides under the tunic skirt), then the boot.
      { d: 'M74 132 L99 134 L98 160 L92 186 L90 202 L93 216 L92 252 L76 253 L74 230 L70 206 L74 188 L72 162 Z', fill: TROUSERS },
      { d: 'M74 249 L93 248 L92 266 L96 279 L99 291 L65 291 L67 283 L74 276 Z', fill: LEATHER },
    ],
    details: [
      { d: 'M79 160 L91 162 L84 196 Z', fill: PANEL },
      { d: 'M72 205 L91 200 L84 224 Z', fill: PATCH, stroke: LINE, width: 1.4 },
      { d: 'M74 254 L92 253', stroke: LINE, width: 1.4 },
      { d: 'M74 276 L83 282 L82 291', stroke: LINE, width: 1.2, fill: 'none' },
    ],
  },
};
PART_ART.left_hand = PART_ART.right_hand;
PART_ART.left_leg = PART_ART.right_leg;
const MIRRORED = { left_hand: true, left_leg: true };
// Drawn back to front: the legs under the tunic skirt, the head over the collar, the sleeves over the shoulders.
const DRAW_ORDER = ['left_leg', 'right_leg', 'chest', 'head', 'left_hand', 'right_hand'];

export function BodyFigure({ states = {}, selected = null, onPart, size = 'h-64', testId = 'body-figure' }) {
  const t = useT();
  const [hover, setHover] = useState(null);
  return (
    <svg viewBox="22 2 156 294" className={`${size} w-auto select-none`} data-testid={testId} role="group" aria-label={t('Body')}>
      {DRAW_ORDER.filter((p) => PARTS.includes(p)).map((part) => {
        const art = PART_ART[part];
        const whole = art.shapes.map((s) => s.d).join(' ');
        const st = states[part] ?? {};
        const lit = hover === part || selected === part;
        const tint = Math.max(0, Math.min(1, st.tint ?? 0));
        const overlay = lit ? 'rgba(139,92,246,0.5)' : tint > 0 ? `rgba(220,38,38,${0.2 + tint * 0.5})` : st.armored ? 'rgba(251,191,36,0.35)' : null;
        return (
          <g
            key={part}
            transform={MIRRORED[part] ? MIRROR : undefined}
            className={onPart ? 'cursor-pointer' : undefined}
            opacity={st.dim ? 0.35 : 1}
            onPointerEnter={() => setHover(part)}
            onPointerLeave={() => setHover((h) => (h === part ? null : h))}
            onClick={onPart ? () => onPart(part) : undefined}
            data-testid="body-part"
            data-part={part}
            data-armored={st.armored ? 'true' : 'false'}
            data-selected={selected === part ? 'true' : 'false'}
            role={onPart ? 'button' : undefined}
            aria-label={t(PART_LABELS[part])}
          >
            <title>{t(PART_LABELS[part])}</title>
            {/* A wider invisible edge, so the thin limbs are easy to tap. */}
            <path d={whole} fill="transparent" stroke="transparent" strokeWidth="8" strokeLinejoin="round" pointerEvents="all" />
            {art.shapes.map((s, i) => (
              <path key={i} d={s.d} fill={s.fill} stroke={LINE} strokeWidth="3" strokeLinejoin="miter" strokeMiterlimit="3" />
            ))}
            <g pointerEvents="none">
              {art.details.map((s, i) => (
                <path key={i} d={s.d} fill={s.fill ?? 'none'} stroke={s.stroke ?? 'none'} strokeWidth={s.width ?? 0} opacity={s.opacity ?? 1} strokeLinejoin="miter" />
              ))}
              {overlay && <path d={whole} fill={overlay} style={{ transition: 'fill 120ms' }} />}
              {st.armored && <path d={whole} fill="none" stroke="#fbbf24" strokeWidth="1.6" strokeLinejoin="round" />}
            </g>
          </g>
        );
      })}
    </svg>
  );
}
