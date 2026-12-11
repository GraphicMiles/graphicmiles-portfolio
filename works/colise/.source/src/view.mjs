import { perchCamera } from './seat.mjs';
import { ringOffset, stairFloor, travelFloor } from './spectator.mjs';
import * as T from '../vendor/three.module.js';
import { STATIONS, SITE, BAYS, STEPS, clamp, withinEllipse, floorAt } from './site.mjs';
import { walkerAt } from './walk.mjs';

export function createView(id) {
  const spec = STATIONS[id];
  return spec.mode === 'walk'
    ? { id, mode: 'walk', body: walkerAt(spec) }
    : {
        id,
        mode: 'survey',
        az: spec.az,
        elev: spec.elev,
        zoom: spec.zoom,
        target: spec.target,
      };
}
export function orbit(view, dx, dy) {
  if (view.mode === 'survey') {
    view.az -= dx;
    view.elev = clamp(view.elev + dy, view.id === 'cavea' ? 0.37 : 0.12, 1.43);
  } else {
    const look = view.sitting ? view.perch : view.body;
    look.yaw -= dx;
    look.pitch = clamp(look.pitch - dy, -1.42, 1.42);
  }
}
export function magnify(view, logDelta) {
  if (view.mode === 'survey') view.zoom = clamp(view.zoom * Math.exp(logDelta), 0.65, 2.5);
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
  if (view.mode === 'walk') {
    const p = view.body;
    if (view.thirdPerson) {
      camera.fov = 68;
      camera.near = 0.12;
      camera.far = 660;
      const distance = view.followDistance || 5.2;
      const horizontal = distance * Math.cos(p.pitch * 0.35);
      camera.position.set(p.x + Math.sin(p.yaw) * horizontal, p.y + SITE.eye + 1.15 + Math.sin(p.pitch * 0.35) * distance, p.z + Math.cos(p.yaw) * horizontal);
      camera.lookAt(p.x, p.y + SITE.eye * 0.62, p.z);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      return;
    }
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
