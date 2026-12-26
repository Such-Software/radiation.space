---
title: Accuracy of model components
nav: Summary of models
summary: Method, independent comparison and expected accuracy of each model component.
status: draft
updated: 2026-12-13
card: og-explorer
card_alt: Proton spectra in the orbit of the Space Station
---

## Components

We calculate a spectrum for each source population, then combine the spectra at the selected
location. A [proton spectrum in the ISS orbit](../explorer/?sp=H) can contain both trapped
protons and galactic cosmic rays. The two curves use different models. Compare them at 10 MeV
and 1,000 MeV to identify which model dominates each part of the spectrum.

{{models}}

## Reading the accuracy estimates

**Checked against** identifies the comparison data. An empty entry means we have no
independent comparison for that component. A datum used to set a model parameter is a
_fit anchor_. Reproducing it checks the implementation but gives little evidence about
predictions elsewhere.

**Expect** describes the scale of disagreement over the stated range. A percentage refers
to the comparison with measurements. A factor of three around an estimate of 30 spans 10
to 90 in the same units. These ranges have no assigned confidence level. **Assumed**
identifies a value we selected without a supporting measurement.

The [validation results](validation.md) include discrepancies and the conditions of each
comparison. The [limits](limits.md) cover missing processes and extrapolations.

## Reference and browser implementations

We test the JavaScript implementation against the Python engine using identical scenarios.
For the selected integral fluxes the tolerances are 5 % before shielding and 3 % behind a
wall. The dose comparisons use 3 %. These tests measure agreement between implementations.
Both can agree and still miss a detector reading. The [table preparation method](data.md)
describes the approximations introduced when we pack the data for the browser.
