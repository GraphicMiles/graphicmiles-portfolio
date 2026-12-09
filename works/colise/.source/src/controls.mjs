import { clamp } from './site.mjs';

// No permission prompt is required. Independent pointer capture lets a moving
// thumb stay on the pad while a second finger turns the camera, even in srcdoc.
export function gameInput({ world, pad, nub, mode, usable, wake, turn, zoom, command }) {
  const keys = new Set(),
    contacts = new Map();
  let padId = null,
    side = 0,
    forward = 0,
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
    Digit1: 'walk',
    Digit2: 'survey',
    Equal: 'in',
    Minus: 'out',
    NumpadAdd: 'in',
    NumpadSubtract: 'out',
  };
  const amount = (hi, lo) => Number(keys.has(hi)) - Number(keys.has(lo));
  function releasePad() {
    padId = null;
    side = forward = 0;
    nub.style.transform = 'none';
  }
  function clear() {
    keys.clear();
    contacts.clear();
    releasePad();
    jump = false;
  }
  function requestJump() {
    if (usable() && mode() === 'walk') {
      jump = true;
      wake();
    }
  }
  window.addEventListener('keydown', (e) => {
    if (!usable() || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input,select,textarea'))
      return;
    if (held.has(e.code)) {
      if (mode() === 'survey' && !e.code.startsWith('Arrow')) return;
      e.preventDefault();
      keys.add(e.code);
      wake();
      return;
    }
    if (e.code === 'Space') {
      if (mode() !== 'walk' || e.target.closest?.('button')) return;
      e.preventDefault();
      if (!e.repeat) requestJump();
      return;
    }
    if (shortcuts[e.code]) {
      e.preventDefault();
      if (!e.repeat) command(shortcuts[e.code]);
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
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
    } catch {
      /* Detached or cancelled contact. */
    }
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
    if (contacts.size === 2 && mode() === 'survey') {
      const next = distance();
      if (prior > 2 && next > 2) zoom(Math.log(next / prior));
    } else if (contacts.size === 1) turn(dx, dy);
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
    world.addEventListener(name, (e) => contacts.delete(e.pointerId));
  world.addEventListener(
    'wheel',
    (e) => {
      if (!usable() || mode() !== 'survey') return;
      e.preventDefault();
      const units = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? world.clientHeight : 1;
      zoom(clamp(-e.deltaY * units * 0.0014, -0.45, 0.45));
    },
    { passive: false },
  );
  // Optional in a standalone tab only. A sandbox without allow-pointer-lock
  // never even requests it; dragging and arrow keys work in BOTH environments.
  world.addEventListener('dblclick', () => {
    if (
      window.top !== window ||
      mode() !== 'walk' ||
      !usable() ||
      !world.requestPointerLock ||
      matchMedia('(pointer:coarse)').matches
    )
      return;
    try {
      const p = world.requestPointerLock();
      if (p?.catch) p.catch(() => {});
    } catch {
      /* Keep drag-look. */
    }
  });
  document.addEventListener('pointerlockchange', () => {
    contacts.clear();
    document.body.classList.toggle('locked', document.pointerLockElement === world);
  });
  document.addEventListener('mousemove', (e) => {
    if (usable() && document.pointerLockElement === world) turn(e.movementX, e.movementY);
  });
  function padMove(e) {
    if (e.pointerId !== padId) return;
    const r = pad.getBoundingClientRect(),
      range = r.width * 0.34;
    const x = (e.clientX - r.left - r.width * 0.5) / range,
      y = (e.clientY - r.top - r.height * 0.5) / range,
      n = Math.max(1, Math.hypot(x, y));
    side = x / n;
    forward = -y / n;
    nub.style.transform = `translate(${side * range}px,${-forward * range}px)`;
    wake();
  }
  pad.addEventListener('pointerdown', (e) => {
    if (!usable() || padId !== null) return;
    e.preventDefault();
    world.focus({ preventScroll: true });
    padId = e.pointerId;
    try {
      pad.setPointerCapture(padId);
    } catch {}
    padMove(e);
  });
  pad.addEventListener('pointermove', padMove);
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
    pad.addEventListener(name, (e) => {
      if (e.pointerId === padId) releasePad();
    });
  window.addEventListener('blur', clear);
  return {
    clear,
    requestJump,
    active: () =>
      jump || Math.abs(side) + Math.abs(forward) > 0.001 || [...keys].some((k) => !k.startsWith('Shift')),
    look: () => ({ x: amount('ArrowRight', 'ArrowLeft'), y: amount('ArrowUp', 'ArrowDown') }),
    movement: () => ({
      side: clamp(side + amount('KeyD', 'KeyA'), -1, 1),
      forward: clamp(forward + amount('KeyW', 'KeyS'), -1, 1),
      run: Math.hypot(side, forward) > 0.91 || keys.has('ShiftLeft') || keys.has('ShiftRight'),
      jump,
    }),
    consumeJump: () => {
      jump = false;
    },
  };
}
