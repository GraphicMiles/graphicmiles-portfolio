import { Matrix4, Sphere, BufferGeometry, Float32BufferAttribute } from '../vendor/three.module.js';
import { batch } from './batches.mjs';

// The messenger rig, carried into colise: clips (idle/walk/run/sprint/air)
// blended per-frame with the weight cascade documented in GAME-STUDY §9 —
// no crossfades, per-clip timeScale = speed / nominal, air replaces ground.
// CPU skinning into one dynamic batch; the ink shader paints it like every
// other paper surface (surfaceId 0 = PAPER, blue + hatching).

const NOM = { walk: 1.6, run: 2.0, sprint: 3.1 }; // Vbase m/s — lifecycle study §0.13 (authored walk, no stand-in)
const WASH = 0.1;
const HEIGHT = 1.7; // metres — matches SITE.eye
const LAYERS = ['idle', 'walk', 'run', 'sprint', 'air'];

function fit(x, a, b) {
  return Math.max(0, Math.min(1, (x - a) / (b - a)));
}

async function inflate(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return JSON.parse(new TextDecoder().decode(await new Response(stream).arrayBuffer()));
}

// ── quaternion helpers (plain Float32Array(4): x,y,z,w) ─────────────────────
function qMul(out, a, b) {
  const ax = a[0], ay = a[1], az = a[2], aw = a[3];
  const bx = b[0], by = b[1], bz = b[2], bw = b[3];
  out[0] = aw * bx + ax * bw + ay * bz - az * by;
  out[1] = aw * by - ax * bz + ay * bw + az * bx;
  out[2] = aw * bz + ax * by - ay * bx + az * bw;
  out[3] = aw * bw - ax * bx - ay * by - az * bz;
  return out;
}
function qNorm(q) {
  const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  q[0] /= l; q[1] /= l; q[2] /= l; q[3] /= l;
  return q;
}
function qAlign(q, ref) {
  if (q[0] * ref[0] + q[1] * ref[1] + q[2] * ref[2] + q[3] * ref[3] < 0) {
    q[0] = -q[0]; q[1] = -q[1]; q[2] = -q[2]; q[3] = -q[3];
  }
  return q;
}

// ── clip track sampling ─────────────────────────────────────────────────────
function sampleTrack(track, t, out) {
  const times = track.times, vals = track.values, stride = track.stride;
  const last = times[times.length - 1];
  let u = t % last;
  if (u < 0) u += last;
  let i = 1;
  while (i < times.length - 1 && times[i] <= u) i++;
  const t0 = times[i - 1], t1 = times[i];
  const a = t1 > t0 ? (u - t0) / (t1 - t0) : 0;
  const v0 = (i - 1) * stride, v1 = i * stride;
  for (let k = 0; k < stride; k++) out[k] = vals[v0 + k] + (vals[v1 + k] - vals[v0 + k]) * a;
  return out;
}

