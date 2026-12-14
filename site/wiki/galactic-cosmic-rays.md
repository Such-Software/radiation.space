---
title: Galactic cosmic rays
summary: Solar modulation of protons, electrons and nuclei from hydrogen through nickel. We compare two proton energy intervals at Earth’s distance from the Sun.
status: draft
updated: 2026-12-13
---

Galactic cosmic rays (GCR) arrive from outside the solar system. Most of the nuclei
are protons, roughly one in ten is helium, and about one in a hundred is heavier.
The spectrum changes as the particles travel through the magnetic field carried
by the [solar wind](plasma.md). This effect, **solar modulation**, is strongest
for particles with relatively little momentum per unit charge.

## Modulation at 1 AU

We held the distance fixed at one astronomical unit (AU), the mean Earth–Sun distance.
In the [proton spectrum](../explorer/?sp=protons), select **Interplanetary** and
**1 AU / L1**. Leave the shielding and solar events off. Under **Advanced settings**,
change the modulation potential φ from 480 to 900 megavolts (MV).
Under **Compare energy ranges**, enter `100, 1000, 10000` for the bin edges.
The GCR column gives the integral flux from all directions in cm⁻² s⁻¹.

| Proton kinetic energy | 480 MV | 900 MV |
| --------------------- | -----: | -----: |
| 100 to 1,000 MeV      |   1.57 |  0.535 |
| 1,000 to 10,000 MeV   |   2.02 |   1.20 |

The lower interval lost 66% of its flux in this calculation. The upper interval
lost 41%. A single scaling factor applied to the whole spectrum would miss this
difference.

## Boundary spectra and transport

We start with the local interstellar proton spectrum of Vos and Potgieter
[@vos_potgieter_2015]. This is the spectrum used to calibrate the neutron-monitor
series of Usoskin et al. [@usoskin_2017]. Electrons use a separate fit
[@potgieter_nndanganeni_2013].

For helium through nickel we use the Badhwar–O’Neill 2014 boundary spectra
[@oneill_2015] above 346 MeV per nucleon (MeV/n). Below that energy we scale the
proton spectrum to join each nuclear spectrum continuously. Voyager 1 measured
similar hydrogen and helium spectral shapes from 3 to 346 MeV/n and a hydrogen
to helium ratio of 12.2 ± 0.9 [@cummings_2016]. The model gives 11.4. Extending
that shape to heavier nuclei is an assumption.

The force-field approximation [@gleeson_axford_1968] [@usoskin_2005] evaluates
the boundary spectrum at a higher energy, then multiplies by the ratio of the
squared particle momenta at the two energies. The shift in MeV/n is φZ/A, where
Z counts protons and A counts all nucleons. At 600 MV the shift is 600 MeV for
a proton and 300 MeV/n for helium-4.

When we infer φ from a date, we interpolate monthly values from February 1951 to
December 2025 and hold the last value beyond the table. The spectrum explorer
uses the value selected on the slider.

We decrease φ linearly to one quarter of its 1 AU value at about 28.8 AU.
The slope reproduces a measured 2.7% per AU gradient for 1.7 GV protons
[@de_simone_2011]. A second linear segment takes φ to zero at the assumed
heliopause, 122 AU [@stone_2013]. In Earth orbit we also apply
[geomagnetic transmission](geomagnetic-shielding.md).

## Comparison with observations

{{model: gcr_protons}}

{{model: gcr_nuclei}}

{{model: gcr_radial}}

A single potential cannot resolve charge-dependent drift or changes in the
magnetic field during a solar cycle. The approximation is least reliable below
about 100 MeV/n and for electrons. Beyond 5 AU we use the radial prescription
only as a broad estimate. The [validation results](validation.md) compare the
spectra with observations. A separate [iron event in aluminum](../collisions/?scene=wall&moment=impact)
illustrates how a penetrating nucleus produces secondary particles.

## Sources

{{sources: gcr}}
