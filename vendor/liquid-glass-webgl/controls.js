// Switch and RangeSlider of github.com/bilalgursen/liquid-glass (MIT, see LICENSE), without React
// or UI SDK. The glass is the library's own: runtime.js draws it, and the step/draw functions below
// are Switch.tsx and RangeSlider.tsx's, line for line. What changed: the page's own <input>/<button>
// keeps behaviour (role, keyboard, form value), so a click toggles and the range input drags; the
// track takes the page's colours instead of the kit's blue (the `color` prop the kit offers).
import { drawTrack, scaleOptics } from './draw.js?v=webgl10-20261224';
import { PRESS, pressedLens, saturate, sliderOptics, stepSpring } from './physics.js?v=webgl10-20261224';

let runtimePromise = null;
const runtime = () => (runtimePromise ??= import('./runtime.js?v=webgl10-20261224').then(({ getGlassRuntime }) => getGlassRuntime()));

/** Registers a canvas with the shared renderer; the spec is read fresh every frame. */
function glassCanvas(canvas, spec) {
  let handle = null, disposed = false;
  const ready = runtime().then((r) => r.createView(canvas, spec)).then((view) => {
    if (disposed) view.dispose(); else handle = view;
    return view;
  });
  return {
    ready,
    invalidate: () => handle?.invalidate(),
    stats: () => handle?.stats() ?? { renders: 0, ms: 0 },
    dispose: () => { disposed = true; handle?.dispose(); handle = null; },
  };
}

// ---- Switch (Switch.tsx) ----------------------------------------------------------------------
const S_TRACK = { w: 137, h: 60 };
const S_KNOB = { w: 81, h: 51 };
const S_PAD = (S_TRACK.h - S_KNOB.h) / 2;
const S_MARGIN = { x: 60, top: 50, bottom: 130 };

/**
 * `canvas` is placed by this function around a track `trackWidth` px wide, centred on its parent.
 * `colors()` gives { track, accent } as hex/rgb strings. Returns { setChecked, press, invalidate, ready, dispose }.
 */
export function mountGlassSwitch(canvas, { checked = false, trackWidth = 40, colors, lensScale = 1.55, refraction = 26, knobBounce = 0.3 } = {}) {
  const unit = trackWidth / S_TRACK.w;
  const w = S_TRACK.w * unit, h = S_TRACK.h * unit;
  const travel = S_TRACK.w - S_KNOB.w - S_PAD * 2;
  let on = checked;
  const sim = { pos: { x: on ? 1 : 0, v: 0 }, press: { x: 0, v: 0 }, pressed: false };
  const width = (S_TRACK.w + S_MARGIN.x * 2) * unit, height = (S_TRACK.h + S_MARGIN.top + S_MARGIN.bottom) * unit;
  Object.assign(canvas.style, {
    position: 'absolute', left: '50%', top: '50%', width: `${width}px`, height: `${height}px`, aspectRatio: 'auto',
    translate: `${-width / 2}px ${-(S_MARGIN.top + S_TRACK.h / 2) * unit}px`, pointerEvents: 'none', maxWidth: 'none',
  });
  const view = glassCanvas(canvas, () => ({
    width, height, unit, cursorLight: true,
    step(dt, reduced) {
      const target = on ? 1 : 0;
      if (reduced) { sim.pos = { x: target, v: 0 }; sim.press = { x: sim.pressed ? 1 : 0, v: 0 }; return false; }
      // The knob swells into the clear lens while it crosses the track, then settles.
      const travelling = Math.abs(sim.pos.x - target) > 0.08;
      const a = stepSpring(sim.pos, target, 15, 1 - knobBounce, dt);
      const b = stepSpring(sim.press, sim.pressed || travelling ? 1 : 0, PRESS.omega, PRESS.zeta, dt);
      return a || b;
    },
    draw(bg, _fg, tokens) {
      const c = colors?.() ?? {};
      drawTrack(bg, {
        x: S_MARGIN.x * unit, y: (S_MARGIN.top + S_TRACK.h / 2) * unit, length: w, height: h,
        fillEnd: (S_MARGIN.x + S_TRACK.w) * unit, track: c.track ?? tokens.track, accent: c.accent ?? tokens.accent, fillOpacity: saturate(sim.pos.x),
      });
      const k = (S_KNOB.h * lensScale) / 120;
      const o = { ...scaleOptics(sliderOptics, k), refraction, cornerRadius: 999 };
      const lens = pressedLens(sim.press.x, S_KNOB, { w: S_KNOB.w * lensScale, h: S_KNOB.h * lensScale }, 1, o);
      return { ...lens, x: S_MARGIN.x + S_PAD + S_KNOB.w / 2 + sim.pos.x * travel, y: S_MARGIN.top + S_TRACK.h / 2, stretchX: 1, stretchY: 1, shiftX: 0, frostCenter: '#ffffff', frostEdge: '#e9ebef' };
    },
  }));
  return {
    ready: view.ready,
    setChecked(next, { animate = true } = {}) {
      on = !!next;
      if (!animate) { sim.pos = { x: on ? 1 : 0, v: 0 }; sim.press = { x: 0, v: 0 }; }
      view.invalidate();
    },
    press(down) { sim.pressed = !!down; view.invalidate(); },
    settled: () => sim.pos.x === (on ? 1 : 0) && sim.press.x === 0 && sim.pos.v === 0 && sim.press.v === 0,
    state: () => ({ pos: sim.pos.x, press: sim.press.x }),
    invalidate: view.invalidate,
    stats: view.stats,
    dispose: view.dispose,
  };
}

