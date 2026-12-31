# Features

> Status: stable · Updated 2026-12-27 · Applies to: the whole repository

Everything the project does that a user or a developer can see, each with the document that
owns it. A feature without an owner document is hidden; add the row when you add the feature.

## The model

| Feature                            | What it does                                                              | Owner                                                                         |
| ---------------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Scenario evaluation                | Spectra of every population for an Earth orbit or a heliocentric distance | `model/src/evaluate.js`; wiki: Units and conventions                          |
| Galactic and anomalous cosmic rays | Z = 1 to 28 and electrons, with solar modulation and radial dependence    | wiki: Galactic cosmic rays, Anomalous cosmic rays                             |
| Solar events                       | Reference particle events, flare photons, solar neutrons                  | wiki: Solar energetic particles, Solar flares, Solar-flare neutrons           |
| Near-Earth populations             | Trapped belts, geomagnetic cutoff, atmospheric secondaries                | wiki: The radiation belts, Geomagnetic shielding, Atmospheric secondaries     |
| Other populations                  | Jovian electrons, cosmic background, quiet Sun, plasma                    | wiki: Jovian electrons, Photons, Plasma                                       |
| Shielding fold                     | Spectra behind 0.3 to 100 g/cm² of aluminum                               | wiki: Shielding                                                               |
| Dose                               | Absorbed dose and dose equivalent, by species                             | wiki: Dose                                                                    |
| The lunar surface                  | Dose on the ground and under soil, checked against Chang'e 4              | `model/src/moon.js`, `engine/spacerad/moon.py`; wiki: The surface of the Moon |
| Dose to targets                    | A person and a chip behind any wall or habitat, at organ depth            | `model/src/targets.js`; wiki: Dose                                            |
| Caveat flags                       | Notes that apply to the chosen scenario, returned with the result         | wiki: Units and conventions                                                   |
| Command-line tool                  | CSV of binned or differential spectra, and dose                           | [reference/cli.md](reference/cli.md)                                          |

## The explorers

