# dotpi

A scroll-driven 3D landing experience. One trading fee is followed from the trade that
created it, through a split, into a paired pool, into the treasury, around the compounding
loop, and back to the origin it started at. Every object is generated from geometry — the
page loads no images and no image textures.

## The designs

Each design is independent and none can break another. They share the
`assets/` folder and nothing else, and `npm run check` asserts that isolation
by loading every one of them and confirming it pulls only its own scripts.

- **`/`** — the first design. A dark, scroll-driven journey: the camera flies a
  path through five checkpoints while a fee travels ahead of it. Everything
  below in this file describes this one.
- **`/next/`** — the second design. A bright studio product shot: one machined
  object at a time on a seamless paper sweep with a real shadow under it, and
  the type is the layout rather than a caption beside it. Scrolling down slides
  five panels past a fixed render window, so the frame never moves and the
  object in it changes instead — whole, divided, paired, held, returned. No
  particles, no glow, no bloom; one grotesk at both extremes, one accent.
  Its files live in `next/` and build with `npm run build:next`.
- **`/movement/`** — the protocol as the thing it behaves like: a mechanical
  movement. Five assemblies, each turned and filed from parts in
  `movement/parts.js` — bridges with anglage, gears, ratchets, jewel settings.
  Builds with `npm run build:movement`.
- **`/protocol/`** — the argument in text, with one object behind it. A
  concentrated liquidity position is a range on a price axis, and that single
  graphic carries all six states without ever becoming a different object.
  Its `scene.js` is hand-written rather than bundled, so it has no build step.
- **`/endless/`** — the loop as the subject. See below.

## dotpi, the site

`/endless/` is the dotpi site. It builds with `npm run build:endless` and
assembles into `docs/` for GitHub Pages with `npm run site`.

Its visual reference is activetheory.net: a deep navy-to-black cinematic frame,
XXL grotesk over a strict twelve-column grid, and a console-mono voice for
anything a machine produced.

The organising idea is that **the loop is the object, and the page is one
revolution around it.** You do not travel through a landscape; you orbit a
machined ring, and the orbit readout in the corner counts 000 to 360 degrees
between the first screen and the footer. Arriving back at the opening pose is
the mechanism rather than a flourish, which is why overscrolling at the foot
runs the cycle again.

### The mark

dotpi is a dot and then a pi, so the mark is a dot and then a pi. Its geometry
is defined once, in a 132x72 box, and repeated in exactly four places:
`endless/favicon.svg`, the `<symbol>` at the top of `endless/index.html`, the
`plate()` and `quad()` calls in `endless/scene-source.js`, and the card
renderer in `.make-brand.mjs`. Each copy carries the numbers in a comment.
**Change the mark in all four or it drifts between the tab icon, the header,
the social card and the render.**

Two details in that geometry are load-bearing. The bar is thinner than the legs
and overhangs them generously, and the left leg tapers outward. Without the
taper it reads as two posts under a lintel, which is what the first attempts
looked like.

`npm run brand` re-renders `og.png` and `apple-touch-icon.png` from that same
mark through headless Chrome, so the previews cannot fall out of step with the
page.

### What is on screen

Five things, and none of them is decoration.

- **The ring** is the loop. Dark machined steel where nothing is owned.
- **The lit arc** is the position the treasury owns, and its angular width is
  the share the treasury keeps. It never closes the ring, because the protocol
  does not own all of it.
- **The lockup** stands on the axis the ring turns around. It turns once as the
  page is scrolled and comes home front-on where the loop closes.
- **The stream** is fees arriving, gold on approach. At the gate each unit
  either turns onto the ring, cooling to the accent because it bought
  something, or carries straight on out and fades to no colour at all. The
  departing units are given no accent on purpose: rent buys nothing, and that
  absence is the argument.
- **The return** is the second leg, crossing back through the middle of the
  ring to the gate to buy more. It is the only violet in the scene, because
  compounding is the only thing violet means here.

The first beat is deliberately the one frame with no accent anywhere in it.

### The voice

