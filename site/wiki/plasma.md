---
title: Plasma
nav: Plasma: solar wind and GEO
summary: Low-energy protons, helium nuclei and electrons in the solar wind and a separate hot-plasma case for geostationary orbit.
status: draft
updated: 2026-12-13
---

The solar wind carries ions and electrons away from the Sun. Its bulk speed is
typically hundreds of kilometers per second. At the same speed a proton carries
far more kinetic energy than an electron. We therefore calculate a separate
energy distribution for each species.

## Proton flux at 1 AU

Select **Interplanetary** and **Earth** in the
[proton spectrum](../explorer/?sp=protons). With no shielding, open
**Compare energy ranges**. In the **Solar wind** column the interval from
0.00001 to 0.1 MeV contains about 4.09 × 10⁸ protons cm⁻² s⁻¹.

An independent estimate follows from the bulk flow. Multiplying the assumed
density of 8.7 protons cm⁻³ by 468 km/s gives 4.07 × 10⁸ cm⁻² s⁻¹.
The small difference comes from integrating the thermal velocity distribution
and the numerical energy grid. A proton moving at the bulk speed carries about
1.14 keV. These particles chiefly affect exposed surfaces and sensors.

## Solar-wind distribution

We use drifting Maxwellian distributions, which combine a common outward speed
with random thermal motion. At 1 AU the proton and electron temperatures are
120,000 and 100,000 K. The helium-to-proton number ratio is 0.047
[@ecss_e_st_10_04c]. The helium temperature is 1.94 times the proton temperature
[@wilson_2018]. We have not verified that ratio against the subsequent erratum.

Density falls as r⁻² and electron temperature as r⁻⁰·⁶⁴ with distance r in AU.
The spectrum explorer applies this component in interplanetary space only.
At 90 AU we set it to zero to represent the termination shock. Voyager 1 and 2
crossed the shock at 94 and 84 AU respectively [@stone_2005] [@stone_2008].
The model omits the slower plasma beyond the shock and the variations between
fast and slow streams closer to the Sun.

## Geostationary plasma

In the [electron spectrum](../explorer/?sp=electrons), choose **Geostationary (75°W)**.
Under **Advanced settings** enable **Add worst-case hot plasma in geostationary orbit (ECSS)**.
This surface-charging case uses two thermal components per species
[@ecss_e_st_10_04c]. The table gives density and thermal energy kT.

| Species   | Cooler component    | Hotter component     |
| --------- | ------------------- | -------------------- |
| Electrons | 0.2 cm⁻³ at 0.4 keV | 1.2 cm⁻³ at 27.5 keV |
| Protons   | 0.6 cm⁻³ at 0.2 keV | 1.3 cm⁻³ at 28 keV   |

We weight the spectrum by the fraction of the orbit at 5 < L < 10, where
[L identifies a magnetic shell](geomagnetic-shielding.md). This optional
case represents extreme conditions. It omits the plasmasphere, ionosphere
and ring current.

{{model: plasma}}

## Sources

{{sources: plasma}}
