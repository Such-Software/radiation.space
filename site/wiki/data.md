---
title: Precomputed tables
summary: Inputs computed offline with IRBEM and Geant4, checked in with recorded hashes.
status: draft
updated: 2026-11-16
---

## Purpose

Two model inputs require tools that do not run in a browser:

- **Radiation belts and field geometry:** the AP8 and AE8 models, the reference magnetic field and
  the McIlwain parameter, through the IRBEM library (Fortran).
- **Shielding:** Geant4 transport, about 30 minutes of computation per wall thickness.

These are computed once by the Python reference engine and stored as tables; the browser model
computes everything else.

## Tables

{{data-manifest}}

Each table has a recorded SHA-256; a check fails if a table differs from its record, whether from
an unrecorded rebuild or a manual edit.

## Consequences for the browser model

- **Orbits** are restricted to a grid of 13 altitudes from 300 to 20 200 km by 5 inclinations,
  plus geostationary, Molniya and geostationary transfer. The Python engine accepts any orbit.
- **Wall thickness** is restricted to five values; the dose panel interpolates between them.
- **Trapped fluxes** on the grid carry an interpolation error of a few percent.

## Regeneration

From the repository root, with the Python engine installed:

```
python engine/scripts/build_orbit_data.py       about 2 minutes; needs SpacePy (IRBEM)
python engine/scripts/build_trapped_data.py     needs SpacePy (IRBEM)
python engine/scripts/build_shield_data.py      repacks the Geant4 matrices for the browser
node tools/data-manifest.mjs --write            records the new hashes
python engine/scripts/build_parity_fixture.py   refreshes the reference values for the parity tests
npm test
```

The Geant4 matrices are rebuilt with `engine/scripts/build_shield_matrices.py`; setup is described
in the engine's Geant4 notes.

## Reference and browser implementations

The Python engine is the reference and is compared with measurements in
[validation](validation.md). The browser model is a port, tested against the reference engine on
integral fluxes and doses to 5 % in free space and 3 % behind a wall.
