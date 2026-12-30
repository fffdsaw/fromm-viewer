const CORNERS = ["TopLeft", "TopRight", "BottomRight", "BottomLeft"];
function radiusOf(style, w, h) {
  const first = style.borderTopLeftRadius;
  if (!first.includes("%") && !first.includes(" ") && first === style.borderTopRightRadius && first === style.borderBottomRightRadius && first === style.borderBottomLeftRadius)
    return Math.min(parseFloat(first) || 0, w / 2, h / 2);
  return CORNERS.map((corner) => {
    const [rx = "0", ry = rx] = style[`border${corner}Radius`].split(" ");
    return { x: Math.max(0, lengthOf(rx, w)), y: Math.max(0, lengthOf(ry, h)) };
  });
}
const isRounded = (radius) => typeof radius === "number" ? radius > 0 : radius.some((corner) => corner.x > 0 && corner.y > 0);
const insetRadius = (radius, by) => typeof radius === "number" ? Math.max(0, radius - by) : radius.map((corner) => ({ x: Math.max(0, corner.x - by), y: Math.max(0, corner.y - by) }));
const isVisibleColor = (color) => !!color && color !== "transparent" && !/rgba\(.*,\s*0\)$/.test(color) && !/\/\s*0\)$/.test(color);
function splitTop(text, separator) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    else if (ch === separator && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts.map((part) => part.trim()).filter(Boolean);
}
const lengthOf = (token, span) => token.endsWith("%") ? span * parseFloat(token) / 100 : parseFloat(token) || 0;
function along(token, free) {
  if (!token) return free / 2;
  const calc = /^calc\(([-\d.]+)% ([+-]) ([\d.]+)px\)$/.exec(token);
  if (calc) return free * Number(calc[1]) / 100 + (calc[2] === "-" ? -1 : 1) * Number(calc[3]);
  if (/^-?[\d.]/.test(token)) return lengthOf(token, free);
  return token === "left" || token === "top" ? 0 : token === "right" || token === "bottom" ? free : free / 2;
}
function placeOf(position, freeX, freeY) {
  let [a, b, c, d] = splitTop(position, " ");
  if (d) return [a === "right" ? freeX - along(b, freeX) : along(b, freeX), c === "bottom" ? freeY - along(d, freeY) : along(d, freeY)];
  if (a === "top" || a === "bottom" || b === "left" || b === "right") [a, b] = [b, a];
  return [along(a, freeX), along(b, freeY)];
}
const verdicts = /* @__PURE__ */ new WeakMap();
// Fromm: a picture or video loaded through CORS (a crossorigin attribute) can be drawn: a failed CORS load
// is an error, never a loaded picture. No probe for those: the probe drew each new photo onto a readable 1x1
// canvas and read it back, a whole decode of a large photo on the main thread, once per photo under a glass
// (most of the media view's scroll lag on a real machine).
function loadedThroughCors(source) {
  if (source instanceof HTMLImageElement) return source.crossOrigin !== null && source.complete && source.naturalWidth > 0;
  if (source instanceof HTMLVideoElement) return source.crossOrigin !== null && source.readyState >= 2 && source.videoWidth > 0;
  return false;
}
function isClean(source, key = "") {
  if (loadedThroughCors(source)) return true;
  const known = verdicts.get(source);
  if (known && known.key === key) return known.ok;
  let ok = false;
  try {
    const probe = document.createElement("canvas");
    probe.width = probe.height = 1;
    const ctx = probe.getContext("2d", { willReadFrequently: true });
    if (ctx) {
      ctx.drawImage(source, 0, 0, 1, 1);
      ctx.getImageData(0, 0, 1, 1);
      ok = true;
    }
  } catch {
  }
  verdicts.set(source, { key, ok });
  return ok;
}
const waiting = /* @__PURE__ */ new WeakMap();
function isLoaded(image, onStale) {
  if (image.complete) return image.naturalWidth > 0;
  if (!onStale) return false;
  let callbacks = waiting.get(image);
  if (!callbacks) {
    const pending = callbacks = /* @__PURE__ */ new Set();
    waiting.set(image, pending);
    image.addEventListener(
      "load",
      () => {
        waiting.delete(image);
        pending.forEach((notify) => notify());
      },
      { once: true }
    );
  }
  callbacks.add(onStale);
  return false;
}
const isSameOrigin = (src) => {
  try {
    const url = new URL(src, location.href);
    return url.protocol === "data:" || url.protocol === "blob:" || url.origin === location.origin;
  } catch {
    return false;
  }
};
const copies = /* @__PURE__ */ new Map();
function imageCopy(src) {
  let image = copies.get(src);
  if (!image) {
    // Fromm: drop the oldest copies one by one (a long media list scrolled past 200 pictures cleared them
    // all, and each picture under the glass downloaded again).
    while (copies.size >= 400) copies.delete(copies.keys().next().value);
    image = new Image();
    if (!isSameOrigin(src)) image.crossOrigin = "anonymous";
    image.decoding = "async";
    image.src = src;
    copies.set(src, image);
  }
  return image;
}
// Fromm: a large photo drawn small (a media grid's tiles) is decoded whole on the main thread when a glass
// picture draws it, once per photo the glass passes over. Draw a small copy instead: the part of the photo
// that shows, at the size it shows, made from the photo's file (the browser's cache) by createImageBitmap,
// which decodes and shrinks it off the main thread. Until the copy is ready the photo itself is drawn. A
// photo that loads in the page starts its copy when it nears the screen, so the copy is mostly ready before
// the photo reaches a glass. Copies are kept up to 96MB (the least recently drawn go first).
const SMALL = { budget: 96 * 1048576, bytes: 0, busy: 0, most: 3, made: 0, off: false };
const smalls = /* @__PURE__ */ new Map();
const smallQueue = [];
const bytesOf = (bitmap) => bitmap ? bitmap.width * bitmap.height * 4 : 0;
function dropSmall(src, entry) {
  smalls.delete(src);
  SMALL.bytes -= bytesOf(entry.bitmap);
  entry.bitmap?.close();
  entry.bitmap = null;
}
function trimSmalls() {
  for (const [src, entry] of smalls) {
    if (SMALL.bytes <= SMALL.budget && smalls.size <= 400) break;
    dropSmall(src, entry);
  }
}
// Where a photo of sw x sh lands in box (object-fit, object-position), and whether the box clips it.
function fitOf(sw, sh, box, radius, style) {
  const fit = style.objectFit;
  let w = box.w;
  let h = box.h;
  if (fit !== "fill") {
    const contain = Math.min(box.w / sw, box.h / sh);
    const k = fit === "cover" ? Math.max(box.w / sw, box.h / sh) : fit === "none" ? 1 : fit === "scale-down" ? Math.min(1, contain) : contain;
    w = sw * k;
    h = sh * k;
  }
  const [ox, oy] = placeOf(style.objectPosition, box.w - w, box.h - h);
  const clips = isRounded(radius) || w > box.w + 0.5 || h > box.h + 0.5;
  return { w, h, ox, oy, clips };
}
function makeSmall(entry) {
  if (SMALL.busy >= SMALL.most) {
    if (!smallQueue.includes(entry)) smallQueue.push(entry);
    return;
  }
  SMALL.busy++;
  SMALL.made++;
  entry.pending = true;
  const { src, sw, sh } = entry, [x0, y0, x1, y1] = entry.want, k = entry.wantK;
  const fw = Math.max(1, Math.round(sw * k)), fh = Math.max(1, Math.round(sh * k));
  fetch(src, { mode: "cors", credentials: "same-origin" })
    .then((r) => r.ok ? r.blob() : Promise.reject(new Error("status")))
    // The whole photo, shrunk (and turned as its file says, as the page shows it), then its showing part.
    .then((blob) => /gif|svg/.test(blob.type) ? Promise.reject(new Error("type")) : createImageBitmap(blob, { resizeWidth: fw, resizeHeight: fh, resizeQuality: "medium", imageOrientation: "from-image" }))
    .then((whole) => {
      const cx = Math.floor(x0 * k), cy = Math.floor(y0 * k), cw = Math.min(fw, Math.ceil(x1 * k)) - cx, ch = Math.min(fh, Math.ceil(y1 * k)) - cy;
      if (cx <= 0 && cy <= 0 && cw >= fw && ch >= fh) return { bitmap: whole, cx: 0, cy: 0 };
      // Cut by drawing (small, quick): createImageBitmap's own cut of a turned photo takes the wrong part.
      try {
        const cut = new OffscreenCanvas(cw, ch);
        cut.getContext("2d").drawImage(whole, -cx, -cy);
        return { bitmap: cut.transferToImageBitmap(), cx, cy };
      } finally {
        whole.close();
      }
    })
    .then(({ bitmap, cx, cy }) => {
      if (smalls.get(src) !== entry) return bitmap.close();
      SMALL.bytes += bytesOf(bitmap) - bytesOf(entry.bitmap);
      entry.bitmap?.close();
      entry.bitmap = bitmap;
      // The copy's part of the photo, in the photo's own pixels, and its pixels per photo pixel.
      entry.part = [cx / k, cy / k, (cx + bitmap.width) / k, (cy + bitmap.height) / k];
      entry.k = k;
      entry.waiters.forEach((notify) => notify());
      trimSmalls();
    }, () => { entry.failed = true; })
    .finally(() => {
      entry.pending = false;
      entry.waiters.clear();
      SMALL.busy--;
      const next = smallQueue.pop();
      if (next && smalls.get(next.src) === next && !next.failed) makeSmall(next);
    });
}
// The small copy of a loaded, drawable photo, for showing its part [x0, y0, x1, y1] (in its own pixels) at
// k canvas pixels per photo pixel; null: draw the photo itself.
function smallOf(image, part, k, onStale) {
  const src = image.currentSrc || image.src, sw = image.naturalWidth, sh = image.naturalHeight;
  const [x0, y0, x1, y1] = part;
  if (SMALL.off || !src || !/^https?:/.test(src) || sw * sh < 512 * 512 || k > 0.5 || x1 <= x0 || y1 <= y0) return null;
  let entry = smalls.get(src);
  if (entry && (entry.sw !== sw || entry.sh !== sh)) {
    dropSmall(src, entry);
    entry = null;
  }
  if (entry) {
    smalls.delete(src);
    smalls.set(src, entry);
  } else {
    entry = { src, sw, sh, want: null, wantK: 0, part: null, k: 0, tries: 0, bitmap: null, pending: false, failed: false, waiters: /* @__PURE__ */ new Set() };
    smalls.set(src, entry);
    trimSmalls();
  }
  if (entry.failed) return null;
  const covers = (p, e = 1) => p && p[0] <= x0 + e && p[1] <= y0 + e && p[2] >= x1 - e && p[3] >= y1 - e;
  const fits = entry.bitmap && entry.k >= k * 0.75 && covers(entry.part, 1 / entry.k + 1);
  if (!fits && !entry.pending && !(entry.wantK >= k * 0.75 && covers(entry.want))) {
    // A photo shown at changing sizes or cuts (several places, a zoom) is drawn as it is after a few copies.
    if (++entry.tries > 4) return (entry.failed = true, null);
    entry.want = part;
    entry.wantK = Math.min(1, k);
    makeSmall(entry);
  }
  if (!fits && onStale) entry.waiters.add(onStale);
  return fits ? entry : null;
}
// The photo's part that shows in box, in its own pixels.
const partOf = (sw, sh, box, f) => !f.clips ? [0, 0, sw, sh] : [
  Math.max(0, -f.ox) * sw / f.w, Math.max(0, -f.oy) * sh / f.h,
  Math.min(f.w, box.w - f.ox) * sw / f.w, Math.min(f.h, box.h - f.oy) * sh / f.h
];
// A photo that loads (through CORS, as the media's) starts its copy whenever it nears the screen (again after
// its copy was dropped), sized and cut as it shows; an IntersectionObserver gives its box without a layout.
const nearScreen = typeof IntersectionObserver === "function" ? new IntersectionObserver((list) => {
  for (const seen of list) {
    const image = seen.target, r = seen.boundingClientRect, sw = image.naturalWidth, sh = image.naturalHeight;
    if (!image.isConnected) (nearScreen.unobserve(image), watched.delete(image));
    if (!seen.isIntersecting || !sw || !sh || !r.width || !r.height || !image.isConnected) continue;
    const style = getComputedStyle(image), box = { x: 0, y: 0, w: r.width, h: r.height };
    const f = fitOf(sw, sh, box, parseFloat(style.borderTopLeftRadius) || 0, style);
    smallOf(image, partOf(sw, sh, box, f), f.w / sw * (devicePixelRatio || 1), null);
  }
}, { rootMargin: "50% 0px" }) : null;
const watched = /* @__PURE__ */ new Set();
const watch = (image) => {
  if (!(image instanceof HTMLImageElement) || image.crossOrigin === null || !image.complete || image.naturalWidth * image.naturalHeight < 512 * 512) return;
  // Photos the page has taken away are let go (a re-drawn list).
  if (watched.size >= 300) for (const old of watched) if (!old.isConnected) (nearScreen.unobserve(old), watched.delete(old));
  watched.add(image);
  nearScreen.observe(image);
};
// Fromm: only once a glass draws the page (this module also loads with the glass off): the photos already
// loaded, then each one that loads.
let armed = false;
const arm = () => {
  if (armed || !nearScreen) return;
  armed = true;
  document.addEventListener("load", (e) => watch(e.target), true);
  for (const image of document.images) watch(image);
};
function drawFitted(ctx, source, sw, sh, box, radius, style, onStale) {
  const f = fitOf(sw, sh, box, radius, style);
  const { w, h, ox, oy, clips } = f;
  if (clips) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(box.x, box.y, box.w, box.h, radius);
    ctx.clip();
  }
  const t = source instanceof HTMLImageElement ? ctx.getTransform() : null;
  const small = t && smallOf(source, partOf(sw, sh, box, f), w / sw * Math.hypot(t.a, t.b), onStale);
  if (small) {
    // The copy's part of the photo, where that part of the photo lands.
    const [px0, py0, px1, py1] = small.part;
    ctx.drawImage(small.bitmap, box.x + ox + px0 * w / sw, box.y + oy + py0 * h / sh, (px1 - px0) * w / sw, (py1 - py0) * h / sh);
  } else ctx.drawImage(source, box.x + ox, box.y + oy, w, h);
  if (clips) ctx.restore();
}
const svgCache = /* @__PURE__ */ new WeakMap();
let svgTaints = false;
function drawSvg(ctx, svg, color, box, onStale, cacheKey) {
  if (svgTaints) return;
  const key = `${color}|${cacheKey}|${Math.round(box.w)}x${Math.round(box.h)}`;
  let entry = svgCache.get(svg);
  if (!entry || entry.key !== key) {
    const clone = svg.cloneNode(true);
    const originals = [svg, ...svg.querySelectorAll("*")];
    const clones = [clone, ...clone.querySelectorAll("*")];
    originals.forEach((original, i) => {
      const style = getComputedStyle(original);
      const target = clones[i];
      target.removeAttribute("class");
      target.style.fill = style.fill;
      target.style.stroke = style.stroke;
      target.style.animation = "none";
    });
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    clone.setAttribute("width", String(box.w));
    clone.setAttribute("height", String(box.h));
    clone.style.color = color;
    const image = new Image();
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`;
    entry = { key, image };
    svgCache.set(svg, entry);
  }
  if (!isLoaded(entry.image, onStale)) return;
  if (isClean(entry.image)) ctx.drawImage(entry.image, box.x, box.y, box.w, box.h);
  else svgTaints = true;
}
function parseStops(args, currentColor) {
  const stops = [];
  for (const arg of args) {
    const tokens = splitTop(arg, " ");
    const positions = [];
    while (tokens.length && /^-?[\d.]+(%|px)$/.test(tokens[tokens.length - 1])) positions.unshift(tokens.pop());
    if (!tokens.length) continue;
    const color = tokens.join(" ").replace(/currentcolor/gi, currentColor);
    if (!positions.length) stops.push({ color, at: null, px: false });
    for (const position of positions) stops.push({ color, at: parseFloat(position), px: position.endsWith("px") });
  }
  return stops.length > 1 ? stops : null;
}
function parseImage(text, currentColor) {
  const url = /^url\((['"]?)(.*)\1\)$/.exec(text);
  if (url) return { kind: "url", src: url[2] };
  const gradient = /^(repeating-)?(linear|radial)-gradient\(([\s\S]*)\)$/.exec(text);
  if (!gradient) return null;
  const repeating = !!gradient[1];
  const args = splitTop(gradient[3], ",");
  const first = args[0] ?? "";
  const head = first.replace(/\bin\s+[\w-]+(\s+\w+\s+hue)?/i, "").trim();
  const spaceOnly = head === "" && first !== "";
  if (gradient[2] === "linear") {
    let angle = Math.PI;
    let corner = "";
    let isDirection = spaceOnly;
    if (/^to\s/.test(head)) {
      const v = /top/.test(head) ? "t" : /bottom/.test(head) ? "b" : "";
      const hz = /left/.test(head) ? "l" : /right/.test(head) ? "r" : "";
      if (v && hz) corner = v + hz;
      else angle = { t: 0, r: Math.PI / 2, b: Math.PI, l: Math.PI * 1.5 }[v || hz] ?? Math.PI;
      isDirection = true;
    } else if (/^-?[\d.]+(deg|grad|rad|turn)$/.test(head)) {
      const n = parseFloat(head);
      angle = head.endsWith("turn") ? n * Math.PI * 2 : head.endsWith("grad") ? n * Math.PI / 200 : head.endsWith("rad") ? n : n * Math.PI / 180;
      isDirection = true;
    }
    const stops2 = parseStops(isDirection ? args.slice(1) : args, currentColor);
    return stops2 && { kind: "linear", repeating, stops: stops2, angle, corner };
  }
  const isShape = spaceOnly || /^(circle|ellipse|closest-|farthest-|at\s|-?[\d.]+(px|%))/.test(head);
  const [shape = "", at = "center"] = isShape ? head.split(/\s*\bat\s+/) : [];
  const size = shape.match(/-?[\d.]+(px|%)/g) ?? [];
  const stops = parseStops(isShape ? args.slice(1) : args, currentColor);
  return stops && {
    kind: "radial",
    repeating,
    stops,
    circle: /circle/.test(shape) || size.length === 1,
    extent: /(closest|farthest)-(side|corner)/.exec(shape)?.[0] ?? "farthest-corner",
    size,
    at
  };
}
const parsed = /* @__PURE__ */ new Map();
function imagesOf(style) {
  const value = style.backgroundImage;
  const key = /currentcolor/i.test(value) ? `${value}|${style.color}` : value;
  let images = parsed.get(key);
  if (!images) {
    if (parsed.size > 300) parsed.clear();
    images = splitTop(value, ",").map((image) => parseImage(image, style.color));
    parsed.set(key, images);
  }
  return images;
}
function clearOf(color) {
  const legacy = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/.exec(color);
  if (legacy) return `rgba(${legacy[1]}, ${legacy[2]}, ${legacy[3]}, 0)`;
  const modern = /^([a-z-]+\([^/)]+?)\s*(\/[^)]*)?\)$/.exec(color);
  return modern ? `${modern[1]} / 0)` : color;
}
function rampOf(stops, length, repeating, reach = 1) {
  const at = stops.map((stop) => stop.at === null ? null : stop.px ? stop.at / Math.max(length, 1e-6) : stop.at / 100);
  if (at[0] === null) at[0] = 0;
  if (at[at.length - 1] === null) at[at.length - 1] = 1;
  for (let i = 1; i < at.length; i++) {
    if (at[i] === null) {
      let j = i;
      while (at[j] === null) j++;
      const a = at[i - 1];
      const b = Math.max(at[j], a);
      for (let k = i; k < j; k++) at[k] = a + (b - a) * (k - i + 1) / (j - i + 1);
    }
    at[i] = Math.max(at[i], at[i - 1]);
  }
  let list = [];
  stops.forEach((stop, i) => {
    const p = at[i];
    const before = stops[i - 1];
    const after = stops[i + 1];
    const fades = !isVisibleColor(stop.color);
    const fromBefore = fades && !!before && isVisibleColor(before.color);
    const toAfter = fades && !!after && isVisibleColor(after.color);
    if (fromBefore) list.push([p, clearOf(before.color)]);
    if (toAfter) list.push([p, clearOf(after.color)]);
    if (!fromBefore && !toAfter) list.push([p, stop.color]);
  });
  let from = list[0][0];
  let to = list[list.length - 1][0];
  const period = to - from;
  if (repeating && period > 1e-4) {
    const first = Math.floor(-from / period);
    const count = Math.ceil((reach - from) / period) - first;
    if (count > 200) return null;
    const one = list;
    list = [];
    for (let k = first; k < first + count; k++) for (const [p, color] of one) list.push([p + k * period, color]);
    from += first * period;
    to = from + count * period;
  }
  const span = Math.max(to - from, 0.02 / Math.max(length, 1e-6));
  return { from, to: from + span, stops: list.map(([p, color]) => [Math.min(1, Math.max(0, (p - from) / span)), color]) };
}
function fillGradient(ctx, gradient, w, h) {
  if (gradient.kind === "linear") {
    let angle = gradient.angle;
    if (gradient.corner) {
      const base = Math.atan2(h, w);
      angle = { tr: base, br: Math.PI - base, bl: Math.PI + base, tl: -base }[gradient.corner] ?? base;
    }
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    const length = Math.abs(w * sin) + Math.abs(h * cos);
    const ramp2 = rampOf(gradient.stops, length, gradient.repeating);
    if (!ramp2) return;
    const x = (t) => w / 2 + sin * length * (t - 0.5);
    const y = (t) => h / 2 - cos * length * (t - 0.5);
    const fill2 = ctx.createLinearGradient(x(ramp2.from), y(ramp2.from), x(ramp2.to), y(ramp2.to));
    for (const [p, color] of ramp2.stops) fill2.addColorStop(p, color);
    ctx.fillStyle = fill2;
    ctx.fillRect(0, 0, w, h);
    return;
  }
  const [cx, cy] = placeOf(gradient.at, w, h);
  const dx = [Math.abs(cx), Math.abs(w - cx)];
  const dy = [Math.abs(cy), Math.abs(h - cy)];
  const pick = gradient.extent.startsWith("closest") ? Math.min : Math.max;
  let rx = pick(...dx);
  let ry = pick(...dy);
  if (gradient.size.length) {
    rx = lengthOf(gradient.size[0], w);
    ry = gradient.size[1] ? lengthOf(gradient.size[1], h) : rx;
  } else if (gradient.circle) rx = ry = gradient.extent.endsWith("corner") ? Math.hypot(rx, ry) : pick(rx, ry);
  else if (gradient.extent.endsWith("corner")) {
    rx *= Math.SQRT2;
    ry *= Math.SQRT2;
  }
  if (rx < 0.01 || ry < 0.01) return;
  const ramp = rampOf(gradient.stops, rx, gradient.repeating, Math.hypot(Math.max(...dx) / rx, Math.max(...dy) / ry));
  if (!ramp) return;
  const inner = Math.max(0, rx * ramp.from);
  const fill = ctx.createRadialGradient(0, 0, inner, 0, 0, Math.max(rx * ramp.to, inner + 1e-3));
  for (const [p, color] of ramp.stops) fill.addColorStop(p, color);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / rx);
  ctx.fillStyle = fill;
  ctx.fillRect(-cx, -cy * rx / ry, w, h * rx / ry);
  ctx.restore();
}
function paintBackgrounds(ctx, style, area, bounds, onStale) {
  const images = imagesOf(style);
  const sizes = splitTop(style.backgroundSize, ",");
  const positions = splitTop(style.backgroundPosition, ",");
  const repeats = splitTop(style.backgroundRepeat, ",");
  for (let n = images.length - 1; n >= 0; n--) {
    const image = images[n];
    if (!image) continue;
    let source = null;
    let tw = area.w;
    let th = area.h;
    if (image.kind === "url") {
      source = imageCopy(image.src);
      if (!isLoaded(source, onStale) || !isClean(source)) continue;
      tw = source.naturalWidth;
      th = source.naturalHeight;
    }
    const size = sizes[n % sizes.length] ?? "auto";
    if (size === "cover" || size === "contain") {
      const k = (size === "cover" ? Math.max : Math.min)(area.w / tw, area.h / th);
      tw *= k;
      th *= k;
    } else {
      const [sw = "auto", sh = "auto"] = splitTop(size, " ");
      const ratio = tw / th;
      if (sw !== "auto") tw = lengthOf(sw, area.w);
      if (sh !== "auto") th = lengthOf(sh, area.h);
      if (source && sw !== "auto" && sh === "auto") th = tw / ratio;
      if (source && sw === "auto" && sh !== "auto") tw = th * ratio;
    }
    if (!(tw >= 0.5 && th >= 0.5)) continue;
    const [ox, oy] = placeOf(positions[n % positions.length] ?? "0% 0%", area.w - tw, area.h - th);
    const repeat = repeats[n % repeats.length] ?? "repeat";
    const [repeatX, repeatY = repeatX] = repeat.split(" ");
    const tilesX = repeat !== "repeat-y" && repeatX !== "no-repeat";
    const tilesY = repeat !== "repeat-x" && repeatY !== "no-repeat";
    const x0 = area.x + ox;
    const y0 = area.y + oy;
    const i0 = tilesX ? Math.floor((bounds.x - x0) / tw) : 0;
    const i1 = tilesX ? Math.floor((bounds.x + bounds.w - x0 - 0.01) / tw) : 0;
    const j0 = tilesY ? Math.floor((bounds.y - y0) / th) : 0;
    const j1 = tilesY ? Math.floor((bounds.y + bounds.h - y0 - 0.01) / th) : 0;
    if ((i1 - i0 + 1) * (j1 - j0 + 1) > 400) continue;
    try {
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          ctx.save();
          ctx.translate(x0 + i * tw, y0 + j * th);
          if (source) ctx.drawImage(source, 0, 0, tw, th);
          else fillGradient(ctx, image, tw, th);
          ctx.restore();
        }
      }
    } catch {
      ctx.restore();
    }
  }
}
function drawText(ctx, node, style, originX, originY, lang, isVisible, range) {
  const raw = node.textContent ?? "";
  let text = raw.replace(/\s+/g, " ").trim();
  if (!text) return;
  range.selectNodeContents(node);
  const lines = [...range.getClientRects()].filter((rect) => rect.width > 0.5);
  if (!lines.some(isVisible)) return;
  const transform = style.textTransform;
  if (transform === "uppercase") text = text.toLocaleUpperCase(lang);
  else if (transform === "lowercase") text = text.toLocaleLowerCase(lang);
  else if (transform === "capitalize") text = text.replace(/(^|\s)(\S)/g, (_, gap, letter) => gap + letter.toUpperCase());
  const rtl = style.direction === "rtl";
  ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  if ("letterSpacing" in ctx) ctx.letterSpacing = style.letterSpacing === "normal" ? "0px" : style.letterSpacing;
  ctx.direction = rtl ? "rtl" : "ltr";
  ctx.textAlign = "left";
  ctx.fillStyle = style.color;
  ctx.textBaseline = "alphabetic";
  const metrics = ctx.measureText("Hg\u0130\u015F");
  const ascent = metrics.fontBoundingBoxAscent;
  const descent = metrics.fontBoundingBoxDescent;
  const space = ctx.measureText(" ").width;
  const words = text.split(" ");
  let next = 0;
  lines.forEach((rect, i) => {
    let line = "";
    if (i === lines.length - 1) line = words.slice(next).join(" ");
    else {
      while (next < words.length) {
        const candidate = line ? `${line} ${words[next]}` : words[next];
        if (line && ctx.measureText(candidate).width > rect.width + 1) break;
        line = candidate;
        next++;
      }
    }
    if (!line || !isVisible(rect)) return;
    const lead = i === 0 && !rtl && /^\s/.test(raw) && rect.width - ctx.measureText(line).width > space * 0.5 ? space : 0;
    const baseline = rect.top - originY + (rect.height - (ascent + descent)) / 2 + ascent;
    ctx.fillText(line, rect.left - originX + lead, baseline);
  });
}
let scratch;
function blurBackdrop(ctx, box, radius, blurPx) {
  const matrix = ctx.getTransform();
  const scale = matrix.a;
  const scaleY = matrix.d;
  const left = Math.max(0, Math.floor(box.x * scale + matrix.e));
  const top = Math.max(0, Math.floor(box.y * scaleY + matrix.f));
  const w = Math.min(ctx.canvas.width, Math.ceil((box.x + box.w) * scale + matrix.e)) - left;
  const h = Math.min(ctx.canvas.height, Math.ceil((box.y + box.h) * scaleY + matrix.f)) - top;
  if (w < 1 || h < 1) return;
  const pad = Math.ceil(blurPx * scale * 3);
  scratch ??= document.createElement("canvas");
  scratch.width = w + 2 * pad;
  scratch.height = h + 2 * pad;
  const copy = scratch.getContext("2d");
  if (!copy) return;
  copy.imageSmoothingEnabled = false;
  copy.drawImage(ctx.canvas, left, top, w, h, pad, pad, w, h);
  copy.drawImage(scratch, pad, pad, 1, h, 0, pad, pad, h);
  copy.drawImage(scratch, pad + w - 1, pad, 1, h, pad + w, pad, pad, h);
  copy.drawImage(scratch, 0, pad, w + 2 * pad, 1, 0, 0, w + 2 * pad, pad);
  copy.drawImage(scratch, 0, pad + h - 1, w + 2 * pad, 1, 0, pad + h, w + 2 * pad, pad);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(box.x, box.y, box.w, box.h, radius);
  ctx.clip();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.clearRect(left, top, w, h);
  ctx.filter = `blur(${blurPx * scale}px)`;
  ctx.drawImage(scratch, left - pad, top - pad);
  ctx.restore();
}
function maskOf(style, box) {
  const value = style.maskImage || style.webkitMaskImage;
  if (!value || value === "none" || !value.includes("gradient(")) return null;
  if (splitTop(value, ",").length !== 1) return null;
  const size = style.maskSize || "auto";
  const place = style.maskPosition || "0% 0%";
  if (size !== "auto" && size !== "auto auto" || !/^(0%|0px) (0%|0px)$/.test(place)) return null;
  const sideways = /gradient\(\s*(to\s+(left|right)\s*,|(90|270|-90)deg)/.test(value);
  const span = sideways ? box.w : box.h;
  const text = value.replace(/calc\(\s*(-?[\d.]+)%\s*([+-])\s*([\d.]+)px\s*\)/g, (_, share, sign, px) => `${span * Number(share) / 100 + (sign === "-" ? -1 : 1) * Number(px)}px`);
  if (text.includes("calc(")) return null;
  const image = parseImage(text, style.color);
  return image && image.kind !== "url" ? image : null;
}
const maskScratch = [];
let maskDepth = 0;
function paintMasked(ctx, box, mask, paint) {
  const matrix = ctx.getTransform();
  const left = Math.max(0, Math.floor(box.x * matrix.a + matrix.e));
  const top = Math.max(0, Math.floor(box.y * matrix.d + matrix.f));
  const w = Math.min(ctx.canvas.width, Math.ceil((box.x + box.w) * matrix.a + matrix.e)) - left;
  const h = Math.min(ctx.canvas.height, Math.ceil((box.y + box.h) * matrix.d + matrix.f)) - top;
  if (w < 1 || h < 1) return;
  const pair = maskScratch[maskDepth] ??= [document.createElement("canvas"), document.createElement("canvas")];
  const contexts = pair.map((canvas) => {
    canvas.width = w;
    canvas.height = h;
    return canvas.getContext("2d");
  });
  const [before, after] = contexts;
  if (!before || !after) return void paint();
  before.drawImage(ctx.canvas, left, top, w, h, 0, 0, w, h);
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x, box.y, box.w, box.h);
  ctx.clip();
  maskDepth++;
  try {
    paint();
  } finally {
    maskDepth--;
    ctx.restore();
  }
  after.drawImage(ctx.canvas, left, top, w, h, 0, 0, w, h);
  try {
    for (const [side, mode] of [
      [before, "destination-out"],
      [after, "destination-in"]
    ]) {
      side.globalCompositeOperation = mode;
      side.setTransform(matrix.a, 0, 0, matrix.d, matrix.e - left + box.x * matrix.a, matrix.f - top + box.y * matrix.d);
      fillGradient(side, mask, box.w, box.h);
      side.setTransform(1, 0, 0, 1, 0, 0);
      side.globalCompositeOperation = "source-over";
    }
  } catch {
    return;
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.filter = "none";
  ctx.clearRect(left, top, w, h);
  ctx.drawImage(pair[0], left, top);
  ctx.globalCompositeOperation = "lighter";
  ctx.drawImage(pair[1], left, top);
  ctx.restore();
}
function layerOf(style, inFlexOrGrid) {
  const positioned = style.position !== "static";
  const z = (positioned || inFlexOrGrid) && style.zIndex !== "auto" ? parseInt(style.zIndex, 10) || 0 : 0;
  if (z) return [z < 0 ? 0 : 3, z];
  const stacks = positioned || style.opacity !== "1" || style.transform !== "none" || style.filter !== "none" || style.isolation === "isolate" || (style.backdropFilter || "none") !== "none";
  return [stacks ? 2 : 1, 0];
}
function clipShape(value, box) {
  if (!value || value === "none") return null;
  const path = /^path\((?:[a-z-]+\s*,\s*)?["'](.*)["']\)$/s.exec(value);
  if (path) {
    const shape2 = new Path2D();
    shape2.addPath(new Path2D(path[1]), new DOMMatrix().translate(box.x, box.y));
    return shape2;
  }
  const inset = /^inset\((.*)\)$/s.exec(value);
  if (!inset) return null;
  const [sides, round = ""] = inset[1].split(/\s+round\s+/);
  const length = (token, of) => token.endsWith("%") ? parseFloat(token) / 100 * of : parseFloat(token) || 0;
  const t = sides.trim().split(/\s+/);
  const top = length(t[0], box.h);
  const right = length(t[1] ?? t[0], box.w);
  const bottom = length(t[2] ?? t[0], box.h);
  const left = length(t[3] ?? t[1] ?? t[0], box.w);
  const w = Math.max(0, box.w - left - right);
  const h = Math.max(0, box.h - top - bottom);
  const shape = new Path2D();
  shape.roundRect(box.x + left, box.y + top, w, h, Math.min(round ? length(round.trim().split(/\s+/)[0], Math.min(w, h)) : 0, w / 2, h / 2));
  return shape;
}
const SIDES = ["Top", "Right", "Bottom", "Left"];
const past = (p, q) => [2 * p[0] - q[0], 2 * p[1] - q[1]];
const isEmpty = (rect) => rect.width <= 0 || rect.height <= 0 || rect.width <= 1 && rect.height <= 1;
let locale;
function localeOf(lang) {
  if (locale?.of === lang) return locale.is;
  let is;
  try {
    is = Intl.getCanonicalLocales(lang)[0];
  } catch {
  }
  locale = { of: lang, is };
  return is;
}
// Fromm: the lists of the page (#timeline, and the cards' own box in the channel and Replay lists) hold hundreds of rows
// that lie in order down the page: the ones that can touch the region are looked up instead of measuring them all (the
// lightness under a button is read as the page scrolls: 5-6ms each time with 150 cards, all of it here).
const ROWS = "#timeline,.replay-grid";
const MANY = 24;
const SIDE = 12;
function rowsIn(list, region) {
  const all = list.children;
  // (A hidden row lies nowhere: the next one that lies somewhere tells for it.)
  const from = (i) => {
    for (; i < all.length; i++) {
      const rect = all[i].getBoundingClientRect();
      if (rect.width || rect.height) return [i, rect];
    }
    return null;
  };
  let a = 0;
  let b = all.length;
  while (a < b) {
    const m = a + b >> 1;
    const row = from(m);
    if (!row || row[1].bottom > region.top) b = m;
    else a = row[0] + 1;
  }
  // (Cards side by side end at different heights: a few before it may still reach in. Those that do not are left out as ever.)
  const rows = [];
  for (let row = from(Math.max(0, a - SIDE)); row && row[1].top < region.bottom; row = from(row[0] + 1)) rows.push(all[row[0]]);
  return rows;
}
function drawDom(ctx, root, options) {
  arm();
  const { origin, region, pinnedIn, skip, onStale, cacheKey = document.documentElement.className, found } = options;
  const originX = origin.left;
  const originY = origin.top;
  const deferred = [];
  const intersects = (rect) => !region || rect.right > region.left && rect.left < region.right && rect.bottom > region.top && rect.top < region.bottom;
  const lang = localeOf(document.documentElement.lang);
  const range = document.createRange();
  const walk = (element, parentOpacity, isDeferred = false, style = getComputedStyle(element), measured) => {
    if (skip?.(element)) return;
    if (style.display === "none" || style.visibility === "hidden") return;
    const opacity = parentOpacity * Number(style.opacity);
    if (opacity < 0.01) return;
    if (!isDeferred && element !== root && (style.position === "fixed" || style.position === "sticky")) {
      deferred.push({ element, opacity: parentOpacity });
      found?.pinned.push(element);
      return;
    }
    const drawChildren = () => {
      const inFlexOrGrid = /flex|grid/.test(style.display);
      const children = [];
      if (style.contentVisibility === "hidden") return;
      const summary = element instanceof HTMLDetailsElement && !element.open ? element.querySelector(":scope > summary") : void 0;
      for (const node of region && element.childElementCount > MANY && element.matches(ROWS) ? rowsIn(element, region) : element.childNodes) {
        if (summary !== void 0 && node !== summary) continue;
        if (!(node instanceof Element)) {
          children.push({ node, childStyle: null, layer: 1, z: 0 });
          continue;
        }
        const childStyle = getComputedStyle(node);
        let rect2;
        if (childStyle.position !== "fixed" && childStyle.position !== "sticky" && childStyle.display !== "contents") {
          rect2 = node.getBoundingClientRect();
          if (isEmpty(rect2) || !intersects(rect2)) continue;
        }
        const [layer, z] = layerOf(childStyle, inFlexOrGrid);
        children.push({ node, childStyle, layer, z, rect: rect2 });
      }
      children.sort((a, b) => a.layer - b.layer || a.z - b.z);
      for (const { node, childStyle, rect: rect2 } of children) {
        if (childStyle) walk(node, opacity, false, childStyle, rect2);
        else if (node.nodeType === Node.TEXT_NODE) {
          ctx.globalAlpha = opacity;
          drawText(ctx, node, style, originX, originY, lang, intersects, range);
        }
      }
    };
    if (style.display === "contents") {
      drawChildren();
      return;
    }
    const rect = measured ?? element.getBoundingClientRect();
    if (isEmpty(rect) || !intersects(rect)) return;
    if (found) {
      if (isDeferred) found.touched = true;
      else if (!found.loose) {
        const inline = element.style;
        found.loose = style.animationName !== "none" || style.backgroundImage !== "none" && style.backgroundAttachment.includes("fixed") || !!inline && !!(inline.transform || inline.translate || inline.rotate || inline.scale);
      }
    }
    const box = { x: rect.left - originX, y: rect.top - originY, w: rect.width, h: rect.height };
    const shape = clipShape(style.clipPath, box);
    if (shape) {
      ctx.save();
      ctx.clip(shape);
    }
    try {
      const mask = maskOf(style, box);
      if (mask) paintMasked(ctx, box, mask, () => paintBox(element, style, rect, box, opacity, drawChildren));
      else paintBox(element, style, rect, box, opacity, drawChildren);
    } finally {
      if (shape) ctx.restore();
    }
  };
  const paintBox = (element, style, rect, box, opacity, drawChildren) => {
    const radius = radiusOf(style, rect.width, rect.height);
    const backdropBlur = /blur\(([\d.]+)px\)/.exec(style.backdropFilter);
    if (backdropBlur) blurBackdrop(ctx, box, radius, Number(backdropBlur[1]));
    ctx.globalAlpha = opacity;
    const hasBox = style.backgroundClip !== "text";
    if (hasBox && isVisibleColor(style.backgroundColor)) {
      ctx.beginPath();
      ctx.roundRect(box.x, box.y, box.w, box.h, radius);
      ctx.fillStyle = style.backgroundColor;
      ctx.fill();
    }
    if (hasBox && style.backgroundImage !== "none") {
      const bounds = { ...box };
      if (region) {
        bounds.x = Math.max(box.x, region.left - originX);
        bounds.y = Math.max(box.y, region.top - originY);
        bounds.w = Math.min(box.x + box.w, region.right - originX) - bounds.x;
        bounds.h = Math.min(box.y + box.h, region.bottom - originY) - bounds.y;
      }
      const area = style.backgroundAttachment.includes("fixed") ? { x: -originX, y: -originY, w: innerWidth, h: innerHeight } : box;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(box.x, box.y, box.w, box.h, radius);
      ctx.clip();
      paintBackgrounds(ctx, style, area, bounds, onStale);
      ctx.restore();
    }
    if (style.borderWidth !== "0px") {
      const sides = SIDES.map((side) => ({ width: parseFloat(style[`border${side}Width`]) || 0, line: style[`border${side}Style`], color: style[`border${side}Color`] }));
      const [top, right, bottom, left] = sides.map((side) => side.width);
      const even = sides.every((side) => side.width === top && side.line === sides[0].line && side.color === sides[0].color);
      const outer = [[box.x, box.y], [box.x + box.w, box.y], [box.x + box.w, box.y + box.h], [box.x, box.y + box.h]];
      const inner = [[box.x + left, box.y + top], [box.x + box.w - right, box.y + top], [box.x + box.w - right, box.y + box.h - bottom], [box.x + left, box.y + box.h - bottom]];
      sides.forEach(({ width, line, color }, i) => {
        if (!(width > 0) || line === "none" || !isVisibleColor(color) || even && i > 0) return;
        ctx.save();
        ctx.beginPath();
        if (even) ctx.roundRect(box.x + width / 2, box.y + width / 2, box.w - width, box.h - width, insetRadius(radius, width / 2));
        else {
          const [a, b, c, d] = [outer[i], outer[(i + 1) % 4], inner[(i + 1) % 4], inner[i]];
          if (isRounded(radius)) {
            ctx.roundRect(box.x, box.y, box.w, box.h, radius);
            ctx.clip();
            ctx.beginPath();
          }
          for (const [x, y] of [past(a, d), past(b, c), past(c, b), past(d, a)]) ctx.lineTo(x, y);
          ctx.clip();
          ctx.beginPath();
          const from = [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2];
          const to = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2];
          ctx.moveTo(...past(from, to));
          ctx.lineTo(...past(to, from));
        }
        ctx.lineWidth = width;
        ctx.strokeStyle = color;
        ctx.setLineDash(line === "dashed" ? [4, 3] : []);
        ctx.stroke();
        ctx.restore();
      });
    }
    if (element instanceof SVGSVGElement) {
      drawSvg(ctx, element, style.color, box, onStale, cacheKey);
      return;
    }
    if (element instanceof HTMLCanvasElement) {
      // Fromm: the list's canvas (js/web-canvas-stage.js), moved on and not redrawn yet, holds its old stretch of the page.
      if (element.width && element.height && isClean(element)) ctx.drawImage(element, box.x, box.y + (element.pictureOff || 0), box.w, box.h);
      return;
    }
    if (element instanceof HTMLImageElement) {
      const src = element.currentSrc || element.src;
      if (!src) return;
      const image = element.complete && element.naturalWidth && isClean(element, src) ? element : imageCopy(src);
      if (isLoaded(image, onStale) && isClean(image, src)) drawFitted(ctx, image, image.naturalWidth, image.naturalHeight, box, radius, style, onStale);
      return;
    }
    if (element instanceof HTMLVideoElement) {
      // Fromm: a video that has not played shows its poster, and a frame of a video loaded without CORS
      // (no crossorigin attribute, as the site's) cannot be drawn: draw the poster, through a CORS copy
      // as an image is (the media server allows it). Without either, what is under the video shows.
      const frame = element.readyState >= 2 && element.videoWidth && isClean(element, element.currentSrc);
      const poster = element.poster && (!frame || element.paused && element.played.length === 0) ? imageCopy(element.poster) : null;
      if (poster) {
        if (isLoaded(poster, onStale) && isClean(poster, element.poster)) drawFitted(ctx, poster, poster.naturalWidth, poster.naturalHeight, box, radius, style, onStale);
      } else if (frame) drawFitted(ctx, element, element.videoWidth, element.videoHeight, box, radius, style);
      return;
    }
    const clips = element !== root && style.overflow !== "visible" && element !== document.body && element !== document.documentElement;
    if (clips) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(box.x, box.y, box.w, box.h, radius);
      ctx.clip();
    }
    drawChildren();
    if (clips) ctx.restore();
  };
  walk(root, 1);
  for (let i = 0; i < deferred.length; i++) {
    if (pinnedIn) {
      const rect = deferred[i].element.getBoundingClientRect();
      if (!(rect.right > pinnedIn.left && rect.left < pinnedIn.right && rect.bottom > pinnedIn.top && rect.top < pinnedIn.bottom)) continue;
    }
    walk(deferred[i].element, deferred[i].opacity, true);
  }
  ctx.globalAlpha = 1;
}
function drawAround(ctx, root, box, reach, options) {
  arm();
  drawDom(ctx, root, {
    ...options,
    origin: box,
    region: { left: box.left - reach, top: box.top - reach, right: box.left + box.width + reach, bottom: box.top + box.height + reach }
  });
}
// Fromm: for tests and measurements: the small copies' counters and switch (off: draw photos as they are),
// and a photo's copy.
const smallCopies = { stats: SMALL, copyOf: (src) => smalls.get(src) || null, get armed() { return armed; } };
export {
  drawAround,
  drawDom,
  smallCopies
};
