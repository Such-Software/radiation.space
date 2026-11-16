---
title: What the 3D view draws
nav: What the 3D view draws
summary: The 3D explorer turns intensities into moving points. This page says what the points mean, and where the picture is a picture and not a measurement.
status: draft
updated: 2026-11-15
---

## Two rules

Every tracer's position is a formula in time and in that tracer's own random seed. Nothing is
simulated step by step, which is why the view runs on any graphics hardware. Two rules govern
what you see.

- **Density is the logarithm of intensity.** Where a population is ten times more intense you
  do not see ten times more points. Tracer density follows the logarithm of intensity over the
  top three decades of each population. The legend gives the real numbers: omnidirectional
  fluxes integrated over each energy band.
- **Speed is honest only for events.** Steady populations move at display speeds chosen to be
  watchable, since real speeds run from 400 km/s to the speed of light. Event populations
  (solar particles, flare photons, solar neutrons) move at their true speeds on the simulation
  clock, which is why light arrives eight minutes after a flare and protons later.

## A direction only where there is one

The models give the flux arriving from all directions at a point. Drawing that as an arrow
would be wrong for most populations, because most have almost no net flow. Each population gets
the motion its physics supports.

| Population                         | Net flow                                          | How it is drawn                                                                                            |
| ---------------------------------- | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Solar wind                         | Radial, a beam                                    | Fast radial tracers; density falls as r⁻² by construction                                                  |
| Galactic and anomalous cosmic rays | Almost none: less than 1 %                        | Points that twinkle in place, shown with a probability set by the intensity at their distance from the Sun |
| Jovian electrons                   | Along the field from Jupiter                      | Streams along the spiral field line through Jupiter's real position, spreading slowly across the field     |
| Solar energetic particles          | Outward along the spiral field, strongly at onset | Tracers injected into a ±40° cone of field lines around the flare site                                     |
| Flare photons                      | Radial, at the speed of light                     | Expanding shells from the visible hemisphere                                                               |
| Solar neutrons                     | Radial, each at its own speed                     | An expanding shell that thins as neutrons decay                                                            |
| Trapped protons and electrons      | None: they bounce and drift                       | Tracers bouncing between mirror points and drifting, protons west and electrons east                       |
| Albedo neutrons                    | Up from the atmosphere                            | Outward tracers from 100 km, more at high magnetic latitude                                                |
| Cosmic-ray access                  | None                                              | Points shown only where the rigidity exceeds the local cutoff                                              |

## Where each layer gets its numbers

| Layer                      | Geometry and motion                                                                                                      | Model                                                                                                                     |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| Solar wind                 | Radial outflow                                                                                                           | [Plasma](plasma.md)                                                                                                       |
| Cosmic rays                | Isotropic points; the cloud follows the camera scale                                                                     | [Galactic](galactic-cosmic-rays.md) and [anomalous](anomalous-cosmic-rays.md) cosmic rays                                 |
| Parker spiral              | Field lines for a 400 km/s wind, rotating with the Sun                                                                   | Context only                                                                                                              |
| Jovian electrons           | Streams along the field line through Jupiter                                                                             | [Jovian electrons](jovian-electrons.md)                                                                                   |
| Solar event                | Injection over about 6 h; travel at each particle's speed, free at first and then diffusive; decay over about 1.5 days   | [Solar energetic particles](solar-energetic-particles.md), [flares](solar-flares.md), [solar neutrons](solar-neutrons.md) |
| Radiation belts            | Shell L drawn from the AP8/AE8 equatorial flux; mirror points from its dependence on field strength                      | [The radiation belts](radiation-belts.md)                                                                                 |
| Albedo neutrons            | Emission weighted by the cosmic-ray yield at the local cutoff                                                            | [Atmospheric secondaries](atmospheric-secondaries.md)                                                                     |
| Cosmic-ray access          | A dipole cutoff, 14.5 cos⁴λ / r² GV                                                                                      | [Geomagnetic shielding](geomagnetic-shielding.md)                                                                         |
| Magnetopause and bow shock | The Shue et al. shape, responding to wind pressure and field direction; the bow shock at 1.3 times the standoff distance | [Geomagnetic shielding](geomagnetic-shielding.md)                                                                         |

## Known simplifications

- **Earth's field** is a tilted dipole offset from the planet's center by about 570 km, not
  the full reference field, and has no stretched tail. The offset is enough to make the South
  Atlantic Anomaly appear.
- **The anomaly is too wide in low orbit** with that dipole: it would put 4 to 8 times too much
  flux on an orbit like the Space Station's. The live readout along an orbit is therefore
  rescaled until its daily mean equals the orbit average computed with the full field. The note
  under the readout gives the factor.
- **Event time profiles** are illustrative shapes. The probe gives the measured peak or fluence
  spectrum of the reference event.
- **Planets** follow Keplerian elements valid from 1800 to 2050. Only Earth has a
  magnetosphere; the other planets are points in free space.
- **Sizes.** With "Magnify bodies" on, the Sun, the planets and the Earth system are kept a few
  pixels across, and the view states the factor. Close in, everything is at true scale.
- **Brightness.** Belt tracers fade as the Earth system shrinks on screen, so that they do not
  pile up into a blob over the heliosphere.
