# Meapri liquid-glass-web

Upstream: https://github.com/Meapri/liquid-glass-web
Revision: 1613f8311dbc31bc2331afcfe51a143c56dd6308 (version 0.1.0), MIT ©2026 Meapri.

Originally built using Node 22, `npm ci --ignore-scripts` and `npm run build:lib` (upstream package-lock.json). Copy ESM `dist/liquid-glass.js` and its `dist/assets/*.js` worker. Source-map comments omitted because debug maps are not shipped. Preserve LICENSE on redistribution.

## PC edge light and scroll edge — 2026-12-03

App-owned CSS/JS (`web-glass-light.js`, `themes.css`), not an engine change.
Glass faces created by `web-glass-controls.js` (except the rail lens) and
`web-clear-controls.js` carry one `.glass-edge-light` span; the header gets one too.
Its inset highlights rest under a top-left light and turn toward a mouse pointer
within 220px. Header droplet buttons use the same variables in their box-shadow.
A fixed `.pc-scroll-edge` band (24px, `blur(5px)` + fade to the page color, z-index
459 under the search dock, header and sidebar) dissolves content under the header
only while the page is scrolled. Glass OFF, forced colors, reduced transparency
and phones keep the previous look; reduced motion keeps the rest light still.
Vendor JS, worker and license are unchanged.

Header glass (same day): with `.glass-light` the PC header face is the theme
tint at 68% over one CSS `blur(18px) saturate(1.4)` backdrop filter. The
page-colored gutter keeps a header-shaped `clip-path` hole, so content shows
only through the header. No SVG displacement pane is used: under an 18px blur a
rim-only displacement is not visible, and the earlier full-pane SVG lens cost
scroll frames. `web-glass-light.js` hit-tests a 12x2 grid beneath the header
(position only, at most every 120ms, not on pointer moves; an opaque layer ends
the look) and sets `data-backdrop="media|page"`. Over photo/video cells light
palettes use a deep tint (theme text mixed with black, 72%) with light text that
passes WCAG AA over white; Classic deepens its own tint. Glass OFF, reduced
transparency, forced colors and phones keep the opaque header.

Shared bar glass (same day, later): the header face and the side rail now use one
colorless material instead of the palette tint: white at 60% (78% over
photo/video) or, on dark glass, `#16171b` at 66% (84%), under one CSS
`blur(20px)` with no saturation boost, the same white rim, rim light and neutral
shadow. The rail glass is `#sidebar::before` (z-index -1) so the rail lens is not
under a new backdrop root; `#sidebar::after` carries the rim light. Light or dark
glass follows this engine's `adaptToBackdrop` rule: Rec. 709 brightness of the
solid CSS backgrounds beneath (no pixels), >=0.55 light, <=0.45 dark, else keep;
one value for both bars (`data-glass-scheme`), so they always match. Photo/video
and playback stages count as media, not brightness. A 2x6 grid under the rail is
added to the 12x2 header grid (36 hit tests per pass, still at most every 120ms).

## Convex edge material — 2026-11-24

The app wrapper opts existing optical controls, the Channel menu and the save result card into a rounded convex bevel. `assets/convex-edge.js` generates a lossless signed-distance map in the existing worker or its main-thread fallback. The ESM bundle normalizes the neutral vector, caps sampling shift to the bevel width and preserves the SDK's filter lifecycle, RGB paths and live morph strength. The same backdrop supplies the flat centre and the displaced edge. The optional specular map paints only the outer rim. Existing fixed-action and sidebar drag profiles still use their dedicated materials. Reapply the ESM and worker integration when updating the pinned vendor files.

## Scoped Glow ME integration — 2026-11-18

This supersedes the older global-control and always-visible selection policies
below for the six collection list headers and their specified media actions.
Ordinary header/selection/thumbnail download/play/compact-player buttons use
immediate CSS droplets with no SDK instance or optical preference binding.
Existing unrelated working rail/settings/native materials are preserved.

The expanded Channel content menu uses the pinned `LiquidMenu` public
open/close/toggle/destroy interface and actual shared `LiquidGlass` material.
Only its decorative surface morphs; native menu items/hit boxes never scale.
Its shared preference values and official `scheme:'adaptive'` use the SDK's
three-point computed solid-background heuristic (`syncToBackdrop()` on app
theme changes), not image/video pixel reads,
screen capture or a new adaptive engine. Complex backdrop colors use the SDK
neutral fallback plus app theme contrast. The SDK is loaded lazily and destroyed
on close/navigation/lifecycle cleanup. The app adapter destroys the menu before
releasing its attached glass, cancelling the SDK's pending lens ramp safely.

