/* PC: a list stays light however far it has been scrolled (전체 대화, 사진, 영상, 음성, 미디어, and the channel and Replay lists).
 *
 * User report 2026-12-22: photo tabs get stiffer as photos pile up. Two causes, both measured:
 * 1. Rows are only ever added while the page scrolls. The browser goes through all of them for every frame, also the
 *    ones far out of the window (240 cards: 2.0s of its own work for 20 wheel steps, 1440 cards: 5.7s).
 * 2. A photo without a thumbnail is shown from its original: large to unpack and to hand to the graphics card (with the list
 *    drawn by a canvas, web-canvas-stage.js, on the main thread: a 12-megapixel photo up to 52ms, a small one 4ms).
 */
const PC = matchMedia('(min-width:701px) and (hover:hover) and (pointer:fine)');
const timeline = document.querySelector('#timeline');

/* 1. Rows far from the window keep their exact height and the browser skips what is in them (css/conversation.css
 * .list-far: a card's height goes on following its width, a chat row's is the one it had). They are whole again well
 * before they, or the list's canvas (up to 1.5 windows ahead), come near: no row shows up empty, and nothing on the
 * page moves. */
const KEEP = 2.5; // windows above and below the one in view
/* Rows of words count as 80px until they come within 1.5 windows (index.html .msg), and going up a conversation one of them took its
 * own height at nearly every step: the page moved by the difference each time, and the top bar's glass, which shows the list
 * under it, came a frame late (user report 2026-12-26). They take it here instead, for half a window of them at a time
 * (.list-near), and keep it afterwards (css/conversation.css). */
let rows = [], words = [], tall = new Set(), open = new Set(), changed = true, waiting = false, at = NaN, width = 0, frame = 0, rest = 0;

// The channel and Replay lists keep their cards in a box of their own (user report 2026-12-28: that tab alone stutters).
const CARD = '.media-card,.replay-card', GRID = ':scope>.replay-list-shell .replay-grid';
const whole = (row) => { row.classList.remove('list-far'); row.style.removeProperty('--list-far-h'); };
// A chat row's height is known once its pictures are there; a card's never depends on them. What plays is left alone.
const settled = (row) => {
  const chat = !row.matches(CARD);
  for (const el of row.querySelectorAll('img,video,audio')) {
    if (el.localName === 'img') { if (chat && !el.complete) return false; }
    else if (!el.paused || (chat && el.localName === 'video' && el.preload !== 'none' && !el.readyState && !el.error)) return false;
  }
  return true;
};
// Of a card only the part under its photo: the photo's part is a fixed share of the card's width.
const height = (row) => {
  const h = row.getBoundingClientRect().height, photo = row.matches(CARD) && row.querySelector(':scope>:is(.thumb,.replay-thumb)');
  return photo && h ? h - photo.getBoundingClientRect().height - 2 : h;
};
// The loading gloss of a photo and the spinner at the end of the list never end by themselves, and one of them out of
// the window kept the browser at work for as long as the tab was open (css/conversation.css .list-unseen).
const SHINE = '.thumb,.infinite-sentinel';
const shining = typeof IntersectionObserver !== 'function' ? null : new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    const still = target.classList.contains('media-ready'); // the photo is there: nothing moves any more
    target.classList.toggle('list-unseen', PC.matches && !still && !isIntersecting);
    if (still) shining.unobserve(target);
  }
});
const shines = (nodes, each) => { for (const n of nodes) if (n.nodeType === 1) { if (n.matches(SHINE)) each(n); for (const el of n.querySelectorAll(SHINE)) each(el); } };
const shone = (records) => { for (const r of records) { shines(r.addedNodes, (el) => shining.observe(el)); shines(r.removedNodes, (el) => { if (!el.isConnected) shining.unobserve(el); }); } };

// The first row (they lie in order down the page) of which `test` is true.
const first = (rows, test) => { let a = 0, b = rows.length; while (a < b) { const m = (a + b) >> 1; if (test(rows[m].getBoundingClientRect())) b = m; else a = m + 1; } return a; };

