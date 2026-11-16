---
title: Photons
nav: Photons: background and Sun
summary: The cosmic X-ray and gamma-ray background, which is everywhere, and the quiet Sun, which is a beam.
status: draft
updated: 2026-11-15
---

## What they are

Two photon sources are always present.

- **The cosmic X-ray and gamma-ray background** is the summed light of distant active galaxies
  and other unresolved sources. It is the same in every direction and, in energy flux, peaks
  near 30 keV.
- **The Sun** is, for our purposes, a hot disk. Its light arrives from one direction.

Photons from [solar flares](solar-flares.md) and from
[the atmosphere](atmospheric-secondaries.md) have their own pages.

## How we model them

{{model: cxb}}

{{model: sun}}

- **Background.** The analytic fit of Gruber et al. from 3 keV to 100 GeV [@gruber_1999], in
  the form reproduced by Churazov et al. [@churazov_2007]. Near Earth the part of the sky
  hidden by the planet is removed.
- **The quiet Sun.** A Planck spectrum at the Sun's effective temperature, 5772 K, from a disk
  of radius 695 700 km [@prsa_2016]. It integrates to the measured solar constant,
  1361 W/m² at 1 AU [@kopp_lean_2011], and scales as the inverse square of distance. It is zero
  in eclipse.

## Assumptions and limits

- INTEGRAL and Swift-BAT find the background 8 to 10 % higher near its peak than the Gruber
  fit [@churazov_2007] [@ajello_2008].
- The Sun is not a blackbody at short wavelengths. Below about 300 nm its real ultraviolet and
  X-ray output differs from the Planck curve by orders of magnitude. Use the quiet-Sun
  spectrum for counting photons in the infrared and visible only.
- Sunlight is a beam. Its "omnidirectional" value here is the flux on the beam.

## Sources

{{sources: photons}}
