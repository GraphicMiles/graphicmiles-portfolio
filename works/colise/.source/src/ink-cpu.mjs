import { SITE, TIER_RISE } from './site.mjs';
import { visibility } from './batches.mjs';

// No GPU? Draw the SAME triangles with a small z-buffer. A clipped triangle
// carries linear reciprocal depth; that also gives the world position for hatch.
// A fallback is still a level you can walk through, never an illustration.
const frac = (x) => x - Math.floor(x),
  sat = (x) => Math.max(0, Math.min(1, x));
function indexed(geom) {
  const pos = geom.attributes.position.array,
    normals = geom.attributes.normal.array,
    props = geom.attributes.paperProps.array;
  const xyz = [],
    lookup = new Map(),
    index = new Uint32Array(pos.length / 3);
  for (let i = 0, v = 0; i < pos.length; i += 3, v++) {
    const k = `${pos[i]}:${pos[i + 1]}:${pos[i + 2]}`;
    let j = lookup.get(k);
    if (j === undefined) {
      j = xyz.length / 3;
      lookup.set(k, j);
      xyz.push(pos[i], pos[i + 1], pos[i + 2]);
    }
    index[v] = j;
  }
  return { xyz, index, normals, props };
}
const lightNorm = Math.hypot(0.38, 0.82, 0.42);
function shade(x, y, z, amb, surface) {
  const axis = Math.abs(y) > Math.max(Math.abs(x), Math.abs(z)) ? 1 : Math.abs(x) > Math.abs(z) ? 0 : 2;
  const tone = Math.max(0.27, sat(0.5 + (0.5 * (x * 0.38 + y * 0.82 + z * 0.42)) / lightNorm - 0.55 * amb));
  return (
    ((surface + 1) << 24) |
    (axis << 22) |
    (Math.round(127 * tone) << 15) |
    (Math.round(15.5 + 15.5 * z) << 10) |
    (Math.round(15.5 + 15.5 * y) << 5) |
    Math.round(15.5 + 15.5 * x)
  );
}
function bake(batches) {
  const cache = new Map(),
    chunks = [];
  for (const batch of batches) {
    if (!cache.has(batch.geom)) cache.set(batch.geom, indexed(batch.geom));
    const { xyz, index, normals, props } = cache.get(batch.geom);
    for (let inst = 0; inst < batch.count; inst++) {
      const m = batch.instances.subarray(inst * 16, inst * 16 + 16),
        world = new Float32Array(xyz.length);
      for (let i = 0; i < world.length; i += 3) {
        const x = xyz[i],
          y = xyz[i + 1],
          z = xyz[i + 2];
        world[i] = m[0] * x + m[4] * y + m[8] * z + m[12];
        world[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
        world[i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
      }
      const front = new Uint32Array(index.length / 3),
        back = new Uint32Array(front.length);
      for (let f = 0; f < front.length; f++) {
        const i = f * 9,
          a = normals[i],
          b = normals[i + 1],
          c = normals[i + 2];
        const x = m[0] * a + m[4] * b + m[8] * c,
          y = m[1] * a + m[5] * b + m[9] * c,
          z = m[2] * a + m[6] * b + m[10] * c,
          l = 1 / (Math.hypot(x, y, z) || 1);
        const amb = props[f * 6],
          surface = props[f * 6 + 1];
        front[f] = shade(x * l, y * l, z * l, amb, surface);
        back[f] = shade(-x * l, -y * l, -z * l, amb, surface);
      }
      chunks.push({
        world,
        index,
        front,
        back,
        bound: batch.spheres[inst],
        cam: new Float32Array(world.length),
        screen: new Float32Array(world.length),
      });
    }
  }
  return chunks;
}
function crease(a, b) {
  if (a === b) return 0;
  const x = (a & 31) - (b & 31),
    y = ((a >> 5) & 31) - ((b >> 5) & 31),
    z = ((a >> 10) & 31) - ((b >> 10) & 31);
  return sat((x * x + y * y + z * z - 30) / 145);
}
const tier = (k) => k === 5 || k === 6;
const blank = (k) => k === 0 || k === 3;
const ink = [
  [26, 48, 194],
  [219, 31, 51],
  [235, 140, 20],
];
const color = (s) => ink[s === 7 ? 1 : s === 8 ? 2 : 0];
function stroke(x) {
  return sat((0.132 - Math.abs(frac(x) - 0.5)) / 0.082);
}
export function cpuInk(canvas, batches) {
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Canvas 2D not available');
  const chunks = bake(batches),
    visible = visibility();
  let width = 0,
    height = 0,
    cx,
    cy,
    f,
    near,
    far,
    depth,
    material,
    page,
    image,
    worldTriangles = 0;
  function paper() {
    const sc = height / 900,
      ls = height / 13.5;
    let rng = 0x41c04;
    for (let y = 0, i = 0; y < height; y++) {
      const rule =
        0.49 *
        sat(
          (Math.max(0.85, 1.7 * sc) - Math.abs(((height - y - 0.5 + ls * 0.5) % ls) - ls * 0.5)) /
            Math.max(0.5, 1.2 * sc),
        );
      for (let x = 0; x < width; x++, i += 4) {
        rng = (Math.imul(1664525, rng) + 1013904223) >>> 0;
        const grain = 0.957 + (0.047 * (rng >>> 8)) / 16777216;
        const margin =
          0.55 * sat((Math.max(1, 2.3 * sc) - Math.abs(x + 0.5 - width * 0.07)) / Math.max(0.6, 1.4 * sc));
        page[i] = (246 * grain * (1 - rule) + 148 * rule) * (1 - margin) + 235 * margin;
        page[i + 1] = (244 * grain * (1 - rule) + 179 * rule) * (1 - margin) + 122 * margin;
        page[i + 2] = (231 * grain * (1 - rule) + 235 * rule) * (1 - margin) + 140 * margin;
        page[i + 3] = 255;
      }
    }
  }
  function raster(ax, ay, az, bx, by, bz, cx, cy, cz, front, back) {
    const loX = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)),
      hiX = Math.min(width - 1, Math.floor(Math.max(ax, bx, cx) - 0.5));
    if (loX > hiX) return;
    const loY = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)),
      hiY = Math.min(height - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
    if (loY > hiY) return;
    const abx = bx - ax,
      aby = by - ay,
      acx = cx - ax,
      acy = cy - ay,
      area = abx * acy - aby * acx;
    if (Math.abs(area) < 1e-5) return;
    const paint = area < 0 ? front : back,
      ia = 1 / area,
      ux = acy * ia,
      uy = -acx * ia,
      vx = -aby * ia,
      vy = abx * ia;
    const px = loX + 0.5 - ax,
      py = loY + 0.5 - ay,
      za = bz - az,
      zb = cz - az;
    let urow = ux * px + uy * py,
      vrow = vx * px + vy * py;
    for (let y = loY; y <= hiY; y++, urow += uy, vrow += vy) {
      let u = urow,
        v = vrow;
      for (let x = loX, i = y * width + loX; x <= hiX; x++, i++, u += ux, v += vx) {
        if (u < -0.000001 || v < -0.000001 || u + v > 1.000001) continue;
        const z = az + za * u + zb * v;
        if (z > depth[i]) {
          depth[i] = z;
          material[i] = paint;
        }
      }
    }
  }
  function clipped(cam, a, b, c, front, back) {
    const ids = [a, b, c];
    const out = [];
    for (let k = 0; k < 3; k++) {
      const i = ids[k],
        j = ids[(k + 1) % 3],
        di = cam[i + 2],
        dj = cam[j + 2];
      if (di >= near) out.push([cam[i], cam[i + 1], di]);
      if (di >= near !== dj >= near) {
        const t = (near - di) / (dj - di);
        out.push([cam[i] + (cam[j] - cam[i]) * t, cam[i + 1] + (cam[j + 1] - cam[i + 1]) * t, near]);
      }
    }
    const verts = out.map(([x, y, z]) => [cx + (f * x) / z, cy - (f * y) / z, 1 / z]);
    for (let i = 1; i + 1 < verts.length; i++)
      raster(...verts[0], ...verts[i], ...verts[i + 1], front, back);
  }
  function geometry(camera) {
    const { frustum } = visible(camera),
      m = camera.matrixWorldInverse.elements;
    for (const { world, index, front, back, bound, cam, screen } of chunks) {
      if (!frustum.intersectsSphere(bound)) continue;
      worldTriangles += front.length;
      for (let i = 0; i < world.length; i += 3) {
        const x = world[i],
          y = world[i + 1],
          z = world[i + 2];
        const u = (cam[i] = m[0] * x + m[4] * y + m[8] * z + m[12]),
          v = (cam[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]),
          d = (cam[i + 2] = -(m[2] * x + m[6] * y + m[10] * z + m[14]));
        const iw = d >= near ? 1 / d : 0;
        screen[i] = cx + f * u * iw;
        screen[i + 1] = cy - f * v * iw;
        screen[i + 2] = iw;
      }
      for (let t = 0, j = 0; t < index.length; t += 3, j++) {
        const a = index[t] * 3,
          b = index[t + 1] * 3,
          c = index[t + 2] * 3,
          w0 = screen[a + 2],
          w1 = screen[b + 2],
          w2 = screen[c + 2];
        if (w0 && w1 && w2)
          raster(
            screen[a],
            screen[a + 1],
            w0,
            screen[b],
            screen[b + 1],
            w1,
            screen[c],
            screen[c + 1],
            w2,
            front[j],
            back[j],
          );
        else if (w0 || w1 || w2) clipped(cam, a, b, c, front[j], back[j]);
      }
    }
  }
  function pen(camera) {
    const dst = image.data,
      m = camera.matrixWorld.elements;
    dst.set(page);
    for (let y = 1; y < height - 1; y++) {
      const py = (cy - y - 0.5) / f,
        rx = m[4] * py - m[8],
        ry = m[5] * py - m[9],
        rz = m[6] * py - m[10];
      for (let x = 1, i = y * width + 1; x < width - 1; x++, i++) {
        const iw = depth[i],
          mid = material[i],
          s = mid >>> 24,
          l = material[i - 1],
          r = material[i + 1],
          t = material[i - width],
          b = material[i + width];
        if (blank(s) && blank(l >>> 24) && blank(r >>> 24) && blank(t >>> 24) && blank(b >>> 24)) continue;
        const a = depth[i - 1],
          h = depth[i + 1],
          j = depth[i - width],
          k = depth[i + width],
          d = 1 / iw;
        const edge = Math.max(
          sat(((Math.abs(a + h - 2 * iw) + Math.abs(j + k - 2 * iw)) * d - 0.065) / 0.205),
          crease(l, r),
          crease(t, b),
        );
        let best = iw,
          front = s;
        if (a > best) {
          best = a;
          front = l >>> 24;
        }
        if (h > best) {
          best = h;
          front = r >>> 24;
        }
        if (j > best) {
          best = j;
          front = t >>> 24;
        }
        if (k > best) {
          best = k;
          front = b >>> 24;
        }
        const shade = ((mid >> 15) & 127) / 127;
        let mark = 0;
        if (s >= 7) mark = s === 10 ? 0.51 : s === 9 ? 0.58 : 0.95;
        else if (s && s !== 3 && (shade < 0.64 || s === 4 || s === 5)) {
          const px = (x + 0.5 - cx) / f,
            wx = m[12] + d * (rx + m[0] * px),
            wy = m[13] + d * (ry + m[1] * px),
            wz = m[14] + d * (rz + m[2] * px);
          const axis = (mid >>> 22) & 3,
            spacing = Math.max(
              0.08,
              0.16 * 2 ** Math.floor(Math.log2(Math.max(0.03125, (0.0165 * d) / 0.16))),
            );
          let u = (axis === 0 ? wz : wx) / spacing,
            v = (axis === 1 ? wz : wy) / spacing;
          const bend = 0.095 * Math.sin(u * 4.1 + v * 2.2) + 0.041 * Math.sin(v * 7.6 - u * 1.9);
          u += bend;
          v += bend;
          mark = Math.max(
            stroke((v - u) * 0.7071) * sat((0.64 - shade) / 0.14),
            stroke(((-u - v) * 0.7071) / 1.15) * sat((0.42 - shade) / 0.1),
            stroke((-0.9659 * u + 0.2588 * v) / 0.7) * sat((0.24 - shade) / 0.1),
          );
          mark *= 0.72 * (1 - 0.66 * sat((d - 14) / 106));
          if (s === 5) {
            const row = (wy - SITE.podium) / TIER_RISE,
              fw = Math.min(0.42, d / (f * TIER_RISE)),
              df = Math.abs(frac(row + 0.56) - 0.5);
            mark = Math.max(mark, 0.85 * sat((0.065 + fw * 0.8 - df) / (fw * 0.75 + 0.012)));
          }
          if (s === 4) mark = 0.105 * (frac(wx * 4) < 0.13 && frac(wz * 4) < 0.21 ? 1 : 0);
        }
        const rowEdge =
          tier(s) && tier(l >>> 24) && tier(r >>> 24) && tier(t >>> 24) && tier(b >>> 24)
            ? 1 - 0.78 * sat((d - 18) / 67)
            : 1;
        const e = sat(edge * rowEdge * 0.93 * (1 - 0.52 * sat((1 / best - 30) / 190))),
          n = color(s),
          o = color(front),
          p = 4 * i;
        for (let c = 0; c < 3; c++)
          dst[p + c] = (page[p + c] * (1 - mark) + n[c] * mark) * (1 - e) + o[c] * 0.92 * e;
      }
    }
    ctx.putImageData(image, 0, 0);
  }
  return {
    name: 'Canvas ink',
    resize(w, h, quality = 1) {
      const scale = Math.min(1, Math.sqrt(250000 / (w * h)), 900 / Math.max(w, h)) * quality;
      const W = Math.max(2, Math.round(w * scale)),
        H = Math.max(2, Math.round(h * scale));
      if (W === width && H === height) return;
      width = canvas.width = W;
      height = canvas.height = H;
      cx = W / 2;
      cy = H / 2;
      depth = new Float32Array(W * H);
      material = new Uint32Array(W * H);
      image = ctx.createImageData(W, H);
      page = new Uint8ClampedArray(image.data.length);
      paper();
    },
    draw(camera) {
      near = camera.near;
      far = camera.far;
      f = cy / Math.tan((camera.fov * Math.PI) / 360);
      depth.fill(1 / far);
      material.fill(0);
      worldTriangles = 0;
      geometry(camera);
      pen(camera);
    },
    stats: () => ({ width, height, calls: 0, worldTriangles }),
  };
}