The copy is written to avoid the patterns that read as machine-generated: em
dashes as a rhythm crutch, "not X but Y" negation, ideas arriving in threes,
stacked one-line fragments, colon reveals, and a closing line that turns the
argument into a metaphor. The sections are not numbered and they carry no
kicker labels, because a short rule followed by a tracked all-caps label is one
of the most templated things on the web. Micro-labels elsewhere dropped the
caps and the wide tracking for the same reason.

The em dashes that remain in the source are all in code comments. There are
none in the page copy.

### Notes worth keeping

- Copy wins over the render, always, and it takes four separate devices to
  guarantee it: a left-weighted shade over the canvas, a local radial shade
  behind the right-hand asides and the closing facts, a flat `--veil` the
  scroller raises for the two beats that are tables rather than statements, and
  a camera that pulls back and drops the ring to the foot of the frame on those
  two.
- The reveal is scrubbed off one value and never uses a transition delay. An
  earlier pass mixed the two and the body copy arrived ahead of its own
  heading. Order comes from `--seq`, an offset into the same arrival.
- Display lines are authored with `<br>` and each is masked separately, so a
  line that wraps inside its own mask animates as a two-line block. The type is
  scaled against its column and set `text-wrap:nowrap` so overflow shows up
  instead of silently re-wrapping.
- A masked line needs padding for its descenders. At `line-height:.94` the line
  box is shorter than the glyphs and the tails of y, g and p get sliced off.
- A particle shader that sizes points by `1/distance` must clamp the result and
  fade the near field, or the moment the orbit brings the stream between the
  camera and the ring a few hundred additive sprites become blown-out discs
  sitting on top of the headline.
- `.hud p{display:flex}` outranks `.hud-status{display:none}` on specificity,
  so hiding the middle HUD readout on a phone needs `p.hud-status`. An
  `opacity` on `.body.warn` beat the reveal rule the same way. Both looked like
  layout bugs and were cascade bugs.
- A perspective camera fixes its vertical field, so a portrait phone gets a
  horizontal field of about eighteen degrees and the ring falls outside it
  entirely. Below square, `fitFov()` opens the vertical field to hold the
  horizontal one roughly constant.
- The lockup turns to face the viewer, so a fixed key light catches it edge-on
  for most of the orbit. It has its own key light that rides with the camera.
- The lockup is only lightly metallic. At metalness .94 it had almost no
  diffuse term and sat in the middle of the frame as a black silhouette next to
  a lit dot.
- Both tables collapse to blocks under 860px rather than scrolling sideways.
  Left to scroll, the column that carries the argument is the one off the right
  edge.

### Deploying

`npm run site` writes `docs/`. GitHub Pages serves it from `main` at
`/docs`, which puts the site at https://fulldevstack2.github.io/dotpi/ — the
URL the canonical tag, the sitemap and the social card all point at. Every
asset path in the page is flat and relative, so it resolves identically at the
local `/endless/` path and at the deployed subpath.

### The live site

`live/` is the site as published at https://dotpi.xyz, copied from its AWS
bucket on 29 December 2026. It is newer than `endless/` and `docs/`, and its
`scene.js` is a bundle whose source is not in this repository. Cloudflare
publishes `live/` on every push to `main` (see `wrangler.jsonc`), so edit it
there until the sources are brought back into line.

## Run

`node serve.mjs`

Open http://127.0.0.1:4173 for the first design, and `/next/`, `/movement/`,
`/protocol/` or `/endless/` on the same host for the others. The committed
scene.js bundles mean previewing requires only Node, with no build or
installation step.

## Develop

`npm install`

`npm run build` (builds every bundled design; `build:next`, `build:movement` and
`build:endless` build just one. `/protocol/` has no build step)

`npm start`

Rebuild after editing scene-source.js, then reload the browser. HTML, CSS, and app.js edits
only need a reload. The server binds to 127.0.0.1 and serves an explicit allowlist of public
files.

`npm test` checks the journey maths (progress, smoothing, camera path, loop gate).
`npm run check` drives the built page in headless Chrome and asserts the scrolling, looping,
horizontal-overflow and footer behaviour described below. It needs a local Chrome install.

## Scrolling

