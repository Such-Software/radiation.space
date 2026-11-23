# Architecture overview

> Status: stable · Updated 2026-11-22 · Applies to: the whole repository

How the pieces fit, and why they are shaped this way.

## The shape

```
measurements ──► engine/ (Python reference) ──► data/ (tables, with hashes)
                        │                              │
                        └─► parity fixture ──► model/ (browser model) ──► apps/ ──► site
                                                       ▲
              data/references.json, models.json ───────┴──► site/wiki ──► site
```

- `engine/` is the reference. It is the only part compared with measurements.
- `data/` holds what the reference computed ahead of time, and the two catalogs.
- `model/` is the runtime. Everything a user sees is computed by it, in their browser.
- `apps/` are the two explorers and the Fly to Mars game, and `apps/shared/` the app code they
  share: the chart, number formatting, the component palette, the NOAA scale thresholds. `site/`
  is the wiki and the shared look.
- `tools/` builds one static site from all of it and checks the result.

## Two engines, one answer

The physics exists twice, on purpose.

The Python engine depends on IRBEM (Fortran) for the trapped-particle models and the magnetic
field, and on Geant4 for shielding. Neither runs in a browser. It also has the numerical
libraries that make validation against measurements convenient.

The browser model is a dependency-free JavaScript port. It does the closed-form physics itself
and reads the rest from tables. An interplanetary evaluation takes about a millisecond and an
orbit about 60 ms, which is why no server is needed.

Two things keep them from drifting:

- **Parity tests.** `engine/scripts/build_parity_fixture.py` evaluates a set of scenarios and
  writes integral fluxes, doses and planet positions to `model/test/fixtures/python_reference.json`.
  The browser model must reproduce them to 5 % in free space and 6 % behind a wall, and the
  positions of Earth and Mars to 1e-9 AU. The planets' element table lives once in JavaScript,
  in `model/src/planets.js`; the 3D explorer and the Mars game take positions from there.
- **Property tests.** `model/test/properties.test.js` asserts what must hold whatever the
  constants are: modulation lowers the flux, a thicker wall stops more of a storm, parts sum to
  totals.

`model/src/targets.js` is the dose to a person and a chip behind a wall or inside a habitat, which
every surface that shows a dose calls. Between the simulated shells it interpolates doses, where
`spacerad.shielding.fold` interpolates the folded spectra; `spacerad.habitat` computes depth and
habitat doses the browser's way, and the parity fixture holds the two for the ISS interior.
`model/test/targets.test.js` also holds it to a record of its outputs at 14 walls, written by
`tools/build-targets-fixture.mjs` before the code moved there from the 3D explorer.

Constants are still typed in both languages. Moving them to one shared file is the next step
toward a single owner.

## The tables

A table is checked in when computing it needs a heavy tool. `data/MANIFEST.json` records what
each holds, the script that produced it, the tools and a SHA-256. `tools/data-manifest.mjs`
fails if a table and its record disagree.

The tables set the limits of the browser: orbits come from a grid, and walls from five
thicknesses. The wiki's page on precomputed tables says so to users.

## References as data

Citations are data, not prose. `data/references.json` is the one catalog; `data/provenance.json`
records what each work is used for; `data/models.json` records how far each component can be
trusted. Code cites as `[ref:<id>]` and the wiki as `[@<id>]`. `tools/ref-audit.mjs` fails on a
citation that does not resolve and on an entry nothing cites.

`verify: true` on an entry means its bibliographic record was confirmed against the publisher.
It does not mean every value taken from the work was rechecked.

## The apps

All three apps are plain browser code bundled by esbuild.

- `apps/viz3d/` draws with three.js. Every tracer position is a closed-form function of time
  and a per-tracer seed, evaluated in the vertex shader, so it needs no compute shaders and no
  per-frame work on the CPU. A floating origin and a logarithmic depth buffer keep the view
  stable from 100 AU down to a few hundred kilometers.
