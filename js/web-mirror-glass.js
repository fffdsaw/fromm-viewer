/* Glass that never lags behind the page (user reports 2026-12-22 to 2026-12-30: the PC header and the scroll-to-top
 * button trailed what scrolls under them). The WebGL glass (vendor/liquid-glass-webgl) bends a picture of the page that
 * a script takes and draws: always a frame or more behind a page the browser scrolls by itself, and still while the page
 * is busy. Here the browser bends what is really there, with the page's own scrolling (`backdrop-filter`), and a
 * script only works when the size, the theme or a slider in Settings > 유리 효과 changes.
 *
 * The bend is the shader's own (engine.js), worked out once into a picture that says for each point where it reads the
 * page (an SVG displacement map).
 *  - mountMirrorBar: the PC header. Bend, blur and saturation in the filter; tint, sheen and rim line in CSS.
 *  - mountMirrorLens: the round controls (scroll-to-top, the latest-message arrow, the header's buttons), as
 *    mountLensGlass (lens-glass.js). Its light and shade do not depend on the page: the engine draws the lens once
 *    over black and once over grey, and what the two say (how much of the page comes through, how much light lies on
 *    it) goes into the filter; the soft shadow around it stays a still picture.
 * Used where web-canvas-stage.js says so (html.mirror-glass: PC, Chrome 157+); elsewhere the WebGL or CSS glass stays. */
import { getGlassEngine, surfaceColorOf, clamp, lerp, DESIGN_HEIGHT } from '../vendor/liquid-glass-webgl/engine.js?v=webgl14-20261230';
import { drawDom } from '../vendor/liquid-glass-webgl/dom-snapshot.js?v=webgl14-20261230';
import { LENS_OPTICS, lensShape, sideOf } from '../vendor/liquid-glass-webgl/lens-glass.js?v=webgl14-20261230';

const SVG = 'http://www.w3.org/2000/svg';
const EDGE = 2;
let defs = null, made = 0;
const node = (name, attributes, parent) => {
  const el = document.createElementNS(SVG, name);
  for (const k in attributes) el.setAttribute(k, attributes[k]);
  parent?.append(el);
  return el;
};
const picture = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
// (Signed distance to a rounded box round the middle, as the shader's: below 0 inside.)
const roundBox = (x, y, hx, hy, r) => { const qx = Math.abs(x) - hx + r, qy = Math.abs(y) - hy + r; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r; };
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// The map: for each CSS pixel of w x h, how far from itself it reads the page (`reads(x, y)` from the middle), in red
// (across) and green (down). `reach`: the farthest it reads.
function mapOf(w, h, k, reach, reads) {
  const W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k)), c = picture(W, H), x = c.getContext('2d'), d = x.createImageData(W, H);
  for (let j = 0, o = 0; j < H; j++) for (let i = 0; i < W; i++, o += 4) {
    const [dx, dy] = reads((i + 0.5) / k - w / 2, (j + 0.5) / k - h / 2);
    d.data[o] = Math.round(255 * (0.5 + dx / (2 * reach))); d.data[o + 1] = Math.round(255 * (0.5 + dy / (2 * reach))); d.data[o + 3] = 255;
  }
  x.putImageData(d, 0, 0);
  return c.toDataURL();
}

