// Where a damage figure stands (see the README, "Damage figure"): beside its token or stage figure, on the side with room, inside the
// view. Rectangles are { x, y, w, h } in the view's pixels.
const RATIO = 706 / 1476; // the body picture's shape
const EDGE = 8;

// About 3.5 squares tall on the map (as in the approved preview), or most of a stage figure's height; readable when the map is small,
// and never more than most of the view.
export const dollHeight = ({ square, figure }, viewH) => Math.min(viewH * 0.62, Math.max(240, square ? square * 3.6 : figure * 0.75));

const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

// `side`: 1 (right) or -1 (left), kept while the figure shows; `others`: figures already there, avoided when the other side is free.
export function placeDoll(target, height, view, { side = null, others = [] } = {}) {
  const w = height * RATIO;
  const gap = height * 0.1;
  const clampTo = (v, max) => Math.max(EDGE, Math.min(max - EDGE, v));
  const at = (s) => ({
    side: s,
    x: clampTo(s > 0 ? target.x + target.w + gap : target.x - gap - w, view.w - w),
    y: clampTo(target.y + target.h / 2 - height / 2, view.h - height),
    w,
    h: height,
  });
  if (side) return at(side);
  const room = (s) => (s > 0 ? view.w - (target.x + target.w) : target.x) - gap - w - EDGE;
  const order = room(1) >= 0 || room(1) >= room(-1) ? [1, -1] : [-1, 1];
  const fits = order.filter((s) => room(s) >= 0);
  return at(fits.find((s) => !others.some((o) => overlap(at(s), o))) ?? fits[0] ?? order[0]);
}
