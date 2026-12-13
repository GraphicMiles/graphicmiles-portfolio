import { SITE, withinEllipse } from './site.mjs';
import { TIER, ringOffset } from './spectator.mjs';

export function surfaceAt(body) {
  if (body.deck === 'stairs') return ringOffset(body.x, body.z) > TIER.mouth ? 'vault' : 'stone';
  if (body.deck === 'tier') return 'stone';
  if (withinEllipse(body.x, body.z, SITE.arenaA, SITE.arenaB)) return 'sand';
  return withinEllipse(body.x, body.z, SITE.a - SITE.innerInset, SITE.b - SITE.innerInset)
    ? 'vault'
    : 'stone';
}
export const newFooting = () => ({
  distance: 0,
  offset: 0,
  velocity: 0,
  bob: 0,
  fov: 0,
  phase: 0,
  events: [],
});
export function clearFooting(f) {
  Object.assign(f, newFooting());
}
export function footingActive(f) {
  return Math.abs(f.offset) + Math.abs(f.velocity) + Math.abs(f.bob) + Math.abs(f.fov) > 0.00005;
}
export function stepFooting(f, contact, body, dt, reduced = false) {
  const speed = contact.distance / dt;
  if (contact.landed) {
    f.events.push({
      kind: 'land',
      surface: surfaceAt(body),
      strength: Math.min(1, contact.impact / 5),
    });
    if (!reduced) f.velocity -= Math.min(0.9, contact.impact * 0.12);
  }
  if (body.grounded && contact.distance > 0) {
    f.distance += contact.distance;
    f.phase += contact.distance * Math.PI;
    const stride = speed > 6 ? 2.5 : 1.9;
    if (f.distance >= stride) {
      f.distance %= stride;
      f.events.push({
        kind: 'step',
        surface: surfaceAt(body),
        strength: speed > 6 ? 0.8 : 0.55,
      });
    }
  }
  // Analytic critically damped spring: contact, sound and eye respond to the
  // same impact. No roll or fake horizontal displacement; very small amplitude.
  const omega = 18,
    e = Math.exp(-omega * dt),
    c = f.velocity + omega * f.offset;
  f.offset = (f.offset + c * dt) * e;
  f.velocity = (f.velocity - omega * c * dt) * e;
  const target =
    body.grounded && speed > 0.1 ? Math.sin(f.phase * 2) * 0.006 * Math.min(1, speed / 5) : 0;
  f.bob += (target - f.bob) * (1 - Math.exp(-18 * dt));
  const targetFov = body.grounded ? Math.max(0, Math.min(3, (speed - 4.8) * 0.7143)) : 0;
  f.fov += (targetFov - f.fov) * (1 - Math.exp(-8 * dt));
  if (reduced) {
    f.offset = f.velocity = f.bob = f.fov = 0;
  } else if (!contact.distance && !footingActive(f)) f.offset = f.velocity = f.bob = f.fov = 0;
}
export function drainFooting(f) {
  const events = f.events;
  f.events = [];
  return events;
}
