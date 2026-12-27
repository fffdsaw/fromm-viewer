/* PC: the lists drawn through HTML-in-Canvas (Chrome 157+, <canvas content="drawable">).
 *
 * The list (#timeline: chat, media, photos, videos, voice, votes and the rest) moves into a box inside a
 * canvas that the browser paints itself (drawElementImage; clicks, selection and video controls stay where they
 * are drawn). Its old place keeps an empty box of the same size, so the page scrolls as before (scroll position,
 * older messages, jumps, the scroll-to-top button).
 *
 * The canvas lies on the page, up to two and a half windows tall, and shows that stretch of it: the browser moves it
 * with the page by itself, as it moves any page, without waiting for a script. Only when the window comes near its
 * end does it go to the next stretch and is redrawn (user report 2026-12-22: pinned to the window and redrawn for
 * every step, scrolling felt stiff). The Replay and channel video lists stay pinned: their toolbar sticks to the
 * window inside the list, so there every step needs a redraw anyway.
 *
 * The header's WebGL glass (vendor/liquid-glass-webgl, card glass values) takes its picture from that canvas instead
 * of redrawing the page in JavaScript, and follows Settings > 유리 효과 (the switch and the sliders);
 * web-card-glass.js steps aside meanwhile. The other glass (buttons, menus, panels) keeps drawing itself and reads
 * the list from the canvas. Pictures and videos in the list load with CORS, because the browser leaves cross-origin
 * pictures without it out of the canvas.
 *
 * Off, the page is as it was: phones and tablets, browsers without HTML-in-Canvas, where the WebGL glass is off (no
 * graphics card, `fromm.webglGlass.v1`), with the glass switched off in Settings, and on the player pages (LIVE,
 * Replay and channel video): those fit the window and do not scroll, their layout needs the list right under the
 * main column (index.html: .main:has(> .live-timeline > ...)), and a playing video would redraw the whole canvas
 * with every frame. Entering or leaving one moves the list out or in before the page is drawn (moveBefore: a
 * playing video, the focus and scrolled boxes inside keep their state).
 *
 * Any change inside the list redraws the whole canvas and the header glass, so endless animations in the list
 * (the loading shimmer on photos still loading, the list-end spinner, a playing voice message's wave) run only
 * while in the view: outside it they hold still and the canvas rests when nothing moves.
 *
 * Turn off: localStorage.setItem('fromm.canvasStage.v1','off') and reload; on again: removeItem and reload.
 * The drops (scroll-to-top, the chat's latest-message arrow) read how light the page under them is without waiting
 * for the graphics card (FrommCanvasTone, below): their arrow follows the page while it scrolls.
 *
 * Numbers while scrolling: FrommCanvasStage.report() in the console (frame gaps, each frame's time in code,
 * layout and paint, pixel reads back from the graphics card, the drops' reads (tone*), what the slow frames spent
 * their time on, and a log of each frame over 20ms: report().slow). Counted only once the canvas has been on.
 */
import { getGlassEngine, surfaceColorOf, clamp, lerp, rgbCss, DESIGN_HEIGHT } from '../vendor/liquid-glass-webgl/engine.js?v=webgl10-20261224';
// WebGL glass only on a graphics card (software WebGL takes 100ms+ a frame), or when `fromm.webglGlass.v1` says
// 'on' (tests) / 'off'.
import { webglGlassAllowed } from './web-webgl-glass-gate.js?v=webgl10-20261224';
import { sheenOf } from './web-webgl-glass.js?v=webgl10-20261224';

const probe = document.createElement('canvas');
probe.setAttribute('content', 'drawable');
const supported = probe.content === 'drawable' && 'drawElementImage' in CanvasRenderingContext2D.prototype;
const pc = matchMedia('(min-width:701px) and (hover:hover) and (pointer:fine)');
// web-canvas-observe.js runs before every other script and marks that the page's watchers can follow the list into
// the canvas; it leaves the mark out where the canvas cannot be on, or is switched off.
const enabled = () => window.FrommCanvasObserve === true && localStorage.getItem('fromm.canvasStage.v1') !== 'off';
const prefs = () => window.FrommGlassSettings?.value || null;
const opaque = matchMedia('(prefers-reduced-transparency: reduce)'), contrast = matchMedia('(forced-colors: active)');
const on = () => supported && enabled() && prefs()?.enabled !== false && pc.matches && !opaque.matches && !contrast.matches && webglGlassAllowed();

// The header's card glass values (vendor/liquid-glass-webgl/card-glass.js).
const OPTICS = {
  bendMode: 'radial', borderColor: '#000000', borderAlpha: 0, borderWidth: 0.95, outlineColor: '#000000', outlineAlpha: 0, outlineWidth: 0.1,
  frostMix: 1, frostEdge: 1, saturation: 1.5, refraction: 1, bendDepth: 0.7, bendCurve: 12, dispersion: 0, magnify: 0, light: 0, cursorLight: false, shadow: 0,
};
const DARK = { tintColor: '#282828', tint: 0.62, borderColor: '#ffffff', borderAlpha: 0.45, outlineColor: '#000000', outlineAlpha: 0.17 };
const TINT = 0.85, BLUR = 3;

/* Settings > 유리 효과 sliders on the header glass, mapped as for the panels (js/web-webgl-glass.js):
 * at the defaults the header is the card glass above; 굴절 and 두께 bend up to 1.5x (down to 0.3x / 0.15x), 흐림
 * adds frost, 채도 scales the 1.5x saturation, 색수차 adds a fringe, 유리 밝기 moves the tint by at most 0.15 (never past
 * 0.95: some glass stays), 광택 adds an even soft light from the upper left (nothing at the rim). */
function look() {
  const p = prefs(), d = window.FrommGlassSettings?.defaults || {};
  const base = { refraction: 1, bevel: 1, blur: BLUR, saturation: OPTICS.saturation, dispersion: 0, tint: 0, sheen: 0 };
  if (!p) return base;
  const scale = (v, def, max, low) => v <= def ? low + (1 - low) * v / def : 1 + 0.5 * (v - def) / (max - def);
  return {
    refraction: scale(p.refraction, d.refraction ?? 34, 80, 0.3),
    bevel: scale(p.thickness, d.thickness ?? 28, 60, 0.15),
    blur: BLUR + p.blur * 1.5,
    saturation: OPTICS.saturation * p.saturation / (d.saturation || 100),
    dispersion: 0.6 * p.chromatic / 100,
    tint: 0.15 * clamp((p.opacity - (d.opacity ?? 28)) / 32, -1, 1),
    sheen: sheenOf(p.specular),
  };
}

const stats = { active: false, paints: 0, partPaints: 0, drawMs: 0, pictures: 0, gaps: [], work: [], parts: { code: [], layout: [], paint: [] }, slow: [], scrolling: false, plain: 0, reads: [], long: [],
  tone: { reads: 0, results: 0, skipped: 0, waited: 0, issueMs: [], postMs: [], fetchMs: [], lagMs: [], lagFrames: [] } };
// Running counts for the stutter log (report().slow): what happened between one frame and the next.
const count = { paints: 0, drawMs: 0, header: 0, copies: 0, reads: 0, readMs: 0, hits: 0, hitMs: 0, loads: 0, tones: 0, toneMs: 0 };