function sort() {
  frame = 0;
  if (!PC.matches) return;
  if (changed) {
    changed = false;
    rows = [...(timeline.querySelector(GRID) || timeline).children].filter((el) => el.matches(CARD + ',.chat-rich-message'));
    open = new Set(rows.filter((row) => !row.classList.contains('list-far')));
    words = [...timeline.children].filter((el) => el.matches('.msg:not(.chat-rich-message,.arriving)'));
  }
  at = scrollY;
  const reach = innerHeight * KEEP, within = (list) => list.slice(first(list, (r) => r.bottom > -reach), first(list, (r) => r.top >= innerHeight + reach));
  const said = new Set(within(words));
  if (!rows.length) { heights(said); return; }
  const ahead = !!window.FrommCanvasStage?.glass;
  const near = new Set(within(rows)), leave = [];
  waiting = false;
  for (const row of open) if (!near.has(row)) {
    if (settled(row)) leave.push([row, height(row)]);
    else waiting = true; // looked at again when a picture has loaded
  }
  for (const row of near) {
    if (!open.has(row)) { whole(row); open.add(row); }
    // A card's photo is asked for now (without this only once the browser or the canvas has come near it) and its copy is ready in time.
    const photo = ahead ? row.querySelector('.gallery-image[loading="lazy"],.replay-thumb>img[data-video-thumb]') : null;
    if (photo?.dataset.videoThumb) window.loadVideoListThumbnail?.(photo, false); // (the channel and Replay lists: index.html)
    else if (photo) photo.loading = 'eager';
  }
  for (const [row, h] of leave) if (h > 0) {
    row.style.setProperty('--list-far-h', h + 'px');
    row.classList.add('list-far');
    open.delete(row);
  }
  heights(said);
}
// The rows of words near the window: laid out, at their own height.
function heights(near) {
  for (const row of tall) if (!near.has(row)) row.classList.remove('list-near');
  const more = [...near].filter((row) => !row.classList.contains('list-near')), lay = () => { for (const row of more) row.classList.add('list-near'); };
  tall = near;
  if (!more.length) return;
  // Only what these heights moved is part of the place looked at: a move from before that the page catches up with here (the list was
  // drawn anew and ends sooner) is looked at with its scroll event, or the rows at the new place would stay as they are.
  if (window.FrommViewState?.steady) at += FrommViewState.steady(lay); else lay();
}
const plan = () => { if (!frame && !rest) frame = requestAnimationFrame(sort); };
// The page has just moved itself (a date chosen, a tab opened again): the list's canvas can be drawn before the scroll event comes, and
// the cards there would be drawn as they are far away, without their photos. (Cards keep their height, so nothing moves.)
const jumped = () => {
  if (!PC.matches || changed || rest || !rows[0]?.matches(CARD) || Math.abs(scrollY - at) < innerHeight / 2) return;
  cancelAnimationFrame(frame);
  sort();
};
// Another width gives a chat row another height: these are whole while it changes.
const remeasure = () => {
  for (const row of timeline.querySelectorAll(':scope>.chat-rich-message.list-far')) whole(row);
  changed = true;
  clearTimeout(rest);
  rest = setTimeout(() => { rest = 0; plan(); }, 300);
};

/* 2. The list shows a copy of a large original, about one and a half times the size it is shown at, made off the main
 * thread. The viewer and every download use the original as before, and a right click puts it back first, so the
 * browser's own menu (save, copy, open) gets the original. Thumbnails and small photos are shown as they are. */
const PHOTO = '.media-card .gallery-image,.media-wrap>img,.replay-card>.replay-thumb>img';
const LARGE = 1.2e6, SHARP = 1.5, KEPT = 400, WAIT = 4000, AT_HAND = 3;
// The photo has just loaded: this reads it from the browser's cache. Moving pictures (GIF, WebP) would stand still.
const WORKER = `onmessage = async ({ data: { id, src, w, h } }) => {
  try {
    const answer = await fetch(src, { cache: 'force-cache', credentials: 'same-origin' }), blob = await answer.blob();
    if (!answer.ok || !/^image\\/(jpeg|png)$/.test(blob.type)) throw 0;
    const bitmap = await createImageBitmap(blob, { resizeWidth: w, resizeHeight: h, resizeQuality: 'medium' });
    const canvas = new OffscreenCanvas(w, h);
    canvas.getContext('2d').drawImage(bitmap, 0, 0); bitmap.close();
    postMessage({ id, copy: await canvas.convertToBlob(blob.type === 'image/png' ? { type: 'image/webp', quality: .92 } : { type: 'image/jpeg', quality: .92 }) });
  } catch { postMessage({ id }); }
};`;
const copies = new Map(), queue = [], answers = new Map(), stats = { made: 0, reused: 0, late: 0, failed: 0 };
let workers = null, next = 1, moved = -1e9, step = -1e9;

