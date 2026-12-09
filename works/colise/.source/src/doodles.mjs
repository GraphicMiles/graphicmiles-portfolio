// Sparse pen marks in world space, not decals stuck over the viewport. The sun
// and clouds use the same idea as the little sky doodles in Doodle District.
import { stroke } from './pen-marks.mjs';
import { RUBRIC, ASHLAR } from './mesh.mjs';
import { POSTS, POST_RADIUS } from './site.mjs';
const AMBER = 7,
  SKY = 8;
export function worldDoodles(d) {
  function skyStroke(x, y, z, points, w) {
    for (let i = 1; i < points.length; i++) {
      const [a, b] = points[i - 1],
        [c, f] = points[i],
        len = Math.hypot(c - a, f - b) || 1;
      const u = (-(f - b) * w) / (2 * len),
        v = ((c - a) * w) / (2 * len);
      d.quad(
        [x + a - u, y + b - v, z],
        [x + c - u, y + f - v, z],
        [x + c + u, y + f + v, z],
        [x + a + u, y + b + v, z],
        0,
        SKY,
      );
    }
  }
  const sun = (p, w) => skyStroke(32, 231, -51, p, w);
  const loop = Array.from({ length: 43 }, (_, i) => {
    const t = (i * Math.PI) / 21,
      r = 10 + 0.28 * Math.sin(3 * t + 0.7) + 0.17 * Math.sin(5 * t);
    return [r * Math.cos(t), r * Math.sin(t)];
  });
  sun(loop, 0.72);
  for (let j = 0; j < 12; j++) {
    const t = (j * Math.PI) / 6 + 0.08 * Math.sin(j * 2),
      r = 13 + (j % 2),
      R = r + 4 + (j % 3);
    sun(
      [
        [Math.cos(t) * r, Math.sin(t) * r],
        [Math.cos(t + 0.025) * R, Math.sin(t + 0.025) * R],
      ],
      0.7,
    );
  }
  const cloud = [
    [-18, 0],
    [-19, 1.8],
    [-18, 4.3],
    [-15, 5.7],
    [-12, 5.6],
    [-10.4, 8],
    [-7, 9.3],
    [-3, 9],
    [-0.8, 12.6],
    [3.2, 14],
    [8, 13.4],
    [10.8, 10.7],
    [11.5, 7.6],
    [15, 7.5],
    [18, 5.6],
    [19, 2.6],
    [21, 2],
    [22, 0.5],
    [18, -0.3],
    [9, 0.3],
    [0.3, -0.4],
    [-10, 0.3],
    [-18, 0],
  ];
  skyStroke(-125, 191, -53, cloud, 0.64);
  skyStroke(
    -126,
    188.6,
    -53,
    [
      [-11, 0],
      [0, -0.36],
      [4, 0],
    ],
    0.47,
  );
  skyStroke(
    180,
    113,
    -96,
    cloud.map(([u, v]) => [u * 0.81, v * 0.76]),
    0.66,
  );
  // Small hand-inked guide chevrons on the approach and under the arcade.
  const slash = (a, b, y, w, kind) => {
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      len = Math.hypot(dx, dz),
      u = (-dz * w) / (2 * len),
      v = (dx * w) / (2 * len);
    d.quad(
      [a[0] - u, y, a[1] - v],
      [b[0] - u, y, b[1] - v],
      [b[0] + u, y, b[1] + v],
      [a[0] + u, y, a[1] + v],
      0,
      kind,
    );
  };
  for (const [z, y] of [
    [108, 0.018],
    [95, 0.018],
    [83, 0.018],
    [76, 0.915],
  ]) {
    slash([-0.58, z + 0.39], [0.02, z - 0.38], y, 0.1, AMBER);
    slash([0.02, z - 0.38], [0.56, z + 0.4], y, 0.1, AMBER);
  }
  // Flagstone joints lie on the approach itself; their convergence and four
  // low posts give the eye parallax and human scale without a floating label.
  const ETCH = 9,
    L = -4.65,
    R = 4.65;
  for (let row = 0; row < 24; row++) {
    const z = 81.1 + row * 2.6,
      offset = row % 2 ? 1.25 : 0;
    slash([L, z + 0.06 * Math.sin(row)], [R, z - 0.06 * Math.cos(row)], 0.012, 0.047, ETCH);
    for (let x = L + offset + 1.05; x < R - 0.25; x += 2.9) {
      const k = 0.11 * Math.sin(row * 2 + x);
      slash([x + k, z + 0.02], [x + 0.04, z + 2.57], 0.012, 0.05, ETCH);
    }
  }
  for (const x of [L, R]) slash([x, 81.1], [x, 142.5], 0.012, 0.085, ETCH);
  for (const [x, z, h] of POSTS) {
    const form = [
        [0, POST_RADIUS],
        [0.14, POST_RADIUS],
        [0.23, 0.44],
        [h - 0.22, 0.41],
        [h - 0.17, 0.45],
        [h - 0.09, 0.43],
        [h, 0.33],
      ],
      N = 8;
    const at = (i, r, y) => [
      x + r * Math.sin(((i + 0.5) * 2 * Math.PI) / N),
      y,
      z + r * Math.cos(((i + 0.5) * 2 * Math.PI) / N),
    ];
    for (let i = 0; i < N; i++) {
      for (let j = 1; j < form.length; j++) {
        const [a, r] = form[j - 1],
          [b, v] = form[j];
        d.quad(at(i, r, a), at(i + 1, r, a), at(i + 1, v, b), at(i, v, b), j === 3 ? 0.26 : 0.12, ASHLAR);
      }
      d.tri([x, h, z], at(i, 0.33, h), at(i + 1, 0.33, h), 0.1, ASHLAR);
    }
  }
  // A raked laurel on the sand gives the spectator an arena-scale focal point.
  // These marks have no volume and do not divide the walkable floor.
  for (const side of [-1, 1]) {
    const ground = (u, v) => [side * u, 0.012, v];
    const stem = (t) => [0.34 + 2.43 * Math.sin(t * Math.PI * 0.86) + 1.1 * t, 5 - 10 * t];
    stroke(
      d,
      ground,
      Array.from({ length: 20 }, (_, i) => stem(i / 19)),
      0.15,
      AMBER,
    );
    for (let j = 1; j <= 6; j++) {
      const t = j / 7,
        [x, z] = stem(t),
        sgn = j % 2 ? 1 : -1;
      stroke(
        d,
        ground,
        [
          [x, z],
          [x + sgn * 0.9, z - 0.42],
          [x + sgn * 1.37, z - 1.1],
          [x + sgn * 0.55, z - 0.83],
          [x, z],
        ],
        0.13,
        AMBER,
      );
    }
  }
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 5; i++) {
      const angle = i * 1.22 + 0.17,
        R = 16 + j * 0.27;
      const path = Array.from({ length: 13 }, (_, k) => [
        R * 1.34 * Math.cos(angle + k * 0.053),
        R * 0.83 * Math.sin(angle + k * 0.053),
      ]);
      stroke(d, (u, v) => [u, 0.011, v], path, 0.048, 9);
    }
  // A short red hand-painted tick on each side of the return arch.
  for (const s of [-1, 1])
    d.quad(
      [s * 2.39, 2.2, 27.05],
      [s * 2.47, 2.23, 27.05],
      [s * 2.65, 2.55, 27.05],
      [s * 2.56, 2.53, 27.05],
      0,
      RUBRIC,
    );
}
