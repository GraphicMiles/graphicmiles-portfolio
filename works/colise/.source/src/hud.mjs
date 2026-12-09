import { itinerary, newJourney } from './journey.mjs';
import { seatInReach } from './spectator.mjs';
import { SITE as s } from './site.mjs';
import { locationAt } from './walk.mjs';
export const id = (n) => document.getElementById(n);
const names = {
  'Exterior approach': 'South approach',
  'Lower arcade': 'Lower arcade',
  'South passage': 'Vaulted passage',
  'Arena floor': 'Arena floor',
  'Lower seating aisle': 'Lower seating aisle',
  'Open stair': 'Open stair',
  'Spectator stair': 'Spectator stair',
};
function text(node, value) {
  if (node.textContent !== value) node.textContent = value;
}
export function gameHud(actions) {
  const menu = id('menu'),
    body = document.body,
    coords = id('location'),
    readout = id('metres'),
    goal = id('goal'),
    fill = id('fill');
  const coarse = matchMedia('(any-pointer: coarse)');
  let touch = coarse.matches || navigator.maxTouchPoints > 0,
    journey = newJourney(),
    place = '',
    lastFraction = -1;
  let activeMode = 'walk',
    renderer = '';
  const bt = (key, f) =>
    id(key).addEventListener('click', (e) => {
      f();
      if (e.detail > 0 && !menu.open) id('world').focus({ preventScroll: true });
    });
  function layout() {
    body.classList.toggle('touch', touch);
    body.dataset.mode = activeMode;
    id('touchControls').hidden = !touch || activeMode !== 'walk';
    id('zoomControls').hidden = activeMode === 'walk';
    for (const el of ['walkSlot', 'menuWalk'])
      id(el).setAttribute('aria-pressed', String(activeMode === 'walk'));
    for (const el of ['orbitSlot', 'menuOrbit'])
      id(el).setAttribute('aria-pressed', String(activeMode === 'survey'));
    text(
      id('hint'),
      activeMode === 'walk' ? 'WASD to move · drag to look' : 'Drag to orbit · scroll to zoom',
    );
  }
  const onDevice = () => {
    touch = coarse.matches || navigator.maxTouchPoints > 0;
    layout();
  };
  if (coarse.addEventListener) coarse.addEventListener('change', onDevice);
  else coarse.addListener(onDevice);
  function pause() {
    if (menu.open) return;
    actions.pause();
    if (document.pointerLockElement) document.exitPointerLock?.();
    text(id('here'), `Colosseum · ${coords.textContent}`);
    body.classList.add('paused');
    if (menu.showModal) menu.showModal();
    else menu.setAttribute('open', '');
    id('resume').focus();
  }
  function resume() {
    if (!menu.open) return;
    if (menu.close) menu.close();
    else menu.removeAttribute('open');
    body.classList.remove('paused');
    actions.resume();
    id('world').focus({ preventScroll: true });
  }
  menu.addEventListener('cancel', (e) => {
    e.preventDefault();
    resume();
  });
  menu.addEventListener('keydown', (e) => {
    if (e.code === 'KeyP') {
      e.preventDefault();
      resume();
    }
  });
  bt('pause', pause);
  bt('resume', resume);
  bt('reset', () => {
    actions.reset();
    resume();
  });
  for (const el of ['walkSlot', 'menuWalk']) bt(el, () => actions.mode('walk'));
  for (const el of ['orbitSlot', 'menuOrbit']) bt(el, () => actions.mode('survey'));
  bt('jump', () => actions.jump());
  bt('seatAction', () => actions.seat());
  bt('zoomOut', () => actions.zoom(-0.18));
  bt('zoomIn', () => actions.zoom(0.18));
  id('speed').addEventListener('input', () => {
    const val = Number(id('speed').value) / 100;
    actions.speed(val);
    text(id('speedValue'), `${Number(val.toFixed(2))}×`);
  });
  layout();
  return {
    pause,
    isPaused: () => menu.open,
    resetJourney: () => {
      journey = newJourney();
      lastFraction = -1;
    },
    renderer(name) {
      renderer = name;
      body.dataset.renderer = name.startsWith('Canvas') ? 'canvas' : 'webgl';
      text(id('tech'), `${renderer} · Runs offline`);
    },
    update(view) {
      if (activeMode !== view.mode) {
        activeMode = view.mode;
        layout();
      }
      if (activeMode === 'survey') {
        id('seatAction').hidden = true;
        body.dataset.seated = 'false';
        place = view.id === 'cavea' ? 'Seating bowl' : 'Exterior orbit';
        text(coords, place);
        text(id('here'), `Colosseum · ${place}`);
        return;
      }
      const { x, z } = view.body,
        p = locationAt(x, z, view.body.deck);
      const seated = !!view.sitting;
      body.dataset.seated = String(seated);
      text(id('hint'), seated ? 'Drag or use arrows to look' : 'WASD to move · drag to look');
      id('seatAction').hidden = !(seated || seatInReach(view.body));
      text(id('seatVerb'), seated ? 'Stand up' : 'Sit here');
      const outside =
        Math.abs(x / s.a) > Math.abs(z / s.b)
          ? x > 0
            ? 'East exterior'
            : 'West exterior'
          : z >= 0
            ? 'South approach'
            : 'North exterior';
      const label = seated ? 'Seat XII · ringside' : p === 'Exterior approach' ? outside : names[p];
      if (place !== p || coords.textContent !== label) {
        place = p;
        text(coords, label);
        text(id('announce'), label);
        text(id('here'), `Colosseum · ${label}`);
      }
      const route = itinerary(journey, view.body, p, seated);
      const fraction = Math.round(route.f * 125) / 125;
      if (fraction !== lastFraction) {
        fill.style.transform = `scaleX(${fraction})`;
        lastFraction = fraction;
      }
      text(readout, route.m === null ? '✓' : String(Math.round(route.m)));
      id('unit').hidden = route.m === null;
      text(goal, route.goal);
      text(id('clue'), route.clue);
      const gauge = id('gaugeName');
      text(gauge, route.label);
      gauge.classList.toggle('ticket', route.style === 'ticket' || route.style === 'stamped');
      id('journey').dataset.style = route.style;
    },
    location: () => place,
  };
}
