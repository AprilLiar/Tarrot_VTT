import { Glyph } from './Glyph.jsx';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useT } from '../i18n.jsx';

// The one heading style of the sheet and the Arcane tab (see the README, "Headings and help"): small, upper case, spaced, dimmed.
// A section's help text is not shown all the time; an (i) beside the heading shows it: on hover with a mouse, on a tap on a phone.
export const headingClass = 'grim-h text-sm uppercase tracking-wide opacity-60';

// `icon`: a Lucide icon component drawn before the title, in the accent colour, so a section is recognised at a glance.
export function SectionHeading({ as: Tag = 'h2', children, hint = null, icon: Icon = null, className = 'mb-2', testId }) {
  return (
    <div className={`section-heading flex items-center gap-1.5 ${className}`}>
      {Icon && <Icon className="h-4 w-4 shrink-0 text-violet-300" strokeWidth={2.2} aria-hidden="true" />}
      <Tag className={headingClass} data-testid={testId}>
        {children}
      </Tag>
      {hint && <InfoTip text={hint} />}
    </div>
  );
}

// The help bubble is drawn on top of the page (a portal) at a fixed place worked out from the (i): centred under it, but pushed back
// inside the screen near an edge, and above it when there is no room below. It follows the (i) on a scroll.
const TIP_W = 288;
const MARGIN = 8;
function tipPlace(btn) {
  const r = btn.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const w = Math.min(TIP_W, vw - MARGIN * 2);
  const left = Math.max(MARGIN, Math.min(vw - w - MARGIN, r.left + r.width / 2 - w / 2));
  const below = vh - r.bottom > 160 || r.top < 160;
  return { left, width: w, arrow: Math.max(12, Math.min(w - 12, r.left + r.width / 2 - left)), ...(below ? { top: r.bottom + 10 } : { bottom: vh - r.top + 10 }), below };
}

export function InfoTip({ text }) {
  const t = useT();
  const id = useId();
  const btnRef = useRef(null);
  const tipRef = useRef(null);
  const [pinned, setPinned] = useState(false); // opened by a tap or click: stays until tapped again or elsewhere
  const [hover, setHover] = useState(false);
  const [place, setPlace] = useState(null);
  const open = pinned || hover;
  useEffect(() => {
    if (!open) return undefined;
    setPlace(tipPlace(btnRef.current));
    const away = (e) => {
      if (!btnRef.current?.contains(e.target) && !tipRef.current?.contains(e.target)) setPinned(false);
    };
    const esc = (e) => e.key === 'Escape' && setPinned(false);
    // On a scroll it follows its (i); once the (i) has left the screen it closes.
    const follow = () => {
      const r = btnRef.current?.getBoundingClientRect();
      if (!r || r.bottom < 0 || r.top > window.innerHeight) {
        setPinned(false);
        setHover(false);
      } else setPlace(tipPlace(btnRef.current));
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    window.addEventListener('scroll', follow, { passive: true, capture: true });
    window.addEventListener('resize', follow);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', esc);
      window.removeEventListener('scroll', follow, { capture: true });
      window.removeEventListener('resize', follow);
    };
  }, [open]);
  return (
    <span className="inline-flex" onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(true)} onPointerLeave={() => setHover(false)}>
      <button
        ref={btnRef}
        type="button"
        className="tap-pad flex h-5 w-5 items-center justify-center rounded-full border border-white/30 text-[11px] font-semibold leading-none text-white/70"
        aria-label={t('Help')}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        data-testid="info-tip"
        onClick={() => setPinned(!pinned)}
      >
        <Glyph name="info" />
      </button>
      {open &&
        place &&
        createPortal(
          <span
            ref={tipRef}
            id={id}
            role="tooltip"
            data-testid="info-tip-text"
            className="sheet-pop fixed z-[90] rounded-xl border border-white/15 bg-[#1f1a2e]/95 px-3 py-2 text-xs font-normal normal-case leading-snug tracking-normal shadow-2xl backdrop-blur"
            style={{ left: place.left, width: place.width, top: place.top, bottom: place.bottom }}
          >
            <span className={`absolute h-3 w-3 rotate-45 border-white/15 bg-[#1f1a2e] ${place.below ? '-top-1.5 border-l border-t' : '-bottom-1.5 border-b border-r'}`} style={{ left: place.arrow - 6 }} aria-hidden="true" />
            <span className="relative">{text}</span>
          </span>,
          document.body,
        )}
    </span>
  );
}
