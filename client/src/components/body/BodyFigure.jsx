import { useState } from 'react';
import { useT } from '../../i18n.jsx';
import { PARTS, PART_LABELS } from '../../../../shared/body.js';

// The vitruvian figure (see the README, "Body, equipment and armor"), after Leonardo's drawing: one circle and one square in thin ink,
// the figure with its arms level at the shoulders (fingertips at the square's sides, the height equal to the arm span), and the second
// pose (arms raised, legs apart) as fine contours behind. Six clickable parts, a few anatomy lines only, in warm sepia tones.
// Hovered or picked, a part lights up; armored, it is outlined and shaded gold; `tint` (0 to 1) reddens it by how hurt it is.
// The character's left is on the viewer's right, as when facing someone. Left-side shapes are the right side mirrored.
// `states`: { [part]: { armored?: bool, tint?: number, dim?: bool } }.

const MIRROR = 'translate(200 0) scale(-1 1)';
const INK = '#e8dcc0';

// The character's right side (viewer's left) and the middle. `lines`: the few anatomy strokes drawn over a part.
const FIGURES = {
  male: {
    head: {
      shape: 'M100 22 C109.5 22 114 29.5 114 38.5 C114 46 111 52 106 55 L94 55 C89 52 86 46 86 38.5 C86 29.5 90.5 22 100 22 Z',
      lines: 'M86.5 37 C83.5 43 84 50 88 54.5 M113.5 37 C116.5 43 116 50 112 54.5 M88 28 C93 23 107 23 112 28',
    },
    chest: {
      shape:
        'M94 54 C94 57 93 59 91 60 C85 61 79 62 74 64 C71 66 70 70 71 74 L73 82 C76 90 81 97 82 106 C82 114 81 121 83 128 L117 128 C119 121 118 114 118 106 C119 97 124 90 127 82 L129 74 C130 70 129 66 126 64 C121 62 115 61 109 60 C107 59 106 57 106 54 Z',
      lines: 'M88 63 C93 65 97 65 100 63 M112 63 C107 65 103 65 100 63 M84 73 C90 79 96 79 100 76 M116 73 C110 79 104 79 100 76 M100 79 L100 98',
    },
    right_hand: {
      shape: 'M74 64 C64 62 54 61.5 44 62 C36 62.5 28 63 21 63.5 C16 63.8 12 64.5 11 66 C10.5 67.5 12 68.5 15 68.8 L20 69 C27 69.5 35 70 44 71 C54 72.5 63 75 73 82 C71 77 71 70 74 64 Z',
      lines: 'M44 62.5 C45 65 45 68 44 70.5',
    },
    right_leg: {
      shape:
        'M83 128 L99 128 C99 140 98 152 96.5 162 C95 172 95.5 184 96 193 C96.5 197 97.5 199.5 98 201.5 C98.5 203 97 203.5 95 203.5 L84 203.5 C82 203.5 81.5 202 83 200.5 C85 198.5 86 196 86 193 C86 184 85 172 85 162 C84.5 152 82.5 140 83 128 Z',
      lines: 'M87 158 C89.5 161 92.5 161 95 158',
    },
  },
  female: {
    head: {
      shape: 'M100 23 C109 23 113 30 113 39 C113 46 110.5 51.5 106 54.5 L94 54.5 C89.5 51.5 87 46 87 39 C87 30 91 23 100 23 Z',
      lines: 'M87.5 34 C83 42 82.5 52 85 61 M112.5 34 C117 42 117.5 52 115 61 M89 28 C94 23.5 106 23.5 111 28',
    },
    chest: {
      shape:
        'M95 54 C95 57 94 59 92 60.5 C87 61.5 82 62.5 78 64.5 C75 66.5 74 70.5 75 74.5 L77 82 C80 89 86 95 87 102 C87 110 82 119 80 128 L120 128 C118 119 113 110 113 102 C114 95 120 89 123 82 L125 74.5 C126 70.5 125 66.5 122 64.5 C118 62.5 113 61.5 108 60.5 C106 59 105 57 105 54 Z',
      lines: 'M89 63.5 C93.5 65.5 97 65.5 100 63.5 M111 63.5 C106.5 65.5 103 65.5 100 63.5 M85 76 C88 83 95 84 98 79 M115 76 C112 83 105 84 102 79',
    },
    right_hand: {
      shape: 'M78 64.5 C68 62.5 57 62 46 62.5 C38 63 30 63.5 23 64 C18 64.3 14 65 13 66.5 C12.5 68 14 69 17 69.2 L22 69.4 C29 69.8 37 70.2 46 71 C56 72.4 66 75 77 82 C75 77 75 70.5 78 64.5 Z',
      lines: 'M46 63 C47 65.3 47 68.3 46 70.6',
    },
    right_leg: {
      shape:
        'M80 128 L99 128 C98.5 141 97.5 152 96 162 C95 172 95.5 184 95.5 193 C96 197 97 199.5 97.5 201.5 C98 203 96.5 203.5 94.5 203.5 L84 203.5 C82 203.5 81.5 202 83 200.5 C84.5 198.5 85.5 196 85.5 193 C85.5 184 84.5 172 84 162 C83 151 80 140 80 128 Z',
      lines: 'M86.5 158 C89 161 92 161 94.5 158',
    },
  },
};