The reused capsule adapter's `axis:'x'` path is independent CSS materialization
of a decorative skin to the left of the stationary sort, hidden at zero. It
builds no optics and never scales real text/hit boxes. See
[implementation and verification](../../docs/development/reviews/GLOWME_INTEGRATION_20261118.md).
Vendor JS, worker and license are unchanged for this work.

## Current full-strength control integration — 2026-11-16

This supersedes the historical pane/balanced/budget descriptions below. Headers
and sidebar retain their opaque theme surfaces; controls use zero-alpha tint.

- `web-glass-material.js` wraps the pinned engine with explicit `high` quality,
  full map sampling, direct preference values for refraction/thickness/blur and
  specular strength, and no size/profile reductions. It bypasses the initial
  time-sliced build queue and coalesces live map changes within one paint.
  These named SDK method overrides must be reviewed on an upstream upgrade.
- PC controls have no eight-instance or two-build-per-frame policy. Mobile
  controls have no low-memory exclusion, 800ms quiet gate or one-build gate.
  Video playback no longer parks optics. Visible/offscreen, page lifecycle,
  explicit OFF, reduced motion/transparency, forced colors, unsupported-browser
  fallback, stale-build cancellation and resource destruction remain.
- Bundle patches: activate RGB displacement for **every positive** chromatic
  value (previous dead zone `<=0.12`); retain that value when displacement is
  updated (previous update hardcoded RGB factors 0.82/1.18). The app rebuilds
  filter topology on chromatic changes. Default chromatic remains zero.
- The SDK's geometric lens model, valid canvas/color bounds, worker and caches
  are preserved. No backdrop source, content clone or WebGL capture is used.
- The save pulse now reads the same preferences and releases its transient
  engine after settling. The settings preview uses the actual SDK; desktop
  settings are nonmodal, mobile settings retain native modal focus behavior.

Regression coverage: `test/live-optics-settings.browser.cjs`,
`test/scroll-top-motion.browser.cjs`, and the existing controls/settings/rail/
capsule/performance suites. Use synthetic media only.

The PC panes use `LiquidGlass`, Regular/bar, balanced (single SVG displacement pass, no chromatic aberration), with no `backdropSource`. Existing save/legacy controls use Regular/control. It therefore does not request the optional WebGL renderer or clone private conversations/video. The original small-control adapter adds no per-frame animation; the PC save-button adapter below animates a short activation highlight and releases its lens when settled. The upstream pointer field is shared and event-driven.

Safari/Firefox use the engine's CSS fallback; this does not claim arbitrary backdrop refraction on those browsers. Reduced motion/transparency, forced colors and hidden tabs disable enhancement. The default PC UI uses two bounded clear panes; the legacy mint option and mobile retain their existing control path. The pane/settings implementation is described below. App HTML/scripts/vendor code remain network-loaded: the existing service worker caches only its explicit public image allowlist, never authenticated data or media.

Apple reference: https://developer.apple.com/videos/play/wwdc2025/219/ — navigation layer separate from content; legibility, restrained motion and adaptive materials. No Apple artwork is copied.

## PC selection capsule materialization

`web-capsule-materialize.js` uses the unchanged bundled `LiquidGlass` public APIs
`resolved`, `configuredRefraction`, `flexRefraction(px|null)` and `destroy()`.
Reference implementation at the pinned revision:
- `demo/demo.ts` lines 132–140 and `src/styles/liquid-glass.css` lines 168–203:
  the showcase's `.lg-materialize` / `.lg-dematerialize` spring scale animation.
- `LiquidMenu.rampLens()` in the bundled engine: live `flexRefraction()` ramp
  without rebuilding maps. `LiquidMenu` itself is **not** mounted: its fixed
  positioning, trigger click and outside-dismiss behavior don't fit selection tools.

The PC capsule now stays visible at zero selection. Only the save button's
inner decorative skin receives the short first-selection highlight. The existing
public `flexRefraction()` API modulates a damped spring; its map stays at 8px
thickness (12px configured refraction). This is not ray tracing or per-frame map
regeneration. A sibling wrapper keeps the engine outside the real button, so
existing download progress text updates cannot remove the lens or change hit boxes.
Text and icons are never transformed or filtered. The skin fades after settling
and releases its engine; count-only changes and returning to a selected list do
not restart it. Clearing selection immediately disables save/X and fades the
highlight over 140ms; the outer capsule and select-all remain available.

