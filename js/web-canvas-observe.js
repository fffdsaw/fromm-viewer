/* PC, for web-canvas-stage.js: the page's "is it near the screen?" watchers keep working while the canvas draws the list.
 *
 * The page watches list items with IntersectionObserver against the window, often with a margin (older chat
 * messages are added while their marker is still 1800px above the screen; photos and players start early).
 * With HTML-in-Canvas on (web-canvas-stage.js) the list sits in a box that cuts off everything outside it, so a
 * margin that reaches past the box would never count. The box reaches some way above and below the window (a watcher
 * with no margin or a small one works as it is), or, pinned, is as tall as the window.
 *
 * While an item is inside that box, a watcher whose margin reaches past it measures the item against the box instead,
 * with the same margin and thresholds. With the taller box it hears of an item up to a window earlier than without
 * the canvas (those margins load things ahead; none looks again at how near the item is); with the pinned one just as
 * without. Elsewhere, and with the canvas off, it is the browser's own. web-canvas-stage.js sends 'fromm-canvas-stage'
 * when the list moves in or out of the box, or the box is pinned or let go. Loaded before any other script, so every
 * watcher the page makes is one of these.
 *
 * Where the canvas cannot be on (phones and tablets, browsers without HTML-in-Canvas) or is switched off
 * (`fromm.canvasStage.v1` 'off'), nothing is replaced and web-canvas-stage.js stays off.
 */
(() => {
  const Native = window.IntersectionObserver;
  if (typeof Native !== 'function' || !matchMedia('(hover:hover) and (pointer:fine)').matches) return;
  const probe = document.createElement('canvas');
  probe.setAttribute('content', 'drawable');
  if (probe.content !== 'drawable' || !('drawElementImage' in CanvasRenderingContext2D.prototype)) return;
  try { if (localStorage.getItem('fromm.canvasStage.v1') === 'off') return; } catch { return; }
  const BOX = '.canvas-stage-scroll';
  const live = new Set();
  // The taller box reaches at least this far past the window wherever the page goes on (web-canvas-stage.js).
  const REACH = 330;
  // The margins in px (a percentage is of the window, not of the taller box), top, right, bottom, left.
  const px = (margin) => {
    const v = String(margin || '0px').trim().split(/\s+/), all = [v[0], v[1] ?? v[0], v[2] ?? v[0], v[3] ?? v[1] ?? v[0]];
    return all.map((m, i) => Math.round(m.endsWith('%') ? parseFloat(m) / 100 * (i % 2 ? innerWidth : innerHeight) : parseFloat(m) || 0));
  };

  class StageObserver extends Native {
    #callback;
    #options;
    // Made against the window, with a margin; how far that reaches above or below it.
    #window;
    #far;
    #inner = null;
    #innerBox = null;
    // Each target and the box it is measured against (null: the window, as the browser does).
    #where = new Map();

    constructor(callback, options = {}) {
      super((entries) => callback.call(this, entries, this), options);
      this.#callback = callback;
      this.#options = options || {};
      const m = px(this.#options.rootMargin);
      this.#far = Math.max(m[0], m[2]);
      this.#window = (!this.#options.root || this.#options.root === document) && this.#far > 0;
      if (this.#window) {
        // The chat makes a new watcher each time it adds older messages: forget the ones that are gone.
        if (live.size >= 256) for (const ref of live) if (!ref.deref()) live.delete(ref);
        live.add(new WeakRef(this));
      }
    }

    /** The box this target is measured against now; null: the window. */
    #boxOf(target) {
      const box = target instanceof Element ? target.closest(BOX) : null;
      return box && (this.#far > REACH || box.parentElement.classList.contains('pinned')) ? box : null;
    }

    #innerFor(box) {
      if (this.#inner && this.#innerBox === box) return this.#inner;
      this.#inner?.disconnect();
      this.#innerBox = box;
      this.#inner = new Native((entries) => this.#callback.call(this, entries, this), { ...this.#options, root: box, rootMargin: px(this.#options.rootMargin).map((v) => v + 'px').join(' ') });
      return this.#inner;
    }

    #place(target, box) {
      if (box) this.#innerFor(box).observe(target);
      else super.observe(target);
      this.#where.set(target, box);
    }

    observe(target) {
      if (!this.#window) return super.observe(target);
      if (this.#where.has(target)) return;
      this.#place(target, this.#boxOf(target));
    }

    unobserve(target) {
      this.#where.delete(target);
      super.unobserve(target);
      this.#inner?.unobserve(target);
    }

    disconnect() {
      this.#where.clear();
      super.disconnect();
      this.#inner?.disconnect();
      this.#inner = this.#innerBox = null;
    }

    takeRecords() {
      return [...super.takeRecords(), ...(this.#inner ? this.#inner.takeRecords() : [])];
    }

    /** The list moved into or out of the box: measure each target where it now is. */
    reroute() {
      const moved = [];
      for (const [target, was] of this.#where) {
        if (!target.isConnected) { this.#where.delete(target); continue; }
        const box = this.#boxOf(target);
        if (box !== was || box && box !== this.#innerBox) moved.push([target, was, box]);
      }
      for (const [target, was] of moved) {
        if (was) this.#inner?.unobserve(target);
        else super.unobserve(target);
      }
      for (const [target, , box] of moved) this.#place(target, box);
    }
  }

  window.IntersectionObserver = StageObserver;
  window.FrommCanvasObserve = true;
  document.addEventListener('fromm-canvas-stage', () => {
    for (const ref of live) {
      const observer = ref.deref();
      if (observer) observer.reroute();
      else live.delete(ref);
    }
  });
})();