// ---- RangeSlider (RangeSlider.tsx) --------------------------------------------------------------
const R_TRACK = 32;
// Fromm: the drawn line is 6 px at the page's 12 px track height (user choice, 2026-12-11); R_TRACK still sets the scale.
const R_LINE = 16;
// Fromm: Apple's slider at the page's scale (user choice, 2026-12-11; 1 unit = 0.375 px): a 38x24 px knob
// at rest that grows 1.5x into a 57x36 px clear lens while held. The lens's bend, corner and rim scale with
// its height against the library's 120 so it does not over-bend the line at its edges.
const R_REST = { w: 101.3, h: 64 };
const R_LENS = { w: 152, h: 96 };
const R_PRESS_SCALE = R_LENS.h / 120;
const R_MARGIN = { x: 80, top: 80, bottom: 220 };

/**
 * `canvas` is placed around `area` (the element the track spans). Returns
 * { setFraction, press, invalidate, ready, dispose }. The page's range input keeps the drag.
 */
export function mountGlassRange(canvas, area, { fraction = 0, trackHeight = 12, colors, restFrost = 1, refraction = 37, dispersion = 0.12, rimIntensity = 0.55, magnification = 0, motionStretch = 3, motionSmoothing = 30, pressSpeed = PRESS.omega, pressBounce = 1 - PRESS.zeta } = {}) {
  const unit = trackHeight / R_TRACK;
  let areaW = area.offsetWidth, target = saturate(fraction);
  const sim = { value: { x: target, v: 0 }, press: { x: 0, v: 0 }, stretch: 0, pressed: false };
  const optics = { ...sliderOptics, refraction: refraction * R_PRESS_SCALE, cornerRadius: sliderOptics.cornerRadius * R_PRESS_SCALE, bevelWidth: sliderOptics.bevelWidth * R_PRESS_SCALE, dispersion, rimIntensity, magnification };
  const place = () => {
    areaW = area.offsetWidth;
    Object.assign(canvas.style, {
      position: 'absolute', left: `${-R_MARGIN.x * unit}px`, top: `${area.offsetHeight / 2 - R_MARGIN.top * unit}px`,
      width: `${areaW + R_MARGIN.x * 2 * unit}px`, height: `${(R_MARGIN.top + R_MARGIN.bottom) * unit}px`, translate: 'none', pointerEvents: 'none', maxWidth: 'none',
    });
  };
  place();
  const length = () => Math.max(areaW / unit, 1);
  const glassCenter = () => {
    const lens = pressedLens(sim.press.x, R_REST, R_LENS, restFrost, optics);
    // Fromm: from the least value to the most the knob goes from one end to the other, where the page's own range
    // input has its thumb (settings-panel.css: as wide as this knob). The kit holds the knob at the end for the
    // first and last tenth of the values: pushed all the way it still read 4% (user report 2026-12-22).
    const inset = R_REST.w / 2;
    return { lens, x: inset + sim.value.x * (length() - 2 * inset) };
  };
  const view = glassCanvas(canvas, () => ({
    width: areaW + R_MARGIN.x * 2 * unit, height: (R_MARGIN.top + R_MARGIN.bottom) * unit, unit, cursorLight: true,
    step(dt, reduced) {
      const pressTarget = sim.pressed ? 1 : 0;
      if (reduced) { sim.value = { x: target, v: 0 }; sim.press = { x: pressTarget, v: 0 }; sim.stretch = 0; return false; }
      const moving = stepSpring(sim.value, target, Math.max(motionSmoothing, 0.01), 1, dt);
      // Velocity-driven squash & stretch
      const speed = sim.value.v * length();
      const stretch = Math.max(-0.04, Math.min(0.04, speed * 3e-5 * motionStretch));
      sim.stretch += (stretch - sim.stretch) * Math.min(1, dt * 18);
      const zeta = Math.min(1, Math.max(0.05, 1 - pressBounce));
      const pressing = stepSpring(sim.press, pressTarget, Math.max(pressSpeed, 0.01), zeta, dt);
      return moving || pressing || Math.abs(sim.stretch) > 1e-4;
    },
    draw(bg, _fg, tokens) {
      const c = colors?.() ?? {};
      drawTrack(bg, { x: R_MARGIN.x * unit, y: R_MARGIN.top * unit, length: areaW, height: R_LINE * unit, fillEnd: (R_MARGIN.x + sim.value.x * length()) * unit, track: c.track ?? tokens.track, accent: c.accent ?? tokens.accent });
      const { lens, x } = glassCenter();
      return { ...lens, x: R_MARGIN.x + x, y: R_MARGIN.top, stretchX: 1 + Math.abs(sim.stretch), stretchY: 1 - Math.abs(sim.stretch) * 0.45, shiftX: sim.stretch * -60, frostCenter: '#ffffff', frostEdge: '#e9ebef' };
    },
  }));
  return {
    ready: view.ready,
    setFraction(f) { target = saturate(f); view.invalidate(); },
    press(down) { sim.pressed = !!down; view.invalidate(); },
    resize() { place(); view.invalidate(); },
    settled: () => sim.value.x === target && sim.press.x === (sim.pressed ? 1 : 0) && Math.abs(sim.stretch) <= 1e-4,
    state: () => ({ value: sim.value.x, press: sim.press.x, stretch: sim.stretch }),
    invalidate: view.invalidate,
    stats: view.stats,
    dispose: view.dispose,
  };
}
