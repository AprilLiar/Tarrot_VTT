import { useCallback, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useSetting } from '../../lib/settings.js';
import { TAU, glow, star } from '../../lib/draw2d.js';
import { circleOf } from '../../../../shared/spells.js';
import { ETHER_FULL, ETHER_RATE } from '../../../../shared/ether.js';
import { useT } from '../../i18n.jsx';

// Stone Balancing (see the README): the orb with a Circle's free Ether, pouring it into stones, and the motes that fly between them. While
// Ether is poured the amount lives in `live` (a ref the animations read every frame), and the scheme gets it on whole steps and on release:
// the Editor is not drawn again 60 times a second.

const HOLD_WAIT = 380; // ms an arrow is held before it repeats
const HOLD_EVERY = 70;

// -> { live, begin(id), step(id, d), end(), left(circle) }. `live.current`: { id, value } while a stone is being changed.
export function useEtherPour(scheme, setScheme) {
  const live = useRef({ id: null, value: 0 });
  const latest = useRef(null);
  latest.current = { scheme, setScheme };
  const timers = useRef({ frame: 0, wait: 0, every: 0 });

  const left = useCallback((circle) => {
    const { id, value } = live.current;
    return latest.current.scheme.stones.reduce((n, s) => (circleOf(s) === circle ? n - (s.id === id ? value : (s.ether ?? 0)) : n), ETHER_FULL);
  }, []);
  // The most a stone may hold: what the others of its Circle leave.
  const room = (id) => {
    const all = latest.current.scheme.stones;
    const circle = circleOf(all.find((s) => s.id === id));
    return all.reduce((n, s) => (s.id !== id && circleOf(s) === circle ? n - (s.ether ?? 0) : n), ETHER_FULL);
  };
  const commit = (id, ether) => {
    const now = latest.current;
    if ((now.scheme.stones.find((s) => s.id === id)?.ether ?? 0) === ether) return;
    now.setScheme({ ...now.scheme, stones: now.scheme.stones.map((s) => (s.id === id ? { ...s, ether } : s)) });
  };

  const end = useCallback(() => {
    const q = timers.current;
    cancelAnimationFrame(q.frame);
    clearTimeout(q.wait);
    clearInterval(q.every);
    const { id, value } = live.current;
    if (id == null) return;
    live.current = { id: null, value: 0 };
    if (latest.current.scheme.stones.some((s) => s.id === id)) commit(id, Math.min(room(id), Math.round(value)));
  }, []);

  const begin = (id) => {
    end();
    live.current = { id, value: latest.current.scheme.stones.find((s) => s.id === id)?.ether ?? 0 };
    let last = performance.now();
    const pour = (now) => {
      const before = live.current.value;
      const value = Math.min(room(id), before + (ETHER_RATE * Math.min(250, now - last)) / 1000);
      last = now;
      live.current = { id, value };
      // Each full step changes the stone's rune, so the Fine Tuning beside it follows while pouring.
      if (Math.floor(value / 20) > Math.floor(before / 20)) commit(id, Math.floor(value));
      timers.current.frame = requestAnimationFrame(pour);
    };
    timers.current.frame = requestAnimationFrame(pour);
  };

  const step = (id, d) => {
    end();
    live.current = { id, value: latest.current.scheme.stones.find((s) => s.id === id)?.ether ?? 0, pouring: false };
    const one = () => {
      live.current = { id, value: Math.max(0, Math.min(room(id), live.current.value + d)), pouring: false };
    };
    one();
    timers.current.wait = setTimeout(() => {
      timers.current.every = setInterval(one, HOLD_EVERY);
    }, HOLD_WAIT);
  };

  // Letting go anywhere ends it, and so does leaving the page.
  useEffect(() => {
    const names = ['pointerup', 'pointercancel', 'blur', 'keyup'];
    names.forEach((n) => window.addEventListener(n, end));
    return () => {
      names.forEach((n) => window.removeEventListener(n, end));
      const q = timers.current;
      cancelAnimationFrame(q.frame);
      clearTimeout(q.wait);
      clearInterval(q.every);
      live.current = { id: null, value: 0 };
    };
  }, [end]);

  return { live, begin, step, end, left };
}

// The liquid of a stone of radius `r` holding `pct`: its surface is a wave. `line`: only the surface.
export function liquidPath(r, pct, t = 0, amp = 2, line = false) {
  const top = r - (2 * r * pct) / 100;
  const a = amp * Math.min(1, pct / 12, (100 - pct) / 8 + 0.15);
  let d = '';
  for (let x = -r; x <= r; x += r / 6) d += `${d ? 'L' : 'M'}${x.toFixed(1)} ${(top + Math.sin(x * 0.14 + t * 2.6) * a + Math.sin(x * 0.08 - t * 1.7) * a * 0.7).toFixed(2)}`;
  return line ? d : `${d}L${r} ${r}L${-r} ${r}Z`;
}

