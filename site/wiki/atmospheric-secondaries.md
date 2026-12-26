---
title: Atmospheric secondaries
summary: Orbit-averaged neutron, photon and charged-particle spectra from cosmic-ray interactions in Earth’s atmosphere.
status: draft
updated: 2026-12-13
card: og-collisions
card_alt: A cosmic ray striking a spacecraft wall
---

A [proton shower in air](../collisions/?scene=atmosphere&moment=impact) produces
tracks in both directions. Upward radiation escaping the atmosphere is called
**albedo**. Some charged particles return along magnetic field lines. We call
the outward and returning populations _splash_ and _re-entrant_ secondaries.

A neutron can escape without magnetic deflection. The galactic protons and helium
nuclei that produced it first had to pass the [geomagnetic cutoff](geomagnetic-shielding.md).
This gives even the neutron flux a dependence on magnetic latitude.

## Comparison of neutron models

In the [neutron spectrum](../explorer/?sp=neutrons), set a circular orbit at
400 km. Keep φ = 600 MV, Kp = 2 and the spacecraft wall and solar events off.
Read the 1–10 MeV row in **Compare energy ranges**. In **Advanced settings**,
change **Albedo neutrons** from the default calibration to the published Kole
model. We obtained the following orbit means in neutrons cm⁻² s⁻¹.

| Inclination | OGO-6 calibration | Kole et al. |
| ----------- | ----------------: | ----------: |
| 28.5°       |            0.0435 |     0.00987 |
| 51.6°       |             0.110 |      0.0571 |
| 98°         |             0.184 |       0.160 |

The discrepancy is largest in the low-inclination example. The published Kole fit
changes sharply near 45–50° magnetic latitude. Its treatment of intermediate
latitudes differs from a calculation that averages neutron production over the
visible atmosphere.

## Neutron production

We use the spectral shape of Kole et al. [@kole_2015] with a 1/E continuation
below 8 keV in the default model. To set the intensity we integrate the proton
and helium spectra above the local cutoff, weighted by neutron yield. The
high- and low-cutoff OGO-6 measurements constrain the yield exponent
[@jenkins_1971]. The high-latitude normalization is 0.28 cm⁻² s⁻¹ between
1 and 10 MeV at a cutoff of 0.3 GV and φ = 839 MV.

We average the yield over the visible disk and apply inverse-square dilution
from a reference altitude of 100 km [@ecss_e_st_10_04c]. The
[measurement comparisons](validation.md) include Salyut-6 and a balloon flight.
The bibliographic record for the Salyut-6 result remains unconfirmed.

{{model: albedo_neutrons}}

## Photons and charged secondaries

For [photons](../explorer/?sp=photons) we use the compilation of Cumani et al.
[@cumani_2019]. It combines atmospheric emission below 1.85 MeV [@sazonov_2007],
the reflected X-ray background [@churazov_2008], the 1.85–200 MeV spectrum
[@mizuno_2004] and the higher-energy measurements of Abdo et al. [@abdo_2009].

The proton, electron and positron spectra use the low-latitude measurements
of Mizuno et al. [@mizuno_2004]. We weight them by the fraction of the orbit
below 2,000 km. The same spectral shape and amplitude apply throughout that
region. This underestimates the flux at cutoffs below about 10 GV.

{{model: albedo_photons}}

## Sources

{{sources: albedo}}
