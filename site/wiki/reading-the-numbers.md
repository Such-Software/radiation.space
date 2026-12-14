---
title: Units and conventions
nav: Units and conventions
summary: Units, flux definitions, environmental parameters and component keys used throughout the models.
status: draft
updated: 2026-12-13
---

> **What changes as you move across a graph?** [Open the proton spectrum](../explorer/). Moving right means more energy per proton. Moving up means more particles per unit area, time and energy. A tall peak can come from many relatively slow particles.

## Energy

The graph shows photon energy or, for particles with mass, kinetic energy. A megaelectronvolt
(MeV) is one million electronvolts. For nuclei with two or more protons, the graph shows
energy **per nucleon** (MeV/n). Each proton or neutron counts as one nucleon. At 100 MeV/n,
an iron-56 nucleus carries 5,600 MeV of kinetic energy.
Spectra are evaluated on a grid of 601 points from 10⁻⁷ to 10⁵ MeV, 50 per decade.

## Flux

Unless labeled otherwise, fluxes are omnidirectional: particles cm⁻² s⁻¹ arriving from all
unobstructed directions.

- Differential flux: cm⁻² s⁻¹ MeV⁻¹ (per MeV/n for nuclei).
- Binned flux: cm⁻² s⁻¹, the differential flux integrated over the bin.
- For an isotropic population in free space, omnidirectional flux equals 4π times the intensity
  in cm⁻² s⁻¹ sr⁻¹ MeV⁻¹.

Two corrections are applied:

- **Earth shadow.** Near Earth, the solid angle of the planet and a 100 km atmosphere is removed.
- **Eclipse.** Solar and flare photons are treated as a beam; their value is the on-axis flux,
  zero while the spacecraft is in Earth's shadow.

Earth-orbit results are time averages over the orbit.

## From flux to dose

**Flux** describes how many particles arrive per unit area per second. **Fluence** adds up
those arrivals over an interval. A short, intense burst and a long, weak one can deliver
the same fluence. Their [absorbed doses](dose.md) can still differ because different
particles and energies deposit different amounts of energy in the same material.

## Environmental parameters

**Modulation potential φ (MV).** Parameterizes the exclusion of galactic cosmic rays from the
inner heliosphere by the solar wind; low at solar minimum, high at solar maximum. Values follow
the scale of Usoskin et al. [@usoskin_2017], whose monthly series runs from 1951 and is kept up to date by the [Oulu cosmic ray
station](https://cosmicrays.oulu.fi/phi/). The model carries it to December 2025.

| φ (MV) | Corresponds to        |
| ------ | --------------------- |
| 390    | the 2009 minimum      |
| 480    | typical solar minimum |
| 650    | moderate activity     |
| 900    | typical solar maximum |
| 1100   | extreme maximum       |

**Kp.** Planetary geomagnetic activity index, 0 to 9. Higher Kp lowers the geomagnetic cutoff and
admits cosmic rays at lower latitudes.

**AP8/AE8 MIN and MAX.** Solar-minimum and solar-maximum versions of the trapped-belt models. At
solar maximum the heated upper atmosphere depletes the inner proton belt.

**Event modes.** Solar particle events are evaluated in three modes:

| Mode    | Definition                            | Units          |
| ------- | ------------------------------------- | -------------- |
| Peak    | flux at the event maximum             | cm⁻² s⁻¹ MeV⁻¹ |
| Average | event fluence divided by its duration | cm⁻² s⁻¹ MeV⁻¹ |
| Fluence | time-integrated event                 | cm⁻² MeV⁻¹     |

## Components

Each spectrum is indexed by species and component, the component being the source population.
Behind a wall, secondaries retain the label of the external population that produced them: "GCR"
neutrons inside a spacecraft are neutrons produced in the wall by galactic cosmic rays.

| Key                                 | Component                           | Page                                                      |
| ----------------------------------- | ----------------------------------- | --------------------------------------------------------- |
| `gcr`                               | Galactic cosmic rays                | [Galactic cosmic rays](galactic-cosmic-rays.md)           |
| `acr`                               | Anomalous cosmic rays               | [Anomalous cosmic rays](anomalous-cosmic-rays.md)         |
| `sep`                               | Solar energetic particles           | [Solar energetic particles](solar-energetic-particles.md) |
| `solar_n`                           | Solar-flare neutrons                | [Solar-flare neutrons](solar-neutrons.md)                 |
| `jovian`                            | Jovian electrons                    | [Jovian electrons](jovian-electrons.md)                   |
| `trapped`, `trapped_acr`            | Radiation belts                     | [Radiation belts](radiation-belts.md)                     |
| `albedo`, `secondary`               | Atmospheric secondaries             | [Atmospheric secondaries](atmospheric-secondaries.md)     |
| `cxb`, `solar`                      | Cosmic background and the quiet Sun | [Photons](photons.md)                                     |
| `flare`, `flare_hxr`, `flare_lines` | Flare photons                       | [Solar flares](solar-flares.md)                           |
| `solar_wind`, `geo_plasma`          | Plasma                              | [Plasma](plasma.md)                                       |

Species keys are `gamma`, `n`, `e-`, `e+`, the element symbols `H` to `Ni`, and, behind a wall,
`pi` and `mu`.

## Scenario caveats

Each result lists the caveats specific to its scenario, for example an extrapolation beyond 5 AU,
a population held at its low-latitude value, or an event without a recorded peak. The explorers
display them alongside the results.
