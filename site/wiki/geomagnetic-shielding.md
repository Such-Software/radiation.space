---
title: Geomagnetic shielding
summary: We estimate how Earth’s magnetic field and the fraction of sky blocked by Earth change the incident spectrum along an orbit.
status: draft
updated: 2026-12-13
---

A charged particle’s **rigidity** is its momentum times the speed of light divided
by the magnitude of its charge. We express rigidity in gigavolts (GV). At a given
location, the magnetic field deflects low-rigidity particles most strongly.
The **cutoff rigidity** marks the midpoint of the transition from exclusion to
transmission in our model.

## Orbit inclination at constant altitude

In the [proton spectrum](../explorer/?sp=protons), keep a circular orbit at 400 km,
φ = 600 MV, Kp = 2 and no wall or solar event. Under **Compare energy ranges**
set the bin edges to `100, 1000`. Read only the **GCR** column to exclude trapped
and atmospheric protons.

| Inclination | Galactic protons, 100–1,000 MeV (cm⁻² s⁻¹) |
| ----------- | -----------------------------------------: |
| 28.5°       |                                2.83 × 10⁻⁸ |
| 51.6°       |                                     0.0503 |
| 98°         |                                      0.265 |

The orbit at 98° spends part of every revolution at high magnetic latitude, where
low-rigidity particles can reach the spacecraft. At 28.5° the calculated flux
in this interval depends on the small tail of the transmission function.
The very small value is sensitive to the assumed shape of that tail.

{{figure: engine/validation/fig_maps_500km.png | Vertical cutoff rigidity (left) and trapped-proton flux above 10 MeV (right), both at 500 km. The South Atlantic Anomaly is prominent in the trapped population.}}

## Transmission calculation

We use the McIlwain L parameter to locate a magnetic field shell. In a dipole,
L is the distance in Earth radii at which the field line crosses the magnetic
equator. For the orbit tables we obtain L from the International Geomagnetic
Reference Field. The vertical Størmer cutoff at Kp = 0 is R_c = 14.5 / L² GV
[@smart_shea_2009] [@baldini_2014].

For L ≥ 1, we increase the effective magnetic latitude by 0.75° per unit of the
planetary activity index Kp. This moves a given cutoff toward the equator.
The source reports an upper bound on the shift [@shea_smart_2015].
By default we set the cutoff to zero for L > 5 [@ecss_e_st_10_04c].

Around the cutoff, adjacent trajectories can have different access to the
atmosphere. We approximate this region, the **penumbra**, by a transmission
fraction 1 / [1 + (R_c / R)ˢ]. We use s = 12 for nuclei and 6 for electrons
and positrons [@cumani_2019]. We remove the solid angle covered by Earth plus
100 km of atmosphere, then average over the orbit. At 400 km about 65% of the sky
remains visible.

## Spatial resolution

The [3D access view](../?v=2&f=earth&l=cosmic&c=14re_200_12) uses a dipole
estimate, 14.5 cos⁴λ / r² GV, with magnetic latitude λ and geocentric distance r
in Earth radii. The magnetopause follows Shue et al. [@shue_1997].
The vertical cutoff omits the east–west asymmetry of individual trajectories.

{{model: cutoff}}

## Sources

{{sources: geomagnetic}}
