// The damage paperdoll: a body figure that takes a hit. Everything is a pure function of time (a seeded set of shapes per hit), so a hit
// can be drawn on any canvas at any moment. Units are those of the original 1024 x 1536 drawing of the figure ("DU").
import { TAU, clamp, glow } from './draw2d.js';
import { PIC, REGIONS } from './bodyShape.js';
import { PARTS } from '../../../shared/body.js';
import puppet from '../assets/body-puppet.webp';

const PAD = 26; // room round the figure for the gold outline
const K = 0.5; // offscreen pixels per DU
// Where a hit lands on a part, how far the part reaches, and which way is outward (-1 the viewer's left).
const SPOTS = {
  head: { x: 515, y: 150, r: 105, dir: 1 },
  chest: { x: 515, y: 470, r: 165, dir: 1 },
  right_hand: { x: 262, y: 640, r: 135, dir: -1 },
  left_hand: { x: 768, y: 640, r: 135, dir: 1 },
  right_leg: { x: 400, y: 1080, r: 152, dir: -1 },
  left_leg: { x: 630, y: 1080, r: 152, dir: 1 },
};
const COLORS = {
  fire: '#ff8a1f', cold: '#8fe9ff', acid: '#a6e22e', poison: '#b6d94a', lightning: '#ffe14d', sound: '#cf9bff', bludgeoning: '#c9d3e0', slashing: '#f1f5f9',
  piercing: '#dbe4ee', soul: '#b3bfff', decay: '#c79a4b', psychic: '#ff8cc6', true: '#ffffff', none: '#ff5a5a',
};
const POWER = { regular: 1, heavy: 1.3, brutal: 1.65, critical: 2.1 };
const HIT_AT = 0.45; // the hit lands this long after the figure starts to appear
const LENGTH = 3; // seconds in all, with one hit
const AFTER = LENGTH - HIT_AT; // how long the figure stays after its last hit
const CRACK_AT = 0.55; // a wound cracks the part this long after its hit
const APART = 0.35; // hits that come together land this long after each other
const LEAVE = 0.45; // sliding away at the end
const INK = '#17100f';
const seg = (t, a, b) => clamp((t - a) / (b - a));
const out = (t) => 1 - (1 - t) ** 3;
const back = (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
const hump = (t, a, b, c, d) => seg(t, a, b) * (1 - seg(t, c, d));
function rng(seed) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let v = Math.imul(s ^ (s >>> 15), 1 | s);
    v = (v + Math.imul(v ^ (v >>> 7), 61 | v)) ^ v;
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
  };
  return (a = 0, b = 1) => a + next() * (b - a);
}
const many = (n, make) => Array.from({ length: Math.max(1, Math.round(n)) }, (_, i) => make(i));
const mk = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.ceil(w), height: Math.ceil(h) });

// ---- Shapes ---------------------------------------------------------------------------------------------
const poly = (c, pts) => {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
};
// Round, drop or tongue shapes drawn in passes (a dark one first, slightly larger), so neighbours melt into one outlined mass.
function mass(c, list, layers) {
  for (const { grow = 0, size = 1, color, dy = 0 } of layers) {
    c.fillStyle = color;
    c.beginPath();
    for (const o of list) {
      const r = o.r * size + grow;
      if (r <= 0.5) continue;
      if (o.tall) {
        // A tongue of flame: round below, a point above that leans.
        const h = o.r * o.tall * size + grow * 1.6;
        const x = o.x;
        const y = o.y + dy * o.r;
        c.moveTo(x - r, y);
        c.bezierCurveTo(x - r, y - h * 0.45, x + o.lean * 0.3 - r * 0.2, y - h * 0.6, x + o.lean, y - h);
        c.bezierCurveTo(x + o.lean * 0.5 + r * 0.5, y - h * 0.55, x + r, y - h * 0.4, x + r, y);
        c.arc(x, y, r, 0, Math.PI);
      } else {
        c.moveTo(o.x + r, o.y);
        c.arc(o.x, o.y + dy * o.r, r, 0, TAU);
      }
    }
    c.fill();
  }
}
// A drop stretched along its flight.
function drops(c, list, color, edge = INK, shine = null) {
  for (const [grow, fill] of [[5, edge], [0, color]]) {
    c.fillStyle = fill;
    for (const o of list) {
      if (o.r <= 0.5) continue;
      const v = Math.hypot(o.vx, o.vy);
      const a = Math.atan2(o.vy, o.vx);
      const l = o.r * (1 + Math.min(2.2, v / 420)) + grow;
      const r = o.r + grow;
      c.save();
      c.translate(o.x, o.y);
      c.rotate(a);
      c.beginPath();
      c.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
      c.quadraticCurveTo(-l * 0.6, r * 0.8, -l * 1.7, 0);
      c.quadraticCurveTo(-l * 0.6, -r * 0.8, 0, -r);
      c.fill();
      c.restore();
    }
  }
  if (shine) {
    c.fillStyle = shine;
    for (const o of list) {
      c.beginPath();
      c.arc(o.x - o.r * 0.25, o.y - o.r * 0.3, o.r * 0.28, 0, TAU);
      c.fill();
    }
  }
}
// Something thrown: where it is `t` after its start.
const fly = (o, t, g) => ({ x: o.x + o.vx * t, y: o.y + o.vy * t + (g * t * t) / 2, vx: o.vx, vy: o.vy + g * t });
function jag(c, pts, width, color) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineJoin = 'round';
  c.lineCap = 'round';
  poly(c, pts);
  c.stroke();
}
function bolt(R, x0, y0, x1, y1, rough, depth = 5) {
  let pts = [[x0, y0], [x1, y1]];
  let d = Math.hypot(x1 - x0, y1 - y0) * rough;
  for (let i = 0; i < depth; i++) {
    const next = [pts[0]];
    for (let j = 1; j < pts.length; j++) {
      const [a, b] = [pts[j - 1], pts[j]];
      next.push([(a[0] + b[0]) / 2 + R(-d, d), (a[1] + b[1]) / 2 + R(-d, d) * 0.6], b);
    }
    pts = next;
    d *= 0.52;
  }
  return pts;
}
// Branches that grow out of a point: [{ pts, from, to, w }] with the time each starts and ends.
function roots(R, x, y, n, len, depth, spread = TAU) {
  const list = [];
  const grow = (px, py, a, l, w, t0, left) => {
    const pts = [[px, py]];
    const steps = 5;
    for (let i = 0; i < steps; i++) {
      a += R(-0.45, 0.45);
      px += (Math.cos(a) * l) / steps;
      py += (Math.sin(a) * l) / steps;
      pts.push([px, py]);
    }
    const t1 = t0 + 0.28;
    list.push({ pts, from: t0, to: t1, w });
    if (left > 0) for (let i = 0; i < 2; i++) grow(px, py, a + R(-0.9, 0.9), l * R(0.55, 0.8), w * 0.62, t1 - 0.05, left - 1);
  };
  for (let i = 0; i < n; i++) grow(x, y, (i / n) * spread + R(-0.3, 0.3), len * R(0.7, 1.15), 1, R(0, 0.08), depth);
  return list;
}
function drawRoots(c, list, t, width, color) {
  c.strokeStyle = color;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (const b of list) {
    const k = seg(t, b.from, b.to) * (b.pts.length - 1);
    if (k <= 0) continue;
    c.lineWidth = width * b.w;
    c.beginPath();
    c.moveTo(...b.pts[0]);
    for (let i = 1; i <= Math.ceil(k); i++) {
      const f = Math.min(1, k - (i - 1));
      const [a, q] = [b.pts[i - 1], b.pts[i]];
      c.lineTo(a[0] + (q[0] - a[0]) * f, a[1] + (q[1] - a[1]) * f);
    }
    c.stroke();
  }
}
const spray = (R, P, n, v, life, r, a0 = 0, a1 = TAU) =>
  many(n, () => {
    const a = R(a0, a1);
    const s = v * R(0.35, 1);
    return { x: P.x + R(-0.15, 0.15) * P.r, y: P.y + R(-0.15, 0.15) * P.r, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: life * R(0.6, 1), r: R(r * 0.45, r), b: R(0, 0.05), spin: R(-9, 9), a: R(0, TAU) };
  });
