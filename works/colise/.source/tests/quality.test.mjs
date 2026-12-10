import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { walkerAt, stepWalk, clearJump, FixedClock } from '../src/walk.mjs';
import { createView, placeCamera, orbit } from '../src/view.mjs';
import { STATIONS, SITE } from '../src/site.mjs';
import { TIER, MID_T, stairPoint, stairFloor } from '../src/spectator.mjs';
import { portalVisibility, stairRoom } from '../src/visibility.mjs';
import { FramePolicy, summarizeFrames } from '../src/frame-policy.mjs';
import {
  newFooting,
  stepFooting,
  drainFooting,
  footingActive,
  surfaceAt,
  clearFooting,
} from '../src/footing.mjs';
import { PerspectiveCamera, Sphere, Vector3 } from '../vendor/three.module.js';
const still = { side: 0, forward: 0, jump: false },
  dt = 1 / 120;
const near = (a, b, e = 1e-8) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);
function jumpSequence(earlyTicks, clear = false) {
  const b = walkerAt(STATIONS.gate),
    events = [];
  for (let i = 0; i < 260; i++) {
    // First jump lands at tick 118 with the fixed-step integrator.
    if (clear && i === 119 - earlyTicks + 1) clearJump(b);
    const e = stepWalk(b, { ...still, jump: i === 0 || i === 119 - earlyTicks }, dt);
    if (e.jumped) events.push(['jump', i]);
    if (e.landed) events.push(['land', i]);
  }
  return { b, events };
}
test('a new press 42 ms before contact jumps after landing; an expired press does not', () => {
  const buffered = jumpSequence(6).events,
    expired = jumpSequence(30).events;
  assert.equal(buffered.filter((e) => e[0] === 'jump').length, 2);
  assert.equal(expired.filter((e) => e[0] === 'jump').length, 1);
  assert.ok(buffered[2][1] - buffered[1][1] <= 1);
});
test('jump is press-triggered, not held auto-bounce; lifecycle cancellation clears a queued jump', () => {
  const b = walkerAt(STATIONS.gate);
  let jumps = 0;
  for (let i = 0; i < 360; i++) jumps += stepWalk(b, { ...still, jump: true }, dt).jumped;
  assert.equal(jumps, 1);
  assert.equal(b.grounded, true);
  assert.equal(jumpSequence(6, true).events.filter((e) => e[0] === 'jump').length, 1);
  clearJump(b);
  assert.equal(b.jumpBuffer, 0);
  assert.equal(b.jumpHeld, false);
});
test('footsteps follow actual distance, never input intent, walls, looking or time', () => {
  const f = newFooting(),
    b = walkerAt(STATIONS.gate);
  for (let i = 0; i < 1200; i++) stepFooting(f, { distance: 0, landed: false }, b, dt);
  assert.deepEqual(drainFooting(f), []);
  for (let i = 0; i < 120; i++) stepFooting(f, { distance: 4.8 * dt, landed: false }, b, dt);
  assert.equal(drainFooting(f).filter((e) => e.kind === 'step').length, 2);
  b.grounded = false;
  for (let i = 0; i < 120; i++) stepFooting(f, { distance: 4.8 * dt, landed: false }, b, dt);
  assert.deepEqual(drainFooting(f), []);
});
test('contact surfaces distinguish sand, covered vault and uncovered stone', () => {
  assert.equal(surfaceAt(walkerAt(STATIONS.arena)), 'sand');
  assert.equal(surfaceAt(walkerAt(STATIONS.gate)), 'stone');
  assert.equal(surfaceAt({ ...walkerAt(STATIONS.gate), x: 0, z: 50 }), 'vault');
  const [x, y, z] = stairPoint(MID_T, TIER.back - 3, stairFloor(TIER.back - 3));
  assert.equal(surfaceAt({ x, y, z, deck: 'stairs' }), 'vault');
  assert.equal(surfaceAt({ x, y, z, deck: 'tier' }), 'stone');
});
test('landing reports real impact, starts sound and spring together, then settles to exact idle', () => {
  const b = walkerAt(STATIONS.gate),
    f = newFooting();
  let impact = 0,
    events = [];
  for (let i = 0; i < 400; i++) {
    const c = stepWalk(b, { ...still, jump: i === 0 }, dt);
    stepFooting(f, c, b, dt);
    if (c.landed) {
      impact = c.impact;
      assert.ok(f.velocity < 0);
    }
    events.push(...drainFooting(f));
    assert.ok(Math.abs(f.offset) < 0.04);
  }
  assert.ok(impact > 4.7 && impact < 5.1);
  assert.equal(events.filter((e) => e.kind === 'land').length, 1);
  assert.equal(footingActive(f), false);
  assert.equal(f.offset, 0);
});
test('reduced-motion removes all feedback offsets and running zoom, but keeps contact sound events', () => {
  const b = walkerAt(STATIONS.gate),
    f = newFooting();
  for (let i = 0; i < 200; i++)
    stepFooting(f, { distance: 9 * dt, landed: i === 1, impact: 5 }, b, dt, true);
  assert.equal(f.offset + f.velocity + f.bob + f.fov, 0);
  assert.ok(drainFooting(f).length > 0);
  clearFooting(f);
  assert.equal(footingActive(f), false);
});
test('presentation policy ignores one spike, reduces repeated tails and recovers slowly with hysteresis', () => {
  const p = new FramePolicy();
  [...Array(7).fill(16.7), 150].forEach((ms) => p.observe(ms));
  near(p.scale, 1);
  Array(48)
    .fill(80)
    .forEach((ms) => p.observe(ms));
  assert.ok(p.scale >= 0.56 && p.scale < 0.65);
  const low = p.scale;
  Array(8)
    .fill(16.7)
    .forEach((ms) => p.observe(ms));
  near(p.scale, low);
  Array(16)
    .fill(16.7)
    .forEach((ms) => p.observe(ms));
  near(p.scale, low + 0.05);
  p.observe(150);
  p.resetWindow();
  assert.deepEqual(p.samples, []);
  const summary = summarizeFrames([10, 20, 50, 51, 100]);
  assert.deepEqual(summary, {
    samples: 5,
    medianMs: 50,
    p95Ms: 100,
    hitchesOver50: 2,
  });
});
test('room classification is conservative at roof, cheeks and both exits; explicit bypass leaves everything visible', () => {
  const r = (TIER.mouth + TIER.back) / 2,
    [x, y, z] = stairPoint(MID_T, r, stairFloor(r) + SITE.eye),
    cam = new PerspectiveCamera();
  cam.position.set(x, y, z);
  assert.equal(stairRoom(cam.position), true);
  const portal = portalVisibility(cam),
    local = new Sphere(new Vector3(0, 999, 0), 0.1);
  assert.equal(portal.allows('Bowl, passage and ledges 1', local), true);
  assert.equal(portal.allows('Bowl, passage and ledges 8', local), true);
  assert.equal(portalVisibility(cam, false).allows('any', local), true);
  for (const r of [TIER.mouth + 0.3, TIER.back - 0.5]) {
    cam.position.fromArray(stairPoint(MID_T, r, stairFloor(r) + SITE.eye));
    assert.equal(stairRoom(cam.position), false);
  }
  cam.position.set(x, 100, z);
  assert.equal(stairRoom(cam.position), false);
});
function trace(hz) {
  const clock = new FixedClock(),
    view = createView('gate'),
    cam = new PerspectiveCamera(),
    foot = newFooting();
  view.footing = foot;
  for (let i = 0; i < hz * 2; i++)
    clock.advance(1 / hz, (step) => {
      const c = stepWalk(view.body, { ...still, forward: 1 }, step);
      stepFooting(foot, c, view.body, step);
      orbit(view, 0.2 * step, -0.03 * step);
    });
  placeCamera(cam, view, 800, 450);
  return {
    body: view.body,
    camera: cam.position.toArray(),
    fov: cam.fov,
    rotation: cam.rotation.toArray().slice(0, 3),
  };
}
test('camera, FOV, movement and arrow-rate look traces agree at 30/60/90/120 Hz presentation', () => {
  const ref = trace(120);
  for (const hz of [30, 60, 90]) {
    const actual = trace(hz);
    for (const k of ['x', 'y', 'z', 'yaw', 'pitch']) near(actual.body[k], ref.body[k]);
    actual.camera.forEach((v, i) => near(v, ref.camera[i]));
    near(actual.fov, ref.fov);
    actual.rotation.forEach((v, i) => near(v, ref.rotation[i]));
  }
});
test('saved regression route poses produce stable repeatable camera projections without modifying the body', () => {
  const receipt = JSON.parse(
    readFileSync(new URL('./fixtures/quality-poses.json', import.meta.url), 'utf8'),
  );
  const cam = new PerspectiveCamera();
  for (const [name, body] of receipt.waypoints) {
    const v = createView('gate');
    Object.assign(v.body, body);
    const before = { ...v.body };
    placeCamera(cam, v, 390, 844);
    const a = cam.projectionMatrix.elements.slice(),
      pos = cam.position.toArray();
    placeCamera(cam, v, 390, 844);
    assert.deepEqual(cam.projectionMatrix.elements, a, name);
    assert.deepEqual(cam.position.toArray(), pos, name);
    assert.deepEqual(v.body, before);
  }
});

test('standing route camera remains inside the pinned pre-quality camera envelope in both orientations', () => {
  const fixture = JSON.parse(
    readFileSync(new URL('./fixtures/quality-poses.json', import.meta.url), 'utf8'),
  );
  const cam = new PerspectiveCamera();
  fixture.waypoints.forEach(([name, body], i) => {
    const v = createView('gate');
    Object.assign(v.body, body);
    for (const ref of fixture.cameras[i].frames) {
      placeCamera(cam, v, ref.width, ref.height);
      near(cam.fov, ref.fov);
      cam.position.toArray().forEach((x, k) => near(x, ref.position[k]));
      cam.projectionMatrix.elements.forEach((x, k) => near(x, ref.projection[k]));
    }
  });
});