const fileOf = (url) => String(url || '').split(/[?#]/)[0].split('/').pop();
// The counters for report(), put in place when the canvas first comes on (a page without it keeps the browser's own).
let counting = false;
function countCalls() {
  if (counting) return;
  counting = true;
  // Reading pixels back from the graphics card (getImageData) waits until it has drawn everything before: on
  // Windows, with the canvas on, a stutter (a drop's lightness, lens-glass.js). Timed for report().
  const readBack = CanvasRenderingContext2D.prototype.getImageData;
  CanvasRenderingContext2D.prototype.getImageData = function (...args) {
    const t0 = performance.now();
    try { return readBack.apply(this, args); } finally {
      const ms = performance.now() - t0;
      stats.reads.push(ms);
      count.reads++; count.readMs += ms;
      if (stats.reads.length > 4000) stats.reads.splice(0, stats.reads.length - 4000);
    }
  };
  // Hit tests (elementsFromPoint: what lies under the header and the sidebar, web-glass-light.js) and
  // copies of the canvas (the header glass, its rim, the drops), counted for the stutter log.
  const hitTest = Document.prototype.elementsFromPoint;
  Document.prototype.elementsFromPoint = function (...args) {
    const t0 = performance.now();
    try { return hitTest.apply(this, args); } finally { count.hits++; count.hitMs += performance.now() - t0; }
  };
  const drawPicture = CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage = function (src, ...rest) {
    if (stage && src === stage.canvas) count.copies++;
    return drawPicture.call(this, src, ...rest);
  };
  // Frames over 50ms and what they spent it on (the browser's long-animation-frame entries): drawing ('render'),
  // and each script as function@file and milliseconds. File names only.
  try {
    if (PerformanceObserver.supportedEntryTypes?.includes('long-animation-frame')) {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          stats.long.push({
            ms: Math.round(e.duration),
            render: e.renderStart ? Math.round(e.startTime + e.duration - e.renderStart) : 0,
            js: (e.scripts || []).map((x) => `${x.sourceFunctionName || fileOf(x.invoker) || '?'}@${fileOf(x.sourceURL)} ${Math.round(x.duration)}`).join(', '),
          });
          if (stats.long.length > 300) stats.long.shift();
        }
      }).observe({ type: 'long-animation-frame' });
    }
  } catch { /* not offered by this browser: report() leaves longest empty */ }
}

// The endless animations inside lists (index.html, css/conversation.css): the photo loading shimmer
// (.thumb until .media-ready), the list-end spinner, a video's loading ring, a playing voice message's wave and the
// LIVE dot.
const MOVING = '.thumb,.infinite-sentinel,.video-loading-ring,.chat-audio-waveform,.live-badge';
const style = document.createElement('style');
style.textContent = `
/* The canvas moves with the page; the box inside it shows the stretch of the page the canvas lies on. */
.canvas-stage-view{position:absolute;top:0;overflow-anchor:none;z-index:0;display:block;margin:0;padding:0;border:0}
.canvas-stage-view.pinned{position:fixed}
/* Clipped, not a scroller, and the list inside is moved by a margin: over a box that had been scrolled the browser
   asks the page which box the wheel should move, and the page would stand still until its code answers. Pinned, the
   box scrolls (a toolbar sticks inside it). */
.canvas-stage-scroll{display:flow-root;box-sizing:border-box;overflow:clip;overflow-anchor:none}
.canvas-stage-view.pinned .canvas-stage-scroll{overflow:hidden}
.canvas-stage-inner{display:block;box-sizing:content-box;margin:0;border:0}
.canvas-stage-place{display:block;overflow-anchor:none;pointer-events:none}
/* Endless animations in the list hold still outside the view (data-stage-seen: in the view, set below). */
.canvas-stage #timeline :is(${MOVING}):not([data-stage-seen]),
.canvas-stage #timeline :is(${MOVING}):not([data-stage-seen]) *,
.canvas-stage #timeline :is(${MOVING}):not([data-stage-seen])::before,
.canvas-stage #timeline :is(${MOVING}):not([data-stage-seen])::after{animation-play-state:paused}
`;
document.head.append(style);

