---
title: Units and conventions
nav: Units and conventions
summary: Units, flux definitions, environmental parameters and component keys used throughout the models.
status: draft
updated: 2026-12-13
card: og-explorer
card_alt: Proton spectra in the orbit of the Space Station
---

In the [proton spectrum](../explorer/?sp=H), the horizontal axis gives kinetic energy
and the vertical axis gives differential flux. A point on a curve is a density in energy.
To count the arrivals in an energy interval we integrate over its width. The apparent
area under a curve on logarithmic axes can be misleading.

## Energy

We report photon energy for light and kinetic energy for particles with mass. One
megaelectronvolt (MeV) is one million electronvolts. The [iron spectrum](../explorer/?sp=Fe)
uses MeV per nucleon (MeV/n). Each proton or neutron counts as one nucleon. Multiplying
by the mass number converts the horizontal coordinate to kinetic energy per nucleus.
At 100 MeV/n, iron-56 carries 56 × 100 = 5,600 MeV, or 5.6 GeV.

Spectra are evaluated on a grid of 601 points from 10⁻⁷ to 10⁵ MeV, 50 per decade.

## Flux

We integrate directional intensity over the unobstructed arrival directions to obtain
**omnidirectional flux**. For an isotropic field in free space, each direction contributes
equally and the full sky subtends 4π steradians (sr). Multiplying intensity by 4π then
gives omnidirectional flux. The [GOES proton channels](live-space-weather.md) retain a
per-steradian unit, so this distinction matters when comparing the two.

| Quantity                        | What we integrate                                                     | Proton units   |
| ------------------------------- | --------------------------------------------------------------------- | -------------- |
| Differential flux               | Directions at one energy                                              | cm⁻² s⁻¹ MeV⁻¹ |
| Binned flux                     | Differential flux between two energies                                | cm⁻² s⁻¹       |
| Integral flux above a threshold | Differential flux from the threshold to the upper end of the spectrum | cm⁻² s⁻¹       |

For a nucleus plotted per nucleon, the differential unit contains (MeV/n)⁻¹. To isolate
10 to 100 MeV protons, subtract the integral above 100 MeV from the integral above
10 MeV using the same source, place and time interval.

Near Earth we account for the direction of the radiation in two ways.

- **Earth shadow.** Near Earth, the solid angle of the planet and a 100 km atmosphere is removed.
- **Eclipse.** Solar and flare photons are treated as a beam; their value is the on-axis flux,
  zero while the spacecraft is in Earth's shadow.

Selecting an orbit averages over the path. A [point probe](quick-start.md) samples one location.

## From flux to dose

**Fluence** is flux integrated over time. For example, a constant flux of 2 cm⁻² s⁻¹
for 5 minutes gives a fluence of 2 × 300 = 600 cm⁻². A short, intense burst and a long, weak one can deliver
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

**Event modes.** The [solar particle presets](solar-energetic-particles.md) support three time conventions.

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
