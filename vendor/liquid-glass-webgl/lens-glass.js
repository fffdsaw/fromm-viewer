// Fromm: the library's GlassLens optics (glass-lens.tsx, a clear lens at pc = 1) on any element:
// a thick rim that bends what lies under it inward, a gently magnified centre, an optional RGB
// fringe, the cursor light and a soft shadow. Not part of the upstream library (MIT notice in
// README.md applies to the engine it drives).
//
//  - `scope`: an element whose picture is taken once and reused while the lens moves over it (the
//    sidebar menu): moving the lens then costs no new page picture.
//  - `plain`: no page picture at all, only the surface colour under the glass (controls on the
//    header's own glass, where nothing would show through): the cheapest lens.
//  - A `scope` picture is of the scope alone (its rows), not of the page behind it.
//  - `press: false`: no light runs into the glass while it is held (on a small control it filled
//    the whole lens white).
//  - `tone`: the control carrying the lens gets data-webgl-under="dark" or "light" after how light
//    the page under the lens is, so its icon can stay legible over dark photos and videos. Its page
//    picture is kept in memory rather than on the graphics card, so that lightness is read in the
//    same frame as each new picture. While a canvas draws the lists (js/web-canvas-stage.js) the
//    picture stays on the card with that canvas, and a worker reads it (FrommCanvasTone).
// The page picture is otherwise retaken when the lens moves, the page scrolls or something under
// it changes (at most every 48ms for a change alone).
import { getGlassEngine, surfaceColorOf } from './engine.js?v=webgl14-20261230';
import { drawDom } from './dom-snapshot.js?v=webgl14-20261230';

const OPTION_UNITS = 80, OPTICS = (OPTION_UNITS * 1.35) / 120;
/** The look at the defaults; `optics` passed to mountLensGlass / update override these. */
export const LENS_OPTICS = Object.freeze({
  refract: 37, magnify: 0.12, dispersion: 0, bevel: 1, shadow: 0.06, frost: 0, saturation: 1, light: 1, sheen: 0, blurCenter: 0.35, blurEdge: 2.2,
});

/** The lens on a control of w x h (CSS pixels): the engine's shape, light and shadow, without where it is on the screen and
 * without a picture (also js/web-mirror-glass.js). `cx`, `cy`: its middle, from the corner of a canvas with room for the shadow. */
export function lensShape(o, w, h, corner, surface) {
  const pad = Math.round(h * 0.6 + 8), strength = Math.max(1e-4, o.light);
  return {
    width: w + 2 * pad, height: h + 2 * pad,
    unit: h / OPTION_UNITS, cx: pad + w / 2, cy: pad + h / 2, hx: w / 2, hy: h / 2, radius: corner === null ? 999 : corner, bodyX: 0,
    bevel: 62 * OPTICS * Math.max(0.05, o.bevel), shadow: o.shadow / strength, shadowSoftness: 34 * OPTICS, shadowOffset: 22 * OPTICS,
    strength, color: [1, 1, 1], surface, edgeClear: 0,
    // The rim's mirror of the surroundings greys a lens on a light page: off.
    tune: { reflection: 0, saturation: o.saturation, sheen: o.sheen },
    refraction: { refract: o.refract * OPTICS, magnify: o.magnify, dispersion: o.dispersion, blurCenter: o.blurCenter, blurEdge: o.blurEdge, frost: Math.max(0, Math.min(1, o.frost)) },
  };
}
/** 'dark' or 'light': how light the page's pixels (RGBA bytes; the glass colour where they are clear) are, with some
 * hysteresis so a photo of middling lightness does not flip the icon back and forth. */
