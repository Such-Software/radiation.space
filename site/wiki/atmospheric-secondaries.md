---
title: Atmospheric secondaries
summary: Neutrons, gamma rays, protons, electrons and positrons that cosmic rays knock out of the top of the atmosphere. In low orbit they are a steady glow from below.
status: draft
updated: 2026-11-15
---

## What they are

When a cosmic ray hits the atmosphere it starts a shower. Some of the debris comes back up.

- **Albedo neutrons** leave the atmosphere and pass a spacecraft in low orbit. Being neutral,
  they ignore the magnetic field, and where they decay they feed protons into the inner
  radiation belt.
- **Albedo photons** are the atmosphere's X-ray and gamma-ray glow, plus the cosmic X-ray
  background reflected from it.
- **Secondary protons, electrons and positrons** are charged debris below the local cutoff.
  They are briefly trapped: "splash" particles going up and "re-entrant" ones coming back down
  along the field.

All of them are brightest where cosmic rays get in most easily, at high magnetic latitude, and
all fade with altitude as the atmosphere shrinks in the sky.

## How we model them

{{model: albedo_neutrons}}

{{model: albedo_photons}}

**Neutrons.**

- The shape of the spectrum is from the atmospheric simulations of Kole, Pearce & Muñoz
  Salinas [@kole_2015], extended as 1/E below 8 keV.
- The amount depends on how many cosmic rays reach the atmosphere above each point. We compute
  a yield from our own cosmic-ray protons and helium above the local cutoff, and fix its one
  free exponent with the OGO-6 measurement of the leakage flux between 1 and 10 MeV at high and
  low cutoff [@jenkins_1971].
- A spacecraft sees a disk of atmosphere, not a point. We average the yield over the visible
  disk, then scale from 100 km by the inverse-square law in the ECSS standard
  [@ecss_e_st_10_04c].

The explorers also offer Kole et al. as published. Its dependence on latitude is close to a
step near 45 to 50° magnetic latitude, which reproduces the equator and the poles but not what
lies between.

**Photons and charged secondaries.** We use the formulas compiled by Cumani et al.
[@cumani_2019]: Sazonov et al. below 1.85 MeV [@sazonov_2007], Churazov et al. for the
reflected background [@churazov_2008], Mizuno et al. from 1.85 to 200 MeV and for the charged
secondaries [@mizuno_2004], and Abdo et al. above 200 MeV [@abdo_2009].

## Assumptions and limits

- Neutrons agree with Salyut-6 and a balloon flight to about 25 %, and fall about a third
  below the total leakage flux OGO-6 measured. The comparison is on the
  [validation](validation.md) page. One of those records, the Salyut-6 paper, we have not been
  able to confirm bibliographically.
- Photons and charged secondaries: about a factor 2.
- The charged secondaries are the set for low latitudes, where the cutoff is near 10 GV. At
  higher latitudes the real flux is higher, and the explorers say so.
- Above 2000 km the charged secondaries are dropped.

## Sources

{{sources: albedo}}