// The orb: a glass ball in a gold ring, holding the Ether of a Circle not yet in its stones. `level()` is asked every frame.
const SIZE = 104;
const C = 156;
const R = 112;
const BUBBLES = Array.from({ length: 16 }, (_, i) => ({ x: Math.sin(i * 12.9) * 0.95, s: 0.12 + ((i * 37) % 22) / 100, p: ((i * 61) % 100) / 100, r: 1.6 + ((i * 17) % 30) / 10 }));
const SWIRLS = Array.from({ length: 7 }, (_, i) => ({ a: i * 2.4, d: 0.15 + ((i * 29) % 60) / 100, s: (0.25 + ((i * 13) % 45) / 100) * (i % 2 ? 1 : -1), r: 30 + ((i * 23) % 32) }));

function drawOrb(o, t, pct, number, open, busy) {
  const p = pct / 100;
  o.clearRect(0, 0, C * 2, C * 2);
  if (open) glow(o, C, C, 155, '#b06bff', 0.7 + 0.15 * Math.sin(t * 3));
  const ring = o.createLinearGradient(40, 30, 270, 290);
  ring.addColorStop(0, '#fff0b8');
  ring.addColorStop(0.45, '#b98a35');
  ring.addColorStop(1, '#5b3d14');
  o.beginPath();
  o.arc(C, C, R + 11, 0, TAU);
  o.lineWidth = 13;
  o.strokeStyle = '#1b1016';
  o.stroke();
  o.lineWidth = 9;
  o.strokeStyle = ring;
  o.stroke();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    const x = C + Math.cos(a) * (R + 11);
    const y = C + Math.sin(a) * (R + 11);
    star(o, x, y, 17, 4, 0.45, a, '#1b1016');
    star(o, x, y, 13, 4, 0.45, a, '#f0cd76');
  }
  o.save();
  o.beginPath();
  o.arc(C, C, R, 0, TAU);
  o.clip();
  const glass = o.createRadialGradient(C - 30, C - 40, 10, C, C, R);
  glass.addColorStop(0, '#33263f');
  glass.addColorStop(1, '#0c0811');
  o.fillStyle = glass;
  o.fillRect(0, 0, C * 2, C * 2);
  if (p > 0.003) {
    const y = C + R - 2 * R * p;
    const amp = (busy ? 10 : 5.5) * Math.min(1, p * 9, (1 - p) * 9 + 0.25);
    const wave = (q, k, close = true) => {
      o.beginPath();
      if (close) o.moveTo(C - R, C * 2);
      for (let x = -R; x <= R; x += 7) o.lineTo(C + x, y + Math.sin(x * 0.035 * k + t * 2.1 + q) * amp + Math.sin(x * 0.02 - t * 1.5 + q * 2) * amp * 0.6);
      if (close) {
        o.lineTo(C + R, C * 2);
        o.closePath();
      }
    };
    wave(2, 1.2);
    o.fillStyle = '#6a37a6';
    o.fill();
    wave(0, 1);
    const liquid = o.createLinearGradient(0, y, 0, C + R);
    liquid.addColorStop(0, '#c18cf5');
    liquid.addColorStop(0.3, '#8d4fd0');
    liquid.addColorStop(1, '#34175f');
    o.fillStyle = liquid;
    o.fill();
    o.save();
    o.clip();
    for (const s of SWIRLS) {
      const a = s.a + t * s.s;
      glow(o, C + Math.cos(a) * R * s.d, C + R * 0.2 + Math.sin(a * 1.3) * R * s.d * 0.8, s.r, '#d58bff', 0.34);
    }
    o.strokeStyle = 'rgba(243,225,255,.65)';
    o.lineWidth = 1.6;
    for (const b of BUBBLES) {
      const k = (b.p + t * b.s) % 1;
      o.beginPath();
      o.arc(C + b.x * R * 0.72 + Math.sin(t * 3 + b.p * 9) * 5, C + R - k * 2 * R * p, b.r * (0.6 + k * 0.5), 0, TAU);
      o.stroke();
    }
    o.restore();
    wave(0, 1, false);
    o.lineWidth = 3;
    o.strokeStyle = 'rgba(245,228,255,.85)';
    o.stroke();
  }
  const shade = o.createRadialGradient(C, C, R * 0.55, C, C, R);
  shade.addColorStop(0, 'rgba(0,0,0,0)');
  shade.addColorStop(1, 'rgba(4,0,10,.78)');
  o.fillStyle = shade;
  o.fillRect(0, 0, C * 2, C * 2);
  o.save();
  o.translate(C - 36, C - 56);
  o.rotate(-0.55);
  o.scale(1, 0.52);
  const shine = o.createRadialGradient(0, 0, 2, 0, 0, 48);
  shine.addColorStop(0, 'rgba(255,255,255,.85)');
  shine.addColorStop(1, 'rgba(255,255,255,0)');
  o.fillStyle = shine;
  o.fillRect(-50, -50, 100, 100);
  o.restore();
  o.lineWidth = 5;
  o.lineCap = 'round';
  o.strokeStyle = 'rgba(255,255,255,.22)';
  o.beginPath();
  o.arc(C, C, R - 11, 0.35, 1.25);
  o.stroke();
  o.restore();
  o.font = '800 58px system-ui, sans-serif';
  o.textAlign = 'center';
  o.textBaseline = 'middle';
  o.lineJoin = 'round';
  o.lineWidth = 11;
  o.strokeStyle = '#1a0d26';
  o.strokeText(`${number}%`, C, C + 4);
  o.fillStyle = '#fff';
  o.fillText(`${number}%`, C, C + 4);
}

