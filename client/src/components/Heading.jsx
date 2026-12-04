import { useEffect, useId, useRef, useState } from 'react';
import { useT } from '../i18n.jsx';

// The one heading style of the sheet and the Arcane tab (see the README, "Headings and help"): small, upper case, spaced, dimmed.
// A section's help text is not shown all the time; an (i) beside the heading shows it: on hover with a mouse, on a tap on a phone.
export const headingClass = 'text-sm uppercase tracking-wide opacity-60';

export function SectionHeading({ as: Tag = 'h2', children, hint = null, className = 'mb-2', testId }) {
  return (
    <div className={`flex items-center gap-1.5 ${className}`}>
      <Tag className={headingClass} data-testid={testId}>
        {children}
      </Tag>
      {hint && <InfoTip text={hint} />}
    </div>
  );
}

export function InfoTip({ text }) {
  const t = useT();
  const id = useId();
  const ref = useRef(null);
  const [pinned, setPinned] = useState(false); // opened by a tap or click: stays until tapped again or elsewhere
  const [hover, setHover] = useState(false);
  const open = pinned || hover;
  useEffect(() => {
    if (!pinned) return undefined;
    const away = (e) => {
      if (!ref.current?.contains(e.target)) setPinned(false);
    };
    const esc = (e) => e.key === 'Escape' && setPinned(false);
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [pinned]);
  return (
    <span ref={ref} className="relative inline-flex" onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(true)} onPointerLeave={() => setHover(false)}>
      <button
        type="button"
        className="tap-pad flex h-5 w-5 items-center justify-center rounded-full border border-white/30 text-[11px] font-semibold leading-none text-white/70"
        aria-label={t('Help')}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        data-testid="info-tip"
        onClick={() => setPinned(!pinned)}
      >
        i
      </button>
      {open && (
        <span
          id={id}
          role="tooltip"
          data-testid="info-tip-text"
          className="absolute left-1/2 top-full z-40 mt-2 w-72 max-w-[80vw] -translate-x-1/2 rounded-lg border border-white/15 bg-[#1a1626] px-3 py-2 text-xs font-normal normal-case leading-snug tracking-normal shadow-xl"
        >
          {text}
        </span>
      )}
    </span>
  );
}
