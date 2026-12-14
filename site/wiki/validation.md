---
title: Validation
summary: Detector comparisons, fit anchors and the effects of shielding geometry, instrument response and event boundaries.
status: draft
updated: 2026-12-13
---

## Method

We compare a model result with the quantity an instrument measured, at the instrument's
location and over its observing interval. The [results tables](#results) come directly from
the Python validation scripts. We label observations used to choose model parameters as
**fit anchors**. Only data withheld from that fit provide an independent test.

For a **measured/model** ratio of 1.10 the instrument recorded 10 % more than the model
predicted. For example, 2,141 µGy/day divided by 1,946 µGy/day gives 1.10 on the 1990
Shuttle flight below. The first figure instead plots **model/measurement**. Its points
above unity indicate an overprediction. The separate [browser parity tests](models.md#reference-and-browser-implementations)
compare two implementations of the calculation.

## Spectra and transport

- **Galactic cosmic-ray protons.** Using the modulation potential inferred from neutron
  monitors, we overpredict the AMS-02 flux by 12 to 35 % at [rigidities](geomagnetic-shielding.md)
  of 1 to 3 GV. Refitting the potential removes the excess. This illustrates a limitation
  of the [force-field approximation](galactic-cosmic-rays.md).
- **SHIELDOSE-2 at thin depths.** For the August 1972 event, SHIELDOSE-2 and the Geant4 fold
  differ by more than geometry alone explains. We have yet to establish whether the
  calculations use the same normalization.

## Mean quality factor on the Space Station

The mean quality factor relates [dose equivalent to absorbed dose](dose.md#method)
at the same point. Comparisons depend on how we infer **linear energy transfer** (LET),
the energy transferred to the medium per unit path length.

| Comparison                                                | Measurement                                       | Model                                         |
| --------------------------------------------------------- | ------------------------------------------------- | --------------------------------------------- |
| Passive dosimeters at one ISS location [@hofstatter_2012] | 3.1 to 3.3                                        | 1.9 to 2.0                                    |
| DOSTEL, ISS, 2016 [@berger_2017]                          | About 2.3, inferred from reported doses           | Dose equivalent at the wall agrees within 5 % |
| Tissue-equivalent counter, Shuttle, 1991 [@badhwar_1992]  | 2.74 for cosmic rays and 1.83 for trapped protons | 2.5 to 3.0 and 1.3 respectively               |

### Fragment production

We tested whether a point calculation misses a large contribution from nuclear fragments
produced in tissue. For 0.6 to 1 GeV protons behind 30 g/cm² of aluminum, the fragments
leaving the wall already contribute about 440 pSv cm² above the unit-quality-factor
baseline, per unit incident fluence. Fragments produced in a water sphere of radius 15 cm
contribute about 330 pSv cm². The wall produces a different mixture, with more helium
and no heavy recoils in the transmitted sample. The similar totals weaken this explanation
for the discrepancy.

### Detector response

DOSTEL selects events that register in both silicon detectors, a **coincidence**. It divides
the energy deposited in a 315 µm silicon detector by an estimated mean path length. A
nuclear reaction inside the silicon can leave enough energy to give a large apparent LET.
We simulated the telescope in the same modeled ISS radiation field and applied this event
selection in `engine/validation/dostel_telescope.py`.

| Component            | DOSTEL [@berger_2017] | Simulated telescope | From charged-particle LET in the same field |
| -------------------- | --------------------- | ------------------- | ------------------------------------------- |
| Galactic cosmic rays | 3.13 to 3.20          | 3.0 ± 0.1           | 2.0                                         |
| Trapped protons      | 1.20 to 1.22          | 1.14                | 1.3                                         |

In coincidence, events above 30 keV/µm contribute 8 % of absorbed dose and 61 % of dose
equivalent. The simulated cosmic-ray dose equivalent is 394 µSv/day, within 3 % of the
measured 385 µSv/day and close to the field calculation including neutrons (393 µSv/day).

Removing the coincidence requirement reduces the simulated cosmic-ray quality factor to
2.4. We omitted the housing and used the actual LET for ions heavier than helium. These
results help explain the telescope comparison. The high passive-dosimeter result remains
unexplained.

## Absorbed dose inside the Space Station

We first applied the [ISS shielding distribution](shielding.md#habitats) used by the site.
The measured/model ratio for DOSIS in Columbus ranges from 0.75 to 1.15. This result
depends on two choices.

- **Trapped-proton normalization.** Doubling AP8 proton fluxes [@armstrong_colborn_2000]
  gave 1.6 to 1.7 times the trapped contribution measured by DOSTEL inside the South Atlantic
  Anomaly [@berger_2020]. With the default unscaled AP8 model, the trapped contribution
  is 14 to 19 % low and the cosmic-ray contribution is 5 to 9 % high.
- **Detector position.** The default distribution assumes a minimum shielding depth of
  3 g/cm². A ray trace specific to the telescope position has a median of 36 g/cm² and
  a fifth of the solid angle below 10 g/cm² [@rios_2017]. Using that distribution brings
  the cosmic-ray contribution within 2 % and puts the trapped component 11 to 15 % high.

Changing the shielding reverses the sign of the trapped-proton residual. Neither geometry
supports doubling the flux at this location.

## Trapped protons on Shuttle flights

Two Hubble flights at about 600 km and 28.5° inclination provide a test where trapped
protons dominate the dose. We applied the published shielding distribution for crew
compartment location 1 [@kim_cucinotta_2006] and compared the results with the dosimeters
at that location [@wilson_2002]. All doses below are in µGy/day.

| Flight        | Measured | AP8   | Measured/AP8 | Doubled AP8 proton flux | Measured/doubled model |
| ------------- | -------- | ----- | ------------ | ----------------------- | ---------------------- |
| April 1990    | 2,141    | 1,946 | 1.10         | 3,811                   | 0.56                   |
| February 1997 | 2,978    | 2,844 | 1.05         | 5,596                   | 0.53                   |

The shielding distributions were read from published plots. The Shuttle distribution
has no point below 5 g/cm². An older distribution gives ratios of 1.4 and 0.7 in the
1990 comparison. At the less shielded location 2, the 1990 dosimeter recorded only
1,660 µGy/day, about half the model prediction. The isotropic calculation misses the
directionality of trapped protons at this altitude. Agreement at location 1 alone would
overstate the precision of the calculation.

## Neutrons inside a spacecraft

We integrated the neutron flux between 1 and 15 MeV at Shuttle location 2 and compared
it with Bonner sphere measurements [@wilson_2002]. Values are in neutrons cm⁻² s⁻¹.

| Flight                  | Model | Measurement                  |
| ----------------------- | ----- | ---------------------------- |
| 1990, 617 km            | 1.9   | 2.9, or 3.9 after reanalysis |
| 62° inclination, 246 km | 0.7   | 0.4 to 0.6                   |

The error changes sign. One limitation is the [sector approximation](shielding.md#habitats).
It treats each direction separately, even though a neutron can emerge from the wall in
a different direction from the incoming proton.

## Live solar particle spectra

We fit a spectrum to the GOES proton channels every five minutes during an event.
For each threshold (10, 30, 60 and 100 MeV), we integrate the fitted flux over time
to obtain [fluence](reading-the-numbers.md#from-flux-to-dose). We then divide by the
corresponding published preset fluence [@tylka_dietrich_2009] [@hu_semones_2022].
The event boundary changes this comparison.

| Event                 | Through the flare starting the next ground-level enhancement | Full NOAA event [@swpc_sep_list] |
| --------------------- | ------------------------------------------------------------ | -------------------------------- |
| 19 to 22 October 1989 | 0.92 to 1.03                                                 | 1.5 to 1.8                       |
| 28 to 29 October 2003 | 0.78 to 1.23                                                 | 0.92 to 1.46                     |

The longer NOAA interval includes later enhancements. The presets themselves span
0.7 to 1.4 times GOES. Comparing the fitted spectra with the channels used to fit them
gives 0.84 to 1.17 after integration. That last comparison checks the fit internally.
The GOES channels integrated to the X10 flare on 29 October 2003 agree within 1 % with
the fluences reported by Cane et al. (2006). See the [storm library](live-space-weather.md#the-storm-library)
for the instrument and processing history, and the SEP table below for all four storms.

## Figures

{{figure: engine/validation/fig_gcr_vs_ams02.png | GCR proton flux at 1 AU compared with AMS-02 (2011 to 2013). Blue: φ from neutron monitors; orange: φ refit to 670 MV. Lower panel: model/measurement.}}

{{figure: engine/validation/fig_radial.png | Radial dependence of interplanetary components, normalized to 1 AU. SEP flux is held at its 1 AU value beyond 1 AU.}}

## Results

{{include: engine/validation/VALIDATION_RESULTS.md}}
