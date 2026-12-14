---
title: License, credits and privacy
nav: License and credits
summary: License, third-party software and data, data collection, and disclaimer.
status: draft
updated: 2026-12-13
---

## License

Source code, models and precomputed tables are released under the MIT License by Such Software
LLC.

## Corrections

Errors in constants, interpretations of the literature, citations or comparisons can be reported
through the project repository.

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

The site consists of static files and sets no cookies.

{{analytics-notice}}

The site keeps a few small items in the browser's own storage, none of which leaves the device:

- The 3D explorer keeps four entries in local storage: whether this browser has visited, how many
  times the opening hints were shown, whether the introduction was dismissed, and which
  population cards have been opened.
- The game keeps two settings in local storage: the assist mode and the reduced-motion choice.
- To open quickly and to work offline, the pages and their scripts are kept in the browser's
  cache by a service worker, and the measurements already downloaded for the charts are kept in
  cache storage.

Clearing site data removes all of it.

## Disclaimer

The estimates are intended for education and early trade studies and are provided without
warranty. They are not a substitute for a mission radiation analysis and are not medical advice.
