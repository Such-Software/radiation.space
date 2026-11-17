# Changelog

Notable changes to radiation.space. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Optional analytics: one cookieless, self-hosted Umami script, declared in the
  `SITE_ANALYTICS` build variable or `site/analytics.json`, and off without either. The content security policy opens only that origin,
  the tag reports only from the listed hostnames and honors Do Not Track, the one-file copies
  never carry it, and the wiki's privacy section states what the build does.
- 3D explorer: a dose strip for the selected spacecraft orbit, giving the modeled absorbed dose
  behind 10 g/cm² Al and, for the ISS orbit, the DOSIS measurement in the Columbus module.
- 3D explorer: orbit classes (LEO, MEO, GEO, HEO). Rings, markers, trails and labels take the
  class color, every ring is labeled, and overlapping labels are dropped.
- 3D explorer: a Dose tab on small screens.

### Changed

- 3D explorer: the clock tops out at 5 days/s instead of 1 yr/s, with finer steps below 1 h/s.
- 3D explorer: the default view shows the radiation belts and galactic protons only; Earth's
  field lines and the magnetopause start hidden, and fewer field lines are drawn when shown.
- 3D explorer: planet orbits fade out near a body, where they crossed the view as straight lines.
- 3D explorer: on small screens the welcome card is a title and two buttons.

### Fixed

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
