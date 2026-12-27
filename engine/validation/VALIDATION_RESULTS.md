# Validation results

> Status: snapshot · Updated 2026-12-27 · Applies to: engine

Model values against published measurements. Sources are listed in the bibliography of this repository.

## GCR protons vs AMS-02 2011-2013

| R (GV) | AMS | model (Usoskin phi) | ratio | model (phi=670) | ratio |
|---|---|---|---|---|---|
| 1.08 | 626.9 | 847.3 | 1.35 | 690.4 | 1.10 |
| 1.61 | 605.9 | 757.5 | 1.25 | 645.1 | 1.06 |
| 2.82 | 335.9 | 376.9 | 1.12 | 339.3 | 1.01 |
| 4.65 | 143.8 | 142.9 | 0.99 | 133.5 | 0.93 |
| 9.67 | 27.24 | 25.54 | 0.94 | 24.67 | 0.91 |
| 20.28 | 3.894 | 3.731 | 0.96 | 3.668 | 0.94 |
| 43.47 | 0.4716 | 0.4727 | 1.00 | 0.4689 | 0.99 |
| 96.44 | 0.05026 | 0.05224 | 1.04 | 0.05205 | 1.04 |
| 963.77 | 8.571e-05 | 8.325e-05 | 0.97 | 8.322e-05 | 0.97 |

## SEP event fluences: Band-fit model vs GOES (cm^-2)

| event | model >10 | GOES >10 | ratio | model >30 | GOES >30 | ratio |
|---|---|---|---|---|---|---|
| sep2000_jul14 | 2.3e+10 | 1.65e+10 | 1.39 | 3.02e+09 | 4.31e+09 | 0.70 |
| sep2001_nov04 | 1.86e+10 | 1.52e+10 | 1.23 | 2.42e+09 | 3.4e+09 | 0.71 |
| sep2003_oct28 | 1.51e+10 | 1.17e+10 | 1.29 | 2.12e+09 | 3.07e+09 | 0.69 |
| sep2005_jan20 | 8.09e+08 | 8.27e+08 | 0.98 | 3.3e+08 | 4.1e+08 | 0.80 |
| sep2006_dec13 | 4.92e+08 | 4.62e+08 | 1.07 | 1.55e+08 | 1.67e+08 | 0.93 |

## SEP spectra fitted to GOES in the storm library vs the reference events

During a solar particle event the live job fits a Band function to the GOES integral proton channels every five minutes, less the median of the day before the event, and joins the points when no fit is accepted (apps/shared/inputs/sepfit.js). Here every five-minute spectrum of the imported storms is multiplied by its five minutes and summed over the event, with sep.py's Band function, giving fluences in cm^-2. "GOES" is the same sum over the background-subtracted channels themselves, where each rose above its background ("limit" where none did). An event is NOAA's: from the first of three five-minute points with >10 MeV protons at or above 10 pfu to the last point at or above it. Points without a spectrum (data gaps) add nothing. Input: one file per storm in `engine/validation/inputs/`, model revision r-91c08875fc54.

| storm | event (UTC) | hours | Band fits | >10 MeV | >100 MeV | fit / GOES, 10 to 100 MeV |
|---|---|---|---|---|---|---|
| Oct 1989 | 19 Oct 13:10 to 28 Oct 19:30 | 222 | 99 % | 1.85e10 | 4.18e8 | 0.91 to 1.04 |
| Oct 1989 | 29 Oct 06:45 to 29 Oct 20:05 | 13 | 62 % | 3.78e6 | 6.28e5 | 0.95 to 1.18 |
| Oct 2003 | 26 Oct 18:25 to 27 Oct 18:30 | 24 | 94 % | 1.69e8 | 2.85e5 | 0.93 to 1.11 |
| Oct 2003 | 28 Oct 12:15 to 31 Oct 21:20 | 81 | 92 % | 1.39e10 | 1.7e8 | 0.86 to 1.12 |
| Oct 2003 | 2 Nov 11:05 to 4 Nov 19:40 | 57 | 89 % | 1.31e9 | 9.7e6 | 0.87 to 1.06 |
| Oct 2003 | 4 Nov 22:25 to 7 Nov 03:05 | 53 | 53 % | 1.01e8 | 4.18e5 | 0.90 to 1.12 |
| Sep 2017 | 5 Sep 00:40 to 8 Sep 13:15 | 85 | 58 % | 3.97e8 | 1.65e5 | 0.96 to 1.05 |
| Sep 2017 | 10 Sep 16:45 to 14 Sep 17:20 | 97 | 99 % | 1.87e9 | 4.87e7 | 0.93 to 1.06 |
| May 2024 | 10 May 13:40 to 11 May 01:15 | 12 | 0 % | 2.15e7 | 0.548 | 1.00 |
| May 2024 | 11 May 02:20 to 12 May 10:15 | 32 | 93 % | 5.34e7 | 2.71e6 | 0.98 to 1.01 |
| May 2024 | 13 May 14:55 to 16 May 15:20 | 72 | 19 % | 7.72e7 | 3.08e4 | 0.91 to 1.09 |

