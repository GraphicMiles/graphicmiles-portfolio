// Shared section of the lower cavea. r is an offset in metres outside the arena
// ellipse; t=0 is south. This is a playable circulation study, not a gate survey.
import { SITE as s, TIER_RISE, clamp } from './site.mjs';
export const TICKET_ROW = 12;
let edge = 2.4;
export const ROWS = Object.freeze(
  Array.from({ length: s.rows }, (_, i) => {
    const inner = edge,
      run = 0.95 + (i === TICKET_ROW - 1 ? 1.5 : i === 19 ? 1.7 : 0);
    edge += run;
    return Object.freeze({
      i,
      inner,
      outer: edge,
      run,
      bottom: s.podium + i * TIER_RISE,
      top: s.podium + (i + 1) * TIER_RISE,
    });
  }),
);
const aisle = ROWS[TICKET_ROW - 1];
export const TIER = Object.freeze({
  inner: aisle.inner,
  outer: aisle.outer,
  y: aisle.top,
  rail: 0.24,
  lo: 0.052,
  hi: 0.126,
  back: s.b - s.innerInset - s.arenaB,
  mouth: ROWS[17].outer,
  seatT: 0.242,
});
export const MID_T = (TIER.lo + TIER.hi) / 2;
export function bowlPoint(t, r, y = 0) {
  return [(s.arenaA + r) * Math.sin(t), y, (s.arenaB + r) * Math.cos(t)];
}
// The last metre meets the slightly different aspect ratio of the gallery wall.
export function stairPoint(t, r, y = 0) {
  const p = bowlPoint(t, r, y);
  p[0] += 0.5 * clamp(r - TIER.back + 1, 0, 1) * Math.sin(t);
  return p;
}
export function ringOffset(x, z) {
  const d = Math.hypot(x, z);
  if (d < 1) return -s.arenaB;
  let r = Math.max(-s.arenaB + 1, d - Math.hypot((s.arenaA * x) / d, (s.arenaB * z) / d));
  for (let i = 0; i < 4; i++) {
    const a = s.arenaA + r,
      b = s.arenaB + r,
      q = (x / a) ** 2,
      k = (z / b) ** 2;
    r += (q + k - 1) / (2 * (q / a + k / b));
  }
  return r;
}
export function thetaAt(x, z, r = ringOffset(x, z)) {
  return Math.atan2(x / (s.arenaA + r), z / (s.arenaB + r));
}
const count = 32,
  vestibule = 1.3,
  rest = 2.0,
  topFlat = 0.78;
const run = (TIER.back - TIER.outer - vestibule - rest - topFlat) / (count * 2),
  rise = (TIER.y - s.base) / (count * 2);
const pieces = [];
let r = TIER.back,
  y = s.base;
function span(length, height, flight) {
  const start = r;
  r -= length;
  pieces.push(Object.freeze({ start, end: r, y: height, flight }));
}
span(vestibule, y, 0);
for (let f = 1; f <= 2; f++) {
  for (let i = 0; i < count; i++) {
    y += rise;
    span(run, y, f);
  }
  if (f === 1) span(rest, y, 0);
}
span(topFlat, TIER.y, 0);
export const TREADS = Object.freeze(pieces);
export function treadAt(r) {
  let a = 0,
    b = TREADS.length - 1;
  while (a < b) {
    const m = (a + b) >> 1;
    if (r < TREADS[m].end) a = m + 1;
    else b = m;
  }
  return TREADS[a];
}
export const stairFloor = (r) => treadAt(r).y;
// Smooth optical rise, while the actual grounded feet still follow every tread.
export function travelFloor(r) {
  const step = treadAt(r);
  return step.flight ? step.y - rise * clamp((r - step.end) / run, 0, 1) : step.y;
}
export function vaultSpring(r) {
  return travelFloor(r) + 2.42;
}
export function vaultY(t, r) {
  const u = clamp((t - MID_T) / ((TIER.hi - TIER.lo) * 0.5), -1, 1);
  return vaultSpring(r) + 1.63 * Math.sqrt(1 - u * u);
}
export function clearMouth(x, z, radius = s.radius) {
  if (z <= 0 || x < 1 || x > 13) return false;
  const side = (t) =>
    (x - s.arenaA * Math.sin(t)) * Math.cos(t) - (z - s.arenaB * Math.cos(t)) * Math.sin(t);
  // The intake splays 6 cm into the ambulatory; allow for that and the tread cheeks.
  return side(TIER.lo) >= radius + 0.08 && side(TIER.hi) <= -radius - 0.08;
}
export function atIntake(x, z, radius = s.radius) {
  if (z < 68 || z > 72 || !clearMouth(x, z, radius)) return false;
  const r = ringOffset(x, z);
  return r >= TIER.back - 0.6 && r <= TIER.back + radius + 0.17;
}
// A layered support graph: an aisle over the original tunnel cannot be reached
// from below, even where both floors have exactly the same world X and Z.
export function nextDeck(x, z, from, radius = s.radius) {
  if (from !== 'stairs' && from !== 'tier') return null;
  const r = ringOffset(x, z),
    opening = clearMouth(x, z, radius);
  if (r >= TIER.inner + TIER.rail + radius + 0.02 && r <= TIER.outer - (opening ? 0 : radius + 0.02))
    return 'tier';
  if (opening && r > TIER.outer && r <= TIER.back + 0.15) return r >= TIER.back ? 'ground' : 'stairs';
  return null;
}
export const BENCH = Object.freeze(bowlPoint(TIER.seatT, TIER.outer + 0.37, TIER.y + TIER_RISE));
export const SEAT_STOP = Object.freeze(bowlPoint(TIER.seatT, (TIER.inner + TIER.outer) / 2, TIER.y));
export const INTAKE = Object.freeze(stairPoint(MID_T, TIER.back, s.base));
export const EXIT = Object.freeze(bowlPoint(MID_T, TIER.outer, TIER.y));
export function seatInReach(body) {
  return (
    body.deck === 'tier' && body.grounded && Math.hypot(body.x - SEAT_STOP[0], body.z - SEAT_STOP[2]) < 1.52
  );
}
