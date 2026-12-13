import { SITE as s, TAU, ATTIC_BASE, BAYS } from './site.mjs';
import { MeshDraft, ellipseBand, ASHLAR, SEAT } from './mesh.mjs';
import {
  TIER as q,
  TREADS,
  ROWS,
  MID_T,
  stairPoint as p,
  bowlPoint,
  vaultSpring,
  vaultY,
  BENCH,
} from './spectator.mjs';
import { word, arrow, stroke } from './pen-marks.mjs';
const N = 14,
  half = (q.hi - q.lo) / 2;
function treadBand(d, r0, y0, r1, y1, shade = 0.1, kind = ASHLAR) {
  for (let k = 0; k < 5; k++) {
    const t = q.lo + (k * (q.hi - q.lo)) / 5,
      u = q.lo + ((k + 1) * (q.hi - q.lo)) / 5;
    d.quad(p(t, r0, y0), p(u, r0, y0), p(u, r1, y1), p(t, r1, y1), shade, kind);
  }
}
function vault(r, i, inset = 0) {
  const a = (i * Math.PI) / N,
    t = MID_T + (half - inset / (s.arenaA + r)) * Math.cos(a);
  return p(t, r, vaultSpring(r) + (1.63 - inset) * Math.sin(a));
}
function rail(d) {
  const section = [
    [q.inner, q.y],
    [q.inner, q.y + 0.77],
    [q.inner - 0.035, q.y + 0.79],
    [q.inner - 0.035, q.y + 0.87],
    [q.inner + q.rail, q.y + 0.87],
    [q.inner + q.rail, q.y + 0.79],
    [q.inner + q.rail - 0.035, q.y + 0.76],
    [q.inner + q.rail - 0.035, q.y],
  ];
  for (let i = 1; i < section.length; i++) {
    const e = ([r, y]) => [s.arenaA + r, s.arenaB + r, y];
    ellipseBand(d, e(section[i - 1]), e(section[i]), 0.1, ASHLAR, 224);
  }
  // Upright joints and a simple foliate frieze cut into the accessible railing.
  for (let j = 0; j < 112; j++) {
    const t = (j * TAU) / 112,
      R = q.inner + q.rail - 0.028;
    const face = (u, v) => bowlPoint(t + u / (s.arenaA + R), R, q.y + v);
    stroke(
      d,
      face,
      [
        [0, 0.08],
        [0.015, 0.72],
      ],
      0.025,
      9,
    );
    if ((j < 14 || j > 109) && j !== 4) {
      stroke(
        d,
        face,
        [
          [0.3, 0.42],
          [0.54, 0.31],
          [0.76, 0.38],
          [0.98, 0.51],
          [1.23, 0.45],
        ],
        0.025,
        9,
      );
      stroke(
        d,
        face,
        [
          [0.76, 0.38],
          [0.75, 0.55],
          [0.85, 0.62],
          [0.87, 0.52],
          [0.76, 0.38],
        ],
        0.025,
        9,
      );
    }
  }
}
function fascia(d, r, top, outer) {
  for (let i = 0; i < N; i++) {
    const a = vault(r, i),
      b = vault(r, i + 1);
    d.quad(a, b, [b[0], top, b[2]], [a[0], top, a[2]], 0.29, ASHLAR);
    const outward = outer ? 0.045 : -0.045,
      faceR = r + outward;
    const edge = (j, inset) => {
      const a = (j * Math.PI) / N,
        t = MID_T + (half + inset / (s.arenaA + r)) * Math.cos(a);
      return p(t, faceR, vaultSpring(r) + (1.63 + inset) * Math.sin(a));
    };
    d.quad(edge(i, 0), edge(i, 0.22), edge(i + 1, 0.22), edge(i + 1, 0), i % 2 ? 0.08 : 0.17, ASHLAR);
  }
}
function flight(d) {
  let last = s.base;
  for (const step of TREADS) {
    if (step.y > last + 0.001) treadBand(d, step.start, last, step.start, step.y, 0.21);
    treadBand(d, step.start, step.y, step.end, step.y, 0.075, SEAT);
    last = step.y;
  }
  const breaks = new Set([
    q.mouth,
    ...TREADS.flatMap((st) => [st.start, st.end]),
    ...ROWS.filter((row) => row.inner > q.outer + 0.001 && row.inner < q.mouth).map((row) => row.inner),
  ]);
  const cuts = [...breaks].sort((a, b) => b - a);
  for (let i = 1; i < cuts.length; i++) {
    const r0 = cuts[i - 1],
      r1 = cuts[i],
      mid = (r0 + r1) / 2;
    if (r0 - r1 < 0.0001) continue;
    const step = TREADS.find((st) => mid >= st.end - 0.00001 && mid <= st.start + 0.00001),
      covered = mid > q.mouth;
    const top = (r) =>
      covered ? vaultSpring(r) : ROWS.find((row) => mid < row.outer + 0.00001).top + 0.56;
    for (const [t, sgn] of [
      [q.lo, -1],
      [q.hi, 1],
    ]) {
      d.quad(
        p(t, r0, step.y),
        p(t, r1, step.y),
        p(t, r1, top(r1)),
        p(t, r0, top(r0)),
        covered ? 0.21 : 0.12,
        ASHLAR,
      );
      if (!covered) {
        const t2 = t + sgn * 0.0043,
          h = top(mid);
        d.quad(p(t, r0, h), p(t, r1, h), p(t2, r1, h), p(t2, r0, h), 0.06);
        d.quad(p(t2, r0, h), p(t2, r1, h), p(t2, r1, h - 0.58), p(t2, r0, h - 0.58), 0.15);
      }
    }
  }
  // A real vault from the gallery to a real cut in the seating. The last
  // exposed steps are between two cheek walls, with sky overhead.
  const knots = [q.back, TREADS[0].end, TREADS[33].start, TREADS[33].end, q.mouth]
    .filter((r) => r >= q.mouth)
    .sort((a, b) => b - a);
  for (let i = 1; i < knots.length; i++)
    for (let j = 0; j < N; j++)
      d.quad(
        vault(knots[i - 1], j),
        vault(knots[i], j),
        vault(knots[i], j + 1),
        vault(knots[i - 1], j + 1),
        0.29,
      );
  for (let r = q.mouth + 0.15; r < q.back - 0.2; r += 4.2)
    for (let j = 0; j < N; j++) {
      d.quad(
        vault(r, j, 0.095),
        vault(r + 0.2, j, 0.095),
        vault(r + 0.2, j + 1, 0.095),
        vault(r, j + 1, 0.095),
        0.1,
      );
      d.quad(vault(r, j), vault(r, j, 0.095), vault(r, j + 1, 0.095), vault(r, j + 1), 0.21);
    }
  fascia(d, q.back, ATTIC_BASE, true);
  fascia(d, q.mouth, ROWS[17].top, false);
}
function seat(d) {
  const centre = q.seatT,
    r = q.outer + 0.37,
    y = BENCH[1];
  const pt = (u, dr, h) => bowlPoint(centre + u / (s.arenaA + r), r + dr, y + h);
  function block(a, b, front, back, lo, hi, shade) {
    d.quad(pt(a, front, lo), pt(b, front, lo), pt(b, front, hi), pt(a, front, hi), shade, ASHLAR);
    d.quad(pt(b, back, lo), pt(a, back, lo), pt(a, back, hi), pt(b, back, hi), shade, ASHLAR);
    d.quad(pt(a, front, lo), pt(a, back, lo), pt(a, back, hi), pt(a, front, hi), shade);
    d.quad(pt(b, back, lo), pt(b, front, lo), pt(b, front, hi), pt(b, back, hi), shade);
    d.quad(pt(a, front, hi), pt(b, front, hi), pt(b, back, hi), pt(a, back, hi), 0.06);
  }
  block(-0.66, 0.66, -0.36, 0.47, 0, 0.105, 0.13);
  block(-0.66, 0.66, 0.31, 0.47, 0.105, 0.88, 0.12);
  for (const a of [-0.66, 0.55]) block(a, a + 0.11, -0.22, 0.31, 0.105, 0.35, 0.13);
  word(d, (u, v) => pt(-u, 0.301, 0.54 + v), 'XII', 0.36);
  const plaque = (u, v) =>
    bowlPoint(centre + u / (s.arenaA + q.inner), q.inner + q.rail - 0.018, q.y + 0.43 + v);
  word(d, plaque, 'XII', 0.43);
  stroke(
    d,
    plaque,
    [
      [-0.86, -0.27],
      [0.86, -0.27],
      [0.86, 0.27],
      [-0.86, 0.27],
      [-0.86, -0.27],
    ],
    0.034,
    9,
  );
}
function guidance(d) {
  const facade = (b, y, z) => (u, v) => [b.x + u * b.tx + z * b.nx, y + v, b.z + u * b.tz + z * b.nz];
  word(d, facade(BAYS[1], 10.57, 0.06), 'XII', 1.05);
  word(d, facade(BAYS[0], 10.48, 0.06), 'SAND', 0.72, 7);
  // The pier sign reads at eye height; the large numerals read from the street.
  const b = BAYS[1],
    pier = (u, v) => [b.left.x + u * b.tx + b.nx * 0.75, 2.45 + v, b.left.z + u * b.tz + b.nz * 0.75];
  const pc = (u, v, dep) => [b.left.x + u * b.tx + b.nx * dep, 2.45 + v, b.left.z + u * b.tz + b.nz * dep];
  d.quad(pc(-0.42, -0.42, 0.72), pc(0.42, -0.42, 0.72), pc(0.42, 0.42, 0.72), pc(-0.42, 0.42, 0.72), 0.08);
  for (const side of [-0.42, 0.42])
    d.quad(pc(side, -0.42, 0.72), pc(side, -0.42, 0.43), pc(side, 0.42, 0.43), pc(side, 0.42, 0.72), 0.18);
  d.quad(pc(-0.42, 0.42, 0.72), pc(0.42, 0.42, 0.72), pc(0.42, 0.42, 0.43), pc(-0.42, 0.42, 0.43), 0.08);
  word(d, (u, v) => pier(u - 0.04, v + 0.2), 'XII', 0.31);
  arrow(d, (u, v) => pier(u, v - 0.17), -Math.PI / 2, 0.42);
  const radialFace = (r, y, dir) => (u, v) => p(MID_T + (dir * u) / (s.arenaA + r), r, y + v);
  word(d, radialFace(q.back + 0.065, vaultY(MID_T, q.back) + 0.56, 1), 'XII', 0.64);
  word(d, radialFace(q.mouth - 0.067, vaultY(MID_T, q.mouth) + 0.53, -1), 'EXIT', 0.43, 8);
  // Follow a genuine fork in the ambulatory, not a portal hotspot.
  for (const x of [1.3, 3.25, 5.2])
    arrow(d, (u, v) => [x + u, s.base + 0.018, 73.1 - v], -Math.PI / 2, 0.67);
  arrow(d, (u, v) => [7 + u, s.base + 0.018, 72.6 - v], 0, 0.73);
  for (const i of [0, 9, 18, 27, 33, 42, 51, 60]) {
    const st = TREADS[i],
      r = (st.start + st.end) / 2;
    for (const t of [q.lo + 0.009, q.hi - 0.009])
      stroke(
        d,
        (u, v) => p(t + u / (s.arenaA + r), r + v, st.y + 0.012),
        [
          [-0.08, 0],
          [0.09, 0.01],
        ],
        0.08,
      );
  }
  const front = (u, v) =>
    bowlPoint(MID_T + u / (s.arenaA + q.inner), q.inner + q.rail - 0.017, q.y + 0.44 + v);
  word(d, (u, v) => front(u - 0.28, v), 'XII', 0.42);
  arrow(d, (u, v) => front(u + 0.63, v), -Math.PI / 2, 0.55);
  for (const t of [0.145, 0.193]) {
    const r = (q.inner + q.outer) / 2;
    arrow(d, (u, v) => bowlPoint(t + u / (s.arenaA + r), r - v, q.y + 0.013), -Math.PI / 2, 0.66);
  }
}
export function spectatorMesh() {
  const d = new MeshDraft();
  flight(d);
  rail(d);
  seat(d);
  guidance(d);
  return d.geometry();
}
