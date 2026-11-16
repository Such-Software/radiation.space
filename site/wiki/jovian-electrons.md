---
title: Jovian electrons
summary: Electrons that leak from Jupiter's magnetosphere and fill the inner heliosphere. In quiet times they are most of the electrons between about 0.2 and 25 MeV, even at Earth.
status: draft
updated: 2026-11-15
---

## What they are

Jupiter has the largest and strongest magnetosphere of any planet, and it accelerates electrons
to tens of MeV. Some of them escape and travel along the interplanetary magnetic field, which the Sun's rotation
winds into a spiral.

Because they follow the field, how many reach you depends on whether the field line through
your position passes near Jupiter. For Earth that alignment comes around every 13 months, the
time Earth takes to lap Jupiter. In the 3D explorer the seasons appear on their own once
Jupiter's field line is drawn.

## How we model them

{{model: jovian}}

- **Spectrum at 1 AU**, averaged over the 13-month cycle:
  j(E) = 350 (E / 1 MeV)⁻¹·⁶³ exp(−(E − 1 MeV) / 9.4 MeV) electrons m⁻² s⁻¹ sr⁻¹ MeV⁻¹.
  The level at 1 MeV is from Nndanganeni & Potgieter [@nndanganeni_potgieter_2018]. The shape
  is the source spectrum Vogt et al. fitted to the Pioneer 10 and Ulysses flybys [@vogt_2018],
  which agrees with the spectrum ISEE-3 measured at 1 AU [@moses_1987] [@chenette_1980].
- **Distance.** The intensity rises smoothly from its 1 AU value to the source value at
  Jupiter's orbit, 5.2 AU, and falls off the same way beyond.
- **Magnetic connection.** A factor exp(k cos D) / I₀(k), where D is the angle between Jupiter
  and the point where the field line through the observer crosses Jupiter's orbit, for a
  400 km/s wind. Planet positions come from Keplerian elements [@standish_williams_1992].

## Assumptions and limits

- The radial profile is ours. It joins two known points with a straight line in the logarithm.
- So is the strength of the connection: k = 0.69 gives a ratio of 4 between the best and worst
  alignment. Measured quiet-time intensities at 1 AU vary by about a factor 10 once stream
  interaction regions are included [@mewaldt_1976].
- Quiet times only. During a solar particle event, solar electrons swamp these, and we do not
  model solar electrons.
- Expect a factor 2 to 3 on the average.

## Sources

{{sources: jovian}}
