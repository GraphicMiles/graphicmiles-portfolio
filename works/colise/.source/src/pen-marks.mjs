// Hand-inked strokes on real stone surfaces. No text texture, decal loading,
// screen-facing sign sprites or extra draw calls on the Canvas fallback.
import { RUBRIC } from './mesh.mjs';
export function stroke(d, point, line, width = 0.065, kind = RUBRIC) {
  for (let i = 1; i < line.length; i++) {
    const [x, y] = line[i - 1],
      [a, b] = line[i],
      len = Math.hypot(a - x, b - y);
    if (len < 1e-8) continue;
    const u = (-(b - y) / len) * width * 0.5,
      v = ((a - x) / len) * width * 0.5;
    d.quad(point(x - u, y - v), point(a - u, b - v), point(a + u, b + v), point(x + u, y + v), 0, kind);
  }
}
const letters = {
  X: [
    [
      [0, 0],
      [0.68, 1],
    ],
    [
      [0.01, 0.99],
      [0.69, 0],
    ],
  ],
  I: [
    [
      [0.05, 0.98],
      [0.57, 1],
    ],
    [
      [0.32, 0.99],
      [0.31, 0.02],
    ],
    [
      [0.04, 0.02],
      [0.59, 0],
    ],
  ],
  S: [
    [
      [0.66, 0.83],
      [0.51, 1],
      [0.16, 0.96],
      [0.02, 0.75],
      [0.12, 0.59],
      [0.56, 0.46],
      [0.67, 0.24],
      [0.54, 0.04],
      [0.17, 0],
      [0, 0.13],
    ],
  ],
  A: [
    [
      [0, 0],
      [0.32, 1],
      [0.66, 0],
    ],
    [
      [0.13, 0.39],
      [0.52, 0.4],
    ],
  ],
  N: [
    [
      [0, 0],
      [0.01, 1],
      [0.66, 0.02],
      [0.66, 1],
    ],
  ],
  D: [
    [
      [0, 0],
      [0, 1],
      [0.31, 0.99],
      [0.6, 0.81],
      [0.67, 0.45],
      [0.58, 0.17],
      [0.31, 0.01],
      [0, 0],
    ],
  ],
  E: [
    [
      [0.65, 0.98],
      [0, 1],
      [0.01, 0],
      [0.65, 0.01],
    ],
    [
      [0, 0.53],
      [0.51, 0.52],
    ],
  ],
  T: [
    [
      [0, 0.99],
      [0.72, 1],
    ],
    [
      [0.36, 0.99],
      [0.35, 0],
    ],
  ],
};
export function word(d, point, txt, height = 1, kind = RUBRIC) {
  let left = -(txt.length * 0.88 - 0.2) * height * 0.5;
  for (const c of txt) {
    for (const path of letters[c] || [])
      stroke(d, (u, v) => point(left + u * height, (v - 0.5) * height), path, 0.105, kind);
    left += 0.88 * height;
  }
}
export function arrow(d, point, angle = 0, scale = 1, kind = RUBRIC) {
  const ca = Math.cos(angle),
    sa = Math.sin(angle),
    xf = (u, v) => point(scale * (u * ca - v * sa), scale * (u * sa + v * ca));
  stroke(
    d,
    xf,
    [
      [0, -0.52],
      [0.015, 0.52],
      [-0.37, 0.12],
    ],
    0.12,
    kind,
  );
  stroke(
    d,
    xf,
    [
      [0, 0.52],
      [0.37, 0.13],
    ],
    0.12,
    kind,
  );
}
