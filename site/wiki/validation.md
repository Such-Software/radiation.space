---
title: Validation
summary: The models compared with measurements they were not fitted to, including the comparisons that came out badly.
status: draft
updated: 2026-11-15
---

## How to read this page

The tables below are produced by a script in the Python reference engine and copied here
unedited, so they cannot drift from the code. Where a row is marked as a fit anchor, the model
was adjusted to match it, and agreement there proves nothing. The other rows are independent.

Three things are unresolved, and we would rather say so than hide them.

- **Low-energy cosmic-ray protons run high.** With the modulation potential taken from neutron
  monitors, protons at 1 to 3 GV are 12 to 35 % above AMS-02. Refitting the potential closes the
  gap, which points at the force-field approximation itself.
- **SHIELDOSE-2 disagrees with the Geant4 fold at thin depths** for the August 1972 event, by
  more than geometry explains. It looks like a normalization convention. We have not resolved it.
- **The mean quality factor on the Space Station is too low**, 1.7 to 1.9 against a measured 3.3,
  because a point dose leaves out fragments made inside the body.

## Two pictures

{{figure: engine/validation/fig_gcr_vs_ams02.png | Galactic cosmic-ray protons at 1 AU against AMS-02, with the modulation potential from neutron monitors (blue) and refit to the data (orange). The lower panel is the ratio of model to measurement.}}

{{figure: engine/validation/fig_radial.png | How each interplanetary component scales with distance from the Sun, relative to 1 AU. Cosmic rays rise slowly outward; the solar wind falls as the inverse square; a solar particle event is held at its 1 AU value beyond 1 AU.}}

## Results

{{include: engine/validation/VALIDATION_RESULTS.md}}