function crew() {
  if (workers) return workers;
  workers = [];
  try {
    const url = URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' }));
    for (let i = Math.min(3, Math.max(1, navigator.hardwareConcurrency >> 1)); i > 0; i--) {
      const jobs = new Set(), worker = new Worker(url);
      worker.onmessage = (e) => answers.get(e.data.id)?.(e.data.copy);
      workers.push({ worker, jobs });
    }
  } catch { /* no workers here: originals, as before */ }
  return workers;
}
const away = (img) => { const r = img.getBoundingClientRect(); return Math.abs(r.top + r.height / 2 - innerHeight / 2); };
// Each worker has the next few at hand (it need not wait for a busy page), the ones nearest to the middle of the window first.
function work() {
  for (let i = queue.length - 1; i >= 0; i--) if (!queue[i].img.isConnected) queue.splice(i, 1)[0].done(null);
  const free = () => workers.reduce((a, b) => b.jobs.size < a.jobs.size ? b : a);
  if (!queue.length || free().jobs.size >= AT_HAND) return;
  for (const job of queue) job.away = away(job.img);
  queue.sort((a, b) => a.away - b.away);
  while (queue.length && free().jobs.size < AT_HAND) {
    const { src, w, h, done, late } = queue.shift(), { worker, jobs } = free(), id = next++;
    // Nobody waits longer than this, but a copy that comes later is still used (the first ones, on a slow computer).
    const clock = setTimeout(() => { stats.late++; jobs.delete(id); late(); work(); }, WAIT);
    jobs.add(id);
    answers.set(id, (copy) => { clearTimeout(clock); answers.delete(id); jobs.delete(id); done(copy || null); work(); });
    worker.postMessage({ id, src, w, h });
  }
}
const shrink = (img, src, w, h, late) => crew().length ? new Promise((done) => { queue.push({ img, src, w, h, done, late }); work(); }) : null;
function keep(src, copy, k, img) {
  const url = URL.createObjectURL(copy), old = copies.get(src);
  if (old && !old.img.deref()?.isConnected) URL.revokeObjectURL(old.url);
  copies.delete(src);
  copies.set(src, { url, k, img: new WeakRef(img) });
  if (copies.size > KEPT) for (const [from, entry] of copies) {
    if (copies.size <= KEPT) break;
    if (entry.img.deref()?.isConnected) continue; // still shown
    URL.revokeObjectURL(entry.url);
    copies.delete(from);
  }
  return url;
}
// The moving gloss of an empty card redraws the list's canvas on every frame: it rests while a copy is being made.
const shimmer = (img, on) => { const { style } = img.parentElement; if (on) style.removeProperty('animation-play-state'); else style.setProperty('animation-play-state', 'paused', 'important'); };
// A large original shown for want of its copy is drawn only once it is in the window: the canvas is drawn ahead, and unpacking those out
// of view with it held a slow computer up for 0.7s instead of 0.3s (css/conversation.css .media-card>.thumb).
const inViewOnly = (img, on) => { img.parentElement.style.contentVisibility = on ? 'auto' : ''; };
async function loaded(e) {
  const img = e.target;
  if (waiting) plan();
  if (!(img instanceof HTMLImageElement) || !img.matches(PHOTO)) return;
  const card = !!img.closest(CARD), src = img.src;
  if (img.dataset.smallOf) { // the copy is there
    img.style.removeProperty('visibility');
    shimmer(img, true);
    if (card) inViewOnly(img, false);
    else e.stopImmediatePropagation(); // the chat has the original's size already
    return;
  }
  if (img.dataset.photoWhole !== undefined) { img.style.removeProperty('background'); return; }
  const nw = img.naturalWidth, nh = img.naturalHeight;
  if (!window.FrommCanvasStage?.glass || !/^https?:/.test(src) || img.crossOrigin === null || nw * nh < LARGE) return;
  const box = img.getBoundingClientRect(), k = Math.max(box.width / nw, box.height / nh) * devicePixelRatio * SHARP;
  if (!(k > 0 && k < 0.6)) return;
  // In view with the page at rest it shows at once, as before, and the copy takes its place later. Else it is not drawn
  // until the copy is there: drawing it once is what costs. (A card's photo fades in with its load event.)
  let now = box.bottom > 0 && box.top < innerHeight && performance.now() - moved > 400;
  if (!now) {
    img.style.visibility = 'hidden';
    if (card) { e.stopImmediatePropagation(); shimmer(img, false); }
  }
  const show = () => { // the original, as before
    img.style.removeProperty('visibility');
    shimmer(img, true);
    if (card) inViewOnly(img, true);
    if (card && !now && img.src === src) img.onload?.();
    now = true;
  };
  let url = '';
  const made = copies.get(src);
  if (made && made.k > k * 0.75) { stats.reused++; made.img = new WeakRef(img); url = made.url; } // (another tab may show it larger)
  else {
    const copy = await shrink(img, src, Math.max(1, Math.round(nw * k)), Math.max(1, Math.round(nh * k)), () => { if (img.src === src) show(); });
    if (copy) { stats.made++; url = keep(src, copy, k, img); } else if (img.isConnected) stats.failed++; // (else the list has moved on: no copy was needed)
  }
  // Loaded beforehand, the copy takes over within one frame.
  if (now && url) { const copy = new Image(); copy.src = url; await copy.decode().catch(() => {}); }
  if (!img.isConnected || img.src !== src || !url || img.dataset.photoWhole !== undefined) { // another picture by now, or no copy
    show();
    return;
  }
  img.dataset.smallOf = src;
  img.loading = 'eager';
  img.src = url;
}
function original(e) {
  const img = e.target;
  if ((e.type === 'pointerdown' && e.button !== 2) || !(img instanceof HTMLImageElement) || !img.matches(PHOTO)) return;
  const { smallOf } = img.dataset;
  if (!smallOf) { img.dataset.photoWhole = ''; return; } // the original is shown: no copy from now on
  img.style.background = `url("${img.src}") center/cover`; // the copy stays in sight until the original is there
  delete img.dataset.smallOf;
  img.dataset.photoWhole = '';
  img.src = smallOf;
}

