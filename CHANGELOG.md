# Changelog

Notable changes to radiation.space. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- 3D explorer: short, readable links to a view (version 2: `?v=2&t=20031028T1110Z&r=600&l=storm`).
  The address bar follows the view, so copying it shares what is on screen; going somewhere new,
  following an orbit, going live or setting the time adds a history step that Back returns from,
  and on touch screens Back also closes the dose panel and the sheets. A link without a time opens
  live; a moment opens paused, or playing with a rate. Every older link keeps working and is
  rewritten once in the new form, a pixel pin as a point in space. Format and rules:
  `docs/architecture/state-and-links.md`; the wiki's quick start lists examples.
- 3D explorer: a small public interface for a native shell and tools, `window.radiationSpace`
  (`navigate`, `shareUrl`, `snapshot`, `ready`, version and revision); debug handles stay behind
  `?debug=1`. Share links are always on the public site (`SITE_URL`), whatever origin the page
  runs on.
- 3D explorer: it opens on every steady population (the Everything preset, now one band each and
  no synthetic storm; the old heavy set is "All bands"). A first visit starts on the Sun and flies
  in to Earth's belts, which light up on arrival.
- 3D explorer: emphasis. A featured population sparkles and glows while the others dim: each tour
  stop keeps every population in view and features its own; a population card, a hover on a legend
  name and the idle highlights (one population in view now and then, with its name) use it too.
- 3D explorer: glow, a bloom over the particle populations and the Sun drawn as a separate
  additive pass, so planets and colors are untouched; it switches itself off on a device that
  cannot keep up. Glow and Highlights are switches under Display.
- Link previews: a 1200 x 630 card (`og.jpg`) of the explorer with the title, and PNG icons for
  iOS home screens and the web manifest, all rendered by `tools/render-cards.mjs`.
- 3D explorer tour: two stops, "Voyager 1, a light-day out" (the outer heliosphere from 400 AU,
  with Voyager 1's measured crossings) and "Space weather now" (the live strip; skipped when no
  live data is served).
- 3D explorer: `?focus=` also takes an orbit (`iss`, `geo`, `molniya`, ...) and follows it.
- 3D explorer: deep-space probes. Voyager 1 and 2, New Horizons and Pioneer 10 and 11 fly on their
  JPL Horizons trajectories (`data/spacecraft.json`, launch to 2050, Hermite-interpolated, within
  100 km of Horizons at the flybys). In focus a probe shows its distance from the Sun and Earth, the
  one-way light time (Voyager 1 passed one light-day on 2026-11-18 near 10:17 UTC), its speed and
  its heliosphere region, decided for the Voyagers by their measured termination-shock and
  heliopause crossings, which are marked on the tracks. Cruise runs the clock at a day per second;
  the dose panel gives free-space dose at the probe. A schematic craft points its dish at Earth.
- 3D explorer: the Moon, at its position from a low-precision lunar series, with its orbit and a
  place in the top bar. Its own effect on radiation is not modeled yet.
- 3D explorer: the navigation bar is one row of drawn icons, Free then the Sun and planets, sized
  to read as the solar system; names are in the tooltips.
- Live space weather. A server-side job (`services/ingest`) records NOAA SWPC GOES protons and
  X-rays, Kp, L1 solar wind and field, the NOAA scales and SWPC alerts every five minutes into a
  same-origin `/live/` directory and a growing archive, and alerts operators through such-hq when
  a feed goes stale. The 3D explorer opens live (the present, real time): a strip under the clock
  shows the measured conditions, stale values are marked as such, and the magnetopause follows
  the measured solar wind. The "Now" button became "Live". Wiki: Live space weather.
- Optional analytics: one cookieless, self-hosted Umami script, declared in the
  `SITE_ANALYTICS` build variable or `site/analytics.json`, and off without either. The content security policy opens only that origin,
  the tag reports only from the listed hostnames and honors Do Not Track, the one-file copies
  never carry it, and the wiki's privacy section states what the build does.
