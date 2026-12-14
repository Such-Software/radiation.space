---
title: Photons
nav: Photons: background and Sun
summary: Cosmic X-ray and gamma-ray background and quiet-Sun continuum.
status: draft
updated: 2026-12-13
---

> **What can a single photon do?** A gamma ray is a high-energy packet of light. [Watch its track end in aluminum](../collisions/?scene=wall&particle=gamma&moment=impact). An electron and a positron start there. In [pair production](collisions.md), the photon supplies their rest energy and kinetic energy.

## Definition

- **Cosmic X-ray and gamma-ray background (CXB):** the integrated emission of unresolved
  extragalactic sources, predominantly active galactic nuclei; isotropic, with the energy flux
  peaking near 30 keV.
- **Quiet Sun:** thermal emission from the solar disk, treated as a directed beam.

Flare emission and atmospheric emission are described in [solar flares](solar-flares.md) and
[atmospheric secondaries](atmospheric-secondaries.md).

## Model

{{model: cxb}}

{{model: sun}}

- **Background.** Analytic fit of Gruber et al. from 3 keV to 100 GeV [@gruber_1999], in the form
  given by Churazov et al. [@churazov_2007]. Near Earth the solid angle occulted by the planet is
  removed.
- **Quiet Sun.** Planck spectrum at the effective temperature of 5772 K from a disk of radius
  695 700 km [@prsa_2016], integrating to the solar constant of 1361 W m⁻² at 1 AU
  [@kopp_lean_2011], scaled as r⁻², zero in eclipse.

## Assumptions and limitations

- INTEGRAL and Swift-BAT measure the background 8 to 10 % above the Gruber fit near its peak
  [@churazov_2007] [@ajello_2008].
- Below about 300 nm the solar spectrum departs from a blackbody by orders of magnitude; the
  quiet-Sun component is valid in the infrared and visible only.
- Sunlight is a beam; its "omnidirectional" value is the on-axis flux.

## Sources

{{sources: photons}}