/** The header's glass, drawn by the glass engine from the stage canvas (no page redraw in JS). */
function mountHeaderGlass(host, source) {
  const engine = getGlassEngine();
  if (!engine) return null;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.dataset.glassCanvas = '';
  Object.assign(canvas.style, { position: 'absolute', zIndex: '-1', maxWidth: 'none', pointerEvents: 'none', width: '0px', height: '0px' });
  host.prepend(canvas);
  // The same marks as the card glass (card-glass.js), so the site's CSS treats this one alike.
  host.dataset.glassHost = '';
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0, corner = 24, surface = [1, 1, 1], color = [1, 1, 1], border = null, borderAlpha = 1, outline = null, darkGlass = false, lastFill = '', retaken = false;
  const padX = 8, padTop = 10, padBottom = 10;
  // Copies the stage canvas under page rectangle (left, top, width, height) to ctx at (dx, dy) in CSS pixels.
  const copy = (target, left, top, width, height, dx, dy) => {
    const box = source.getBoundingClientRect();
    if (!box.width || !box.height) return;
    // Moved to its next stretch and not redrawn yet: its picture is still of the one before.
    const d = new DOMRect(box.x, box.y + (source.pictureOff || 0), box.width, box.height);
    const kx = source.width / d.width, ky = source.height / d.height;
    const x0 = Math.max(left, d.left), y0 = Math.max(top, d.top), x1 = Math.min(left + width, d.right), y1 = Math.min(top + height, d.bottom);
    if (x1 <= x0 || y1 <= y0) return;
    target.drawImage(source, (x0 - d.left) * kx, (y0 - d.top) * ky, (x1 - x0) * kx, (y1 - y0) * ky, dx + x0 - left, dy + y0 - top, x1 - x0, y1 - y0);
  };
  const view = {
    canvas, ctx, dirty: true, visible: true, button: false, pull: false, grow: 1,
    step: () => false,
    lens: (refresh) => {
      if (refresh) {
        w = host.offsetWidth; h = host.offsetHeight;
        const px = parseFloat(getComputedStyle(host).borderTopLeftRadius) || 0;
        corner = px >= Math.min(w, h) / 2 - 0.5 ? null : px;
        const s = engine.resolveColor(surfaceColorOf(host.parentElement));
        surface = [s[0], s[1], s[2]];
        const lum = 0.2126 * surface[0] + 0.7152 * surface[1] + 0.0722 * surface[2];
        const custom = getComputedStyle(host).getPropertyValue('--glass-tint').trim() || (lum > 0.5 ? '' : DARK.tintColor);
        const t = custom ? engine.resolveColor(custom) : null;
        const tc = t ? [t[0], t[1], t[2]] : lum > 0.5 ? [1, 1, 1] : [0, 0, 0];
        darkGlass = 0.2126 * tc[0] + 0.7152 * tc[1] + 0.0722 * tc[2] <= 0.5;
        const tone = darkGlass ? 'dark' : 'light';
        if (host.dataset.glassTone !== tone) host.dataset.glassTone = tone;
        color = tc;
        const line = darkGlass ? { ...OPTICS, ...DARK } : OPTICS;
        const bc = line.borderColor && (line.borderAlpha ?? 0) > 0 ? engine.resolveColor(line.borderColor) : null;
        border = bc ? [bc[0], bc[1], bc[2]] : null;
        borderAlpha = bc ? clamp((line.borderAlpha ?? 0) * bc[3]) : 1;
        const oc = (line.outlineAlpha ?? 0) > 0 ? engine.resolveColor(line.outlineColor || '#000000') : null;
        outline = oc ? { color: [oc[0], oc[1], oc[2]], alpha: clamp((line.outlineAlpha ?? 0) * oc[3]) } : null;
      }
      if (w < 2 || h < 2) return null;
      const rect = host.getBoundingClientRect();
      const unit = h / DESIGN_HEIGHT;
      const bevel = lerp(DESIGN_HEIGHT * 0.42, 62, 0);
      const radius = corner === null ? 999 : corner;
      const L = look();
      const o = { ...OPTICS, refraction: L.refraction, bevel: L.bevel, saturation: L.saturation, dispersion: L.dispersion };
      // The library's rim light, mirror and inner shade stay off.
      const strength = 1e-4;
      return {
        left: -padX - host.clientLeft, top: -padTop - host.clientTop, width: w + 2 * padX, height: h + padTop + padBottom,
        unit, cx: padX + w / 2, cy: padTop + h / 2, hx: w / 2, hy: h / 2, radius, bodyX: 0,
        bevel: (corner === null ? bevel : Math.min(bevel, (radius / unit) * 1.2)) * Math.max(0.05, o.bevel ?? 1),
        band: corner === null ? undefined : bevel * 0.35 * Math.max(0.05, o.bendDepth ?? 1),
        shadow: (0.12 * 0.55 * Math.max(0, o.shadow ?? 1)) / strength,
        shadowSoftness: 34 * 0.6 * Math.max(0.05, o.shadowSoftness ?? 1),
        shadowOffset: 22 * 0.5 * Math.max(0, o.shadowOffset ?? 1),
        shadowFlush: o.shadowFlush, strength,
        tune: { rim: o.rim, rimWidth: o.rimWidth, fresnel: o.fresnel, inner: o.inner, reflection: o.reflection, caustic: o.caustic, mirror: o.mirror, bendCurve: o.bendCurve, bendDepth: o.bendDepth, saturation: o.saturation, frostEdge: o.frostEdge, sheen: L.sheen },
        color, border: border || undefined, borderAlpha, borderWidth: o.borderWidth,
        outline: outline ? { ...outline, width: Math.max(0, o.outlineWidth ?? 1) } : undefined,
        surface, edgeClear: 0.2, cursorLight: false, pointerLight: true,
        refraction: {
          paint: (back) => {
            const t0 = performance.now();
            back.translate(padX, padTop);
            const fill = rgbCss(surface);
            lastFill = fill;
            back.fillStyle = fill;
            back.fillRect(-padX, -padTop, w + 2 * padX, h + padTop + padBottom);
            const r = host.getBoundingClientRect();
            copy(back, r.left - padX, r.top - padTop, w + 2 * padX, h + padTop + padBottom, -padX, -padTop);
            retaken = true;
            stats.pictures++; stats.pictureMs = (stats.pictureMs || 0) + performance.now() - t0; count.header++;
            return true;
          },
          refract: 44 * Math.max(0, o.refraction), magnify: 0, dispersion: o.dispersion,
          blurCenter: 0.35, blurEdge: 2.2,
          frost: clamp((darkGlass ? DARK.tint : TINT) + L.tint, 0, 0.95), blur: L.blur, blurMix: o.frostMix,
          radial: 0.065 * Math.max(0, o.refraction),
        },
        screenX: rect.left + rect.width / 2, screenY: rect.top + rect.height / 2, scale: 1,
      };
    },
    // After each new picture (a scroll, a photo that came up, a slider, the theme) the round buttons on the bar, which
    // show it under them, take a new one of it (lens-glass.js): drawn before the bar in the same frame, or not told of
    // the change, they would keep the old one until the next scroll.
    drawn: () => {
      if (host.dataset.glassReady === undefined) host.dataset.glassReady = '';
      if (retaken) { retaken = false; canvas.dispatchEvent(new Event('fromm-canvas-painted')); }
    },
    lost: () => { delete host.dataset.glassReady; },
  };
  const ro = new ResizeObserver(() => { view.dirty = true; engine.wake(); });
  ro.observe(host);
  const onTheme = () => { view.dirty = true; engine.wake(); };
  addEventListener('fromm-theme-change', onTheme);
  // A slider moves the glass while it is held.
  const unlook = window.FrommGlassSettings?.subscribe?.(() => { view.dirty = true; view.repaint = true; engine.wake(); });
  engine.add(view);
  return {
    view,
    redraw() { view.repaint = true; engine.wake(); },
    stop() { engine.remove(view); ro.disconnect(); removeEventListener('fromm-theme-change', onTheme); unlook?.(); canvas.remove(); delete host.dataset.glassReady; delete host.dataset.glassHost; delete host.dataset.glassTone; },
  };
}

// How tall the canvas is and when it moves on, in windows: room behind (where the page came from) and ahead of the
// window, and how little may be left ahead. A wheel turned fast goes about 60px a frame.
const REACH = 1.5, BEHIND = 0.35, NEAR = 0.62, HOLD = 200;
// Drawn beside the window when something in the list changed, in windows: ahead (more than the page goes on one stretch) and
// behind; the whole canvas SETTLE ms after the last such drawing.
const AHEAD = 0.45, BACK = 0.1, SETTLE = 400;
// At most this many pixels (a 4K window twice over); at least half a window of room.
const PIXELS = 24e6;

let stage = null;

/* The page reads its height and moves its scroll right after drawing new messages (the jump to a message, the
 * latest message, older messages above): the empty box takes the list's new height first, before the
 * ResizeObserver would. After a jump into view inside the list the canvas is there at once. */
const heightOf = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollHeight');
const topOf = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop');
const docHeight = () => heightOf.get.call(document.documentElement);
const pageBox = (el) => el === document.documentElement || el === document.body;
const pageTo = window.scrollTo.bind(window);
const yOf = Object.getOwnPropertyDescriptor(window, 'scrollY');
const pageY = () => yOf.get.call(window);
const fresh = () => { if (stage) stage.fit(); };
// After an instant move the list is where the page is at once (code right after reads its boxes).
const after = () => { if (stage) { stage.follow(); window.FrommLongLists?.jumped(); } };
let moving = false;
function followMoves() {
  if (moving) return;
  moving = true;
  Object.defineProperty(Element.prototype, 'scrollHeight', { ...heightOf, get() { if (stage && pageBox(this)) fresh(); return heightOf.get.call(this); } });
  // The browser moves the pinned box by itself for a focused field or find in page, and the page follows in the next
  // frame: code that asks where the page is gets the new place at once.
  for (const name of ['scrollY', 'pageYOffset']) {
    const own = Object.getOwnPropertyDescriptor(window, name);
    Object.defineProperty(window, name, { ...own, get() { if (stage) stage.carry(); return own.get.call(window); } });
  }
  Object.defineProperty(Element.prototype, 'scrollTop', { ...topOf, get() { if (stage && pageBox(this)) stage.carry(); return topOf.get.call(this); }, set(v) { if (stage && pageBox(this)) { fresh(); topOf.set.call(this, v); after(); } else topOf.set.call(this, v); } });
  for (const name of ['scrollTo', 'scroll', 'scrollBy']) {
    const move = window[name];
    window[name] = function (...args) { fresh(); const out = move.apply(this, args); after(); return out; };
  }
  for (const name of ['scrollIntoView', 'scrollIntoViewIfNeeded']) {
    const into = Element.prototype[name];
    if (!into) continue;
    Element.prototype[name] = function (...args) {
      const s = stage;
      if (!s || !s.scroller.contains(this)) return into.apply(this, args);
      s.fit();
      const out = into.apply(this, args);
      s.carry();
      after();
      return out;
    };
  }
}

