import { Matrix4, Sphere, Frustum } from '../vendor/three.module.js';

// A bay is authored once. Both drawing paths consume exactly these instances, not
// a separate mobile picture of the building. All matrices are static, in metres.
export function batch(name, geom, frames = [new Matrix4()]) {
  const count = frames.length,
    instances = new Float32Array(16 * count),
    spheres = [],
    bounds = new Sphere();
  for (let i = 0; i < count; i++) {
    const mat = frames[i];
    mat.toArray(instances, 16 * i);
    const sphere = geom.boundingSphere.clone().applyMatrix4(mat);
    if (i === 0) bounds.copy(sphere);
    else bounds.union(sphere);
    spheres.push(sphere);
  }
  return { name, geom, count, instances, spheres, bounds };
}
export function visibility() {
  const vp = new Matrix4(),
    frustum = new Frustum();
  return (camera) => {
    vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(vp);
    return { vp, frustum };
  };
}
