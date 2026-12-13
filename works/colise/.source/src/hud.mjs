import { itinerary, newJourney } from './journey.mjs';
import { seatInReach } from './spectator.mjs';
import { SITE as s } from './site.mjs';
import { locationAt } from './walk.mjs';
export const id = (n) => document.getElementById(n);
const text = (el, value) => {
  if (el.textContent !== value) el.textContent = value;
};
const hidden = (el, value) => {
  if (el.hidden !== value) el.hidden = value;
};
const attr = (el, name, value) => {
  if (el.getAttribute(name) !== value) el.setAttribute(name, value);
};
export function gameHud(actions) {
  const body = document.body,
    coarse = matchMedia('(any-pointer: coarse)');
  const el = Object.fromEntries([...document.querySelectorAll('[id]')].map((n) => [n.id, n]));
  let journey = newJourney(),
    place = '',
    area = '',
    mode = 'walk',
    touch = false,
    fraction = -1,
    learnedMove = false,
    learnedLook = false,
    seated = false,
    near = false;
  function primer() {
    hidden(el.moveHint, learnedMove);
    hidden(el.lookHint, learnedLook);
    hidden(el.hint, touch || seated || near || mode === 'survey' || (learnedMove && learnedLook));
  }
  function learn(what) {
    if (what === 'move' && !learnedMove) {
      learnedMove = true;
      primer();
    } else if (what === 'look' && !learnedLook) {
      learnedLook = true;
      primer();
    }
  }
  function layout() {
    touch = coarse.matches || navigator.maxTouchPoints > 0;
    body.classList.toggle('touch', touch);
    body.dataset.mode = mode;
    const walking = mode === 'walk' || mode === 'follow';
    hidden(el.touchControls, !touch || !walking);
    hidden(el.zoomControls, walking);
    hidden(el.keyList, !walking);
    hidden(el.orbitKeys, walking);
    text(el.helpTitle, walking ? 'Controls & route' : 'Orbit controls');
    text(
      el.touchGuide,
      walking
        ? 'Use the left pad to walk. Ease toward its edge to run. Drag the world with your other thumb to look.'
        : 'Drag to orbit. Pinch or tap + and − to zoom.',
    );
    text(
      el.routeHelp,
      walking
        ? 'Red XII leads to the seats. The centre arch leads to the sand.'
        : touch
          ? 'Back on foot returns to the spot you left.'
          : 'Drag to rotate, scroll to zoom. Back on foot returns to your last spot.',
    );
    hidden(el.walkSlot, walking);
    attr(el.menuWalk, 'aria-pressed', String(walking));
    attr(el.menuOrbit, 'aria-pressed', String(!walking));
    hidden(el.jump, near || seated || !walking);
    primer();
  }
  if (coarse.addEventListener) coarse.addEventListener('change', layout);
  else coarse.addListener(layout);
  function pause() {
    if (el.menu.open) return;
    actions.pause();
    if (document.pointerLockElement) document.exitPointerLock?.();
    text(el.here, area);
    el.help.open = false;
    body.classList.add('paused');
    if (el.menu.showModal) el.menu.showModal();
    else el.menu.setAttribute('open', '');
    el.menu.scrollTop = 0;
    el.resume.focus({ preventScroll: true });
  }
  function resume() {
    if (!el.menu.open) return;
    if (el.menu.close) el.menu.close();
    else el.menu.removeAttribute('open');
    body.classList.remove('paused');
    actions.resume();
    el.world.focus({ preventScroll: true });
  }
  el.menu.addEventListener('cancel', (e) => {
    e.preventDefault();
    resume();
  });
  el.menu.addEventListener('keydown', (e) => {
    if (!e.ctrlKey && !e.altKey && !e.metaKey && (e.code === 'KeyP' || e.code === 'Escape')) {
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) resume();
    }
  });
  const on = (key, fn) =>
    el[key].addEventListener('click', (e) => {
      fn();
      if (e.detail > 0 && !el.menu.open) el.world.focus({ preventScroll: true });
    });
  on('pause', pause);
  on('resume', resume);
  on('reset', () => {
    actions.reset();
    resume();
  });
  on('walkSlot', () => actions.mode('walk'));
  on('menuWalk', () => actions.mode('walk'));
  on('menuOrbit', () => actions.mode('survey'));
  on('seatAction', actions.seat);
  on('zoomOut', () => actions.zoom(-0.18));
  on('zoomIn', () => actions.zoom(0.18));
  // Touch jump is a press, not a delayed click on the second thumb's release.
  el.jump.addEventListener('pointerdown', (e) => {
    if (e.button === 0) {
      e.preventDefault();
      el.world.focus({ preventScroll: true });
      actions.jump();
    }
  });
  el.jump.addEventListener('click', (e) => {
    if (!e.detail) actions.jump();
  });
  // Optional local settings: opaque/offline iframe storage can throw.
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem('colise-comfort-v1') || '{}') || {};
  } catch {}
  el.contactSound.checked = saved.sound !== false;
  el.stableCamera.checked =
    matchMedia('(prefers-reduced-motion: reduce)').matches || saved.stable === true;
  function comfort() {
    actions.sound(el.contactSound.checked);
    actions.stable(el.stableCamera.checked);
  }
  for (const key of ['contactSound', 'stableCamera'])
    el[key].addEventListener('change', () => {
      comfort();
      try {
        localStorage.setItem(
          'colise-comfort-v1',
          JSON.stringify({
            sound: el.contactSound.checked,
            stable: el.stableCamera.checked,
          }),
        );
      } catch {}
    });
  el.speed.addEventListener('input', () => {
    const v = Number(el.speed.value) / 100;
    actions.speed(v);
    text(el.speedValue, `${Number(v.toFixed(2))}×`);
  });
  function showArea(next) {
    if (area === next) return;
    area = next;
    text(el.location, next);
    text(el.here, next);
    text(el.announce, next);
  }
  function presentRoute(r) {
    text(el.gaugeName, r.label);
    text(el.goal, r.goal);
    text(el.clue, r.clue);
    text(el.metres, r.m === null ? '✓' : String(Math.round(r.m)));
    hidden(el.unit, r.m === null);
    if (el.journey.dataset.style !== r.style) {
      el.journey.dataset.style = r.style;
    }
    const pass = r.style === 'sand' ? 'Arena' : r.style === 'exit' ? 'Exit' : 'Seat';
    text(el.stubType, pass);
    text(el.stubMark, pass === 'Arena' ? 'A' : pass === 'Exit' ? '↩' : 'XII');
    const f = Math.round(r.f * 125) / 125;
    if (f !== fraction) {
      fraction = f;
      el.fill.style.transform = `scaleX(${f})`;
    }
  }
  layout();
  return {
    pause,
    comfort,
    learn,
    isPaused: () => el.menu.open,
    location: () => place,
    renderer(name) {
      body.dataset.renderer = name.startsWith('Canvas') ? 'canvas' : 'webgl';
      text(el.tech, `${name} · Offline ready`);
    },
    resetJourney() {
      journey = newJourney();
      fraction = -1;
    },
    update(view) {
      if (mode !== view.mode) {
        mode = view.mode;
        layout();
      }
      if (mode === 'survey') {
        seated = near = false;
        hidden(el.seatAction, true);
        attr(body, 'data-seated', 'false');
        place = view.id === 'cavea' ? 'Seating bowl' : 'Exterior orbit';
        showArea(place);
        primer();
        return;
      }
      const { x, z } = view.body;
      place = locationAt(x, z, view.body.deck);
      seated = !!view.sitting;
      near = seatInReach(view.body);
      attr(body, 'data-seated', String(seated));
      hidden(el.seatAction, !(seated || near));
      hidden(el.jump, seated || near);
      primer();
      text(el.seatVerb, seated ? 'Stand up' : 'Sit here');
      attr(el.seatIcon, 'href', seated ? '#back-mark' : '#seat-mark');
      const outside =
        Math.abs(x / s.a) > Math.abs(z / s.b)
          ? x > 0
            ? 'East exterior'
            : 'West exterior'
          : z >= 0
            ? 'South approach'
            : 'North exterior';
      showArea(
        seated
          ? 'Seat XII · ringside'
          : place === 'Exterior approach'
            ? outside
            : place === 'South passage'
              ? 'Vaulted passage'
              : place,
      );
      presentRoute(itinerary(journey, view.body, place, seated));
    },
  };
}