const alive = (list, t, g, shrink = true) =>
  list.filter((o) => t > o.b && t < o.b + o.life).map((o) => ({ ...o, ...fly(o, t - o.b, g), r: o.r * (shrink ? 1 - ((t - o.b) / o.life) ** 2 : 1), a: o.a + o.spin * (t - o.b), age: (t - o.b) / o.life }));
function chunks(c, list, fill, light, edge = INK) {
  for (const o of list) {
    c.save();
    c.translate(o.x, o.y);
    c.rotate(o.a);
    poly(c, [[-o.r, -o.r * 0.5], [o.r * 0.2, -o.r], [o.r, o.r * 0.2], [-o.r * 0.1, o.r * 0.9]]);
    c.closePath();
    c.lineWidth = 9;
    c.lineJoin = 'round';
    c.strokeStyle = edge;
    c.stroke();
    c.fillStyle = fill;
    c.fill();
    poly(c, [[-o.r, -o.r * 0.5], [o.r * 0.2, -o.r], [0, 0]]);
    c.closePath();
    c.fillStyle = light;
    c.fill();
    c.restore();
  }
}
function star(c, x, y, r, points, inner, rot, color, edge = 0) {
  c.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const q = i % 2 ? r * inner : r * (i % 4 ? 0.78 : 1);
    const a = rot + (i / (points * 2)) * TAU;
    c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  c.closePath();
  if (edge) {
    c.lineWidth = edge;
    c.lineJoin = 'round';
    c.strokeStyle = INK;
    c.stroke();
  }
  c.fillStyle = color;
  c.fill();
}
const BLOOD = '#c81e2b';

