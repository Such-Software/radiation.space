# Documentation map

> Status: stable · Updated 2026-11-15 · Applies to: the whole repository

Documentation for people working on radiation.space. The explanations of the physics, written
for people using the site, live in the wiki under `site/wiki/` and are published with it.

## Use it

- [Features](features.md): what the project can do, each with its owner document.
- [Command-line reference](reference/cli.md): the model from a terminal. Generated.
- [The Python engine](../engine/README.md): install it, run it, call it.

## Work on it

- [Workflows](workflows.md): run the checks, change a model, add a reference, add a wiki page,
  rebuild a table, cut a release.
- [Contributing](../CONTRIBUTING.md): the rules a change has to keep.

## Understand it

- [Architecture overview](architecture/overview.md): the two engines, the tables, the build,
  and why each is shaped the way it is.
- [Packaging for phones and tablets](architecture/mobile.md): how the static site becomes an
  installable app.
- [Live data](architecture/live-data.md): how measured space weather reaches the page, and
  the rules that keep the path extensible.
- [Charts](architecture/charts.md): the site's own chart for spectra and live data, its touch
  plan, export and text alternative.
- [State and links](architecture/state-and-links.md): the 3D explorer's share state, the v2
  link format, the address bar following the view, and links written before v2.
- [Geant4 in the engine](../engine/GEANT4.md): the shielding matrices and direct runs.

## Reference, generated

- [Where each reference is used](reference/references.md)
- [Command-line options](reference/cli.md)
- [Validation results](../engine/validation/VALIDATION_RESULTS.md)

## How do I know it worked?

`make check` is the single gate. It ends with `check: passed`, and each step names what it
verified: tests, citations, table hashes, documents, the build, and the built site.

## Reusable checklist

- [ ] A new document is linked from this map.
- [ ] A new feature has a row in [features.md](features.md) with an owner document.
- [ ] Generated reference was regenerated with `make reference`, not edited.
