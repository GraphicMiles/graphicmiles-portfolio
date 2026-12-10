import test from 'node:test';
import assert from 'node:assert/strict';
import { SITE as s, STATIONS, BAYS, POSTS, POST_RADIUS } from '../src/site.mjs';
import { walkerAt, stepWalk, locationAt, support, feetAt } from '../src/walk.mjs';
import {
  TIER as q,
  TREADS,
  MID_T,
  stairPoint,
  bowlPoint,
  ringOffset,
  stairFloor,
  travelFloor,
  seatInReach,
  SEAT_STOP,
  BENCH,
} from '../src/spectator.mjs';
import { newJourney, itinerary } from '../src/journey.mjs';
import { useBench, settle, settling } from '../src/seat.mjs';
import { createView, placeCamera, orbit } from '../src/view.mjs';
import { PerspectiveCamera } from '../vendor/three.module.js';
const dt = 1 / 120;
const still = { side: 0, forward: 0, run: false, jump: false };
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} not within ${e} of ${b}`);
function drive(b, target, limit = 3600) {
  for (let i = 0; i < limit; i++) {
    const dx = target[0] - b.x,
      dz = target[2] - b.z,
      l = Math.hypot(dx, dz);
    if (l < 0.08) return;
    stepWalk(b, { ...still, side: dx / l, forward: -dz / l, run: true }, dt);
  }
  assert.fail(`blocked at ${b.x},${b.z},${b.deck}, heading to ${target}`);
}
function press(b, n, input = {}) {
  for (let k = 0; k < n; k++) stepWalk(b, { ...still, ...input }, dt);
}

test('XII is reachable from the central arcade on foot: 64 modest risers, level landing, ring aisle and the identical reverse route', () => {
  const b = walkerAt(STATIONS.gate);
  drive(b, [0, 0, 73]);
  drive(b, stairPoint(MID_T, q.back + 1));
  let last = s.base,
    heights = new Set(),
    places = new Set();
  for (const st of TREADS) {
    const r = (st.start + st.end) / 2;
    drive(b, stairPoint(MID_T, r));
    assert.ok(b.grounded);
    near(b.y, st.y);
    heights.add(Math.round(st.y * 1000));
    assert.ok(st.y >= last - 1e-8 && st.y - last < 0.2);
    last = st.y;
    places.add(locationAt(b.x, b.z, b.deck));
  }
  assert.equal(heights.size, 65);
  assert.equal(TREADS.filter((v) => !v.flight && v.end > q.outer + 1 && v.start < q.back - 0.01).length, 1);
  assert.deepEqual([...places], ['Spectator stair', 'Open stair']);
  drive(b, bowlPoint(MID_T, (q.inner + q.outer) / 2));
  drive(b, SEAT_STOP);
  assert.ok(seatInReach(b));
  assert.equal(locationAt(b.x, b.z, b.deck), 'Lower seating aisle');
  near(b.y, q.y);
  drive(b, bowlPoint(MID_T, (q.inner + q.outer) / 2));
  for (const st of [...TREADS].reverse()) {
    drive(b, stairPoint(MID_T, (st.start + st.end) / 2));
    near(b.y, st.y);
  }
  drive(b, stairPoint(MID_T, q.back + 1));
  drive(b, [6.78, s.base, 75]);
  drive(b, [6.78, 0, 90]);
  assert.equal(b.deck, 'ground');
  near(b.y, 0);
});
test('all around the accessible row, a continuous deck has clearance from the rail and cannot be entered from the arena passage beneath', () => {
  const b = { ...walkerAt(STATIONS.gate), deck: 'tier', y: q.y };
  const r = (q.inner + q.outer) / 2,
    [x, , z] = bowlPoint(0, r);
  Object.assign(b, { x, z });
  // At exactly the same X/Z the lower walker stays in the vault; jumping cannot link the floors.
  assert.equal(support(x, z, 'ground'), 'ground');
  assert.equal(support(x, z, 'tier'), 'tier');
  assert.ok(feetAt(x, z, 'tier') - feetAt(x, z, 'ground') > 12);
  const under = { ...b, deck: 'ground', y: feetAt(x, z, 'ground') };
  press(under, 300, { jump: true });
  assert.equal(under.deck, 'ground');
  assert.ok(under.y < 2.3);
  for (let i = 1; i <= 128; i++) {
    drive(b, bowlPoint((i * Math.PI) / 64, r));
    near(b.y, q.y);
    assert.equal(b.deck, 'tier');
  }
  press(b, 240, { forward: 1, run: true, jump: true });
  near(ringOffset(b.x, b.z), q.inner + q.rail + s.radius + 0.02, 0.012);
  assert.equal(support(0, 0, 'tier'), null);
  assert.equal(support(0, z, 'stairs'), 'tier');
  for (const angle of [0.48, 1.3, 3.3, 5.1]) {
    const [x, , z] = bowlPoint(angle, q.outer - 0.03);
    assert.equal(support(x, z, 'tier'), null);
  }
});
test('both stair cheeks contain and slide the body, including when jumping; optical stair rise has no jumps at nosings', () => {
  for (const side of [-1, 1]) {
    const r = 35,
      [x, , z] = stairPoint(MID_T, r),
      b = { ...walkerAt(STATIONS.gate), x, z, deck: 'stairs', y: stairFloor(r) };
    press(b, 95, { side, run: true, jump: true });
    const t = side < 0 ? q.lo : q.hi;
    const gap = Math.abs(
      (b.x - s.arenaA * Math.sin(t)) * Math.cos(t) - (b.z - s.arenaB * Math.cos(t)) * Math.sin(t),
    );
    near(gap, s.radius + 0.08, 0.018);
    press(b, 145, { forward: 1 });
    assert.equal(b.deck, 'stairs');
    assert.ok(b.z < z - 3.6);
    assert.ok(b.grounded);
  }
  TREADS.slice(1).forEach((v) =>
    near(travelFloor(v.start - 0.00001), travelFloor(v.start + 0.00001), 0.00002),
  );
});
test('only the marked grounded seat offers an action; it punches the ticket and restores the exact standing heading and pose', () => {
  const v = createView('gate'),
    j = newJourney(),
    cam = new PerspectiveCamera();
  assert.equal(useBench(v), false);
  const stop = itinerary(j, v.body, 'Exterior approach');
  assert.equal(Math.round(stop.m), 45);
  assert.equal(stop.label, 'Seat XII');
  const [x, y, z] = SEAT_STOP;
  Object.assign(v.body, { x, y, z, deck: 'tier', yaw: 1.2, pitch: 0.18, grounded: false });
  assert.equal(useBench(v), false);
  v.body.grounded = true;
  const before = { ...v.body };
  assert.ok(useBench(v));
  while (settling(v)) settle(v, dt);
  placeCamera(cam, v, 800, 450);
  near(cam.position.x, BENCH[0]);
  near(cam.position.y, BENCH[1] + 0.105 + 1.21);
  orbit(v, 0.2, 0.16);
  assert.deepEqual(v.body, before);
  assert.equal(itinerary(j, v.body, 'Lower seating aisle', v.sitting).style, 'stamped');
  assert.equal(j.stamped, true);
  assert.ok(useBench(v, true));
  assert.equal(settling(v), false);
  placeCamera(cam, v, 800, 450);
  near(cam.position.x, x);
  near(cam.position.y, y + s.eye);
  near(cam.rotation.y, before.yaw);
  near(cam.rotation.x, before.pitch);
  assert.equal(itinerary(j, v.body, 'Lower seating aisle').goal, 'Return to stair XII');
  itinerary(j, walkerAt(STATIONS.arena), 'Arena floor');
  assert.equal(itinerary(j, walkerAt(STATIONS.gate), 'Exterior approach').goal, 'Both routes complete');
});

test('simply facing the XII arch and walking or running reaches the seating aisle without getting snagged on a bollard', () => {
  for (const run of [false, true]) {
    const b = walkerAt(STATIONS.gate),
      min = POST_RADIUS + s.radius;
    b.yaw = Math.atan2(-BAYS[1].x, b.z - BAYS[1].z);
    for (let i = 0; i < 120 * 22 && !(b.deck === 'tier' && b.z < 40.7); i++) {
      stepWalk(b, { ...still, forward: 1, run }, dt);
      for (const [x, z] of POSTS)
        assert.ok(Math.hypot(b.x - x, b.z - z) >= min - 1e-7, 'must go around, not through');
    }
    assert.equal(b.deck, 'tier');
    assert.ok(b.z < 40.7, 'shoulders clear the top jamb, not just the deck transition');
    near(b.y, q.y);
  }
  const [x, z] = POSTS[0],
    b = walkerAt({ ...STATIONS.gate, x, z: z + 2 });
  press(b, 150, { forward: 1, run: true });
  near(b.x, x);
  near(b.z, z + POST_RADIUS + s.radius, 0.005);
});
