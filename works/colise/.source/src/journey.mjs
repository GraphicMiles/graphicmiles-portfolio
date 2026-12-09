import { SITE, BAYS, STATIONS, clamp } from './site.mjs';
import { INTAKE, EXIT, TIER, ringOffset, thetaAt, seatInReach } from './spectator.mjs';
const arch = BAYS[1];
const arcDistance = (x, z, target) => {
  const r = ringOffset(x, z),
    a = thetaAt(x, z, r),
    angle = Math.atan2(Math.sin(target - a), Math.cos(target - a));
  // Simpson's rule on the accessible ellipse. Never point across the empty bowl.
  const speed = (t) => Math.hypot((SITE.arenaA + r) * Math.cos(t), (SITE.arenaB + r) * Math.sin(t));
  return (Math.abs(angle) * (speed(a) + 4 * speed(a + angle / 2) + speed(a + angle))) / 6;
};
export function newJourney() {
  return { sand: 0, stamped: false };
}
export function itinerary(state, body, place, seated = false) {
  const { x, z, deck } = body,
    dist = (p) => Math.hypot(x - p[0], z - p[2]);
  const entry = [arch.x, 0, arch.z],
    gate = STATIONS.gate;
  const mark = (label, m, goal, clue, f, style = 'ticket') => ({
    label,
    m,
    goal,
    clue,
    f: clamp(f, 0, 1),
    style,
  });
  if (place === 'Arena floor') state.sand = 1;
  if (place === 'Exterior approach' && state.sand === 1) state.sand = 2;
  if (seated) {
    state.stamped = true;
    return mark('XII · stamped', null, 'Seat claimed', 'Look around from your seat.', 1, 'stamped');
  }
  if (deck === 'tier') {
    if (state.stamped) {
      const m = arcDistance(x, z, (TIER.lo + TIER.hi) / 2);
      return mark(
        'Exit',
        m,
        'to stair XII',
        m < 2.4 ? 'Face away from the sand to go down.' : 'Follow the rail back to the stair opening.',
        1 - m / 40,
        'exit',
      );
    }
    const m = arcDistance(x, z, TIER.seatT);
    return mark(
      'Seat XII',
      m,
      'along the aisle',
      seatInReach(body) ? 'This is your seat.' : 'Find the matching XII on the rail.',
      0.82 + 0.17 * (1 - m / 9),
    );
  }
  if (deck === 'stairs') {
    const down = state.stamped,
      p = down ? INTAKE : EXIT,
      m = Math.hypot(dist(p), body.y - p[1]);
    return down
      ? mark('Exit', m, 'to lower arcade', 'Both flights lead back to the street.', 1 - m / 31, 'exit')
      : mark(
          'Seat XII',
          m,
          'to the seating aisle',
          place === 'Open stair'
            ? 'At the rail, follow XII to the right.'
            : 'Climb both flights toward daylight.',
          0.48 + 0.34 * (1 - m / 31),
        );
  }
  // Walking into the separate sand passage is enough: no quest settings or
  // route selection necessary. Leave an unfinished tunnel and XII is still there.
  if (
    place === 'South passage' ||
    place === 'Arena floor' ||
    state.sand === 1 ||
    (state.sand === 2 && place === 'Exterior approach')
  ) {
    if (state.sand === 2 && state.stamped && place === 'Exterior approach')
      return mark(
        'XII · stamped',
        null,
        'Both routes complete',
        'The arcade and aisle are yours to explore.',
        1,
        'stamped',
      );
    if (state.sand === 2 && place === 'Exterior approach')
      return mark('Route', null, 'round trip complete', 'Try red XII for the seats.', 1, 'sand');
    const returning = state.sand === 1,
      m = Math.hypot(x, z - (returning ? SITE.b + 3 : SITE.arenaB));
    return mark(
      returning ? 'Return' : 'Route',
      m,
      returning ? 'to south gate' : 'to the sand',
      returning ? 'The marked arch leads back out.' : 'The straight passage opens onto the arena.',
      1 - m / (returning ? SITE.b + 3 - SITE.arenaB : gate.z - SITE.arenaB),
      'sand',
    );
  }
  if (state.stamped)
    return mark(
      'XII · stamped',
      null,
      'Seat claimed',
      'Take the centre passage to the sand.',
      1,
      'stamped',
    );
  if (place === 'Lower arcade') {
    const m = dist(INTAKE);
    return mark(
      'Seat XII',
      m,
      'to the red stair',
      m < 3 ? 'Enter beneath XII.' : 'Follow the red arrows. Sand is straight ahead.',
      0.39 + 0.09 * (1 - m / 9),
    );
  }
  const m = dist(entry);
  return mark(
    'Seat XII',
    m,
    'to arch XII',
    'One arch right of centre.',
    0.39 * (1 - m / Math.hypot(gate.x - arch.x, gate.z - arch.z)),
  );
}
