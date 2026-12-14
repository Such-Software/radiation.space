---
title: Anomalous cosmic rays
summary: The low-energy oxygen excess at 1 AU provides a test of the solar-cycle dependence of anomalous cosmic rays.
status: draft
updated: 2026-12-13
---

Neutral atoms from interstellar space can enter the heliosphere without magnetic
deflection. Solar radiation and charge exchange convert some into ions. The
[solar wind](plasma.md) carries these newly charged particles outward. Some gain
energy in the outer heliosphere and diffuse back toward the Sun. Their contribution
to the low-energy nuclear spectrum is called anomalous cosmic radiation (ACR).

## Oxygen at 1 AU

In the [oxygen spectrum](../explorer/?sp=oxygen), select **Interplanetary** and
**1 AU / L1**. Leave the wall and solar events off. In **Advanced settings**,
choose 480 MV and then 900 MV for the modulation potential φ. Read the first
row under **Compare energy ranges**, from 1 to 10 MeV per nucleon (MeV/n).

| φ      | Anomalous oxygen (cm⁻² s⁻¹) | Galactic oxygen (cm⁻² s⁻¹) |
| ------ | --------------------------: | -------------------------: |
| 480 MV |                 2.28 × 10⁻³ |                7.91 × 10⁻⁶ |
| 900 MV |                 3.51 × 10⁻⁵ |                2.08 × 10⁻⁶ |

We obtained a 65-fold decrease in the anomalous component over this interval.
The [galactic component](galactic-cosmic-rays.md) decreased by a factor of 3.8.
The low-energy excess therefore depends strongly on the assumed solar conditions.

## Fit and extrapolation

We subtracted the modeled galactic contribution from HELIOS oxygen observations
in the 9–13 and 13–28 MeV/n bands during 1975–1977 [@marquardt_2018]. At 1 AU
the fitted differential intensity is

**j(E) = 3.452 × 10⁻⁵ / [1 + (E / 6)³·⁵⁹⁴]**,

with E in MeV/n and j in cm⁻² s⁻¹ sr⁻¹ (MeV/n)⁻¹. The model evaluates the fit
from 1 to 100 MeV/n. Most of the example interval falls below the observations,
where the assumed flattening of the spectrum controls the result. Other elements
use fixed abundance ratios to oxygen at the same energy per nucleon [@reames_1999].

We scale the intensity with the 25th power of a neutron-monitor count-rate ratio
[@leske_2005] [@usoskin_2017]. The multiplier is the smaller of 1 and
[2113 / (φ + 1597)]²⁵, with φ in MV. We cap it because the 2009 maximum in
galactic cosmic rays had no comparable ACR maximum [@leske_2013] [@rankin_2022].

The radial model integrates logarithmic gradients of 0.49, 0.35, 0.13 and 0.04
per AU across successive intervals bounded by 1, 5, 15 and 90 AU [@rankin_2022].
Intensity stays constant from 90 AU to the adopted heliopause. At 122 AU we set
it to zero, following the disappearance observed by Voyager 1 [@stone_2013].

## Charge and access to Earth

Below 20 MeV/n we treat each ion as singly charged. At higher energies we assume
full stripping [@tylka_1997]. At equal momentum a singly charged oxygen ion has
eight times the [rigidity](geomagnetic-shielding.md) of a fully stripped one.
The abrupt change in modeled transmission at 20 MeV/n follows from this choice.
We treat the [trapped component](radiation-belts.md#trapped-anomalous-cosmic-rays)
separately.

{{model: acr}}

## Sources

{{sources: acr}}