- `apps/explorer/` is one page of controls, a spectrum chart and tables. On a phone the results
  come first and the controls after them.
- `apps/mission/` is the Fly to Mars game, 2D canvas and DOM. It carries no model: every dose it
  shows is a lookup in `data/mission.json`, which `tools/build-mission-data.mjs` computes with
  the model's dose to targets (`model/src/targets.js`), and `apps/mission/test/data.test.js` keeps
  the file from drifting. Its sim (`src/sim/`) has no DOM and runs in the Node tests; the scenes
  (`src/game/`) and screens (`src/ui/`) read it. See the wiki page "Fly to Mars: what is real".
  The page loads `data/mission.json` as its own hashed file (about 76 kB minified, 24 kB gzip),
  preloaded next to the script, so the script is about 107 kB, under the 120 kB the design aimed
  for. The one-file copy carries the table inline (`tools/lib/table-slot.mjs`); a hosted page
  opened from disk cannot fetch it and says so, pointing at the one-file copy.

### The model engine

The model's expensive calls run in a Web Worker, the model engine in `apps/shared/engine/`, so a
slider drag or a moving clock never stalls the page: a low-Earth orbit average takes 0.1 to 0.5 s
on a desktop and longer on a phone, while a frame has 16 ms. The spectrum explorer computes there;
the 3D view's probe and dose panel are to follow. The engine is one script,
`assets/engine-<hash>.js` (the model and the 500 kB shielding table, 235 kB gzip), which therefore
leaves the page bundles of the apps that use it. A page asks with `engine.call(op, args)`
(`client.js`; ops and result shapes in `protocol.js`), and the engine answers by structured clone.

| Where the page runs               | How the engine runs                                                                   |
| --------------------------------- | ------------------------------------------------------------------------------------- |
| the hosted site, a native shell   | a worker of the file the page's `radiation-space-engine` meta element names           |
| a one-file offline copy           | a worker of a `blob:` URL of the same script, carried in `<script type="text/plain">` |
| a browser that refuses the worker | the same script on the page, its handler called a task later                          |

A worker that reports an error, or is not ready within 4 s, is terminated before the page takes
over, so two engines never answer, and calls in flight are sent again. Calls on one channel are
latest wins: while one is computing, a newer call replaces the one waiting, which resolves to
null, so a drag ends on its last value with at most two evaluations outstanding. The engine keeps
the last eight raw results by id (`rid`), so a dose panel can ask for another wall without sending
spectra back. The hosted pages' policy needs no change: `worker-src` falls back to
`script-src 'self'`. `apps/shared/scenario.js` builds the probe's scenario for any caller, and
`apps/shared/shield-grid.js` lists the wall thicknesses for menus (a test holds it to the table).

### Live data in the apps

`apps/shared/series/` is the one client for the live directory: a feed's value at any time
(`at`, and `peek` for the frame loop, which never waits), its rows over a span (`range`, decimated
to a point budget with every spike kept), the summary and the model-input snapshot as they read at
a past time (`summaryAt`, `snapshotAt`), and a bounded `prefetch` for a replay clock. It chooses
the file (latest window, day file, hourly or daily rollup), keeps closed files in Cache Storage,
and is described in [Live data](live-data.md#the-series-client).

### Charts

The spectrum explorer draws with the site's own chart in `apps/shared/chart/`, not a general
library; the 3D view's probe and the live space weather charts are to move onto it. The marks
are on a canvas; the legend, readout, menu and text alternative are HTML. It groups series by
unit (event fluence has its own legend group and axis title), leaves vertical scroll and pinch to
the page on touch (a tap reads values, buttons zoom), and exports a titled PNG and a CSV with a
unit per column. The build prints its size with every run and warns above the budgets: 45 kB
minified for the chart in an app script (41 kB today), and 5 kB gzip for the sparkline entry that
the live Now card will use (4.6 kB gzip). [Charts](charts.md) has the API and the touch plan.

The 3D explorer is a set of modules, each owning one part of the page; `main.js` only installs
them in order and boots:

- `scene/`: the renderer, camera and glow pass (`renderer.js`); the Sun, planets, Moon, stars,
  spiral, Earth and station (`world.js`); the probes' positions and panel text (`probes3d.js`,
  free of three.js so node tests load it) and their drawn tracks (`probetracks.js`); the particle
  populations (`populations.js`) and emphasis (`emphasis.js`); the focus, flights, following and
  chase camera around a floating origin (`flight.js`); the spacecraft orbit rings (`earthsats.js`).