// ---- One effect per damage type ---------------------------------------------------------------------------
// Each gets (R, P, E, N): random numbers, the spot, the power (1 to 2.1) and how many shapes to use, and returns painters, all given the
// time since the hit: `skin` (kept to the part), `body` (kept to the figure), `under`, `over`, `warp` (slices of the figure pushed
// sideways), `push` (the whole figure moved) and `flash` (the figure whitened, 0 to 1).
const EFFECTS = {
  fire(R, P, E, N) {
    const tongues = many(26 * N * E, () => ({ x: P.x + R(-1, 1) * P.r * 0.85, y: P.y + R(-0.35, 1) * P.r * 0.9, b: R(0.02, 1.55), life: R(0.38, 0.72), r: P.r * R(0.2, 0.4) * (0.75 + E * 0.25), up: R(170, 330) * (0.7 + E * 0.3), w: R(0, 9), tall: R(2.2, 3.4) }));
    const embers = many(34 * N * E, () => ({ x: P.x + R(-1, 1) * P.r, y: P.y + R(-0.5, 0.8) * P.r, vx: R(-90, 90), vy: -R(260, 620), life: R(0.6, 1.4), b: R(0, 1.2), r: R(4, 9), spin: 0, a: R(0, 9) }));
    const smoke = many(9 * N * E, () => ({ x: P.x + R(-1, 1) * P.r * 0.7, y: P.y - P.r * 0.4, vx: R(-40, 40), vy: -R(170, 280), life: R(0.9, 1.3), b: R(0.5, 1.2), r: P.r * R(0.22, 0.42), spin: 0, a: 0 }));
    const cracks = roots(R, P.x, P.y, 6, P.r * 0.8, 1);
    return {
      skin(c, t) {
        c.fillStyle = `rgba(28,12,8,${0.8 * seg(t, 0.15, 0.9)})`;
        c.fillRect(0, 0, 1030, 1540);
        c.globalAlpha = 0.65 + 0.35 * Math.sin(t * 22);
        drawRoots(c, cracks, t - 0.2, 15, '#e2440c');
        drawRoots(c, cracks, t - 0.2, 6, '#ffd166');
      },
      under(c, t) {
        glow(c, P.x, P.y, P.r * (2.4 + E), '#ff6a13', 0.75 * hump(t, 0, 0.1, 1.6, 2.2) * (0.85 + 0.15 * Math.sin(t * 31)));
      },
      over(c, t) {
        for (const o of alive(smoke, t, 0, false)) mass(c, [{ ...o, r: o.r * (0.5 + o.age) }], [{ color: `rgba(38,28,30,${0.5 * (1 - o.age)})` }]);
        const list = tongues.filter((o) => t > o.b && t < o.b + o.life).map((o) => {
          const k = (t - o.b) / o.life;
          const s = Math.sin(Math.PI * Math.min(1, k * 1.15 + 0.12));
          return { x: o.x + Math.sin(t * 7 + o.w) * 12, y: o.y - o.up * k * o.life, r: o.r * s, tall: o.tall, lean: Math.sin(t * 9 + o.w) * o.r * 0.7 };
        });
        mass(c, list, [{ grow: 8, color: '#3a0d06' }, { color: '#e8400c' }, { size: 0.72, color: '#ff9417' }, { size: 0.42, color: '#ffe27a', dy: 0.12 }]);
        for (const o of alive(embers, t, 0)) {
          c.fillStyle = o.age < 0.5 ? '#ffd166' : '#ff7a1a';
          c.fillRect(o.x + Math.sin(t * 8 + o.a) * 18 - o.r / 2, o.y - o.r / 2, o.r, o.r);
        }
        glow(c, P.x, P.y, P.r * 2.2 * E * seg(t, 0, 0.12), '#ffb347', 1 - seg(t, 0.04, 0.4));
      },
    };
  },

  cold(R, P, E, N) {
    const spikes = many(7 + 5 * E, (i) => ({ a: (i / (7 + 5 * E)) * TAU + R(-0.2, 0.2), l: P.r * R(0.75, 1.25) * (0.75 + E * 0.25), w: P.r * R(0.13, 0.24), b: R(0, 0.12), s: R(0, 1) })).sort((a, b) => Math.sin(a.a) - Math.sin(b.a));
    const shards = many(26 * N * E, () => ({ x: P.x + R(-1, 1) * P.r * 0.9, y: P.y + R(-1, 0.8) * P.r * 0.9, vx: R(-330, 330) * E * 0.7, vy: -R(20, 420), life: R(0.5, 0.95), b: 1.35 + R(0, 0.06), r: R(9, 24), spin: R(-8, 8), a: R(0, 6) }));
    const mist = many(12 * N, () => ({ x: P.x + R(-1.2, 1.2) * P.r, y: P.y + R(-0.2, 1) * P.r, vx: R(-60, 60), vy: R(10, 70), life: R(1, 1.8), b: R(0, 0.6), r: P.r * R(0.35, 0.7), spin: 0, a: 0 }));
    const veins = roots(R, P.x, P.y, 9, P.r * 0.75, 2);
    return {
      body(c, t) {
        const r = P.r * (2 + E * 0.4) * out(seg(t, 0, 0.55));
        if (r < 2) return;
        const g = c.createRadialGradient(P.x, P.y, 0, P.x, P.y, r);
        g.addColorStop(0, 'rgba(190,240,255,.95)');
        g.addColorStop(0.6, 'rgba(110,200,245,.75)');
        g.addColorStop(1, 'rgba(90,180,240,0)');
        c.globalAlpha = 1 - 0.55 * seg(t, 1.35, 1.9);
        c.fillStyle = g;
        c.fillRect(0, 0, 1030, 1540);
        drawRoots(c, veins, t * 1.5, 9, '#f4fdff');
      },
      under(c, t) {
        glow(c, P.x, P.y, P.r * (2 + E), '#58c7ff', 0.6 * hump(t, 0, 0.15, 1.3, 1.9));
      },
      over(c, t) {
        if (t < 1.37)
          for (const s of spikes) {
            const k = back(seg(t, s.b, s.b + 0.2));
            if (k <= 0) continue;
            const l = s.l * k;
            const [dx, dy] = [Math.cos(s.a), Math.sin(s.a)];
            const [bx, by] = [P.x + dx * P.r * 0.12, P.y + dy * P.r * 0.12];
            const [nx, ny] = [-dy * s.w, dx * s.w];
            const tip = [bx + dx * l, by + dy * l];
            const mid = [bx + dx * l * 0.35, by + dy * l * 0.35];
            const L = [mid[0] + nx, mid[1] + ny];
            const Q = [mid[0] - nx, mid[1] - ny];
            poly(c, [[bx, by], L, tip, Q]);
            c.closePath();
            c.lineJoin = 'round';
            c.lineWidth = 12;
            c.strokeStyle = '#0f2a44';
            c.stroke();
            c.fillStyle = '#5fc4f2';
            c.fill();
            const lit = nx + ny < 0 ? L : Q;
            poly(c, [[bx, by], lit, tip]);
            c.closePath();
            c.fillStyle = '#d8f6ff';
            c.fill();
          }
        for (const o of alive(mist, t, 0, false)) mass(c, [{ ...o, r: o.r * (0.6 + o.age * 0.6) }], [{ color: `rgba(214,242,255,${0.2 * Math.sin(Math.PI * o.age)})` }]);
        chunks(c, alive(shards, t, 1500), '#6fcdf5', '#e6faff', '#0f2a44');
        glow(c, P.x, P.y, P.r * 2, '#c9f4ff', hump(t, 1.3, 1.36, 1.38, 1.6));
      },
    };
  },

  acid(R, P, E, N) {
    const splash = spray(R, P, 26 * N * E, 720 * (0.7 + E * 0.3), 0.9, 21, -Math.PI, 0);
    const blob = many(9, () => ({ x: P.x + R(-0.7, 0.7) * P.r, y: P.y + R(-0.5, 0.4) * P.r, r: P.r * R(0.25, 0.45) }));
    const runs = many(5 + 3 * E, () => ({ x: P.x + R(-0.85, 0.85) * P.r, y: P.y - R(0, 0.3) * P.r, w: R(11, 25), len: P.r * R(1.2, 2.6) * (0.7 + E * 0.35), b: R(0.05, 0.5) }));
    const holes = many(10 * E, () => ({ x: P.x + R(-0.9, 0.9) * P.r, y: P.y + R(-0.8, 1) * P.r, r: P.r * R(0.08, 0.24), b: R(0.35, 1.2) }));
    const bubbles = many(22 * N * E, () => ({ x: P.x + R(-0.9, 0.9) * P.r, y: P.y + R(-0.4, 0.9) * P.r, vx: R(-25, 25), vy: -R(80, 220), life: R(0.4, 0.8), b: R(0.15, 1.6), r: R(7, 19), spin: 0, a: 0 }));
    const fumes = many(10 * N, () => ({ x: P.x + R(-0.8, 0.8) * P.r, y: P.y - P.r * 0.3, vx: R(-45, 45), vy: -R(140, 260), life: R(0.8, 1.3), b: R(0.3, 1.2), r: P.r * R(0.2, 0.38), spin: 0, a: 0 }));
    return {
      body(c, t) {
        const k = seg(t, 0, 0.1);
        const gone = 1 - seg(t, 1.7, 2.2);
        const list = blob.map((o) => ({ ...o, r: o.r * back(k) * gone }));
        const pour = runs.map((o) => ({ ...o, l: o.len * out(seg(t, o.b, o.b + 1.1)) }));
        for (const [g, col] of [[7, '#26380a'], [0, '#8fd11c']]) {
          mass(c, list, [{ grow: g, color: col }]);
          c.strokeStyle = col;
          c.lineCap = 'round';
          for (const o of pour) {
            if (o.l < 2) continue;
            c.lineWidth = (o.w + g * 2) * gone;
            c.beginPath();
            c.moveTo(o.x, o.y);
            c.lineTo(o.x, o.y + o.l);
            c.stroke();
            mass(c, [{ x: o.x, y: o.y + o.l, r: o.w * 0.75 * gone }], [{ grow: g, color: col }]);
          }
        }
        c.strokeStyle = 'rgba(240,255,170,.85)';
        for (const o of pour) {
          if (o.l < 12) continue;
          c.lineWidth = o.w * 0.24 * gone;
          c.beginPath();
          c.moveTo(o.x - o.w * 0.2, o.y + 6);
          c.lineTo(o.x - o.w * 0.2, o.y + o.l * 0.8);
          c.stroke();
        }
        for (const o of holes) mass(c, [{ ...o, r: o.r * out(seg(t, o.b, o.b + 0.35)) }], [{ grow: 5 * seg(t, o.b, o.b + 0.2), color: '#d7f56a' }, { color: '#1b2408' }]);
      },
      under(c, t) {
        glow(c, P.x, P.y, P.r * (1.8 + E * 0.8), '#7fc010', 0.55 * hump(t, 0, 0.1, 1.6, 2.2));
      },
      over(c, t) {
        for (const o of alive(fumes, t, 0, false)) mass(c, [{ ...o, r: o.r * (0.5 + o.age) }], [{ color: `rgba(188,214,96,${0.34 * (1 - o.age)})` }]);
        drops(c, alive(splash, t, 1700), '#9be024', '#26380a', '#f3ffc4');
        for (const o of alive(bubbles, t, 0, false)) {
          const r = o.r * Math.min(1, o.age * 3);
          c.lineWidth = o.age > 0.88 ? 3 : 6;
          c.strokeStyle = '#26380a';
          c.fillStyle = 'rgba(180,236,60,.75)';
          c.beginPath();
          c.arc(o.x, o.y, o.age > 0.88 ? r * 1.5 : r, 0, TAU);
          if (o.age <= 0.88) c.fill();
          c.stroke();
        }
      },
    };
  },

  poison(R, P, E, N) {
    const veins = roots(R, P.x, P.y, 5 + Math.round(E * 2), P.r * 0.95 * (0.8 + E * 0.25), 3);
    const cloud = many(17 * N * E, (i) => ({ x: P.x + R(-0.6, 0.6) * P.r, y: P.y + R(-0.5, 0.6) * P.r, vx: R(-1, 1) * 130 * E, vy: -R(10, 150), life: R(1, 1.7), b: R(0, 0.5), r: P.r * R(0.25, 0.5), spin: 0, a: R(0, 6), alt: i % 3 === 0 }));
    const motes = many(20 * N * E, () => ({ x: P.x + R(-1.2, 1.2) * P.r, y: P.y + R(-0.6, 1) * P.r, vx: R(-30, 30), vy: -R(60, 190), life: R(0.7, 1.2), b: R(0.2, 1.2), r: R(5, 13), spin: 0, a: 0 }));
    return {
      skin(c, t) {
        c.fillStyle = `rgba(96,122,22,${hump(t, 0, 0.5, 1.8, 2.4) * (0.5 + 0.14 * Math.sin(t * 9))})`;
        c.fillRect(0, 0, 1030, 1540);
      },
      body(c, t) {
        const beat = 1 + 0.25 * Math.max(0, Math.sin(t * 9));
        drawRoots(c, veins, t * 0.85, 24 * beat, 'rgba(154,60,190,.55)');
        drawRoots(c, veins, t * 0.85, 13 * beat, '#2a1238');
        drawRoots(c, veins, t * 0.85, 5, '#c3f04a');
      },
      under(c, t) {
        glow(c, P.x, P.y, P.r * (1.8 + E * 0.8), '#7a3aa8', 0.6 * hump(t, 0, 0.2, 1.6, 2.2));
      },
      over(c, t) {
        const now = alive(cloud, t, 0, false).map((o) => ({ ...o, x: o.x + Math.sin(t * 2 + o.a) * 20, r: o.r * Math.sin(Math.PI * Math.min(1, o.age * 0.85 + 0.15)) }));
        c.save();
        c.globalAlpha *= 0.62;
        for (const alt of [false, true]) mass(c, now.filter((o) => o.alt === alt), alt ? [{ grow: 6, color: '#2b1238' }, { color: '#7d3fa6' }, { size: 0.6, color: '#a765cf', dy: -0.22 }] : [{ grow: 6, color: '#2f3a0d' }, { color: '#87a62b' }, { size: 0.62, color: '#b9d750', dy: -0.22 }]);
        c.restore();
        for (const o of alive(motes, t, 0)) mass(c, [o], [{ grow: 4, color: '#2f3a0d' }, { color: '#d3f36b' }]);
      },
    };
  },

  lightning(R, P, E, N) {
    const strikes = [0, 0.24, 0.5, 0.72].slice(0, Math.round(1 + E)).map((at) => ({ at, x: P.x + R(-260, 260), seed: R(1, 1e6) }));
    const sparks = strikes.flatMap((s) => spray(R, P, 15 * N * E, 900, 0.55, 9).map((o) => ({ ...o, b: s.at + o.b })));
    const burn = roots(R, P.x, P.y, 6, P.r * 0.7, 3);
    const line = (c, pts, w) => {
      jag(c, pts, w * 4.4, 'rgba(255,200,40,.28)');
      jag(c, pts, w * 2.1, '#ffd21f');
      jag(c, pts, w * 0.95, '#fffbe6');
    };
    return {
      body(c, t) {
        drawRoots(c, burn, t * 2, 16, 'rgba(255,214,40,.45)');
        drawRoots(c, burn, t * 2, 6, '#fff3b0');
        c.globalAlpha = 0.5 * (1 - seg(t, 0.9, 1.6));
        c.fillStyle = Math.sin(t * 60) > 0.2 ? '#fff6c8' : 'rgba(255,220,60,.4)';
        c.fillRect(0, 0, 1030, 1540);
      },
      flash: (t) => Math.max(...strikes.map((s) => hump(t, s.at, s.at + 0.01, s.at + 0.05, s.at + 0.18))),
      push: (t) => (t < 1.3 ? [Math.sin(t * 95) * 9 * E * (1 - t / 1.3), Math.cos(t * 83) * 5 * E * (1 - t / 1.3)] : [0, 0]),
      under(c, t) {
        for (const s of strikes) glow(c, P.x, P.y, P.r * (3 + E), '#ffd84a', hump(t, s.at, s.at + 0.02, s.at + 0.06, s.at + 0.4));
      },
      over(c, t) {
        const frame = Math.floor(t * 26);
        for (const s of strikes) {
          if (t < s.at || t > s.at + 0.19) continue;
          const q = rng(s.seed + frame * 7919);
          const pts = bolt(q, s.x, -190, P.x, P.y, 0.13, 6);
          line(c, pts, 10 * (0.7 + E * 0.35));
          for (let i = 0; i < 1 + E * 2; i++) {
            const from = pts[Math.floor(q(0.25, 0.85) * pts.length)];
            line(c, bolt(q, from[0], from[1], from[0] + q(-240, 240), from[1] + q(60, 260), 0.16, 4), 4.5);
          }
        }
        if (t < 1.75) {
          const q = rng(frame * 104729 + 7);
          for (let i = 0; i < 2 + E * 1.5; i++) {
            if (q() > 1.15 - t * 0.45) continue;
            const a = q(0, TAU);
            const b = a + q(0.8, 2.6);
            line(c, bolt(q, P.x + Math.cos(a) * P.r, P.y + Math.sin(a) * P.r, P.x + Math.cos(b) * P.r * 1.15, P.y + Math.sin(b) * P.r * 1.15, 0.2, 4), 4);
          }
        }
        for (const o of alive(sparks, t, 1300)) jag(c, [[o.x, o.y], [o.x - o.vx * 0.028, o.y - o.vy * 0.028]], o.r * 0.8, '#fff0a0');
      },
    };
  },

  sound(R, P, E) {
    const rings = many(4 + 3 * E, (i) => ({ b: i * 0.15, k: Math.round(R(7, 12)), a: R(0, 6) }));
    return {
      warp: (y, t) => 34 * E * Math.exp(-t * 1.7) * Math.sin(y * 0.034 - t * 46) * Math.exp(-(((y - P.y) / 420) ** 2)),
      skin(c, t) {
        c.fillStyle = `rgba(150,80,220,${0.55 * Math.abs(Math.sin(t * 13)) * (1 - seg(t, 0.8, 2))})`;
        c.fillRect(0, 0, 1030, 1540);
      },
      under(c, t) {
        glow(c, P.x, P.y, P.r * (2 + E), '#a45cff', 0.65 * (1 - seg(t, 0.5, 1.9)) * seg(t, 0, 0.04));
      },
      over(c, t) {
        for (const o of rings) {
          const k = seg(t, o.b, o.b + 0.95);
          if (k <= 0 || k >= 1) continue;
          const r = P.r * (0.25 + (2.1 + E * 0.8) * out(k));
          for (const [w, col] of [[26 * (1 - k) + 9, `rgba(36,14,60,${0.85 * (1 - k)})`], [17 * (1 - k) + 3, `rgba(${k < 0.4 ? '236,214,255' : '190,126,255'},${1 - k})`]]) {
            c.lineWidth = w;
            c.strokeStyle = col;
            c.beginPath();
            for (let i = 0; i <= 80; i++) {
              const a = (i / 80) * TAU;
              const q = r + Math.sin(a * o.k + t * 26 + o.a) * 11 * E * (1 - k);
              c.lineTo(P.x + Math.cos(a) * q, P.y + Math.sin(a) * q * 0.92);
            }
            c.closePath();
            c.stroke();
          }
        }
      },
    };
  },

  bludgeoning(R, P, E, N) {
    const rock = spray(R, P, 15 * N * E, 820, 0.85, 25);
    const dust = many(20 * N, (i) => {
      const a = (i / (20 * N)) * TAU;
      return { x: P.x, y: P.y, vx: Math.cos(a) * 330 * E * R(0.6, 1), vy: Math.sin(a) * 260 * E * R(0.6, 1), life: R(0.5, 0.9), b: 0.02, r: P.r * R(0.2, 0.36), spin: 0, a: 0 };
    });
    const cracks = roots(R, P.x, P.y, 6 + Math.round(E * 2), P.r * 0.75 * (0.7 + E * 0.3), 1);
    return {
      push: (t) => [P.dir * -46 * E * Math.exp(-5 * t) * Math.cos(t * 17), 12 * E * Math.exp(-6 * t) * Math.sin(t * 25)],
      skin(c, t) {
        const g = c.createRadialGradient(P.x, P.y, 0, P.x, P.y, P.r * 1.25);
        const k = seg(t, 0.05, 0.6);
        g.addColorStop(0, `rgba(58,20,84,${0.85 * k})`);
        g.addColorStop(0.55, `rgba(126,40,96,${0.6 * k})`);
        g.addColorStop(1, 'rgba(150,120,40,0)');
        c.fillStyle = g;
        c.fillRect(0, 0, 1030, 1540);
      },
      body(c, t) {
        drawRoots(c, cracks, t * 4, 15, INK);
      },
      over(c, t) {
        for (const o of alive(dust, t, 0, false)) mass(c, [{ ...o, r: o.r * (0.6 + o.age * 0.8) }], [{ color: `rgba(206,196,184,${0.55 * (1 - o.age)})` }]);
        chunks(c, alive(rock, t, 1900), '#7d8796', '#c4ccd8');
        const k = seg(t, 0, 0.07);
        const a = 1 - seg(t, 0.13, 0.34);
        if (a > 0 && k > 0) {
          c.save();
          c.globalAlpha *= a;
          star(c, P.x, P.y, P.r * (1.25 + E * 0.5) * k, 9, 0.42, 0.2, '#ffcf3f', 18);
          star(c, P.x, P.y, P.r * (0.85 + E * 0.34) * k, 9, 0.42, 0.2, '#fff7e0');
          c.restore();
        }
      },
    };
  },

  slashing(R, P, E, N) {
    const n = Math.round(clamp(E * 1.45, 1, 3));
    const cuts = many(n, (i) => {
      const a = [-0.75, 0.62, -0.1][i] * P.dir + (P.dir < 0 ? Math.PI : 0);
      return { at: i * 0.17, a, l: P.r * (1.5 + E * 0.35), dx: R(-0.12, 0.12) * P.r, dy: [0, -0.1, 0.3][i] * P.r };
    });
    const blood = cuts.flatMap((q) => spray(R, { ...P, x: P.x + q.dx, y: P.y + q.dy }, 13 * N * E, 900, 0.8, 17, q.a - 0.42, q.a + 0.42).map((o) => ({ ...o, b: q.at + 0.05 + o.b })));
    // A lens between two ends, `w` thick, bowed by `bow`.
    const lens = (c, q, l, w, bow, from = 0, to = 1) => {
      c.save();
      c.translate(P.x + q.dx, P.y + q.dy);
      c.rotate(q.a);
      const [a, b] = [-l + 2 * l * from, -l + 2 * l * to];
      const m = (a + b) / 2;
      c.beginPath();
      c.moveTo(a, bow * 0.4);
      c.quadraticCurveTo(m, -bow - w, b, bow * 0.4);
      c.quadraticCurveTo(m, -bow + w, a, bow * 0.4);
      c.fill();
      c.restore();
    };
    return {
      body(c, t) {
        for (const q of cuts) {
          const k = out(seg(t, q.at + 0.04, q.at + 0.22));
          if (k <= 0) continue;
          c.fillStyle = INK;
          lens(c, q, P.r * 1.12, 30 * k + 7, 14);
          c.fillStyle = BLOOD;
          lens(c, q, P.r * 1.05, 24 * k, 14);
          c.fillStyle = '#ff6b6b';
          lens(c, q, P.r * 0.8, 8 * k, 17);
        }
      },
      push: (t) => [P.dir * cuts.reduce((s, q) => s + (t > q.at ? 20 * E * Math.exp(-9 * (t - q.at)) * Math.cos((t - q.at) * 30) : 0), 0), 0],
      over(c, t) {
        drops(c, alive(blood, t, 1700), BLOOD, INK);
        for (const q of cuts) {
          const from = out(seg(t, q.at + 0.07, q.at + 0.3));
          const to = out(seg(t, q.at, q.at + 0.1));
          if (to <= 0 || from >= 0.99) continue;
          c.fillStyle = INK;
          lens(c, q, q.l * 1.04, 44 * (0.7 + E * 0.3) + 12, 60, from, to);
          c.fillStyle = '#a9c4e6';
          lens(c, q, q.l, 44 * (0.7 + E * 0.3), 60, from, to);
          c.fillStyle = '#ffffff';
          lens(c, q, q.l * 0.97, 24 * (0.7 + E * 0.3), 66, from, to);
        }
      },
    };
  },

  piercing(R, P, E, N) {
    const n = Math.round(clamp(E * 1.45, 1, 3));
    const pins = many(n, (i) => ({ at: i * 0.13, a: (P.dir > 0 ? Math.PI : 0) + P.dir * [0.32, -0.12, 0.75][i], x: P.x + [0, 0.34, -0.3][i] * P.r, y: P.y + [0, -0.42, 0.42][i] * P.r }));
    const jets = pins.flatMap((q) =>
      [0.02, 0.72, 0.95, 1.18].flatMap((at, j) => many((j ? 5 : 8) * N * E, () => {
        const a = q.a + R(-0.3, 0.3);
        const v = R(380, 820) * (j ? 0.75 : 1);
        return { x: q.x, y: q.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, life: R(0.4, 0.75), b: q.at + at + R(0, 0.09), r: R(6, 15), spin: 0, a: 0 };
      })),
    );
    return {
      push: (t) => pins.reduce((s, q) => (t > q.at ? [s[0] - Math.cos(q.a) * 26 * E * Math.exp(-8 * (t - q.at)), s[1]] : s), [0, 0]),
      body(c, t) {
        for (const q of pins) {
          const k = out(seg(t, q.at + 0.02, q.at + 0.12));
          mass(c, [{ x: q.x, y: q.y, r: 25 * k * (0.8 + E * 0.2) }], [{ grow: 8 * k, color: INK }, { color: BLOOD }, { size: 0.5, color: '#3d060b' }]);
          const l = P.r * 1.3 * out(seg(t, q.at + 0.7, q.at + 1.6));
          if (l > 3) jag(c, [[q.x + 4, q.y + 16], [q.x + 2, q.y + 16 + l]], 15, BLOOD);
        }
      },
      over(c, t) {
        for (const q of pins) {
          const d = 1100 * (1 - seg(t, q.at - 0.05, q.at + 0.05)) + 1100 * seg(t, q.at + 0.62, q.at + 0.82) ** 2 - 34;
          if (d < 1050) {
            c.save();
            c.translate(q.x + Math.cos(q.a) * d, q.y + Math.sin(q.a) * d);
            c.rotate(q.a);
            const shape = [[0, 0], [130, -24], [520, -17], [520, 17], [130, 24]];
            poly(c, shape);
            c.closePath();
            c.lineWidth = 13;
            c.lineJoin = 'round';
            c.strokeStyle = INK;
            c.stroke();
            c.fillStyle = '#8796aa';
            c.fill();
            poly(c, [[0, 0], [130, -24], [520, -17], [520, 0]]);
            c.closePath();
            c.fillStyle = '#eef4fb';
            c.fill();
            c.restore();
          }
          const k = seg(t, q.at, q.at + 0.22);
          if (k > 0 && k < 1) star(c, q.x, q.y, P.r * (0.6 + E * 0.4) * out(k) * (1 - k * 0.4), 6, 0.2, 0.4, `rgba(255,255,255,${1 - k})`);
        }
        drops(c, alive(jets, t, 1500), BLOOD, INK);
      },
    };
  },

  soul(R, P, E, N, fig) {
    const wisps = many(13 * N * E, () => ({ b: R(0, 1.1), life: R(0.8, 1.2), a: R(0, TAU), r: R(0.4, 1) * P.r, up: R(280, 560), s: R(9, 17), w: R(2, 4) * (R() > 0.5 ? 1 : -1) }));
    const ghosts = many(1 + Math.round(E), (i) => i * 0.2);
    return {
      skin(c, t) {
        c.fillStyle = `rgba(38,44,86,${0.72 * seg(t, 0.1, 0.9)})`;
        c.fillRect(0, 0, 1030, 1540);
      },
      under(c, t) {
        glow(c, P.x, P.y, P.r * (2 + E), '#6675ff', 0.7 * hump(t, 0, 0.15, 1.3, 2.1));
      },
      over(c, t) {
        // The soul torn out: a pale double of the figure stretching up and away.
        for (const g of ghosts) {
          const k = seg(t, g, g + 1.5);
          if (k <= 0 || k >= 1) continue;
          c.save();
          c.globalAlpha *= 0.46 * Math.sin(Math.PI * k ** 0.6) * (1 - g * 0.9);
          c.globalCompositeOperation = 'lighter';
          const rise = 330 * E * 0.75 * k ** 1.4;
          const src = fig.ghost;
          const rows = 46;
          const h = src.height / rows;
          for (let i = 0; i < rows; i++) {
            const y = PIC.y + (i / rows) * PIC.h;
            const lift = rise * (1.25 - i / rows);
            const dx = Math.sin(i * 0.28 - t * 6 + g * 9) * 26 * k + P.dir * 60 * k * k;
            c.drawImage(src, 0, i * h, src.width, h, PIC.x + dx, y - lift, PIC.w, PIC.h / rows + 1.5 + rise * 0.027);
          }
          c.restore();
        }
        for (const o of wisps) {
          const k = seg(t, o.b, o.b + o.life);
          if (k <= 0 || k >= 1) continue;
          const at = (q) => [P.x + Math.cos(o.a + q * o.w * 2) * o.r * (0.5 + q), P.y + Math.sin(o.a) * P.r * 0.4 - o.up * q];
          for (let i = 0; i < 7; i++) {
            const q = k - i * 0.022;
            if (q > 0) mass(c, [{ x: at(q)[0], y: at(q)[1], r: o.s * (1 - i / 7) }], [{ color: `rgba(${i ? '142,158,255' : '240,243,255'},${(1 - k) * (1 - i / 8)})` }]);
          }
        }
      },
    };
  },

  decay(R, P, E, N) {
    const spots = many(17 * E, () => {
      const a = R(0, TAU);
      const d = R(0, 1) ** 0.7 * P.r * (0.9 + E * 0.35);
      return { x: P.x + Math.cos(a) * d, y: P.y + Math.sin(a) * d, r: P.r * R(0.14, 0.36), b: (d / P.r) * 0.55 + R(0, 0.15) };
    });
    const flakes = many(48 * N * E, () => ({ x: P.x + R(-0.95, 0.95) * P.r, y: P.y + R(-1, 1) * P.r, vx: P.dir * R(70, 330), vy: -R(20, 190), life: R(0.8, 1.4), b: R(0.35, 1.45), r: R(6, 19), spin: R(-6, 6), a: R(0, 6), c: R() }));
    return {
      body(c, t) {
        const now = spots.map((o) => ({ ...o, r: o.r * out(seg(t, o.b, o.b + 0.55)) }));
        mass(c, now, [{ grow: 15, color: 'rgba(158,128,44,.8)' }, { grow: 5, color: '#5a431a' }, { color: '#231a10' }, { size: 0.35, color: '#6f7a2a' }]);
      },
      skin(c, t) {
        c.fillStyle = `rgba(92,82,60,${0.62 * seg(t, 0, 0.9)})`;
        c.fillRect(0, 0, 1030, 1540);
      },
      under(c, t) {
        glow(c, P.x, P.y, P.r * (1.6 + E * 0.8), '#7d6a1c', 0.55 * hump(t, 0, 0.3, 1.5, 2.2));
      },
      over(c, t) {
        for (const o of alive(flakes, t, 60)) {
          c.save();
          c.translate(o.x + Math.sin(t * 5 + o.a) * 14, o.y);
          c.rotate(o.a);
          c.globalAlpha *= 1 - o.age;
          c.fillStyle = o.c > 0.66 ? '#1d150c' : o.c > 0.33 ? '#8a6a32' : '#5f5a4a';
          poly(c, [[-o.r, 0], [0, -o.r * 0.7], [o.r, o.r * 0.2], [0, o.r * 0.6]]);
          c.fill();
          c.restore();
        }
      },
    };
  },

  psychic(R, P, E, N) {
    const bits = many(18 * N * E, () => ({ a: R(0, TAU), d: R(0.7, 2) * P.r, s: R(10, 25), b: R(0.1, 0.8), life: R(0.8, 1.3), w: R(-2.5, 2.5) }));
    const W = P.r * (0.95 + E * 0.3);
    const spiral = (c, r, turn, width, color) => {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.lineCap = 'round';
      for (let arm = 0; arm < 3; arm++) {
        c.beginPath();
        for (let i = 0; i <= 46; i++) {
          const q = i / 46;
          const a = turn + (arm / 3) * TAU + q * 5.4;
          c.lineTo(P.x + Math.cos(a) * r * q, P.y + Math.sin(a) * r * q);
        }
        c.stroke();
      }
    };
    return {
      split: (t) => 34 * E * hump(t, 0, 0.05, 0.4, 1.7) * (0.7 + 0.3 * Math.sin(t * 38)),
      warp: (y, t) => 20 * E * hump(t, 0, 0.3, 1.1, 1.9) * Math.sin(y * 0.012 + t * 8),
      skin(c, t) {
        c.fillStyle = `rgba(214,50,140,${0.55 * hump(t, 0, 0.2, 1.4, 2.2)})`;
        c.fillRect(0, 0, 1030, 1540);
      },
      under(c, t) {
        glow(c, P.x, P.y, P.r * (2.2 + E), '#ff3d9e', 0.65 * hump(t, 0, 0.12, 1.4, 2.1));
      },
      over(c, t) {
        const a = hump(t, 0, 0.12, 1.35, 1.85);
        if (a > 0) {
          c.save();
          c.globalAlpha *= a;
          const r = P.r * (1.1 + E * 0.6) * out(seg(t, 0, 0.7));
          spiral(c, r, t * -5, 27, 'rgba(50,8,40,.8)');
          spiral(c, r, t * -5, 14, '#ff7cc0');
          // The eye that opens in the middle of it.
          const open = Math.max(0.02, out(seg(t, 0.16, 0.42)) * (1 - seg(t, 1.3, 1.5)) * (t > 0.82 && t < 0.92 ? 0.12 : 1));
          const lid = () => {
            c.beginPath();
            c.moveTo(P.x - W, P.y);
            c.quadraticCurveTo(P.x, P.y - W * 1.05 * open, P.x + W, P.y);
            c.quadraticCurveTo(P.x, P.y + W * 1.05 * open, P.x - W, P.y);
          };
          lid();
          c.lineWidth = 22;
          c.lineJoin = 'round';
          c.strokeStyle = '#2b0620';
          c.stroke();
          c.fillStyle = '#ffe3f1';
          c.fill();
          c.save();
          lid();
          c.clip();
          const x = P.x + Math.sin(t * 5) * W * 0.12;
          mass(c, [{ x, y: P.y, r: W * 0.44 }], [{ grow: 5, color: '#2b0620' }, { color: '#e0218a' }, { size: 0.72, color: '#ff8cc6' }]);
          c.fillStyle = '#2b0620';
          c.beginPath();
          c.ellipse(x, P.y, W * 0.09, W * 0.3, 0, 0, TAU);
          c.fill();
          c.restore();
          c.restore();
        }
        for (const o of bits) {
          const k = seg(t, o.b, o.b + o.life);
          if (k <= 0 || k >= 1) continue;
          const q = o.a + o.w * k;
          const s = o.s * Math.sin(Math.PI * k);
          star(c, P.x + Math.cos(q) * o.d * (0.7 + k * 0.6), P.y + Math.sin(q) * o.d * (0.7 + k * 0.6), s * 1.5, 4, 0.3, q, '#ffc2e0', 7);
        }
      },
    };
  },

  true(R, P, E, N) {
    const rays = many(9 + 5 * E, (i) => ({ a: (i / (9 + 5 * E)) * TAU + R(-0.12, 0.12), l: P.r * R(1.5, 3) * (0.7 + E * 0.35), w: R(0.03, 0.09) }));
    const cracks = roots(R, P.x, P.y, 7, P.r * 0.85, 2);
    const bits = spray(R, P, 20 * N * E, 760, 0.9, 19);
    return {
      flash: (t) => hump(t, 0, 0.01, 0.07, 0.3),
      body(c, t) {
        const a = 1 - seg(t, 1.5, 2.2);
        c.globalAlpha = a;
        drawRoots(c, cracks, t * 2.6, 24, 'rgba(255,214,120,.5)');
        drawRoots(c, cracks, t * 2.6, 10, '#ffffff');
      },
      under(c, t) {
        glow(c, P.x, P.y, P.r * (2.4 + E), '#ffe7a8', hump(t, 0, 0.05, 0.5, 1.9));
      },
      over(c, t) {
        c.save();
        c.globalCompositeOperation = 'lighter';
        for (const o of rays) {
          const l = o.l * out(seg(t, 0, 0.22));
          const a = o.a + t * 0.25;
          const f = c.createRadialGradient(P.x, P.y, 0, P.x, P.y, Math.max(1, l));
          f.addColorStop(0, `rgba(255,250,232,${0.8 * (1 - seg(t, 0.25, 1.3))})`);
          f.addColorStop(1, 'rgba(255,214,120,0)');
          c.fillStyle = f;
          poly(c, [[P.x, P.y], [P.x + Math.cos(a - o.w) * l, P.y + Math.sin(a - o.w) * l], [P.x + Math.cos(a + o.w) * l, P.y + Math.sin(a + o.w) * l]]);
          c.fill();
        }
        c.restore();
        chunks(c, alive(bits, t, 500), '#ffe39a', '#ffffff', '#6b4a14');
        glow(c, P.x, P.y, P.r * 1.6 * E, '#ffffff', 1 - seg(t, 0.03, 0.35));
      },
    };
  },

  // A loss with no damage type (a cost, HP typed by hand): a plain red pulse.
  none(R, P, E, N) {
    const drip = many(9 * N, () => ({ x: P.x + R(-0.7, 0.7) * P.r, y: P.y + R(-0.2, 0.5) * P.r, vx: R(-30, 30), vy: R(0, 60), life: R(0.6, 0.9), b: R(0, 0.7), r: R(8, 16), spin: 0, a: 0 }));
    return {
      over(c, t) {
        for (const b of [0, 0.35]) {
          const k = seg(t, b, b + 0.7);
          if (k <= 0 || k >= 1) continue;
          c.lineWidth = 20 * (1 - k) + 2;
          c.strokeStyle = `rgba(239,68,68,${1 - k})`;
          c.beginPath();
          c.arc(P.x, P.y, P.r * (0.4 + 1.3 * out(k)), 0, TAU);
          c.stroke();
        }
        drops(c, alive(drip, t, 900), BLOOD, INK);
      },
    };
  },
};

