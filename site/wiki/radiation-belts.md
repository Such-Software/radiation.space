---
title: Radiation belts
nav: The radiation belts
summary: Trapped proton and electron spectra depend on altitude, inclination and the magnetic field used to calculate the orbit average.
status: draft
updated: 2026-12-13
---

Charged particles can remain in Earth’s magnetic field for many revolutions.
They spiral around field lines, bounce between mirror points and drift around
Earth. Protons drift westward and electrons eastward. The inner belt contains
protons with energies up to hundreds of MeV. Electrons of several MeV populate
the outer belt, centered near four to five Earth radii.

## Altitude dependence

We compared two circular orbits at 51.6° inclination with the AP8/AE8
tables for **Solar minimum** and no shielding. In the [proton spectrum](../explorer/?sp=protons),
select **Compare energy ranges**, enter `10, 100` for the bin edges and read
the **Radiation belts** column. Repeat for [electrons](../explorer/?sp=electrons)
with edges `1, 2`. The table gives orbit means in cm⁻² s⁻¹.

| Altitude | Protons, 10–100 MeV | Electrons, 1–2 MeV |
| -------- | ------------------: | -----------------: |
| 400 km   |                11.7 |                239 |
| 1,400 km |               1,510 |             13,400 |

At 400 km most of the trapped-proton exposure occurs over the South Atlantic,
where the field is weak and the inner belt reaches its lowest altitude.
The [belt map](../?v=2&l=belts&c=21re_200_12) shows this localized exposure.
The orbit average conceals it.

## Construction of the orbit tables

{{model: trapped}}

We index the flux by magnetic shell L and by B/B₀, the ratio of local field
strength to the minimum on that field line. We evaluate the NASA AP8 proton
model (0.1–400 MeV) [@sawyer_vette_1976] and AE8 electron model (0.04–7 MeV)
[@vette_1991] with IRBEM [@irbem] through SpacePy [@spacepy].
The differential electron tables begin at 0.05 MeV. The browser loads
[precomputed orbit averages](data.md) for solar minimum and maximum.

Combining these historical flux maps with a modern field can produce a
spurious increase in low-altitude flux [@heynderickx_1996]. We use each
map’s original field epoch [@ecss_e_st_10_04c] and shift the anomaly westward
by 0.3° per year [@armstrong_colborn_2000]. The [3D display](visual-encoding.md)
uses a tilted, offset dipole. Its broader anomaly affects where the display
places the particles.

## Flight-data correction

Armstrong and Colborn [@armstrong_colborn_2000] reported about twice the AP8
proton flux above 15 MeV below 2,000 km. The explorer offers this correction in
**Advanced settings**. We leave it off by default.

With representative ISS shielding, uncorrected AP8 underestimates the
trapped-proton contribution measured by DOSTEL by 14–19% [@berger_2020].
Doubling the flux gives 1.6–1.7 times the measurement. Using the shielding
at the telescopes’ location [@rios_2017] puts the uncorrected calculation
11–15% high. Two Shuttle flights near 600 km also favored the uncorrected
model [@wilson_2002] [@kim_cucinotta_2006]. These comparisons depend on
the [detector and material distribution](dose.md#comparison-with-measurements).

AP8 orbit means have roughly a factor-of-two uncertainty [@crememc_ap8_accuracy].
Below 15 MeV in low orbit the comparison is poorly constrained
[@heynderickx_1999]. We neglect the strong directional dependence there.
AE8 cannot resolve storm-time changes of an order of magnitude in the outer
belt. The Python engine can accept AE9/AP9 spectra [@afrl_irene].

## Trapped anomalous cosmic rays

[Anomalous cosmic rays](anomalous-cosmic-rays.md) can lose their remaining
electrons in the upper atmosphere and become trapped near L = 2
[@cummings_1993] [@selesnick_1995]. We represent nitrogen, oxygen and neon
from 8 to 100 MeV/n with a Gaussian profile in L of standard deviation 0.12.
The oxygen intensity at the center is 100 times the interplanetary reference
[@leske_1999]. We apply the same solar-cycle scaling [@selesnick_2000]
and taper the contribution to zero between 600 and 300 km.

{{model: trapped_acr}}

## Sources

{{sources: trapped}}

{{sources: trapped_acr}}
