import { TIER as q, TREADS, MID_T, ROWS, stairPoint, bowlPoint, vaultY } from '../src/spectator.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three.module.js';
import { SITE as s, BAYS, floorAt, passageFloor } from '../src/site.mjs';
import { buildLevel } from '../src/architecture.mjs';
import { placeCamera, createView } from '../src/view.mjs';
import { SAND } from '../src/mesh.mjs';
const world = new T.Scene(),
  material = new T.MeshBasicMaterial({ side: T.DoubleSide });
// Independent raycasts against the exact vertex arrays and instance matrices shipped.
for (const { name, geom, count, instances } of buildLevel()) {
  const m = count === 1 ? new T.Mesh(geom, material) : new T.InstancedMesh(geom, material, count);
  const matrix = new T.Matrix4();
  if (count === 1) m.applyMatrix4(matrix.fromArray(instances));
  else for (let i = 0; i < count; i++) m.setMatrixAt(i, matrix.fromArray(instances, i * 16));
  m.name = name;
  world.add(m);
}
world.updateMatrixWorld(true);
function hits(origin, direction, dist) {
  return new T.Raycaster(new T.Vector3(...origin), new T.Vector3(...direction), 0, dist).intersectObjects(
    world.children,
    false,
  );
}

test('centre and shoulders clear real rendered geometry through all three cuts in either direction', () => {
  for (const x of [-1.45, 0, 1.45])
    for (const y of [1.45, 1.95, 2.45])
      for (const [z, dir] of [
        [90, -1],
        [20, 1],
      ]) {
        const obstruction = hits([x, y, z], [0, 0, dir], 70);
        assert.equal(
          obstruction.length,
          0,
          `blocked ray at ${x},${y},${z}: ${obstruction[0]?.object.name}`,
        );
      }
});
test('real rendered floor follows the collision floor through steps, passage and sand', () => {
  for (const z of [
    88, 80.47, 80.02, 79.57, 79.12, 78.67, 78.22, 77, 74, 71.2, 70.8, 66, 59, 44, 33, 27.6, 27, 24, 12, 0,
  ])
    for (const x of [-1, 0, 1]) {
      const floor = floorAt(x, z),
        [hit] = hits([x, floor + 0.4, z], [0, -1, 0], 0.55);
      assert.ok(
        hit && Math.abs(hit.point.y - floor) < 0.025,
        `rendered y=${hit?.point.y} expected ${floor} at ${x},${z}`,
      );
    }
  const floorHits = hits([0, 0.5, 14], [0, -1, 0], 2);
  assert.ok(floorHits.length >= 1);
  assert.ok(
    floorHits.every((h) => h.object.geometry.attributes.paperProps.getY(h.face.a) === SAND),
    'no duplicate apron under sand',
  );
});
test('walls, vault, piers and remaining podium are physical drawn surfaces at the collision boundaries', () => {
  for (const z of [31, 46, 64]) {
    for (const sign of [-1, 1]) {
      const [h] = hits([0, passageFloor(z) + 1.7, z], [sign, 0, 0], 4);
      assert.ok(h && Math.abs(h.distance - s.halfGate) < 0.02);
    }
    const [ceiling] = hits([0, 1.7, z], [0, 1, 0], 7);
    assert.ok(ceiling && ceiling.distance > 2 && ceiling.distance < 5.3);
  }
  for (const bay of BAYS.filter((_, i) => i % 5 === 0)) {
    const [pier] = hits([bay.left.x + bay.nx * 3, 2, bay.left.z + bay.nz * 3], [-bay.nx, 0, -bay.nz], 5);
    assert.ok(pier && pier.distance < 3.1);
  }
  const [podium] = hits([0, 1.7, -20], [0, 0, -1], 10);
  assert.ok(podium && Math.abs(podium.point.z + s.arenaB) < 0.08);
});
test('Within the 32-submission budget including compositing; sectors cull on the arena floor', () => {
  const total = world.children.reduce(
    (sum, m) => sum + (m.geometry.attributes.position.count / 3) * (m.count ?? 1),
    0,
  );
  assert.ok(total <= 160000);
  assert.ok(world.children.length + 1 <= 32);
  const camera = new T.PerspectiveCamera(),
    frustum = new T.Frustum();
  placeCamera(camera, createView('arena'), 1200, 669);
  frustum.setFromProjectionMatrix(
    new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  );
  const visible = world.children.filter((m) => frustum.intersectsObject(m));
  assert.ok(visible.length < world.children.length && visible.length > 0);
});

// Test the built triangles, not just the functions that generated the treads.
test('every spectator tread and shoulder has a drawn floor; a bidirectional eye path passes through the gallery, vault and cut rows', () => {
  for (const t of [q.lo + 0.008, MID_T, q.hi - 0.008]) {
    const probes = [stairPoint(t, q.back + 0.75, s.base + s.eye)];
    for (const st of TREADS) {
      const r = (st.start + st.end) / 2,
        [x, , z] = stairPoint(t, r),
        [floor] = hits([x, st.y + 0.34, z], [0, -1, 0], 0.43);
      assert.ok(
        floor && Math.abs(floor.point.y - st.y) < 0.024,
        `tread ${r} at ${t}: floor ${floor?.point.y}`,
      );
      probes.push([x, st.y + s.eye, z]);
    }
    probes.push(bowlPoint(t, q.outer - 0.7, q.y + s.eye));
    for (let k = 1; k < probes.length; k++)
      for (const [a, b] of [
        [probes[k - 1], probes[k]],
        [probes[k], probes[k - 1]],
      ]) {
        const ray = new T.Vector3(...b).sub(new T.Vector3(...a)),
          len = ray.length();
        const [hit] = hits(a, ray.normalize().toArray(), len);
        assert.ok(!hit, `eye path ${k}, ${t}: ${hit?.point.toArray()}`);
      }
  }
});
test('roof at both flights, sky at the open mouth, railing and bench are surfaces at their actual stated heights', () => {
  for (const r of [q.back - 2.3, 34.1, 29.5, q.mouth + 1.4]) {
    const p = stairPoint(MID_T, r),
      roof = vaultY(MID_T, r);
    const [hit] = hits([p[0], roof - 2.2, p[2]], [0, 1, 0], 3);
    assert.ok(hit && Math.abs(hit.point.y - roof) < 0.15, `ceiling ${r}: ${hit?.point.y} vs ${roof}`);
  }
  for (const r of [q.mouth - 1, q.outer + 0.5]) {
    const p = stairPoint(MID_T, r);
    assert.equal(hits([p[0], q.y + 0.5, p[2]], [0, 1, 0], 38).length, 0);
  }
  const mid = (q.inner + q.outer) / 2;
  for (let i = 0; i < 40; i++) {
    const t = ((i + 0.41) * Math.PI) / 20,
      [x, , z] = bowlPoint(t, mid);
    const [foot] = hits([x, q.y + 0.38, z], [0, -1, 0], 0.5);
    assert.ok(foot && Math.abs(foot.point.y - q.y) < 0.022);
    const [rail] = hits([x, q.y + 0.48, z], [-Math.sin(t), 0, -Math.cos(t)], 1.6);
    assert.ok(rail && rail.distance > 0.88 && rail.distance < 1.18, `rail ${t}: ${rail?.distance}`);
  }
  const p = bowlPoint(q.seatT, q.outer + 0.37);
  const [seat] = hits([p[0], ROWS[12].top + 0.8, p[2]], [0, -1, 0], 1);
  assert.ok(seat && Math.abs(seat.point.y - ROWS[12].top - 0.105) < 0.015);
});
