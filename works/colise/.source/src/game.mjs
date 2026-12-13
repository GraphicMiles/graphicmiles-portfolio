import { newFooting, clearFooting, footingActive, stepFooting, drainFooting } from './footing.mjs';
import { contactSound } from './sound.mjs';
import { FramePolicy, summarizeFrames } from './frame-policy.mjs';
import { pointerGain } from './input-feel.mjs';
import { useBench, settling, settle } from './seat.mjs';
import { PerspectiveCamera } from '../vendor/three.module.js';
import { resolveView, withinEllipse, SITE, aisleSouth } from './site.mjs';
import { buildLevel } from './architecture.mjs';
import { glInk } from './ink-gl.mjs';
import { cpuInk } from './ink-cpu.mjs';
import { FixedClock, stepWalk, clearJump, canStand, feetAt } from './walk.mjs';
import { ringOffset, thetaAt, TIER } from './spectator.mjs';
import { createView, placeCamera, orbit, magnify, followAllowed } from './view.mjs';
import { initAvatar } from './avatar.mjs';
import { gameInput } from './controls.mjs';
import { gameHud, id } from './hud.mjs';

function failed(error) {
  document.body.dataset.state = 'error';
  id('fatal').hidden = false;
  id('hud').hidden = true;
  id('reason').textContent =
    `${error?.message || error}. The world needs a working WebGL or Canvas 2D drawing surface.`;
  id('retry').onclick = () => location.reload();
}
function enter() {
  const root = id('world'),
    gpu = id('gpu'),
    cpu = id('cpu'),
    camera = new PerspectiveCamera(),
    clock = new FixedClock();
  const query = new URLSearchParams(location.search),
    inspect = query.has('inspect'),
    followOn = !query.has('fp'); // third-person character view by default; ?fp = original first-person
  const renderOptions = { visibility: query.get('visibility') !== 'off' };
  const policy = new FramePolicy();
  let coldFirstDrawMs = null,
    firstMotionMs = null,
    movementStarted = null;
  const sound = contactSound();
  let stableCamera = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const reducedMedia = matchMedia('(prefers-reduced-motion: reduce)');
  const batches = buildLevel();
  // The messenger avatar inflates async (gzip + base64 in the document);
  // its batch joins the renderer as soon as the rig is built.
  let avatar = null;
  initAvatar()
    .then((a) => {
      avatar = a;
      batches.push(a.batch);
      if (pen?.name === 'Canvas ink') portable({ message: 'avatar join' });
      else pen?.addBatch?.(a.batch);
      redraw();
    })
    .catch((error) => console.warn('avatar unavailable:', error));
  let view = createView(resolveView(query.get('view')), followOn),
    last = { walk: createView('gate', false), survey: createView('survey') };
  last[view.mode] = view;
  const footing = newFooting();
  view.footing = footing;
  function userGesture(e) {
    if (e.isTrusted && !document.hidden) {
      sound.resume();
      sound.unlock();
    }
  }
  root.addEventListener('pointerdown', userGesture, { capture: true });
  document.addEventListener(
    'keydown',
    (e) => {
      if (!hud.isPaused()) userGesture(e);
    },
    { capture: true },
  );
  id('touchControls').addEventListener('pointerdown', userGesture, {
    capture: true,
  });
  let pen,
    glReason = '',
    prev = null,
    raf = 0,
    dirty = true,
    frames = 0,
    sensitivity = 1,
    stopped = false;
  let width = 0,
    height = 0,
    dpr = 0,
    intervals = [];
  // Only reduce render resolution after sustained slow active frames. Projection,
  // physics and the DOM HUD never change scale; the applied value eases toward
  // the policy target so steps never pop, and rest eases back to a crisp sheet.
  let motionScale = 1,
    drawScale = 1,
    prevEase = 0;
  let lookInk = false,
    lookTail = 0,
    lastInk = null;
  const usable = () => !stopped && !document.hidden && !hud.isPaused();
  function wake() {
    if (!raf && usable()) {
      if (prev === null && active()) prev = performance.now();
      raf = requestAnimationFrame(frame);
    }
  }
  function redraw() {
    dirty = true;
    wake();
  }
  function pause(mute = true) {
    input.clear();
    if (view.body) clearJump(view.body);
    clearFooting(footing);
    if (mute) sound.pause();
    clearTimeout(lookTail);
    lookTail = 0;
    lookInk = false;
    lastInk = null;
    clock.reset();
    policy.resetWindow();
    movementStarted = null;
    prev = null;
    cancelAnimationFrame(raf);
    raf = 0;
  }
  function switchView(next) {
    view = next;
    view.footing = footing;
    last[next.mode] = next;
    pause(false);
    sound.resume();
    hud.update(view);
    redraw();
  }
  function mode(which) {
    if (which === view.mode) return;
    if (which === 'walk' && view.mode === 'follow' && last.walk === view) return;
    if (document.pointerLockElement === root) document.exitPointerLock?.();
    const next = last[which] || (which === 'follow' ? createView(view.id, true) : null);
    if (!next) return;
    switchView(next);
  }
  function reset() {
    if (view.mode === 'walk') hud.resetJourney();
    switchView(createView(view.id, followOn && view.mode === 'follow'));
  }
  function inkMotion() {
    // Only actual drag, pinch or wheel motion lowers the ink resolution. A
    // stationary finger costs nothing. Restore the sheet once, after release.
    lookInk = true;
    clearTimeout(lookTail);
    lookTail = setTimeout(() => {
      lookTail = 0;
      if (!active()) {
        lastInk = null;
        if (drawScale !== 1) redraw();
      }
    }, 125);
    redraw();
  }
  function zoom(delta) {
    if (view.mode === 'survey' || view.mode === 'follow') {
      magnify(view, delta);
      inkMotion();
    }
  }
  function seat() {
    if (view.mode === 'follow') return; // benches stay a first-person feature (milestone D)
    if (!useBench(view, stableCamera)) return;
    const punched = view.sitting;
    pause(false);
    if (punched) {
      sound.resume();
      sound.unlock();
      sound.play({ kind: 'punch' });
    }
    hud.update(view);
    redraw();
  }
  function command(key) {
    if (key === 'pause') hud.pause();
    else if (key === 'reset') reset();
    else if (key === 'seat') seat();
    else if (key === 'in' || key === 'out') zoom(key === 'in' ? 0.18 : -0.18);
    else mode(key === 'toggle' ? (view.mode === 'survey' ? (followOn ? 'follow' : 'walk') : 'survey') : key);
  }
  const input = gameInput({
    world: root,
    pad: id('pad'),
    nub: id('nub'),
    mode: () => view.mode,
    canMove: () => (view.mode === 'walk' || view.mode === 'follow') && !view.sitting,
    used: (kind) => hud.learn(kind),
    cleared: () => {
      if (view.body) clearJump(view.body);
    },
    usable,
    wake,
    command,
    zoom,
    turn(dx, dy, type) {
      const rate = pointerGain(view.mode, type, Math.min(width, height)) * sensitivity;
      orbit(view, rate * dx, rate * dy * (type === 'touch' ? 0.83 : 1));
      inkMotion();
    },
  });
  const hud = gameHud({
    pause,
    resume: () => {
      sound.resume();
      sound.unlock();
      redraw();
    },
    mode,
    reset,
    zoom,
    jump: input.requestJump,
    seat,
    sound: (value) => sound.enable(value),
    stable: (value) => {
      stableCamera = value;
      clearFooting(footing);
      redraw();
    },
    speed: (v) => {
      sensitivity = v;
    },
  });
  reducedMedia.addEventListener?.('change', (e) => {
    if (e.matches) {
      stableCamera = true;
      id('stableCamera').checked = true;
      clearFooting(footing);
      redraw();
    }
  });
  function portable(reason) {
    glReason = reason?.message || String(reason);
    pen = cpuInk(cpu, batches);
    drawScale = motionScale = 1;
    policy.resetWindow();
    cpu.hidden = false;
    gpu.hidden = true;
    if (width && height) pen.resize(width, height);
    hud.renderer(pen.name);
  }
  function lastResort(error) {
    stopped = true;
    pause();
    failed(error);
  }
  function guarded(fn) {
    try {
      fn();
    } catch (error) {
      if (pen?.name === 'Canvas ink') throw error;
      portable(error);
      fn();
    }
  }
  try {
    pen = glInk(gpu, batches);
    hud.renderer(pen.name);
  } catch (error) {
    portable(error);
  }
  function size() {
    const r = root.getBoundingClientRect(),
      w = Math.round(r.width),
      h = Math.round(r.height),
      scale = window.devicePixelRatio || 1;
    if (w < 1 || h < 1 || (w === width && h === height && dpr === scale)) return;
    width = w;
    height = h;
    dpr = scale;
    try {
      guarded(() => pen.resize(w, h, drawScale));
    } catch (error) {
      lastResort(error);
      return;
    }
    redraw();
  }
  const active = () =>
    input.active() ||
    settling(view) ||
    footingActive(footing) ||
    view.mode === 'follow' ||
    (view.mode === 'walk' && (!view.body.grounded || view.body.jumpBuffer > 0));
  function frame(time) {
    raf = 0;
    if (!usable()) {
      prev = null;
      return;
    }
    const dt = prev === null ? 0 : Math.max(0, (time - prev) / 1000);
    let changed = dirty;
    try {
      const moving = active() || lookInk;
      lookInk = false;
      if (moving && firstMotionMs === null && movementStarted === null) movementStarted = time;
      const renderDt = lastInk === null ? 0 : (time - lastInk) / 1000;
      lastInk = moving ? time : null;
      if (moving && renderDt > 0 && renderDt < 1) {
        motionScale = policy.observe(renderDt * 1000);
      }
      const target = moving ? motionScale : 1;
      if (target !== drawScale && width > 0 && height > 0) {
        // Ease instead of stepping: ~300 ms at 60 Hz, dt clamped so a stall
        // settles within a frame or two, exact snap so rest lands full-res.
        const gap = target - drawScale,
          easeDt = Math.min(0.15, Math.max(0, (time - prevEase) / 1000));
        drawScale =
          Math.abs(gap) < 0.005
            ? target
            : drawScale + gap * (1 - Math.exp(-easeDt / 0.08));
        guarded(() => pen.resize(width, height, drawScale));
        changed = true;
      }
      prevEase = time;
      clock.advance(dt, (step) => {
        const look = input.look();
        if (look.x || look.y) {
          orbit(
            view,
            look.x * 1.62 * step * sensitivity,
            (view.mode === 'walk' ? -1 : 1) * look.y * 1.28 * step * sensitivity,
          );
          changed = true;
        }
        if (settling(view)) {
          settle(view, step);
          changed = true;
        }
        if (
          (view.mode === 'walk' || view.mode === 'follow') &&
          !view.sitting &&
          !view.sitBlend &&
          (input.active() ||
            !view.body.grounded ||
            view.body.jumpBuffer > 0 ||
            footingActive(footing))
        ) {
          const contact = stepWalk(view.body, input.movement(step), step);
          stepFooting(footing, contact, view.body, step, stableCamera);
          changed = true;
        }
        input.consumeJump();
      });
      sound.flush(drainFooting(footing));
      // Follow draws every frame: the standing avatar's idle breath and the
      // weight smoothing must keep ticking even when the body is still.
      if ((changed || view.mode === 'follow') && width > 0 && height > 0) {
        if (avatar && view.mode === 'follow') {
          avatar.tick(dt, view.body);
          pen.updateBatch?.('Avatar', avatar.matrix, avatar.sphere);
        }
        placeCamera(camera, view, width, height);
        // Portal culling is a first-person stair-corridor optimization; the
        // third-person follow camera sits outside it (and 'Avatar' has no
        // portal grants), so keep it walk-only.
        renderOptions.visibility =
          view.mode === 'walk' && query.get('visibility') !== 'off';
        const drawStarted = performance.now();
        guarded(() => pen.draw(camera, renderOptions));
        if (coldFirstDrawMs === null) coldFirstDrawMs = performance.now() - drawStarted;
        if (movementStarted !== null && firstMotionMs === null)
          firstMotionMs = performance.now() - movementStarted;
        hud.update(view);
        dirty = false;
        frames++;
        document.body.dataset.state = 'ready';
        if (inspect && prev !== null) {
          intervals.push(dt * 1000);
          if (intervals.length > 180) intervals.shift();
        }
      }
    } catch (error) {
      lastResort(error);
      return;
    }
    if (active()) {
      prev = time;
      wake();
    } else {
      prev = null;
      clock.reset();
      if (!lookTail && drawScale !== 1) redraw(); // jump/sit can finish inside this frame
    }
  }
  gpu.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    if (stopped || pen.name === 'Canvas ink') return;
    try {
      portable(new Error('WebGL context lost'));
      dirty = true;
      if (hud.isPaused() && width) pen.draw(camera, renderOptions);
      else wake();
    } catch (error) {
      lastResort(error);
    }
  });
  document.addEventListener('visibilitychange', () => (document.hidden ? pause() : redraw()));
  window.addEventListener('blur', pause);
  window.addEventListener('pagehide', pause);
  window.addEventListener('focus', redraw);
  window.addEventListener('resize', size);
  if (window.ResizeObserver) new ResizeObserver(size).observe(root);
  if (inspect)
    window.coliseInspection = () => ({
      view: view.id,
      mode: view.mode,
      location: hud.location(),
      seated: !!view.sitting,
      seatBlend: view.sitBlend || 0,
      body: view.body ? { ...view.body } : null,
      avatar: avatar
        ? { weights: avatar.weights(), speed: avatar.speed, air: avatar.air, debug: avatar.debug() }
        : null,
      azimuth: view.az,
      elevation: view.elev,
      zoom: view.zoom,
      camPitch: view.camPitch || 0,
      followDist: view.followDist || 4.15,
      bodyYaw: view.body ? view.body.yaw : null,
      camera: camera.position.toArray(),
      renderedFrames: frames,
      rawIntervals: [...intervals],
      renderer: pen.name,
      motionScale,
      drawScale,
      fallbackReason: glReason,
      audio: sound.stats(),
      stableCamera,
      feedback: { offset: footing.offset, bob: footing.bob, fov: footing.fov },
      coldFirstDrawMs,
      firstMotionMs,
      pacing: summarizeFrames(intervals),
      ready: document.body.dataset.state,
      ...pen.stats(),
    });
  if (inspect)
    window.coliseGeo = { canStand, feetAt, ringOffset, thetaAt, TIER, SITE, withinEllipse, aisleSouth, followAllowed };
  hud.comfort();
  hud.update(view);
  size();
}
try {
  enter();
} catch (error) {
  failed(error);
}
