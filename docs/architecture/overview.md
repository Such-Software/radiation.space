# Architecture overview

> Status: stable · Updated 2026-12-28 · Applies to: the whole repository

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
  The browser model must reproduce them to 5 % in free space and 3 % behind a wall, and the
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

The tables set the limits of the browser: orbits come from a grid, and walls from seven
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
on a desktop and longer on a phone, while a frame has 16 ms. The spectrum explorer and the 3D
view's Dose and spectra drawer compute there. The engine is one script,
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
library; the 3D view's probe and the Now card's Details charts use it too. The marks
are on a canvas; the legend, readout, menu and text alternative are HTML. It groups series by
unit (event fluence has its own legend group and axis title), leaves vertical scroll and pinch to
the page on touch (a tap reads values, buttons zoom), and exports a titled PNG and a CSV with a
unit per column. The build prints its size with every run and warns above the budgets: 45 kB
minified for the chart in an app script (43 kB in the 3D page's script), and 5 kB gzip for the
sparkline entry the Now card uses (4.6 kB gzip). [Charts](charts.md) has the API and the touch plan.

The 3D explorer is a set of modules, each owning one part of the page; `main.js` only installs
them in order and boots:

- `scene/`: the renderer, camera and glow pass (`renderer.js`); the Sun, planets, Moon, stars,
  spiral, Earth and station (`world.js`); the probes' positions and panel text (`probes3d.js`,
  free of three.js so node tests load it) and their drawn tracks (`probetracks.js`); the particle
  populations (`populations.js`) and emphasis (`emphasis.js`); the focus, flights, following and
  chase camera around a floating origin (`flight.js`); the spacecraft orbit rings (`earthsats.js`);
  the device tier (`tier.js`: a slow touch device draws half the tracers, without the glow).
- `hud/`: labels (`labels.js`), the controls and legend, the scale line, the probe and dose
  panels, the small-screen sheets.
- `input/`: the pointer, picking and pins (`pointer.js`), the keyboard (`keys.js`).
- `story/`: population cards, the tour (it starts with the present), the coach line of a first
  visit (`coach.js`), the idle highlights, the opening (`intro.js`: the flight in on a first
  visit, a short move in at Earth on a later one).
- `time.js` (the simulated clock), `live/conditions.js` (going live, the measured magnetopause),
  `live/adjust.js` (the model inputs a visitor sets, and who set each), `format.js`.
- `now/`: the page's first script and the Now card (below).
- `state/`: the state store (`store.js`); the address, decoded by `url.js` (codec v2 in
  `codec.js`, older links in `legacy.js`), and kept in step with the view by `history.js`
  (see [State and links](state-and-links.md)); nothing else reads or writes the query.
- `boot.js`: what the address asks for at load (a view, the tour, a panel), or the opening.
- `loop.js`: the frame loop. Each frame builds a frame context `F` and runs the modules' frame
  steps in a fixed order (`FRAME_STEPS`, held by `test/loop.test.js`): positions first, then the
  camera, magnification, populations, labels and picking targets, rings, pointer, interface, draw.

Each module is a factory, `installX(app)`, that publishes its entry points on a transitional app
context (`app.js`), through which modules call one another at call time; values one module owns
and others read are published as getters. The next step replaces the context with plain ES module
imports. `testhook.js` gives regression tooling a state snapshot, without a query parameter, when
the harness asks for one.

Styles are split the same way: `apps/viz3d/css/base.css` holds what predates the split, and each
newer part of the interface owns one file beside it (`now.css` for the Now card, `phone.css` for
the phone layout, `share.css`, `coach.css`). The build
concatenates `base.css` first, then the others in name order.

### The page's two scripts

