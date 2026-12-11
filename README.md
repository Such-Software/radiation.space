# radiation.space

Estimates of the space radiation environment from interstellar space to low Earth orbit: particle
and photon spectra, spectra behind a spacecraft wall, and absorbed dose and dose equivalent in
water and silicon.

![The 3D explorer near Earth: the radiation belts, a spacecraft orbit and the probe panel](docs/images/explorer-3d.jpg)

Four interfaces share one model:

- **3D explorer.** Populations rendered as tracers from the heliopause to low Earth orbit, with
  dose evaluation at any point, on a live clock with NOAA space weather or replaying a past storm.
- **Spectrum explorer.** Differential spectra and binned fluxes for any orbit on the precomputed
  grid or any heliocentric distance, unshielded or behind an aluminum wall.
- **Fly to Mars.** A game: plan a crewed transfer and keep the crew's dose under its limit.
- **Wiki.** Methods, parameters, references and expected accuracy of each model.

The models are compared with measurements not used in their fitting. Accuracy ranges from tens of
percent to a factor of 2 or 3 depending on the component. The estimates are intended for
education and early trade studies; they are not a substitute for a mission radiation analysis
and are not medical advice.

## Quick start

Node 22 or later (`.nvmrc` pins the version we build with) is the only requirement for the site, the browser model and its tests.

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

| Path               | What it is                                                                                                                                                                                |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `engine/`          | `spacerad`, the Python reference engine. It is compared with measurements, and it computes what a browser cannot: the trapped-particle models through IRBEM and shielding through Geant4. |
| `model/`           | The browser model: a dependency-free JavaScript port of the engine, held to it by parity tests.                                                                                           |
| `data/`            | The precomputed tables with their recorded hashes, the catalog of references, and the registry of models.                                                                                 |
| `apps/viz3d/`      | The 3D explorer.                                                                                                                                                                          |
| `apps/explorer/`   | The spectrum explorer.                                                                                                                                                                    |
| `apps/mission/`    | The Fly to Mars game.                                                                                                                                                                     |
| `apps/shared/`     | What the apps share: the charts, the live series client, the engine worker, the scenario and link helpers.                                                                                |
| `services/ingest/` | The server-side job that fetches NOAA SWPC feeds every five minutes and writes the live directory the pages read, with our own archive and the dose of the present.                       |
| `site/`            | The wiki pages, the shared design tokens and the page templates.                                                                                                                          |
| `tools/`           | The site build and the checks.                                                                                                                                                            |
| `docs/`            | Documentation for people working on the project. Start at [docs/README.md](docs/README.md).                                                                                               |

Two engines, one answer: the Python engine is compared with measurements, and the browser model
is tested against the Python engine, to 5 % in free space and 6 % behind a wall (8 % for a storm
spectrum behind a wall). Where the comparison is unflattering we say so: inside the Space Station
the model reads 1.3 to 1.8 times the measured absorbed dose (see the wiki's validation page).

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
