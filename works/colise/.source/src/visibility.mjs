import {
  TIER,
  MID_T,
  ringOffset,
  thetaAt,
  stairPoint,
  stairFloor,
  vaultSpring,
} from './spectator.mjs';

// Only the fully enclosed part of XII is a room. Open stairs, the mouth,
// exterior, seating, and orbit use ordinary frustum visibility. The two generous
// rectangles enclose every exit from this room, not a list sampled at one pose.
const section = (r) => {
  const a = stairPoint(TIER.lo, r),
    b = stairPoint(TIER.hi, r);
  return {
    x0: a[0] - 0.5,
    x1: b[0] + 0.5,
    z0: Math.min(a[2], b[2]) - 0.5,
    z1: Math.max(a[2], b[2]) + 0.5,
    y0: stairFloor(r) - 0.5,
    y1: vaultSpring(r) + 2.2,
  };
};
const inner = section(TIER.mouth),
  outer = section(TIER.back);
function cone(eye, box, z) {
  const corners = [
    [box.x0, box.y0, z],
    [box.x1, box.y0, z],
    [box.x1, box.y1, z],
    [box.x0, box.y1, z],
  ];
  const cx = (box.x0 + box.x1) / 2 - eye.x,
    cy = (box.y0 + box.y1) / 2 - eye.y,
    cz = z - eye.z;
  return corners.map((a, i) => {
    const b = corners[(i + 1) % 4],
      ax = a[0] - eye.x,
      ay = a[1] - eye.y,
      az = a[2] - eye.z,
      bx = b[0] - eye.x,
      by = b[1] - eye.y,
      bz = b[2] - eye.z;
    let x = ay * bz - az * by,
      y = az * bx - ax * bz,
      z = ax * by - ay * bx;
    const k = (x * cx + y * cy + z * cz < 0 ? -1 : 1) / (Math.hypot(x, y, z) || 1);
    x *= k;
    y *= k;
    z *= k;
    return { x, y, z, w: -(x * eye.x + y * eye.y + z * eye.z) };
  });
}
export function stairRoom(eye) {
  const r = ringOffset(eye.x, eye.z),
    t = thetaAt(eye.x, eye.z, r);
  return (
    eye.z > 0 &&
    r > TIER.mouth + 1 &&
    r < TIER.back - 1.4 &&
    Math.abs(t - MID_T) < (TIER.hi - TIER.lo) / 2 - 0.009 &&
    eye.y > stairFloor(r) + 0.3 &&
    eye.y < vaultSpring(r) - 0.25
  );
}
export function portalVisibility(camera, enabled = true, height = Infinity) {
  const eye = camera.position;
  if (!enabled || !stairRoom(eye)) return { room: 'open', allows: () => true };
  const exits = [cone(eye, inner, inner.z0), cone(eye, outer, outer.z1)];
  const tanHalf = 1 / camera.projectionMatrix.elements[5];
  return {
    room: 'covered stair',
    allows(name, sphere) {
      // The complete locally authored shell includes both sides of the sector seam.
      if (name === 'Bowl, passage and ledges 1' || name === 'Bowl, passage and ledges 8')
        return true;
      const { x, y, z } = sphere.center;
      // A sphere just past a portal plane can still show a centre-hit sliver
      // (and any resampling exposes it), so pad by the live pixel footprint;
      // at normal resolutions the 0.3 floor rules.
      const d = Math.hypot(x - eye.x, y - eye.y, z - eye.z),
        slack = height > 0 ? (3 * d * tanHalf) / height : 0,
        pad = Math.max(0.3, slack);
      return exits.some((planes) =>
        planes.every((p) => p.x * x + p.y * y + p.z * z + p.w >= -sphere.radius - pad),
      );
    },
  };
}
