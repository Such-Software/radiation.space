---
title: License, credits and privacy
nav: License and credits
summary: License, third-party software and data, data collection, and disclaimer.
status: draft
updated: 2026-12-28
---

## License

[Source code](https://github.com/Such-Software/radiation.space), models and precomputed tables are
released under the MIT License by Such Software LLC.

## Corrections

For a discrepancy in a calculation, include the shared view or exported spectrum, the UTC
time, location, energy range, shielding, and the expected and observed values with units.
For a citation error, include the [catalog entry](references.md) and the page, figure or
table in the original publication. This lets us reproduce the comparison before changing
the model or the text.

## Third-party software and data

| Component                                                         | Author                                  | License                                  |
| ----------------------------------------------------------------- | --------------------------------------- | ---------------------------------------- |
| Geant4, particle transport for shielding                          | Geant4 Collaboration                    | Geant4 Software License                  |
| IRBEM, trapped-particle models and magnetic field                 | IRBEM contributors                      | LGPL-3.0                                 |
| SpacePy, Python interface to IRBEM                                | SpacePy team                            | Python Software Foundation style license |
| AP8 and AE8 trapped-particle models                               | NASA National Space Science Data Center | Public domain                            |
| three.js, 3D rendering                                            | three.js authors                        | MIT                                      |
| Natural Earth coastlines, through world-atlas and topojson-client | Natural Earth; Mike Bostock             | Public domain; ISC                       |
| Earth by day and by night (Blue Marble, Black Marble 2016)        | NASA Earth Observatory                  | Public domain                            |
| IBM Plex typefaces                                                | IBM Corp.                               | SIL Open Font License 1.1                |
| marked, wiki rendering                                            | marked contributors                     | MIT                                      |

The Moon, Mercury, Venus atmosphere, Mars, Jupiter, Saturn, Uranus, Neptune and Saturn's
rings use [Solar System Scope textures](https://www.solarsystemscope.com/textures/) by INOVE,
licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We converted the
globe maps from JPEG to WebP and kept the original ring PNG. These illustrations include
enhanced colors and reconstructed terrain. The planets turn using the leading spin and pole
terms from [JPL's planetary constants](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/pck/pck00011.tpc).
Cloud patterns are fixed to the maps. The Moon keeps its near side facing Earth.

The Station is a schematic based on [NASA's configuration diagram](https://www.nasa.gov/wp-content/uploads/2023/12/iss-2024-calendar.pdf)
and [roll-out array dimensions](https://www.nasa.gov/blogs/spacestation/2023/06/15/nasa-spacewalkers-finish-installing-roll-out-solar-array/).
The displayed size is exaggerated. The panels track the Sun in an idealized pose.

Tables produced with Geant4 and IRBEM are outputs of this project. Measurements used for
validation belong to the collaborations that published them and are cited in
[references](references.md).

## Privacy

The pages and model run in the browser. A separate job retrieves [space weather
measurements](live-space-weather.md#how-the-data-reach-the-page) and serves them from this
site. The site sets no cookies.

{{analytics-notice}}

{{signup-notice}}

We use the browser’s local storage and cache for the following purposes.

- The 3D explorer records whether this browser has visited, how many
  times the opening hints were shown, whether the introduction was dismissed, and which
  population cards have been opened.
- The Mars game remembers the assist mode, the reduced-motion choice and a flight in
  progress, so you can resume it. A saved flight is kept for 30 days, until you land or
  until you abandon it.
- The particle primer keeps your place, the steps you have looked at and your quiz answers.
- The collision lab remembers that you have seen its hint about viewpoints.
- To open quickly and to work offline, the pages and their scripts are kept in the browser's
  cache by a service worker, and the measurements already downloaded for the charts are kept in
  cache storage.

Clearing site data removes all of it.

## Disclaimer

The estimates are intended for education and early trade studies and are provided without
warranty. They are not a substitute for a mission radiation analysis and are not medical advice.
