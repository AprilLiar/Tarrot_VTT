import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Minus, Plus, X } from 'lucide-react';

// The sign on a small button (0.2.53): drawn, not typed. A typed "+", "-" or "x" sits wherever its font puts it, which is never the
// middle of a button; a drawing is centred. Its size follows the button's text size.
const SIGNS = { plus: Plus, minus: Minus, x: X, left: ChevronLeft, right: ChevronRight, up: ChevronUp, down: ChevronDown };

export function Glyph({ name, size = '1.15em' }) {
  if (name === 'info')
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="mx-auto block shrink-0" style={{ width: size, height: size }} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
        <path d="M12 11v8M12 5v.01" />
      </svg>
    );
  const Sign = SIGNS[name];
  return <Sign aria-hidden="true" className="mx-auto block shrink-0" style={{ width: size, height: size }} strokeWidth={2.25} />;
}