"fit / GOES" sums the fit over the points where each channel rose above its background, as the GOES sum does, so it says how well the fits reproduce what they were fitted to. Left out: one event shorter than an hour, where the flux hovered around 10 pfu.

The events that start on the days of the model's reference events, against those events (fluence fits of Tylka & Dietrich 2009 with the parameters of Hu & Semones 2022), as fit / reference. NOAA's event can run on through the next ground level enhancement, which the reference fit leaves out, so each is also summed only up to the next flare in the storm list, the flare that began the next enhancement (our split). Expected: within 0.7 to 1.4, the agreement the registry states for the reference Band fits against GOES; bold is outside.

| reference event | summed from the start to | >10 MeV | >30 MeV | >60 MeV | >100 MeV |
|---|---|---|---|---|---|
| GLE43 19 Oct 1989 | 28 Oct 19:30, the event's end | **1.50** | **1.65** | **1.79** | **1.63** |
| GLE43 19 Oct 1989 | 22 Oct 17:57, the X2.9 flare | 0.99 | 1.00 | 1.03 | 0.92 |
| GLE65 28 Oct 2003 | 31 Oct 21:20, the event's end | 0.92 | **1.46** | 1.31 | 1.23 |
| GLE65 28 Oct 2003 | 29 Oct 20:49, the X10 flare | 0.78 | 1.23 | 1.03 | 0.92 |

The fluences of the same sums (cm^-2):

| reference event | summed to | E (MeV) | library fit | GOES | reference |
|---|---|---|---|---|---|
| GLE43 19 Oct 1989 | 28 Oct 19:30, the event's end | >10 | 1.85e10 | 1.93e10 | 1.24e10 |
| GLE43 19 Oct 1989 | 28 Oct 19:30, the event's end | >30 | 4.22e9 | 4.23e9 | 2.56e9 |
| GLE43 19 Oct 1989 | 28 Oct 19:30, the event's end | >60 | 1.26e9 | 1.21e9 | 7.05e8 |
| GLE43 19 Oct 1989 | 28 Oct 19:30, the event's end | >100 | 4.18e8 | 4.58e8 | 2.57e8 |
| GLE43 19 Oct 1989 | 22 Oct 17:57, the X2.9 flare | >10 | 1.23e10 | 1.26e10 | 1.24e10 |
| GLE43 19 Oct 1989 | 22 Oct 17:57, the X2.9 flare | >30 | 2.55e9 | 2.51e9 | 2.56e9 |
| GLE43 19 Oct 1989 | 22 Oct 17:57, the X2.9 flare | >60 | 7.26e8 | 7e8 | 7.05e8 |
| GLE43 19 Oct 1989 | 22 Oct 17:57, the X2.9 flare | >100 | 2.35e8 | 2.67e8 | 2.57e8 |
| GLE65 28 Oct 2003 | 31 Oct 21:20, the event's end | >10 | 1.39e10 | 1.39e10 | 1.51e10 |
| GLE65 28 Oct 2003 | 31 Oct 21:20, the event's end | >30 | 3.09e9 | 3.6e9 | 2.12e9 |
| GLE65 28 Oct 2003 | 31 Oct 21:20, the event's end | >60 | 6.51e8 | 6.26e8 | 4.98e8 |
| GLE65 28 Oct 2003 | 31 Oct 21:20, the event's end | >100 | 1.7e8 | 1.51e8 | 1.38e8 |
| GLE65 28 Oct 2003 | 29 Oct 20:49, the X10 flare | >10 | 1.18e10 | 1.18e10 | 1.51e10 |
| GLE65 28 Oct 2003 | 29 Oct 20:49, the X10 flare | >30 | 2.6e9 | 3.08e9 | 2.12e9 |
| GLE65 28 Oct 2003 | 29 Oct 20:49, the X10 flare | >60 | 5.15e8 | 4.97e8 | 4.98e8 |
| GLE65 28 Oct 2003 | 29 Oct 20:49, the X10 flare | >100 | 1.27e8 | 1.08e8 | 1.38e8 |

