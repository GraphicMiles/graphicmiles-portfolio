// All positions are metres. +Z is south; station zero is the south portal.
export const SITE = Object.freeze({
  a: 94.5,
  b: 78,
  arenaA: 43.25,
  arenaB: 27.25,
  bays: 80,
  base: 0.9,
  podium: 4.6,
  rows: 40,
  wall: 2.7,
  innerInset: 7,
  halfGate: 2.1,
  attic: 15.65,
  eye: 1.7,
  radius: 0.31,
});
// Four low stone boundary markers on the approach. Radius includes the base.
export const POSTS = Object.freeze([
  [-4.35, 112.6, 1.48],
  [4.65, 111.2, 1.36],
  [-4.66, 96.4, 1.43],
  [4.43, 97.1, 1.54],
]);
export const POST_RADIUS = 0.55;
export const ORDERS = Object.freeze([
  { name: 'Tuscan', base: 0.9, arch: 7.05, height: 11.75, radius: 0.52 },
  { name: 'Ionic', base: 12.65, arch: 6.45, height: 10.5, radius: 0.46 },
  { name: 'Corinthian', base: 23.15, arch: 6.4, height: 10.6, radius: 0.42 },
]);
export const ATTIC_BASE = ORDERS[ORDERS.length - 1].base + ORDERS[ORDERS.length - 1].height;
export const STEPS = Object.freeze({ count: 6, rise: 0.15, run: 0.45 });
export const TIER_RISE = 0.95 * Math.tan((37 * Math.PI) / 180);
export const TAU = Math.PI * 2;
export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
export const withinEllipse = (x, z, a, b) => (x / a) ** 2 + (z / b) ** 2 <= 1;

function makeArcTable() {
  const total = 4096,
    lengths = new Float64Array(total + 1);
  let px = 0,
    pz = SITE.b;
  for (let i = 1; i <= total; i++) {
    const t = (i * TAU) / total,
      x = SITE.a * Math.sin(t),
      z = SITE.b * Math.cos(t);
    lengths[i] = lengths[i - 1] + Math.hypot(x - px, z - pz);
    px = x;
    pz = z;
  }
  return lengths;
}
const arc = makeArcTable();
export const PERIMETER = arc[arc.length - 1];
export function station(fraction) {
  const length = (((fraction % 1) + 1) % 1) * PERIMETER;
  let lo = 0,
    hi = arc.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (arc[mid] <= length) lo = mid;
    else hi = mid;
  }
  const t = ((lo + (length - arc[lo]) / (arc[hi] - arc[lo])) * TAU) / (arc.length - 1);
  return { x: SITE.a * Math.sin(t), z: SITE.b * Math.cos(t), t };
}
export const BAYS = Object.freeze(
  Array.from({ length: SITE.bays }, (_, i) => {
    const left = station((i - 0.5) / SITE.bays),
      right = station((i + 0.5) / SITE.bays);
    const width = Math.hypot(right.x - left.x, right.z - left.z);
    const tx = (right.x - left.x) / width,
      tz = (right.z - left.z) / width;
    return {
      i,
      x: (right.x + left.x) / 2,
      z: (right.z + left.z) / 2,
      tx,
      tz,
      nx: -tz,
      nz: tx,
      width,
      left,
      right,
    };
  }),
);
export const aisleNorth = Math.sqrt(1 - (SITE.halfGate / SITE.arenaA) ** 2) * SITE.arenaB;
export const aisleSouth = SITE.b - SITE.innerInset;
export function passageFloor(z) {
  return SITE.base * clamp((z - aisleNorth) / (aisleSouth - aisleNorth), 0, 1);
}
export const passageCrown = (z) => 4.02 + 2.75 * clamp((z - aisleNorth) / (aisleSouth - aisleNorth), 0, 1);
export function floorAt(x, z) {
  for (let i = 0; i < STEPS.count; i++) {
    const offset = STEPS.run * (STEPS.count - i);
    if (!withinEllipse(x, z, SITE.a + offset, SITE.b + offset)) return STEPS.rise * i;
  }
  if (z > 0 && Math.abs(x) <= SITE.halfGate && z < aisleSouth) return passageFloor(z);
  if (withinEllipse(x, z, SITE.arenaA, SITE.arenaB)) return 0;
  return SITE.base;
}
export const STATIONS = Object.freeze({
  survey: {
    mode: 'survey',
    az: 0.61,
    elev: 0.32,
    target: [0, 12, 0],
    zoom: 1,
  },
  gate: {
    mode: 'walk',
    x: 0,
    z: 122,
    yaw: 0,
    pitch: 0.31,
  },
  arena: {
    mode: 'walk',
    x: 0,
    z: 17,
    yaw: 0.17,
    pitch: 0.12,
  },
  cavea: {
    mode: 'survey',
    az: -0.9,
    elev: 0.43,
    target: [0, 11, 0],
    zoom: 1,
  },
});
const earlierViews = new Map([
  ['approach', 'survey'],
  ['aerial', 'survey'],
  ['facade', 'gate'],
  ['detail', 'gate'],
  ['inside', 'arena'],
]);
export function resolveView(value) {
  return Object.prototype.hasOwnProperty.call(STATIONS, value)
    ? value
    : (earlierViews.get(value) ?? 'gate');
}