// A message posted from a frame's callback arrives once the frame's drawing on the main thread is done.
const drawn = new MessageChannel();
let drawnAt = 0, drawnFor = -1;
drawn.port1.onmessage = (e) => { drawnFor = e.data; drawnAt = performance.now(); if (stats.scrolling) requestAnimationFrame(lastCallback); };
// Each frame in three parts for the stutter log: from the frame's start until the page's frame callbacks are
// done ('code': input and scroll events, then the callbacks: the glass engine drawing, animations, this log),
// then style and layout ('layout': until a ResizeObserver, which runs right after layout), then the drawing
// ('paint': the canvas redraw, the browser's painting and handing the frame to the graphics card, until the
// message above). The callbacks' end is a callback asked for after the frame before was laid out, again once it
// was drawn (the message: the glass asks for its drawing in the canvas's paint event), and again after this
// frame's scroll event (a listener kept last), so it runs after the page's own: the latest one counts. One asked
// for later still (a timer between frames, in a frame without a scroll event) counts as layout.
let frame = { t: -1, end: 0, laid: 0 };
const lastCallback = (now) => { if (frame.t === now) frame.end = performance.now(); };
const laidOut = new ResizeObserver(() => {
  frame.laid = performance.now();
  if (stats.scrolling) requestAnimationFrame(lastCallback);
});
const scrolled = () => {
  if (stats.scrolling) requestAnimationFrame(lastCallback);
  // Back to the end of the window's scroll listeners.
  removeEventListener('scroll', scrolled);
  addEventListener('scroll', scrolled, { passive: true });
};
addEventListener('scroll', scrolled, { passive: true });
const keep = (list, v) => { list.push(v); if (list.length > 2000) list.splice(0, list.length - 2000); };
function frames() {
  // Frame gaps while the page scrolls (until 300ms after the last scroll event). A gap over 20ms goes into the
  // stutter log with how long the frame before it kept the main thread ('drawing': from its start until its
  // drawing was done, and that in parts: 'code', 'layout', 'paint'), the time after that until this frame
  // ('between': other work, or waiting on the graphics card), and what happened in between (canvas redraws,
  // header pictures, canvas copies, pixel reads, hit tests, photos loaded).
  if (stats.scrolling) return;
  stats.scrolling = true;
  let last = 0, before = { ...count }, tickAt = performance.now();
  const tick = (now) => {
    const done = frame;
    frame = { t: now, end: 0, laid: 0 };
    // A ResizeObserver tells of a box it starts to watch after the next layout: this frame's.
    if (stage) { laidOut.unobserve(stage.place); laidOut.observe(stage.place); }
    if (last) {
      // No message yet from the last frame: its work ran into this one.
      const gap = now - last, busy = drawnFor === last ? Math.min(gap, drawnAt - last) : gap;
      keep(stats.gaps, gap);
      keep(stats.work, busy);
      // The parts add up to 'drawing' (a frame that ran over: the next one's start is the time it was due).
      const cut = (t) => Math.min(t, last + busy);
      const parts = done.t === last && done.end && done.laid >= done.end
        ? { code: cut(done.end) - last, layout: cut(done.laid) - cut(done.end), paint: last + busy - cut(done.laid) } : null;
      if (parts) for (const k in parts) keep(stats.parts[k], parts[k]);
      if (gap > 20) {
        const d = {};
        for (const k in count) d[k] = Math.round((count[k] - before[k]) * 10) / 10;
        const split = {};
        for (const k of ['code', 'layout', 'paint']) split[k] = parts ? Math.round(parts[k]) : null;
        stats.slow.push({ ms: Math.round(gap), drawing: Math.round(busy), between: Math.round(gap - busy), ...split, ...d });
        if (stats.slow.length > 300) stats.slow.shift();
      }
    }
    before = { ...count };
    last = now;
    drawn.port2.postMessage(now);
    // On while the page scrolled since the last frame (however slow the frames) or in the last 300ms.
    const at = performance.now();
    if (stage && (stage.scrolledAt >= tickAt || at - stage.scrolledAt < 300)) { tickAt = at; requestAnimationFrame(tick); } else stats.scrolling = false;
  };
  requestAnimationFrame(tick);
}

/* How light the page under a drop is (the scroll-to-top button, the chat's latest-message arrow: their arrow turns
 * white over a dark page; lens-glass.js) while the canvas is on, read without the page waiting for the graphics
 * card. The drop's picture holds the list's canvas, and getImageData waits until the card has drawn
 * it (Windows: up to ~30ms a read). Read only once the page stopped, the arrow kept its colour while the page
 * scrolled. Here the drop's middle is taken as a snapshot (createImageBitmap: the browser copies it on
 * the card, the page goes on) and handed to a worker, which reads its pixels (there the wait is the worker's alone)
 * and sends the bytes back: getImageData's bytes, a frame or two after the picture.
 * (A first version read through a WebGL2 buffer and a fence on the page itself: Chrome 158 then took the bytes
 * without waiting, Chrome 159 waited for the graphics process, up to ~400ms on a busy software runner.)
 * Without a worker or createImageBitmap, or once the worker fails, read() answers false and lens-glass.js reads once
 * the page stops, as before. Counted in report() (tone*) and in the stutter log (tones, toneMs). */
