import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Activity, Award, Backpack, Dices, Hash, Heart, Images, ListChecks, PersonStanding, Sparkles, Swords } from 'lucide-react';
import { useT } from '../../i18n.jsx';
import { T } from '../../../../shared/localization.js';
import { haptic } from '../../lib/haptics.js';

// The section rail (see the README, "Section rail"): on a phone or tablet, where the sheet is one long column, a column of icons
// floats on the right edge in frosted glass and takes the place of the page's scroll bar. A glass oval marks the section in view.
// - Tap an icon: the sheet glides to that section.
// - Slide a finger along the rail: the oval follows the finger and the sheet scrolls with it continuously (between two icons it is
//   between their sections), with a haptic tick at each icon and the section's name in a bubble. On release the oval snaps to the
//   nearest icon; the sheet stays where it is.
// Sections are marked in the sheet with <RailAnchor id="..."/>.

export const RAIL = [
  ['vitals', T('Vitals'), Heart],
  ['masteries', T('Combat Masteries'), Sparkles],
  ['attacks', T('Attacks'), Swords],
  ['stats', T('Stats'), Dices],
  ['skills', T('Skills'), ListChecks],
  ['features', T('Features'), Award],
  ['body', T('Body'), PersonStanding],
  ['inventory', T('Inventory'), Backpack],
  ['defences', T('Defences'), Activity],
  ['counters', T('Counters'), Hash],
  ['appearance', T('Appearance'), Images],
];
const ITEM = 34; // px per icon
const PAD = 6;
const OFFSET = 112; // a section counts as reached when its start is this far below the top of the window (under the bars)

// Where a section starts. Zero height; its negative margin takes back the gap the column puts after it.
export function RailAnchor({ id }) {
  return <span data-rail-anchor={id} className="-mb-3 block h-0" aria-hidden="true" />;
}

// The page position (scrollY) that brings each section's start under the bars.
function anchorTops() {
  return RAIL.map(([id]) => {
    const a = document.querySelector(`[data-rail-anchor="${id}"]`);
    return a ? a.getBoundingClientRect().top + window.scrollY - OFFSET : null;
  });
}
const maxScroll = () => document.documentElement.scrollHeight - window.innerHeight;

// The rail position (0 = first icon, RAIL.length - 1 = last) of a page position, and back: linear between two sections.
function railOf(y, tops) {
  const pts = tops.map((v, i) => [i, v]).filter(([, v]) => v != null);
  if (!pts.length) return 0;
  if (y <= pts[0][1]) return pts[0][0];
  for (let k = 0; k < pts.length - 1; k++) {
    const [i, a] = pts[k];
    const [j, b] = pts[k + 1];
    if (y < b) return i + ((y - a) / Math.max(1, b - a)) * (j - i);
  }
  // Past the last section's start: the rest of the page leads to the last icon.
  const [last, top] = pts[pts.length - 1];
  return y >= maxScroll() - 2 ? RAIL.length - 1 : Math.min(RAIL.length - 1, last + (y - top) / Math.max(1, maxScroll() - top));
}
function pageOf(pos, tops) {
  const i = Math.max(0, Math.min(RAIL.length - 1, Math.floor(pos)));
  const a = tops[i] ?? 0;
  const b = i + 1 < RAIL.length ? (tops[i + 1] ?? maxScroll()) : maxScroll();
  return Math.max(0, Math.min(maxScroll(), a + (pos - i) * (b - a)));
}

