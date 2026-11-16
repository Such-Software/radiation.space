---
title: Galactic cosmic rays
summary: Atomic nuclei and electrons from outside the solar system. They are the steady, penetrating background of deep space, and the hardest radiation to shield against.
status: draft
updated: 2026-11-15
---

## What they are

Galactic cosmic rays (GCR) are nuclei and electrons accelerated elsewhere in the galaxy. About
nine in ten are protons, most of the rest are helium, and about one in a hundred is a heavier
nucleus up to iron and nickel. They arrive from every direction at once.

The Sun pushes back. Cosmic rays have to work inward against the solar wind and its magnetic
field, which removes the slowest ones. The effect is strongest at solar maximum, so the
cosmic-ray intensity near Earth is highest when the Sun is quiet. It also weakens with distance
from the Sun, so the intensity rises slowly outward.

Their energies peak near a few hundred MeV per nucleon and extend far beyond. A spacecraft wall
does little to stop them, and what it does stop it turns into secondary particles.

## How we model them

{{model: gcr_protons}}

{{model: gcr_nuclei}}

{{model: gcr_radial}}

The chain has three links.

1. **A spectrum outside the heliosphere.** Protons use the local interstellar spectrum of Vos &
   Potgieter [@vos_potgieter_2015]. This is the spectrum against which the monthly modulation
   potential of Usoskin et al. [@usoskin_2017] was calibrated, so the two are consistent. Nuclei
   from helium to nickel use the Badhwar-O'Neill 2014 boundary spectra [@oneill_2015]. Electrons
   use the spectrum of Potgieter & Nndanganeni [@potgieter_nndanganeni_2013].
2. **Solar modulation.** The force-field approximation [@gleeson_axford_1968], in the form given
   by Usoskin et al. [@usoskin_2005], shifts every particle down in energy by an amount set by
   one number, the modulation potential φ, scaled by the particle's charge-to-mass ratio.
3. **Distance from the Sun.** φ falls linearly with distance, at a rate chosen so that 1.7 GV
   protons show the 2.7 % per AU gradient measured by PAMELA and Ulysses [@de_simone_2011]. It
   reaches zero at the heliopause, taken as 122 AU [@stone_2013].

Near Earth, the result is then cut by [geomagnetic shielding](geomagnetic-shielding.md).

## Assumptions and limits

- The force field is a one-parameter fit, not a solution of the transport equation. It is least
  accurate below about 100 MeV/n.
- Electrons drift differently from positive particles, and the sense reverses every solar
  cycle. The force field ignores this, so the electron spectrum is the weakest part.
- The radial model is an engineering approximation. It is fine from 0.3 to 5 AU and coarse
  beyond.
- With φ taken from neutron monitors, protons between 1 and 3 GV come out 12 to 35 % above
  AMS-02. See [validation](validation.md).

## Sources

{{sources: gcr}}