if (timeline) {
  addEventListener('scroll', () => {
    // One step alone is the page taking its place (a tab opened, a date chosen), not somebody scrolling.
    const now = performance.now(); if (now - step < 400) moved = now; step = now;
    if (!(Math.abs(scrollY - at) < innerHeight / 2)) plan();
  }, { passive: true });
  // (The channel and Replay lists: more cards, or another order, inside the box.)
  const list = (r) => r.target === timeline || r.target.matches('.video-list-content,.replay-grid');
  new MutationObserver((records) => { if (records.some(list)) { changed = true; plan(); } }).observe(timeline, { childList: true, subtree: true });
  if (shining) {
    shines([timeline], (el) => shining.observe(el));
    new MutationObserver(shone).observe(timeline, { childList: true, subtree: true });
  }
  new ResizeObserver(() => { const w = timeline.clientWidth; if (w !== width) { width = w; remeasure(); } }).observe(timeline);
  PC.addEventListener('change', () => { if (!PC.matches) for (const row of timeline.querySelectorAll('.list-far')) whole(row); remeasure(); });
  timeline.addEventListener('load', loaded, true);
  for (const type of ['pointerdown', 'contextmenu']) timeline.addEventListener(type, original, true);
}
window.FrommLongLists = { jumped, report: () => ({ rows: rows.length, whole: open.size, copies: copies.size, ...stats }) };
