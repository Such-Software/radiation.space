---
title: Photons
nav: Photons: background and Sun
summary: The diffuse X-ray and gamma-ray background and direct sunlight have different angular distributions. Earth blocks part of each signal.
status: draft
updated: 2026-12-13
---

We calculate the cosmic X-ray and gamma-ray background as an isotropic field.
The quiet Sun contributes a directed beam. Near Earth we remove the obscured
fraction of the sky from the background and the time spent in eclipse from
the orbit-averaged solar flux.

## Measuring the sky fraction in the model

Open the [photon spectrum](../explorer/?sp=photons) at the default 400 km,
51.6° orbit. Leave shielding and flares off. Under **Compare energy ranges**,
read the **Cosmic X-rays and gamma rays** column from 0.01 to 0.1 MeV (10–100 keV).
Then select **Interplanetary** and **Earth**.

We obtained 27.3 photons cm⁻² s⁻¹ in orbit and 42.1 cm⁻² s⁻¹ in free space.
The ratio, 0.647, is the fraction of sky visible above Earth and a nominal
100 km atmosphere. The **From the atmosphere** column includes additional photons
emitted or reflected by the atmosphere. Including that column would change the
quantity being compared.

## Diffuse background

Unresolved extragalactic sources, principally active galactic nuclei, contribute
to this spectrum. We evaluate the Gruber et al. fit from 3 keV to 100 GeV
[@gruber_1999] in the form given by Churazov et al. [@churazov_2007].
Near the peak in energy flux around 30 keV, INTEGRAL and Swift-BAT measurements
exceed the fit by 8–10% [@churazov_2007] [@ajello_2008].

{{model: cxb}}

## Quiet solar disk

We integrate a Planck spectrum at 5,772 K over a disk of radius 695,700 km
[@prsa_2016]. The irradiance at 1 AU is approximately 1,361 W m⁻²
[@kopp_lean_2011] and falls with the inverse square of distance. For this
component the flux is measured perpendicular to the incoming beam.
The approximation is useful in visible and infrared light. Below 300 nm
the actual spectrum can differ by orders of magnitude.

{{model: sun}}

[Flare X-rays and gamma-ray lines](solar-flares.md) and
[atmospheric emission](atmospheric-secondaries.md) have separate source models.
The [pair-production replay](../collisions/?scene=wall&particle=gamma&moment=impact)
follows one high-energy photon through aluminum. It illustrates an interaction
in matter and supplies no normalization for the incident background.

## Sources

{{sources: photons}}
