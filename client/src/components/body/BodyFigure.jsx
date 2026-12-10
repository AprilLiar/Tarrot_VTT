import { useId, useState } from 'react';
import { useT } from '../../i18n.jsx';
import { PARTS, PART_LABELS } from '../../../../shared/body.js';
import puppet from '../../assets/body-puppet.webp';

// The body figure (see the README, "Body, equipment and armor"): the user's puppet picture (a standing man in a bold flat style), with
// its six parts traced over it as regions. A region takes taps and hovers; its state is laid over the part, cut to the picture's own
// shape so only the drawing is tinted: hovered or picked lights it violet, armored shades it gold, `tint` (0 to 1) reddens it by how
// hurt it is, `dim` fades it. The character's left is on the viewer's right, as when facing someone.
// `states`: { [part]: { armored?: bool, tint?: number, dim?: bool, gear?: { held: bool, names: [string] } } }. `gear` on a hand draws a
// small badge by its palm: a blade when it holds something, a ring when something is only worn there (gloves, a ring).

// Where the picture sits, in the coordinates of the original 1024 x 1536 drawing (it was cropped to the figure).
const PIC = { x: 160, y: 30, w: 706, h: 1476 };
// The regions, traced on the original drawing; the left side is the right side mirrored about x = 515.
const REGIONS = {
  head: [[405, 20], [625, 20], [625, 250], [585, 262], [515, 335], [445, 262], [405, 250]],
  chest: [[405, 250], [445, 262], [515, 335], [585, 262], [625, 250], [662, 290], [648, 505], [612, 600], [678, 748], [540, 805], [490, 805], [352, 748], [418, 600], [382, 505], [368, 290]],
  right_hand: [[140, 250], [405, 250], [368, 290], [382, 505], [340, 600], [335, 748], [320, 990], [140, 990]],
  right_leg: [[200, 990], [320, 990], [335, 748], [352, 748], [490, 805], [515, 805], [515, 1536], [200, 1536]],
};
const mirror = (pts) => pts.map(([x, y]) => [1030 - x, y]);
REGIONS.left_hand = mirror(REGIONS.right_hand);
REGIONS.left_leg = mirror(REGIONS.right_leg);
const pointsOf = (pts) => pts.map(([x, y]) => `${x},${y}`).join(' ');
// Where a part's label sits (and where a line to the part ends): about the middle of the part as drawn.
const ANCHORS = { head: [515, 150], chest: [515, 520], right_hand: [250, 700], left_hand: [780, 700], right_leg: [390, 1180], left_leg: [640, 1180] };
export const partAnchor = (part) => ANCHORS[part];
// Where the mark of what a hand holds sits: by the palm.
const PALMS = { right_hand: [205, 935], left_hand: [825, 935] };

// `labels`: { [part]: text } drawn on the part (a damage number); `onHover(part | null)` follows the pointer.
export function BodyFigure({ states = {}, selected = null, onPart, onHover, labels = null, size = 'h-64', testId = 'body-figure' }) {
  const t = useT();
  const [hover, setHover] = useState(null);
  const mask = `body-mask-${useId().replace(/:/g, '')}`;
  return (
    <svg viewBox={`${PIC.x} ${PIC.y} ${PIC.w} ${PIC.h}`} className={`${size} w-auto select-none`} data-testid={testId} role="group" aria-label={t('Body')}>
      <defs>
        {/* The picture's own shape (its transparency), so overlays tint only the drawn figure. */}
        <mask id={mask} style={{ maskType: 'alpha' }} maskUnits="userSpaceOnUse" x={PIC.x} y={PIC.y} width={PIC.w} height={PIC.h}>
          <image href={puppet} x={PIC.x} y={PIC.y} width={PIC.w} height={PIC.h} />
        </mask>
      </defs>
      <image href={puppet} x={PIC.x} y={PIC.y} width={PIC.w} height={PIC.h} pointerEvents="none" />
      {PARTS.map((part) => {
        const st = states[part] ?? {};
        const lit = hover === part || selected === part;
        const tint = Math.max(0, Math.min(1, st.tint ?? 0));
        const overlay = lit ? 'rgba(139,92,246,0.55)' : tint > 0 ? `rgba(220,38,38,${0.25 + tint * 0.5})` : st.armored ? 'rgba(251,191,36,0.45)' : null;
        return (
          <g
            key={part}
            className={onPart ? 'cursor-pointer' : undefined}
            onPointerEnter={() => {
              setHover(part);
              onHover?.(part);
            }}
            onPointerLeave={() => {
              setHover((h) => (h === part ? null : h));
              onHover?.(null);
            }}
            onClick={onPart ? () => onPart(part) : undefined}
            data-testid="body-part"
            data-part={part}
            data-armored={st.armored ? 'true' : 'false'}
            data-selected={selected === part ? 'true' : 'false'}
            role={onPart ? 'button' : undefined}
            aria-label={t(PART_LABELS[part])}
          >
            <title>{t(PART_LABELS[part])}</title>
            {/* The tap area: the whole region, invisible. */}
            <polygon points={pointsOf(REGIONS[part])} fill="transparent" pointerEvents="all" />
            {(overlay || st.dim) && (
              <polygon points={pointsOf(REGIONS[part])} fill={st.dim && !overlay ? 'rgba(26,22,38,0.6)' : overlay} mask={`url(#${mask})`} pointerEvents="none" style={{ transition: 'fill 120ms' }} />
            )}
            {st.gear && PALMS[part] && (
              <g transform={`translate(${PALMS[part][0]} ${PALMS[part][1]})`} pointerEvents="none" data-testid="body-part-gear" data-held={st.gear.held ? 'true' : 'false'}>
                <title>{st.gear.names.join(', ')}</title>
                <circle r="58" fill={st.gear.held ? '#f59e0b' : '#38bdf8'} stroke="#111" strokeWidth="10" />
                {st.gear.held ? (
                  <path d="M-26 26 L18 -18 M10 -30 L30 -10 L22 -2 L2 -22 Z M-30 14 L-14 30 M-34 30 L-26 22" stroke="#111" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" fill="#111" />
                ) : (
                  <circle r="22" fill="none" stroke="#111" strokeWidth="11" />
                )}
              </g>
            )}
            {labels?.[part] != null && (
              <text x={ANCHORS[part][0]} y={ANCHORS[part][1]} textAnchor="middle" dominantBaseline="central" fontSize="78" fontWeight="800" fill="#fff" stroke="#000" strokeWidth="14" paintOrder="stroke" pointerEvents="none" data-testid="body-part-label">
                {labels[part]}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
