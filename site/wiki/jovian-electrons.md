---
title: Jovian electrons
summary: Electrons escaping Jupiter's magnetosphere, the dominant interplanetary electron population from about 0.2 to 25 MeV in quiet times.
status: draft
updated: 2026-12-13
---

> **Can Jupiter send electrons our way?** [Trace the spiral](../?v=2&f=sun&l=jovian&c=8au_200_45). Electrons escaping Jupiter can follow the magnetic field toward the inner solar system.

## Definition

Jupiter's magnetosphere accelerates electrons to tens of MeV. A fraction escapes and propagates
along the interplanetary magnetic field, which solar rotation winds into a Parker spiral. The
flux at an observer depends on magnetic connection to Jupiter; for Earth the connection recurs
with the 13-month synodic period. In quiet times these electrons dominate the interplanetary
electron spectrum between about 0.2 and 25 MeV.

## Model

{{model: jovian}}

- **Spectrum at 1 AU**, averaged over the synodic period:
  j(E) = 350 (E / 1 MeV)⁻¹·⁶³ exp(−(E − 1 MeV) / 9.4 MeV) electrons m⁻² s⁻¹ sr⁻¹ MeV⁻¹.
  The normalization at 1 MeV follows Nndanganeni & Potgieter [@nndanganeni_potgieter_2018]; the
  shape is the source spectrum fitted by Vogt et al. to the Pioneer 10 and Ulysses flybys
  [@vogt_2018], consistent with ISEE-3 at 1 AU [@moses_1987] [@chenette_1980].
- **Radial dependence.** Log-linear between the 1 AU value and the source value at Jupiter's
  orbit (5.2 AU), mirrored beyond.
- **Magnetic connection.** A factor exp(k cos D) / I₀(k), where D is the angle between Jupiter and
  the point at which the spiral field line through the observer crosses Jupiter's orbit, for a
  400 km/s wind. Planetary positions follow Keplerian elements [@standish_williams_1992].

## Assumptions and limitations

- The radial profile is a choice of this project, interpolating log-linearly between two
  constrained values.
- The connection strength k = 0.69, giving a maximum-to-minimum ratio of 4, is likewise assumed.
  Measured quiet-time intensities at 1 AU vary by about a factor of 10 including stream
  interaction regions [@mewaldt_1976].
- Valid for quiet times only; solar electrons, not modeled, dominate during SEP events.
- Expected accuracy is a factor of 2 to 3 on the average.

## Sources

{{sources: jovian}}
