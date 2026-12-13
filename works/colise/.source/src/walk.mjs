import { TIER, atIntake, nextDeck, ringOffset, thetaAt, stairFloor, vaultY } from './spectator.mjs';
import {
  SITE as s,
  BAYS,
  POSTS,
  POST_RADIUS,
  clamp,
  floorAt,
  withinEllipse,
  passageCrown,
  aisleSouth,
} from './site.mjs';

export function canStand(x, z, radius = s.radius) {
  if (!Number.isFinite(x + z) || Math.hypot(x, z) > 218 - radius) return false;
  if (z > 94 && z < 115 && Math.abs(x) < 6) {
    for (const [px, pz] of POSTS)
      if ((x - px) ** 2 + (z - pz) ** 2 < (POST_RADIUS + radius) ** 2) return false;
  }
  if (atIntake(x, z, radius)) return true;
  if (withinEllipse(x, z, s.arenaA - radius, s.arenaB - radius)) return true;
  if (z > 0 && Math.abs(x) <= s.halfGate - radius && z <= s.b + 1) return true;
  if (withinEllipse(x, z, s.a - s.innerInset + radius, s.b - s.innerInset + radius)) return false;
  if (!withinEllipse(x, z, s.a + 1 + radius, s.b + 1 + radius)) return true;
  // The actual chord frames, rather than equal angular slices, locate the arcade piers.
  for (const bay of BAYS) {
    const dx = x - bay.x,
      dz = z - bay.z;
    if (Math.abs(dx) + Math.abs(dz) > 11) continue;
    const u = dx * bay.tx + dz * bay.tz,
      v = dx * bay.nx + dz * bay.nz;
    if (
      Math.abs(u) <= bay.width / 2 + radius &&
      Math.abs(u) > s.halfGate - radius &&
      v < 0.64 + radius &&
      v > -s.wall - radius
    )
      return false;
  }
  return true;
}
export function walkerAt(view) {
  return {
    deck: 'ground',
    x: view.x,
    z: view.z,
    y: floorAt(view.x, view.z),
    yaw: view.yaw,
    pitch: view.pitch,
    vy: 0,
    grounded: true,
    jumpBuffer: 0,
    jumpHeld: false,
  };
}
function headroom(x, z, deck) {
  if (deck === 'tier') return Infinity;
  if (deck === 'stairs') {
    const r = ringOffset(x, z);
    if (r < TIER.mouth - 0.15) return Infinity;
    const t = thetaAt(x, z, r),
      edgeT = t + (Math.sign(t - (TIER.lo + TIER.hi) / 2) * (s.radius + 0.1)) / (s.arenaA + r);
    return vaultY(edgeT, r + 0.25) - 0.12;
  }
  if (z < s.arenaB - 0.7 || z > aisleSouth + 0.5 || Math.abs(x) >= s.halfGate) return Infinity;
  // The applied vault ribs project 9 cm inward; the body is a disc, not a point.
  const r = s.halfGate - 0.1,
    edge = Math.min(r, Math.abs(x) + s.radius);
  return passageCrown(z) - s.halfGate + Math.sqrt(r ** 2 - edge ** 2);
}
export function support(x, z, from) {
  if (from === 'stairs' || from === 'tier') return nextDeck(x, z, from);
  if (!canStand(x, z)) return null;
  return atIntake(x, z) && ringOffset(x, z) < TIER.back ? 'stairs' : 'ground';
}
export function feetAt(x, z, deck) {
  return deck === 'tier'
    ? TIER.y
    : deck === 'stairs'
      ? stairFloor(ringOffset(x, z))
      : floorAt(x, z);
}
export function clearJump(body) {
  body.jumpBuffer = 0;
  body.jumpHeld = false;
}
export function stepWalk(body, input, dt) {
  if (input.jump && !body.jumpHeld) body.jumpBuffer = 0.15;
  else body.jumpBuffer = Math.max(0, (body.jumpBuffer || 0) - dt);
  body.jumpHeld = !!input.jump;
  let jumped = false,
    landed = false,
    impact = 0;
  const speed = input.speed ?? (input.run ? 9 : 4.8),
    cs = Math.cos(body.yaw),
    sn = Math.sin(body.yaw);
  const inv = 1 / Math.max(1, Math.hypot(input.side, input.forward));
  const dx = (input.side * cs - input.forward * sn) * inv * speed * dt;
  const dz = (-input.forward * cs - input.side * sn) * inv * speed * dt;
  // Slide along a wall, but finish the last partial step up to it. Otherwise
  // sprinting would leave a larger invisible gap than walking at the same wall.
  function moveAxis(axis, distance) {
    if (!distance) return;
    const x = body.x,
      z = body.z;
    const clear = (t) =>
      support(
        x + (axis === 'x' ? distance * t : 0),
        z + (axis === 'z' ? distance * t : 0),
        body.deck,
      );
    const deck = clear(1);
    if (deck) {
      body[axis] += distance;
      body.deck = deck;
      return;
    }
    let low = 0,
      high = 1;
    for (let k = 0; k < 5; k++) {
      const mid = (low + high) * 0.5;
      if (clear(mid)) low = mid;
      else high = mid;
    }
    if (low) {
      body.deck = clear(low);
      body[axis] += distance * low;
    }
  }
  const oldX = body.x,
    oldZ = body.z;
  moveAxis('x', dx);
  moveAxis('z', dz);
  // Preserve the component along an oblique cheek wall or curved railing.
  // Without this a perfectly straight thumb push sticks to the converging stair.
  const remX = dx - (body.x - oldX),
    remZ = dz - (body.z - oldZ);
  if (
    Math.abs(remX) + Math.abs(remZ) > 0.00008 &&
    (body.deck !== 'ground' || atIntake(body.x, body.z))
  ) {
    const r = ringOffset(body.x, body.z),
      t = thetaAt(body.x, body.z, r);
    let x, z;
    // The last shoulder-width after crossing onto the tier is still between
    // the jambs: slide down their tangent until the entire disc is in the aisle.
    if (body.deck === 'tier' && r <= TIER.outer - s.radius - 0.02 + 0.000001) {
      const a = s.arenaA + r,
        b = s.arenaB + r,
        tx = a * Math.cos(t),
        tz = -b * Math.sin(t);
      const a1 = t + (tx * remX + tz * remZ) / (tx * tx + tz * tz);
      x = a * Math.sin(a1);
      z = b * Math.cos(a1);
    } else {
      const side = Math.abs(t - TIER.lo) < Math.abs(t - TIER.hi) ? TIER.lo : TIER.hi;
      const tx = Math.sin(side),
        tz = Math.cos(side),
        along = tx * remX + tz * remZ;
      x = body.x + along * tx;
      z = body.z + along * tz;
    }
    const deck = support(x, z, body.deck);
    if (deck) {
      body.x = x;
      body.z = z;
      body.deck = deck;
    }
  } else if (
    body.deck === 'ground' &&
    body.z > 94 &&
    body.z < 115 &&
    Math.abs(remX) + Math.abs(remZ) > 0.00008
  ) {
    // Aiming straight at the numbered gate grazes one of the circular bollards.
    // Project an oblique hit along its rim; a head-on impact still stops dead.
    for (const [cx, cz] of POSTS) {
      const px = body.x - cx,
        pz = body.z - cz,
        len = Math.hypot(px, pz);
      if (len > POST_RADIUS + s.radius + 0.012) continue;
      const t = Math.atan2(px, pz) + (pz * remX - px * remZ) / (len * len);
      const r = Math.max(POST_RADIUS + s.radius + 0.000001, len),
        x = cx + r * Math.sin(t),
        z = cz + r * Math.cos(t);
      if (canStand(x, z)) {
        body.x = x;
        body.z = z;
      }
      break;
    }
  }
  const floor = feetAt(body.x, body.z, body.deck);
  if (body.grounded && body.jumpBuffer > 0) {
    body.jumpBuffer = 0;
    jumped = true;
    body.grounded = false;
    body.vy = 4.9;
  }
  if (body.grounded) body.y = floor;
  else {
    body.vy -= 9.81 * dt;
    body.y += body.vy * dt;
    const maxFeet = headroom(body.x, body.z, body.deck) - s.eye - 0.12;
    if (body.y > maxFeet) {
      body.y = maxFeet;
      body.vy = Math.min(0, body.vy);
    }
    if (body.y <= floor) {
      body.y = floor;
      impact = Math.max(0, -body.vy);
      landed = true;
      body.vy = 0;
      body.grounded = true;
    }
  }
  return {
    jumped,
    landed,
    impact,
    distance: Math.hypot(body.x - oldX, body.z - oldZ),
  };
}
export class FixedClock {
  remainder = 0;
  advance(seconds, tick) {
    this.remainder += clamp(seconds, 0, 0.25);
    const step = 1 / 120;
    while (this.remainder >= step - 1e-9) {
      tick(step);
      this.remainder -= step;
    }
  }
  reset() {
    this.remainder = 0;
  }
}
export function locationAt(x, z, deck = 'ground') {
  if (deck === 'tier') return 'Lower seating aisle';
  if (deck === 'stairs') return ringOffset(x, z) < TIER.mouth ? 'Open stair' : 'Spectator stair';
  if (withinEllipse(x, z, s.arenaA, s.arenaB)) return 'Arena floor';
  if (withinEllipse(x, z, s.a - s.innerInset, s.b - s.innerInset)) return 'South passage';
  if (withinEllipse(x, z, s.a + 1, s.b + 1)) return 'Lower arcade';
  return 'Exterior approach';
}
