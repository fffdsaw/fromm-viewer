// Vanilla host for the library's WebGL engine, card glass only (GlassCard: clear material,
// radial rim bend, no swell, no droplets, no pull). Ported from glass-layer.tsx / glass-card.tsx
// of github.com/bilalgursen/liquid-glass (MIT); the engine and dom-snapshot carry small
// changes of ours, marked "Fromm:".
import { getGlassEngine, surfaceColorOf, clamp, lerp, rgbCss, DESIGN_HEIGHT } from './engine.js?v=webgl14-20261230';
import { drawDom, drawAround } from './dom-snapshot.js?v=webgl14-20261230';

export const CARD_OPTICS = {
  bendMode: 'radial', borderColor: '#000000', borderAlpha: 0, borderWidth: 0.95, outlineColor: '#000000', outlineAlpha: 0, outlineWidth: 0.1,
  frostMix: 1, frostEdge: 1, saturation: 1.5, refraction: 1, bendDepth: 0.7, bendCurve: 12, dispersion: 0, magnify: 0, light: 0, cursorLight: false, shadow: 0,
};
export const CARD_DARK = { tintColor: '#282828', tint: 0.62, borderColor: '#ffffff', borderAlpha: 0.45, outlineColor: '#000000', outlineAlpha: 0.17 };
export const CARD_SHADOW = '0 16.5px 36px rgba(0, 0, 0, 0.08), 0 26.4px 55.9px rgba(0, 0, 0, 0.08)';

