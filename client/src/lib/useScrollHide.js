import { useEffect, useState } from 'react';

// True while the page is being scrolled down (past the top), false once it is scrolled up again or back at the top. A floating
// button uses it to slide out of the way of what is under it while reading down the page (see the README, "Chat button").
// `revealOn`: whenever it changes (a new unread message), the button comes back.
export function useScrollHide(revealOn) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => setHidden(false), [revealOn]);
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      // At the top, or at the very bottom (pages leave room there for the button), it is always shown.
      const atEnd = y + window.innerHeight >= document.documentElement.scrollHeight - 8;
      if (y < 40 || atEnd) setHidden(false);
      else if (y > last + 6) setHidden(true);
      else if (y < last - 6) setHidden(false);
      if (Math.abs(y - last) > 6 || y < 40) last = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return hidden;
}