// ---- The figure and the hit -------------------------------------------------------------------------------
// The figure cut into its parts once: its shape, a mask and a gold outline per part, and the pale double used by Soul.
function prepareFigure(img) {
  const w = PIC.w * K;
  const h = PIC.h * K;
  const base = mk(w, h);
  base.getContext('2d').drawImage(img, 0, 0, w, h);
  const cut = (paint) => {
    const m = mk(w, h);
    const c = m.getContext('2d');
    c.drawImage(base, 0, 0);
    c.globalCompositeOperation = 'source-in';
    c.setTransform(K, 0, 0, K, -PIC.x * K, -PIC.y * K);
    paint(c);
    return m;
  };
  const masks = {};
  const lines = {};
  for (const part of PARTS) {
    masks[part] = cut((c) => {
      poly(c, REGIONS[part]);
      c.closePath();
      c.fillStyle = '#fff';
      c.fill();
    });
    const o = mk(w + PAD * 2 * K, h + PAD * 2 * K);
    const c = o.getContext('2d');
    const p = PAD * K;
    for (let i = 0; i < 20; i++) c.drawImage(masks[part], p + Math.cos((i / 20) * TAU) * 5.5, p + Math.sin((i / 20) * TAU) * 5.5);
    c.globalCompositeOperation = 'destination-out';
    c.drawImage(masks[part], p, p);
    c.globalCompositeOperation = 'source-in';
    const g = c.createLinearGradient(0, 0, o.width, o.height);
    g.addColorStop(0, '#fff0b8');
    g.addColorStop(0.5, '#e6b13c');
    g.addColorStop(1, '#fbe08a');
    c.fillStyle = g;
    c.fillRect(0, 0, o.width, o.height);
    lines[part] = o;
  }
  const ghost = mk(w, h);
  const q = ghost.getContext('2d');
  q.drawImage(base, 0, 0);
  q.globalCompositeOperation = 'source-atop';
  q.fillStyle = 'rgba(120,140,255,.72)';
  q.fillRect(0, 0, w, h);
  const white = cut((c) => {
    c.fillStyle = '#fff';
    c.fillRect(0, 0, 1030, 1540);
  });
  return { base, masks, lines, ghost, white, comp: mk(w + PAD * 2 * K, h + PAD * 2 * K), scratch: mk(w, h) };
}