/** Mounts card glass on `host`. Returns { stop, stats } or null without WebGL2. */
export function mountCardGlass(host, { tint = 0.85, blur = 3, live = false, optics = CARD_OPTICS, dark = CARD_DARK, skip = null, fill = null, still = false, follow = 0 } = {}) {
  const engine = getGlassEngine();
  if (!engine) return null;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.dataset.glassCanvas = '';
  Object.assign(canvas.style, { position: 'absolute', zIndex: '-1', maxWidth: 'none', pointerEvents: 'none', width: '0px', height: '0px' });
  host.prepend(canvas);
  host.dataset.glassHost = '';
  const ctx = canvas.getContext('2d');
  const stats = { pictures: 0, pictureMs: 0, lastPictureMs: 0 };
  let w = 0, h = 0, corner = 24, surface = [1, 1, 1], color = [1, 1, 1], border = null, borderAlpha = 1, outline = null, darkGlass = false, ready = false;
  const page = { canvas: document.createElement('canvas'), ctx: null, key: '', at: -1e9, stale: true, fill: '', read: '', scrolled: false, timer: 0, drawn: false };
  const view = {
    canvas, ctx, dirty: true, visible: false, button: false, pull: false, grow: 1,
    step: () => live && view.visible,
    lens: (refresh) => {
      if (refresh) {
        w = host.offsetWidth; h = host.offsetHeight;
        const style = getComputedStyle(host);
        const px = parseFloat(style.borderTopLeftRadius) || 0;
        corner = px >= Math.min(w, h) / 2 - 0.5 ? null : px;
        const s = engine.resolveColor(fill || surfaceColorOf(host.parentElement));
        surface = [s[0], s[1], s[2]];
        const lum = 0.2126 * surface[0] + 0.7152 * surface[1] + 0.0722 * surface[2];
        const custom = getComputedStyle(host).getPropertyValue('--glass-tint').trim() || (lum > 0.5 ? '' : dark.tintColor);
        const t = custom ? engine.resolveColor(custom) : null;
        const tc = t ? [t[0], t[1], t[2]] : lum > 0.5 ? [1, 1, 1] : [0, 0, 0];
        const tone = 0.2126 * tc[0] + 0.7152 * tc[1] + 0.0722 * tc[2] > 0.5 ? 'light' : 'dark';
        if (host.dataset.glassTone !== tone) host.dataset.glassTone = tone;
        darkGlass = tone === 'dark';
        color = tc;
        const line = darkGlass ? { ...optics, ...dark } : optics;
        const bc = line.borderColor && (line.borderAlpha ?? 0) > 0 ? engine.resolveColor(line.borderColor) : null;
        border = bc ? [bc[0], bc[1], bc[2]] : null;
        borderAlpha = bc ? clamp((line.borderAlpha ?? 0) * bc[3]) : 1;
        const oc = (line.outlineAlpha ?? 0) > 0 ? engine.resolveColor(line.outlineColor || '#000000') : null;
        outline = oc ? { color: [oc[0], oc[1], oc[2]], alpha: clamp((line.outlineAlpha ?? 0) * oc[3]) } : null;
      }
      if (w < 2 || h < 2) return null;
      const padX = 8, padTop = 10, padBottom = 10;
      const rect = host.getBoundingClientRect();
      const unit = h / DESIGN_HEIGHT;
      const bevel = lerp(DESIGN_HEIGHT * 0.42, 62, 0);
      const radius = corner === null ? 999 : corner;
      const o = optics;
      const strength = Math.max(clamp(o.light ?? 1, 0, 3), 1e-4);
      return {
        left: -padX - host.clientLeft, top: -padTop - host.clientTop, width: w + 2 * padX, height: h + padTop + padBottom,
        unit, cx: padX + w / 2, cy: padTop + h / 2, hx: w / 2, hy: h / 2, radius, bodyX: 0,
        bevel: (corner === null ? bevel : Math.min(bevel, (radius / unit) * 1.2)) * Math.max(0.05, o.bevel ?? 1),
        band: corner === null ? undefined : bevel * 0.35 * Math.max(0.05, o.bendDepth ?? 1),
        shadow: (0.12 * 0.55 * Math.max(0, o.shadow ?? 1)) / strength,
        shadowSoftness: 34 * 0.6 * Math.max(0.05, o.shadowSoftness ?? 1),
        shadowOffset: 22 * 0.5 * Math.max(0, o.shadowOffset ?? 1),
        shadowFlush: o.shadowFlush, strength,
        tune: { rim: o.rim, rimWidth: o.rimWidth, fresnel: o.fresnel, inner: o.inner, reflection: o.reflection, caustic: o.caustic, mirror: o.mirror, bendCurve: o.bendCurve, bendDepth: o.bendDepth, saturation: o.saturation, frostEdge: o.frostEdge, sheen: o.sheen },
        color, border: border || undefined, borderAlpha, borderWidth: o.borderWidth,
        outline: outline ? { ...outline, width: Math.max(0, o.outlineWidth ?? 1) } : undefined,
        // Fromm: no light where it is pressed. The pane holds controls that answer a press themselves, and on the dark
        // theme each press of a calendar day or a button whitened the glass around it (user report 2026-12-28).
        surface, edgeClear: 0.2, cursorLight: o.cursorLight ?? true, pointerLight: false,
        reflection: {
          height: h, live,
          paint: (around, reach) => {
            const r = host.getBoundingClientRect();
            drawAround(around, document.body, { left: r.left - padX, top: r.top - padTop, width: w + 2 * padX, height: h + padTop + padBottom }, reach, {
              skip: (el) => el === host || el.hasAttribute('data-glass-skip') || (!!skip && skip(el)), onStale: dirty,
            });
          },
        },
        refraction: {
          paint: (back) => {
            back.translate(padX, padTop);
            const fill = rgbCss(surface);
            const recoloured = fill !== page.fill;
            page.fill = fill;
            back.fillStyle = fill;
            back.fillRect(-padX, -padTop, w + 2 * padX, h + padTop + padBottom);
            const r = host.getBoundingClientRect();
            const at = back.getTransform();
            const target = back.canvas;
            const key = `${target.width}:${target.height}:${Math.round(r.left * 2)}:${Math.round(r.top * 2)}:${Math.round(scrollX)}:${Math.round(scrollY)}`;
            const now = performance.now();
            if (!page.ctx) page.ctx = page.canvas.getContext('2d');
            // Fromm: a hover animation under the bar marks the picture stale every frame; a stale-only retake
            // waits for 48ms since the last one (scroll and resize still retake at once).
            const soon = page.stale && !page.drawn && key === page.key && now - page.at < 48;
            if (soon && !page.timer) page.timer = setTimeout(() => { page.timer = 0; view.dirty = true; engine.wake(); }, 48 - (now - page.at));
            // Fromm `still`: a panel over the page takes a new picture only when something under it changed,
            // it moved or the page scrolled (no retake every 120ms while the pointer lights it).
            const again = !soon && (page.stale || key !== page.key || !still && now - page.at > (live ? 12 : 120));
            if (again) {
              const t0 = performance.now();
              page.stale = page.drawn = false; page.key = key; page.at = now;
              if (page.canvas.width !== target.width || page.canvas.height !== target.height) { page.canvas.width = target.width; page.canvas.height = target.height; }
              const pc = page.ctx;
              pc.setTransform(1, 0, 0, 1, 0, 0);
              pc.clearRect(0, 0, page.canvas.width, page.canvas.height);
              pc.setTransform(at.a, at.b, at.c, at.d, at.e, at.f);
              drawDom(pc, document.body, {
                origin: { left: r.left, top: r.top },
                region: { left: r.left - padX, top: r.top - padTop, right: r.right + padX, bottom: r.bottom + padBottom },
                skip: (el) => el === host || el.hasAttribute('data-glass-skip') || (!!skip && skip(el)),
                onStale: () => { page.stale = true; view.dirty = true; engine.wake(); },
              });
              const ms = performance.now() - t0;
              stats.pictures++; stats.pictureMs += ms; stats.lastPictureMs = ms;
            }
            back.save();
            back.setTransform(1, 0, 0, 1, 0, 0);
            back.drawImage(page.canvas, 0, 0);
            back.restore();
            return again || recoloured;
          },
          refract: 44 * Math.max(0, o.refraction ?? 1), magnify: Math.max(0, o.magnify ?? 0), dispersion: Math.max(0, o.dispersion ?? 0.12),
          blurCenter: Math.max(0, o.clearBlur ?? 0.35), blurEdge: Math.max(0, o.clearBlurEdge ?? 2.2),
          frost: clamp(darkGlass ? (dark.tint ?? tint) : tint), blur, blurMix: o.frostMix,
          radial: o.bendMode === 'radial' ? 0.065 * Math.max(0, o.refraction ?? 1) : undefined,
        },
        screenX: rect.left + rect.width / 2, screenY: rect.top + rect.height / 2, scale: 1,
      };
    },
    drawn: () => { if (ready) return; ready = true; host.dataset.glassReady = ''; },
    lost: () => { ready = false; delete host.dataset.glassReady; },
  };
  const dirty = () => { view.dirty = true; engine.wake(); };
  const io = new IntersectionObserver(([entry]) => { view.visible = entry.isIntersecting; dirty(); });
  io.observe(host);
  const ro = new ResizeObserver(dirty); ro.observe(host);
  const onScroll = () => { view.repaint = true; engine.wake(); };
  addEventListener('scroll', onScroll, { passive: true, capture: true });
  addEventListener('fromm-theme-change', () => { page.stale = true; dirty(); });
  // Fromm: a photo (or video frame) that loads, or anything that ends a fade, under the glass retakes
  // the page picture (a `still` panel otherwise keeps the dark placeholder it was taken over). The
  // glass's own content is not under it.
  const onLoad = (e) => {
    const el = e.target;
    if (!(el instanceof Element) || host.contains(el) || (e.type === 'load' || e.type === 'loadeddata') && !(el instanceof HTMLImageElement || el instanceof HTMLVideoElement)) return;
    const a = el.getBoundingClientRect(), b = host.getBoundingClientRect();
    if (a.right > b.left - 24 && a.left < b.right + 24 && a.bottom > b.top - 24 && a.top < b.bottom + 24) { page.stale = true; dirty(); }
  };
  document.addEventListener('load', onLoad, true);
  document.addEventListener('loadeddata', onLoad, true);
  document.addEventListener('transitionend', onLoad, true);
  document.addEventListener('animationend', onLoad, true);
  // While a canvas draws the lists (js/web-canvas-stage.js) such a change shows only after its next redraw: it is told then.
  document.addEventListener('fromm-canvas-painted', onLoad, true);
  // Fromm `follow` (ms): while it shows, the panel retakes the page picture at least this often, so what changes under it
  // without an event (a playing preview, a moving tile, a node added) shows inside within that time. A `still` panel
  // alone kept the picture it was opened over (user report 2026-12-20: the channel menu showed the page 1-2s late).
  // Oftener where a picture is cheap, for an eighth of the time (2ms each: every 16ms): 100ms was seen as a card moving
  // under the menu late inside it (user report 2026-12-24), and no canvas tells of the list's drawings any more.
  let follower = 0;
  const tick = () => {
    follower = setTimeout(tick, Math.min(follow, Math.max(16, 8 * (stats.lastPictureMs || 0))));
    if (view.visible && !document.hidden) { page.stale = page.drawn = true; dirty(); }
  };
  if (follow > 0) follower = setTimeout(tick, follow);
  // While a canvas draws the lists (js/web-canvas-stage.js) it tells each time it has drawn them: the panel is drawn with
  // that picture in the same frame. The timer above stays for the rest of the page.
  const onDrawn = () => { if (view.visible && !document.hidden) { page.stale = page.drawn = true; engine.now(view); } };
  if (follow > 0) document.addEventListener('fromm-canvas-drawn', onDrawn);
  engine.add(view);
  return {
    stats, view,
    // Fromm: the settings sliders change the look in place (no new page picture).
    update(next = {}) {
      if (next.tint !== undefined) tint = next.tint;
      if (next.blur !== undefined) blur = next.blur;
      if (next.optics) optics = next.optics;
      view.dirty = true; engine.wake();
    },
    stop() { clearTimeout(page.timer); clearTimeout(follower); document.removeEventListener('fromm-canvas-drawn', onDrawn); engine.remove(view); io.disconnect(); ro.disconnect(); removeEventListener('scroll', onScroll, { capture: true }); document.removeEventListener('load', onLoad, true); document.removeEventListener('loadeddata', onLoad, true); document.removeEventListener('transitionend', onLoad, true); document.removeEventListener('animationend', onLoad, true); document.removeEventListener('fromm-canvas-painted', onLoad, true); canvas.remove(); delete host.dataset.glassReady; delete host.dataset.glassHost; delete host.dataset.glassTone; },
  };
}
