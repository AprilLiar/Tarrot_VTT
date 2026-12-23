import { useEffect, useRef, useState } from 'react';
import { socket } from '../../socket.js';
import { useSetting } from '../../lib/settings.js';
import { dollHeight, placeDoll } from '../../lib/dollPlace.js';
import { IMPACT_MS } from './BattleFx.jsx';

// The damage figure (see the README): whoever loses HP shows their body beside their token (Battle) or their figure on the stage (Scene)
// for about 3 seconds, with the hit landing on the body part it landed on (lib/damageDoll.js draws it). Each character has their own; a
// further hit while it shows lands on the same one, which then stays longer. The Animations setting Off shows none.
// `anchorOf(characterId)` -> { el, squares? }: the element it stands beside (`squares`: how many squares wide a token is), or null.
// `characterOfToken(tokenId)`: for the wait until an attack's strike lands on the map.
const engine = () => import('../../lib/damageDoll.js');
const MAX_DPR = 2;

export function DamageDolls({ anchorOf, characterOfToken }) {
  const [motion] = useSetting('motion');
  const hostRef = useRef(null);
  const canvasRef = useRef(null);
  const props = useRef({});
  props.current = { anchorOf, characterOfToken };
  const [shown, setShown] = useState([]); // [{ id, characterId, hits }]: what the canvas shows, for tests and to know when it is needed

  useEffect(() => {
    if (motion === 'off') return undefined;
    let alive = true;
    let frame = 0;
    let seq = 0;
    const dolls = new Map(); // characterId -> { id, start, doll, place, hits }
    const impacts = new Map(); // characterId -> when the attack on them lands
    // The engine and its picture are fetched once the page is quiet, so the first hit does not wait for them.
    const warm = setTimeout(() => engine().then((m) => m.loadFigure()).catch(() => {}), 1500);
    const tell = () => setShown([...dolls].map(([characterId, d]) => ({ id: d.id, characterId, hits: d.hits })));

    function rectOf(el) {
      const host = hostRef.current.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      return { x: r.left - host.left, y: r.top - host.top, w: r.width, h: r.height };
    }

    function draw() {
      frame = 0;
      const canvas = canvasRef.current;
      const host = hostRef.current;
      if (!canvas || !host) return;
      const now = performance.now();
      const dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
      const view = { w: host.clientWidth, h: host.clientHeight };
      const [w, h] = [Math.round(view.w * dpr), Math.round(view.h * dpr)];
      if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
      const ctx = canvas.getContext('2d');
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, w, h);
      let gone = false;
      for (const [characterId, d] of dolls) {
        const time = (now - d.start) / 1000;
        if (time >= d.doll.length()) {
          dolls.delete(characterId);
          gone = true;
          continue;
        }
        if (time < 0) continue;
        // It follows its token as it moves or the map is panned; a token that left leaves it where it was.
        const a = props.current.anchorOf(characterId);
        if (a) {
          const box = rectOf(a.el);
          const height = dollHeight(a.squares ? { square: box.h / a.squares } : { figure: box.h }, view.h);
          d.place = placeDoll(box, height, view, { side: d.side });
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        d.doll.draw(ctx, time, d.place);
      }
      if (gone) tell();
      if (dolls.size) frame = requestAnimationFrame(draw);
    }

    // One at a time: while the engine is still loading, a wound must not overtake the hit that opened it.
    let queue = Promise.resolve();
    function onFx(f) {
      if (f.kind === 'attack') {
        for (const id of f.to) {
          const c = props.current.characterOfToken?.(id);
          if (c != null) impacts.set(c, performance.now() + IMPACT_MS[motion]);
        }
        return;
      }
      if (f.kind === 'doll') queue = queue.then(() => hit(f)).catch((err) => console.error(err));
    }

    async function hit(f) {
      let m;
      let fig;
      try {
        m = await engine();
        fig = await m.loadFigure();
      } catch {
        return; // no picture (offline): the sheet still tells
      }
      const a = alive && hostRef.current ? props.current.anchorOf(f.characterId) : null;
      if (!a) return;
      let d = dolls.get(f.characterId);
      const now = performance.now();
      if (!d || (now - d.start) / 1000 >= d.doll.length() - 0.45) {
        if (!f.hits.some((h) => h.amount > 0)) return; // a wound opened after the figure left does not bring it back (decided)
        const view = { w: hostRef.current.clientWidth, h: hostRef.current.clientHeight };
        const box = rectOf(a.el);
        const place = placeDoll(box, dollHeight(a.squares ? { square: box.h / a.squares } : { figure: box.h }, view.h), view, { others: [...dolls.values()].map((o) => o.place) });
        const id = ++seq;
        const start = Math.max(now, impacts.get(f.characterId) ?? 0);
        d = { id, start, side: place.side, place, hits: [], doll: m.createDoll(fig, { states: f.states, calm: motion === 'subtle', from: -place.side, seed: f.characterId * 31 + id }) };
        dolls.set(f.characterId, d);
      }
      for (const h of f.hits) d.doll.add(h, Math.max(0, (now - d.start) / 1000));
      d.hits = [...d.hits, ...f.hits];
      tell();
      if (!frame) frame = requestAnimationFrame(draw);
    }

    socket.on('battle:fx', onFx);
    return () => {
      alive = false;
      socket.off('battle:fx', onFx);
      clearTimeout(warm);
      cancelAnimationFrame(frame);
      setShown([]);
    };
  }, [motion]);

  return (
    <div ref={hostRef} className="pointer-events-none absolute inset-0 z-[15]" data-testid="damage-dolls" aria-hidden="true">
      <canvas ref={canvasRef} className={`absolute inset-0 h-full w-full ${shown.length ? '' : 'hidden'}`} />
      {shown.map((d) => (
        <span key={d.id} data-testid="damage-doll" data-character-id={d.characterId} data-hits={d.hits.map((h) => `${h.part}:${h.kind}:${h.severity}:${h.amount}${h.wound ? ':wound' : ''}`).join(' ')} />
      ))}
    </div>
  );
}