The 3D page loads two scripts, in order. The first, `now` (`src/now/entry.js`), holds the one
live poll, the Now card, the toolbar and More; the build fails if it grows past 20 kB gzip (about 19 kB
on 2026-11-22; the flags' words come with the scene, `rs.provide('flags')`), so the
measured space weather is on screen while the scene's 2.5 MB script still downloads. It creates
`globalThis.RS_APP` (`src/now/rsapp.js`), the handoff to the second script, the scene: IIFE
bundles cannot share modules, so the scene takes the poll from there instead of starting another,
and hands back what the card needs from it. `RS_APP` carries:

- `live`, the poll (`live.js`): the summary, its changes, and whether the last poll reached the
  server;
- `actions`, named entry points that the keyboard and the toolbar call: `goLive` (`L`), `now`
  (`N`, the card's Details), `setNow` (a link's `u=now`), `closeNow` (Esc), and from the scene
  `layers`, `places`, `dose`, `share` (`S`, and the toolbar's and Now header's Share),
  `shareOptions`, `tour`, `help`, and `more` from the first script. An action that has not
  landed does nothing;
- events: `sheet` (one phone sheet at a time, the Now sheet included), `now-open` (Details took the
  left column), `panels` (which drawer is open on each side), `more` and `mode` (Live, Recorded or
  Modeled) and `inputs` (the model inputs the scene uses, and who set each);
- `pop`, the one open popover (`src/now/pop.js`; both scripts open popovers, so its state lives
  here);
- provided values: the scene provides `share` (the Share buttons appear then) and
  `createChart`, the chart component, too large for the
  first script, with which Details draws its charts.

The one-file offline copy inlines both scripts in the same order. The coach line's mount point
(`#coach`) is in `index.html`, hidden until it lands.

### The Now card

The card (`src/now/card.js`; its words and rules are pure functions in `model.js` and
`derived.js`, tested by `test/now.test.js`) shows, from the live summary alone:

- the headline: the highest NOAA scale level now as a sentence ("S1 minor solar radiation
  storm"), ties going S, then G, then R, or "Quiet"; under it the measured quantity that sets the
  level and its threshold ("≥10 MeV protons 41 pfu · S1 from 10 pfu"). NOAA's published levels
  rule; a level is computed from the measured channel only while the scales feed is stale. An R
  level that outlasts its flare names the six-hour peak that set it;
- the R, S and G chips, each with its word;
- five rows, protons first: value, and the last 24 hours as a sparkline from `summary.spark`
  (`apps/shared/chart/spark.js`), drawn on fixed spans that keep the first storm level in view so
  a quiet day reads as quiet. A value past its feed's `valid_until` is dimmed with its age;
- the model's dose, labeled "Dose, model", in mSv/day for the ISS crew and for deep space, from
  the server's derived product (`summary.derived`; [Live data](live-data.md), "Dose now"). The
  page never computes this number. Missing or past its `valid_until`, the line reads "Dose model
  unavailable". During a solar radiation storm, a place whose rate the storm raises to 1.5 times
  the quiet one or more leads with the two together and says how many times the quiet rate that is
  ("97 mSv/day, about 100× quiet"; `doseLine`), and a line under the rows gives the dose since the
  event began. A weaker storm keeps the likely ranges and adds its own rate in µSv/h, the only
  place that unit appears. Where the model does not have the event, the line reads "Does not
  include this storm's protons yet.".

The whole card body opens Details (`details.js`, supplied by the main script so the first script stays small): NOAA's scales and forecast; the measured last
24 hours with five charts (chart.md T8: protons with the S lines on the ≥10 MeV series, X-rays
with the R lines and flare classes, Kp bars by G level, the solar-wind speed and Bz at L1, each
broken at gaps longer than its feed's cadence allows), read through the series client the scene
provides (`RS_APP` `series`); "What the model uses now", each input marked
measured, published, assumed or not modeled yet with its basis as the derived product states it
(`latest/derived.json`, fetched when Details opens; from the summary's compact entry, the same
words are rebuilt from each input's source); the dose behind the line with its likely range and
flags; Adjust inputs; SWPC's messages; the sources. Adjust inputs (`live/adjust.js`) sets the
model of the 3D view and of Dose and spectra, never the card's dose: each input says
whether it is the default, measured, set by a link or set by you, with "Use default" or "Use
measured" to undo.

Off live (live-ux 7.6) the card describes the clock's time, from the conditions the scene hands it
(`RS_APP` `conditions`, below). Recorded: the title is the time ("Space weather at 22 Nov 2026,
22:25 UTC · ◐ Recorded"), the headline and chips follow SWPC's levels recorded then (or the
measured channels), each row shows its feed at that time, or "No record at this time" in a gap,
or "Not recorded before 22 Nov" before the feed's first day; a value never stands in for a
missing one. The sparklines are the 24 hours up to that time, built by the ingest job's own
`spark.mjs` from the series. The dose line is the one the server computed for that moment, read
from its dose history (`live/derived/YYYY/YYYY-MM-DD.ndjson`, live-data.md) by
`apps/viz3d/src/live/dosehistory.js`, with the likely range from the same factors; during an event
the storm leads the same way, and where the server has no row it says so. While S is 1 or more, one line says "Measured values. The 3D view does not draw measured solar
protons." The source line reads "Recorded by this site", or "NOAA archival data" for the
historical library. Modeled: the card collapses to "No measurements for this time", why (before
the record, a gap of every feed, the future) and Go live. Details follows: the scales and
messages as they read then, its five charts over the 24 hours up to the clock, and that dose with
its inputs (else the page's own model inputs). The Dose and spectra drawer computes with the same
inputs: off live, the Kp, φ and fitted event spectrum of the history row at the clock's time; live,
those of the server's dose now. A measured event is used in 'rate' mode when no simulated event is
on, and the drawer says so.

On a desktop the card is the top of the left column and Details expands it in place; under
640 px of height, and on a tablet held upright, it shows as a one-line pill. On a phone it is a two-line header (in a storm, the
short headline: "S1 radiation storm · 41 pfu"), and the card with its Details opens as one sheet
under it. A scale change makes one polite announcement and its chip glows for two seconds; a
changed value fades in over 150 ms. The offline copy says that live data are not part of it.

### The timeline, the toolbar and the drawers

One home per thing (live-ux, section 2). Time lives in the timeline (`src/now/timeline.js`, at the
bottom): the mode, the date, play and pause, the speed menu. The mode is derived, never stored:
Live while the clock is the present; Recorded where one measured feed (protons, X-rays, Kp, wind,
field) has a sample within its `staleMin` at the clock's time (Replay, below); Modeled elsewhere. A pause is a viewing action (`time.js`): the clock
stops, the view and its link stay live for `LIVE_WINDOW_MS` (10 minutes, DECISIONS D12), play
inside that window returns to the present, and a longer pause leaves live. A running event shows a
chip above the timeline; its popover names the recorded flare and labels the drawn one "as
recorded" or "illustrative".

The date opens the time panel (`src/now/timepanel.js`, `css/timepanel.css`; a 720 px popover, the
full-height sheet on a phone). Four tracks, protons, X-rays, Kp and the solar wind, over 24 h,
7 d, 30 d or all of the record, read through the series client from the latest windows, the
hourly or the daily rollups as the span asks. A track is drawn only where its feed has rows:
outages and the time before a feed's first day are hatched, and each track says since when it is
recorded, so no single "record starts" date appears. Storm markers and the list below come from
`latest/storms.json`, at S1, G2 or R3 and above (a display filter); the library's curated storms
(`archive/events.json`, the index's `catalog`) list beside them once the archive holds them. A
drag on the tracks (a sideways one on touch; vertical swipes scroll the sheet) leaves live and
pauses at that moment, and the right end is live again; the plot is a slider for the keyboard.
Replay sets the clock an hour before the storm at 5 min/s and flies to Earth unless a drawer is
open. The panel says once that replays show measured values and the magnetopause, and that the
3D view does not draw measured solar protons. Below: the simulated storms, each started at its
flare's recorded time (`data/sep_event_flares.json`, read by `src/flares.js`) with the camera
kept, and any date from 1800 to 2050.

**Replay** (`src/live/conditions.js`, architecture 6.8). `conditionsAt` gives the conditions at the
clock's time: live, the newest summary; otherwise `series.summaryAt(t)`, the summary as it read
then (each feed's `valid_until` its row time plus `staleMin`, so the live rules apply unchanged),
with a reason for each feed without a value (`gap`, `before_first`). The mode is Recorded when one
of protons, X-rays, Kp, wind or field has a value, else Modeled; the timeline reads it, falling
back to the archive index's days while the files load. The frame loop never waits: the conditions
are recomputed from memory four times a second while the clock moves, and a miss starts
`series.prefetch(t, rate)` (day files up to 1 h/s, then the hourly and daily rollups). The
magnetopause follows the wind and field recorded then when both have a value (its label says "·
recorded"), else the defaults. The series client is the shared one (`apps/shared/series`), created
by the scene with `poll: 0` and the page's one poll of `summary.json` as `live`: it takes each new
summary from that poll and never fetches the file itself, and a new summary makes it read again
every file whose period was still open when it was read (the latest windows, a day file, the
month's hourly rollup, the year's daily rollup). It is published on `RS_APP` as `series` for the
card's Details and the time panel.

The toolbar (`src/now/toolbar.js`) opens the two drawers and More (`src/now/more.js`: the tour,
the game, the explorer, the wiki, the shortcuts, the version). On the left, Layers
(`src/hud/controls.js`: Views, the populations, Display) opens under the Now card, which shrinks
to its one-line pill; on the right, Dose and spectra (`src/hud/panels.js`) names the place and
holds the Dose tab (`src/dose.js`) and the Spectra tab (`src/probe.js`). The open drawers are on
the body (`data-left`, `data-right`), which the styles and the address read (`u=layers`,
`u=dose`, `u=spectra`). On a phone (`src/now/media.js`: narrow or short windows) each drawer is
a sheet over a tab bar of four (`src/hud/sheets.js`), half or full height by its handle, and the
navigation bar moves into Places (`src/now/places.js`, `data-left="places"`, `u=places`); on its
side the sheets are a panel on the right. Share (`src/now/share.js`) builds the link and its
words (`apps/shared/share.js`); the system share sheet, the shell's bridge or the share popover
send it.
The legend is a row of names at the bottom left, with the scale line; "Legend" opens the full one.

Dose and spectra reads the model through the model engine (`apps/shared/engine`, a Web Worker
with its fallbacks, as the spectrum explorer does): `call(op, args)`, latest wins per channel,
protocol 1's `probe` and `doses` ops, results kept by id so another wall does not resend the
spectra. The scenario (`probeScenario`, `apps/shared/scenario.js`) takes Kp as NOAA measures it while the clock is live
(the value of the Now card's dose input when the derived product is valid, else SWPC's newest
3-hour Kp), and 2 otherwise. The spectrum and the orbit tracker are drawn by the shared chart. At
the ISS orbit the Dose tab sets the model's absorbed dose inside the station beside the DOSIS
range, and says in one line why its numbers are not the Now card's when its inputs differ (a
simulated event, the clock not live, φ or the belts set by hand or different from the card's, a
different wall).

## The build

`tools/build-site.mjs` produces a folder of static files:

| Output                                          | From                                                              |
| ----------------------------------------------- | ----------------------------------------------------------------- |
| `index.html`                                    | the 3D explorer                                                   |
| `particles/`, `lab/`, `collisions/`, `silicon/` | the primer and the labs                                           |
| `explorer/index.html`                           | the spectrum explorer                                             |
| `mission/index.html`                            | the Fly to Mars game                                              |
| `wiki/*.html`                                   | `site/wiki/*.md`, rendered by `tools/lib/wiki.mjs`                |
| `download/*.html`                               | each app as one self-contained file                               |
| `assets/`                                       | scripts and styles with a content hash in the name, and the fonts |
| `assets/engine-*.js`                            | the model engine, `apps/shared/engine/entry.js`                   |
| root files                                      | `site/static/`: icons, manifest, `robots.txt`, link-preview card  |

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
- **One set of design tokens, one header, one set of controls.** `site/styles/tokens.css` and
  `site/styles/ui.css` are prepended to each surface's styles. `tools/lib/header.mjs` fills
  `{{siteBrand}}` and `{{siteNav}}` from `site/templates/header.html`; a page writes its name and at
  most two actions between them. A class names a role: one `rs-btn--primary` per screen.
- **Terms explain themselves.** Every unit and abbreviation on screen is written with `term()`
  (`apps/shared/terms/term.js`) and takes its sentence from `apps/shared/terms/glossary.json`, which
  also makes the wiki's glossary. `tools/visual/terms.mjs` opens each page and lists any that are not.
- **No cookies.** The 3D explorer keeps four flags in local storage and the game two settings and a flight in progress, the primer its progress and the lab one flag; a
  service worker caches the pages, and the series client caches downloaded measurements. The wiki's
  privacy section lists them.

## Reusable checklist

- [ ] A new fact has one owner; everything else renders or imports it.
- [ ] A new table has a manifest entry and a generator.
- [ ] A new page declares the shared head, so it carries the content security policy.
- [ ] A new debt is written down here, not left in a comment.
