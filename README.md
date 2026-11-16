# radiation.space

Source-traceable estimates of the space radiation environment, from the heliosphere down to low
Earth orbit: which particles are out there, with what energies, what gets through a spacecraft
wall, and the dose to a person or a chip behind it.

![The 3D explorer near Earth: the radiation belts, a spacecraft orbit and the probe panel](docs/images/explorer-3d.jpg)

It is three things built on one model:

- **A 3D explorer.** The populations as moving tracers, from the edge of the heliosphere to a
  spacecraft in low orbit. Click anywhere for the dose there.
- **A spectrum explorer.** Differential spectra and fluxes in energy bins you choose, for any
  orbit on a grid or any distance from the Sun, outside or inside an aluminum wall.
- **A wiki.** How each number is computed, what it rests on, and how far to trust it.

Every constant, fit and reference value is cited from one catalog of 104 works. The models are
compared with measurements they were not fitted to, and the comparisons that came out badly are
published with the rest.

These are estimates for learning and early trade studies, good to tens of percent in the best
cases and to a factor of 2 or 3 in the worst. They are not a substitute for a mission radiation
analysis, and nothing here is medical advice.

## Quick start

Node 24 is the only requirement for the site, the browser model and its tests.

```
npm ci
make check      # formatting, tests, audits, build, checks on the built site
make site       # build the static site into dist/
make serve      # http://127.0.0.1:8080/, this machine only
```

The built site is a plain folder with relative links. It works from any static host, from disk,
or as the web root of a mobile app shell. It loads nothing from any other origin, unless a
deployment turns on its one optional analytics script (the `SITE_ANALYTICS` build variable, or `site/analytics.json`).

The model also runs from the command line:

```
node model/cli.js --orbit 400,51.6 --phi 600 --species H,n --edges 1,10,100,1000
node model/cli.js --ip 1 --phi 450 --shield 10 --dose
```

## How it fits together

| Path             | What it is                                                                                                                                                                                |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `engine/`        | `spacerad`, the Python reference engine. It is compared with measurements, and it computes what a browser cannot: the trapped-particle models through IRBEM and shielding through Geant4. |
| `model/`         | The browser model: a dependency-free JavaScript port of the engine, held to it by parity tests.                                                                                           |
| `data/`          | The precomputed tables with their recorded hashes, the catalog of references, and the registry of models.                                                                                 |
| `apps/viz3d/`    | The 3D explorer.                                                                                                                                                                          |
| `apps/explorer/` | The spectrum explorer.                                                                                                                                                                    |
| `site/`          | The wiki pages, the shared design tokens and the page templates.                                                                                                                          |
| `tools/`         | The site build and the checks.                                                                                                                                                            |
| `docs/`          | Documentation for people working on the project. Start at [docs/README.md](docs/README.md).                                                                                               |

Two engines, one answer: the Python engine is validated against measurements, and the browser
model is tested against the Python engine, to 5 % in free space and 6 % behind a wall.

## Where to read next

- [docs/README.md](docs/README.md): the map of the documentation.
- [docs/workflows.md](docs/workflows.md): how to run the checks, change a model, add a reference
  or rebuild a table.
- [docs/architecture/overview.md](docs/architecture/overview.md): why it is shaped this way.
- [engine/README.md](engine/README.md): the Python engine on its own.
- [CONTRIBUTING.md](CONTRIBUTING.md): how to report an error or send a change.

## License

MIT; see [LICENSE](LICENSE). Third-party software, data and the published measurements we use
are credited in [NOTICE](NOTICE).