const TONE_WORKER = `
let canvas = null, ctx = null;
onmessage = (e) => {
  const { id, bitmap } = e.data;
  const w = bitmap.width, h = bitmap.height;
  if (!canvas || canvas.width < w || canvas.height < h) {
    canvas = new OffscreenCanvas(Math.max(w, canvas ? canvas.width : 1), Math.max(h, canvas ? canvas.height : 1));
    ctx = canvas.getContext('2d', { willReadFrequently: true });
  }
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const bytes = ctx.getImageData(0, 0, w, h).data;
  postMessage({ id, bytes }, [bytes.buffer]);
};`;
const TONE_IN_FLIGHT = 2;
const tone = { worker: null, failed: false, next: 1, flying: new Map(), busy: new Map(), queued: new Map(), shown: new Map(), frames: 0, ticking: 0 };
const toneTick = () => { tone.ticking = 0; tone.frames++; if (tone.flying.size) tone.ticking = requestAnimationFrame(toneTick); };
function toneOff() {
  tone.failed = true;
  tone.worker?.terminate(); tone.worker = null;
  tone.flying.clear(); tone.busy.clear(); tone.queued.clear();
}
function toneWorker() {
  if (tone.worker || tone.failed) return tone.worker;
  try {
    if (typeof Worker !== 'function' || typeof createImageBitmap !== 'function' || typeof OffscreenCanvas !== 'function') { tone.failed = true; return null; }
    const url = URL.createObjectURL(new Blob([TONE_WORKER], { type: 'text/javascript' }));
    const worker = new Worker(url);
    URL.revokeObjectURL(url);
    worker.onmessage = (e) => toneDone(e.data.id, e.data.bytes);
    worker.onerror = worker.onmessageerror = () => toneOff();
    tone.worker = worker;
  } catch { tone.failed = true; }
  return tone.worker;
}
function toneIssue(source, x, y, w, h, done, key) {
  const id = tone.next++, t0 = performance.now();
  tone.flying.set(id, { key, done, at: t0, frame: tone.frames });
  tone.busy.set(key, (tone.busy.get(key) || 0) + 1);
  if (!tone.ticking) tone.ticking = requestAnimationFrame(toneTick);
  stats.tone.reads++;
  // The snapshot is of the canvas as it is now; the copy itself happens on the card.
  createImageBitmap(source, x, y, w, h, { colorSpaceConversion: 'none' }).then((bitmap) => {
    const t1 = performance.now();
    if (!tone.worker || !tone.flying.has(id)) { bitmap.close(); return; }
    tone.worker.postMessage({ id, bitmap }, [bitmap]);
    const ms = performance.now() - t1;
    count.toneMs += ms; keep(stats.tone.postMs, ms);
  }, () => toneDone(id, null)); // a picture that cannot be read (cross-origin): the arrow stays as it is
  const ms = performance.now() - t0;
  count.tones++; count.toneMs += ms; keep(stats.tone.issueMs, ms);
}
// The worker answers in order; the newest of each drop is delivered, and a read that waited for its turn starts.
function toneDone(id, bytes) {
  const p = tone.flying.get(id);
  if (!p) return;
  tone.flying.delete(id);
  tone.busy.set(p.key, tone.busy.get(p.key) - 1);
  const t0 = performance.now();
  if (bytes && id > (tone.shown.get(p.key) || 0)) {
    tone.shown.set(p.key, id);
    stats.tone.results++; keep(stats.tone.lagMs, t0 - p.at); keep(stats.tone.lagFrames, tone.frames - p.frame);
    try { p.done(bytes); } catch { /* the drop's own code: its error stays its own */ }
    const ms = performance.now() - t0;
    count.toneMs += ms; keep(stats.tone.fetchMs, ms);
  } else if (bytes) stats.tone.skipped++;
  const waiting = tone.queued.get(p.key);
  if (waiting && tone.busy.get(p.key) < TONE_IN_FLIGHT) { tone.queued.delete(p.key); toneIssue(...waiting); }
}
window.FrommCanvasTone = {
  /** Reads the rectangle (x, y, w, h: canvas pixels) of `source` and calls done(bytes: RGBA as getImageData gives
   * them) a frame or two later; while two reads of the same `key` are under way, a newer one waits (the newest only).
   * False without a worker. */
  read(source, x, y, w, h, done, key) {
    if (!toneWorker()) return false;
    const sw = source.width, sh = source.height;
    if (!sw || !sh) return true;
    x = Math.min(Math.max(0, Math.round(x)), sw - 1); y = Math.min(Math.max(0, Math.round(y)), sh - 1);
    w = Math.max(1, Math.min(Math.round(w), sw - x)); h = Math.max(1, Math.min(Math.round(h), sh - y));
    if ((tone.busy.get(key) || 0) >= TONE_IN_FLIGHT) { tone.queued.set(key, [source, x, y, w, h, done, key]); stats.tone.waited++; return true; }
    try { toneIssue(source, x, y, w, h, done, key); return true; } catch { toneOff(); return false; }
  },
  get reader() { return tone.worker ? 'worker' : tone.failed ? 'off' : 'unused'; },
};

const LAZY = 'img[loading="lazy"]:not(.gallery-image)';
const PICTURES = 'img:not([crossorigin]),video:not([crossorigin])';
// Loads a video again and plays on if it was asked to (loading stops it).
const reload = (video) => { const playing = !video.paused; video.load(); if (playing) video.play().catch(() => {}); };
function cors(root) {
  // Pictures the page made before this module ran, or without the gallery's own attribute (chat photos,
  // emoticons, vote photos, replay covers): the canvas would leave them out without CORS.
  const list = root.matches?.(PICTURES) ? [root] : [];
  if (root.querySelectorAll) list.push(...root.querySelectorAll(PICTURES));
  for (const el of list) {
    // A picture made on the page (a stream through MediaSource, a decoded photo) is never left out, and loading it
    // again would end the stream (a card's hover preview stopped before it began).
    if (el.dataset.stagePlain !== undefined || /^(blob|data):/.test(el.getAttribute('src') || '') || el.srcObject) continue;
    el.dataset.stageCors = '';
    el.crossOrigin = 'anonymous';
    if (el instanceof HTMLVideoElement && el.getAttribute('src')) reload(el);
  }
}
function plain(e) {
  // A server that refuses CORS: load the picture as before (the canvas leaves it out; counted in report()).
  const el = e.target;
  if (!(el instanceof HTMLImageElement || el instanceof HTMLVideoElement) || el.dataset.stageCors === undefined || el.dataset.stagePlain !== undefined) return;
  el.dataset.stagePlain = '';
  el.removeAttribute('crossorigin');
  stats.plain++;
  if (el instanceof HTMLImageElement) { const src = el.getAttribute('src'); if (src) el.src = src; } else reload(el);
}

// LIVE, a Replay player and a channel video player fill the window: drawn by the page itself (see the top).
const player = (tl) => tl.classList.contains('live-timeline')
  && !!tl.querySelector(':scope > .live-shell:not(.replay-list-shell), :scope > .replay-player-page, :scope > .live-shell .channel-player');
// Moves the list without taking it out of the document (playing media, focus and scrolled boxes keep their state).
const put = (parent, node, before = null) => { if (parent.moveBefore) parent.moveBefore(node, before); else parent.insertBefore(node, before); };
const back = (y) => { if (Math.abs(pageY() - y) >= 0.5) pageTo({ left: scrollX, top: y, behavior: 'instant' }); };