Import/map timeouts, unsupported engine paths, low-power devices, reduced motion,
reduced transparency and forced colors use the readable static mint capsule.
There is no WebGL backdrop capture, private DOM cloning, CDN or framework addition.
The existing MIT LICENSE and bundled revision are unchanged.

## PC clear panes and settings

PC now defaults to clear header/sidebar material; no experiment URL is required.
`web-glass-settings.js` exposes the pinned demo's public `LiquidGlass.update()`
controls for refraction, thickness, blur, saturation and specularIntensity, plus
neutral white tint opacity. Sidebar-bottom Settings provides enable/reset and
validated device-local persistence (`fromm.pcGlass.v1`), without account data.
The existing 701px + hover/fine-pointer branch limits this UI to PC.

Two public LiquidGlass instances use Regular/bar, balanced, light, no chromatic
aberration or backdropSource. Defaults: thickness28/refraction34/blur0,
saturation108, white tint28%, specular:false. A1328×120 header resolves to
thickness11.76/refraction10.2. No vendor JS/worker/license changes.
The opaque mint face is removed; backdrop colors pass through the entire pane.
Only decorative siblings are filtered, leaving text/control parents unfiltered.
The opaque top/rounded-corner surround is retained.

Option updates are throttled to160ms (with change-event flush), including a
continuous drag. Specular enable/disable waits for the engine's valid new filter
ID. Count-only changes do not reinitialize panes. Preferences support reload,
reset, cross-tab sync, invalid-value clamping and unavailable-storage operation.
Existing save-button activation remains a short separate decoration.

Normal scrolling keeps the actual native SVG filters attached with unchanged
maps. Sidebar width animation retains the same live SVG lens from its first frame;
the SDK updates its map in place after resize. The header stays active. Playing video releases both SVG owners and uses plain translucent
white without backdrop blur to protect playback. Pause/end restores idle optics.
Reduced motion/transparency, forced colors, mobile, <=2GB/2-core hints,
>360,000 CSS pixels per pane, unsupported paths and import/map failures retain
the appropriate readable fallback. The settings note reports actual fallback.

Performance trials of moving blur outside SVG or dividing the output into rim
strips did not yield consistent improvements; neither custom renderer is shipped.
The implementation retains the public SDK directly, with blur/specular zero by
default. In the PR82 VM sample, normal scrolling p95 was16.8ms with/without
panes, expanded-sidebar scrolling increased16.8→33.4ms, and video dropped0/89
versus0/87. Higher user-selected blur/gloss can cost more. See the raw paired
samples, not a hardware-FPS guarantee.

No WebGL/DOM capture, framework, CDN, new dependency or app-version change.
Actual OS-installed PWA, Safari/Firefox, physical GPU and real account streams
remain separate verification from Chromium layout/UA simulations.


## PC droplets and Controls

`web-glass-controls.js` reuses the pinned demo Controls' `LiquidGlass`,
`LiquidInteractive` and core PointerField. The existing single rail hover skin,
selected menu and selected artist get decorative lenses. Existing routing owns
selection; the demo's click-owning `LiquidSelection` is deliberately not mounted.
Visible download/play/search/sort/filter/scroll-top controls share a basic clear
face; at most eight small SVG owners prioritize hover, keyboard focus and rail
selection. Only decorative skins tilt/squish/illuminate; real hit boxes and
foreground glyphs stay fixed. Motion reduction disables optical motion; playing
video releases the small lenses as well as panes. Offscreen/removed controls,
login and pagehide clean up. See `docs/design-review/glass-controls/` for current
recording, tests and paired VM samples; expanded-pane scroll cost remains.


### Moving menu lens

The rail carrier now sits above the menu glyphs with `pointer-events: none`.
Its one unchanged `LiquidGlass` instance refracts actual menu text/icons as it
moves, rather than a synthetic ambient field behind the text. A bounded damped
spring carries it between rows, with at most 12% decorative stretch, then stops
requesting frames at rest. Real menu hit areas and the artist list keep their
existing geometry and styling. Cursor tint is capped at 2.5%; refraction uses
85% of the existing preference and the previous baseline rim/specular remains.

The carrier still reuses one SVG map, respects reduced motion/transparency,
hidden-page cleanup and the existing eight-map/low-power/playback gates. No
vendor engine, worker or license changed. `test/rail-glyph-lens.browser.cjs`
compares a live glyph-crossing frame with its actual SVG displacement set to
zero and tests traversal, settling, retained map identity and clickable routes.
`test/rail-lens-spinner.browser.cjs` retains its broader lifecycle/fallback checks.
