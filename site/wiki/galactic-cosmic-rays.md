---
title: Galactic cosmic rays
summary: Galactic nuclei (Z = 1 to 28) and electrons, modulated by the solar wind; the dominant penetrating radiation in interplanetary space.
status: draft
updated: 2026-12-13
---

> **How can a particle from beyond the solar system reach us?** Some cosmic rays carry enough energy to penetrate far into our solar system. [Follow one through a spacecraft wall](../collisions/?scene=wall&moment=impact) and see what comes out.

## Definition

Galactic cosmic rays (GCR) are nuclei and electrons accelerated outside the solar system. About
90 % are protons, most of the remainder helium, and about 1 % heavier nuclei up to iron and
nickel. The flux is nearly isotropic. Outward convection of the solar wind and its magnetic field
excludes the lowest-rigidity particles from the inner heliosphere; the effect is strongest at
solar maximum, so the intensity near Earth is anticorrelated with solar activity and increases
with heliocentric distance. The spectrum peaks at a few hundred MeV/n. Shielding attenuates GCR
only weakly and converts part of the flux into secondary particles.

## Model

{{model: gcr_protons}}

{{model: gcr_nuclei}}

{{model: gcr_radial}}

1. **Local interstellar spectra.** Protons use the spectrum of Vos & Potgieter
   [@vos_potgieter_2015], against which the monthly modulation potential of Usoskin et al.
   [@usoskin_2017] was calibrated. Nuclei from helium to nickel use the Badhwar-O'Neill 2014
   boundary spectra [@oneill_2015] above 346 MeV/n. Below, where those spectra are not
   constrained, nuclei take the proton spectral shape, scaled to meet them at 346 MeV/n: beyond
   the heliopause Voyager 1 measured hydrogen and helium with the same energy dependence from 3
   to 346 MeV/n and H/He = 12.2 ± 0.9 [@cummings_2016], and the match gives 11.4. The same shape
   for heavier nuclei is an assumption. Electrons use the spectrum of Potgieter & Nndanganeni
   [@potgieter_nndanganeni_2013].
2. **Solar modulation.** The force-field approximation [@gleeson_axford_1968], in the form of
   Usoskin et al. [@usoskin_2005], shifts each spectrum in energy by the modulation potential φ
   scaled by the charge-to-mass ratio. For a given date φ comes from the monthly series of
   Usoskin et al. [@usoskin_2017], which the model carries from February 1951 to December 2025,
   interpolated between months. After the newest month its value is held, and the model reports
   how old it is.
3. **Radial dependence.** φ decreases linearly with distance, at a rate that reproduces the
   2.7 %/AU gradient of 1.7 GV protons measured by PAMELA and Ulysses [@de_simone_2011], and
   reaches zero at the heliopause, taken as 122 AU [@stone_2013].

Near Earth the spectra are then attenuated by [geomagnetic shielding](geomagnetic-shielding.md).

## Assumptions and limitations

- The force field is a one-parameter approximation to the transport equation; it is least
  accurate below about 100 MeV/n.
- Charge-sign-dependent drifts, which reverse each solar cycle, are not represented; the
  electron spectrum is the least reliable component.
- The radial model is an engineering approximation, adequate from 0.3 to 5 AU and coarse beyond.
- With φ from neutron monitors, protons at 1 to 3 GV are 12 to 35 % above AMS-02
  ([validation](validation.md)).

## Sources

{{sources: gcr}}
