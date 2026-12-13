import { clamp } from './site.mjs';
const WALK = 4.8,
  RUN = 9;
export const restRadius = 0.12;
const smooth = (x) => x * x * (3 - 2 * x);
// One continuous radial response: a quiet centre, a walking band and then a
// gradual increase at the outer edge. Diagonals have exactly the same range.
export function readStick(x, y) {
  const l = Math.hypot(x, y),
    r = Math.min(1, l);
  if (r <= restRadius) return { side: 0, forward: 0, stride: 0 };
  const a = (r - restRadius) / (1 - restRadius),
    fine = a * (0.84 + 0.16 * a);
  return { side: (fine * x) / l, forward: (-fine * y) / l, stride: smooth(clamp((r - 0.79) / 0.21, 0, 1)) };
}
export const newDrive = () => ({ x: 0, z: 0 });
// Ease only into a command; stop a released/reversed axis immediately. No
// coasting after a thumb lifts, no velocity to restore after a menu or blur.
export function brake(d, side, forward) {
  if (d.x * side <= 0) d.x = 0;
  if (d.z * forward <= 0) d.z = 0;
}
export function motor(d, side, forward, stride, dt) {
  const speed = WALK + (RUN - WALK) * clamp(stride, 0, 1),
    s = speed / Math.max(1, Math.hypot(side, forward));
  const tx = side * s,
    tz = forward * s;
  brake(d, tx, tz);
  const dx = tx - d.x,
    dz = tz - d.z,
    dist = Math.hypot(dx, dz),
    change = Math.min(1, (60 * dt) / Math.max(1e-10, dist));
  d.x += dx * change;
  d.z += dz * change;
  // stepWalk consumes a normalized pair and a speed, and owns ALL collision.
  const v = Math.hypot(d.x, d.z);
  return { side: v ? d.x / v : 0, forward: v ? d.z / v : 0, speed: v };
}
export function pointerGain(mode, type, shortSide) {
  if (type !== 'touch') return mode === 'survey' ? 0.006 : 0.0042;
  return clamp((mode === 'survey' ? 2.6 : 2.32) / Math.max(1, shortSide), 0.0048, 0.0078);
}
