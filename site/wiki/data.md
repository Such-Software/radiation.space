---
title: Precomputed tables
summary: Inputs computed offline with IRBEM and Geant4, checked in with recorded hashes.
status: draft
updated: 2026-12-13
---

## From calculations to tables

In the [spectrum explorer](../explorer/?sp=H), changing the orbit changes the incident
proton spectrum. Changing the wall then changes which particles reach the interior.
We compute the expensive parts of both operations in advance.

| Input             | Calculation                                                                                          | Browser use                                                                                                         |
| ----------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Orbit averages    | We sample the magnetic field and the AP8 and AE8 trapped-particle models with IRBEM through SpacePy. | The model combines [trapped fluxes](radiation-belts.md) with the other populations for the selected orbit.          |
| Belt structure    | We tabulate equatorial flux and its variation with field strength for each energy band.              | The [3D view](visual-encoding.md) samples mirror points, where trapped particles reverse direction along the field. |
| Aluminum response | We transport incident particles through spherical shells with Geant4 and score the interior tracks.  | The browser multiplies each incident spectrum by a [response matrix](shielding.md), including secondary particles.  |

## Tables

{{data-manifest}}

We check each file against the SHA-256 digest in the manifest. A matching digest identifies
the exact bytes used for the calculation. A separate [validation](validation.md) compares
the physical predictions with measurements.

## Sampling limits

The orbit table contains 65 circular orbits, combining 13 altitudes from 300 to 20,200 km
with inclinations of 0°, 28.5°, 51.6°, 65° and 98°. Geostationary, Molniya and geostationary
transfer orbits bring the total to 68. For example, the Space Station reference orbit uses
400 km and 51.6°. Its average describes many positions along the path, including passages
through the South Atlantic Anomaly.

The seven simulated aluminum depths are **0.3, 1, 3, 10, 30, 60 and 100 g/cm²**. The
spectrum calculation requires a tabulated depth. The dose calculation can interpolate
between depths and average over [different directions through a habitat](shielding.md#habitats).
A median depth alone cannot reproduce that average.

## Regeneration

From the repository root, with the Python engine and SpacePy installed, we rebuild the
orbit and trapped-particle tables and repack the existing Geant4 matrices. Recomputing
particle transport itself requires `engine/scripts/build_shield_matrices.py` or
`build_regolith_matrices.py` and the environment described in `engine/GEANT4.md`.

```sh
python engine/scripts/build_orbit_data.py
python engine/scripts/build_trapped_data.py
python engine/scripts/build_shield_data.py
python engine/scripts/build_moon_data.py
node tools/data-manifest.mjs --write
python engine/scripts/build_parity_fixture.py
npm test
```

For a read-only check, `npm run audit:data` verifies the digests. The
[implementation comparison](models.md#reference-and-browser-implementations) uses
`model/test/parity.test.js` to compare browser outputs with the Python reference values.
