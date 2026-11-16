---
title: Accuracy of model components
nav: Summary of models
summary: Method, independent comparison and expected accuracy of each model component.
status: draft
updated: 2026-11-16
---

## Components

{{models}}

## Interpretation of "Expect"

- **Percentage:** agreement with independent measurements over the stated range.
- **Factor:** the true value may lie that factor above or below the estimate. A factor of 3 spans
  nearly an order of magnitude.
- **Assumed:** a value chosen by this project without a supporting measurement.
- **No entry under "Checked against":** no comparison with data independent of the fit.

Comparisons are tabulated in [validation](validation.md); methods and sources are given on the
component pages.

## Reference and browser implementations

The models are implemented twice: a Python reference engine, compared with measurements, and a
JavaScript port that runs in the browser. The port is tested against the reference engine to 5 %
in free space and 6 % behind a wall. [Precomputed tables](data.md) describes the inputs the
browser cannot compute.
