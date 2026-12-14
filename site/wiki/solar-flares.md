---
title: Solar flares
summary: We infer thermal X-rays, bremsstrahlung and gamma-ray line intensities from the peak soft X-ray irradiance of a flare.
status: draft
updated: 2026-12-13
---

The GOES flare class specifies peak irradiance at Earth in the 1–8 Å band,
equivalent to photon energies of approximately 1.55–12.4 keV. An M1 flare
delivers 10⁻⁵ W m⁻² in this band and an X1 flare delivers 10⁻⁴ W m⁻².
The class alone leaves the spectrum outside the band poorly constrained.

## Two flare classes at 1 AU

Open the [photon spectrum](../explorer/?sp=photons), select **Interplanetary**
at 1 AU and leave the aluminum wall off. Under **Solar events**, change the
flare class from M1 to X1. Under **Compare energy ranges** enter
`0.001, 0.01, 0.1` as the bin edges in MeV. We obtained the following
photon fluxes in cm⁻² s⁻¹.

| Component and integration interval |         M1 |         X1 |
| ---------------------------------- | ---------: | ---------: |
| Sun, flare, 1–10 keV               | 4.43 × 10⁶ | 3.71 × 10⁷ |
| Flare hard X-rays, 10–100 keV      |        106 |        959 |

The thermal photon count increases by a factor of 8.4. The GOES class scales
the energy received in a different band. The fitted temperature also changes,
from 18.7 to 24.1 million K.

## Continuum calculation

For the heated plasma we use an isothermal photon spectrum proportional to
exp(−E/kT) / E. We infer the temperature from the class using the Feldman
relation [@feldman_1996] [@battaglia_2005] and normalize the energy integral
over the GOES band. Omitting line emission limits accuracy below 10 keV.
The [quiet solar disk](photons.md) contributes a separate continuum.

{{model: sun}}

Accelerated electrons emit bremsstrahlung as they decelerate in matter.
For this hard X-ray component we obtain the flux at 35 keV and the spectral
index from RHESSI relations [@battaglia_2005]. We constrain the index to
2.3–6 and use 1.5 below 15 keV. The calculation spans 3 keV to 10 MeV,
well beyond the approximately 15–100 keV interval of the measurements.

{{model: flare_hxr}}

## Gamma-ray lines

Capture of a neutron by hydrogen produces a 2.223 MeV photon. We estimate
the line intensity from the flare sample of Shih et al. [@shih_2009]
using a preprint fit [@mittal_2026]. We estimate the 0.511 MeV annihilation
line from the capture line [@vestrand_1999]. Seven nuclear de-excitation
lines share 2.5 times the capture intensity [@share_2025] in approximate
Solar Maximum Mission proportions [@share_murphy_1995]. Their rounded
fractions sum to 1.01.

We broaden each line with a Gaussian of standard deviation 0.03 in log energy
to resolve it on the grid. Compare integrated line intensities rather than
individual peak heights. For 28 October 2003 the modeled line fluences
exceeded INTEGRAL observations by factors of 3–6 [@kiener_2006].
Pion-decay photons are omitted. [Escaping neutrons](solar-neutrons.md)
use independent measurements.

{{model: flare_lines}}

## Sources

{{sources: flare_emission}}

The temperature relation and the solar constants are listed under [photons](photons.md).
