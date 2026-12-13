import { clamp } from './site.mjs';
import { brake, motor, newDrive, readStick } from './input-feel.mjs';

// The stick and the look surface own independent pointer IDs. No permission
// prompt, simulated mouse events, or global touch cancellation is necessary.
export function gameInput({
  world,
  pad,
  nub,
  mode,
  canMove,
  usable,
  wake,
  turn,
  zoom,
  command,
  used,
  cleared,
}) {
  const keys = new Set(),
    contacts = new Map(),
    drive = newDrive();
  let padId = null,
    padBox = null,
    stick = readStick(0, 0),
    jump = false;
  const held = new Set([
    'KeyW',
    'KeyA',
    'KeyS',
    'KeyD',
    'ArrowLeft',
    'ArrowRight',
    'ArrowUp',
    'ArrowDown',
    'ShiftLeft',
    'ShiftRight',
  ]);
  const shortcuts = {
    Escape: 'pause',
    KeyP: 'pause',
    KeyR: 'reset',
    KeyE: 'seat',
    KeyC: 'toggle',
    KeyF: 'follow',
    Digit1: 'walk',
    Digit2: 'survey',
    Equal: 'in',
    Minus: 'out',
    NumpadAdd: 'in',
    NumpadSubtract: 'out',
  };
  const amount = (hi, lo) => Number(keys.has(hi)) - Number(keys.has(lo));
  const side = () => clamp(stick.side + amount('KeyD', 'KeyA'), -1, 1),
    forward = () => clamp(stick.forward + amount('KeyW', 'KeyS'), -1, 1);
  function releasePad() {
    padId = null;
    padBox = null;
    stick = readStick(0, 0);
    brake(drive, side(), forward());
    nub.style.transform = 'none';
    delete pad.dataset.down;
  }
  function clear() {
    keys.clear();
    contacts.clear();
    releasePad();
    jump = false;
    cleared?.();
  }
  function requestJump() {
    if (usable() && canMove()) {
      jump = true;
      wake();
    }
  }
  window.addEventListener('keydown', (e) => {
    if (
      !usable() ||
      e.defaultPrevented ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      e.target.closest?.('input,select,textarea')
    )
      return;
    if (held.has(e.code)) {
      const looking = e.code.startsWith('Arrow');
      if (!canMove() && !looking) return;
      e.preventDefault();
      if (e.repeat && !keys.has(e.code)) return;
      keys.add(e.code);
      if (!e.code.startsWith('Shift')) used(looking ? 'look' : 'move');
      wake();
      return;
    }
    if (e.code === 'Space') {
      if (!canMove() || e.target.closest?.('button,summary')) return;
      e.preventDefault();
      if (!e.repeat) requestJump();
      return;
    }
    if (shortcuts[e.code]) {
      e.preventDefault();
      if (!e.repeat) command(shortcuts[e.code]);
    }
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    brake(drive, side(), forward());
  });
  const distance = () => {
    const [a, b] = contacts.values();
    return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  world.addEventListener('pointerdown', (e) => {
    if (!usable() || e.button !== 0) return;
    e.preventDefault();
    world.focus({ preventScroll: true });
    if (document.pointerLockElement === world) return;
    try {
      world.setPointerCapture(e.pointerId);
    } catch {}
    contacts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  world.addEventListener('pointermove', (e) => {
    const p = contacts.get(e.pointerId);
    if (!p || !usable() || document.pointerLockElement === world) return;
    const prior = distance(),
      dx = e.clientX - p.x,
      dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (contacts.size === 2 && (mode() === 'survey' || mode() === 'follow')) {
      const next = distance();
      if (prior > 2 && next > 2) zoom(Math.log(next / prior));
    } else if (contacts.size === 1 && (dx || dy)) {
      used('look');
      turn(dx, dy, e.pointerType);
    }
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
    world.addEventListener(name, (e) => contacts.delete(e.pointerId));
  world.addEventListener(
    'wheel',
    (e) => {
      if (!usable() || (mode() !== 'survey' && mode() !== 'follow')) return;
      e.preventDefault();
      const units = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? world.clientHeight : 1;
      zoom(clamp(-e.deltaY * units * 0.0014, -0.45, 0.45));
    },
    { passive: false },
  );
  world.addEventListener('dblclick', () => {
    if (
      window.top !== window ||
      (mode() !== 'walk' && mode() !== 'follow') ||
      !usable() ||
      !world.requestPointerLock ||
      matchMedia('(pointer:coarse)').matches
    )
      return;
    try {
      const p = world.requestPointerLock();
      if (p?.catch) p.catch(() => {});
    } catch {}
  });
  document.addEventListener('pointerlockchange', () => {
    contacts.clear();
    document.body.classList.toggle('locked', document.pointerLockElement === world);
  });
  document.addEventListener('mousemove', (e) => {
    if (usable() && document.pointerLockElement === world && (e.movementX || e.movementY)) {
      used('look');
      turn(e.movementX, e.movementY, 'mouse');
    }
  });
  function padMove(e) {
    if (e.pointerId !== padId || !padBox) return;
    const { x, y, r } = padBox,
      u = (e.clientX - x) / r,
      v = (e.clientY - y) / r,
      len = Math.max(1, Math.hypot(u, v));
    stick = readStick(u, v);
    brake(drive, side(), forward());
    nub.style.transform = `translate(${(r * u) / len}px,${(r * v) / len}px)`;
    if (stick.side || stick.forward) {
      used('move');
      wake();
    }
  }
  pad.addEventListener('pointerdown', (e) => {
    if (!usable() || !canMove() || padId !== null) return;
    e.preventDefault();
    world.focus({ preventScroll: true });
    padId = e.pointerId;
    const b = pad.getBoundingClientRect();
    padBox = { x: b.x + b.width / 2, y: b.y + b.height / 2, r: b.width * 0.34 };
    pad.dataset.down = 'true';
    try {
      pad.setPointerCapture(padId);
    } catch {}
    padMove(e);
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
    pad.addEventListener(name, (e) => {
      if (e.pointerId === padId) releasePad();
    });
  pad.addEventListener('pointermove', padMove);
  window.addEventListener('blur', clear);
  window.addEventListener('pagehide', clear);
  window.addEventListener('resize', clear);
  return {
    clear,
    requestJump,
    active: () =>
      jump ||
      Math.abs(stick.side) + Math.abs(stick.forward) > 0.00001 ||
      keys.size > Number(keys.has('ShiftLeft')) + Number(keys.has('ShiftRight')),
    look: () => ({
      x: amount('ArrowRight', 'ArrowLeft'),
      y: amount('ArrowUp', 'ArrowDown'),
    }),
    movement: (dt) => ({
      ...motor(
        drive,
        side(),
        forward(),
        keys.has('ShiftLeft') || keys.has('ShiftRight') ? 1 : stick.stride,
        dt,
      ),
      jump,
    }),
    consumeJump: () => {
      jump = false;
    },
  };
}
