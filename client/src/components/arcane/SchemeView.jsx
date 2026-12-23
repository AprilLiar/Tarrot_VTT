import { useEffect, useId, useRef } from 'react';
import { KIND_COLORS, KIND_LABELS, circleOf, layoutScheme, stoneInfo } from '../../../../shared/spells.js';
import { useStoneTip } from './StoneTip.jsx';
import { useT } from '../../i18n.jsx';
import { useSetting } from '../../lib/settings.js';
import { hasEther } from '../../../../shared/ether.js';
import { liquidPath } from './Ether.jsx';

const C = 72; // pixels of one cell in the drawing
const WIDE = 112; // the width of a cell when the stones have their Ether beside them
const BESIDE = 56; // where that stands, from the middle of the stone
const R = 27; // radius of a stone
const MAX_SCALE = 1.25; // the editor's picture is drawn at most this much larger than its units, so a stone stays a stone however wide the screen
// The Grimoire look (0.2.35): gilded bands for the rows, a faint rune ring behind them, stones as gems in a gold ring.
const GOLD = '#d9b866';
const CAPS = "'Cormorant SC', 'Cormorant Garamond', Georgia, serif";

// A spell scheme drawn as a table: Bases on top, Modifiers and Links below, the Release at the bottom, with
// arrows between the stones. It is only a drawing: the parent decides what a tap means.
//   selected / source: highlighted stones; noteOpen: the stone whose note is shown
//   onStone(id), onStoneTwice(id): a tap and a quick second tap on a stone
//   mini: the small snapshot shown in the compendium (no labels); only the stones with a note can be tapped, to show it
//   big: no height limit (the spell shown large)     activeCircle: the Circle being worked on gets a dashed outline
// A mouse over a stone (not in the small snapshot) shows what the stone does.
// Ether (Stone Balancing): a stone holding some is filled with liquid to its share and says it beside it (the snapshot only fills).
//   wide: keeps the room for the shares even while no stone has any (the Editor, so its picture does not jump)
//   pour: Ether Dispersion: every stone glows in its type's colour, holding one calls onPour(id), its arrows onStep(id, +1 or -1); `live` is
//   the stone being changed right now (see useEtherPour)
// With several Circles they are drawn one under the other, and the Release of every Circle but the last has a faded glow in the colour of
// the Bases: it is the special Base of the Circle below it.
export function SchemeView({ scheme, selected = null, source = null, noteOpen = null, onStone, onStoneTwice, mini = false, big = false, activeCircle = null, wide = false, pour = false, live = null, onPour, onStep }) {
  const t = useT();
  const [tip, over] = useStoneTip();
  const uid = useId().replace(/:/g, '');
  const last = useRef({ id: null, at: 0 });
  const { pos, width, height, lanes, parts, circles } = layoutScheme(scheme);
  const many = circles > 1;
  const filled = hasEther(scheme);
  const X = !mini && (wide || pour || filled) ? WIDE : C;
  const W = width * X + (X === WIDE ? 26 : 0);
  const [motion] = useSetting('motion');
  const root = useRef(null);
  const ref = useRef(null);
  ref.current = scheme;

  // The liquid moves (not in the snapshots, nor with animations Off), and follows the stone being poured into.
  useEffect(() => {
    if (mini || !(pour || (filled && motion !== 'off'))) return undefined;
    let frame = 0;
    let seen = true;
    const tick = (now) => {
      frame = requestAnimationFrame(tick);
      if (!seen || !root.current) return;
      const time = motion === 'off' ? 0 : now / 1000;
      for (const s of ref.current.stones) {
        const g = root.current.querySelector(`[data-liquid="${CSS.escape(s.id)}"]`);
        if (!g) continue;
        const held = live?.current.id === s.id;
        const pct = held ? live.current.value : (s.ether ?? 0);
        const amp = held ? 4 : 2;
        const some = pct >= 0.5;
        g.style.display = some ? '' : 'none';
        const beside = root.current.querySelector(`[data-share="${CSS.escape(s.id)}"]`);
        if (beside) beside.style.display = some ? '' : 'none';
        if (!some) continue;
        g.children[0].setAttribute('d', liquidPath(R, Math.min(100, pct + 2), time + 1.9, amp));
        g.children[1].setAttribute('d', liquidPath(R, pct, time, amp));
        g.children[2].setAttribute('d', liquidPath(R, pct, time, amp, true));
        const text = `${Math.round(pct)}%`;
        const label = beside?.querySelector('text');
        if (label && label.textContent !== text) label.textContent = text;
      }
    };
    const io = new IntersectionObserver((e) => {
      seen = e[e.length - 1].isIntersecting;
    });
    io.observe(root.current);
    frame = requestAnimationFrame(tick);
    return () => {
      io.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [mini, pour, filled, motion, live]);
  const tints = { base: KIND_COLORS.base, mid: '#3b82f6', release: KIND_COLORS.release };
  const laneLabel = { base: t('Bases'), mid: t('Modifiers and Links'), release: t('Release') };
  const byId = new Map(scheme.stones.map((s) => [s.id, s]));
  const special = new Set(scheme.stones.filter((s) => stoneInfo(s.sign).kind === 'release' && circleOf(s) < circles).map((s) => s.id));

  function tap(id) {
    const now = Date.now();
    if (last.current.id === id && now - last.current.at < 400) {
      last.current = { id: null, at: 0 };
      onStoneTwice?.(id);
    } else {
      last.current = { id, at: now };
      onStone?.(id);
    }
  }

  const svg = (
    <svg ref={root} viewBox={`0 0 ${W} ${height * C}`} className={mini ? 'h-40 w-full' : `w-full ${pour ? 'ether-pour' : ''}`} style={mini ? undefined : big ? { maxHeight: '75vh' } : { maxWidth: W * MAX_SCALE, marginInline: 'auto' }} onContextMenu={pour ? (e) => e.preventDefault() : undefined} data-testid={mini ? 'scheme-mini' : 'scheme'} role="img" aria-label={t('Spell scheme')}>
      <defs>
        <marker id={`${uid}-a`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M0 0L10 5L0 10z" fill="#e2e8f0" />
        </marker>
        <filter id={`${uid}-g`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
        <radialGradient id={`${uid}-gem`} cx="35%" cy="30%" r="75%">
          <stop offset="0" stopColor="#2c2338" />
          <stop offset="1" stopColor="#100c16" />
        </radialGradient>
        {(filled || pour) && (
          <>
            <linearGradient id={`${uid}-ether`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#c99bf2" />
              <stop offset="0.35" stopColor="#9a5fd6" />
              <stop offset="1" stopColor="#4a2482" />
            </linearGradient>
            <radialGradient id={`${uid}-shine`}>
              <stop offset="0" stopColor="#fff" stopOpacity="0.7" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </radialGradient>
            <clipPath id={`${uid}-cut`}>
              <circle r={R} />
            </clipPath>
            {pour &&
              Object.entries(KIND_COLORS).map(([k, color]) => (
                <radialGradient key={k} id={`${uid}-halo-${k}`}>
                  <stop offset="0.5" stopColor={color} stopOpacity="0.95" />
                  <stop offset="1" stopColor={color} stopOpacity="0" />
                </radialGradient>
              ))}
          </>
        )}
      </defs>
      {/* A faint rune ring behind the rows. */}
      <g aria-hidden="true" fill="none" stroke={GOLD} opacity={mini ? 0.1 : 0.16}>
        <circle cx={W / 2} cy={(height * C) / 2} r={(Math.min(W, height * C)) / 2 - 6} strokeWidth="1.2" />
        <circle cx={W / 2} cy={(height * C) / 2} r={(Math.min(W, height * C)) / 2 - 12} strokeWidth="0.6" strokeDasharray="2 6" />
      </g>
      {lanes.map((l) => (
        <g key={`${l.circle}${l.kind}`} data-testid="scheme-lane" data-circle={l.circle} data-kind={l.kind}>
          <rect x="2" y={l.y * C + 2} width={W - 4} height={l.height * C - 4} rx="10" fill={tints[l.kind]} fillOpacity="0.12" stroke={GOLD} strokeOpacity="0.4" strokeWidth="1" />
          {!mini && (
            <text x="12" y={l.y * C + 19} fontSize="15" fontWeight="700" fontFamily={CAPS} letterSpacing="0.06em" fill={GOLD} fillOpacity="0.85">
              {laneLabel[l.kind]}
            </text>
          )}
          {many && l.kind === 'mid' && (
            <text x="6" y={(l.y + l.height) * C - 6} fontSize="13" fontWeight="600" fill="#e2e8f0" fillOpacity="0.8" data-testid="scheme-circle-label">
              {t('Circle {n}', { n: l.circle })}
            </text>
          )}
        </g>
      ))}
      {many &&
        parts.map((p) => (
          <g key={p.circle} data-testid="scheme-circle" data-circle={p.circle}>
            {p.circle > 1 && <line x1="0" x2={W} y1={p.y * C} y2={p.y * C} stroke="#e2e8f0" strokeOpacity="0.4" strokeWidth="2" />}
            {activeCircle === p.circle && <rect x="2" y={p.y * C + 2} width={W - 4} height={p.height * C - 4} fill="none" stroke="#a78bfa" strokeOpacity="0.8" strokeWidth="2.5" strokeDasharray="7 5" />}
          </g>
        ))}
      {scheme.arrows.map((a) => {
        const p = pos.get(a.from);
        const q = pos.get(a.to);
        const dx = (q.x - p.x) * X;
        const dy = (q.y - p.y) * C;
        const len = Math.hypot(dx, dy) || 1;
        const sx = p.x * X + (dx / len) * R;
        const sy = p.y * C + (dy / len) * R;
        const ex = q.x * X - (dx / len) * (R + 4);
        const ey = q.y * C - (dy / len) * (R + 4);
        return <line key={`${a.from}>${a.to}`} data-testid="scheme-arrow" data-from={a.from} data-to={a.to} x1={sx} y1={sy} x2={ex} y2={ey} stroke="#e2e8f0" strokeWidth="2.5" markerEnd={`url(#${uid}-a)`} />;
      })}
      {scheme.stones.map((s) => {
        const p = pos.get(s.id);
        const info = stoneInfo(s.sign);
        const color = KIND_COLORS[info.kind];
        const hasNote = s.note.trim().length > 0;
        const ether = s.ether ?? 0;
        const glass = pour || ether > 0;
        return (
          <g
            key={s.id}
            transform={`translate(${p.x * X} ${p.y * C})`}
            data-testid="scheme-stone"
            data-id={s.id}
            data-sign={s.sign}
            data-note={hasNote ? 'true' : 'false'}
            data-circle={circleOf(s)}
            data-base={special.has(s.id) ? 'true' : 'false'}
            data-selected={selected === s.id || source === s.id ? 'true' : 'false'}
            style={mini && !(hasNote && onStone) ? { pointerEvents: 'none' } : { cursor: 'pointer' }}
            data-ether={ether}
            {...(pour
              ? {
                  role: 'button',
                  tabIndex: 0,
                  'aria-label': t('Pour Ether into {name}: {n}%', { name: { t: info.name }, n: ether }),
                  onPointerDown: (e) => {
                    if (e.button) return;
                    e.preventDefault();
                    onPour(s.id);
                  },
                  onKeyDown: (e) => {
                    if (e.key !== ' ' && e.key !== 'Enter') return;
                    e.preventDefault();
                    if (!e.repeat) onPour(s.id);
                  },
                }
              : {})}
            onClick={pour ? undefined : mini ? (hasNote && onStone ? () => onStone(s.id) : undefined) : () => tap(s.id)}
            {...(mini || pour ? {} : over(s.sign))}
          >
            {special.has(s.id) && <circle r={R + 5} fill={KIND_COLORS.base} filter={`url(#${uid}-g)`} opacity="0.6" data-testid="special-base-glow" />}
            {hasNote && <circle r={R + 2} fill="#3b82f6" filter={`url(#${uid}-g)`} opacity="0.95" />}
            {pour && <circle className="ether-halo" r={R + 17} fill={`url(#${uid}-halo-${info.kind})`} data-testid="ether-halo" />}
            <circle r={R + 3} fill="none" stroke={GOLD} strokeWidth="1.3" />
            <circle r={R} fill={`url(#${uid}-gem)`} />
            {glass && (
              <g clipPath={`url(#${uid}-cut)`}>
                <g data-liquid={s.id} data-testid="stone-liquid" style={{ display: ether > 0 ? undefined : 'none' }}>
                  <path d={liquidPath(R, Math.min(100, ether + 2), 1.9)} fill="#6d3aa8" opacity="0.75" />
                  <path d={liquidPath(R, ether)} fill={`url(#${uid}-ether)`} opacity="0.92" />
                  <path d={liquidPath(R, ether, 0, 2, true)} fill="none" stroke="#f0dcff" strokeWidth="1.5" opacity="0.85" />
                </g>
                <ellipse cx="-8" cy="-15" rx="12" ry="7" transform="rotate(-32 -8 -15)" fill={`url(#${uid}-shine)`} />
              </g>
            )}
            <circle data-ring r={R} fill="none" stroke={color} strokeWidth="3.5" />
            {(selected === s.id || source === s.id) && <circle r={R + 6} fill="none" stroke={source === s.id ? '#fbbf24' : '#ffffff'} strokeWidth="2.5" strokeDasharray="5 4" />}
            <text textAnchor="middle" dominantBaseline="central" fontSize="30" fill="#f8fafc" {...(glass ? { stroke: '#120b1a', strokeWidth: 3, paintOrder: 'stroke' } : {})}>
              {info.glyph}
            </text>
            {hasNote && (
              <g transform={`translate(${R - 4} ${-R + 4})`} data-testid="stone-note-badge">
                <circle r="10" fill="#3b82f6" />
                <text textAnchor="middle" dominantBaseline="central" fontSize="13" fill="#fff">
                  1
                </text>
              </g>
            )}
          </g>
        );
      })}
      {/* The shares, over every arrow: beside each stone that has any, with arrows to change them while pouring. */}
      {!mini &&
        scheme.stones.map((s) => {
          const ether = s.ether ?? 0;
          if (!ether && !pour) return null;
          const p = pos.get(s.id);
          const name = { t: stoneInfo(s.sign).name };
          return (
            <g key={s.id} transform={`translate(${p.x * X + BESIDE} ${p.y * C})`} data-share={s.id} style={{ display: ether > 0 ? undefined : 'none' }}>
              <rect x="-22" y="-10" width="44" height="20" rx="6" fill="#1c1428" fillOpacity="0.92" />
              <text textAnchor="middle" dominantBaseline="central" y="1" fontSize="16" fontWeight="700" fill="#e6ccff" data-testid="stone-share">{`${ether}%`}</text>
              {pour &&
                [1, -1].map((d) => (
                  <g
                    key={d}
                    role="button"
                    tabIndex={0}
                    aria-label={d > 0 ? t('More Ether in {name}', { name }) : t('Less Ether in {name}', { name })}
                    data-testid={d > 0 ? 'ether-up' : 'ether-down'}
                    data-stone={s.id}
                    transform={`translate(0 ${d * -23})`}
                    style={{ cursor: 'pointer' }}
                    onPointerDown={(e) => {
                      if (e.button) return;
                      e.preventDefault();
                      onStep(s.id, d);
                    }}
                    onKeyDown={(e) => {
                      if (e.key !== ' ' && e.key !== 'Enter') return;
                      e.preventDefault();
                      if (!e.repeat) onStep(s.id, d);
                    }}
                  >
                    <rect x="-24" y={d > 0 ? -13 : -12} width="48" height="25" fill="transparent" />
                    <rect x="-16" y="-10" width="32" height="20" rx="5" fill="#33203f" stroke={GOLD} strokeOpacity="0.7" />
                    <path d={d > 0 ? 'M-6 3L0 -4L6 3' : 'M-6 -3L0 4L6 -3'} fill="none" stroke="#f3e2b0" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                  </g>
                ))}
            </g>
          );
        })}
      {noteOpen && !mini && byId.get(noteOpen)?.note.trim() && (
        <foreignObject x={Math.min(pos.get(noteOpen).x * X + R - 4, W - 176)} y={Math.max(0, pos.get(noteOpen).y * C - R - 6)} width="170" height="120" style={{ overflow: 'visible' }}>
          <div className="rounded-lg border border-blue-400 bg-[#1e293b] p-2 text-base text-white shadow-lg" data-testid="stone-note" xmlns="http://www.w3.org/1999/xhtml">
            {byId.get(noteOpen).note}
          </div>
        </foreignObject>
      )}
    </svg>
  );
  if (!mini) {
    return (
      <>
        {svg}
        {tip}
      </>
    );
  }
  // The small snapshot is scaled down, so its note is an ordinary box over it (a note drawn inside the picture would shrink
  // with it): the standard text size of the interface.
  return (
    <div className="relative">
      {svg}
      {noteOpen && byId.get(noteOpen)?.note.trim() && (
        <div className="absolute inset-x-1 top-1 z-10 max-h-full overflow-auto whitespace-pre-wrap rounded-lg border border-blue-400 bg-[#1e293b] p-2 text-base text-white shadow-lg" data-testid="stone-note">
          {byId.get(noteOpen).note}
        </div>
      )}
    </div>
  );
}

export const kindName = (kind) => KIND_LABELS[kind];
