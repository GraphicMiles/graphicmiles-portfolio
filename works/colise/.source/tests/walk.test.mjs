import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BAYS,
  SITE as s,
  ORDERS,
  STATIONS,
  PERIMETER,
  floorAt,
  resolveView,
  passageCrown,
  aisleNorth,
} from '../src/site.mjs';
import { canStand, walkerAt, stepWalk, FixedClock, locationAt } from '../src/walk.mjs';
const near = (a, b, tol = 1e-7) => assert.ok(Math.abs(a - b) < tol, `${a} not within ${tol} of ${b}`);
const still = { side: 0, forward: 0, run: false, jump: false };
const run = (b, secs, motion = {}) => {
  for (let i = 0; i < Math.round(secs * 120); i++) stepWalk(b, { ...still, ...motion }, 1 / 120);
};

test('80 equal-arc chord frames close the measured shell; the three storeys stack to the attic', () => {
  assert.equal(BAYS.length, 80);
  near(s.a * 2, 189);
  near(s.b * 2, 156);
  near(s.arenaA * 2, 86.5);
  near(s.arenaB * 2, 54.5);
  BAYS.forEach((b, i) => {
    const next = BAYS[(i + 1) % 80];
    near(next.left.x, b.right.x);
    near(next.left.z, b.right.z);
    near(b.tx * b.nx + b.tz * b.nz, 0);
    near(b.width, PERIMETER / 80, 0.004);
  });
  ORDERS.slice(1).forEach((o, i) => near(o.base, ORDERS[i].base + ORDERS[i].height));
  near(ORDERS.at(-1).base + ORDERS.at(-1).height + s.attic - s.base, 48.5);
});
test('each lower arcade has an open centre, solid jambs, and a closed inner wall except at the two south cuts', () => {
  BAYS.forEach((b) => {
    assert.equal(canStand(b.x, b.z), true, `opening ${b.i}`);
    assert.equal(canStand(b.left.x, b.left.z), false, `pier ${b.i}`);
    assert.equal(canStand(b.x - b.nx * 7.2, b.z - b.nz * 7.2), b.i === 0 || b.i === 1, `inner wall ${b.i}`);
  });
});
test('forward and reverse traverse the same arcade, ramp and podium without reset, jump or relocation', () => {
  const b = walkerAt(STATIONS.gate),
    places = new Set();
  for (let i = 0; i < 1360; i++) {
    stepWalk(b, { ...still, forward: 1, run: true }, 1 / 120);
    places.add(locationAt(b.x, b.z));
    near(b.y, floorAt(b.x, b.z));
  }
  assert.deepEqual([...places], ['Exterior approach', 'Lower arcade', 'South passage', 'Arena floor']);
  assert.ok(b.z < 24);
  for (let i = 0; i < 1360; i++) stepWalk(b, { ...still, forward: -1, run: true }, 1 / 120);
  near(b.z, STATIONS.gate.z);
  near(b.y, 0);
  assert.ok(b.grounded);
});
test('cannot go through either flank, a non-portal podium, or the outer study boundary', () => {
  for (const side of [-1, 1]) {
    const b = { ...walkerAt(STATIONS.gate), z: 45 };
    run(b, 2, { side, run: true });
    near(Math.abs(b.x), s.halfGate - s.radius, 0.06);
  }
  const b = walkerAt({ ...STATIONS.arena, x: 0, z: 0, yaw: 0 });
  run(b, 10, { forward: 1, run: true });
  near(b.z, -s.arenaB + s.radius, 0.06);
  run(b, 2, { forward: 1, run: true, jump: true });
  near(b.z, -s.arenaB + s.radius, 0.06);
  assert.equal(canStand(218, 0), false);
  assert.equal(canStand(NaN, 0), false);
});
test('all 4 frame rates generate the same steps, including during a jump and at diagonal speed', () => {
  for (const hz of [30, 60, 120, 144]) {
    const b = walkerAt({ ...STATIONS.gate, z: 120 }),
      clock = new FixedClock();
    let ticks = 0,
      highest = 0;
    for (let f = 0; f < hz * 2; f++)
      clock.advance(1 / hz, (dt) => {
        stepWalk(b, { ...still, side: 1, forward: 1, jump: ticks === 0 }, dt);
        ticks++;
        highest = Math.max(highest, b.y);
      });
    assert.equal(ticks, 240);
    near(Math.hypot(b.x, 120 - b.z), 9.6);
    assert.ok(highest > 1.1 && highest < 1.24);
    assert.ok(b.grounded);
  }
});
test('jumps at the low end of the vault stop below the ribbed intrados and land on the inclined floor', () => {
  const b = walkerAt({ ...STATIONS.gate, x: 1.72, z: aisleNorth + 2 });
  let max = -Infinity;
  for (let i = 0; i < 240; i++) {
    stepWalk(b, { ...still, jump: i === 0 }, 1 / 120);
    max = Math.max(max, b.y + s.eye + 0.12);
  }
  assert.ok(max < passageCrown(b.z) - s.halfGate + 0.001);
  near(b.y, floorAt(b.x, b.z));
  assert.ok(b.grounded);
});
test('a long suspended frame cannot teleport the body; invalid and legacy views have defined defaults', () => {
  const c = new FixedClock();
  let time = 0;
  c.advance(14, (dt) => (time += dt));
  near(time, 0.25);
  c.reset();
  c.advance(-1, (dt) => (time += dt));
  near(time, 0.25);
  for (const value of [null, '__proto__', 'constructor', 'oops']) assert.equal(resolveView(value), 'gate');
  assert.equal(resolveView('inside'), 'arena');
});
