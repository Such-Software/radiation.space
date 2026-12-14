---
title: Solar flares
summary: Flare photon emission from soft X-rays to gamma-ray lines, parameterized by GOES class.
status: draft
updated: 2026-12-13
---

> **What gets here first?** [Watch the flare](../?watch=storm). Follow the photons, the packets of light that race ahead of the material particles. Choose **Probe** near Earth to check their travel time.

## Definition

A flare releases magnetic energy in the solar atmosphere. Plasma heated to 10⁷ K emits soft
X-rays; accelerated electrons emit hard X-ray bremsstrahlung; accelerated ions excite nuclear
de-excitation lines and produce neutrons whose capture on hydrogen emits the 2.223 MeV line.
Flares are classified by their peak 1 to 8 Å flux (GOES class): each letter C, M, X is a factor
of ten, with X1 equal to 10⁻⁴ W m⁻² at Earth. The GOES class is the single model input.

## Model

{{model: sun}}

{{model: flare_hxr}}

{{model: flare_lines}}

- **Soft X-rays.** Isothermal continuum E⁻¹ exp(−E/kT), with temperature from the GOES class by
  the relation of Feldman et al. [@feldman_1996] as given by Battaglia et al. [@battaglia_2005],
  normalized to the 1 to 8 Å energy flux of the class.
- **Hard X-rays.** Power law at the flare peak; flux at 35 keV and photon index follow from the
  class through the RHESSI relations of Battaglia et al. [@battaglia_2005], with the index
  clamped to the fitted range.
- **Gamma-ray lines.** The 2.223 MeV line flux follows the soft X-ray flux through a fit to the
  flares of Shih et al. [@shih_2009], given in a recent preprint [@mittal_2026]. The 0.511 MeV
  line follows the 2.223 MeV line [@vestrand_1999]. The nuclear de-excitation lines together carry
  2.5 times the 2.223 MeV flux [@share_2025], divided among seven lines in approximate Solar
  Maximum Mission proportions [@share_murphy_1995].

## Assumptions and limitations

- The soft X-ray continuum omits line emission: about a factor of 2 below 10 keV.
- Hard X-rays are measured from about 15 to 100 keV; the power law is extrapolated to 10 MeV.
- Gamma-ray line fluxes vary by a factor of 3 to 10 between flares of the same class. For 2003
  October 28 the model exceeds the INTEGRAL fluence by a factor of 3 to 6 [@kiener_2006].
- The 2.223 MeV relation comes from a preprint that has not been peer reviewed.
- Lines are given a 3 % width so that the energy grid resolves them; integrated fluxes are
  preserved.
- The seven de-excitation fractions sum to 1.01, so these lines are 1 % high in total.
- Pion-decay gamma rays from the largest flares are not included.

## Sources

{{sources: flare_emission}}

The temperature relation and the solar constants are listed under [photons](photons.md).