function activate() {
  const tl = document.querySelector('#timeline'), header = document.querySelector('.viewer-header'), main = tl?.parentElement;
  if (!tl || !header || !main) return;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('content', 'drawable');
  canvas.className = 'canvas-stage-view';
  const scroller = document.createElement('div');
  scroller.className = 'canvas-stage-scroll';
  scroller.setAttribute('drawable', '');
  // The spacing lives on an inner box: the box drawn stays exactly the canvas size (it is drawn to fit).
  const inner = document.createElement('div');
  inner.className = 'canvas-stage-inner';
  scroller.append(inner);
  canvas.append(scroller);
  const place = document.createElement('div');
  place.className = 'canvas-stage-place';
  place.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  // The stretch of the page the canvas lies on: from `base`, `span` tall; `origin`: the page place its top is
  // measured from; `end`: how far it may reach (the page's end); `painted`: the base its picture was drawn for; `fresh`: the part of
  // it drawn last, where that was not all of it (from, to: CSS pixels from its top).
  const s = stage = { tl, header, main, canvas, scroller, place, ctx, card: null, scrolledAt: -1e9, paintedAt: -1e9, expect: 0, observers: [],
    base: 0, span: document.documentElement.clientHeight, origin: 0, end: 0, painted: 0, empty: true, y: 0, down: true, pin: false,
    fresh: null, rest: false };
  const root = document.documentElement;
  // Keeps the window on the canvas: moves it to the next stretch when little is left the way the page goes. The canvas
  // and what it shows move together, so the rows stay where they are on the page.
  const follow = () => {
    const y = pageY(), vh = root.clientHeight, last = Math.max(0, s.end - s.span);
    if (Math.abs(y - s.y) >= 1) s.down = y > s.y;
    s.y = y;
    const left = s.down ? s.base + s.span - (y + vh) : y - s.base, room = s.span - vh;
    const over = y < s.base - 1 || y + vh > s.base + s.span + 3 || s.base > last + 1;
    const done = s.down ? s.base >= last - 1 : s.base <= 0;
    let base = s.base;
    if (s.pin) base = y;
    else if (over || !done && left < Math.min(NEAR * vh, room * 0.6)) base = clamp(y - room * (s.down ? BEHIND : 1 - BEHIND), 0, last);
    // Whole pixels of the screen: the list stays sharp.
    base = Math.round(base * devicePixelRatio) / devicePixelRatio;
    if (s.pin) {
      if (Math.abs(scroller.scrollTop - base) >= 0.5 / devicePixelRatio) scroller.scrollTop = base;
      base = s.expect = scroller.scrollTop;
    } else s.expect = 0;
    if (base === s.base) return;
    s.base = base;
    if (!s.pin) { inner.style.marginTop = -base + 'px'; canvas.style.top = base - s.origin + 'px'; }
    canvas.pictureOff = s.painted - s.base;
  };
  // The list keeps the width it has in the main column, at the height its empty box has on the page.
  const fit = () => {
    if (stage !== s) return;
    const vw = root.clientWidth, vh = root.clientHeight;
    const ms = getComputedStyle(main), ts = getComputedStyle(tl), m = main.getBoundingClientRect();
    const left = Math.max(0, Math.round(m.left + parseFloat(ms.borderLeftWidth)));
    const width = Math.max(0, vw - left);
    // The list's width first: its height, measured next, depends on it.
    const pl = m.left + parseFloat(ms.borderLeftWidth) + parseFloat(ms.paddingLeft) - left;
    const column = main.clientWidth - parseFloat(ms.paddingLeft) - parseFloat(ms.paddingRight);
    canvas.style.width = scroller.style.width = width + 'px';
    Object.assign(inner.style, { paddingLeft: pl + 'px', paddingRight: Math.max(0, width - pl - column) + 'px' });
    // Below the list: its margin, and what the page puts right after it (the message being sent, web-conversation.js).
    const mt = parseFloat(ts.marginTop) || 0, th = tl.offsetHeight;
    const mb = inner.getBoundingClientRect().bottom - (parseFloat(inner.style.paddingBottom) || 0) - tl.getBoundingClientRect().bottom;
    Object.assign(place.style, { height: th + 'px', marginTop: mt + 'px', marginBottom: mb + 'px' });
    // The page's own height, without the canvas: its bottom may be what the page ends with (the list got shorter).
    let whole = docHeight();
    if (s.base + s.span > vh && whole <= s.base + s.span + 1) { canvas.style.height = '0px'; whole = docHeight(); }
    s.end = Math.max(vh, whole - 2);
    const pin = root.classList.contains('video-list-actions'), turned = pin !== s.pin;
    s.pin = pin;
    canvas.classList.toggle('pinned', pin);
    inner.style.marginTop = s.pin ? '0px' : -s.base + 'px';
    const room = s.pin ? 0 : clamp(PIXELS / (Math.max(1, width) * devicePixelRatio ** 2) - vh, vh * 0.5, vh * REACH);
    // Whole pixels of the screen, like `base`: on a scaled display (125%, 150%, 225%) half a pixel more made the canvas
    // one pixel taller or shorter at every new stretch, and each new size empties it (see the size watcher below).
    s.span = Math.floor(Math.min(vh + room, s.end) * devicePixelRatio) / devicePixelRatio;
    // A positioned canvas keeps its own size (it does not stretch between left/right, top/bottom).
    // The box too, before the size watcher below: it can go to its stretch at once.
    canvas.style.height = scroller.style.height = s.span + 'px';
    const at = canvas.getBoundingClientRect(), set = (k) => parseFloat(canvas.style[k]) || 0;
    s.origin = at.top + pageY() - set('top');
    canvas.style.left = left - (at.left - set('left')) + 'px';
    canvas.style.top = s.pin ? '0px' : s.base - s.origin + 'px';
    const top = place.getBoundingClientRect().top + pageY();
    Object.assign(inner.style, {
      paddingTop: Math.max(0, top - mt) + 'px',
      // The box ends where the page ends (a pixel over: the page's height is a rounded number), so a jump into view
      // by the browser stops there too.
      paddingBottom: Math.max(0, whole - (top + th + mb)) + 1 + 'px',
    });
    // The page's watchers reach past the box in another way in a pinned one (web-canvas-observe.js).
    if (turned) document.dispatchEvent(new Event('fromm-canvas-stage'));
  };
  s.fit = fit;
  s.follow = follow;
  // The pinned box moved by a jump into view: the page goes as far instead, at once (code right after reads scrollY).
  s.carry = () => {
    const by = scroller.scrollTop - s.expect;
    // (A box that is not shown reads 0: nothing moved.)
    if (Math.abs(by) < 1 || !scroller.clientHeight) return;
    s.expect = scroller.scrollTop;
    pageTo(scrollX, pageY() + by);
    follow();
  };
  countCalls();
  followMoves();
  // The empty box has the list's height before the list leaves, so the page keeps its height and place.
  const y = scrollY;
  place.style.height = tl.offsetHeight + 'px';
  main.insertBefore(place, tl);
  main.insertBefore(canvas, place);
  const sending = tl.nextElementSibling;
  put(inner, tl);
  if (sending?.id === 'conversationPending') put(inner, sending);
  root.classList.add('canvas-stage');
  window.FrommCardGlass?.sync();
  cors(tl);
  const size = new ResizeObserver(([entry]) => {
    const box = entry.devicePixelContentBoxSize?.[0];
    const cw = entry.contentRect.width, ch = entry.contentRect.height;
    scroller.style.width = cw + 'px'; scroller.style.height = ch + 'px';
    const w = box ? box.inlineSize : Math.round(cw * devicePixelRatio), h = box ? box.blockSize : Math.round(ch * devicePixelRatio);
    // Setting a size empties the canvas, the same size too. `empty`: drawn again at once, not HOLD ms later (user
    // report 2026-12-22: the conversation went blank for 0.2 seconds again and again while it was scrolled).
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; s.empty = true; canvas.requestPaint?.(); }
    follow();
  });
  size.observe(canvas, { box: 'device-pixel-content-box' });
  const refit = () => { fit(); follow(); };
  const boxes = new ResizeObserver(refit);
  for (const el of [tl, inner, header, main, document.body]) boxes.observe(el);
  addEventListener('resize', refit);
  // The last drawing was of a part and the window has left that: what comes into view may have changed since (a row's text is laid
  // out, a photo came up). Drawn at once.
  const outside = () => !!s.fresh && (s.y - s.base < s.fresh[0] - 1 || Math.min(s.y - s.base + innerHeight, s.span) > s.fresh[1] + 1);
  // Before every other scroll listener (the capture phase): they read the rows' boxes against scrollY, and with the
  // list a step behind the page's own reading anchor (web-view-state.js) would scroll the same distance once more.
  const onScroll = (e) => {
    if (e.target !== document) return;
    follow();
    // The canvas is not redrawn for a scroll: the header's glass takes the part of it that is under it now.
    s.card?.redraw();
    if (outside()) canvas.requestPaint?.();
    s.scrolledAt = performance.now(); frames();
  };
  addEventListener('scroll', onScroll, { passive: true, capture: true });
  // Something scrolled the pinned box itself (a jump into view, focus, find in page): the page follows.
  scroller.addEventListener('scroll', s.carry, { passive: true });
  // An endless animation runs only while in the window (the CSS above holds the rest still).
  const seen = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting) e.target.dataset.stageSeen = '';
      else delete e.target.dataset.stageSeen;
    }
  });
  // The browser loads lazy photos about 1250px before they come into the view, but inside a drawable canvas only once
  // they are in it (Chrome 158 and 159): chat photos came up late and moved the rows as the page scrolled. They are
  // asked for that far ahead here. (The gallery's photos load once in the view without the canvas too: index.html
  // .media-card .thumb, content-visibility.)
  const near = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { near.unobserve(e.target); e.target.loading = 'eager'; }
  }, { root: scroller, rootMargin: '1250px 0px' });
  const watch = (root) => {
    for (const [list, io] of [[MOVING, seen], [LAZY, near]]) {
      if (root.matches?.(list)) io.observe(root);
      if (root.querySelectorAll) for (const el of root.querySelectorAll(list)) io.observe(el);
    }
  };
  watch(tl);
  const pictures = new MutationObserver((records) => { if (player(tl)) return; for (const r of records) for (const n of r.addedNodes) if (n.nodeType === 1) { cors(n); watch(n); } });
  pictures.observe(tl, { childList: true, subtree: true });
  scroller.addEventListener('error', plain, true);
  s.observers.push(() => size.disconnect(), () => boxes.disconnect(), () => pictures.disconnect(),
    () => { near.disconnect(); seen.disconnect(); for (const el of tl.querySelectorAll('[data-stage-seen]')) delete el.dataset.stageSeen; },
    () => removeEventListener('resize', refit), () => removeEventListener('scroll', onScroll, { capture: true }));
  // The other glass (scroll-to-top, new-message, menus, panels) retakes its picture of the page when a photo
  // under it loads or a fade ends; with the canvas on, that change shows only after the next redraw. Those
  // elements are told again right after it ('fromm-canvas-painted', heard by lens-glass.js and card-glass.js).
  // A photo can be drawn before its load event: then no redraw follows, and those elements are told two frames
  // later instead (the canvas already shows them). Told that early, they are told once more after the next
  // redraw: on a slow frame the redraw comes after those two frames, and a picture taken in between would
  // keep the photo's dark placeholder (the scroll-to-top drop stayed black until the next scroll).
  const shown = new Set(), early = new Set();
  let late = 0;
  const tell = (painted) => {
    const list = new Set(shown);
    if (painted) { for (const el of early) list.add(el); early.clear(); }
    else for (const el of shown) early.add(el);
    shown.clear();
    for (const el of list) if (el.isConnected) el.dispatchEvent(new Event('fromm-canvas-painted'));
  };
  const settled = (e) => {
    if (!(e.target instanceof Element)) return;
    if (e.type === 'load') count.loads++;
    shown.add(e.target);
    if (!late) late = requestAnimationFrame(() => { late = requestAnimationFrame(() => { late = 0; tell(false); }); });
  };
  const settledOn = ['load', 'loadeddata', 'transitionend', 'animationend'];
  for (const type of settledOn) scroller.addEventListener(type, settled, true);
  s.observers.push(() => { cancelAnimationFrame(late); for (const type of settledOn) scroller.removeEventListener(type, settled, true); });
  // The glass also retakes its picture when the page scrolls, and photos coming back into view after a jump (맨 위로,
  // then back down) show their dark placeholder for a frame or two before they are decoded again, with no event.
  // Every redraw up to two seconds after the page moved tells the glass too (from the list's box, which lies under
  // every glass), or a drop would keep that picture until the next scroll.
  //
  // While the page scrolls the canvas goes with it by itself, but the list inside keeps changing a little: a button's
  // rim turns its light to the pointer it passes, a row far below is laid out. Each such change redrew the whole canvas,
  // up to 2.5 windows tall, on every frame (user report 2026-12-22: chat and photos still stiff). They are drawn together
  // now, HOLD ms after the last redraw. Not held: rows in view that moved in the list (below), a new stretch (its place on the page is empty until it is drawn), a
  // canvas emptied by a new size, the pinned lists, and a video playing in the list.
  const videos = tl.getElementsByTagName('video');
  // The rows the picture has, and where in it. A row above the window took its own height
  // (80px until it comes near, index.html .msg; a photo without a size), and the page scrolled as far to keep the text
  // being read in its place (web-view-state.js): with a held picture that text jumped, and back at the next drawing
  // (user report 2026-12-23: the conversation twitches as the scrolling stops).
  let drawnRows = [];
  const inView = (from, to) => {
    const list = tl.children;
    let a = 0, z = list.length;
    while (a < z) { const m = (a + z) >> 1; if (list[m].getBoundingClientRect().bottom > from) z = m; else a = m + 1; }
    const found = [];
    for (let row; (row = list[a]); a++) { const box = row.getBoundingClientRect(); if (box.top >= to) break; if (box.height) found.push([row, box.top]); }
    return found;
  };
  const shifted = () => {
    const top = canvas.getBoundingClientRect().top;
    for (const [row, y] of drawnRows) {
      if (!row.isConnected) return true; // the list was made anew
      const box = row.getBoundingClientRect();
      if (box.bottom > 0 && box.top < innerHeight && Math.abs(box.top - top - y) > 0.5) return true;
    }
    return false;
  };
  let held = 0;
  const hold = (now) => {
    if (s.pin || s.empty || s.painted !== s.base || now - s.scrolledAt > HOLD * 2 || now - s.paintedAt >= HOLD) return false;
    for (const v of videos) if (!v.paused) return false;
    if (outside() || shifted()) return false;
    if (!held) held = setTimeout(() => { held = 0; canvas.requestPaint?.(); }, Math.max(0, s.paintedAt + HOLD - now));
    return true;
  };
  // The rest of a picture drawn in part, once the page rests.
  let resting = 0;
  const rest = () => { if (performance.now() - s.scrolledAt < SETTLE) resting = setTimeout(rest, HOLD); else { s.rest = true; canvas.requestPaint?.(); } };
  s.observers.push(() => { clearTimeout(held); clearTimeout(resting); });
  canvas.onpaint = () => {
    const t0 = performance.now();
    if (hold(t0)) return;
    s.paintedAt = t0;
    // A change on the same stretch (cards selected, text marked, a photo that came up): only the part in the window and a little
    // around it. The rest is out of sight, and drawing two and a half windows held up the frame each time (user report 2026-12-26:
    // a drag over the list down the page stuttered; such a page moves with its own frames, so it stands still for each long one).
    // The rest follows once nothing changes and nothing moves, or with the next stretch.
    const top = canvas.getBoundingClientRect().top, k = canvas.height / (s.span || 1);
    const part = !s.pin && !s.empty && s.painted === s.base && !s.rest;
    const from = part ? clamp(Math.floor((-top - innerHeight * (s.down ? BACK : AHEAD)) * k), 0, canvas.height) : 0;
    const to = part ? clamp(Math.ceil((innerHeight * (1 + (s.down ? AHEAD : BACK)) - top) * k), from, canvas.height) : canvas.height;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, from, canvas.width, to - from); ctx.clip();
    ctx.clearRect(0, from, canvas.width, to - from);
    ctx.drawElementImage(scroller, 0, 0, canvas.width, canvas.height);
    ctx.restore();
    clearTimeout(resting);
    s.rest = false;
    s.fresh = part && (from > 0 || to < canvas.height) ? [from / k, to / k] : null;
    if (s.fresh) { stats.partPaints++; resting = setTimeout(rest, SETTLE); }
    s.painted = s.base; s.empty = false; canvas.pictureOff = 0;
    // (Rows outside the part drawn keep the place they have in the picture.)
    const rows = new Map(s.fresh ? drawnRows : []);
    if (!s.pin) for (const [row, y] of inView(top + from / k, top + to / k)) rows.set(row, y - top);
    drawnRows = [...rows];
    const ms = performance.now() - t0;
    stats.paints++; stats.drawMs += ms; count.paints++; count.drawMs += ms;
    s.card?.redraw();
    // An open menu's glass over the list takes the new picture in this same frame, as the header's just did (card-glass.js `follow`).
    document.dispatchEvent(new Event('fromm-canvas-drawn'));
    if (t0 - s.scrolledAt < 2000) shown.add(scroller);
    tell(true);
  };
  refit();
  back(y);
  follow();
  s.card = mountHeaderGlass(header, canvas);
  canvas.requestPaint?.();
  stats.active = true;
  // The page's IntersectionObservers measure the list's items against the box now (web-canvas-observe.js).
  document.dispatchEvent(new Event('fromm-canvas-stage'));
}

