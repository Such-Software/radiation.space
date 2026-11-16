---
title: Shielding
summary: Transport of external spectra through a spherical aluminum shell by precomputed Geant4 response matrices.
status: draft
updated: 2026-11-16
---

## Definition

A wall stops low-energy particles and slows the remainder. Nuclear interactions of energetic
protons and nuclei produce secondaries (neutrons, gamma rays, pions, lighter fragments), and
stopping electrons emit bremsstrahlung. Shielding is effective against the soft spectra of solar
particle events; for galactic cosmic rays the first few g/cm² change the dose little, and
secondary neutrons from thick walls can increase it. Thickness is expressed as areal density in
g/cm²; 1 g/cm² of aluminum corresponds to 3.7 mm.

## Model

{{model: shielding}}

Geant4 [@geant4_2003] [@geant4_2006] [@geant4_2016] was run once to produce response matrices;
folding a spectrum through a matrix takes a few milliseconds in a browser.

- **Geometry.** A vacuum sphere of 50 cm radius inside an aluminum shell of 0.3, 1, 3, 10 or
  30 g/cm².
- **Source.** Primaries start on the outer surface with the angular distribution of an isotropic
  external field.
- **Scoring.** Track length of every particle crossing the interior, by species and energy,
  giving the internal fluence per unit external fluence.
- **Incident species.** Protons, helium, carbon, oxygen, neon, magnesium, silicon, iron,
  electrons, photons and neutrons, five energy bins per decade.
- **Physics.** QBBC physics list, 0.1 mm production cut. A transparent shell reproduces the
  identity to 1 to 3 %.

Each external species is folded through its matrix. Nuclei without a dedicated matrix use the
nearest heavier simulated nucleus, with fragment charges shifted accordingly.

The internal value is the average over the interior volume. Off-center points see the wall at
oblique incidence, so for thin walls and soft spectra the interior average is 0.6 to 0.8 of the
central value; for penetrating radiation it is close to 1.

## Assumptions and limitations

- The external field, including sunlight, is treated as isotropic, and the geometry as a uniform
  sphere. Real spacecraft have a distribution of thicknesses; combine several thicknesses, or run
  Geant4 on the actual geometry with the Python engine.
- Only aluminum is precomputed; the Python engine can generate matrices for other materials.
- Hadronic yields carry 10 to 30 % model uncertainty, more for light fragments.
- Fragment channels with fewer than three simulated events are discarded as noise.
- The browser uses packed matrices (output bins merged to five per decade, values quantized to
  0.06 dex), agreeing with the Python fold within 6 %.
- Protons below 1 MeV, electrons below 10 keV and photons below 1 keV are treated as stopped.

## Cross-check

At the heliocentric distance of Mars, quiet conditions, φ = 480 MV, behind 10 g/cm² of aluminum:

| Method                                                        | Dose in water       |
| ------------------------------------------------------------- | ------------------- |
| Matrix fold: charged point dose plus neutral dose in a sphere | 0.47 mGy/day        |
| Direct Geant4 run, mean over a water sphere of 10 cm radius   | 0.38 ± 0.02 mGy/day |
| Direct Geant4 run, sphere of 2 cm radius (low statistics)     | 0.58 ± 0.22 mGy/day |

The body-sized sphere self-shields its interior, so its mean dose lies below the point dose.

## Sources

{{sources: shielding}}