Scroll position is smoothed, not sampled. Wheel events are intercepted and accumulated into a
target; one damped follower eases the real scroll position toward it every frame, so a notched
mouse wheel reads as a glide instead of a series of jumps. The native scrollbar, anchors,
keyboard paging and the accessibility tree all keep working because the page is genuinely
scrolled — only the position is damped. Touch keeps its own momentum and is not intercepted.
`prefers-reduced-motion` turns the interception off entirely and hands scrolling back to the
browser.

The camera reads that same smoothed value, so the copy and the scene never disagree about
where the journey is.

## The loop

The journey ends where it began. Through the closing chapter the camera flies home along a
returning arc, so by the time the footer is on screen it is sitting in its opening pose with
the origin gate visible behind the wordmark. Overscrolling at the foot fills a gate — the dial
next to "Keep scrolling" shows the charge, and scrolling back up empties it. When it fills,
a short veil covers a jump back to the top, the cycle counter advances, and the compounding
helix keeps one more lit winding. Clicking the dial, the footer wordmark or "Follow it again"
does the same thing. Input is held while the wrap runs so the origin is actually seen.

## What each checkpoint means

Nothing in the scene is there to be a 3D model. Each checkpoint is the idea it belongs to.

- **Origin** — the carved pi is the protocol's gate. Coins spiral into it and sink: each one
  is a completed trade, and the fee it leaves behind sets off down the inlet.
- **The split** — a wedge points upstream. The long face turns into the protocol, the short
  one carries straight on out. A gauge above it draws the kept share against the share that
  goes, and the two channels physically diverge: warm sparks to the pool, dim ones fading into
  the dark and never returning.
- **The pool** — two asset tokens turn toward each other and pair into one iridescent bowl.
  Tracing a swap sends one across the pool, throws a shockwave over the liquid and separates a
  fee out; the receipt beside the copy names what entered, what left and what stayed.
- **The treasury** — each position gets a seal whose teeth turn inward and a bolt that slides
  home, and a pi mark stands over every basin it owns. The three questions each have a physical
  answer: held value rises as ingots, candidate venues branch outward as routes, and an audit
  pass sweeps the reserve.
- **The loop** — a helix rising from the pool to the reserve carries a circuit of lit nodes,
  drawn on as the chapter arrives. It is a route for possible reinvestment, not a growth chart.

The fee itself is the protagonist. The same bead changes state at each checkpoint — whole on
arrival, lighter after the split, paired after the pool, cool after the treasury, and gold
again carrying earnings home — with a colour-matched trail behind it.

## Light, air and effects

Each chapter has its own key: warm at the origin, a hot low key at the split, paired cool at
the pool, cold at the sealed treasury, near-silhouette at the loop. Key colour, rim colour,
sky tint, exposure, fog density and bloom all travel with the story. Measures read as luminous
index rings rather than engraved dials, and the liquid is an iridescent film that shifts from
amber to cyan across the pair.

Ambient detail is spatial rather than wallpaper: rising embers, drifting motes, a twinkling
far field, ground mist that brightens under the active checkpoint, running light pulses along
every conduit, expanding shockwaves on the water, and spark bursts at each arrival, each swap
and each wrap of the loop. Counts and pixel ratio are capped, more tightly on small screens.

## Interactions

- Drag the canvas to rotate the journey; arrow keys do the same with the canvas focused.
- Scroll owns everything else. Camera distance and model scale stay fixed.
- Trace a swap animates a sample flow. It sends no transaction.
- The reserve questions highlight and animate the corresponding objects. Clicking an object
  selects its question.
- Slow the trading thins the flow and dims the ember field.
- Motion pauses autonomous animation and respects the initial reduced-motion preference.
- Ambient sound is synthesised locally, starts only after a click, and fades when the tab
  is hidden.
- If WebGL initialization fails, the document falls back to a readable, unpinned layout.

## Implementation

- index.html: accessible content, navigation, HUD readouts, transit captions and controls.
- styles.css: responsive layout, sticky scroll chapters, the side shade behind copy, and the
  animated footer wordmark.
- app.js: the smooth scroller, the loop gate and veil, readouts, keyboard behaviour, native
  dialogs, and audio.
