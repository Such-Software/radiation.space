---
title: Visual encoding
nav: What the 3D view draws
summary: Mapping of population intensities to tracer density and motion in the 3D explorer, and the simplifications of the view.
status: draft
updated: 2026-12-13
---

In the [radiation belts](../?v=2&l=belts&c=21re_200_12), each moving point samples
a modeled population. Its path illustrates magnetic confinement. We report flux in
**Probe** and the legend because the display compresses the intensity range.

In a [recorded collision](../collisions/?scene=wall&moment=impact), each visible track
instead follows a particular simulated particle. The [replay method](collisions.md)
describes which tracks appear and which particles enter the counts.

In the [nuclear collision lab](lab.md), every sphere inside a nucleus stands for
one proton or one neutron. Its position comes from a repeatable geometric model.

## Encoding rules

For the population layers, a graphics processor computes tracer positions directly from
time and a random seed assigned to each tracer. We can therefore move the clock without
integrating the trajectory from its beginning.

- **Density.** We map the upper three decades of intensity to tracer density on a
  logarithmic scale. The legend reports the [flux integrated over each energy band](reading-the-numbers.md#flux).
  A region with twice as many visible points need not have twice the flux.
- **Time.** Steady populations use display speeds so that motion remains legible.
  [Solar event](../?watch=storm) tracers use a simulation clock. Light takes about
  eight minutes to cross 1 AU. Massive particles travel more slowly, and charged
  particles can follow a longer path along the magnetic field.

## Directionality

An omnidirectional flux adds arrivals from every direction and does not specify a velocity
field. We draw bulk motion where the model provides a preferred direction. For trapped
particles the animation instead shows local bounce and drift. A stationary cosmic-ray
pattern represents particles arriving from many directions at high speed.

| Population                         | Net flow                                          | How it is drawn                                                                                            |
| ---------------------------------- | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Solar wind                         | Radial, a beam                                    | Fast radial tracers; density falls as r⁻² by construction                                                  |
| Galactic and anomalous cosmic rays | Anisotropy below 1 %                              | Stationary flickering points, visible with probability set by the intensity at their heliocentric distance |
| Jovian electrons                   | Along the field from Jupiter                      | Streams along the spiral field line through Jupiter's real position, spreading slowly across the field     |
| Solar energetic particles          | Outward along the spiral field, strongly at onset | Tracers injected into a ±40° cone of field lines around the flare site                                     |
| Flare photons                      | Radial, at the speed of light                     | Expanding shells from the visible hemisphere                                                               |
| Solar neutrons                     | Radial, each at its own speed                     | An expanding shell that thins as neutrons decay                                                            |
| Trapped protons and electrons      | None: they bounce and drift                       | Tracers bouncing between mirror points and drifting, protons west and electrons east                       |
| Albedo neutrons                    | Up from the atmosphere                            | Outward tracers from 100 km, more at high magnetic latitude                                                |
| Cosmic-ray access                  | None                                              | Points shown only where the rigidity exceeds the local cutoff                                              |

## Layers and models

| Layer                      | Geometry and motion                                                                                                      | Model                                                                                                                     |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| Solar wind                 | Radial outflow                                                                                                           | [Plasma](plasma.md)                                                                                                       |
| Cosmic rays                | Isotropic points; the cloud follows the camera scale                                                                     | [Galactic](galactic-cosmic-rays.md) and [anomalous](anomalous-cosmic-rays.md) cosmic rays                                 |
| Parker spiral              | Field lines for a 400 km/s wind, rotating with the Sun                                                                   | Context only                                                                                                              |
| Jovian electrons           | Streams along the field line through Jupiter                                                                             | [Jovian electrons](jovian-electrons.md)                                                                                   |
| Solar event                | Injection over about 6 h; travel at each particle's speed, free at first and then diffusive; decay over about 1.5 days   | [Solar energetic particles](solar-energetic-particles.md), [flares](solar-flares.md), [solar neutrons](solar-neutrons.md) |
| Radiation belts            | Shell L drawn from the AP8/AE8 equatorial flux; mirror points from its dependence on field strength                      | [Radiation belts](radiation-belts.md)                                                                                     |
| Albedo neutrons            | Emission weighted by the cosmic-ray yield at the local cutoff                                                            | [Atmospheric secondaries](atmospheric-secondaries.md)                                                                     |
| Cosmic-ray access          | A dipole cutoff, 14.5 cos⁴λ / r² GV                                                                                      | [Geomagnetic shielding](geomagnetic-shielding.md)                                                                         |
| Magnetopause and bow shock | The Shue et al. shape, responding to wind pressure and field direction; the bow shock at 1.3 times the standoff distance | [Geomagnetic shielding](geomagnetic-shielding.md)                                                                         |

## Simplifications

- **Geomagnetic field:** tilted dipole offset by about 570 km from the geocenter, without tail
  stretching; the offset approximates the location of the South Atlantic Anomaly.
- **Anomaly width:** the dipole overestimates the low-orbit anomaly, by a factor of 4 to 8 in flux
  on a Space Station orbit. Along-orbit readouts are rescaled so their daily mean equals the
  orbit average computed with the full field; the factor is displayed.
- **Event time profiles** are illustrative. Probe shows a modeled peak or average based on the reference event.
  The moving dots illustrate travel, so counting them cannot reproduce that reading.
- **Planets** follow Keplerian elements valid from 1800 to 2050. Only Earth has a magnetosphere.
- **Scale:** with "Magnify bodies" enabled, the Sun, planets and Earth system are enlarged to a
  minimum apparent size, and the factor is displayed; at close range the scale is true.
- **Brightness:** belt tracers dim as the Earth system shrinks on screen, to avoid saturating the
  heliospheric view.