For GLE65 28 Oct 2003, Cane et al. (2006) list GOES fluences of 1.17e10 above 10 MeV and 3.07e9 above 30 MeV (table "SEP event fluences" above); our import, summed to 29 Oct 20:49, the X10 flare, gives 1.18e10 and 3.08e9.

Storms without a reference event: Sep 2017, May 2024.

## Geomagnetic cutoff at 500 km

max vertical Rc = 15.4 GV at (7, 96); Smart & Shea grids give ~15-17 GV over SE Asia at ISS altitudes.

AP8MIN >10 MeV peak at 500 km: 4.2e+03 cm^-2 s^-1 at (-35, -54).

## Orbit-averaged integral fluxes (cm^-2 s^-1), phi=600 MV, Kp=2, AP8/AE8 MIN, quiet Sun

| orbit | p>10 trapped | p>10 GCR | p>100 total | e>1 trapped | He>10/n GCR | Fe>10/n GCR | n>1 albedo | γ 10keV-10MeV |
|---|---|---|---|---|---|---|---|---|
| ISS 400 km 51.6° | 15.5 | 0.504 | 4.64 | 305 | 0.0755 | 0.000241 | 0.285 | 32.7 |
| SSO 800 km 98.6° | 151 | 1.11 | 50.6 | 3.17e+03 | 0.141 | 0.000425 | 0.424 | 36.7 |
| MEO/GPS 20200 km 55° | 0 | 2.94 | 2.91 | 9.38e+05 | 0.341 | 0.000991 | 0.0211 | 43.9 |
| GEO 75°W | 0 | 3.02 | 2.97 | 2.69e+05 | 0.345 | 0.001 | 0.00539 | 44.1 |
| interplanetary 1 AU | 0 | 3.04 | 2.99 | 0 | 0.347 | 0.00101 | 0 | 44.1 |

## Albedo neutrons (cm^-2 s^-1): model vs measurements

| measurement | conditions | measured | OGO-6-anchored model (default) | Kole 2015 as published |
|---|---|---|---|---|
| OGO-6 1-10 MeV (Jenkins+1971) - fit anchor | Rc<=0.3 GV, 1969 | 0.28 | 0.279 | 0.311 |
| OGO-6 1-10 MeV (Jenkins+1971) - fit anchor | Rc>=12 GV, 1969 | 0.035 | 0.0349 | 0.0108 |
| Salyut-6 thermal-~5 MeV | mag. equator, 350 km, 1975-80 | 0.06 | 0.0608 | 0.0167 |
| Salyut-6 thermal-~5 MeV | 45 deg | 0.43 | 0.322 | 0.0474 |
| Salyut-6 thermal-~5 MeV | 60 deg | 0.58 | 0.639 | 0.593 |
| Balloon leakage, thermal-20 MeV (PRL 20, 1048, 1968) | 42 deg, solar min | 0.36 | 0.337 | 0.0684 |
| OGO-6 total leakage 10 eV-5 MeV | lambda=0, 1969 | 0.08 | 0.0545 | 0.018 |
| OGO-6 total leakage 10 eV-5 MeV | lambda=70, 1969 | 0.8 | 0.537 | 0.519 |

## Oxygen at ~1 AU, 1975-77 (phi = 516 MV): GCR+ACR model vs HELIOS E6 (cm^-2 s^-1 sr^-1 (MeV/n)^-1)

| bin (MeV/n) | HELIOS | model GCR | model ACR | model total | note |
|---|---|---|---|---|---|
| 9-13 | 3.88e-06 | 1.2e-07 | 3.76e-06 | 3.88e-06 | ACR fit anchor |
| 13-28 | 8.11e-07 | 2.1e-07 | 6.01e-07 | 8.11e-07 | ACR fit anchor |
| 21-48 | 3.15e-07 | 3.24e-07 | 1.01e-07 | 4.25e-07 | independent |
| 52-83 | 4.54e-07 | 5.28e-07 | 6.68e-09 | 5.35e-07 | independent (GCR only) |

