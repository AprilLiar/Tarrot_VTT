import { createPortal } from 'react-dom';
import { useBackdropClose } from '../lib/outsideClose.js';

// Bottom sheet on phones, centered card on larger screens. Drawn on top of everything (outside the page's own layers), and closed by a
// clean tap on the space around it (see lib/outsideClose.js).
// `wide`: nearly the whole screen (a spell shown large).
export default function Dialog({ title, children, wide = false, onClose }) {
  const backdrop = useBackdropClose(onClose);
  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/60 sm:items-center" data-testid="dialog-backdrop" {...backdrop}>
      <div role="dialog" aria-label={title} className={`${wide ? 'max-h-[96%] sm:max-w-5xl' : 'max-h-[90%] sm:max-w-md'} sheet-pop w-full overflow-y-auto rounded-t-3xl bg-[#1a1626] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-2xl`}>
        <div className="mx-auto -mt-1 mb-3 h-1 w-10 rounded-full bg-white/20 sm:hidden" aria-hidden="true" />
        <h2 className="mb-3 text-lg font-semibold">{title}</h2>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export const btn =
  'min-h-11 rounded-lg px-4 py-2 text-sm font-medium bg-white/10 active:bg-white/20';
export const btnPrimary =
  'min-h-11 rounded-lg px-4 py-2 text-sm font-medium bg-violet-600 active:bg-violet-500 disabled:opacity-50';
export const btnDanger =
  'min-h-11 rounded-lg px-4 py-2 text-sm font-medium bg-red-700 active:bg-red-600 disabled:opacity-50';
export const input =
  'min-h-11 w-full rounded-lg border border-white/20 bg-black/30 px-3 py-2 text-base';
