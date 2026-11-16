---
title: Solar flares
summary: The light of a flare, from soft X-rays to gamma-ray lines. It arrives eight minutes after the flare, ahead of every particle.
status: draft
updated: 2026-11-15
---

## What they are

A flare releases magnetic energy in the solar atmosphere. The plasma it heats to tens of
millions of degrees glows in soft X-rays. The electrons it accelerates radiate hard X-rays as
they brake in denser gas. The ions it accelerates excite nuclei, which emit gamma-ray lines, and
free neutrons, which are captured on hydrogen and emit a line at 2.223 MeV.

Flares are ranked by their peak soft X-ray flux, the GOES class: each letter (C, M, X) is a
factor ten, and X1 is 10⁻⁴ W/m² at Earth. We take the class as the single input.

## How we model them

{{model: sun}}

{{model: flare_hxr}}

{{model: flare_lines}}

- **Soft X-rays.** A continuum from plasma at one temperature, with the shape
  E⁻¹ exp(−E/kT). The temperature comes from the class by the relation of Feldman et al.
  [@feldman_1996] as quoted by Battaglia et al. [@battaglia_2005]. The spectrum is normalized so
  that its energy flux between 1 and 8 ångström equals the class.
- **Hard X-rays.** A power law at the peak of the flare. Both its flux at 35 keV and its slope
  come from the class through the relations Battaglia et al. fitted to RHESSI flares
  [@battaglia_2005]. The slope is clamped to the fitted range.
- **Gamma-ray lines.** The 2.223 MeV line follows the soft X-ray flux through a fit to the
  flares of Shih et al. [@shih_2009], given in a recent preprint [@mittal_2026]. The 0.511 MeV
  line follows the 2.223 MeV line [@vestrand_1999]. The nuclear de-excitation lines together
  carry 2.5 times the 2.223 MeV flux [@share_2025], shared between seven lines in approximate
  Solar Maximum Mission proportions [@share_murphy_1995].

## Assumptions and limits

- The soft X-ray continuum has no emission lines, which matters below 10 keV: about a factor 2.
- Hard X-rays were measured from about 15 to 100 keV. Above that the power law is an
  extrapolation, to 10 MeV.
- Flares of the same class differ in their gamma-ray lines by a factor 3 to 10. For 2003
  October 28 the model is 3 to 6 times above the fluence INTEGRAL measured [@kiener_2006].
- The fit for the 2.223 MeV line comes from a preprint that has not been peer reviewed.
- Lines are drawn 3 % wide so that the energy grid resolves them. Real lines are narrower; the
  integrated flux is right.
- The seven de-excitation shares we use sum to 1.01, so those lines are 1 % high in total.
- Pion-decay gamma rays from the largest flares are not included.

## Sources

{{sources: flare_emission}}

The soft X-ray temperature relation and the solar constants are listed under
[photons](photons.md).
