import { ORDERS, BAYS, PERIMETER, SITE, TAU } from './site.mjs';
import { MeshDraft, ASHLAR } from './mesh.mjs';
import { stroke } from './pen-marks.mjs';
export const DETAIL_BAYS = [BAYS[78], BAYS[79], BAYS[0], BAYS[1], BAYS[2], BAYS[3]];
// Additional mouldings on the nearby gates; distant bays keep their instanced silhouette.
export function orderRelief() {
  const d = new MeshDraft(),
    cx = -PERIMETER / (2 * SITE.bays);
  for (const [j, o] of ORDERS.entries()) {
    const h = o.base + o.arch + 1.02,
      r = o.radius;
    const point = (a, rr, y) => [cx + rr * Math.sin(a), y, 0.1 + rr * Math.cos(a)];
    function mould(profile) {
      for (let k = 1; k < profile.length; k++)
        for (let i = 0; i < 18; i++) {
          const a = (TAU * i) / 18,
            b = (TAU * (i + 1)) / 18,
            [f, y] = profile[k - 1],
            [g, z] = profile[k];
          d.quad(
            point(a, r * f, h + y),
            point(b, r * f, h + y),
            point(b, r * g, h + z),
            point(a, r * g, h + z),
            0.09,
            ASHLAR,
          );
        }
    }
    if (j === 0) {
      mould([
        [0.84, -1.04],
        [0.96, -1.01],
        [0.98, -0.93],
        [0.85, -0.9],
        [0.85, -0.82],
        [1.04, -0.7],
        [1.23, -0.6],
        [1.28, -0.51],
        [1.28, -0.45],
      ]);
      for (const v of [-0.86, -0.79])
        mould([
          [0.85, v - 0.021],
          [0.94, v - 0.014],
          [0.94, v + 0.013],
          [0.85, v + 0.02],
        ]);
    } else if (j === 1) {
      for (const side of [-1, 1]) {
        const X = cx + side * r * 0.94,
          Y = h - 0.36,
          Z = r * 1.31;
        const spiral = [];
        for (let k = 0; k <= 28; k++) {
          const a = (k / 28) * TAU * 1.65,
            rr = (0.43 - (0.38 * k) / 28) * r;
          spiral.push([side * rr * Math.cos(a + 0.6), rr * Math.sin(a + 0.6)]);
        }
        stroke(d, (u, v) => [X + u, Y + v, Z + 0.034], spiral, 0.037, 8);
      }
      mould([
        [1.14, -0.62],
        [1.24, -0.57],
        [1.23, -0.5],
      ]);
    } else {
      for (let row = 0; row < 2; row++)
        for (let i = 0; i < 9; i++) {
          const t = ((i + row * 0.5) * TAU) / 9,
            bottom = h - 1.11 + row * 0.26,
            top = bottom + 0.43;
          const a = point(t - 0.21, r * 0.87, bottom),
            b = point(t + 0.21, r * 0.87, bottom),
            l = point(t - 0.15, r * 1.02, top - 0.13),
            rr = point(t + 0.15, r * 1.02, top - 0.13),
            spine = point(t, r * 1.21, top - 0.12),
            tip = point(t, r * 1.35, top);
          d.tri(a, b, spine, 0.11);
          d.quad(a, l, tip, spine, 0.08);
          d.quad(spine, tip, rr, b, 0.21);
        }
      mould([
        [0.82, -1.16],
        [0.99, -1.1],
        [0.98, -1.04],
      ]);
    }
  }
  return d.geometry();
}
