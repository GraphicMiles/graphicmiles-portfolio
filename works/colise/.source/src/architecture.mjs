import { TIER, ROWS, TICKET_ROW } from './spectator.mjs';
import { spectatorMesh } from './tier-mesh.mjs';
import { orderRelief, DETAIL_BAYS } from './orders.mjs';
import { batch } from './batches.mjs';
import { worldDoodles } from './doodles.mjs';
import * as T from '../vendor/three.module.js';
import {
  SITE as s,
  ORDERS,
  BAYS,
  STEPS,
  TIER_RISE,
  PERIMETER,
  ATTIC_BASE,
  TAU,
  aisleNorth,
  aisleSouth,
  passageFloor,
  passageCrown,
} from './site.mjs';
import {
  MeshDraft,
  ellipseBand,
  ellipseDisk,
  combinePieces,
  splitSectors,
  ASHLAR,
  GROUND,
  SAND,
  RISER,
  SEAT,
  RUBRIC,
} from './mesh.mjs';
const pitch = PERIMETER / s.bays,
  half = pitch / 2,
  archSteps = 12;

function arcadeBay(order) {
  const d = new MeshDraft(),
    r = s.halfGate,
    spring = order.arch - r,
    top = order.height;
  const front = (x, y) => [x, y, 0],
    back = (x, y) => [x, y, -s.wall];
  function face(x0, y0, x1, y1, yTop) {
    d.quad(front(x0, y0), front(x1, y1), front(x1, yTop), front(x0, yTop), 0.035, ASHLAR);
    d.quad(back(x1, y1), back(x0, y0), back(x0, yTop), back(x1, yTop), 0.15, ASHLAR);
  }
  face(-half, 0, -r, 0, top);
  face(r, 0, half, 0, top);
  for (const x of [-r, r]) d.quad(front(x, 0), back(x, 0), back(x, spring), front(x, spring), 0.24, ASHLAR);
  for (let i = 0; i < archSteps; i++) {
    const a = (Math.PI * i) / archSteps,
      b = (Math.PI * (i + 1)) / archSteps;
    const arc = (t, radius, z) => [radius * Math.cos(t), spring + radius * Math.sin(t), z];
    const p = arc(a, r, 0),
      q = arc(b, r, 0);
    face(q[0], q[1], p[0], p[1], top);
    d.quad(p, arc(a, r, -s.wall), arc(b, r, -s.wall), q, 0.3);
    const wide = i === 5 || i === 6 ? 0.44 : 0.29,
      z = 0.085;
    d.quad(arc(a, r, z), arc(a, r + wide, z), arc(b, r + wide, z), arc(b, r, z), 0.04 + (i % 3) * 0.018);
    d.quad(arc(a, r + wide, 0), arc(b, r + wide, 0), arc(b, r + wide, z), arc(a, r + wide, z), 0.1);
    d.quad(arc(a, r, 0), arc(a, r, z), arc(b, r, z), arc(b, r, 0), 0.18);
  }
  for (const x of [-r - 0.14, r + 0.14]) d.box(x, spring - 0.17, 0.03, 0.47, 0.22, 0.3, 0.045);
  return d.geometry();
}
function column(order) {
  const d = new MeshDraft(),
    r = order.radius,
    h = order.arch + 1.02,
    sides = 10;
  const profile = [
    [0.22, r * 1.22],
    [0.46, r * 1.2],
    [0.57, r],
    [h * 0.5, r * 0.96],
    [h - 0.85, r * 0.8],
    [h - 0.68, r * 0.96],
    [h - 0.42, r * 1.27],
  ];
  d.box(0, 0, 0, r * 2.8, 0.25, r * 2, 0.1);
  for (let j = 0; j < profile.length - 1; j++)
    for (let i = 0; i < sides; i++) {
      const v = (k, n) => [
        Math.sin((n * TAU) / sides) * profile[k][1],
        profile[k][0],
        Math.cos((n * TAU) / sides) * profile[k][1] + 0.1,
      ];
      d.quad(v(j, i), v(j, i + 1), v(j + 1, i + 1), v(j + 1, i), 0.025);
    }
  d.box(0, h - 0.42, 0.08, r * 2.86, 0.35, r * 2.3, 0.04);
  if (order.name === 'Ionic')
    for (const x of [-r * 0.97, r * 0.97]) {
      const rad = r * 0.36;
      for (let i = 0; i < 8; i++) {
        const p = (t) => [x + rad * Math.cos(t), h - 0.35 + rad * Math.sin(t), r * 1.27];
        d.tri([x, h - 0.35, r * 1.3], p((i * TAU) / 8), p(((i + 1) * TAU) / 8), 0.2);
      }
    }
  if (order.name === 'Corinthian')
    for (let i = 0; i < 7; i++) {
      const t = (i * TAU) / 7,
        p = (u, rr, y) => [Math.sin(u) * r * rr, y, 0.1 + Math.cos(u) * r * rr];
      d.tri(p(t - 0.37, 1, h - 0.79), p(t + 0.37, 1, h - 0.79), p(t, 1.38, h - 0.39), 0.13);
    }
  return d.geometry();
}
function atticBay(open) {
  const d = new MeshDraft(),
    bottom = 6.3,
    winH = 2.8,
    winW = 1.5,
    z = -s.wall / 2;
  if (open) {
    d.box(0, 0, z, pitch, bottom, s.wall, 0.04, ASHLAR);
    d.box(0, bottom + winH, z, pitch, s.attic - bottom - winH, s.wall, 0.055, ASHLAR);
    for (const sign of [-1, 1])
      d.box((sign * (pitch + winW)) / 4, bottom, z, (pitch - winW) / 2, winH, s.wall, 0.04, ASHLAR);
    d.box(0, bottom - 0.18, 0.08, winW + 0.43, 0.18, 0.46, 0.1);
  } else d.box(0, 0, z, pitch, s.attic, s.wall, 0.04, ASHLAR);
  d.box(-half + 0.17, 1.2, 0.13, 0.64, s.attic - 3, 0.44, 0.015);
  d.box(-half + 0.17, s.attic - 2, 0.17, 0.97, 0.33, 0.6, 0.05);
  return d.geometry();
}
function arcadeFrames(bays) {
  return bays.map((b) => {
    const m = new T.Matrix4(),
      k = b.width / pitch;
    // Local X along the chord, local Z outward. The same matrices feed both pens.
    return m.set(b.tx * k, 0, b.nx, b.x, 0, 1, 0, 0, b.tz * k, 0, b.nz, b.z, 0, 0, 0, 1);
  });
}
function stoneRings() {
  const d = new MeshDraft();
  function profile(points, wash) {
    for (let i = 1; i < points.length; i++) {
      const p = ([off, y]) => [s.a + off, s.b + off, y];
      ellipseBand(d, p(points[i - 1]), p(points[i]), wash, ASHLAR);
    }
  }
  const steps = [];
  for (let i = 0; i < STEPS.count; i++) {
    const off = STEPS.run * (STEPS.count - i);
    steps.push([off, STEPS.rise * i], [off, STEPS.rise * (i + 1)]);
  }
  profile([...steps, [-s.innerInset, 0.9]], 0.1);
  for (const order of ORDERS) {
    const ledge = order.base + order.arch + 1.1,
      top = order.base + order.height;
    profile(
      [
        [-0.04, ledge - 0.24],
        [0.48, ledge - 0.16],
        [0.57, ledge + 0.22],
        [0.08, ledge + 0.27],
      ],
      0.08,
    );
    profile(
      [
        [0.02, top - 0.65],
        [0.3, top - 0.6],
        [0.43, top - 0.29],
        [0.71, top - 0.17],
        [0.71, top + 0.07],
        [-7.1, top + 0.07],
      ],
      0.08,
    );
  }
  const top = ATTIC_BASE + s.attic;
  profile(
    [
      [-0.03, top - 1.12],
      [0.34, top - 0.96],
      [0.45, top - 0.65],
      [0.94, top - 0.43],
      [0.94, top],
      [0.66, top + 0.16],
      [-s.wall, top + 0.16],
    ],
    0.06,
  );
  return d.geometry();
}
function tiers() {
  const d = new MeshDraft(),
    gap = Math.asin(s.halfGate / s.arenaA);
  const bowl = (off, y) => [s.arenaA + off, s.arenaB + off, y];
  ellipseBand(d, bowl(0, 0), bowl(0, s.podium), 0.2, ASHLAR, 160, gap, TAU - gap);
  ellipseBand(d, bowl(0, 4.02), bowl(0, s.podium), 0.18, ASHLAR, 4, -gap, gap);
  ellipseBand(d, bowl(0, s.podium), bowl(2.4, s.podium), 0.06);
  const lanes = 20,
    halfLane = 0.012;
  for (const row of ROWS) {
    const { inner: off, outer: end, bottom: y, top, run } = row;
    const notch = row.i >= TICKET_ROW && row.outer <= TIER.mouth + 0.0001;
    function face(lo, hi, shade, kind, segments, a, b) {
      ellipseBand(d, lo, hi, shade, kind, segments, a, b);
    }
    for (let i = 0; i < lanes; i++) {
      const t = (i * TAU) / lanes,
        next = ((i + 1) * TAU) / lanes;
      const A = t + halfLane,
        B = next - halfLane;
      const slices =
        i === 0
          ? [
              [A, TIER.lo, 1],
              [TIER.lo, TIER.hi, 2],
              [TIER.hi, B, 5],
            ]
          : [[A, B, 7]];
      for (const [lo, hi, n] of slices) {
        if (notch && i === 0 && lo === TIER.lo) continue;
        face(bowl(off, y), bowl(off, top), 0.18, RISER, n, lo, hi);
        face(bowl(off, top), bowl(end, top), 0.035, SEAT, n, lo, hi);
      }
      if (row.i === TICKET_ROW - 1) {
        face(bowl(off, y), bowl(off, top), 0.18, RISER, 1, t - halfLane, t + halfLane);
        face(bowl(off, top), bowl(end, top), 0.035, SEAT, 1, t - halfLane, t + halfLane);
        continue;
      }
      const mid = off + run / 2,
        low = y + TIER_RISE / 2;
      for (const [lo, hi] of [
        [bowl(off, y), bowl(off, low)],
        [bowl(off, low), bowl(mid, low)],
        [bowl(mid, low), bowl(mid, top)],
        [bowl(mid, top), bowl(end, top)],
      ])
        face(lo, hi, 0.055, SEAT, 1, t - halfLane, t + halfLane);
      for (const side of [t - halfLane, t + halfLane]) {
        const pt = (o, h) => [(s.arenaA + o) * Math.sin(side), h, (s.arenaB + o) * Math.cos(side)];
        d.quad(pt(off, low), pt(mid, low), pt(mid, top), pt(off, top), 0.18, SEAT);
      }
    }
  }
  const last = ROWS[ROWS.length - 1];
  ellipseBand(d, bowl(last.outer, last.top), [s.a - s.wall, s.b - s.wall, last.top], 0.065);
  return d.geometry();
}
function lowerGallery() {
  const d = new MeshDraft(),
    a = s.a - s.innerInset,
    b = s.b - s.innerInset,
    gap = Math.asin(s.halfGate / a);
  for (const [lo, hi] of [
    [gap, TIER.lo],
    [TIER.hi, TAU - gap],
  ])
    ellipseBand(
      d,
      [a, b, s.base],
      [a, b, ATTIC_BASE],
      0.55,
      ASHLAR,
      Math.max(2, Math.ceil(((hi - lo) * 160) / TAU)),
      lo,
      hi,
    );
  // The XII entrance spandrel is part of the stair vault, not a second closed wall.
  ellipseBand(d, [a, b, passageCrown(aisleSouth)], [a, b, ATTIC_BASE], 0.55, ASHLAR, 4, -gap, gap);
  // The north end of this passage is an actual cut in the podium, not a dark painted arch.
  const r = s.halfGate,
    z0 = aisleNorth - 0.1,
    z1 = aisleSouth + 0.14,
    segments = 14;
  const vertex = (a, z, offset = 0) => [
    (r + offset) * Math.cos(a),
    passageCrown(z) - r + (r + offset) * Math.sin(a),
    z,
  ];
  for (const side of [-1, 1])
    d.quad(
      [side * r, passageFloor(z0), z0],
      [side * r, passageFloor(z1), z1],
      [side * r, passageCrown(z1) - r, z1],
      [side * r, passageCrown(z0) - r, z0],
      0.42,
      ASHLAR,
    );
  for (let i = 0; i < segments; i++) {
    const a = (Math.PI * i) / segments,
      b = (Math.PI * (i + 1)) / segments;
    d.quad(vertex(a, z0), vertex(a, z1), vertex(b, z1), vertex(b, z0), 0.51);
    for (const [z, top] of [
      [z0, s.podium],
      [z1, passageCrown(z1)],
    ]) {
      const p = vertex(a, z),
        q = vertex(b, z);
      d.quad(p, q, [q[0], top, z], [p[0], top, z], z === z1 ? 0.55 : 0.2, ASHLAR);
      const front = z + (z === z1 ? 0.016 : -0.016);
      d.quad(vertex(a, front), vertex(a, front, 0.18), vertex(b, front, 0.18), vertex(b, front), 0.12);
    }
    for (let z = z0 + 4; z < z1 - 1; z += 6.2) {
      d.quad(
        vertex(a, z, -0.09),
        vertex(a, z + 0.24, -0.09),
        vertex(b, z + 0.24, -0.09),
        vertex(b, z, -0.09),
        0.23,
      );
      d.quad(vertex(a, z), vertex(a, z, -0.09), vertex(b, z, -0.09), vertex(b, z), 0.34);
    }
  }
  d.quad(
    [-r, passageFloor(z0) + 0.01, z0],
    [r, passageFloor(z0) + 0.01, z0],
    [r, passageFloor(z1) + 0.01, z1],
    [-r, passageFloor(z1) + 0.01, z1],
    0.16,
    ASHLAR,
  );
  // A field annotation on each end identifies this particular study entrance.
  // Short pen strokes suggest a serif S; the marker occupies no walking space.
  for (const [z, y, dir] of [[z0 - 0.025, 4.31, -1]]) {
    const width = dir === 1 ? 0.8 : 0.45,
      h = width * 0.7;
    const point = (u, v, d = 0) => [u * width * dir, y + v * h, z + dir * d];
    d.quad(point(-0.62, -0.63), point(0.62, -0.63), point(0.62, 0.63), point(-0.62, 0.63), 0.025);
    const path = [
      [0.27, 0.32],
      [-0.07, 0.42],
      [-0.29, 0.25],
      [-0.21, 0.07],
      [0.2, -0.06],
      [0.3, -0.25],
      [0.1, -0.42],
      [-0.29, -0.34],
    ];
    for (let i = 1; i < path.length; i++) {
      const [u, v] = path[i - 1],
        [a, b] = path[i],
        len = Math.hypot(a - u, b - v),
        du = (-(b - v) / len) * 0.046,
        dv = ((a - u) / len) * 0.065;
      d.quad(
        point(u - du, v - dv, 0.008),
        point(a - du, b - dv, 0.008),
        point(a + du, b + dv, 0.008),
        point(u + du, v + dv, 0.008),
        0.1,
        RUBRIC,
      );
    }
  }
  for (const bay of BAYS) {
    const x = bay.left.x,
      z = bay.left.z,
      mag = Math.hypot(x / s.a ** 2, z / s.b ** 2),
      nx = x / s.a ** 2 / mag,
      nz = z / s.b ** 2 / mag;
    const p = (dep, y, side) => [x - nx * dep + nz * side, y, z - nz * dep - nx * side];
    for (const order of ORDERS.slice(1)) {
      for (const side of [-0.46, 0.46])
        d.quad(
          p(2.55, order.base, side),
          p(7.1, order.base, side),
          p(7.1, order.base + order.height, side),
          p(2.55, order.base + order.height, side),
          0.28,
        );
    }
  }
  return d.geometry();
}
export function buildLevel() {
  const level = [];
  const sectors = 8,
    pieces = [];
  for (const order of ORDERS) {
    pieces.push([arcadeBay(order), 0, order.base, 0], [column(order), -half, order.base, 0]);
  }
  for (const open of [true, false]) {
    const bay = combinePieces([...pieces, [atticBay(open), 0, ATTIC_BASE, 0]]);
    for (let sector = 0; sector < sectors; sector++) {
      const group = BAYS.slice(sector * 10, sector * 10 + 10).filter((b) => (b.i % 2 === 0) === open);
      level.push(batch(`Arcade ${sector + 1} / ${open ? 'windows' : 'wall'}`, bay, arcadeFrames(group)));
    }
  }
  level.push(batch('Close-up orders · south bays', orderRelief(), arcadeFrames(DETAIL_BAYS)));
  const masonry = splitSectors([stoneRings(), tiers(), lowerGallery(), spectatorMesh()], sectors);
  masonry.forEach((geometry, i) => level.push(batch(`Bowl, passage and ledges ${i + 1}`, geometry)));
  const ground = new MeshDraft();
  // Do not put a second floor underneath the sand or the sloping passage.
  ellipseBand(ground, [s.a, s.b, 0], [450, 450, 0], 0, GROUND);
  ellipseDisk(ground, s.arenaA, s.arenaB, 0, 0.07, SAND);
  worldDoodles(ground);
  level.push(batch('Apron and arena sand', ground.geometry()));
  return level;
}
