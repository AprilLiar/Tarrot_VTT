import { useEffect, useRef } from 'react';

// The Escape key closes the topmost window (0.2.61, decided): dialogs, the combat card, the drawers. Every open one is on a stack; a press
// goes to the last one opened. A field that uses Escape itself (it puts its old value back) stops the key there.
const open = [];
let listening = false;
function onKey(e) {
  if (e.key !== 'Escape' || e.isComposing || !open.length) return;
  e.preventDefault();
  open.at(-1).current?.();
}

export function useEscape(onClose, active = true) {
  const fn = useRef(onClose);
  fn.current = onClose;
  useEffect(() => {
    if (!active) return undefined;
    if (!listening) {
      window.addEventListener('keydown', onKey);
      listening = true;
    }
    const entry = { current: () => fn.current?.() };
    open.push(entry);
    return () => void open.splice(open.indexOf(entry), 1);
  }, [active]);
}
