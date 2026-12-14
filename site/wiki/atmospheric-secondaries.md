---
title: Atmospheric secondaries
summary: Albedo neutrons and photons, and splash and re-entrant protons, electrons and positrons produced by cosmic rays in the upper atmosphere.
status: draft
updated: 2026-12-13
---

> **Why are there tracks going up?** [Follow a proton into the air](../collisions/?scene=atmosphere&moment=impact). The incoming proton moves down. Some particles made in the collision fly back up. Radiation returning from the atmosphere this way is called **albedo**.

## Definition

Cosmic-ray interactions in the upper atmosphere produce secondaries, part of which escape
upward:

- **Albedo neutrons**, unaffected by the geomagnetic field; their decay in the field supplies
  protons to the inner radiation belt.
- **Albedo photons**: atmospheric X-ray and gamma-ray emission and the reflected cosmic X-ray
  background.
- **Secondary protons, electrons and positrons** below the local cutoff, observed as upward
  "splash" and downward "re-entrant" populations.

All scale with the cosmic-ray flux reaching the atmosphere, hence increase with magnetic latitude,
and decrease with altitude as the solid angle of the atmosphere decreases.

## Model

{{model: albedo_neutrons}}

{{model: albedo_photons}}

**Neutrons.**

- Spectral shape from the atmospheric simulations of Kole, Pearce & Muñoz Salinas [@kole_2015],
  extended as 1/E below 8 keV.
- Normalization from a yield integral of the model cosmic-ray protons and helium above the local
  cutoff, with its single free exponent fixed by the OGO-6 leakage flux between 1 and 10 MeV at
  high and low cutoff [@jenkins_1971].
- The yield is averaged over the visible disk and scaled from 100 km by the inverse-square law of
  the ECSS standard [@ecss_e_st_10_04c].

Kole et al. as published is available as an option; its latitude dependence is close to a step
at 45 to 50° magnetic latitude, which reproduces equatorial and polar values but not
intermediate latitudes.

**Photons and charged secondaries.** Formulas compiled by Cumani et al. [@cumani_2019]: Sazonov
et al. below 1.85 MeV [@sazonov_2007], Churazov et al. for the reflected background
[@churazov_2008], Mizuno et al. from 1.85 to 200 MeV and for the charged secondaries
[@mizuno_2004], and Abdo et al. above 200 MeV [@abdo_2009].

## Assumptions and limitations

- Neutrons agree with Salyut-6 and a balloon flight to about 25 % and fall about one third below
  the OGO-6 total leakage flux ([validation](validation.md)). The bibliographic record of the
  Salyut-6 paper is unconfirmed.
- Photons and charged secondaries: about a factor of 2.
- Charged secondaries use the low-latitude set (cutoff near 10 GV) and underestimate the flux at
  higher latitudes; the result caveats state this.
- Charged secondaries are omitted above 2000 km.

## Sources

{{sources: albedo}}
