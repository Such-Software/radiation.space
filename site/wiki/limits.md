---
title: Limitations
nav: Limits
summary: Processes and populations not modeled, components of low accuracy, and alternative models.
status: draft
updated: 2026-12-13
---

## Scope of an estimate

A value on the [ISS orbit](../?v=2&f=iss) depends on where we sample the orbit and how we
represent the spacecraft. Even two detectors on the same flight can see different fluxes
because the intervening material and particle arrival directions differ. The [Shuttle
comparisons](validation.md#trapped-protons-on-shuttle-flights) show how large this effect can be.

## Alternatives for out-of-scope cases

{{not-modeled}}

## Not modeled

- **Planetary magnetospheres other than Earth's.** Jupiter's radiation belts are absent. The model
  evaluates interplanetary space at that distance, even beside the planet.
- **Lunar terrain.** The [ground of the Moon](lunar-surface.md) is flat. Hills, craters and a lander
  hide more of the sky. Other planets have no ground at all in the model.
- **Solar electrons.** Solar particle events include protons and ions only.
- **Event timing in the reference presets.** Peak flux and event fluence do not determine
  the intensity at each instant. [GOES replays](live-space-weather.md#replays) use time-stamped
  measurements. The [Mars game](mission.md#storms) constructs a time profile.
- **Solar-wind structure.** No stream structure, coronal mass ejections or current sheet.
- **Trapped helium** and the 1 to 4 MeV/n trapped anomalous cosmic rays [@mazur_2000].
- **Protons from solar-neutron decay**, and pion-decay gamma rays from large flares.
- **Three-dimensional spacecraft transport.** We calculate the response of uniform aluminum
  shells. The [ISS approximation](shielding.md#habitats) combines several depths by their
  share of solid angle and neglects scattering between sectors.
- **Geomagnetic storm effects on the belts.** The trapped models are long-term averages.

## Low-accuracy components

- [Galactic cosmic-ray electrons](galactic-cosmic-rays.md), poorly represented by the force field.
- [Trapped protons below 15 MeV](radiation-belts.md) in low Earth orbit.
- [Gamma-ray lines](solar-flares.md) of individual flares.
- All components [inside 0.3 AU and beyond about 5 AU](galactic-cosmic-rays.md), where the radial
  models are extrapolated.
- [Dose](dose.md). A factor of two to three is a guide to uncertainty for general scenarios.
  The narrower [live dose ranges](live-space-weather.md#dose-now) apply to specific comparisons.

## Scope

The estimates do not replace a flight-project radiation analysis, part qualification, or
assessment by a flight surgeon or radiation-protection officer.
