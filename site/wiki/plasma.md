---
title: Plasma
nav: Plasma: solar wind and GEO
summary: The slowest, densest particles in the model, at electronvolts to kiloelectronvolts. They do not penetrate anything, but they charge spacecraft surfaces.
status: draft
updated: 2026-11-15
---

## What it is

- **The solar wind** is the Sun's outer atmosphere flowing away at 300 to 800 km/s: protons,
  a few percent of helium nuclei, and electrons, at about 1 keV per nucleon. It is what carries
  the Sun's magnetic field outward and holds cosmic rays back.
- **The plasma at geostationary orbit** is hot gas inside Earth's magnetosphere. During
  substorms its electrons reach tens of keV and can charge a spacecraft surface to kilovolts.

Neither gets through a coat of paint, so neither adds to the dose inside anything. They matter
for surface charging, for sputtering, and for the numbers of particles a bare sensor sees.

## How we model it

{{model: plasma}}

- **Solar wind.** The mean values at 1 AU from the ECSS standard [@ecss_e_st_10_04c]: speed
  468 km/s, 8.7 protons per cm³, proton temperature 1.2×10⁵ K, electron temperature 1.0×10⁵ K,
  and 4.7 % helium by number. Density falls as r⁻² and electron temperature as r⁻⁰·⁶⁴. Helium is
  1.94 times hotter than the protons [@wilson_2018]. Each species is a Maxwellian drifting at
  the wind speed. It appears only outside the magnetopause.
- **Geostationary plasma.** The worst-case double Maxwellian from the same standard: electrons
  at 0.2 cm⁻³ and 0.4 keV plus 1.2 cm⁻³ and 27.5 keV; protons at 0.6 cm⁻³ and 0.2 keV plus
  1.3 cm⁻³ and 28 keV. It appears between L = 5 and 10 and only when asked for.

## Assumptions and limits

- The solar wind is shown at its average. The real wind comes in fast and slow streams and
  gusts of several times the mean density.
- The geostationary case is a design worst case for surface charging, not a typical day.
- There is no plasma inside the magnetosphere other than that one optional case: no
  plasmasphere, no ring current, no ionosphere.
- The Wilson et al. paper has a later erratum that we have not checked against the helium
  temperature ratio we use.

## Sources

{{sources: plasma}}