- journey.js: progress, frame-rate independent damping, Catmull-Rom camera path, loop gate.
- journey.test.js / scroll.test.mjs: the maths, and the behaviour in a real browser.
- scene-source.js: Three.js geometry, physically based materials, GPU particles, bloom,
  raycasting, and camera choreography.
- scene.js: bundled graphics code, generated by esbuild.
- assets/favicon.svg: code-native pi mark.

Three.js is pinned to 0.179.1. The scene uses a multisampled render target for clean edges,
and compiles every program up front so no first-use material stalls a frame. Rendering skips
hidden tabs. DM Sans and Instrument Serif load optionally through Google Fonts with system
fallbacks.

## The film layer

A render that is uniformly sharp, uniformly clean and evenly lit to the corners reads as a
viewport. A photograph has a focal plane, a lens that separates colour toward the edges, grain
that lives in the shadows, and light that falls away at the frame edge. A pass after the output
pass supplies all four: radial chromatic aberration, a six-tap defocus that grows with the
square of the distance from the focal point, an indigo shadow lift with an ice highlight roll
and a gentle S-curve, a natural corner falloff, and luminance-weighted grain that freezes when
motion is off. The focal point tracks the fee while it travels and settles onto the checkpoint
while the reader is reading it, so the frame is focused on the subject rather than on the
middle of the screen. Because the pass only touches the canvas, the copy above it stays crisp.

Two things give every subject something to sit in rather than a void. The sky dome rides with
the camera and carries a soft field of light on the horizon directly behind whatever the camera
is aimed at. Looking down at a checkpoint that field leaves the frame, so the floor carries a
broad pool of light under the active checkpoint as well. Both take their hue from a
per-chapter backdrop palette, so the light behind the subject travels with the story.

Five implementation notes worth keeping.

- `backdrop-filter` on a full-width fixed header over the canvas breaks compositing in
  Chromium and must not come back.
- Every `pow()` in a shader guards its base with `max(0., …)`. A negative base yields NaN,
  and one NaN fragment spreads through the bloom blur as a black band across the frame. A
  sanitiser pass after the render pass now converts any non-finite pixel to black before it
  can be blurred, but the guards still belong in the shaders.
- Custom geometry must write its own normals. `computeVertexNormals` emits zero-length
  normals on degenerate triangles, and `normalize(vec3(0))` is NaN — build ribbons and
  sweeps from `computeFrenetFrames` instead.
- A fixed full-width scrim must not end at its own edge. The header's gradient stopped at the
  header's bottom, which drew a hard horizontal line straight across the render. It now falls
  away over three times the header height from a pseudo-element, so nothing in the layout moved.
- Metal wants roughness. Near-mirror materials (metalness 1, roughness ~0.2, envMapIntensity
  >1) clip to white wherever the key light hits them square, and ACES plus bloom turns every
  clipped highlight into glare. `npm run check` does not catch this; the screenshot harness
  measures saturated pixel counts per chapter.

## Authored assets

The scene is procedural by default and stays that way until art is dropped in. `assets/` holds
an optional manifest naming one GLB per checkpoint plus an HDRI environment; whatever is named
loads over the corresponding procedural stand-in, and whatever is missing keeps it. The moving
parts — the fee packet, the liquid, the asset tokens, the iris, the position cores, the routes
and the particles — stay procedural and keep working over authored geometry.

`assets/README.md` is the brief: the manifest schema, the five slots with their sizes, export
specs and the two lighting traps. `window.dotpi.authored` lists what actually loaded, and a
named file that fails to load is warned about and skipped rather than breaking the page —
`npm run check` asserts both. `assets/pipeline-test.glb` is a 1.5 KB fixture for that test and
for confirming a slot's placement.

Loading happens behind the loader, so the progress bar covers the fetches. The preview server
serves `assets/` through a single-segment path with an extension allowlist: no traversal, no
directory listing, no source files.

The earlier generated pi-sculpture.png is retained in assets for reference but is not used by
the page.

## Content

The copy describes a protocol concept. Fee rates, allocations, pool selections, and contracts
are not finalized. No live balances, transactions, purchase links, or performance claims are
invented. The split, the depth figures and the three reserve pools are illustrative.

Visual reference: https://activetheory.net/

