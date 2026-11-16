---
title: Units and conventions
nav: Units and conventions
summary: What the numbers mean, so that a flux from here can be compared with a flux from somewhere else.
status: draft
updated: 2026-11-15
---

## Energy

Energy is always kinetic energy.

- Photons, neutrons, electrons, positrons and protons: MeV.
- Nuclei from helium up: MeV per nucleon, written MeV/n. A 100 MeV/n iron nucleus carries
  5600 MeV in total.

Spectra are computed on one grid of 601 points from 10⁻⁷ to 10⁵ MeV, 50 per decade.

## Flux

Unless a label says otherwise, a flux here is **omnidirectional**: particles per cm² per second
arriving from all open directions.

- Differential flux: cm⁻² s⁻¹ MeV⁻¹ (per MeV/n for nuclei).
- Flux in a bin: cm⁻² s⁻¹, the differential flux integrated over the bin.
- For an isotropic population in free space, the omnidirectional flux is 4π times the
  intensity in cm⁻² s⁻¹ sr⁻¹ MeV⁻¹ that papers usually quote.

Two things are already taken out:

- **Earth's shadow.** Near Earth, the directions blocked by the planet and 100 km of atmosphere
  are removed.
- **Eclipse.** Sunlight and flare photons are beams, not isotropic. Their value is the flux on
  the beam, and it is zero while the spacecraft is in Earth's shadow.

An Earth-orbit result is a time average over the orbit.

## Conditions

**Modulation potential, φ.** One number, in megavolts, that says how strongly the solar wind
holds galactic cosmic rays out of the inner heliosphere. It is low at solar minimum and high at
solar maximum. We use the scale of Usoskin et al. [@usoskin_2017], whose monthly values run from
1951 to 2016; current values are published by the
[Oulu cosmic ray station](https://cosmicrays.oulu.fi/phi/).

| φ (MV) | Roughly                  |
| ------ | ------------------------ |
| 390    | the deep minimum of 2009 |
| 480    | a typical solar minimum  |
| 650    | moderate activity        |
| 900    | a typical solar maximum  |
| 1100   | an extreme maximum       |

**Kp.** The planetary index of geomagnetic activity, 0 to 9. A storm weakens Earth's shielding
and lets cosmic rays reach lower latitudes.

**AP8/AE8 MIN and MAX.** The trapped-belt models come in a solar-minimum and a solar-maximum
version. At maximum the upper atmosphere is hotter and erodes the inner proton belt.

**Event modes.** A solar particle event can be shown three ways:

| Mode    | Meaning                                    | Units          |
| ------- | ------------------------------------------ | -------------- |
| Peak    | the flux at the worst moment               | cm⁻² s⁻¹ MeV⁻¹ |
| Average | the event fluence spread over its duration | cm⁻² s⁻¹ MeV⁻¹ |
| Fluence | the whole event, integrated                | cm⁻² MeV⁻¹     |

## Components

Every curve belongs to a species and a component. The component is where the particles come
from. Behind a wall, a curve keeps the name of the outside population that produced it: "GCR"
neutrons inside a spacecraft are neutrons made in the wall by galactic cosmic rays.

| Key                                 | Component                           | Page                                                      |
| ----------------------------------- | ----------------------------------- | --------------------------------------------------------- |
| `gcr`                               | Galactic cosmic rays                | [Galactic cosmic rays](galactic-cosmic-rays.md)           |
| `acr`                               | Anomalous cosmic rays               | [Anomalous cosmic rays](anomalous-cosmic-rays.md)         |
| `sep`                               | Solar energetic particles           | [Solar energetic particles](solar-energetic-particles.md) |
| `solar_n`                           | Solar-flare neutrons                | [Solar-flare neutrons](solar-neutrons.md)                 |
| `jovian`                            | Jovian electrons                    | [Jovian electrons](jovian-electrons.md)                   |
| `trapped`, `trapped_acr`            | The radiation belts                 | [The radiation belts](radiation-belts.md)                 |
| `albedo`, `secondary`               | Secondaries from the atmosphere     | [Atmospheric secondaries](atmospheric-secondaries.md)     |
| `cxb`, `solar`                      | Cosmic background and the quiet Sun | [Photons](photons.md)                                     |
| `flare`, `flare_hxr`, `flare_lines` | Flare photons                       | [Solar flares](solar-flares.md)                           |
| `solar_wind`, `geo_plasma`          | Plasma                              | [Plasma](plasma.md)                                       |

Species keys are `gamma`, `n`, `e-`, `e+`, the element symbols `H` to `Ni`, and behind a wall
also `pi` and `mu`.

## Caveats travel with results

Each result carries a list of notes that apply to that scenario and no other: an extrapolation
beyond 5 AU, a population held at its low-latitude value, an event with no recorded peak. The
explorers show them next to the numbers. Read them; they are the difference between a number and
a number you can use.