export async function initAvatar() {
  const [mesh, clipsJson] = await Promise.all([
    inflate(window.__AVATAR_MESH_GZ__),
    inflate(window.__AVATAR_CLIPS_GZ__),
  ]);

  // Skeleton: rest locals + 1-based hierarchy (0 = root marker, per their loader).
  const bd = mesh['avatar/avatar-bones.drc'].attributes;
  const boneCount = bd.position.array.length / 3;
  const restPos = Float32Array.from(bd.position.array);
  const restQuat = Float32Array.from(bd.quaternion.array);
  const restScale = Float32Array.from(bd.scale.array);
  const hier = bd.hierarchy.array;
  const parent = new Int32Array(boneCount);
  const seen = new Uint8Array(boneCount);
  const order = [];
  for (let i = 0; i < boneCount; i++) {
    parent[i] = hier[i] - 1;
    if (parent[i] < 0) { order.push(i); seen[i] = 1; }
  }
  for (let i = 0; i < boneCount; i++) {
    if (!seen[i]) { order.push(i); seen[i] = 1; } // defensive: this rig lists parents first
  }

  // Rest world matrices and their inverses (bind pose = rest pose).
  const restWorld = [], restInv = [];
  for (let i = 0; i < boneCount; i++) {
    restWorld.push(new Matrix4());
    restInv.push(new Matrix4());
  }
  const local = new Matrix4();
  // Direct quaternion → matrix (three's compose reads Quaternion._x privates;
  // a plain array must not go through it).
  const compose = (m, px, py, pz, qx, qy, qz, qw, sx, sy, sz) => {
    const e = m.elements;
    const x2 = qx + qx, y2 = qy + qy, z2 = qz + qz;
    const xx = qx * x2, xy = qx * y2, xz = qx * z2;
    const yy = qy * y2, yz = qy * z2, zz = qz * z2;
    const wx = qw * x2, wy = qw * y2, wz = qw * z2;
    e[0] = (1 - (yy + zz)) * sx;
    e[1] = (xy + wz) * sx;
    e[2] = (xz - wy) * sx;
    e[3] = 0;
    e[4] = (xy - wz) * sy;
    e[5] = (1 - (xx + zz)) * sy;
    e[6] = (yz + wx) * sy;
    e[7] = 0;
    e[8] = (xz + wy) * sz;
    e[9] = (yz - wx) * sz;
    e[10] = (1 - (xx + yy)) * sz;
    e[11] = 0;
    e[12] = px; e[13] = py; e[14] = pz; e[15] = 1;
    return m;
  };
  for (const i of order) {
    compose(local, restPos[i * 3], restPos[i * 3 + 1], restPos[i * 3 + 2],
      restQuat[i * 4], restQuat[i * 4 + 1], restQuat[i * 4 + 2], restQuat[i * 4 + 3],
      restScale[i * 3], restScale[i * 3 + 1], restScale[i * 3 + 2]);
    const p = parent[i];
    if (p >= 0) restWorld[i].multiplyMatrices(restWorld[p], local);
    else restWorld[i].copy(local);
    restInv[i].copy(restWorld[i]).invert();
  }

  // Mesh: expand to non-indexed triangles (the ink renderer draws arrays).
  const md = mesh['avatar/avatar.drc'];
  const src = md.attributes;
  const index = md.index;
  const vCount = index.length;
  const bindPos = new Float32Array(vCount * 3);
  const bindNrm = new Float32Array(vCount * 3);
  const positions = new Float32Array(vCount * 3); // world-baked each tick (GPU upload)
  const normals = new Float32Array(vCount * 3);
  const paperProps = new Float32Array(vCount * 2);
  const skinIdx = new Uint16Array(vCount * 4);
  const skinW = new Float32Array(vCount * 4);
  for (let v = 0; v < vCount; v++) {
    const s = index[v];
    for (let k = 0; k < 3; k++) {
      bindPos[v * 3 + k] = src.position.array[s * 3 + k];
      bindNrm[v * 3 + k] = src.normal.array[s * 3 + k];
    }
    for (let k = 0; k < 4; k++) {
      skinIdx[v * 4 + k] = src.skinIndex.array[s * 4 + k];
      skinW[v * 4 + k] = src.skinWeight.array[s * 4 + k];
    }
    paperProps[v * 2] = WASH;
    paperProps[v * 2 + 1] = 0; // PAPER — blue ink + hatching, like the level
  }

  // Actor fit: feet at y=0, centred, height → HEIGHT metres.
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let v = 0; v < vCount; v++) {
    const x = bindPos[v * 3], y = bindPos[v * 3 + 1], z = bindPos[v * 3 + 2];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  const scale = HEIGHT / Math.max(0.01, maxY - minY);
  const maxR = 0.5 * Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) * scale;

  // Clips → flat tracks keyed by bone.
  const clipOf = {};
  for (const [path, c] of Object.entries(clipsJson)) {
    if (!c.tracks || !c.tracks.length) continue;
    const key = path.split('/').pop().replace('.drc', '').replace('avatar-', '');
    const qTracks = new Map(), pTracks = new Map();
    for (const t of c.tracks) {
      const dot = t.name.lastIndexOf('.');
      const boneName = t.name.slice(0, dot), prop = t.name.slice(dot + 1);
      const bi = Number(boneName.replace(/^bone_/, ''));
      if (!Number.isInteger(bi) || bi < 0 || bi >= boneCount) continue;
      // Only quaternions and positions: 'scale' tracks exist too and must not
      // collide into the position map (rest scale ≈ 1 — sub-percent breathing).
      if (prop !== 'quaternion' && prop !== 'position') continue;
      const stride = prop === 'quaternion' ? 4 : 3;
      const track = { times: Float32Array.from(t.times), values: Float32Array.from(t.values), stride };
      (prop === 'quaternion' ? qTracks : pTracks).set(bi, track);
    }
    if (qTracks.size) clipOf[key] = { duration: c.duration, q: qTracks, p: pTracks };
  }
  const pick = (key, fallback) => clipOf[key] || clipOf[fallback];
  const clipLayers = {
    idle: pick('idle', 'run'),
    // Milestone B: our authored walk clip (Vbase 1.6 m/s), run as fallback.
    walk: pick('walk', 'run'),
    run: pick('run', 'idle'),
    sprint: pick('sprint', 'run'),
    air: pick('air', 'idle'),
  };
  for (const k of LAYERS) if (!clipLayers[k]) throw new Error('avatar clip missing: ' + k);

  // Per-bone scratch.
  const boneQuat = [];
  const acc = new Float32Array(4), tmp = new Float32Array(4), tmp3 = new Float32Array(3);
  const localM = [], worldM = [], skinM = [];
  for (let i = 0; i < boneCount; i++) {
    boneQuat.push(Float32Array.from([restQuat[i * 4], restQuat[i * 4 + 1], restQuat[i * 4 + 2], restQuat[i * 4 + 3]]));
    localM.push(new Matrix4()); worldM.push(new Matrix4()); skinM.push(new Matrix4());
  }
  const clocks = { idle: 0, walk: 0, run: 0, sprint: 0, air: 0 };
  const weights = { idle: 1, walk: 0, run: 0, sprint: 0, air: 0 };
  let speed = 0, air = 0;
  let prevX = 0, prevZ = 0;
  let inited = false;

  const geom = new BufferGeometry();
  geom.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geom.setAttribute('paperProps', new Float32BufferAttribute(paperProps, 2));
  // Float32BufferAttribute COPIES its input: the tick must write the
  // attribute's own storage, or the GPU keeps uploading the initial zeros.
  const gpuPos = geom.attributes.position.array;
  const gpuNrm = geom.attributes.normal.array;
  geom.boundingSphere = new Sphere();
  geom.boundingSphere.center.set(0, HEIGHT / 2, 0);
  geom.boundingSphere.radius = HEIGHT;
  const avatarBatch = batch('Avatar', geom, [new Matrix4()]);
  avatarBatch.dynamic = true;

  const actorM = new Matrix4(); // identity — vertices are world-baked
  let probeV0 = [0, 0, 0, 0];
  const sphere = new Sphere();
  sphere.center.set(0, HEIGHT / 2, 0);
  sphere.radius = maxR + 0.1;

  function tick(dt, body) {
    const rdt = Math.max(0, dt); // real frame time — speed must not see the clamp
    const cdt = Math.min(0.05, rdt); // integration clamp for clocks/lerps
    if (!inited) {
      prevX = body.x; prevZ = body.z;
      inited = true;
    }
    // NOM / air driven from the walk body (same signals as the viewer rig).
    const stepX = body.x - prevX, stepZ = body.z - prevZ;
    prevX = body.x; prevZ = body.z;
    const raw = rdt > 0 ? Math.hypot(stepX, stepZ) / rdt : 0;
    speed += (raw - speed) * (1 - Math.exp(-rdt * 6));
    const airTarget = body.grounded ? 0 : 1;
    air += (airTarget - air) * (1 - Math.exp(-rdt * 9));

    // Messenger weight cascade (GAME-STUDY §9).
    const sp = fit(speed, 0.15, 0.8);
    const runRamp = fit(speed, 2.2, 2.9);
    const sprintRamp = fit(speed, 4.2, 5.0);
    const loco = 1 - air;
    weights.idle = (1 - sp) * loco;
    weights.walk = sp * (1 - runRamp) * loco;
    weights.run = sp * runRamp * (1 - sprintRamp) * loco;
    weights.sprint = sp * sprintRamp * loco;
    weights.air = air;

    for (const k of LAYERS) {
      const clip = clipLayers[k];
      const ts = k === 'idle' || k === 'air' ? 1 : Math.min(1.2, Math.max(0.8, speed / NOM[k]));
      clocks[k] = (clocks[k] + cdt * ts) % clip.duration;
    }

    // Per-bone blended local transforms.
    for (let i = 0; i < boneCount; i++) {
      acc[0] = 0; acc[1] = 0; acc[2] = 0; acc[3] = 0;
      let wSum = 0;
      let px = restPos[i * 3], py = restPos[i * 3 + 1], pz = restPos[i * 3 + 2];
      let pMix = 0;
      for (const k of LAYERS) {
        const w = weights[k];
        if (w < 0.0005) continue;
        const clip = clipLayers[k];
        const qt = clip.q.get(i);
        if (qt) {
          sampleTrack(qt, clocks[k], tmp);
          qAlign(tmp, boneQuat[i]);
          acc[0] += tmp[0] * w; acc[1] += tmp[1] * w;
          acc[2] += tmp[2] * w; acc[3] += tmp[3] * w;
          wSum += w;
        }
        const pt = clip.p.get(i);
        if (pt) {
          sampleTrack(pt, clocks[k], tmp3);
          px += (tmp3[0] - px) * w; py += (tmp3[1] - py) * w; pz += (tmp3[2] - pz) * w;
          pMix += w;
        }
      }
      if (wSum > 0) {
        qNorm(acc);
        boneQuat[i].set(acc);
      } else {
        boneQuat[i][0] = restQuat[i * 4];
        boneQuat[i][1] = restQuat[i * 4 + 1];
        boneQuat[i][2] = restQuat[i * 4 + 2];
        boneQuat[i][3] = restQuat[i * 4 + 3];
      }
      compose(localM[i], px, py, pz,
        boneQuat[i][0], boneQuat[i][1], boneQuat[i][2], boneQuat[i][3],
        restScale[i * 3], restScale[i * 3 + 1], restScale[i * 3 + 2]);
      const p = parent[i];
      if (p >= 0) worldM[i].multiplyMatrices(worldM[p], localM[i]);
      else worldM[i].copy(localM[i]);
      skinM[i].multiplyMatrices(worldM[i], restInv[i]);
      void pMix;
    }

    // CPU skinning (bind space) → actor transform → shared GPU arrays.
    const ry = body.yaw + Math.PI; // mesh faces +Z; body forward = (−sin, ·, −cos)
    const ca = Math.cos(ry), sa = Math.sin(ry);
    for (let v = 0; v < vCount; v++) {
      let ox = 0, oy = 0, oz = 0, nx = 0, ny = 0, nz = 0, wSum = 0;
      for (let k = 0; k < 4; k++) {
        const w = skinW[v * 4 + k];
        if (w <= 0) continue;
        const b = skinIdx[v * 4 + k];
        if (b >= boneCount) continue;
        const e = skinM[b].elements;
        const ix = bindPos[v * 3], iy = bindPos[v * 3 + 1], iz = bindPos[v * 3 + 2];
        ox += w * (e[0] * ix + e[4] * iy + e[8] * iz + e[12]);
        oy += w * (e[1] * ix + e[5] * iy + e[9] * iz + e[13]);
        oz += w * (e[2] * ix + e[6] * iy + e[10] * iz + e[14]);
        const ax = bindNrm[v * 3], ay = bindNrm[v * 3 + 1], az = bindNrm[v * 3 + 2];
        nx += w * (e[0] * ax + e[4] * ay + e[8] * az);
        ny += w * (e[1] * ax + e[5] * ay + e[9] * az);
        nz += w * (e[2] * ax + e[6] * ay + e[10] * az);
        wSum += w;
      }
      if (wSum > 0 && wSum !== 1) {
        const inv = 1 / wSum;
        ox *= inv; oy *= inv; oz *= inv; nx *= inv; ny *= inv; nz *= inv;
      }
      if (v === 0) probeV0 = [ox, oy, oz, wSum];
      const fx = (ox - cx) * scale, fy = (oy - minY) * scale, fz = (oz - cz) * scale;
      gpuPos[v * 3] = body.x + fx * ca + fz * sa;
      gpuPos[v * 3 + 1] = body.y + fy;
      gpuPos[v * 3 + 2] = body.z - fx * sa + fz * ca;
      const nl = Math.hypot(nx, ny, nz) || 1;
      gpuNrm[v * 3] = nx / nl; gpuNrm[v * 3 + 1] = ny / nl; gpuNrm[v * 3 + 2] = nz / nl;
    }
    actorM.identity();
    sphere.center.set(body.x, body.y + HEIGHT * 0.5, body.z);
    sphere.radius = maxR + 0.1;
  }

  return {
    batch: avatarBatch,
    matrix: actorM,
    sphere,
    tick,
    weights: () => ({ ...weights }),
    debug() {
      let nan = 0;
      let min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < gpuPos.length; i++) {
        if (!Number.isFinite(gpuPos[i])) nan++;
        const a = i % 3;
        if (gpuPos[i] < min[a]) min[a] = gpuPos[i];
        if (gpuPos[i] > max[a]) max[a] = gpuPos[i];
      }
      const badWorld = [], badInv = [];
      for (let i = 0; i < boneCount; i++) {
        if (!worldM[i].elements.every(Number.isFinite)) badWorld.push(i);
        if (!restInv[i].elements.every(Number.isFinite)) badInv.push(i);
      }
      const trackBad = {};
      for (const k of LAYERS) {
        const c = clipLayers[k];
        let bad = 0, n = 0;
        for (const [bi, t] of c.q) {
          n++;
          const okT = t.times.length > 0 && t.times.every(Number.isFinite);
          const okV = t.values.length === t.times.length * 4 && t.values.every(Number.isFinite);
          const okLast = t.times.length && t.times[t.times.length - 1] > 0;
          if (!okT || !okV || !okLast) bad++;
        }
        trackBad[k] = { tracks: n, bad, duration: c.duration, clock: clocks[k] };
      }
      return {
        nan,
        bbox: { min, max },
        vCount,
        boneCount,
        badWorld,
        badInv,
        trackBad,
        probeV0,
        local0: Array.from(localM[0].elements),
        world0: Array.from(worldM[0].elements),
        skin0: Array.from(skinM[0].elements),
        restW0: Array.from(restWorld[0].elements),
        restI0: Array.from(restInv[0].elements),
        boneQuat0: Array.from(boneQuat[0]),
        weightsNow: { ...weights },
        speedNow: speed,
        firstVert: [gpuPos[0], gpuPos[1], gpuPos[2]],
        midVert: [gpuPos[vCount * 3 / 2 | 0], gpuPos[(vCount * 3 / 2 | 0) + 1], gpuPos[(vCount * 3 / 2 | 0) + 2]],
        sphere: [sphere.center.x, sphere.center.y, sphere.center.z, sphere.radius],
        scale,
        restHeight: HEIGHT / scale,
        parentOrderOk: order.every((b, i) => parent[b] < 0 || order.indexOf(parent[b]) < i),
        bounds: avatarBatch.bounds
          ? [avatarBatch.bounds.center.x, avatarBatch.bounds.center.y, avatarBatch.bounds.center.z, avatarBatch.bounds.radius]
          : null,
        inBatches: null,
      };
    },
    get speed() { return speed; },
    get air() { return air; },
    get height() { return HEIGHT; },
  };
}
