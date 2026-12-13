import { SITE, clamp } from './site.mjs';
import { BENCH, seatInReach } from './spectator.mjs';
// Sitting is an interaction with one nearby bench, not a camera preset. The
// standing body and its heading stay put; standing reverses the same short move.
export function useBench(v, reduced = false) {
  if (v.mode !== 'walk' || (!v.sitting && !seatInReach(v.body))) return false;
  if (!v.sitting) {
    v.perch = { yaw: Math.atan2(BENCH[0], BENCH[2]), pitch: -0.088 };
    v.sitting = true;
  } else v.sitting = false;
  if (reduced) v.sitBlend = Number(v.sitting);
  return true;
}
export const settling = (v) => v.mode === 'walk' && (v.sitBlend || 0) !== Number(!!v.sitting);
export function settle(v, dt) {
  v.sitBlend = clamp((v.sitBlend || 0) + dt * (v.sitting ? 1 : -1) * 2.8, 0, 1);
}
export function perchCamera(cam, v) {
  if (!(v.sitBlend > 0) || !v.perch) return;
  const a = v.sitBlend * v.sitBlend * (3 - 2 * v.sitBlend),
    b = v.body;
  const mix = (x, y) => x + (y - x) * a,
    dy = v.perch.yaw - b.yaw;
  cam.fov = mix(82, 66);
  cam.position.set(mix(b.x, BENCH[0]), mix(b.y + SITE.eye, BENCH[1] + 0.105 + 1.21), mix(b.z, BENCH[2]));
  cam.rotation.set(mix(b.pitch, v.perch.pitch), b.yaw + a * Math.atan2(Math.sin(dy), Math.cos(dy)), 0);
}
