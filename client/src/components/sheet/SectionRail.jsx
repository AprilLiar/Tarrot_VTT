import { useEffect, useRef, useState } from 'react';
import { useT } from '../../i18n.jsx';
import { T } from '../../../../shared/localization.js';

// The section rail (see the README, "Section rail"): on a phone or tablet, where the sheet is one long column, a column of icons
// floats on the right edge in frosted glass. Tapping an icon jumps to its section; sliding a finger along the rail scrolls the
// sheet with it (like the letter index of a phone's contacts), with the section's name shown beside the finger. The icon of the
// section in view is lit. Sections are marked in the sheet with <RailAnchor id="..."/>.

const STROKE = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' };
const ICONS = {
  vitals: <path {...STROKE} d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
  masteries: <path {...STROKE} d="M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z" />,
  attacks: <path {...STROKE} d="M4 4l10 10M4 4h4M4 4v4M20 4L10 14M20 4h-4M20 4v4M7 17l3-3M17 17l-3-3M5 19l2-2M19 19l-2-2" />,
  stats: <path {...STROKE} d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 3v18M4 7.5l16 9M20 7.5l-16 9" />,
  skills: <path {...STROKE} d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" />,
  features: <path {...STROKE} d="M7 3h10v18l-5-4-5 4zM10 8h4M10 12h4" />,
  body: <path {...STROKE} d="M12 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 9h12M12 9v6M9 21l3-6 3 6" />,
  inventory: <path {...STROKE} d="M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2" />,
  defences: <path {...STROKE} d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" />,
  counters: <path {...STROKE} d="M9 4L7 20M17 4l-2 16M4 9h16M3 15h16" />,
  appearance: <path {...STROKE} d="M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15 9h.01" />,
};
export const RAIL = [
  ['vitals', T('Vitals')],
  ['masteries', T('Combat Masteries')],
  ['attacks', T('Attacks')],
  ['stats', T('Stats')],
  ['skills', T('Skills')],
  ['features', T('Features')],
  ['body', T('Body')],
  ['inventory', T('Inventory')],
  ['defences', T('Defences')],
  ['counters', T('Counters')],
  ['appearance', T('Appearance')],
];

// Where a section starts. Zero height; its negative margin takes back the gap the column puts after it.
export function RailAnchor({ id }) {
  return <span data-rail-anchor={id} className="-mb-3 block h-0 scroll-mt-16" aria-hidden="true" />;
}

const anchorOf = (id) => document.querySelector(`[data-rail-anchor="${id}"]`);

export function SectionRail() {
  const t = useT();
  const ref = useRef(null);
  const [current, setCurrent] = useState(RAIL[0][0]);
  const [scrub, setScrub] = useState(null); // { id, y } while a finger slides on the rail

  // The lit icon: the last section whose start has passed the top bar.
  useEffect(() => {
    const onScroll = () => {
      let id = RAIL[0][0];
      for (const [key] of RAIL) {
        const a = anchorOf(key);
        if (a && a.getBoundingClientRect().top <= 140) id = key;
      }
      setCurrent(id);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const go = (id, smooth) => {
    anchorOf(id)?.scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'auto' });
    setCurrent(id);
  };
  // The icon under a point of the rail (the nearest one, so sliding past either end keeps the first or last).
  const idAt = (clientY) => {
    const items = [...ref.current.querySelectorAll('[data-rail-item]')];
    let best = items[0];
    for (const el of items) {
      const r = el.getBoundingClientRect();
      if (clientY >= r.top) best = el;
    }
    return { id: best.dataset.railItem, y: best.getBoundingClientRect().top + best.offsetHeight / 2 };
  };

  const down = (e) => {
    if (e.pointerType === 'mouse') return; // a mouse just clicks the buttons
    e.preventDefault();
    ref.current.setPointerCapture(e.pointerId);
    const hit = idAt(e.clientY);
    setScrub(hit);
    go(hit.id, false);
  };
  const move = (e) => {
    if (!scrub) return;
    const hit = idAt(e.clientY);
    if (hit.id !== scrub.id) {
      navigator.vibrate?.(5);
      go(hit.id, false);
    }
    setScrub(hit);
  };
  const up = () => setScrub(null);
  const label = scrub && RAIL.find(([id]) => id === scrub.id)?.[1];

  return (
    <>
      <nav
        ref={ref}
        aria-label={t('Jump to a section')}
        data-testid="section-rail"
        className="section-rail ui-chrome fixed right-1.5 top-1/2 z-20 flex -translate-y-1/2 touch-none select-none flex-col gap-0.5 rounded-full p-1 lg:hidden"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      >
        {RAIL.map(([id, text]) => (
          <button
            key={id}
            type="button"
            data-rail-item={id}
            data-testid={`rail-${id}`}
            aria-label={t(text)}
            aria-current={current === id ? 'location' : undefined}
            title={t(text)}
            className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${current === id ? 'bg-white/25 text-white' : 'text-white/70 hover:bg-white/10'}`}
            onClick={() => go(id, true)}
          >
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" aria-hidden="true">
              {ICONS[id]}
            </svg>
          </button>
        ))}
      </nav>
      {label && (
        <div className="section-rail pointer-events-none fixed right-14 z-30 -translate-y-1/2 rounded-full px-3 py-1.5 text-sm font-medium lg:hidden" style={{ top: scrub.y }} data-testid="rail-bubble">
          {t(label)}
        </div>
      )}
    </>
  );
}