// One filter in the page: `build` puts its steps in. Handed over only once its pictures are read, so the glass never
// shows a frame without them. The one before goes a little later: the glass may still be drawn with it.
function filterOn(face, w, h, pictures, build, suffix = '') {
  if (!defs) { defs = node('svg', { width: 0, height: 0, 'aria-hidden': 'true', style: 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none' }); defs.dataset.glassSkip = ''; }
  if (!defs.isConnected) document.body.append(defs);
  const id = 'mirror-glass-' + ++made, box = { x: 0, y: 0, width: w, height: h };
  const filter = node('filter', { id, ...box, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' }, defs);
  const image = (href, result) => node('feImage', { ...box, href, result, preserveAspectRatio: 'none' }, filter);
  build(filter, image);
  const ready = Promise.all(pictures.map((src) => { const i = new Image(); i.src = src; return i.decode().catch(() => {}); }));
  const last = face.filter; face.filter = filter; face.turn = (face.turn || 0) + 1;
  const turn = face.turn;
  return ready.then(() => {
    if (face.turn !== turn) { filter.remove(); return false; }
    face.style.backdropFilter = `url(#${id})${suffix}`;
    if (last) setTimeout(() => last.remove(), 500);
    return true;
  });
}
const faceOn = (host, first) => {
  const face = document.createElement('span');
  face.dataset.mirrorGlass = ''; face.setAttribute('aria-hidden', 'true');
  Object.assign(face.style, { position: 'absolute', zIndex: '-1', pointerEvents: 'none', boxSizing: 'border-box', borderRadius: 'inherit' });
  if (first) host.insertBefore(face, first); else host.prepend(face);
  return face;
};
const css = (c, alpha = 1) => `rgb(${c.map((v) => Math.round(v * 255)).join(' ')} / ${+alpha.toFixed(3)})`;

/** Whether the browser's own glass on `el` would see the page: an ancestor that is a picture of its own (a filter, a
 * mask, a see-through group) shows it only what that ancestor holds. */
export function seesPage(el) {
  for (let p = el.parentElement; p && p !== document.documentElement; p = p.parentElement) {
    const s = getComputedStyle(p);
    if ((s.backdropFilter || 'none') !== 'none' || s.filter !== 'none' || s.maskImage !== 'none' || s.clipPath !== 'none' || s.mixBlendMode !== 'normal' || p !== el.parentElement && s.opacity !== '1') return false;
  }
  return true;
}

/** The header. `look()` gives its values (web-canvas-stage.js): `optics` (the card glass), `dark` (the dark card's line
 * and tint), `tint`, and the sliders. */
export function mountMirrorBar(host, look) {
  const engine = getGlassEngine();
  if (!engine) return null;
  const face = faceOn(host);
  // The same marks as the card glass (card-glass.js), so the site's CSS treats this one alike.
  host.dataset.glassHost = '';
  let frame = 0, key = '', gone = false;
  const draw = () => {
    frame = 0;
    if (gone) return;
    const w = host.offsetWidth, h = host.offsetHeight;
    if (w < 2 || h < 2) return;
    const L = look(), o = L.optics, unit = h / DESIGN_HEIGHT;
    const radius = Math.min(parseFloat(getComputedStyle(host).borderTopLeftRadius) || 0, w / 2, h / 2);
    // Light or dark glass, as the card glass decides: by the colour the header lies on.
    const s = engine.resolveColor(surfaceColorOf(host.parentElement)), lum = 0.2126 * s[0] + 0.7152 * s[1] + 0.0722 * s[2];
    const custom = getComputedStyle(host).getPropertyValue('--glass-tint').trim() || (lum > 0.5 ? '' : L.dark.tintColor);
    const t = custom ? engine.resolveColor(custom) : lum > 0.5 ? [1, 1, 1] : [0, 0, 0], color = [t[0], t[1], t[2]];
    const dark = 0.2126 * t[0] + 0.7152 * t[1] + 0.0722 * t[2] <= 0.5, tone = dark ? 'dark' : 'light';
    if (host.dataset.glassTone !== tone) host.dataset.glassTone = tone;
    const line = dark ? { ...o, ...L.dark } : o;
    const sheen = L.sheen > 0 ? `linear-gradient(${(180 - Math.atan2(0.2 / w, 0.8 / h) * 180 / Math.PI).toFixed(3)}deg,${Array.from({ length: 13 }, (_, i) => { const f = 1 - smooth(-1, 1, -1 + i / 6); return `rgb(255 255 255 / ${(L.sheen * f * f).toFixed(4)}) ${(i / 12 * 100).toFixed(2)}%`; }).join(',')})` : 'none';
    const border = (line.borderAlpha ?? 0) > 0 ? engine.resolveColor(line.borderColor) : null;
    Object.assign(face.style, {
      left: -host.clientLeft + 'px', top: -host.clientTop + 'px', width: w + 'px', height: h + 'px', borderRadius: radius + 'px',
      backgroundColor: css(color, clamp((dark ? L.dark.tint : L.tint) + L.bright, 0, 0.95)), backgroundImage: sheen,
      boxShadow: border ? `inset 0 0 0 ${((line.borderWidth ?? 1) * unit).toFixed(2)}px ${css([border[0], border[1], border[2]], line.borderAlpha)}` : 'none',
    });
    // The bend: towards the middle, strongest at the rim, gone by `bendDepth` of half the height.
    const ax = 0.065 * L.refraction * innerWidth, ay = 0.065 * L.refraction * innerHeight, deep = Math.min(w, h) / 2 * o.bendDepth;
    const split = 0.35 * L.dispersion, next = [w, h, radius, ax, ay, split, L.blur, L.saturation, o.bendCurve, deep].join();
    if (next === key) return;
    key = next;
    const reach = Math.max(ax, ay) * (1 + split) || 1;
    const reads = (part) => (x, y) => {
      const ratio = clamp(1 - Math.abs(roundBox(x, y, w / 2, h / 2, radius)) / deep), l = Math.hypot(x, y) || 1;
      const k = ratio ** o.bendCurve + part * split * ratio * ratio;
      return [-x / l * k * ax, -y / l * k * ay];
    };
    // Red and blue are read a little further along the bend and a little short of it (색수차).
    const maps = (split > 0 ? [0, 1, -1] : [0]).map((part) => mapOf(w, h, 1, reach, reads(part)));
    // (The shader's blur of `blur` design units measured against this one: 0.76 of it.)
    void filterOn(face, w, h, maps, (filter, image) => bend(filter, image, maps, 2 * reach), ` blur(${(0.76 * L.blur * unit).toFixed(2)}px) saturate(${+L.saturation.toFixed(3)})`)
      .then((on) => { if (on && !gone && host.dataset.glassReady === undefined) host.dataset.glassReady = ''; });
  };
  const wake = () => { if (!frame) frame = requestAnimationFrame(draw); };
  const ro = new ResizeObserver(wake);
  ro.observe(host);
  // (The bend is a share of the window, as the card's.)
  addEventListener('resize', wake);
  addEventListener('fromm-theme-change', wake);
  const unlook = window.FrommGlassSettings?.subscribe?.(wake);
  draw();
  return {
    face, wake,
    stop() {
      gone = true; cancelAnimationFrame(frame); ro.disconnect(); removeEventListener('resize', wake); removeEventListener('fromm-theme-change', wake); unlook?.();
      face.filter?.remove(); face.remove(); delete host.dataset.glassReady; delete host.dataset.glassHost; delete host.dataset.glassTone;
    },
  };
}

// The page read through the map; with three maps (green, red, blue) each colour through its own.
function bend(filter, image, maps, scale) {
  const names = maps.map((map, i) => { image(map, 'map' + i); return 'map' + i; });
  const read = (in2, result) => node('feDisplacementMap', { in: 'SourceGraphic', in2, scale, xChannelSelector: 'R', yChannelSelector: 'G', result }, filter);
  read(names[0], 'bent');
  if (maps.length < 3) return 'bent';
  read(names[1], 'bentR'); read(names[2], 'bentB');
  const only = (name, row) => node('feColorMatrix', { in: name, type: 'matrix', values: [0, 1, 2].map((r) => r === row ? [0, 1, 2, 3, 4].map((c) => +(c === row)).join(' ') : '0 0 0 0 0').join(' ') + ' 0 0 0 1 0', result: name + 'only' }, filter);
  only('bentR', 0); only('bent', 1); only('bentB', 2);
  const add = (a, b, result) => node('feComposite', { in: a, in2: b, operator: 'arithmetic', k1: 0, k2: 1, k3: 1, k4: 0, result }, filter);
  add('bentRonly', 'bentonly', 'two'); add('two', 'bentBonly', 'split');
  return 'split';
}

/** A round control, with the calls of mountLensGlass. `tone`: the control gets data-webgl-under="dark" or "light"
 * after how light the page under it is, read by a worker (FrommCanvasTone) from a small picture of its middle. */
export function mountMirrorLens(host, { optics = {}, tone = false, fill = null, skip: also = null } = {}) {
  const engine = getGlassEngine();
  if (!engine) return null;
  let o = { ...LENS_OPTICS, ...optics }, w = 0, h = 0, corner = null, surface = [1, 1, 1], gone = false, pass = 0, dark = null, stats = { draws: 0 };
  // The button gets data-mirror-host: what fades it, fades its parts (glowme.css).
  const carrier = also || host, button = host.closest('button');
  // The shadow around the lens: a still picture. (It takes the place and the mark of the WebGL lens's canvas.)
  const shade = document.createElement('canvas'), sx = shade.getContext('2d');
  shade.setAttribute('aria-hidden', 'true'); shade.dataset.glassCanvas = '';
  Object.assign(shade.style, { position: 'absolute', zIndex: '-1', maxWidth: 'none', pointerEvents: 'none', width: '0px', height: '0px' });
  host.prepend(shade);
  const face = faceOn(host, shade.nextSibling);
  // The engine draws here, out of sight: read back once per look, never while the page scrolls.
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
  const spec = () => ({ ...lensShape(o, w, h, corner, surface), left: 0, top: 0, screenX: -1e5, screenY: -1e5, scale: 1, cursorLight: false, pointerLight: false });
  const view = {
    canvas, ctx, dirty: false, visible: false, button: false, pull: false, grow: 1, step: () => false,
    lens: () => {
      if (!pass || w < 2 || h < 2) return null;
      const m = spec();
      return { ...m, refraction: { ...m.refraction, paint: (back) => { const c = back.canvas; back.save(); back.setTransform(1, 0, 0, 1, 0, 0); back.fillStyle = pass === 1 ? '#000' : '#808080'; back.fillRect(0, 0, c.width, c.height); back.restore(); return true; } } };
    },
    drawn: () => {
      if (!pass || gone) return;
      stats.draws++;
      const all = ctx.getImageData(0, 0, canvas.width, canvas.height);
      if (pass === 1) { dark = all; pass = 2; view.dirty = true; engine.wake(); return; }
      const black = dark; dark = null; pass = 0; view.visible = false;
      if (black?.width === all.width && black.height === all.height) put(black, all);
      else { look = ''; start(); }
    },
    lost: () => {},
  };
  // The look the glass has, or is being given. The same again is left alone: drawing it twice and reading it back held the
  // page up for 50-120ms each time (user's PC, 2026-12-30), and the header's buttons are told of every change in the header.
  let look = '';
  const start = () => {
    if (gone || w < 2 || h < 2) return;
    const now = JSON.stringify([o, w, h, corner, surface, Math.min(devicePixelRatio, 2)]);
    if (now === look) return;
    look = now; pass = 1; view.visible = true; view.dirty = true; engine.wake();
  };
  const put = (black, grey) => {
    // The face is EDGE larger all round than the lens: its edge is the engine's own soft one, a picture in the filter.
    const m = spec(), k = black.width / m.width, fw = w + 2 * EDGE, fh = h + 2 * EDGE, W = Math.round(fw * k), H = Math.round(fh * k), hx = w / 2, hy = h / 2, r = Math.min(m.radius, hx, hy);
    const paint = (of) => { const c = picture(W, H), x = c.getContext('2d'), d = x.createImageData(W, H); for (let j = 0, i4 = 0; j < H; j++) for (let i = 0; i < W; i++, i4 += 4) of(d.data, i4, (i + 0.5) / k - fw / 2, (j + 0.5) / k - fh / 2); x.putImageData(d, 0, 0); return c.toDataURL(); };
    const alpha = (of) => paint((d, i, x, y) => { d[i + 3] = 255 * of(x, y); });
    const share = (d) => 1 - smooth(-1.25 / k, 1.25 / k, d);
    const place = (x, y) => (clamp(Math.floor((m.cy + y) * k), 0, black.height - 1) * black.width + clamp(Math.floor((m.cx + x) * k), 0, black.width - 1)) * 4;
    // A point no further out (or in) than `d` from the edge, along the line from the middle.
    const held = (x, y, over) => { const l = Math.hypot(x, y) || 1; return [x - x / l * over, y - y / l * over]; };
    // What comes through and what light lies on it, out of the lens over black and over grey. Where the glass's share of
    // a pixel is small, the glass just inside.
    const taken = (of) => paint((d, i, x, y) => {
      let far = roundBox(x, y, hx, hy, r);
      if (far > 0) { [x, y] = held(x, y, far); far = 0; }
      // (Between four points: along the edge the nearest one alone would leave steps.)
      const px = (m.cx + x) * k - 0.5, py = (m.cy + y) * k - 0.5, x0 = Math.floor(px), y0 = Math.floor(py), fx = px - x0, fy = py - y0, part = share(far), at = (y0 * black.width + x0) * 4, row = black.width * 4;
      for (let c = 0; c < 3; c++) d[i + c] = clamp(lerp(lerp(of(at + c), of(at + 4 + c), fx), lerp(of(at + row + c), of(at + row + 4 + c), fx), fy) / part) * 255;
      d[i + 3] = 255;
    });
    // The shadow alone: what the engine's soft edge mixed with the glass is taken from just outside it.
    const alone = new ImageData(new Uint8ClampedArray(black.data), black.width, black.height);
    for (let j = 0, o4 = 0; j < black.height; j++) for (let i = 0; i < black.width; i++, o4 += 4) {
      const x = (i + 0.5) / k - m.cx, y = (j + 0.5) / k - m.cy, d = roundBox(x, y, hx, hy, r);
      if (d > 2 / k || d < -3 / k) continue;
      const at = place(...held(x, y, d - 2.6 / k));
      alone.data[o4] = alone.data[o4 + 1] = alone.data[o4 + 2] = 0; alone.data[o4 + 3] = black.data[at + 3];
    }
    const parts = lensReads(o, m, w, h, r), maps = parts.reads.map((f) => mapOf(fw, fh, k, parts.reach, f));
    const through = taken((i) => (grey.data[i] - black.data[i]) / 128), light = taken((i) => black.data[i] / 255), body = alpha((x, y) => share(roundBox(x, y, hx, hy, r)));
    Object.assign(face.style, { left: -host.clientLeft - EDGE + 'px', top: -host.clientTop - EDGE + 'px', width: fw + 'px', height: fh + 'px', borderRadius: r + EDGE + 'px' });
    const lod = m.refraction.blurEdge + Math.log2(Math.max(m.unit * k / 2.27, 1e-3)), soft = lod > 0 ? 0.5 * Math.sqrt(4 ** lod - 1) / k : 0;
    const rim = soft ? alpha(parts.edge) : '';
    void filterOn(face, fw, fh, [...maps, through, light, body, ...(rim ? [rim] : [])], (filter, image) => {
      let now = bend(filter, image, maps, 2 * parts.reach);
      // (The map picks whole pixels: smoothed by a third of one.) The rim is a little soft, as the shader's.
      node('feGaussianBlur', { in: now, stdDeviation: +(0.35 / devicePixelRatio).toFixed(3), result: 'even' }, filter); now = 'even';
      if (rim) {
        node('feGaussianBlur', { in: now, stdDeviation: +soft.toFixed(3), result: 'soft' }, filter); image(rim, 'rim');
        node('feComposite', { in: 'soft', in2: 'rim', operator: 'in', result: 'softRim' }, filter);
        node('feComposite', { in: 'softRim', in2: now, operator: 'over', result: 'edged' }, filter); now = 'edged';
      }
      if (o.saturation !== 1) { node('feColorMatrix', { in: now, type: 'saturate', values: +Math.max(0, o.saturation).toFixed(3), result: 'vivid' }, filter); now = 'vivid'; }
      image(through, 'through'); image(light, 'light'); image(body, 'body');
      node('feBlend', { in: now, in2: 'through', mode: 'multiply', result: 'shaded' }, filter);
      node('feComposite', { in: 'shaded', in2: 'light', operator: 'arithmetic', k1: 0, k2: 1, k3: 1, k4: 0, result: 'lit' }, filter);
      // While the control itself is see-through (it fades, or is switched off for a moment) the browser shows its
      // glass nothing of the page: then the glass is clear too, not a white disc.
      node('feComposite', { in: 'lit', in2: now, operator: 'in', result: 'there' }, filter);
      node('feComposite', { in: 'there', in2: 'body', operator: 'in' }, filter);
    }).then((on) => {
      if (!on || gone) return;
      // The shadow, up to under the glass's edge.
      shade.width = black.width; shade.height = black.height; sx.putImageData(alone, 0, 0);
      const hole = 1.5 / k;
      sx.save(); sx.setTransform(k, 0, 0, k, m.cx * k, m.cy * k); sx.globalCompositeOperation = 'destination-out'; sx.beginPath(); sx.roundRect(hole - hx, hole - hy, w - 2 * hole, h - 2 * hole, Math.max(0, r - hole)); sx.fill(); sx.restore();
      Object.assign(shade.style, { left: hx - m.cx - host.clientLeft + 'px', top: hy - m.cy - host.clientTop + 'px', width: m.width + 'px', height: m.height + 'px' });
      host.dataset.glassReady = '';
      if (button) button.dataset.mirrorHost = '';
    });
  };
  const fit = () => {
    if (gone) return;
    const nw = host.offsetWidth, nh = host.offsetHeight;
    if (nw < 2 || nh < 2) return;
    w = nw; h = nh;
    const px = parseFloat(getComputedStyle(host).borderTopLeftRadius) || 0, s = engine.resolveColor(fill || surfaceColorOf(host.parentElement));
    corner = px >= Math.min(w, h) / 2 - 0.5 ? null : px; surface = [s[0], s[1], s[2]];
    start(); under();
  };
  // How light the page under the lens is: a small picture of its middle, whenever the page moves or changes under it.
  const small = tone ? picture(1, 1) : null, sc = small?.getContext('2d'), key = {};
  let wait = 0, shown = false;
  const skip = (el) => el === host || el === also || el.hasAttribute('data-glass-skip');
  const told = (bytes) => { const side = sideOf(bytes, surface, carrier.dataset.webglUnder); if (!gone && side !== carrier.dataset.webglUnder) carrier.dataset.webglUnder = side; };
  const under = () => {
    if (!tone || !shown || gone) return;
    const r = host.getBoundingClientRect(), left = r.left + r.width / 4, top = r.top + r.height / 4, cw = Math.max(1, Math.round(r.width / 2)), ch = Math.max(1, Math.round(r.height / 2));
    if (small.width !== cw || small.height !== ch) { small.width = cw; small.height = ch; }
    sc.setTransform(1, 0, 0, 1, 0, 0); sc.clearRect(0, 0, cw, ch);
    drawDom(sc, document.body, { origin: { left, top }, region: { left, top, right: left + cw, bottom: top + ch }, skip, onStale: under });
    clearTimeout(wait); wait = 0;
    if (!window.FrommCanvasTone?.read(small, 0, 0, cw, ch, told, key)) wait = setTimeout(() => { try { told(sc.getImageData(0, 0, cw, ch).data); } catch { /* a picture that cannot be read: the icon stays as it is */ } }, 180);
  };
  const changed = (e) => {
    const el = e.target;
    if (!(el instanceof Element) || carrier.contains(el)) return;
    const a = el.getBoundingClientRect(), b = host.getBoundingClientRect();
    if (a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom) under();
  };
  const CHANGES = ['load', 'loadeddata', 'transitionend', 'animationend', 'fromm-canvas-painted'];
  const io = new IntersectionObserver(([entry]) => { shown = entry.isIntersecting; under(); });
  io.observe(host);
  const ro = new ResizeObserver(() => { if (host.offsetWidth !== w || host.offsetHeight !== h) fit(); });
  ro.observe(host);
  if (tone) { addEventListener('scroll', under, { passive: true, capture: true }); for (const type of CHANGES) document.addEventListener(type, changed, true); }
  addEventListener('fromm-theme-change', fit);
  // Another screen's sharpness: drawn again.
  const sharp = () => { if (!pass && Math.abs(canvas.width / (spec().width || 1) - Math.min(devicePixelRatio, 2)) > 0.05) fit(); };
  addEventListener('resize', sharp);
  engine.add(view);
  fit();
  return {
    // (The WebGL lens draws only while it is visible; this one is the browser's.)
    view: { get visible() { return shown; }, set visible(v) { if (v) under(); }, dirty: false }, stats, mirror: true,
    update(next = {}) { o = { ...LENS_OPTICS, ...next }; fit(); },
    refresh() { under(); },
    stop() {
      gone = true; clearTimeout(wait); engine.remove(view); io.disconnect(); ro.disconnect();
      removeEventListener('scroll', under, { capture: true }); for (const type of CHANGES) document.removeEventListener(type, changed, true);
      removeEventListener('fromm-theme-change', fit); removeEventListener('resize', sharp);
      face.filter?.remove(); face.remove(); shade.remove(); delete host.dataset.glassReady; delete carrier.dataset.webglUnder;
      if (button) delete button.dataset.mirrorHost;
    },
  };
}

// Where the lens reads the page, as the shader: the middle a little larger, the rim bent inwards, red and blue apart.
function lensReads(o, m, w, h, r) {
  const unit = m.unit, bevel = Math.max(m.bevel, 2) * unit, pull = m.refraction.refract * unit, split = 0.35 * o.dispersion, band = bevel * 0.35;
  const edge = (d) => 1 - smooth(0, band, Math.max(0, -d));
  const at = (part) => (x, y) => {
    const e = 0.01, d = roundBox(x, y, w / 2, h / 2, r);
    let nx = roundBox(x + e, y, w / 2, h / 2, r) - d, ny = roundBox(x, y + e, w / 2, h / 2, r) - d;
    const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    const t = clamp(-d / bevel) ** (1 / 1.4), high = Math.sqrt(1 - (1 - t) * (1 - t)), size = 1 / (o.magnify * high + 1);
    const push = pull * edge(d) ** 1.6 * (1 + part * split);
    return [x * (size - 1) - nx * push, y * (size - 1) - ny * push];
  };
  const reach = Math.max(1, pull * (1 + split) + Math.max(w, h) / 2 * (1 - 1 / (o.magnify + 1)));
  return { reach, reads: (split > 0 ? [0, 1, -1] : [0]).map(at), edge: (x, y) => edge(roundBox(x, y, w / 2, h / 2, r)) ** 1.3 };
}
