// Small shapes for the canvas animations (the Ether orb, the damage figure).
export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

// A soft light of a colour (#rrggbb), added to what is under it. Its picture is made once per colour.
const glows = new Map();
export function glow(c, x, y, r, color, a = 1) {
  if (a <= 0.01 || r <= 0) return;
  if (!glows.has(color)) {
    const g = Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
    const q = g.getContext('2d');
    const f = q.createRadialGradient(32, 32, 0, 32, 32, 32);
    f.addColorStop(0, color);
    f.addColorStop(0.35, `${color}99`);
    f.addColorStop(1, `${color}00`);
    q.fillStyle = f;
    q.fillRect(0, 0, 64, 64);
    glows.set(color, g);
  }
  c.save();
  c.globalAlpha *= a;
  c.globalCompositeOperation = 'lighter';
  c.drawImage(glows.get(color), x - r, y - r, r * 2, r * 2);
  c.restore();
}

export function star(c, x, y, r, points, inner, rot, color) {
  c.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const q = i % 2 ? r * inner : r;
    const a = rot + (i / (points * 2)) * TAU;
    c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  c.closePath();
  c.fillStyle = color;
  c.fill();
}