export function SectionRail() {
  const t = useT();
  const ref = useRef(null);
  const [pos, setPos] = useState(0); // where the oval is, in icons (fractional while a finger drags it)
  const [drag, setDrag] = useState(false);
  const lock = useRef(null); // after a tap: the icon to keep lit while the page glides there
  const lastTick = useRef(null);

  // The page's scroll bar gives way to the rail while it is shown.
  useLayoutEffect(() => {
    document.documentElement.dataset.rail = 'true';
    return () => {
      delete document.documentElement.dataset.rail;
    };
  }, []);

  // The oval follows the page when it is scrolled by hand: snapped to the nearest icon, set before the first paint (no flash of the
  // first icon).
  const fromScroll = useCallback(() => {
    if (drag) return;
    if (lock.current != null) return;
    setPos(Math.round(railOf(window.scrollY, anchorTops())));
  }, [drag]);
  useLayoutEffect(() => {
    fromScroll();
  }, [fromScroll]);
  useEffect(() => {
    let timer = null;
    const onScroll = () => {
      fromScroll();
      // A glide started by a tap ends when the page stops moving.
      if (lock.current != null) {
        clearTimeout(timer);
        timer = setTimeout(() => {
          lock.current = null;
        }, 140);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      clearTimeout(timer);
    };
  }, [fromScroll]);

  const tap = (i) => {
    lock.current = i;
    setPos(i);
    const top = anchorTops()[i];
    if (top != null) window.scrollTo({ top: Math.max(0, Math.min(maxScroll(), top)), behavior: 'smooth' });
    setTimeout(() => {
      if (lock.current === i) lock.current = null;
    }, 1200);
  };

  // A finger on the rail: its place along the icons, unrounded.
  const posAt = (clientY) => {
    const r = ref.current.getBoundingClientRect();
    return Math.max(0, Math.min(RAIL.length - 1, (clientY - r.top - PAD - ITEM / 2) / ITEM));
  };
  const follow = (p) => {
    setPos(p);
    const near = Math.round(p);
    if (near !== lastTick.current) {
      lastTick.current = near;
      haptic();
    }
    window.scrollTo({ top: pageOf(p, anchorTops()), behavior: 'instant' });
  };
  const down = (e) => {
    if (e.pointerType === 'mouse') return; // a mouse clicks the icons
    e.preventDefault();
    ref.current.setPointerCapture(e.pointerId);
    lock.current = null;
    lastTick.current = null;
    setDrag(true);
    follow(posAt(e.clientY));
  };
  const move = (e) => {
    if (drag) follow(posAt(e.clientY));
  };
  const up = () => {
    if (!drag) return;
    setDrag(false);
    // The oval snaps to the nearest icon; the page stays where the finger left it.
    lock.current = Math.round(pos);
    setPos(Math.round(pos));
    setTimeout(() => {
      lock.current = null;
    }, 250);
  };

  const near = Math.round(pos);
  const ovalTop = PAD + pos * ITEM;
  return (
    <>
      <nav
        ref={ref}
        aria-label={t('Jump to a section')}
        data-testid="section-rail"
        data-current={RAIL[near][0]}
        className="section-rail ui-chrome fixed right-1.5 top-1/2 z-20 -translate-y-1/2 touch-none select-none rounded-full lg:hidden"
        style={{ width: ITEM + PAD * 2, padding: PAD }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      >
        {/* The oval: follows the finger while dragging, glides (with a little spring) to an icon otherwise. */}
        <span
          aria-hidden="true"
          data-testid="rail-oval"
          className={`rail-oval absolute left-1 right-1 rounded-full ${drag ? 'rail-oval-drag' : ''}`}
          style={{ top: ovalTop - 3, height: ITEM + 6, transition: drag ? 'none' : 'top 320ms cubic-bezier(0.3, 1.35, 0.5, 1)' }}
        />
        {RAIL.map(([id, text, Icon], i) => (
          <button
            key={id}
            type="button"
            data-rail-item={id}
            data-testid={`rail-${id}`}
            aria-label={t(text)}
            aria-current={near === i ? 'location' : undefined}
            title={t(text)}
            className={`relative flex items-center justify-center rounded-full transition-[color,transform] duration-200 ${near === i ? 'scale-110 text-white' : 'text-white/60'}`}
            style={{ width: ITEM, height: ITEM }}
            onClick={() => tap(i)}
          >
            <Icon className="h-[18px] w-[18px]" strokeWidth={near === i ? 2.4 : 2} aria-hidden="true" />
          </button>
        ))}
      </nav>
      {drag && (
        <div
          className="section-rail pointer-events-none fixed right-16 z-30 -translate-y-1/2 rounded-full px-3.5 py-1.5 text-sm font-semibold lg:hidden"
          style={{ top: (ref.current?.getBoundingClientRect().top ?? 0) + ovalTop + ITEM / 2 }}
          data-testid="rail-bubble"
        >
          {t(RAIL[near][1])}
        </div>
      )}
    </>
  );
}