- `hud/`: labels (`labels.js`), the controls and legend, the scale line, the probe and dose
  panels, the small-screen sheets.
- `input/`: the pointer, picking and pins (`pointer.js`), the keyboard (`keys.js`).
- `story/`: population cards, the tour and welcome, the idle highlights, the opening flight.
- `time.js` (the simulated clock), `live/conditions.js` (going live, the measured magnetopause,
  the space weather strip), `format.js`.
- `state/`: the state store (`store.js`); the address, decoded by `url.js` (codec v2 in
  `codec.js`, older links in `legacy.js`), and kept in step with the view by `history.js`
  (see [State and links](state-and-links.md)); nothing else reads or writes the query.
- `boot.js`: what the address asks for at load (a view, the tour, a panel), or the opening flight.
- `loop.js`: the frame loop. Each frame builds a frame context `F` and runs the modules' frame
  steps in a fixed order (`FRAME_STEPS`, held by `test/loop.test.js`): positions first, then the
  camera, magnification, populations, labels and picking targets, rings, pointer, interface, draw.

Each module is a factory, `installX(app)`, that publishes its entry points on a transitional app
context (`app.js`), through which modules call one another at call time; values one module owns
and others read are published as getters. The next step replaces the context with plain ES module
imports. `testhook.js` gives regression tooling a state snapshot, without a query parameter, when
the harness asks for one.

## The build

`tools/build-site.mjs` produces a folder of static files:

| Output                | From                                                              |
| --------------------- | ----------------------------------------------------------------- |
| `index.html`          | the 3D explorer                                                   |
| `explorer/index.html` | the spectrum explorer                                             |
| `mission/index.html`  | the Fly to Mars game                                              |
| `wiki/*.html`         | `site/wiki/*.md`, rendered by `tools/lib/wiki.mjs`                |
| `download/*.html`     | each app as one self-contained file                               |
| `assets/`             | scripts and styles with a content hash in the name, and the fonts |
| `assets/engine-*.js`  | the model engine, `apps/shared/engine/entry.js`                   |
| root files            | `site/static/`: icons, manifest, `robots.txt`, link-preview card  |

Design choices, each with its reason:

- **Relative links only.** The same folder works on a host, from disk, and inside an app shell.
  The one exception is the link-preview image, which previews require as an absolute URL.
- **No resource from another origin.** Fonts and libraries are bundled. Every hosted page
  declares a content security policy that allows this origin only, and
  `tools/site-check.mjs` scans the output for violations and for dead local links, and checks
  that an app that can start the model engine names an engine file that exists (hosted) or
  carries exactly one engine block (one-file copy).
- **Analytics is optional, single and declared.** With no `SITE_ANALYTICS` variable and no `site/analytics.json` the
  site runs none. With one, each hosted page loads exactly that script, the policy opens exactly that
  origin for scripts and reports, the tag reports only from the listed hostnames and honors Do
  Not Track, and the privacy section of the wiki states what the build does. The one-file
  copies never carry it.
- **Hashed asset names.** A host can cache assets forever and pages briefly.
- **One set of design tokens.** `site/styles/tokens.css` is prepended to each surface's styles.
- **No cookies.** The 3D explorer keeps two flags in local storage.

## Reusable checklist

- [ ] A new fact has one owner; everything else renders or imports it.
- [ ] A new table has a manifest entry and a generator.
- [ ] A new page declares the shared head, so it carries the content security policy.
- [ ] A new debt is written down here, not left in a comment.
