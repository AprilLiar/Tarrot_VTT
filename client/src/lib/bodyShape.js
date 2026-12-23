// The body picture (assets/body-puppet.webp) and its six parts traced over it: used by the figure on the sheet and by the damage figure.

// Where the picture sits, in the coordinates of the original 1024 x 1536 drawing (it was cropped to the figure).
export const PIC = { x: 160, y: 30, w: 706, h: 1476 };
// The regions, traced on the original drawing; the left side is the right side mirrored about x = 515.
export const REGIONS = {
  head: [[405, 20], [625, 20], [625, 250], [585, 262], [515, 335], [445, 262], [405, 250]],
  chest: [[405, 250], [445, 262], [515, 335], [585, 262], [625, 250], [662, 290], [648, 505], [612, 600], [678, 748], [540, 805], [490, 805], [352, 748], [418, 600], [382, 505], [368, 290]],
  right_hand: [[140, 250], [405, 250], [368, 290], [382, 505], [340, 600], [335, 748], [320, 990], [140, 990]],
  right_leg: [[200, 990], [320, 990], [335, 748], [352, 748], [490, 805], [515, 805], [515, 1536], [200, 1536]],
};
const mirror = (pts) => pts.map(([x, y]) => [1030 - x, y]);
REGIONS.left_hand = mirror(REGIONS.right_hand);
REGIONS.left_leg = mirror(REGIONS.right_leg);
