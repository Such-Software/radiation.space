---
title: Anomalous cosmic rays
summary: Interstellar pickup ions accelerated in the outer heliosphere; near solar minimum they dominate He, N, O and Ne at a few MeV/n.
status: draft
updated: 2026-12-13
---

> **What happens when a neutral atom loses an electron?** The atom now has an electric charge. The [solar wind](plasma.md) can carry it away from the Sun. Some of these ions gain energy far from the Sun and return as cosmic rays.

## Definition

Interstellar neutral atoms enter the heliosphere unaffected by its magnetic field, are ionized by
solar radiation and charge exchange, are picked up by the solar wind, and are accelerated in the
outer heliosphere to a few to a few tens of MeV/n. They diffuse inward as anomalous cosmic rays
(ACR), named for the low-energy excess they produce in the cosmic-ray spectrum. ACRs are mostly
singly charged, so at equal energy their rigidity is far higher than that of fully stripped
nuclei and they penetrate deeper into the geomagnetic field. Their intensity is strongly
anticorrelated with solar activity.

## Model

{{model: acr}}

- **Oxygen at 1 AU.** j(E) = 3.452×10⁻⁵ / (1 + (E / 6 MeV/n)^3.594) cm⁻² s⁻¹ sr⁻¹ (MeV/n)⁻¹,
  1 to 100 MeV/n, fitted to HELIOS oxygen intensities at 9 to 13 and 13 to 28 MeV/n for 1975 to
  1977 [@marquardt_2018] after subtraction of the model galactic oxygen at the same modulation
  ([galactic cosmic rays](galactic-cosmic-rays.md)).
- **Other elements.** Fixed ratios to oxygen at equal energy per nucleon [@reames_1999].
- **Solar cycle.** Intensity scales as the neutron-monitor count rate to the 25th power
  [@leske_2005], with the rate related to φ by [@usoskin_2017], and is capped at the 1975 to 1977
  level, since the 2009 cosmic-ray maximum did not produce a corresponding ACR maximum
  [@leske_2013] [@rankin_2022].
- **Radial dependence.** Gradients of 49 %/AU inside 1 AU, 35 %/AU from 1 to 5 AU, 13 %/AU from
  5 to 15 AU and 4 %/AU beyond, truncated at 90 AU [@rankin_2022]. Zero beyond the
  heliopause (122 AU), where Voyager 1 saw the anomalous component disappear [@stone_2013].
- **Charge state.** Singly charged below 20 MeV/n and fully stripped above [@tylka_1997],
  which sets the rigidity used for geomagnetic transmission.

The geomagnetically trapped component near L = 2 is described in
[radiation belts](radiation-belts.md).

## Assumptions and limitations

- Below about 9 MeV/n the spectral flattening is assumed; the fitted data do not extend lower.
- Constant elemental ratios neglect species-dependent modulation.
- Expected accuracy is a factor of 2 at solar minimum and 3 near maximum, where the suppression
  is several hundredfold and poorly constrained.

## Sources

{{sources: acr}}
