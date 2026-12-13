// Isolated renderer QA, not included in the playable entry. The Python runner
// aliases colise-baseline[-cpu] to current or explicitly supplied earlier source.
import { glInk as baselineInk } from 'colise-baseline';
import { cpuInk as baselineCpu } from 'colise-baseline-cpu';
import { glInk } from '../src/ink-gl.mjs';
import { cpuInk } from '../src/ink-cpu.mjs';
import { buildLevel } from '../src/architecture.mjs';
import { createView, placeCamera } from '../src/view.mjs';
import { PerspectiveCamera } from '../vendor/three.module.js';
import { TIER, MID_T, stairPoint, stairFloor } from '../src/spectator.mjs';
const world = buildLevel(),
  camera = new PerspectiveCamera();
const canvases = Array.from({ length: 4 }, () =>
  document.body.appendChild(document.createElement('canvas')),
);
// Readback is test-only; request CPU-friendly surfaces before the pens acquire them.
canvases[2].getContext('2d', { willReadFrequently: true });
canvases[3].getContext('2d', { willReadFrequently: true });
const pens = [
  baselineInk(canvases[0], world),
  glInk(canvases[1], world),
  baselineCpu(canvases[2], world),
  cpuInk(canvases[3], world),
];
function viewAt(body, width, height) {
  const v = createView('gate');
  Object.assign(v.body, body);
  placeCamera(camera, v, width, height);
}
function pixels(n) {
  const c = canvases[n];
  if (n >= 2) return c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  const g = c.getContext('webgl2'),
    a = new Uint8Array(c.width * c.height * 4);
  g.readPixels(0, 0, c.width, c.height, g.RGBA, g.UNSIGNED_BYTE, a);
  return a;
}
window.comparePixels = (body, w = 320, h = 180, cpu = false) => {
  viewAt(body, w, h);
  const a = cpu ? 2 : 0,
    b = cpu ? 3 : 1;
  pens[a].resize(w, h);
  pens[b].resize(w, h);
  pens[a].draw(camera, { visibility: false });
  pens[b].draw(camera, { visibility: true });
  const p = pixels(a),
    q = pixels(b);
  let diff = 0,
    maxChannelDifference = 0;
  for (let i = 0; i < p.length; i++)
    if (p[i] !== q[i]) {
      diff++;
      maxChannelDifference = Math.max(maxChannelDifference, Math.abs(p[i] - q[i]));
    }
  return {
    differentChannels: diff,
    maxChannelDifference,
    before: pens[a].stats(),
    after: pens[b].stats(),
  };
};
window.stairPoses = () => {
  const poses = [];
  for (const r of [
    TIER.back + 0.2,
    TIER.back - 1,
    TIER.back - 2,
    38,
    35,
    31,
    TIER.mouth + 1.1,
    TIER.mouth - 0.3,
  ])
    for (const t of [MID_T, TIER.lo + 0.0095, TIER.hi - 0.0095])
      for (const yaw of [0, Math.PI, 1.57, -1.57]) {
        const [x, y, z] = stairPoint(t, r, stairFloor(r));
        poses.push({ deck: 'stairs', x, y, z, yaw, pitch: 0.15, grounded: true });
      }
  return poses;
};
window.timeRenderer = async (body, optimized) => {
  const n = optimized ? 1 : 0,
    pen = pens[n],
    w = 800,
    h = 450;
  viewAt(body, w, h);
  pen.resize(w, h);
  const milliseconds = await new Promise((done, reject) => {
    let last = null,
      warm = 10,
      rows = [];
    const timer = setTimeout(
      () => reject(new Error('Fixed redraw test exceeded 45 seconds')),
      45000,
    );
    function frame(t) {
      pen.draw(camera, { visibility: optimized });
      if (last !== null && warm-- <= 0) rows.push(t - last);
      last = t;
      if (rows.length === 40) {
        clearTimeout(timer);
        done(rows);
      } else requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
  // Readback is intentionally outside the timed interval.
  pen.draw(camera, { visibility: optimized });
  const rgba = pixels(n);
  const hash = await crypto.subtle.digest('SHA-256', rgba);
  const rgbaSha256 = [...new Uint8Array(hash)].map((x) => x.toString(16).padStart(2, '0')).join('');
  return { milliseconds, rgbaSha256, ...pen.stats() };
};
