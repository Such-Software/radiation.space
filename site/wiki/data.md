---
title: Precomputed tables
summary: Some of the physics needs tools that will not run in a browser. Those parts are computed ahead of time, checked in, and tracked by hash.
status: draft
updated: 2026-11-15
---

## Why there are tables

Two pieces of the model depend on heavy tools.

- **The radiation belts and the field geometry** need the IRBEM library, which is Fortran: the
  AP8 and AE8 models, the reference magnetic field and the L parameter.
- **Shielding** needs Geant4, a particle-transport code that takes about half an hour of
  computing per wall thickness.

Neither can run in a browser, and neither needs to run more than once. So their results are
computed by the Python reference engine and stored as tables. The browser model does everything
else itself.

## The tables

{{data-manifest}}

Each table has a recorded SHA-256. A check fails if a table no longer matches its record, which
catches both a rebuild that was not written down and an edit by hand.

## What the browser cannot do, as a result

- **Earth orbits come from a grid**: 13 altitudes from 300 to 20 200 km by 5 inclinations, plus
  geostationary, Molniya and geostationary transfer. The Python engine handles any orbit.
- **Wall thickness comes from five values.** The dose panel interpolates between them; the
  spectrum explorer offers the five.
- **Trapped particles on the grid** carry the interpolation error of the tables, a few percent.

## Rebuilding

From the repository root, with the Python engine installed:

```
python engine/scripts/build_orbit_data.py       about 2 minutes; needs SpacePy (IRBEM)
python engine/scripts/build_trapped_data.py     needs SpacePy (IRBEM)
python engine/scripts/build_shield_data.py      repacks the Geant4 matrices for the browser
node tools/data-manifest.mjs --write            records the new hashes
python engine/scripts/build_parity_fixture.py   refreshes the reference values for the parity tests
npm test
```

The Geant4 matrices themselves are rebuilt with `engine/scripts/build_shield_matrices.py`; the
engine's Geant4 notes explain the setup.

## Two engines, one answer

The Python engine is the reference: it is the one compared with measurements on the
[validation](validation.md) page. The browser model is a port of it, held to it by tests that
compare integral fluxes and doses for a set of scenarios, to 5 % in free space and 6 % behind a
wall.