- 3D explorer: a dose strip for the selected spacecraft orbit, giving the modeled absorbed dose
  behind 10 g/cm² Al and, for the ISS orbit, the DOSIS measurement in the Columbus module.
- 3D explorer: orbit classes (LEO, MEO, GEO, HEO). Rings, markers, trails and labels take the
  class color, every ring is labeled, and overlapping labels are dropped.
- 3D explorer: a Dose tab on small screens.
- Geant4 aluminum shell responses at 60 and 100 g/cm², extending the shielding range from 0.3 to
  100 g/cm².
- Shielding: the ISS interior distribution of Koontz et al. (2005), folded sector by sector, as a
  wall choice in the dose panel. The ISS dose strip uses it: 0.43 mGy/day at solar minimum and
  0.32 at solar maximum, against 0.195 to 0.36 measured in Columbus (DOSIS), where a single
  10 g/cm² wall gave 0.89.
- 3D explorer: a schematic 3D model of the ISS (Blender, generated by `apps/viz3d/models/iss.py`)
  at the ISS orbit when following it or close, with its solar arrays tracking the Sun.
- Every page footer credits Such Software, with a link to the product page.
- 3D explorer: a free view. Esc, the Free button or a second click on the body in focus leaves
  the body where the view is, and right-drag or Shift-drag then moves the view.

### Changed

- 3D explorer: a version 2 link that names a view opens on it without the opening flight, and the
  welcome and hint appear as on the bare address; only `shot=1` turns all three off. Links
  without a version keep the old rule, where any parameter made a scripted view.
- 3D explorer source: `main.js` is split into modules (state store and address, boot, clock,
  live conditions, the scene's renderer, world, probe tracks, populations, emphasis, flights and
  orbit rings, labels, controls, panels, sheets, pointer, keyboard, cards, tour, highlights,
  opening flight) and a frame loop with a fixed, tested step order; `main.js` only wires them.
  Each step was a move with no change in behavior, checked against before-and-after screenshots
  and state snapshots. A parameter-free state hook (`testhook.js`) serves regression tooling.
- 3D explorer: past four populations the legend folds to one line of names (Fluxes expands it).
  Camera flights bring the target into view while zooming in, and pull back before moving out.
- Spectrum explorer: dark, on the site palette, like the 3D view and the wiki (a light palette
  remains under `data-theme="light"`); its date starts on today; the heliocentric distance reaches
  200 AU, with Neptune and Voyager 1 presets.
- Wiki on phones: the contents start folded under their summary line, so the article comes first.
- 3D explorer on phones: every body and the probe menu fit in the top bar, which no longer
  scrolls them out of sight; the scale line fits the screen.
- Scene labels hide when they would land under a panel or on top of another label, instead of
  poking out at panel edges; probe names win over crossing labels.
- The scale line leads with the distance and names the magnification second, in short form.
- A probe opens seen from its sunlit side, so the dish shows its lit face; its label clears the
  drawn craft. While cruising, the button reads "Back to now".
- Site copy states the current scope: interstellar space to low Earth orbit, on a live clock.
- Beyond the heliopause the model flag says the cosmic rays are the unmodulated interstellar
  spectrum and there are no ACRs, instead of calling ACRs unmodeled. The cosmic-ray cloud's radial
  table reaches 316 AU.
- 3D explorer: an address that names a focus (`?focus=mars`) is no longer overridden by the
  starting preset.
- GCR nuclei below 346 MeV/n take the proton spectral shape measured by Voyager 1 beyond the
  heliopause (H/He 12.2 ± 0.9, Cummings et al. 2016), scaled to meet Badhwar-O'Neill 2014 at
  346 MeV/n. BON14 overestimated low-energy helium there by up to ×100; the interstellar dose
  behind 0.3 g/cm² falls from 5.4 to 2.9 mGy/day. The ACR oxygen fit was redone against the
  same HELIOS bins (3.452e-5, index 3.594), and ACRs are now zero beyond the heliopause.
