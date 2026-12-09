import { useBench, settling, settle } from './seat.mjs';
import { PerspectiveCamera } from '../vendor/three.module.js';
import { resolveView } from './site.mjs';
import { buildLevel } from './architecture.mjs';
import { glInk } from './ink-gl.mjs';
import { cpuInk } from './ink-cpu.mjs';
import { FixedClock, stepWalk } from './walk.mjs';
import { createView, placeCamera, orbit, magnify } from './view.mjs';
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
    inspect = query.has('inspect');
  const batches = buildLevel();
  let view = createView(resolveView(query.get('view'))),
    last = { walk: createView('gate'), survey: createView('survey') };
  last[view.mode] = view;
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
  // physics and the DOM HUD never change scale. Restore the crisp sheet at rest.
  let motionScale = 1,
    drawScale = 1,
    observations = 0,
    elapsedWindow = 0;
  const usable = () => !stopped && !document.hidden && !hud.isPaused();
  function wake() {
    if (!raf && usable()) raf = requestAnimationFrame(frame);
  }
  function redraw() {
    dirty = true;
    wake();
  }
  function pause() {
    input.clear();
    clock.reset();
    prev = null;
    cancelAnimationFrame(raf);
    raf = 0;
  }
  function switchView(next) {
    view = next;
    last[next.mode] = next;
    pause();
    hud.update(view);
    redraw();
  }
  function mode(which) {
    if (which !== view.mode) switchView(last[which]);
  }
  function reset() {
    if (view.mode === 'walk') hud.resetJourney();
    switchView(createView(view.id));
  }
  function zoom(delta) {
    if (view.mode === 'survey') {
      magnify(view, delta);
      redraw();
    }
  }
  function seat() {
    if (!useBench(view, matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    input.clear();
    clock.reset();
    prev = null;
    hud.update(view);
    redraw();
  }
  function command(key) {
    if (key === 'pause') hud.pause();
    else if (key === 'reset') reset();
    else if (key === 'seat') seat();
    else if (key === 'in' || key === 'out') zoom(key === 'in' ? 0.18 : -0.18);
    else mode(key === 'toggle' ? (view.mode === 'walk' ? 'survey' : 'walk') : key);
  }
  const input = gameInput({
    world: root,
    pad: id('pad'),
    nub: id('nub'),
    mode: () => view.mode,
    usable,
    wake,
    command,
    zoom,
    turn(dx, dy) {
      const rate = (view.mode === 'walk' ? 0.0042 : 0.006) * sensitivity;
      orbit(view, rate * dx, rate * dy);
      redraw();
    },
  });
  const hud = gameHud({
    pause,
    resume: redraw,
    mode,
    reset,
    zoom,
    jump: input.requestJump,
    seat,
    speed: (v) => {
      sensitivity = v;
    },
  });
  function portable(reason) {
    glReason = reason?.message || String(reason);
    pen = cpuInk(cpu, batches);
    drawScale = motionScale = 1;
    elapsedWindow = observations = 0;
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
  const active = () => input.active() || settling(view) || (view.mode === 'walk' && !view.body.grounded);
  function frame(time) {
    raf = 0;
    if (!usable()) {
      prev = null;
      return;
    }
    const dt = prev === null ? 0 : Math.max(0, (time - prev) / 1000);
    let changed = dirty;
    try {
      const moving = active();
      if (moving && prev !== null && dt > 0 && dt < 1) {
        elapsedWindow += dt;
        observations++;
        if (observations === 8) {
          const average = elapsedWindow / observations;
          if (average > 0.067) motionScale = Math.max(0.56, motionScale * 0.76);
          else if (average < 0.02) motionScale = Math.min(1, motionScale + 0.06);
          observations = 0;
          elapsedWindow = 0;
        }
      }
      const scale = moving ? motionScale : 1;
      if (scale !== drawScale && width > 0 && height > 0) {
        drawScale = scale;
        guarded(() => pen.resize(width, height, drawScale));
        changed = true;
      }
      clock.advance(dt, (step) => {
        const look = input.look();
        if (look.x || look.y) {
          orbit(view, look.x * 1.62 * step, (view.mode === 'walk' ? -1 : 1) * look.y * 1.28 * step);
          changed = true;
        }
        if (settling(view)) {
          settle(view, step);
          changed = true;
        }
        if (
          view.mode === 'walk' &&
          !view.sitting &&
          !view.sitBlend &&
          (input.active() || !view.body.grounded)
        ) {
          stepWalk(view.body, input.movement(), step);
          changed = true;
        }
        input.consumeJump();
      });
      if (changed && width > 0 && height > 0) {
        placeCamera(camera, view, width, height);
        guarded(() => pen.draw(camera));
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
      if (drawScale !== 1) redraw(); // jump/sit can finish inside this frame
    }
  }
  gpu.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    if (stopped || pen.name === 'Canvas ink') return;
    try {
      portable(new Error('WebGL context lost'));
      dirty = true;
      if (hud.isPaused() && width) pen.draw(camera);
      else wake();
    } catch (error) {
      lastResort(error);
    }
  });
  document.addEventListener('visibilitychange', () => (document.hidden ? pause() : redraw()));
  window.addEventListener('blur', pause);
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
      azimuth: view.az,
      elevation: view.elev,
      zoom: view.zoom,
      camera: camera.position.toArray(),
      renderedFrames: frames,
      rawIntervals: [...intervals],
      renderer: pen.name,
      motionScale,
      drawScale,
      fallbackReason: glReason,
      ready: document.body.dataset.state,
      ...pen.stats(),
    });
  hud.update(view);
  size();
}
try {
  enter();
} catch (error) {
  failed(error);
}