export function EtherOrb({ level, committed, open, live, onClick }) {
  const t = useT();
  const [motion] = useSetting('motion');
  const canvas = useRef(null);
  const ask = useRef(level);
  ask.current = level;
  const shown = useRef(committed);
  useEffect(() => {
    const o = canvas.current.getContext('2d');
    let frame = 0;
    let last = performance.now();
    let drawn = '';
    let seen = true;
    const tick = (now) => {
      const target = ask.current();
      shown.current += (target - shown.current) * (motion === 'off' ? 1 : Math.min(1, ((now - last) / 1000) * 7));
      last = now;
      const time = motion === 'off' ? 0 : now / 1000;
      const key = `${time}:${shown.current.toFixed(1)}`;
      if (seen && key !== drawn) drawOrb(o, time, shown.current, Math.round(target), open, live.current.id != null);
      drawn = key;
      frame = requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver((e) => {
      seen = e[e.length - 1].isIntersecting;
    });
    io.observe(canvas.current);
    frame = requestAnimationFrame(tick);
    return () => {
      io.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [motion, open, live]);
  return (
    <button type="button" className="shrink-0 rounded-full" style={{ width: SIZE, height: SIZE }} data-testid="ether-orb" data-left={committed} data-ether-orb aria-pressed={open} aria-label={t('Ether Dispersion: {n}% in the orb', { n: committed })} title={t('Ether Dispersion')} onClick={onClick}>
      <canvas ref={canvas} width={C * 2} height={C * 2} style={{ width: SIZE, height: SIZE }} />
    </button>
  );
}

// Motes of Ether streaming from the orb to the stone being filled (over the whole page: the two can stand far apart).
export function EtherStream({ live, left }) {
  const [motion] = useSetting('motion');
  const canvas = useRef(null);
  useEffect(() => {
    if (motion === 'off') return undefined;
    const el = canvas.current;
    const c = el.getContext('2d');
    let motes = [];
    let frame = 0;
    let last = performance.now();
    let dirty = false;
    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const { id } = live.current;
      const stone = id == null ? null : document.querySelector(`[data-testid="scheme"] [data-id="${CSS.escape(id)}"][data-testid="scheme-stone"]`);
      if (stone && live.current.pouring !== false && left(Number(stone.dataset.circle)) > 0.2) {
        const a = document.querySelector('[data-ether-orb]')?.getBoundingClientRect();
        const b = stone.querySelector('[data-ring]').getBoundingClientRect();
        if (a)
          for (let i = 0; i < (motion === 'subtle' ? 1 : 3); i++)
            motes.push({ k: 0, x0: a.left + a.width * (0.3 + Math.random() * 0.4), y0: a.top + a.height * (0.4 + Math.random() * 0.4), x1: b.left + b.width / 2, y1: b.top + b.height * 0.35, bend: (Math.random() - 0.5) * 130, r: 3 + Math.random() * 6, s: 1.5 + Math.random() * 0.8 });
      }
      motes = motes.filter((m) => (m.k += dt * m.s) < 1);
      if (motes.length || dirty) {
        const d = Math.min(2, window.devicePixelRatio || 1);
        const [w, h] = [window.innerWidth, window.innerHeight];
        if (el.width !== Math.round(w * d) || el.height !== Math.round(h * d)) Object.assign(el, { width: Math.round(w * d), height: Math.round(h * d) });
        c.setTransform(d, 0, 0, d, 0, 0);
        c.clearRect(0, 0, w, h);
        for (const m of motes) {
          const k = m.k * m.k * (3 - 2 * m.k);
          const x = m.x0 + (m.x1 - m.x0) * k + Math.sin(Math.PI * k) * m.bend;
          const y = m.y0 + (m.y1 - m.y0) * k;
          glow(c, x, y, m.r * 2.4, '#c27bff', 0.8);
          c.fillStyle = 'rgba(243,226,255,.9)';
          c.beginPath();
          c.arc(x, y, m.r * 0.36, 0, TAU);
          c.fill();
        }
        dirty = motes.length > 0;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [motion, live, left]);
  return createPortal(<canvas ref={canvas} className="pointer-events-none fixed inset-0 z-50 h-full w-full" aria-hidden="true" />, document.body);
}

// How much of a Circle's Ether is still in the orb, as text that follows while pouring.
export function EtherLeft({ left, circle, committed }) {
  const t = useT();
  const el = useRef(null);
  useEffect(() => {
    let frame = 0;
    let was = null;
    const tick = () => {
      const n = Math.round(left(circle));
      if (n !== was && el.current) el.current.textContent = t('{n}% in the orb', { n });
      was = n;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [left, circle, t]);
  return (
    <span ref={el} className="tabular-nums" data-testid="ether-left">
      {t('{n}% in the orb', { n: committed })}
    </span>
  );
}
