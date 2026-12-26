---
title: Dose
summary: We estimate absorbed dose in water and silicon and dose equivalent in tissue. Comparisons with spacecraft instruments require matching the shielding, target and exposure interval.
status: draft
updated: 2026-12-13
card: og-explorer
card_alt: Proton spectra in the orbit of the Space Station
---

A particle count alone cannot determine dose. A track may miss the target,
cross it with little energy loss or stop inside it. **Absorbed dose** is the
energy deposited per unit mass. One gray (Gy) is one joule per kilogram.
In electronics, accumulated ionizing dose in silicon is often expressed in
rad(Si), with 100 rad equal to 1 Gy.

For **dose equivalent**, we weight the absorbed dose by a quality factor that
depends on the density of energy deposition along the track. The unit is
the sievert (Sv). A detector’s absorbed dose in water and the estimated dose
equivalent at depth in tissue describe different quantities.

## A controlled comparison in the ISS orbit

We evaluated a circular orbit at 400 km and 51.6° inclination with φ = 600 MV,
Kp = 2, the solar-minimum AP8/AE8 tables and no solar event. We changed only
the [shielding geometry](shielding.md#habitats). The integration interval was
one day.

| Quantity                                      | Uniform 10 g/cm² aluminum | ISS interior distribution |
| --------------------------------------------- | ------------------------: | ------------------------: |
| Absorbed dose in water just inside the wall   |                 0.529 mGy |                 0.314 mGy |
| Crew dose equivalent at an additional 5 g/cm² |                 0.669 mSv |                 0.528 mSv |
| Absorbed dose in shielded silicon             |            0.0419 rad(Si) |            0.0240 rad(Si) |

To compare the two walls at the current model settings, [follow the ISS](../?v=2&f=iss),
choose **Probe** and open **Dose & spectra**. Set the duration to **1 day**.
Change **Wall** between **10 g/cm² Al** and **ISS interior, as built**.
The **Total dose** on the probe is the crew value. The live calculation can
use different [space weather inputs](live-space-weather.md#dose-now) from
the fixed values above.

## Method

For charged particles we multiply the differential fluence in each energy
interval by the mass stopping power in water, then integrate over energy.
Stopping power describes how much energy a particle loses per unit mass
thickness traversed. We use Geant4 proton tables, the Barkas effective-charge
scaling for heavier nuclei [@barkas_1963] and ICRU Report 37 collision stopping
powers for electrons and positrons [@icru_37] [@sternheimer_1984].

The ion stopping power already includes energy transferred to secondary
electrons. When the wall calculation also tracks these electrons, we subtract
the estimated transfer above 0.43 MeV from the electron contribution, up to
the total electron dose.

For each charged-particle contribution we evaluate the ICRP 60 quality factor
Q(L) [@icrp_60] at the unrestricted linear energy transfer L in water. Here L
is the energy transferred per unit track length in keV/µm. For example,
Q is 1 at 5 keV/µm and 13.8 at 50 keV/µm. Equal absorbed doses at those two
values contribute quite differently to dose equivalent.

For neutrons and photons we use Geant4 estimates of mean dose per unit fluence
in a water sphere of 15 cm radius. The calculation includes recoils and capture
photons. Adding this term to the charged-particle point dose combines two target
geometries. A [direct transport comparison](shielding.md#cross-check) indicates
the scale of the difference.

{{model: dose_fold}}

## Dose panel

The [3D explorer](../) evaluates four targets from the same incident spectra.

| Target              | Material in the calculation            |
| ------------------- | -------------------------------------- |
| Crew on a spacewalk | 0.3 g/cm² suit plus 5 g/cm² body depth |
| Crew inside         | Selected wall plus 5 g/cm² body depth  |
| Exposed chip        | 0.3 g/cm² lid                          |
| Shielded chip       | Selected wall                          |

We approximate the depth of blood-forming organs by adding 5 g/cm² to each
shielding path before evaluating the aluminum response. This is a mass-depth
approximation. We interpolate positive dose contributions logarithmically in
dose and wall thickness, by species.

For the browser’s silicon estimate we multiply the water contribution by
0.80 for ions, pions and muons, 0.84 for electrons and positrons, 0.90 for
photons and 0.05 for neutrons. The neutron factor is an order-of-magnitude
estimate. Silicon lacks the hydrogen that contributes to neutron energy loss
in water.

A fixed duration applies the selected rate throughout the interval.
**Whole event** instead integrates the [solar ion](solar-energetic-particles.md)
and [solar neutron](solar-neutrons.md) contributions and excludes the steady
background.

### Reference doses

The comparison scale includes quantities with different exposure periods
and target definitions. In particular, effective dose values on the scale
cannot be substituted directly for the calculated dose equivalent at depth.

{{sources: dose_ladder}}

## Comparison with measurements

### Mars cruise

At 1.2 AU and the cruise mean φ of 577 MV, the 10 g/cm² wall calculation
gave 29.0 mrad(Si)/day. The Radiation Assessment Detector measured
33.2 mrad(Si)/day [@zeitlin_2013]. For dose equivalent, we obtained
1.44 mSv/day at the wall and 1.1 mSv/day at the additional body depth.
The measured value was 1.84 mSv/day. Accounting for the extra depth explains
part of the discrepancy. The measurement still exceeds the wall calculation
by a factor of about 1.3.

### Columbus module

Passive dosimeters at eleven locations in Columbus recorded 0.195–0.36 mGy/day
[@berger_2016]. We repeated the calculation for mid-2010 at 350 km and mid-2012
at 400 km with monthly modulation potentials. The Python results, 0.27 and
0.32 mGy/day respectively, fell within the measured ranges.

The lower bound of the shielding distribution matters. Moving the thinnest path
from 3 to 1 g/cm² increased the solar-minimum estimate to 0.36 mGy/day.
Moving it to 5 g/cm² reduced the result to 0.30 mGy/day. The calculation
is especially sensitive to [trapped protons](radiation-belts.md).

At the end of May 2016 the DOSTEL telescopes recorded up to 0.647 mSv/day
[@berger_2017]. The corresponding calculation gave 0.62 mSv/day at the wall.
In 2015 and 2019 the measured components [@berger_2020] allowed a more
specific test.

| Shielding used for the calculation      | Galactic component | Trapped-proton component |
| --------------------------------------- | ------------------ | ------------------------ |
| Representative ISS interior             | 5–9% high          | 14–19% low               |
| Ray-traced paths at DOSTEL [@rios_2017] | Within 2%          | 11–15% high              |

The optional flight-data correction [@armstrong_colborn_2000] raised the
trapped-proton result to 1.6–1.7 times the measurement. We leave it off.
On two Shuttle flights at about 600 km and 28.5°, uncorrected AP8 gave
0.5–1.1 times the measured dose depending on dosimeter location
[@wilson_2002] [@kim_cucinotta_2006].

Detector response also matters. We obtained a mean quality factor of 1.9–2.0
in the station field. Passive dosimeters at one location measured 3.1–3.3
in 2009–2010 [@hofstatter_2012]. The 2016 DOSTEL values imply about 2.3.
A simulated telescope analyzed with DOSTEL’s procedure gave 3.0 for the
galactic component, compared with 3.1–3.2 measured. Its dose equivalent
agreed within 3%. These selected comparisons are more precise than the
general factor-of-two to factor-of-three uncertainty in the
[validation results](validation.md).

## Radial dependence of quiet-time dose

A suit or hull stops visible sunlight and the low-energy [solar wind](plasma.md)
near the surface. In quiet interplanetary space [galactic cosmic rays](galactic-cosmic-rays.md)
supply most of the internal dose. Their intensity increases gradually with
distance from the Sun. During a large solar event the trend can reverse.
Inside 1 AU we scale the peak solar-proton flux as r⁻²·⁷ and the event
fluence as r⁻². The two scalings apply to the solar contribution only.

## Dose against depth (Python engine)

The Python engine also implements SHIELDOSE-2 [@seltzer_1994] for trapped
particles and solar protons incident on aluminum slabs and solid spheres.

{{model: dose_shieldose}}
