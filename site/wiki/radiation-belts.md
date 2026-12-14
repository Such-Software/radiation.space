---
title: Radiation belts
nav: The radiation belts
summary: Geomagnetically trapped protons and electrons (AP8/AE8) and trapped anomalous cosmic rays.
status: draft
updated: 2026-12-13
---

> **Where do charged particles get trapped?** [Open the belts](../?v=2&l=belts&c=21re_200_12). Press and hold at different distances from Earth. Look for the change from trapped protons in the inner belt to electrons farther out.

## Definition

Charged particles in the geomagnetic field gyrate about field lines, bounce between mirror points
and drift azimuthally, protons westward and electrons eastward, with trapping lifetimes of months
to years. The inner belt, at about 1.2 to 2.5 Earth radii, contains protons up to hundreds of MeV.
The outer belt, centered near 4 to 5 Earth radii, contains electrons up to several MeV and varies
with geomagnetic activity. The offset of the dipole places the field minimum over the South
Atlantic, where the inner belt reaches its lowest altitude (South Atlantic Anomaly); in low Earth
orbit nearly all trapped-proton dose accrues on passes through it. Positions are given by the
McIlwain parameter L and by B/B₀, the field strength relative to its minimum on the field line.

## Model

{{model: trapped}}

- **Models.** NASA AP8 for protons, 0.1 to 400 MeV [@sawyer_vette_1976], and AE8 for electrons,
  0.04 to 7 MeV [@vette_1991], solar-minimum and solar-maximum versions. Through IRBEM the
  differential electron flux begins at 0.05 MeV. Both are evaluated with the IRBEM library
  [@irbem] through SpacePy [@spacepy].
- **Field epoch.** The models were built with 1960s field models; combined with the current field
  they produce an unrealistic increase of low-altitude flux [@heynderickx_1996]. They are
  evaluated on their native epochs, as prescribed by ECSS [@ecss_e_st_10_04c], with the map
  shifted 0.3° per year westward to follow the drift of the anomaly [@armstrong_colborn_2000].
- **Flight-data factor, off by default.** A compilation of flux, dose and activation data from
  five missions put measured proton fluxes above 15 MeV at twice AP8 below 2000 km
  [@armstrong_colborn_2000]. The model applied that factor until December 2026. Inside the
  Space Station it made the trapped-proton dose 1.6 to 1.7 times what the DOSTEL telescopes
  measure in the South Atlantic Anomaly; AP8 as it is comes out 14 to 19 % low
  [@berger_2020], or 11 to 15 % high with the shielding of the telescopes' own location
  [@rios_2017]. On two Shuttle flights at 28.5° and about 600 km, AP8 as it is gives the
  measured dose within 10 % at the most shielded dosimeter and twice the measured dose at the
  least shielded one, and the factor is worse at both [@wilson_2002] [@kim_cucinotta_2006]. The factor remains an option in the spectrum explorer
  and the Python engine. AP8 in low orbit is good to about a factor of 2, and these comparisons
  give no reason to raise it.
- **Browser implementation.** Orbit averages for a grid of orbits are precomputed with IRBEM
  ([precomputed tables](data.md)).

### Trapped anomalous cosmic rays

{{model: trapped_acr}}

[Anomalous cosmic rays](anomalous-cosmic-rays.md) stripped of their remaining electrons in the
upper atmosphere are trapped in a narrow shell near L = 2 [@cummings_1993] [@selesnick_1995],
with intensity about 100 times the interplanetary value [@leske_1999] and the same solar-cycle
dependence [@selesnick_2000].

## Assumptions and limitations

- AP8 and AE8 are static averages from the 1960s and 1970s with no storm dependence; the outer
  belt can differ from them by an order of magnitude on a given day.
- Below 15 MeV in low Earth orbit, AP8 is uncorrected and unvalidated [@heynderickx_1999].
- AP8 orbit averages are generally considered accurate to a factor of 2 [@crememc_ap8_accuracy].
- Low-altitude trapped protons are strongly anisotropic; the model treats them as isotropic.
- The 3D explorer places belt tracers in a tilted, offset dipole rather than the full field, which
  widens the anomaly in low orbit; live readouts are rescaled so that their daily mean matches
  the orbit average ([visual encoding](visual-encoding.md)).
- The Python engine accepts AE9/AP9 spectra [@afrl_irene] in place of AP8/AE8.

## Sources

{{sources: trapped}}

{{sources: trapped_acr}}
