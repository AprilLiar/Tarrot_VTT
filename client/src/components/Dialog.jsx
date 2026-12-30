import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useBackdropClose } from '../lib/outsideClose.js';
import { useEscape } from '../lib/useEscape.js';

// A window keeps the largest size it has had while it is open (0.2.34, decided): picking a tab or a choice with less in it does not
// shrink it, so the buttons stay where they were and a tap does not land on something else. It can still grow; a change of the
// screen size starts again from the current size.
export function useGrowOnly() {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    let max = 0;
    const keep = () => {
      // The layout height, not the drawn one: the opening animation scales the window, and a scaled size would be too small.
      const h = el.offsetHeight;
      if (h > max) {
        max = h;
        el.style.minHeight = `${h}px`;
      }
    };
    const reset = () => {
      max = 0;
      el.style.minHeight = '';
      keep();
    };
    const ro = new ResizeObserver(keep);
    ro.observe(el);
    window.addEventListener('resize', reset);
    keep();
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', reset);
    };
  }, []);
  return ref;
}

// Bottom sheet on phones, centered card on larger screens. Drawn on top of everything (outside the page's own layers), and closed by a
// clean tap on the space around it (see lib/outsideClose.js) or with Escape (lib/useEscape.js).
// `wide`: nearly the whole screen (a spell shown large).
export default function Dialog({ title, children, wide = false, onClose }) {
  const backdrop = useBackdropClose(onClose);
  const box = useGrowOnly();
  useEscape(onClose);
  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/60 sm:items-center" data-testid="dialog-backdrop" {...backdrop}>
      {/* The Grimoire frame (grimoire.css): a gilded edge with a flourish in each corner, which stays put while the inside scrolls. */}
      <div ref={box} role="dialog" aria-label={title} className={`${wide ? 'max-h-[96%] sm:max-w-5xl' : 'max-h-[90%] sm:max-w-md'} grim-dialog sheet-pop relative flex w-full flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl`}>
        <span className="grim-dialog-corners" aria-hidden="true" />
        <div className="min-h-0 flex-1 overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="mx-auto -mt-1 mb-3 h-1 w-10 rounded-full bg-white/20 sm:hidden" aria-hidden="true" />
          <h2 className="grim-dialog-title mb-3">{title}</h2>
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}

export const btn =
  'g-btn min-h-11 rounded-lg px-4 py-2 text-sm font-medium bg-white/10 active:bg-white/20';
export const btnPrimary =
  'g-btn-primary min-h-11 rounded-lg px-4 py-2 text-sm font-medium bg-violet-600 active:bg-violet-500 disabled:opacity-50';
export const btnDanger =
  'g-btn-danger min-h-11 rounded-lg px-4 py-2 text-sm font-medium bg-red-700 active:bg-red-600 disabled:opacity-50';
export const input =
  'g-input min-h-11 w-full rounded-lg border border-white/20 bg-black/30 px-3 py-2 text-base';