ACR solar-cycle factor vs phi: 400 MV: 1, 516 MV: 1, 650 MV: 0.215, 800 MV: 0.0427, 950 MV: 0.00937, 1100 MV: 0.00224

## LEO trapped protons >10 MeV, orbit average (cm^-2 s^-1), AP8MIN native field

| orbit | AP8 raw | x Armstrong & Colborn (2000) | modern-field AP8 (not recommended) |
|---|---|---|---|
| ISS 400 km 51.6 | 15.5 | 15.5 | 74 |
| HST 540 km 28.5 | 48.8 | 48.8 | 153 |
| SSO 800 km 98.6 | 151 | 151 | 248 |

## Solar-flare neutrons, 1982 June 3 (Chupp 1990 emission spectrum, decay in flight)

| quantity | model | reference |
|---|---|---|
| fluence >50 MeV at 1 AU (cm^-2) | 245 | ~270 (Dunphy et al., as reported in Chupp 1998: 1991 Jun 11 limit <27 cm^-2 is ">10x less than 1982 Jun 3") |
| survival of 10 MeV neutrons to 1 AU | 0.021 | "only a few percent" (Muraki group review) |
| emission >50 MeV (sr^-1) | 1.69e+29 | ~2.2e29 (same source) |

## Flare gamma-ray lines and hard X-rays (peak flux at 1 AU)

| GOES class | F35 (ph cm^-2 s^-1 keV^-1) | photon index | 2.223 MeV (ph cm^-2 s^-1) | 0.511 MeV | nuclear de-excitation total |
|---|---|---|---|---|---|
| M1 | 0.493 | 3.29 | 1.23e-06 | 4.01e-08 | 3.11e-06 |
| X1 | 7.89 | 2.30 | 0.00129 | 0.000194 | 0.00326 |
| X5 | 54.9 | 2.30 | 0.166 | 0.0729 | 0.42 |
| X17.2 | 243 | 2.30 | 6.94 | 6.91 | 17.5 |

Check: 2003 Oct 28 (X17.2) total 2.223 MeV fluence measured by INTEGRAL/SPI ~1400 ph cm^-2 (Kiener et al. 2006); the model peak flux x ~10-20 min gives ~4167-8333, i.e. x3-6 high but within the ~x10 scatter of the line-flux vs GOES relation.

## Trapped ACR oxygen at L = 2, ~600 km (cm^-2 s^-1 sr^-1 (MeV/n)^-1)

| phi (MV) | model at 20 MeV/n | SAMPEX/MAST 1992-98 (Leske et al. 1999, 26th ICRC, Fig. 1) |
|---|---|---|
| 450 | 4.5e-05 | 1e-5 to 1e-4 (rising toward the 1996-97 minimum) |
| 550 | 3.02e-05 | 1e-5 to 1e-4 (rising toward the 1996-97 minimum) |
| 700 | 5.58e-06 | 1e-5 to 1e-4 (rising toward the 1996-97 minimum) |

## Jovian electrons at 1 AU (e- m^-2 s^-1 sr^-1 MeV^-1, synodic average)

| E (MeV) | Jovian model | galactic, this package (force field, phi 500) | note |
|---|---|---|---|
| 1 | 350 | 3.09e-06 | normalization (350 at 1 MeV) |
| 3 | 47.2 | 1.82e-05 |  |
| 10 | 3.15 | 0.000158 |  |
| 20 | 0.351 | 0.000564 |  |
| 30 | 0.0626 | 0.00117 |  |

The force-field galactic electron intensity below ~100 MeV is far below the drift-diffusion models (~4 at 1 MeV, Nndanganeni & Potgieter 2018): Jovian electrons dominate 1-25 MeV either way.

## GCR dose behind aluminum (Geant4 response matrices) vs MSL/RAD cruise 2011-12

phi = 577 MV (Usoskin, Dec 2011 - Jul 2012), r = 1.2 AU. RAD (Zeitlin et al. 2013; Guo et al. 2015): Si 0.332 +- 0.023 mGy/day, plastic 0.461 +- 0.092 mGy/day, 1.84 +- 0.33 mSv/day. RAD sat behind a broad shielding distribution, mostly below ~10-20 g/cm^2.

