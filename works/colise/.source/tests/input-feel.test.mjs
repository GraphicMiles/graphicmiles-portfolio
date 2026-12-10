import test from 'node:test';
import assert from 'node:assert/strict';
import { readStick, newDrive, motor, restRadius, pointerGain } from '../src/input-feel.mjs';
import { approachOffset } from '../src/view.mjs';
import { SITE as s, STEPS, floorAt } from '../src/site.mjs';
const near = (a, b, tol = 1e-7) => assert.ok(Math.abs(a - b) < tol, `${a} ≠ ${b}`);
const top = (x, y) => {
  const t = readStick(x, y);
  return motor(newDrive(), t.side, t.forward, t.stride, 1).speed;
};
test('a resting thumb stays still; walk-to-run speed is continuous, monotone and independent of direction', () => {
  for (const r of [0, 0.03, 0.07, restRadius]) assert.equal(top(r, 0), 0);
  let last = 0;
  for (let i = 0; i <= 1000; i++) {
    const r = i / 1000,
      speed = top(r, 0);
    assert.ok(speed >= last && speed - last < 0.06);
    near(speed, top(r / Math.SQRT2, -r / Math.SQRT2));
    last = speed;
  }
  near(top(1, 0), 9);
  near(top(1.8, -0.1), 9);
});
test('keyboard pickup is brief, release has zero coast and reversing does not move the wrong way', () => {
  const d = newDrive();
  const speeds = Array.from({ length: 16 }, () => motor(d, 0, 1, 0, 1 / 120).speed);
  near(speeds[0], 0.5);
  near(speeds[9], 4.8);
  near(motor(d, 0, 0, 0, 1 / 120).speed, 0);
  motor(d, 0, 1, 1, 1);
  const reverse = motor(d, 0, -1, 1, 1 / 120);
  near(reverse.speed, 0.5);
  near(reverse.forward, -1);
  const diag = motor(newDrive(), 1, 1, 1, 1);
  near(diag.speed, 9);
  near(diag.side, 1 / Math.SQRT2);
  assert.equal(pointerGain('walk', 'mouse', 390), 0.0042);
  assert.ok(pointerGain('walk', 'touch', 390) > 0.0042);
  assert.ok(pointerGain('walk', 'touch', 320) <= 0.0078);
});
test('the optical exterior climb stays continuous across all six physical nosings, in both directions', () => {
  for (const t of [0, 0.17, 1.35, 3.14]) {
    let last = 0;
    for (let i = 0; i <= 602; i++) {
      const r = ((600 - i) * STEPS.run) / 100 + 0.001,
        x = (s.a + r) * Math.sin(t),
        z = (s.b + r) * Math.cos(t),
        feet = floorAt(x, z),
        eye = feet + approachOffset(x, z);
      assert.ok(eye >= last - 0.00001 && eye - last < 0.003);
      assert.ok(eye <= feet + 1e-8 && feet - eye <= STEPS.rise + 1e-6);
      last = eye;
    }
    near(last, s.base);
  }
});
