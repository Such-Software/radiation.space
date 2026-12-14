---
title: Jovian electrons
summary: A comparison of quiet-time electron fluxes at 1 and 5.2 AU separates the assumed radial profile from the magnetic connection to Jupiter.
status: draft
updated: 2026-12-13
---

Jupiter’s magnetosphere accelerates electrons to tens of MeV. Some escape and reach
the inner solar system along the interplanetary magnetic field. The rotating Sun
winds this field into a [Parker spiral](../?v=2&f=sun&l=jovian&c=8au_200_45).
An observer at Earth has favorable magnetic access to Jupiter roughly once every
13 months.

## Radial profile

Open the [electron spectrum](../explorer/?sp=electrons). Select **Interplanetary**
and leave the shielding off. In **Compare energy ranges**, enter `1, 10` for the
bin edges. The **Jovian electrons** column gives 0.443 cm⁻² s⁻¹ at **1 AU / L1**
and 13.0 cm⁻² s⁻¹ at **Jupiter orbit**. The latter setting samples interplanetary
space at 5.2 AU. It excludes Jupiter’s trapped radiation belts.

We averaged over longitude for both calculations. Changing the date in this
mode leaves the Jovian spectrum unchanged. In **Earth orbit**, the date sets the
relative positions of Earth and Jupiter. [Geomagnetic shielding](geomagnetic-shielding.md)
also affects the electron spectrum there.

## Source spectrum

At 1 AU our mean differential intensity is

**j(E) = 350 E⁻¹·⁶³ exp[−(E − 1) / 9.4]**,

with E in MeV and j in electrons m⁻² s⁻¹ sr⁻¹ MeV⁻¹. We took the 1 MeV
normalization from Nndanganeni and Potgieter [@nndanganeni_potgieter_2018] and
the spectral shape from Pioneer 10 and Ulysses flyby fits [@vogt_2018].
ISEE-3 measured the spectrum near Earth [@moses_1987] [@chenette_1980].

We evaluate the spectrum between 0.1 and 100 MeV. The logarithm of the intensity
varies linearly with distance between the 1 AU normalization and 10,290 in the
same units at 5.2 AU. We extend this slope inward and reverse it beyond Jupiter.
The factor of about 29 between the two example fluxes follows directly from the
chosen normalizations.

## Magnetic connection

For an observer with a specified longitude, we follow a spiral for a constant
400 km/s wind out to Jupiter’s orbit. The angle D measures how far that
intersection lies from Jupiter. We compute planetary longitudes from Keplerian
elements [@standish_williams_1992] and multiply the mean by exp(k cos D) / I₀(k).
The denominator keeps the average over longitude equal to one.

Our choice k = 0.69 gives a maximum-to-minimum ratio of about four. Quiet-time
measurements at 1 AU can vary by a factor of ten when solar-wind streams interact
[@mewaldt_1976]. During [solar particle events](solar-energetic-particles.md),
solar electrons can dominate. The model omits them.

{{model: jovian}}

## Sources

{{sources: jovian}}
