import * as T from '../vendor/three.module.js';

// One packed attribute carries wash strength and surface class, not a texture atlas.
export const PAPER = 0,
  ASHLAR = 1,
  GROUND = 2,
  SAND = 3,
  RISER = 4,
  SEAT = 5,
  RUBRIC = 6;
export class MeshDraft {
  positions = [];
  normals = [];
  properties = [];
  tri(a, b, c, wash = 0.06, surface = PAPER) {
    const ax = b[0] - a[0],
      ay = b[1] - a[1],
      az = b[2] - a[2],
      bx = c[0] - a[0],
      by = c[1] - a[1],
      bz = c[2] - a[2];
    const x = ay * bz - az * by,
      y = az * bx - ax * bz,
      z = ax * by - ay * bx,
      length = Math.hypot(x, y, z);
    if (length < 1e-8) return;
    for (const point of [a, b, c]) {
      this.positions.push(...point);
      this.normals.push(x / length, y / length, z / length);
      this.properties.push(wash, surface);
    }
  }
  quad(a, b, c, d, wash = 0.06, surface = PAPER) {
    this.tri(a, b, c, wash, surface);
    this.tri(a, c, d, wash, surface);
  }
  box(x, y, z, w, h, d, wash = 0.06, surface = PAPER) {
    const a = x - w / 2,
      b = x + w / 2,
      f = z + d / 2,
      k = z - d / 2,
      t = y + h;
    this.quad([a, y, f], [b, y, f], [b, t, f], [a, t, f], wash, surface);
    this.quad([b, y, k], [a, y, k], [a, t, k], [b, t, k], wash, surface);
    this.quad([b, y, f], [b, y, k], [b, t, k], [b, t, f], wash, surface);
    this.quad([a, y, k], [a, y, f], [a, t, f], [a, t, k], wash, surface);
    this.quad([a, t, f], [b, t, f], [b, t, k], [a, t, k], wash, surface);
    this.quad([a, y, k], [b, y, k], [b, y, f], [a, y, f], wash + 0.08, surface);
  }
  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3));
    g.setAttribute('paperProps', new T.Float32BufferAttribute(this.properties, 2));
    g.computeBoundingSphere();
    return g;
  }
}
export function ellipseBand(
  draft,
  lower,
  upper,
  wash,
  surface = PAPER,
  segments = 160,
  start = 0,
  end = Math.PI * 2,
) {
  const at = (p, t) => [Math.sin(t) * p[0], p[2], Math.cos(t) * p[1]];
  for (let i = 0; i < segments; i++) {
    const a = start + ((end - start) * i) / segments,
      b = start + ((end - start) * (i + 1)) / segments;
    draft.quad(at(lower, a), at(lower, b), at(upper, b), at(upper, a), wash, surface);
  }
}
export function ellipseDisk(draft, a, b, y, wash, surface, segments = 160) {
  for (let i = 0; i < segments; i++) {
    const t = (i * Math.PI * 2) / segments,
      q = ((i + 1) * Math.PI * 2) / segments;
    draft.tri(
      [0, y, 0],
      [a * Math.sin(t), y, b * Math.cos(t)],
      [a * Math.sin(q), y, b * Math.cos(q)],
      wash,
      surface,
    );
  }
}

// Bake small local pieces once; the finished bay is shared by all of its instances.
export function combinePieces(pieces) {
  const data = { position: [], normal: [], paperProps: [] };
  for (const [geometry, x, y, z] of pieces) {
    const pos = geometry.getAttribute('position').array;
    for (let i = 0; i < pos.length; i += 3) data.position.push(pos[i] + x, pos[i + 1] + y, pos[i + 2] + z);
    for (const key of ['normal', 'paperProps'])
      for (const v of geometry.getAttribute(key).array) data[key].push(v);
  }
  return packedGeometry(data);
}
function packedGeometry(data) {
  const g = new T.BufferGeometry();
  for (const [key, values] of Object.entries(data))
    g.setAttribute(key, new T.Float32BufferAttribute(values, key === 'paperProps' ? 2 : 3));
  g.computeBoundingSphere();
  return g;
}
// Split already continuous surfaces without adding bevels, caps or duplicate ring faces.
export function splitSectors(geometries, count) {
  const sectors = Array.from({ length: count }, () => ({ position: [], normal: [], paperProps: [] }));
  for (const g of geometries) {
    const p = g.getAttribute('position').array;
    for (let i = 0; i < p.length; i += 9) {
      const theta = Math.atan2(p[i] + p[i + 3] + p[i + 6], p[i + 2] + p[i + 5] + p[i + 8]);
      const sector = sectors[Math.floor(((theta / (Math.PI * 2) + 1) % 1) * count)];
      for (const key of ['position', 'normal', 'paperProps']) {
        const a = g.getAttribute(key),
          start = (i / 3) * a.itemSize;
        for (let n = 0; n < 3 * a.itemSize; n++) sector[key].push(a.array[start + n]);
      }
    }
  }
  return sectors.map(packedGeometry);
}
