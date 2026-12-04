import { useRef } from 'react';

// Closing a pop-up by its backdrop (see the README, "Pop-ups close on an outside tap"): a tap or click on the empty space around it
// closes it, but only a clean one: the press must start on the backdrop and end there without dragging. Selecting text inside the
// pop-up and letting go outside it, or a late click left over from a double tap, never closes it.
export function useBackdropClose(onClose) {
  const down = useRef(null);
  return {
    onPointerDown: (e) => {
      down.current = e.target === e.currentTarget ? { x: e.clientX, y: e.clientY } : null;
    },
    onClick: (e) => {
      const d = down.current;
      down.current = null;
      if (!d || e.target !== e.currentTarget || !onClose) return;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) return;
      onClose();
    },
  };
}