- 3D explorer: the navigation, clock, scale line and legend stack in one column between the side
  panels, so they no longer overlap each other or the panels at medium widths.
- 3D explorer: the dose panel's wall defaults to the ISS interior on the ISS orbit; a choice made
  in the menu holds until the probe moves elsewhere.
- 3D explorer: the ISS model is drawn no wider than 40 % of Earth's radius on screen and gives
  way to the orbit marker when smaller.
- 3D explorer: the clock tops out at 5 days/s instead of 1 yr/s, with finer steps below 1 h/s.
- 3D explorer: the default view shows the radiation belts and galactic protons only; Earth's
  field lines and the magnetopause start hidden, and fewer field lines are drawn when shown.
- 3D explorer: planet orbits fade out near a body, where they crossed the view as straight lines.
- 3D explorer: on small screens the welcome card is a title and two buttons.

### Fixed

- 3D explorer: an idle highlight could freeze the view (the population was drawn inside the
  lookup and could match none). The arrival flash after the opening flight is gone, emphasis is
  gentler, highlights dim the rest only slightly and pick populations with a visible shape, and
  particle size follows the canvas so a 4K screen at scale 1 looks like any other.
- Both engines drew a 1 keV solar-wind peak beyond the termination shock, where there is no
  supersonic solar wind. It now ends at the model's 90 AU shock, flagged; the 3D view takes its
  boundary distances from the model instead of its own copies.
- `?focus=` with a name that is not a body or probe (for example `iss`) threw and left the view
  blank; an unknown name now opens on Earth.
- 3D explorer: camera flights between opposite directions passed through the focused body.
  Flights now turn along a great circle. Panning is off, since it moved the view center off the
  focused body; two-finger gestures zoom. The view no longer flips over the poles.
- 3D explorer: a tap on a touch screen now selects the orbit ring or planet under it.

## [0.1.0] - 2026-11-15

The first structured version. It carries the models and both explorers over from the prototype,
puts them on one model and one build, and adds the reference catalog, the wiki and the checks.

### Added

- The browser model as documented ES modules, one per population, with units and sources on
  every function. It reproduces the prototype model bit for bit.
- A catalog of 104 references with each bibliographic record checked against its publisher, and
  an audit that fails on a broken or unused citation.
- A wiki of 23 pages: one per population, plus shielding, dose, validation, the precomputed
  tables, the limits and the references. Pages cite the catalog and pull their source tables from
  it.
- A provenance manifest with a recorded hash for every precomputed table.
- One static site build: the 3D explorer, the spectrum explorer, the wiki and one-file offline
  copies of both explorers. No page loads anything from another origin, and a check enforces it.
- A small-screen layout for the 3D explorer, with the side panels as bottom sheets.
- Tests: parity of the browser model with the Python engine (49 integral fluxes and 3 doses),
  physical properties of the model, the 3D explorer's geometry, the catalog and the wiki.
- Tests for the Python engine, and a validation script that regenerates its results.

### Changed

- The orbit table is built at the reference engine's own orbit sampling, and its electron grid
  starts at 0.05 MeV, where the trapped-electron model starts returning flux.
- The 3D explorer draws the magnetopause with the Shue et al. (1997) formula, the one the
  reference engine uses and the one it cited. It had used the 1998 form.
- Text follows US spelling throughout.

### Fixed

- Trapped electrons below 1 MeV on low orbits were about 16 % low in the browser, because the
  first node of the orbit table fell where the model returns nothing.
- Several works were cited under the wrong authors, year or venue. The catalog now follows the
  publishers' records and notes each correction.
- The radial-scaling validation figure normalized its curves across a kink at 1 AU, which drew
  the solar particle curve 10 % low beyond 1 AU. The model was not affected.

### Known issues

- The nuclear de-excitation line shares of a flare sum to 1.01, so those lines are 1 % high.
- Four catalog entries could not be confirmed against a publisher record.
- The comparison with SHIELDOSE-2 at thin depths is unresolved; see the validation page.
