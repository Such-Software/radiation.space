---
title: Shielding
summary: We calculate particle spectra inside aluminum shells with Geant4 response matrices and use a distribution of shielding depths for the ISS.
status: draft
updated: 2026-12-13
card: og-explorer
card_alt: Proton spectra in the orbit of the Space Station
---

We describe a wall by its **areal density**, the mass along a path divided by
the area perpendicular to that path. For aluminum of density 2.699 g/cm³,
1 g/cm² corresponds to 3.7 mm at normal incidence. Two paths through the same
panel can encounter different masses if their angles differ.

## Secondary neutrons in aluminum

Open the [neutron spectrum](../explorer/?sp=neutrons), select **Interplanetary**
and **Earth** as the distance, and set **Solar modulation** φ to 600 MV. Leave solar events off. Start with no
wall, then select **10 g/cm²** of aluminum. Under **Compare energy ranges**,
read the 1–10 MeV interval.

The incident model supplies no neutrons in this case. Behind the wall we obtain
0.883 neutrons cm⁻² s⁻¹ in the **Galactic cosmic rays** column. The column identifies the source
of the incident radiation. Collisions of [galactic cosmic rays](galactic-cosmic-rays.md)
with aluminum produced these neutrons.

The [iron-56 replay](../collisions/?scene=wall&moment=impact) shows one such
reaction in a flat 2 cm panel. To estimate the mean flux inside a spacecraft,
we need many incident particles and a specified geometry.

## Transport calculation

We used Geant4 11.4.1 with the QBBC physics list and a 0.1 mm production range
cut [@geant4_2003] [@geant4_2006] [@geant4_2016]. Each simulation surrounded a
vacuum cavity of radius 50 cm with a uniform aluminum shell. We simulated
0.3, 1, 3, 10, 30, 60 and 100 g/cm².

1. **Incident field.** We sampled the outer surface with a cosine distribution
   of incidence angles to represent an isotropic external field. We divided
   each decade of incident energy into five logarithmic intervals.
2. **Scoring.** We accumulated the length of every particle track in the cavity,
   grouped by outgoing species and energy. Dividing by the cavity volume and
   normalizing to incident fluence yields a response for each input interval.
3. **Application.** The browser multiplies each response by the incident flux
   in its interval and sums over all incident species and energies. A transparent
   shell reproduced the input spectrum to within 1–3%.

The result is a volume average. Near the edge of the cavity some paths pass
obliquely through the wall. For thin walls and steep spectra, the volume mean
can be 60–80% of the central value. The two agree more closely for penetrating
particles.

{{model: shielding}}

## Habitats

For a point inside the ISS we estimate the fraction of the sky covered by
each depth of material. A sector with twice the solid angle has twice the
weight in the average [dose](dose.md). This procedure preserves the contribution
from thin paths that a single median thickness would obscure.

| Fraction of directions below this depth | Aluminum-equivalent depth (g/cm²) |
| --------------------------------------: | --------------------------------: |
|                                      0% |                                 3 |
|                                     10% |                                10 |
|                                     50% |                                55 |
|                                     90% |                               100 |
|                                    100% |                               200 |

We estimated the three interior points from studies of the pressurized station
[@koontz_2005]. We chose the two endpoints. Between each pair we interpolate
cumulative fraction linearly in log depth and evaluate 16 sectors, 64 in total.
Depths above 100 g/cm² use the thickest available response. Moving the upper
endpoint between 150 and 300 g/cm² changes the ISS dose by less than 1%.
The [thin sectors](dose.md#comparison-with-measurements) have a larger effect.

## Numerical and physical limits

We simulated incident protons, helium, carbon, oxygen, neon, magnesium,
silicon, iron, electrons, photons and neutrons. Positrons use the electron
response. For other nuclei through silicon we select the next higher simulated
charge. For atomic numbers 15–20 we use silicon and for 21–28 we use iron,
shifting fragment charges by the difference. The tables treat incident nuclei
below 1 MeV/n, electrons below 10 keV and photons below 1 keV as stopped.

The browser stores matrix values at intervals of 0.06 in log₁₀ response.
Proton and helium matrices retain ten output bins per decade. The other
matrices retain five. The browser and Python calculations agree within 3%.

Some proton and helium bins contain up to 100,000 incident histories.
The estimated statistical error from their recoils is below 3% of the cosmic-ray
dose equivalent. Heavier ions have 150–10,000 histories per bin. We discard
fragment channels with fewer than three events. Hadronic yields carry additional
model uncertainties of 10–30%, sometimes larger for light fragments.

The shell calculation treats even directed sources as isotropic. Sector averaging
omits scattering between directions. Neither approximation resolves local
structure around a particular detector.

## Cross-check

At 1.52 AU, φ = 480 MV and 10 g/cm² of aluminum, we compared quiet-time absorbed
dose in water with direct Geant4 simulations.

| Method                                                    | Absorbed dose (mGy/day) |
| --------------------------------------------------------- | ----------------------: |
| Matrix calculation with charged and neutral contributions |                    0.45 |
| Direct calculation, water sphere of 10 cm radius          |             0.38 ± 0.02 |
| Direct calculation, water sphere of 2 cm radius           |             0.58 ± 0.22 |

The 10 cm sphere shields its own interior. The [matrix calculation](dose.md#method)
uses a point for charged particles and a sphere for neutral particles. The
uncertainty of the 2 cm result limits the precision of this comparison.

## Sources

{{sources: shielding}}
