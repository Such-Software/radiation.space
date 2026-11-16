---
title: The radiation belts
summary: Protons and electrons trapped in Earth's magnetic field. They set the dose in most Earth orbits, and they are why the South Atlantic matters to a spacecraft at 400 km.
status: draft
updated: 2026-11-15
---

## What they are

A charged particle in Earth's field spirals around a field line, bounces between the two
hemispheres, and drifts around the planet: protons westward, electrons eastward. Particles on
the right orbits stay for months to years. They form two belts.

- **The inner belt**, from about 1.2 to 2.5 Earth radii, holds protons up to hundreds of MeV.
- **The outer belt**, centered near 4 to 5 Earth radii, holds electrons of up to several MeV
  and changes from day to day with solar activity.

Earth's field is not centered on the planet. It is weakest over the South Atlantic, so there
the inner belt dips lowest: the **South Atlantic Anomaly**. A spacecraft in low orbit collects
nearly all of its trapped-proton dose in the few passes a day that cross it.

Positions in the belts are given by **L**, roughly the distance in Earth radii at which a field
line crosses the magnetic equator, and by **B/B₀**, the field strength relative to its minimum
on that line.

## How we model them

{{model: trapped}}

- **The models.** NASA's AP8 for protons, 0.1 to 400 MeV [@sawyer_vette_1976], and AE8 for
  electrons, 0.04 to 7 MeV [@vette_1991], in their solar-minimum and solar-maximum versions.
  Through IRBEM the differential electron flux starts at 0.05 MeV.
  They are evaluated through the IRBEM library [@irbem] in SpacePy [@spacepy].
- **The field epoch.** The models were built with the magnetic field of the 1960s. Used with
  today's field they predict an unrealistic rise in low-orbit flux [@heynderickx_1996]. We
  evaluate them on their own epochs, as the ECSS standard prescribes [@ecss_e_st_10_04c], and
  move the map 0.3° per year westward to follow the drift of the anomaly
  [@armstrong_colborn_2000].
- **A flight-data correction.** Below 2000 km, protons above 15 MeV are doubled. Armstrong &
  Colborn compared AP8 with flux, dose and activation data from five missions and found the
  measurements about twice the model, to within 25 % [@armstrong_colborn_2000].
- **In the browser.** IRBEM cannot run in a browser, so orbit averages for a grid of orbits are
  computed ahead of time. See [data](data.md).

### Trapped anomalous cosmic rays

{{model: trapped_acr}}

[Anomalous cosmic rays](anomalous-cosmic-rays.md) that lose their remaining electrons in the
upper atmosphere become trapped in a narrow shell near L = 2 [@cummings_1993]
[@selesnick_1995]. There the intensity is about a hundred times the interplanetary value
[@leske_1999] and follows the same solar cycle [@selesnick_2000].

## Assumptions and limits

- AP8 and AE8 are static averages from the 1960s and 1970s. They do not know about storms, and
  the outer belt in particular can differ from them by an order of magnitude on a given day.
- Below 15 MeV in low orbit, AP8 is uncorrected and unvalidated [@heynderickx_1999].
- AP8 orbit averages are generally taken to be good to about a factor 2
  [@crememc_ap8_accuracy].
- Trapped protons in low orbit are strongly directional. We treat them as isotropic.
- The 3D explorer places belt tracers with a tilted, offset dipole, not the full field. That
  makes the anomaly too wide in low orbit; the live readouts are rescaled so that their daily
  mean matches the orbit average. See [visual encoding](visual-encoding.md).
- The Python engine accepts spectra from the newer AE9/AP9 models [@afrl_irene] in place of
  AP8/AE8.

## Sources

{{sources: trapped}}

{{sources: trapped_acr}}