| Al (g/cm^2) | Si (mGy/d) | water (mGy/d) | dose equiv. (mSv/d) | <Q> |
|---|---|---|---|---|
| 0.3 | 0.289 | 0.360 | 2.38 | 6.61 |
| 1 | 0.286 | 0.358 | 2.25 | 6.29 |
| 3 | 0.285 | 0.362 | 2.00 | 5.52 |
| 10 | 0.290 | 0.384 | 1.49 | 3.87 |
| 30 | 0.325 | 0.465 | 1.16 | 2.50 |
| 60 | 0.364 | 0.560 | 1.18 | 2.10 |
| 100 | 0.378 | 0.613 | 1.31 | 2.14 |

Charged particles: point dose (fluence x stopping power). Neutrons and photons: mean dose in a 15 cm water sphere from Geant4 coefficients. Both are included in the water columns. Measured over model is taken at 10 g/cm^2, standing for where RAD sat; the website's deep-space place publishes dose equivalent 5 g/cm^2 deeper than its 10 g/cm^2 wall, at the organs, where no detector sits.

## ISS Columbus (DOSIS passive dosimeters, Berger et al. 2016, SWSC 6, A39) vs model behind 20-30 g/cm^2 Al

| epoch | altitude | measured (uGy/day, 11 locations) | model water 20 / 30 g/cm^2 (uGy/day) | model dose equiv. 20 / 30 (uSv/day) | model <Q> 20 / 30 |
|---|---|---|---|---|---|
| 2010.5 (phi 474) | 350 km | 195-270 | 212 / 202 | 467 / 449 | 2.20 / 2.22 |
| 2012.5 (phi 626) | 400 km | 260-360 | 277 / 233 | 533 / 473 | 1.92 / 2.03 |

The passive dosimeters at one location (Box X) measured <Q> = 3.1 to 3.3 (TLD with track detectors, DOSIS-1 and DOSIS-2, 2009-10; Hofstaetter et al. 2012); the DOSTEL telescopes in May 2016 give 647 uSv over 286 uGy, about 2.3 (Berger et al. 2017). The model <Q> is lower than both. For DOSTEL this is mostly a difference of definition: the telescope reads energy deposits, nuclear reactions in the silicon included, as LET. A Geant4 telescope in the model field, analyzed the same way (validation/dostel_telescope.py), reads <Q> = 3.0 for cosmic rays and 1.14 for trapped protons against a measured 3.13 to 3.20 and 1.20 to 1.22, and 394 uSv/day for cosmic rays against about 385. Trapped protons are anisotropic in LEO; the fold treats them as isotropic.

## ISS Columbus (DOSIS, DOSTEL) vs model inside the ISS interior distribution

The same orbits, folded sector by sector through the as-built shielding distribution of a point inside the station (median 55 g/cm^2, 10 % and 90 % points at 10 and 100 g/cm^2, Koontz et al. 2005; ends at 3 and 200 g/cm^2 assumed), as the website does for the ISS (spacerad.habitat, model/src/targets.js). Measured over model is taken where the dosimeters sit, at the wall (no body depth). The website publishes absorbed dose at the wall and dose equivalent 5 g/cm^2 deeper, at the organs; that column is the model only, since no dosimeter sits there.

| epoch | measured absorbed (uGy/day) | model absorbed (uGy/day) | measured / model | model <Q> | model dose equiv., organs (uSv/day) |
|---|---|---|---|---|---|
| 2010.5 (phi 474, 350 km) | 195-270 | 261 | 0.75-1.03 | 2.06 | 501 |
| 2012.5 (phi 626, 400 km) | 260-360 | 314 | 0.83-1.15 | 1.88 | 523 |

| epoch | measured dose equiv. (uSv/day) | model dose equiv., wall (uSv/day) | measured / model | model <Q> | model dose equiv., organs (uSv/day) |
|---|---|---|---|---|---|
| 2016.41 (phi 524, about 400 km), DOSTEL | 647 | 616 | 1.05 | 1.90 | 549 |

Measured over model: absorbed dose 0.75 to 1.15 over both DOSIS epochs, dose equivalent 1.05 (DOSTEL, May 2016). The spread of the absorbed dose is the spread over the 11 locations in Columbus, which sit at different depths; the interior distribution is one typical point. The DOSTEL value is the highest of the end of May 2016 ("up to").

## ISS Columbus, cosmic rays and trapped protons apart (DOSTEL, Berger et al. 2020, Table 2)

