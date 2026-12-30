import { useRef } from 'react';

// A button that acts on the server acts once for a double click: while it is working, and for a moment afterwards, another press does nothing.
// -> once(fn): runs fn (async) and returns what it does, or undefined when it was not run
const PAUSE_MS = 500;
export function useOnce() {
  const until = useRef(0);
  const busy = useRef(false);
  return useRef(async (fn) => {
    if (busy.current || Date.now() < until.current) return undefined;
    busy.current = true;
    try {
      return await fn();
    } finally {
      busy.current = false;
      until.current = Date.now() + PAUSE_MS;
    }
  }).current;
}
