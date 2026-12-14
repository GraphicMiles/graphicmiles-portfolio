import { perchCamera } from './seat.mjs';
import { ringOffset, stairFloor, travelFloor, thetaAt, TIER } from './spectator.mjs';
import * as T from '../vendor/three.module.js';
import { STATIONS, SITE, BAYS, STEPS, clamp, withinEllipse, floorAt, aisleSouth } from './site.mjs';
import { walkerAt, canStand, feetAt } from './walk.mjs';

export function createView(id, follow = false) {
  const spec = STATIONS[id];
  return spec.mode === 'walk'
    ? { id, mode: follow ? 'follow' : 'walk', body: walkerAt(spec) }
    : {
        id,
        mode: 'survey',
        az: spec.az,
        elev: spec.elev,
        zoom: spec.zoom,
        target: spec.target,
      };
}
// Where the follow camera may stand for a body on a given deck: building
// envelope, stair-wedge cheeks, tier aisle/rake limit, passage corridor and
// the shared ground rules (piers, bollards, podium wall).
export function followAllowed(x, z, body) {
  const { a, b } = SITE;
  // The envelope only prevents crossing the building shell: camera and body
  // must stay on the same side (the south approach is legitimately outside).
  const camIn = withinEllipse(x, z, a + 0.4, b + 0.4),
    bodyIn = withinEllipse(body.x, body.z, a + 0.4, b + 0.4);
  if (camIn !== bodyIn) return false;
  if (body.deck === 'tier') return ringOffset(x, z) <= TIER.outer + 2.0;
  if (body.deck === 'stairs') {
    const r = ringOffset(x, z);
    if (r < TIER.outer - 4 || r > TIER.back + 4) return false;
    if (r > TIER.outer + 0.5) {
      const t = thetaAt(x, z, r), m = 0.018;
      if (t < TIER.lo - m || t > TIER.hi + m) return false;
    }
    return true;
  }
  const inPassage =
    Math.abs(body.x) < SITE.halfGate &&
    body.z > SITE.arenaB - 1 &&
    body.z < aisleSouth + 1;
  if (inPassage)
    return Math.abs(x) <= SITE.halfGate - 0.3 && z <= SITE.b - 0.4;
  return canStand(x, z, 0.2);
}
export function orbit(view, dx, dy) {
  if (view.mode === 'survey') {
    view.az -= dx;
    view.elev = clamp(view.elev + dy, view.id === 'cavea' ? 0.37 : 0.12, 1.43);
  } else if (view.mode === 'follow') {
    // Azimuth turns the body (movement faces where you look); elevation
    // orbits the camera around the character instead of a dead body pitch.
    view.body.yaw -= dx;
    view.camPitch = clamp((view.camPitch || 0) + dy, -0.1, 0.85);
  } else {
    const look = view.sitting ? view.perch : view.body;
    look.yaw -= dx;
    look.pitch = clamp(look.pitch - dy, -1.42, 1.42);
  }
}
export function magnify(view, logDelta) {
  if (view.mode === 'survey') view.zoom = clamp(view.zoom * Math.exp(logDelta), 0.65, 2.5);
  else if (view.mode === 'follow')
    view.followDist = clamp((view.followDist || 4.15) * Math.exp(logDelta), 2.7, 7.2);
}
// Fit the projected masonry, not a sphere that would leave a small model on phones.
function exteriorDistance(v, camera) {
  const tv = Math.tan((camera.fov * Math.PI) / 360),
    sa = Math.sin(v.az),
    ca = Math.cos(v.az),
    se = Math.sin(v.elev),
    ce = Math.cos(v.elev);
  let distance = 0;
  for (const { x, z } of BAYS) {
    const side = x * ca - z * sa,
      along = x * sa + z * ca;
    for (const y of [-v.target[1], 49.56 - v.target[1]]) {
      const up = y * ce - along * se,
        depth = y * se + along * ce;
      distance = Math.max(
        distance,
        depth + Math.abs(side) / (tv * camera.aspect * 0.89),
        depth + up / (tv * 0.72),
        depth - up / (tv * 0.76),
      );
    }
  }
  return distance;
}
// Smooth only the eye over the six exterior nosings. Interpolate between
// consecutive ellipse contours; the feet and all collisions stay on stone.
export function approachOffset(x, z) {
  const { a, b } = SITE,
    run = STEPS.run;
  if (
    !withinEllipse(x, z, a + run * STEPS.count, b + run * STEPS.count) ||
    withinEllipse(x, z, a, b)
  )
    return 0;
  const n = Math.round(floorAt(x, z) / STEPS.rise),
    outer = run * (STEPS.count - n + 1);
  const level = (r) => (x / (a + r)) ** 2 + (z / (b + r)) ** 2 - 1;
  const lo = level(outer),
    hi = level(outer - run);
  return -STEPS.rise * clamp(hi / (hi - lo), 0, 1);
}
export function placeCamera(camera, view, width, height) {
  camera.aspect = width / height;
  if (view.mode === 'follow') {
    // Third-person chase: behind the body along its yaw, damped, with a
    // look-ahead along the feet direction. Follows every stepWalk pose —
    // the avatar (not the camera) carries the character.
    const p = view.body;
    const sx = Math.sin(p.yaw), cz = Math.cos(p.yaw);
    const dist = (view.followDist || 4.15) + (p.grounded ? 0 : 0.45),
      pitch = view.camPitch || 0,
      horiz = Math.cos(pitch) * dist,
      rise = Math.sin(pitch) * dist,
      heightOff = 1.78,
      lead = 1.7,
      lookH = 1.45;
    let tx = p.x + sx * horiz, ty = p.y + heightOff + rise, tz = p.z + cz * horiz;
    // Keep the camera inside the hall: envelope, deck-aware band limits and
    // passage walls, then never below the stone it hovers over.
    if (!followAllowed(tx, tz, p)) {
      const bx = p.x, bz = p.z;
      let lo = 0.16, hi = 1;
      for (let k = 0; k < 7; k++) {
        const m = (lo + hi) / 2;
        if (followAllowed(bx + (tx - bx) * m, bz + (tz - bz) * m, p)) lo = m;
        else hi = m;
      }
      tx = bx + (tx - bx) * lo;
      tz = bz + (tz - bz) * lo;
    }
    ty = Math.max(ty, feetAt(tx, tz, p.deck) + 0.35);
    const lx = p.x - sx * lead, ly = p.y + lookH, lz = p.z - cz * lead;
    const now = performance.now();
    if (!view.fc) view.fc = { px: tx, py: ty, pz: tz, lx, ly, lz, t: now };
    const fc = view.fc;
    const sdt = Math.min(0.1, Math.max(0.001, (now - fc.t) / 1000));
    fc.t = now;
    const kP = 1 - Math.exp(-sdt * 11), kL = 1 - Math.exp(-sdt * 14);
    fc.px += (tx - fc.px) * kP;
    fc.py += (ty - fc.py) * kP;
    fc.pz += (tz - fc.pz) * kP;
    // Safety: the damped position may transiently trail a moving target past
    // the hall limits — clamp the state itself so the camera never renders out.
    if (!followAllowed(fc.px, fc.pz, p)) {
      const bx = p.x, bz = p.z;
      let lo = 0.16, hi = 1;
      for (let k = 0; k < 7; k++) {
        const m = (lo + hi) / 2;
        if (followAllowed(bx + (fc.px - bx) * m, bz + (fc.pz - bz) * m, p)) lo = m;
        else hi = m;
      }
      fc.px = bx + (fc.px - bx) * lo;
      fc.pz = bz + (fc.pz - bz) * lo;
    }
    fc.py = Math.max(fc.py, feetAt(fc.px, fc.pz, p.deck) + 0.35);
    fc.lx += (lx - fc.lx) * kL;
    fc.ly += (ly - fc.ly) * kL;
    fc.lz += (lz - fc.lz) * kL;
    camera.fov = 58;
    camera.near = 0.12;
    camera.far = 660;
    camera.position.set(fc.px, fc.py, fc.pz);
    camera.lookAt(fc.lx, fc.ly, fc.lz);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    return;
  }
  if (view.mode === 'walk') {
    const p = view.body;
    camera.fov = 82;
    camera.near = 0.12;
    camera.far = 660;
    const r = p.deck === 'stairs' ? ringOffset(p.x, p.z) : 0;
    const soften = r
      ? travelFloor(r) - stairFloor(r)
      : p.deck === 'ground'
        ? approachOffset(p.x, p.z)
        : 0;
    camera.position.set(p.x, p.y + SITE.eye + soften, p.z);
    camera.rotation.order = 'YXZ';
    camera.rotation.set(p.pitch, p.yaw, 0);
    if (view.footing && !view.sitting && !view.sitBlend) {
      camera.position.y += view.footing.offset + view.footing.bob;
      camera.fov += view.footing.fov;
    }
    perchCamera(camera, view);
  } else {
    const inside = view.id === 'cavea';
    camera.fov = inside ? 62 : 35;
    camera.near = inside ? 0.4 : 1.2;
    camera.far = 2200;
    const dist = inside
      ? clamp(66 / view.zoom, 40, 82)
      : Math.max(110, exteriorDistance(view, camera) / view.zoom);
    const [x, y, z] = view.target,
      flat = dist * Math.cos(view.elev);
    camera.position.set(
      x + flat * Math.sin(view.az),
      y + dist * Math.sin(view.elev),
      z + flat * Math.cos(view.az),
    );
    camera.lookAt(x, y, z);
  }
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}