function deactivate() {
  const s = stage;
  if (!s) return;
  stage = null;
  const y = scrollY;
  s.card?.stop();
  for (const stop of s.observers) stop();
  // Another list may already be in place: ours is then gone from the page.
  if (s.scroller.contains(s.tl)) for (const el of [...s.tl.parentNode.children]) { if (s.place.isConnected) put(s.place.parentNode, el, s.place); else put(s.main, el); }
  s.place.remove();
  s.canvas.remove();
  document.documentElement.classList.remove('canvas-stage');
  back(y);
  stats.active = false;
  document.dispatchEvent(new Event('fromm-canvas-stage'));
}

function sync() {
  const tl = document.querySelector('#timeline');
  // The page put another list in place, or took ours out: start again with what is there.
  if (stage && (tl !== stage.tl || !stage.scroller.contains(tl) || !stage.place.isConnected)) deactivate();
  const want = !!tl && !player(tl) && on();
  if (want && !stage) activate();
  else if (!want && stage) deactivate();
}

document.addEventListener('click', () => queueMicrotask(sync));
// A player page drawn into the list, or a list drawn over it: before the browser paints either.
let watched = null;
const pages = new MutationObserver(sync);
const watchPages = () => { const tl = document.querySelector('#timeline'); if (tl && tl !== watched) { pages.disconnect(); pages.observe(tl, { childList: true }); watched = tl; } };
for (const q of [pc, opaque, contrast]) q.addEventListener('change', sync);
// Settings > 유리 효과 > 투명 유리 사용: off puts the page back as it was.
let listening = false;
const listen = () => { if (listening || !window.FrommGlassSettings?.subscribe) return; listening = true; window.FrommGlassSettings.subscribe(sync); sync(); };
listen();
if (!listening) addEventListener('load', listen, { once: true });
if (supported) {
  watchPages();
  new MutationObserver(() => { watchPages(); sync(); }).observe(document.querySelector('main') || document.body, { childList: true });
}
sync();