export function sideOf(d, surface, was) {
  const under = 0.2126 * surface[0] + 0.7152 * surface[1] + 0.0722 * surface[2];
  let sum = 0, n = 0;
  for (let i = 0; i < d.length; i += 16) {
    const a = d[i + 3] / 255;
    sum += a * (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255 + (1 - a) * under; n++;
  }
  const light = n ? sum / n : under;
  return light < 0.42 ? 'dark' : light > 0.55 ? 'light' : was || 'light';
}

export function mountLensGlass(host, { optics = {}, scope = null, plain = false, press = true, tone = false, fill = null, skip: also = null } = {}) {
  const engine = getGlassEngine();
  if (!engine) return null;
  let o = { ...LENS_OPTICS, ...optics };
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.dataset.glassCanvas = '';
  Object.assign(canvas.style, { position: 'absolute', zIndex: '-1', maxWidth: 'none', pointerEvents: 'none', width: '0px', height: '0px' });
  host.prepend(canvas);
  const ctx = canvas.getContext('2d');
  // page: the picture under this lens (or the whole scope), in device pixels.
  const page = { canvas: document.createElement('canvas'), ctx: null, memory: false, key: '', stale: true, at: -1e9, timer: 0, box: null, placed: '' };
  let ready = false, last = '', movedAt = -1e9, w = 0, h = 0, corner = null, surface = [1, 1, 1];
  const skip = (el) => el === host || el === also || el === canvas || el.hasAttribute('data-glass-skip');
  const keyOf = (r) => `${Math.round(r.left * 2)}:${Math.round(r.top * 2)}:${Math.round(r.width * 2)}:${Math.round(r.height * 2)}`;
  const wake = () => { view.dirty = true; engine.wake(); };
  const stale = () => { page.stale = true; view.repaint = true; engine.wake(); };
  // How light the page under the lens is (its middle half).
  const middle = (x, y, cw, ch) => [x + (cw >> 2), y + (ch >> 2), Math.max(1, cw >> 1), Math.max(1, ch >> 1)];
  const toneOf = (d) => {
    const carrier = also || host, now = sideOf(d, surface, carrier.dataset.webglUnder);
    if (now !== carrier.dataset.webglUnder) carrier.dataset.webglUnder = now;
  };
  // Fromm: reading a picture back from the graphics card stalls, so a toned lens keeps its picture in memory
  // (willReadFrequently) and reads its lightness with every new picture, in the same frame: the icon turns as
  // the page under it does (user report 2026-12-21: read at most every 160ms, the arrow turned a beat late).
  // Should reads still cost more than 2ms on average (a browser that keeps the picture on the card anyway),
  // they fall back to at most every 160ms, and once more after the last new picture.
  const tones = { at: -1e9, timer: 0, args: null, cost: 0 };
  const readTone = () => {
    const start = performance.now();
    tones.at = start;
    try { toneOf(page.ctx.getImageData(...middle(...tones.args)).data); } catch { /* a picture that cannot be read: leave the icon as it is */ }
    const spent = performance.now() - start;
    tones.cost = tones.cost ? tones.cost * 0.8 + spent * 0.2 : spent;
  };
  // While a canvas draws the lists, the picture holds that canvas: reading it here would wait until the graphics card
  // has drawn the list, every frame. A worker reads a snapshot of it instead (js/web-canvas-stage.js), a frame or two
  // later; without a worker it is read once the page has stopped (180ms after the last new picture).
  const onCanvas = () => document.documentElement.classList.contains('canvas-stage');
  const toneSoon = (...args) => {
    tones.args = args;
    if (!page.memory) {
      clearTimeout(tones.timer); tones.timer = 0;
      if (window.FrommCanvasTone?.read(page.canvas, ...middle(...args), toneOf, tones)) return;
      tones.timer = setTimeout(() => { tones.timer = 0; readTone(); }, 180);
      return;
    }
    const wait = (tones.cost > 2 ? 160 : 0) - (performance.now() - tones.at);
    if (wait <= 0) { clearTimeout(tones.timer); tones.timer = 0; readTone(); return; }
    if (!tones.timer) tones.timer = setTimeout(() => { tones.timer = 0; readTone(); }, wait);
  };
  const css = (c) => `rgb(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)})`;
  const view = {
    canvas, ctx, dirty: true, visible: false, button: false, pull: false, grow: 1,
    // The lens follows its host: redraw while it moves (a transform transition included) and a moment after.
    step: () => {
      if (!view.visible) return false;
      const k = keyOf(host.getBoundingClientRect()), now = performance.now();
      if (k !== last) { last = k; movedAt = now; return true; }
      return now - movedAt < 120;
    },
    lens: (refresh) => {
      if (refresh || !w) {
        w = host.offsetWidth; h = host.offsetHeight;
        const px = parseFloat(getComputedStyle(host).borderTopLeftRadius) || 0;
        corner = px >= Math.min(w, h) / 2 - 0.5 ? null : px;
        const s = engine.resolveColor(fill || surfaceColorOf(host.parentElement));
        surface = [s[0], s[1], s[2]];
      }
      if (w < 2 || h < 2) return null;
      const r = host.getBoundingClientRect();
      const shape = lensShape(o, w, h, corner, surface), pad = shape.cx - w / 2;
      return {
        ...shape, left: -pad - host.clientLeft, top: -pad - host.clientTop,
        refraction: {
          ...shape.refraction,
          paint: (back) => {
            const target = back.canvas;
            back.save(); back.setTransform(1, 0, 0, 1, 0, 0); back.fillStyle = css(surface); back.fillRect(0, 0, target.width, target.height); back.restore();
            if (plain) return false;
            const at = back.getTransform();
            // A canvas keeps the kind of memory it first got: another one when the canvas stage came on or went.
            const memory = tone && !scope && !onCanvas();
            if (page.ctx && page.memory !== memory) { page.canvas = document.createElement('canvas'); page.ctx = null; page.key = ''; tones.cost = 0; }
            if (!page.ctx) { page.memory = memory; page.ctx = page.canvas.getContext('2d', memory ? { willReadFrequently: true } : undefined); }
            const box = (scope || host).getBoundingClientRect();
            const s = scope ? 0 : pad;
            const key = `${target.width}:${target.height}:${at.a}:${keyOf(box)}:${Math.round(scrollX)}:${Math.round(scrollY)}`;
            const now = performance.now();
            // A change alone (no move, no scroll) is retaken at most every 48ms.
            const soon = page.stale && key === page.key && now - page.at < 48;
            if (soon && !page.timer) page.timer = setTimeout(() => { page.timer = 0; stale(); }, 48 - (now - page.at));
            const again = !soon && (page.stale || key !== page.key);
            if (again) {
              page.stale = false; page.key = key; page.at = now; page.box = { left: box.left - s, top: box.top - s };
              const pw = Math.ceil((box.width + 2 * s) * at.a), ph = Math.ceil((box.height + 2 * s) * at.d);
              if (page.canvas.width !== pw || page.canvas.height !== ph) { page.canvas.width = pw; page.canvas.height = ph; }
              const pc = page.ctx;
              pc.setTransform(1, 0, 0, 1, 0, 0);
              pc.clearRect(0, 0, pw, ph);
              pc.setTransform(at.a, 0, 0, at.d, 0, 0);
              pc.translate(s, s);
              // Fromm: a scope's picture is the scope alone (its rows, not the page behind it).
              drawDom(pc, scope || document.body, {
                origin: { left: box.left, top: box.top },
                region: { left: box.left - s, top: box.top - s, right: box.right + s, bottom: box.bottom + s },
                skip, onStale: stale,
              });
              if (tone && !scope) toneSoon(Math.round(s * at.a), Math.round(s * at.d), Math.round(box.width * at.a), Math.round(box.height * at.d));
            }
            // Place the picture under the lens: the lens canvas's (0,0) is the host's corner less the pad.
            back.save();
            back.setTransform(1, 0, 0, 1, at.e, at.f);
            const dx = (page.box.left - r.left + pad) * at.a, dy = (page.box.top - r.top + pad) * at.d;
            back.drawImage(page.canvas, dx, dy);
            back.restore();
            const placed = `${Math.round(dx * 4)}:${Math.round(dy * 4)}`;
            const moved = placed !== page.placed;
            page.placed = placed;
            return again || moved;
          },
        },
        cursorLight: true, pointerLight: press,
        screenX: r.left + r.width / 2, screenY: r.top + r.height / 2, scale: 1,
      };
    },
    drawn: () => { if (ready) return; ready = true; host.dataset.glassReady = ''; },
    lost: () => { ready = false; delete host.dataset.glassReady; },
  };
  const io = new IntersectionObserver(([entry]) => { view.visible = entry.isIntersecting; wake(); });
  io.observe(host);
  const ro = new ResizeObserver(() => { w = 0; wake(); });
  ro.observe(host);
  // What lies under the lens changed (a row lit up, a count changed): retake the picture.
  // (The lens's own carrier moving or changing class is not such a change.)
  const carrier = also || host;
  const mo = scope ? new MutationObserver((records) => { if (records.some((r) => !carrier.contains(r.target) && !r.target.contains?.(carrier))) stale(); }) : null;
  mo?.observe(scope, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'aria-current', 'hidden'] });
  // A list scrolled inside the scope (the artist list) moves what the scope picture shows: retake it.
  const onScroll = (e) => {
    if (plain) return;
    if (scope && e.target instanceof Node && e.target !== document && scope.contains(e.target)) stale();
    else { view.repaint = true; engine.wake(); }
  };
  addEventListener('scroll', onScroll, { passive: true, capture: true });
  const onTheme = () => { w = 0; stale(); };
  addEventListener('fromm-theme-change', onTheme);
  // Fromm: a picture taken before a photo under the lens arrived shows its dark placeholder until the
  // next move or scroll; a photo (or video frame) that loads, or anything that ends a fade, under the
  // lens retakes it.
  const onLoad = (e) => {
    const el = e.target;
    if (plain || !(el instanceof Element) || carrier.contains(el) || (e.type === 'load' || e.type === 'loadeddata') && !(el instanceof HTMLImageElement || el instanceof HTMLVideoElement)) return;
    const a = el.getBoundingClientRect(), b = (scope || host).getBoundingClientRect(), m = scope ? 0 : h * 0.6 + 8;
    if (a.right > b.left - m && a.left < b.right + m && a.bottom > b.top - m && a.top < b.bottom + m) stale();
  };
  document.addEventListener('load', onLoad, true);
  document.addEventListener('loadeddata', onLoad, true);
  document.addEventListener('transitionend', onLoad, true);
  document.addEventListener('animationend', onLoad, true);
  // While a canvas draws the lists (js/web-canvas-stage.js) such a change shows only after its next redraw: it is told then.
  document.addEventListener('fromm-canvas-painted', onLoad, true);
  engine.add(view);
  return {
    view,
    update(next = {}) { o = { ...LENS_OPTICS, ...next }; w = 0; wake(); },
    refresh() { w = 0; stale(); wake(); },
    stop() {
      clearTimeout(page.timer); clearTimeout(tones.timer); engine.remove(view); io.disconnect(); ro.disconnect(); mo?.disconnect();
      removeEventListener('scroll', onScroll, { capture: true }); removeEventListener('fromm-theme-change', onTheme);
      document.removeEventListener('load', onLoad, true); document.removeEventListener('loadeddata', onLoad, true); document.removeEventListener('transitionend', onLoad, true); document.removeEventListener('animationend', onLoad, true); document.removeEventListener('fromm-canvas-painted', onLoad, true);
      canvas.remove(); delete host.dataset.glassReady; delete (also || host).dataset.webglUnder;
    },
  };
}
