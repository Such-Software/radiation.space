---
title: radiation.space
nav: Overview
summary: Estimates of particle and photon fluxes, shielded spectra and dose from interstellar space to low Earth orbit.
status: draft
updated: 2026-11-16
---

## Scope

radiation.space estimates the energetic particle and photon environment from interstellar space to
low Earth orbit: galactic and anomalous cosmic rays, solar energetic particles, flare emission,
Jovian electrons, the trapped radiation belts, and atmospheric secondaries. For a location, an
epoch and a level of solar activity it returns the differential spectrum of each population, the
spectrum behind an aluminum wall, and the absorbed dose and dose equivalent in water and silicon.

## Explore

- **[3D explorer](../).** Populations rendered as tracers from the heliopause to low Earth orbit,
  with dose evaluation at any point.
- **[Spectrum explorer](../explorer/).** Differential spectra and binned fluxes for any orbit on
  the precomputed grid or any heliocentric distance, with CSV export.
- **[Cosmic ray collisions](collisions.md).** Follow an air shower or see what comes through a spacecraft wall.
- **Wiki.** Methods, parameters, sources and accuracy of each model.

## Accuracy

Each model is a published formula, a fit to measurements, or a standard, simplified to run in a
browser. Typical accuracy is tens of percent; some components are uncertain by a factor of 2 to 3,
and a few are rough placeholders. The [summary of models](models.md) gives the expected accuracy
of each component; [validation](validation.md) gives the comparisons with measurements.

Values chosen by this project are labeled "this project" in the source tables. Each result
carries the caveats that apply to the selected scenario, for example "beyond 5 AU the radial
model is an extrapolation". References are listed in [references](references.md).

## Intended use

The models support education, order-of-magnitude checks and early trade studies. They are not a
substitute for a mission radiation analysis, hardware qualification, or medical assessment, which
require current models, real geometry and design margins. [Limits](limits.md) lists what is
omitted and the appropriate alternatives.

## Organization

- **Start here:** [using the explorers](quick-start.md),
  [units and conventions](reading-the-numbers.md), [summary of models](models.md).
- **Populations:** one page per population, with definition, model, assumptions and sources.
- **Inside a spacecraft:** [shielding](shielding.md) and [dose](dose.md).
- **How it is built:** [visual encoding](visual-encoding.md), [validation](validation.md),
  [precomputed tables](data.md), [limits](limits.md), [references](references.md), and
  [license and credits](about.md).
