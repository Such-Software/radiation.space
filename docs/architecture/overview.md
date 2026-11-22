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
- `apps/` are the two explorers. `site/` is the wiki and the shared look.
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
  writes integral fluxes and doses to `model/test/fixtures/python_reference.json`. The browser
  model must reproduce them to 5 % in free space and 6 % behind a wall.
- **Property tests.** `model/test/properties.test.js` asserts what must hold whatever the
  constants are: modulation lowers the flux, a thicker wall stops more of a storm, parts sum to
  totals.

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

Both explorers are plain browser code bundled by esbuild.

- `apps/viz3d/` draws with three.js. Every tracer position is a closed-form function of time
  and a per-tracer seed, evaluated in the vertex shader, so it needs no compute shaders and no
  per-frame work on the CPU. A floating origin and a logarithmic depth buffer keep the view
  stable from 100 AU down to a few hundred kilometers.
- `apps/explorer/` is one page of controls and Plotly charts.

`apps/viz3d/src/main.js` is being split into modules along its section banners, a block at a
time and without changing behavior. It still holds the scene, the camera flights, labels,
picking, the cards and tour, and the frame loop. Already apart:

- `state/`: the state store (`store.js`); the address, decoded by `url.js` (codec v2 in
  `codec.js`, older links in `legacy.js`), and kept in step with the view by `history.js`
  (see [State and links](state-and-links.md)); nothing else reads or writes the query.
- `boot.js`: what the address asks for at load (a preset, a focus, an event, the tour), or the
  opening flight.
- `time.js` (the simulated clock), `live/conditions.js` (going live, the measured magnetopause,
  the space weather strip), `hud/` (the controls, the scale line, the probe and dose panels, the
  small-screen sheets), `format.js` and the data part of `scene/probes3d.js`.

Each extracted module is a factory installed where its block stood. Until the split is finished
they share a transitional app context (`app.js`) through which a moved block calls code that has
not moved yet; `frame()` hands a frame context to their `update(F)` steps in a fixed order.
`testhook.js` gives regression tooling a state snapshot, without a query parameter, when the
harness asks for one.

## The build

`tools/build-site.mjs` produces a folder of static files:

| Output                | From                                                              |
| --------------------- | ----------------------------------------------------------------- |
| `index.html`          | the 3D explorer                                                   |
| `explorer/index.html` | the spectrum explorer                                             |
| `wiki/*.html`         | `site/wiki/*.md`, rendered by `tools/lib/wiki.mjs`                |
| `download/*.html`     | each explorer as one self-contained file                          |
| `assets/`             | scripts and styles with a content hash in the name, and the fonts |
| root files            | `site/static/`: icons, manifest, `robots.txt`, link-preview card  |

Design choices, each with its reason:

- **Relative links only.** The same folder works on a host, from disk, and inside an app shell.
  The one exception is the link-preview image, which previews require as an absolute URL.
- **No resource from another origin.** Fonts and libraries are bundled. Every hosted page
  declares a content security policy that allows this origin only, and
  `tools/site-check.mjs` scans the output for violations and for dead local links.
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