const pct = (list, p) => { if (!list.length) return 0; const a = [...list].sort((x, y) => x - y); return +a[Math.min(a.length - 1, Math.floor(p * a.length))].toFixed(1); };
window.FrommCanvasStage = {
  supported, stats,
  get on() { return !!stage; },
  report() {
    const g = stats.gaps, r = stats.reads, t = stats.tone;
    return {
      supported, active: !!stage, tab: typeof state === 'undefined' ? '' : state.filter, plainPictures: stats.plain,
      paints: stats.paints, partPaints: stats.partPaints, drawMsAvg: stats.paints ? +(stats.drawMs / stats.paints).toFixed(2) : 0,
      headerPictures: stats.pictures, headerPictureMsAvg: stats.pictures ? +((stats.pictureMs || 0) / stats.pictures).toFixed(2) : 0,
      frames: g.length, frameP50: pct(g, 0.5), frameP95: pct(g, 0.95), frameMax: pct(g, 1), over20ms: g.filter((x) => x > 20).length, over50ms: g.filter((x) => x > 50).length,
      drawingP50: pct(stats.work, 0.5), drawingP95: pct(stats.work, 0.95),
      codeP50: pct(stats.parts.code, 0.5), layoutP50: pct(stats.parts.layout, 0.5), paintP50: pct(stats.parts.paint, 0.5),
      codeP95: pct(stats.parts.code, 0.95), layoutP95: pct(stats.parts.layout, 0.95), paintP95: pct(stats.parts.paint, 0.95),
      slow: [...stats.slow].sort((a, b) => b.ms - a.ms).slice(0, 8),
      readbacks: r.length, readMsP50: pct(r, 0.5), readMsP95: pct(r, 0.95), readMsMax: pct(r, 1),
      longFrames: stats.long.length, longest: [...stats.long].sort((a, b) => b.ms - a.ms).slice(0, 5),
      // The drops' lightness while the canvas is on: reads started and delivered, older ones skipped, reads that
      // waited for their turn; main-thread time to start one (the snapshot), to hand it to the worker and to take its
      // bytes (with the drop's own sum); how long after it started (and how many frames) the arrow got its colour.
      toneReader: window.FrommCanvasTone.reader, toneReads: t.reads, toneResults: t.results, toneSkipped: t.skipped, toneWaited: t.waited,
      toneIssueMsP50: pct(t.issueMs, 0.5), toneIssueMsP95: pct(t.issueMs, 0.95), tonePostMsP95: pct(t.postMs, 0.95), toneFetchMsP50: pct(t.fetchMs, 0.5), toneFetchMsP95: pct(t.fetchMs, 0.95), toneFetchMsMax: pct(t.fetchMs, 1),
      toneLagMsP50: pct(t.lagMs, 0.5), toneLagMsP95: pct(t.lagMs, 0.95), toneLagFramesP50: pct(t.lagFrames, 0.5), toneLagFramesMax: pct(t.lagFrames, 1),
    };
  },
  reset() { stats.paints = stats.partPaints = stats.drawMs = stats.pictures = stats.pictureMs = 0; stats.gaps.length = 0; stats.work.length = 0; for (const k in stats.parts) stats.parts[k].length = 0; stats.slow.length = 0; stats.reads.length = 0; stats.long.length = 0;
    const t = stats.tone; t.reads = t.results = t.skipped = t.waited = 0; for (const k of ['issueMs', 'postMs', 'fetchMs', 'lagMs', 'lagFrames']) t[k].length = 0; },
};