let figure = null;
// The figure, made once (its picture is the one the sheet shows).
export function loadFigure() {
  figure ??= new Promise((done, fail) => {
    const img = new Image();
    img.onload = () => done(prepareFigure(img));
    img.onerror = () => {
      figure = null; // the next hit tries again
      fail(new Error('The body picture did not load.'));
    };
    img.src = puppet;
  });
  return figure;
}

// Draws the body as it is `t` seconds after each hit, on its own surface.
function compose(fig, states, hits, calm) {
  // Paints on the figure's own surface, kept to a mask.
  const layer = (c, mask, paint) => {
    const s = fig.scratch;
    const q = s.getContext('2d');
    q.setTransform(1, 0, 0, 1, 0, 0);
    q.globalAlpha = 1;
    q.globalCompositeOperation = 'source-over';
    q.clearRect(0, 0, s.width, s.height);
    q.save();
    q.setTransform(K, 0, 0, K, -PIC.x * K, -PIC.y * K);
    paint(q);
    q.restore();
    q.globalCompositeOperation = 'destination-in';
    q.drawImage(mask, 0, 0);
    c.drawImage(s, PAD * K, PAD * K);
  };
  const c = fig.comp.getContext('2d');
  const p = PAD * K;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
  c.clearRect(0, 0, fig.comp.width, fig.comp.height);
  c.drawImage(fig.base, p, p);
  for (const q of PARTS) {
    const hurt = clamp(states[q]?.hurt ?? 0);
    const struck = hits.reduce((n, { h, t }) => n + (h.part === q && t > 0 ? hump(t, 0, 0.03, 0.12, 0.7) * 0.6 + 0.3 * seg(t, 0, 0.6) : 0), 0);
    const red = Math.min(0.85, (hurt > 0 ? 0.28 + hurt * 0.42 : 0) + struck);
    if (red > 0)
      layer(c, fig.masks[q], (g) => {
        g.fillStyle = `rgba(214,28,38,${red})`;
        g.fillRect(0, 0, 1030, 1540);
      });
  }
  for (const { h, t, k } of hits) {
    if (t <= 0) continue;
    if (h.fx.skin) layer(c, fig.masks[h.part], (g) => h.fx.skin(g, t));
    if (h.fx.body) layer(c, fig.base, (g) => h.fx.body(g, t));
    if (k > 0)
      layer(c, fig.base, (g) => {
        drawRoots(g, h.crack, k * 2.2, 34, INK);
        drawRoots(g, h.crack, k * 2.2, 19, '#8e0f1a');
        drawRoots(g, h.crack, k * 2.2, 7, k < 0.6 ? '#ffd9c2' : '#ff4b4b');
      });
    const f = (h.fx.flash?.(t) ?? 0) * (calm ? 0.35 : 0.9);
    if (f > 0) {
      c.globalAlpha = f;
      c.drawImage(fig.white, p, p);
      c.globalAlpha = 1;
    }
  }
  for (const q of PARTS) if (states[q]?.armored) c.drawImage(fig.lines[q], 0, 0);
  return fig.comp;
}