Absorbed dose in silicon, six-month means for January to June of 2015 and of 2019, the part outside the South Atlantic Anomaly (GCR) and the part inside it (SAA) apart, against the model inside the ISS interior distribution: its cosmic rays with the albedo and secondary particles, and its trapped protons from AP8 as it is and with the Armstrong & Colborn (2000) factor of 2. This is the comparison that decided the default: with the factor the trapped dose is 1.6 to 1.7 times the measurement, without it 0.8 to 0.9 times. The engine applied the factor by default until 2026-12-11. Altitudes and the AP8 epoch are our choices.

| period (phi, altitude, AP8) | GCR measured | GCR model | measured / model | SAA measured | SAA model, AP8 | measured / model | SAA model, AP8 x2 | measured / model |
|---|---|---|---|---|---|---|---|---|
| 2015 (phi 684, 402 km, AP8MAX) | 102 | 111 | 0.92 | 66 | 57 | 1.16 | 113 | 0.58 |
| 2019 (phi 421, 410 km, AP8MIN) | 123 | 130 | 0.95 | 138 | 112 | 1.23 | 224 | 0.62 |

The same with the shielding of the place where the telescopes sit (NASA ray trace of the Columbus CAD model, read off the cumulative curve in Rios 2017, Fig. 23b; median 36 g/cm^2, a fifth of the solid angle below 10 g/cm^2), in place of the generic interior. The cosmic-ray part is then within 2 %, and the trapped part 11 to 15 % high where the generic interior left it low: the sign of the trapped residual depends on the shielding, its size does not reach the factor of 2.

| period | GCR measured | GCR model | measured / model | SAA measured | SAA model, AP8 | measured / model | SAA model, AP8 x2 | measured / model |
|---|---|---|---|---|---|---|---|---|
| 2015 | 102 | 104 | 0.98 | 66 | 78 | 0.85 | 156 | 0.42 |
| 2019 | 123 | 122 | 1.01 | 138 | 155 | 0.89 | 311 | 0.44 |

## Space Shuttle at 28.5 deg and about 600 km (TLD at dosimeter location 1, Wilson et al. 2002, Table 5)

Two flights to the Hubble telescope, where trapped protons give nearly all the dose. Total absorbed dose from the thermoluminescence dosimeters at location 1 of the crew compartment, against the model (water, cosmic rays with albedo and secondaries plus AP8 protons) folded through the shielding distribution of that location (Kim & Cucinotta 2006, slide 11, read off the plot; it has no point below 5 g/cm^2, and the start at 1.5 g/cm^2 is our assumption). The altitude of STS-82, 600 km, and the AP8 epochs are our choices. An earlier version of the same distribution (Atwell & Beever 1987, in Benton & Parnell) is thicker and gives about 1.4 and 0.7 where this one gives 1.1 and 0.6. The third row is a warning against reading the first two as 10 % accuracy: on STS-31 the report also gives 1660 uGy/day beside the neutron measurement made at location 2, the least shielded (half its solid angle below 4 g/cm^2; Badavi 2007, Fig. 11a), where the model gives twice that. The measured dose is lower at the thinner location, which an isotropic flux cannot do: trapped protons at this altitude are strongly directional and the Shuttle held its attitude. Over the two locations AP8 as it is spans 0.5 to 1.1 of the measurement, and the factor of 2 is worse at both. Inside the Shuttle between 1 and 15 MeV the model has 1.9 neutrons/cm^2/s on STS-31 (Bonner spheres: 2.9, reanalyzed 3.9) and 0.7 on STS-36 at 62 deg and 246 km (0.4, reanalyzed 0.6), sector by sector at location 2; a neutron does not keep the direction of the proton that made it, so the sector fold is a poor picture of them.

| flight (phi, altitude, AP8) | measured (uGy/day) | model GCR | model trapped | model total | measured / model | model total, AP8 x2 | measured / model |
|---|---|---|---|---|---|---|---|
| STS-31, April 1990, location 1 (phi 1103, 617 km, AP8MAX) | 2141 | 80 | 1866 | 1946 | 1.10 | 3811 | 0.56 |
| STS-82, February 1997, location 1 (phi 497, 600 km, AP8MIN) | 2978 | 92 | 2752 | 2844 | 1.05 | 5596 | 0.53 |
| STS-31, April 1990, location 2 (phi 1103, 617 km, AP8MAX) | 1660 | 68 | 3268 | 3336 | 0.50 | 6604 | 0.25 |

## A second low orbit: Shuttle STS-40, 39 deg, 278 x 296 km, June 1991 (Badhwar et al. 1992)