// The second pose, as fine contours: arms raised to the circle, legs apart with the feet on it.
const GHOST =
  'M74 66 C60 56 44 45 25 33 M73 80 C60 69 45 56 29 41 M25 33 C21 35 25 42 29 41 ' +
  'M126 66 C140 56 156 45 175 33 M127 80 C140 69 155 56 171 41 M175 33 C179 35 175 42 171 41 ' +
  'M84 130 C78 152 70 176 62 199 M98 134 C92 157 84 181 76 202 M62 199 C63 203 72 205 76 202 ' +
  'M116 130 C122 152 130 176 138 199 M102 134 C108 157 116 181 124 202 M138 199 C137 203 128 205 124 202';

export function BodyFigure({ figure = 'male', states = {}, selected = null, onPart, size = 'h-56', testId = 'body-figure' }) {
  const t = useT();
  const [hover, setHover] = useState(null);
  const f = FIGURES[figure] ?? FIGURES.male;
  // Each part: its shape and lines, and whether it is drawn mirrored (the character's left side).
  const parts = {
    head: [f.head, null],
    chest: [f.chest, null],
    right_hand: [f.right_hand, null],
    left_hand: [f.right_hand, MIRROR],
    right_leg: [f.right_leg, null],
    left_leg: [f.right_leg, MIRROR],
  };
  return (
    <svg viewBox="0 0 200 220" className={`${size} w-auto select-none`} data-testid={testId} data-figure={figure} role="group" aria-label={t('Body')}>
      {/* Leonardo's circle (centred on the navel) and square (the height equals the arm span), in thin ink. */}
      <g fill="none" stroke={INK} pointerEvents="none">
        <rect x="10" y="22" width="180" height="182" strokeOpacity="0.3" strokeWidth="0.8" />
        <circle cx="100" cy="112" r="94" strokeOpacity="0.3" strokeWidth="0.8" />
        <path d={GHOST} strokeOpacity="0.2" strokeWidth="0.7" strokeLinecap="round" />
      </g>
      {PARTS.map((part) => {
        const [shape, transform] = parts[part];
        const st = states[part] ?? {};
        const lit = hover === part || selected === part;
        const tint = Math.max(0, Math.min(1, st.tint ?? 0));
        const fill = lit ? 'rgba(167,139,250,0.45)' : tint > 0 ? `rgba(220,60,50,${0.15 + tint * 0.6})` : st.armored ? 'rgba(251,191,36,0.22)' : 'rgba(232,220,192,0.05)';
        const stroke = st.armored ? '#fbbf24' : INK;
        return (
          <g
            key={part}
            transform={transform ?? undefined}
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
            {/* A wider invisible outline, so the thin limbs are easy to tap. */}
            <path d={shape.shape} fill="transparent" stroke="transparent" strokeWidth="8" strokeLinejoin="round" pointerEvents="all" />
            <path d={shape.shape} fill={fill} stroke={stroke} strokeOpacity={lit ? 1 : 0.85} strokeWidth={lit ? 1.6 : 1} strokeLinejoin="round" style={{ transition: 'fill 120ms' }} />
            <path d={shape.lines} fill="none" stroke={stroke} strokeOpacity="0.4" strokeWidth="0.55" strokeLinecap="round" pointerEvents="none" />
          </g>
        );
      })}
    </svg>
  );
}
