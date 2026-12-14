---
title: Dose
summary: Absorbed dose and dose equivalent in water and silicon computed from shielded spectra, and the reference doses used for comparison.
status: draft
updated: 2026-12-13
---

> **Why count energy as well as particles?** [Look inside a spacecraft wall](../collisions/?scene=wall). A particle can cross the wall and miss the crew. **Absorbed dose** is the energy deposited per kilogram. One joule deposited in one kilogram gives one gray.

## Quantities

- **Absorbed dose:** energy deposited per unit mass, in gray (Gy). In silicon often given in rad
  (1 Gy = 100 rad).
- **Dose equivalent:** absorbed dose weighted by the quality factor Q, a function of linear
  energy transfer, in sievert (Sv).
- **Total ionizing dose:** the energy deposited by ionization per unit mass over time. Here the material is silicon. This quantity helps assess cumulative damage to electronics.

## Method

{{model: dose_fold}}

Starting from the internal spectra ([shielding](shielding.md)):

- **Charged particles:** point dose, the integral over energy of fluence times stopping power.
  Behind a wall, the energy ions give to knock-on electrons above 0.43 MeV is taken off the
  electron dose, because the stopping power already holds it.
  Proton stopping powers are from Geant4; heavier nuclei use the proton value scaled by the Barkas
  effective charge [@barkas_1963]; electrons and positrons use the ICRU Report 37 collision
  stopping power [@icru_37] [@sternheimer_1984].
- **Quality factor:** Q(L) from ICRP Publication 60 [@icrp_60], evaluated at the linear energy
  transfer in water.
- **Neutrons and photons:** mean dose in a water sphere of 15 cm radius per unit fluence,
  computed with Geant4.

The charged and neutral terms therefore refer to different targets, a point and a body-sized
sphere; both are reported.

## Dose panel

The Dose tab of Dose and spectra in the [3D explorer](../) evaluates four targets:

| Target              | Definition                                                                      |
| ------------------- | ------------------------------------------------------------------------------- |
| Extravehicular crew | Dose equivalent at 5 g/cm² depth (blood-forming organs) behind a 0.3 g/cm² suit |
| Intravehicular crew | As above, behind 1, 3, 10 or 30 g/cm², or the ISS interior distribution         |
| Silicon, exposed    | Absorbed dose in silicon behind a 0.3 g/cm² lid                                 |
| Silicon, shielded   | Absorbed dose in silicon behind the selected wall                               |

Intermediate thicknesses are interpolated in log thickness. Silicon dose is the water dose times
the stopping-power ratio: 0.80 for ions, 0.84 for electrons and positrons, 0.90 for photons and
about 0.05 for neutrons, silicon containing no hydrogen. Each target is shown by particle type,
integrated over the selected duration, and placed on a logarithmic scale of reference doses.

### Reference doses

{{sources: dose_ladder}}

## Comparison with measurements

- Behind 10 g/cm² at that cruise's mean φ (577 MV) and 1.2 AU the model gives 29.0 mrad(Si)/day
  ([validation](validation.md)); the silicon detector of the Radiation Assessment Detector
  measured 33.2 mrad(Si)/day in cruise to Mars [@zeitlin_2013].
- The corresponding crew value, 1.1 mSv/day, lies below the measured 1.84 mSv/day for two
  reasons: it includes 5 g/cm² of body tissue, which takes about a fifth off the model's
  1.44 mSv/day at the wall for that cruise ([validation](validation.md)), and the model at the
  detector's depth is itself low, measured over model about 1.3.
- On the Space Station orbit (400 km, 51.6°), absorbed dose in water behind the ISS interior
  distribution ([shielding](shielding.md#habitats)) is 0.32 mGy/day with the AP-8 solar-minimum
  belts and 0.26 mGy/day with the solar-maximum belts. Passive dosimeters at 11 locations in the
  Columbus module measured 0.195 to 0.36 mGy/day [@berger_2016]. Behind a single 10 g/cm² wall
  the model gives 0.53 mGy/day: most of the Station's mass lies well beyond 10 g/cm², and trapped
  protons are strongly attenuated by it. The result depends
  mainly on the thinnest sectors: closing the distribution at 1 or 5 g/cm² instead of 3 gives
  0.36 or 0.30 mGy/day at solar minimum.
- At the epochs of the DOSIS measurements (mid-2010 at 350 km and mid-2012 at 400 km, φ from the
  monthly table), the Python engine gives 0.27 and 0.32 mGy/day inside the same distribution,
  both inside the measured ranges (measured over model 0.75 to 1.15). For dose equivalent, the
  DOSTEL telescopes in Columbus measured up to 0.647 mSv/day at the end of May 2016
  [@berger_2017], 1.05 times the model's 0.62 mSv/day at the wall. The rows are in
  [validation](validation.md).
- With the dose split into cosmic rays and trapped protons, as the DOSTEL telescopes measured
  it in 2015 and 2019 [@berger_2020], the model's cosmic-ray part is 5 to 9 % high and its
  trapped part 14 to 19 % low. A factor of 2 on AP-8 protons from flight data
  [@armstrong_colborn_2000], which the model applied until December 2026, put the trapped part
  1.6 to 1.7 times above the measurement; it is now an option, off by default. With the
  ray-traced shielding of the telescopes' own location [@rios_2017] the cosmic-ray part is
  within 2 % and the trapped part 11 to 15 % high, and on two Shuttle flights at 600 km and
  28.5° AP-8 as it is gives 0.5 to 1.1 of the measured dose, depending on the dosimeter
  [@wilson_2002] [@kim_cucinotta_2006].
- The model mean quality factor on the Station, 1.9 to 2.0, is below the 3.1 to 3.3 the passive
  dosimeters measured at one location in 2009 and 2010 [@hofstatter_2012]; DOSTEL's 2016 values
  give about 2.3. Most of this is a difference of definition: a simulated telescope in the
  model's field, analyzed as DOSTEL is, reads 3.0 for cosmic rays against a measured 3.1 to 3.2,
  and its dose equivalent agrees with the measurement within 3 % ([validation](validation.md)).

Expected accuracy of the dose estimates is a factor of 2 to 3 ([validation](validation.md)); the
live dose gives its likely range from the comparisons above ([live space weather](live-space-weather.md#dose-now)).

## Radial dependence of quiet-time dose

Steady solar output (visible light and the 1 keV solar wind) is stopped within the first
micrometers of a suit or hull. Quiet-time internal dose is therefore due to galactic cosmic rays,
whose intensity increases slowly with heliocentric distance. In the model, extravehicular dose
equivalent is about 1.5 mSv/day between 0.1 and 1 AU and about 2.2 mSv/day at 15 AU.

During solar particle events the dependence reverses: inside 1 AU the peak rate scales as r⁻²·⁷,
so at 0.11 AU the peak of the October 2003 event is about 400 times its 1 AU value. The dose
panel identifies the applicable regime.

## Dose against depth (Python engine)

{{model: dose_shieldose}}

The Python engine also provides SHIELDOSE-2 [@seltzer_1994] for dose behind aluminum from trapped
particles and solar protons, as a function of depth in slab and solid-sphere geometries.