A tissue-equivalent proportional counter inside Spacelab measured 53.4 uGy/day from cosmic rays (<Q> 2.74) and 42.1 uGy/day from trapped protons (<Q> 1.83). The shielding of its location is not in the abstract we have, so the model is given behind 10 and 20 g/cm^2 of aluminum; phi = 1228 MV, AP8MAX. The cosmic-ray dose brackets the measurement. The trapped dose falls so steeply with depth that this flight cannot say whether AP8 wants the Armstrong & Colborn factor here: the authors' own calculation with AP8MAX gave 24.3 uGy/day, 0.58 of the measurement, the opposite of the ISS result above. The model's trapped <Q> is well below the counter's, which measures lineal energy, not LET.

| | measured | model, 10 g/cm^2 | model, 20 g/cm^2 |
|---|---|---|---|
| GCR, albedo and secondaries: uGy/day, <Q> | 53.4, 2.74 | 62, 2.99 | 72, 2.47 |
| trapped, AP8MAX: uGy/day, <Q> | 42.1, 1.83 | 55, 1.24 | 19, 1.30 |
| trapped, AP8MAX x2: uGy/day, <Q> | 42.1, 1.83 | 109, 1.24 | 39, 1.30 |

## Proton dose in Si behind Al, Aug 1972 SEP event fluence (Gy): Geant4 fold vs straight-ahead CSDA vs SHIELDOSE-2

| Al (g/cm^2) | Geant4 fold, void average (all secondaries) | straight-ahead CSDA, normal path (= center of a sphere, no nuclear losses) | SHIELDOSE-2 solid sphere (IRBEM) |
|---|---|---|---|
| 0.3 | 48 | 80.6 | 29.4 |
| 1 | 20.1 | 27.6 | 15.3 |
| 3 | 5.68 | 7 | 4.7 |
| 10 | 0.508 | 0.789 | 0.634 |
| 30 | 0.0325 | 0.0348 | 0.0118 |
| 60 | 0.00207 | 0.000786 | 0.000428 |
| 100 | 0.000305 | 1.08e-05 | 5.18e-06 |

The fold gives the average over the inside of the shell. There, oblique paths through the wall reduce the dose to ~0.6-0.8 of the center value for these steep spectra, so it should sit below the straight-ahead column, and it does. SHIELDOSE-2 through IRBEM comes out below both at thin depths. We have not resolved this; it looks like a normalization convention.

(SEP in fluence mode, so "Gy/s" columns are event totals in Gy.)

## Lunar surface: Chang'e 4 LND, January and February 2019

Charged particles behind 1 g/cm2 of aluminum, phi = 436 MV. Silicon dose is the water dose over 1.30, the factor LND uses. The proton ratio compares the intensity within 30 degrees of straight up with the sky.

| | LND | model | model/LND |
|---|---|---|---|
| absorbed dose, uGy/h in Si | 10.2 +- 1.1 | 9.1 | 0.89 |
| dose equivalent, uSv/h | 57.1 +- 10.6 | 64.5 | 1.13 |
| mean quality factor | 4.3 +- 0.7 | 5.46 | 1.27 |
| upward/downward protons, 64.7 to 76.7 MeV | 0.64 +- 0.07 | 0.768 | 1.20 |

The ground supplies 17 % of the charged dose; half of the free-space dose is 7.55 uGy/h in Si.


## Dose under lunar soil at solar minimum, mSv/yr

The model gives the dose equivalent under the soil and 5 g/cm2 of body. Dobynde & Guo give effective dose in a buried shelter, Matthiae & Berger a whole-body dose equivalent under a half-sphere: three quantities, so the spread is not an error bar.

| soil, g/cm2 | model | from neutrons | Dobynde & Guo (2024) | Matthiae & Berger (2024) |
|---|---|---|---|---|
| 0 (suit) | 444 | 8 % | - | 310 |
| 90 | 220 | 35 % | - | 240 |
| 98 | 225 | 33 % | 401 | - |
| 180 | 140 | 40 % | - | 200 |
| 194 | 128 | 41 % | 285 | - |
| 283 | 72 | 46 % | 184 | - |
| 372 | 41 | 49 % | 112 | - |
| 461 | 24 | 48 % | 67 | - |

## Provenance

Generated by `engine/validation/run_validation.py` with spacerad 0.1.0, numpy 2.5.5, scipy 1.18.1, SpacePy 0.7.0. Do not edit this file by hand: change the script or the engine and regenerate.