// A figure that appears, takes its hits and leaves. `states`: { [part]: { armored, hurt: 0..1 } }; `calm`: the Subtle setting; `from`:
// the side it slides in from (-1 the left). Times are seconds since it started to appear.
export function createDoll(fig, { states = {}, calm = false, from = -1, seed = 1 }) {
  const hits = []; // [{ part, amount, at, crackAt, fx, ... }]
  const last = () => hits.reduce((n, h) => Math.max(n, h.at, (h.crackAt ?? 0) - CRACK_AT), 0);
  const length = () => last() + AFTER;

  // A hit that comes at `now` (0 before the figure shows). A wound whose own hit is already on the figure cracks that part.
  function add({ kind = 'none', part, severity = 'regular', amount = 0, wound = false }, now = 0) {
    const own = wound && kind === 'none' ? hits.findLast((h) => h.part === part && h.crackAt == null) : null;
    if (own && (!amount || now < own.at)) {
      own.amount += amount;
      own.crackAt = Math.max(own.at + CRACK_AT, now);
      return;
    }
    const at = Math.max(HIT_AT, now + 0.1, hits.length ? hits.at(-1).at + APART : 0);
    const R = rng((seed + hits.length) * 7919 + 13);
    const P = SPOTS[part];
    const E = 1 + ((POWER[severity] ?? 1) - 1) * (calm ? 0.55 : 1);
    const fx = (EFFECTS[kind] ?? EFFECTS.none)(R, P, E, calm ? 0.45 : 1, fig);
    // Several numbers on one figure: each a little higher than the one before it on that part.
    const step = hits.filter((h) => h.part === part).length;
    hits.push({ part, amount, at, crackAt: wound ? at + CRACK_AT : null, P, E, fx, step, crack: roots(R, P.x, P.y, 5, P.r * 0.95, 2), lean: R(-0.12, 0.12), color: COLORS[kind] ?? COLORS.none });
  }

  function number(ctx, h, t) {
    const pop = back(seg(t, 0.06, 0.26));
    const go = out(seg(t, 0.06, 0.6));
    const size = 165 * (0.8 + h.E * 0.24) * pop;
    if (size <= 2 || h.amount <= 0) return;
    ctx.save();
    ctx.translate(h.P.x + h.P.dir * (h.part === 'chest' ? 345 : h.part === 'head' ? 250 : 170) * go, h.P.y - (h.part === 'chest' ? 250 : 190) * go - 30 * seg(t, 0.6, 2.4) + h.step * 190);
    ctx.rotate(h.lean);
    ctx.font = `800 ${size}px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size * 0.2;
    ctx.strokeStyle = INK;
    ctx.strokeText(`-${h.amount}`, 0, 0);
    ctx.fillStyle = h.color;
    ctx.fillText(`-${h.amount}`, 0, 0);
    ctx.restore();
  }

  return {
    add,
    length,
    // Draws it at `time` with the figure's top left at (x, y), `h` tall, on a context in its own pixels.
    draw(ctx, time, { x, y, h: height }) {
      const s = height / PIC.h;
      const end = length();
      const show = seg(time, 0, 0.28) * (1 - seg(time, end - LEAVE, end));
      if (show <= 0) return;
      const list = hits.map((h) => ({ h, t: time - h.at, k: h.crackAt == null ? 0 : time - h.crackAt }));
      const slide = (1 - out(seg(time, 0, 0.32))) * 190 * from + seg(time, end - LEAVE, end) ** 2 * 60 * from;
      let [sx, sy, px, py, apart] = [0, 0, 0, 0, 0];
      for (const { h, t, k } of list) {
        if (t <= 0) continue;
        if (!calm) {
          const shake = Math.exp(-6.5 * t) * 13 * h.E * h.E + (k > 0 ? Math.exp(-9 * k) * 20 : 0);
          sx += shake * Math.sin(t * 71);
          sy += shake * Math.cos(t * 57) * 0.7;
        }
        const push = h.fx.push?.(t) ?? [0, 0];
        px += push[0] * (calm ? 0.35 : 1);
        py += push[1] * (calm ? 0.35 : 1);
        apart = Math.max(apart, (h.fx.split?.(t) ?? 0) * (calm ? 0.4 : 1));
      }
      ctx.save();
      ctx.globalAlpha = show;
      ctx.translate(x, y);
      ctx.scale(s, s);
      ctx.translate(-PIC.x + slide + sx, -PIC.y + sy);
      // A dark pool behind it, so the figure reads on any map.
      ctx.save();
      ctx.translate(PIC.x + PIC.w / 2, PIC.y + PIC.h / 2);
      ctx.scale(0.62, 1);
      const d = ctx.createRadialGradient(0, 0, 120, 0, 0, 900);
      d.addColorStop(0, 'rgba(10,6,14,.72)');
      d.addColorStop(0.65, 'rgba(10,6,14,.4)');
      d.addColorStop(1, 'rgba(10,6,14,0)');
      ctx.fillStyle = d;
      ctx.fillRect(-900, -900, 1800, 1800);
      ctx.restore();
      for (const { h, t } of list) if (t > 0) h.fx.under?.(ctx, t);
      ctx.save();
      ctx.translate(px, py);
      const img = compose(fig, states, list, calm);
      const [ix, iy, iw, ih] = [PIC.x - PAD, PIC.y - PAD, PIC.w + PAD * 2, PIC.h + PAD * 2];
      const warps = list.filter(({ h, t }) => t > 0 && h.fx.warp);
      const body = () => {
        if (!warps.length) return ctx.drawImage(img, ix, iy, iw, ih);
        const rows = 92;
        const q = img.height / rows;
        for (let i = 0; i < rows; i++) {
          const yy = iy + (i / rows) * ih;
          const dx = warps.reduce((n, { h, t }) => n + h.fx.warp(yy, t), 0) * (calm ? 0.4 : 1);
          ctx.drawImage(img, 0, i * q, img.width, q, ix + dx, yy, iw, ih / rows + 1.2);
        }
        return undefined;
      };
      if (apart > 1)
        for (const k of [-1, 1]) {
          ctx.save();
          ctx.globalAlpha *= 0.4;
          ctx.translate(k * apart, k * apart * 0.25);
          body();
          ctx.restore();
        }
      body();
      ctx.restore();
      for (const { h, t, k } of list) {
        if (t <= 0) continue;
        ctx.save();
        ctx.translate(px * 0.5, py * 0.5);
        h.fx.over?.(ctx, t);
        if (k > 0 && k < 0.4) {
          const f = k / 0.4;
          ctx.lineWidth = 30 * (1 - f) + 2;
          ctx.strokeStyle = `rgba(255,70,60,${1 - f})`;
          ctx.beginPath();
          ctx.arc(h.P.x, h.P.y, h.P.r * (0.4 + 2.3 * out(f)), 0, TAU);
          ctx.stroke();
        }
        ctx.restore();
      }
      for (const { h, t } of list) if (t > 0) number(ctx, h, t);
      ctx.restore();
    },
  };
}