The [photon lesson](../site/wiki/particles.md#follow-a-photon) combines an optical bench, four challenges
and a guided demonstration. The quantum eraser compares detector patterns before and after a rotating analyzer. The [activity workflow](workflows.md#add-a-primer-activity) covers the shared lesson controls.

| Feature              | What it does                                                                           | Owner                                                              |
| -------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| 3D explorer          | Populations as tracers from the heliopause to low orbit; tour; presets                 | wiki: Using the explorers, What the 3D view draws                  |
| Terms                | Every unit and abbreviation explains itself on tap, hover or focus; one glossary       | `apps/shared/terms/`; wiki: Glossary                               |
| Full screen          | On Android, from the menu of a view that fills the screen                              | [architecture/mobile.md](architecture/mobile.md)                   |
| Share                | Live or this moment, with or without the place; system share sheet; words with time    | [architecture/state-and-links.md](architecture/state-and-links.md) |
| Coach line           | First visits: how to move around, and the tour; never back once dismissed              | wiki: Using the explorers                                          |
| Probe                | Spectra at a body, on an orbit or at a pinned point                                    | wiki: Using the explorers                                          |
| Dose here            | Dose to a person and a chip at any point, on a ladder of reference doses               | wiki: Dose                                                         |
| Deep-space probes    | Voyagers, New Horizons, Pioneers on Horizons tracks; distance, light time              | wiki: Using the explorers                                          |
| Live space weather   | Opens at the present; measured NOAA conditions, magnetopause from L1 wind              | [architecture/live-data.md](architecture/live-data.md)             |
| Storm replays        | Time panel: the record as tracks with storms; scrub or replay; the card as it was then | [architecture/overview.md](architecture/overview.md)               |
| Measured inputs      | φ, Kp and a fitted SEP spectrum from the recorded measurements at a time               | [architecture/live-inputs.md](architecture/live-inputs.md)         |
| Dose now             | Model dose for the measured inputs at the ISS, deep space and GEO, with likely ranges  | [architecture/live-data.md](architecture/live-data.md#dose-now)    |
| Solar event playback | Photons, neutrons and protons leaving the Sun at their true speeds                     | wiki: What the 3D view draws                                       |
| Small-screen layout  | Four tabs, Places, sheets at two heights, a landscape side panel; touch-sized targets  | [architecture/mobile.md](architecture/mobile.md)                   |
| Scripted views       | Starting state from the address, for links and screenshots                             | wiki: Using the explorers                                          |
| Spectrum explorer    | Spectra, editable energy bins, nuclei table; CSV copy, spectrum CSV and image export   | wiki: Using the explorers                                          |
| One-file copies      | Each app as a single file that works without a network                                 | [architecture/overview.md](architecture/overview.md#the-build)     |
| Installable site     | Manifest and a service worker that opens the site offline and never caches live data   | [architecture/mobile.md](architecture/mobile.md)                   |

## The Mars game

| Feature             | What it does                                                                                    | Owner                                                              |
| ------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Fly to Mars         | Plan a crewed cruise (window, transit, wall), fly it through real storms, arrive by aerocapture | wiki: Fly to Mars: what is real                                    |
| Save and resume     | Close the page in flight and carry on from the same day, with the same dose                     | [architecture/state-and-links.md](architecture/state-and-links.md) |
| Zero-g shelter dash | Push off rails, carry water panels to the shelter's thinnest sectors in a storm                 | wiki: Fly to Mars: what is real                                    |
| Course corrections  | Two trajectory-correction burns flown with one axis; fuel and accuracy feed the arrival         | wiki: Fly to Mars: what is real                                    |
| Launch now          | The Mars window open today, with the newest φ and storms drawn by the launch date               | wiki: Fly to Mars: what is real                                    |
| Result and card     | Dose against the career limit, stars, what-ifs, a Curiosity check, a shareable link and PNG     | wiki: Fly to Mars: what is real                                    |
| Mission data        | Doses, storms and transfers computed ahead of time, with a drift test                           | `tools/build-mission-data.mjs`; `data/mission.json`                |

## Trust and provenance

| Feature            | What it does                                                                                                              | Owner                                                                                    |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Reference catalog  | One entry per cited work, with its record checked against the publisher                                                   | [workflows.md](workflows.md#add-or-correct-a-reference)                                  |
| Reference audit    | Fails on a broken or unused citation; generates the where-used table                                                      | [reference/references.md](reference/references.md)                                       |
| Model registry     | Method, validation and expected accuracy of each component, rendered by the wiki                                          | `data/models.json`; wiki: How far to trust each component                                |
| Table provenance   | Description, generator, tools and hash of each precomputed table                                                          | [workflows.md](workflows.md#rebuild-a-precomputed-table)                                 |
| Validation         | Comparisons with measurements, regenerated by script                                                                      | [../engine/validation/VALIDATION_RESULTS.md](../engine/validation/VALIDATION_RESULTS.md) |
| Parity tests       | The browser model held to the Python engine                                                                               | [architecture/overview.md](architecture/overview.md#two-engines-one-answer)              |
| Site checks        | No cross-origin resource except configured analytics, the exact content security policy on every page, no dead local link | [architecture/overview.md](architecture/overview.md#the-build)                           |
| Optional analytics | One cookieless Umami script, declared in `site/analytics.json`, off by default                                            | [workflows.md](workflows.md#turn-analytics-on-or-off)                                    |
| Updates form       | Email signup on the contact page, off unless `SITE_SIGNUP` configures an endpoint; fires the `lead` event                 | [workflows.md](workflows.md#turn-the-updates-form-on-or-off)                             |
| Reference pages    | A static page per isotope, element, lesson and curated storm, built from the data the apps use                            | [workflows.md](workflows.md#change-the-reference-pages)                                  |
| Sitemap and cards  | `sitemap.xml`, a canonical address on every page, and a link-preview card for each app                                    | [workflows.md](workflows.md#search-engines-and-link-previews)                            |

## The Python engine

| Feature              | What it does                                                           | Owner                                      |
| -------------------- | ---------------------------------------------------------------------- | ------------------------------------------ |
| Any orbit, any point | Orbit averages and point evaluations through IRBEM                     | [../engine/README.md](../engine/README.md) |
| Dose against depth   | SHIELDOSE-2 through IRBEM                                              | [../engine/README.md](../engine/README.md) |
| Geant4 runs          | Response matrices for a new wall, or a direct run on your own geometry | [../engine/GEANT4.md](../engine/GEANT4.md) |

## Reusable checklist

- [ ] Every shipped feature has a row and an owner that says how to use and verify it.
- [ ] A removed feature has its row removed in the same change.
