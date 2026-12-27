---
title: Live space weather
nav: Live space weather
summary: Measurement cadence, historical storm reconstruction and the conversion of GOES proton observations into estimated dose rates.
status: draft
updated: 2026-12-13
---

## What the explorer shows

The [3D explorer](../) displays measurements from several instruments alongside
calculated quantities. GOES satellites measure proton intensity and solar X-rays.
Ground magnetometers supply the observations for Kp, an index of geomagnetic activity.
We use these and other inputs to estimate [dose rates](#dose-now). No instrument on
the ISS supplies the dose shown on the card.

The Now card summarizes the NOAA scales for radio blackouts (R), solar radiation
storms (S) and geomagnetic storms (G). Open the card or press `N` for the 24-hour
charts, forecasts, model inputs and messages from NOAA's Space Weather Prediction
Center (SWPC). The sampling interval and maximum age differ by product.

| Quantity                                  | Instrument and place                   | Cadence      | Shown as stale after |
| ----------------------------------------- | -------------------------------------- | ------------ | -------------------- |
| NOAA scales R, S, G and 3-day forecast    | SWPC product [@swpc_scales]            | minutes      | 3 h                  |
| Solar X-ray flux, 0.1 to 0.8 nm, as class | GOES, geostationary [@swpc_data]       | 1 min        | 30 min               |
| Integral proton flux ≥10 and ≥100 MeV     | GOES, geostationary [@swpc_data]       | 5 min        | 30 min               |
| Planetary K index                         | ground magnetometers [@swpc_data]      | 3 h interval | 7 h                  |
| Solar-wind speed, density, pressure       | L1 monitor active at SWPC [@swpc_rtsw] | 1 min        | 30 min               |
| Interplanetary field B and Bz (GSM)       | L1 monitor active at SWPC [@swpc_rtsw] | 1 min        | 30 min               |
| Alerts, watches and warnings, last 48 h   | SWPC forecasters [@swpc_alerts]        | as issued    | never                |

One proton flux unit (pfu) is one particle cm⁻² s⁻¹ sr⁻¹ above the specified energy
threshold. The last factor is per unit solid angle. To compare with [omnidirectional
flux](reading-the-numbers.md#flux), we must make an assumption about the directions
of arrival. We show the age of stale readings and dim them.

For the headline we use NOAA's published levels when current. If the product is late,
we apply the scale thresholds to the corresponding proton, X-ray or Kp observations
[@swpc_scales]. For tied severity levels the display gives priority to S, then G, then R.

We also retain the 13 differential GOES proton channels from 1 to 404 MeV, the ≥2 MeV
electron flux at geostationary orbit and the preliminary one-minute Kp estimate
[@swpc_data]. The Kp estimate can fill the interval before the three-hour result
appears. Observations of electrons at geostationary orbit do not update the trapped
electron model.

## What the model takes from it

We use the solar-wind dynamic pressure (proton mass × density × speed squared) and
the north–south magnetic field component Bz to calculate the [magnetopause](geomagnetic-shielding.md)
[@shue_1997]. The upstream monitor at L1 lies about 1.5 million km from Earth. At
400 km/s the wind needs about 63 minutes to cover that distance. The live display
uses the observation time without a propagation delay. Imported OMNI measurements
already include a shift to the bow shock.

The Now card reports the server calculation. **Adjust inputs** changes the local 3D
view, Probe and Dose & spectra. The card retains its original values, providing a
reference for a controlled comparison. For example, changing wind pressure moves
the magnetopause while leaving the card's estimated dose unchanged.

| Input                   | Taken from                                                               | Measured                         |
| ----------------------- | ------------------------------------------------------------------------ | -------------------------------- |
| Modulation φ            | The newest published month [@usoskin_2017]                               | No: published, held with its age |
| Kp, for the cutoffs     | SWPC's 3-hour Kp, or the last hour's median of its 1-minute estimate     | Yes, preliminary                 |
| Solar particle spectrum | The GOES channels from ≥5 to ≥500 MeV, fitted while a proton event is on | Yes, during an event             |
| Trapped-belt epoch      | AP8 and AE8 at solar minimum                                             | No: assumed                      |
| Solar wind at L1        | The L1 monitor SWPC marks active                                         | Yes; changes no dose             |

SWPC's Kp is preliminary; GFZ Potsdam publishes the definitive index later [@matzka_2021]. In low
orbit the solar-minimum map holds more trapped protons than the solar-maximum one, so the assumed
epoch errs high for the ISS.

## Replays

The time panel shows proton intensity, X-rays, Kp and solar wind. Hatching marks
gaps. The **Recorded** label means at least one feed has a sufficiently recent
observation at the selected UTC time. Each feed has its own coverage. With no usable
measurements, or for a future date, the label changes to **Modeled**.

### The October 2003 event

[Open 29 October 2003 at 06:15 UTC](../?v=2&t=20031029T0615Z&p=1). At that time the
imported GOES record gives 29,500 pfu above 10 MeV [@swpc_sep_list]. Compare that
five-minute measurement with the [event fluence comparison](validation.md#live-solar-particle-spectra).
The latter sums a sequence of spectra and depends on the start and end times.

To inspect the rise, open the date in the timeline, select the storm and choose
**Replay**. The clock starts one hour before onset and advances five simulated
minutes per second. Selecting a time on a chart moves the clock directly.
Times entered manually use UTC, for example `2003-10-29 06:00`.

We display historical dose estimates where the derived archive contains a valid
entry. An entry applies until the next calculation, for at most 75 minutes.
A recorded proton observation can therefore be available while the dose estimate
is missing. The moving particles in a [simulated solar storm](../?watch=storm)
illustrate a reference event. They are independent of the measured time series.

## Dose now

Every five minutes the processing job evaluates the [dose model](dose.md#method)
at three reference locations using the inputs above. The calculation includes
transport through aluminum and an additional 5 g/cm² of tissue for organ dose equivalent.

| Place                          | Behind                                                                                    |
| ------------------------------ | ----------------------------------------------------------------------------------------- |
| ISS crew, inside the station   | The station's shielding distribution at a point inside it, median 55 g/cm² [@koontz_2005] |
| Deep space near Earth, at 1 AU | 10 g/cm² of aluminum                                                                      |
| Geostationary orbit            | 10 g/cm² of aluminum                                                                      |

The first two locations appear in the initial summary. The full result also includes
geostationary orbit.

| Contribution         | Reported quantity                                                                         | Time convention                     |
| -------------------- | ----------------------------------------------------------------------------------------- | ----------------------------------- |
| Steady field         | Absorbed dose in water at the wall (mGy/day) and dose equivalent 5 g/cm² deeper (mSv/day) | Daily rates at current conditions   |
| Solar particle event | Current absorbed dose rate (µGy/h) and dose equivalent rate (µSv/h)                       | Recomputed as the spectrum changes  |
| Event accumulation   | Dose since the first observation of the event                                             | Integrated over available intervals |

Dividing the two steady rates would mix different depths and would give an invalid
quality factor. Multiplying the current storm rate by 24 hours can also mislead because
the proton intensity can change by orders of magnitude within hours.

### Reproducible example

We evaluated `doseNow` in `services/ingest/physics.mjs` for 22 November 2026 at
21:00 UTC with φ = 908 MV, Kp = 2, solar-minimum belt maps and no particle event.
These are fixed test inputs. The rows compare shielding and location at the same
time. The extra digits identify the calculation.

| Location            | Absorbed dose at the wall (mGy/day) | Dose equivalent at body depth (mSv/day) |
| ------------------- | ----------------------------------- | --------------------------------------- |
| ISS interior        | 0.288                               | 0.463                                   |
| Deep space at 1 AU  | 0.246                               | 0.855                                   |
| Geostationary orbit | 1.16                                | 1.46                                    |

For context, passive dosimeters inside the Columbus module measured 0.26 to
0.36 mGy/day in 2012 [@berger_2016]. DOSTEL reported up to 0.647 mSv/day at the end
of May 2016 [@berger_2017]. The dates and measurement depths differ from the example.
The [validation method](validation.md#mean-quality-factor-on-the-space-station) accounts
for detector response.

### Uncertainty

For steady dose equivalent we report 0.7 to 2 times the model result. For absorbed dose
the range is 0.7 to 1.2 times the result. We round the bounds outward. These are
empirical ranges based on [detector comparisons](validation.md), including DOSIS and
DOSTEL [@berger_2016] [@berger_2017] and MSL/RAD in cruise [@zeitlin_2013].

Measured dose equivalent divided by the model estimate was approximately 1.05 in the
ISS comparison and 1.2 in cruise. The mean quality factor inferred from passive
dosimeters at one Columbus location was 3.1 to 3.3 [@hofstatter_2012], compared with
1.9 to 2.0 in the model. We use the same uncertainty factors for the modeled organ
value even though the measurements refer to detector locations.

We lack a direct dose measurement for a live solar-particle spectrum. To test sensitivity
to the spectrum we repeat the calculation with the fitted curve, with the measured
points joined and with the upper limit above 500 MeV treated as a measurement. We
apply the same uncertainty factors to the range spanned by these calculations.

### Limitations

- GOES measures from geostationary orbit, looking in two directions. Early in an event the flux
  is not the same in every direction, and four pi times the measured intensity is an
  approximation of the flux from all directions.
- The fit describes protons. Heavier ions keep the mean abundances of gradual events
  [@reames_2014], which underestimate iron in impulsive, iron-rich events.
- In strong geomagnetic storms (G3, Kp 7- and above) the measured cutoffs fall further than the
  model's linear Kp shift [@kress_2010], so the solar-particle dose in low and geostationary orbit
  is likely low. The result says so when it happens.
- φ is a monthly value that may be months old. Near solar maximum it changes by tens of MV from
  one month to the next.
- The dose since an event began counts from the first run that saw the event. If the job started
  or missed runs during it, the missing part is left out and flagged, never estimated.
- Trapped belt protons and electrons come from static maps; no measurement moves them yet.

Each result lists the flags that apply to it, in words, and every input with its value, whether
it was measured or assumed, and what it rests on.

{{model: dose_now}}

### Inputs

**φ for the present.**

{{model: live_phi}}

**Kp for the present.**

{{model: live_kp}}

**Solar particle spectrum from GOES.**

{{model: live_sep_fit}}

## How the data reach the page

A server job retrieves the NOAA products every five minutes, checks their format and
writes normalized records under `/live/`. While visible, the page requests a summary
once a minute. A faster display refresh does not increase an instrument's sampling
rate. The self-contained offline copy has no live feeds.

We append each observation to a dated archive and retain its original value when the
source later issues a revision. We store calculated products separately. The full
result is in `/live/latest/derived.json`. Under `/live/derived/` we record changes in
the inputs and at least one calculation per hour. A background pass processes imported
storms, fills missed calculation intervals and recomputes earlier results after model
changes. The recorded model revision identifies the calculation used for each day.

The job keeps an index of what the archive holds, day by day and feed by feed, with hourly and
daily summaries (minimum, maximum, mean and last value) for long charts and fast replay. It also
lists the storms in our record. A storm is a run of NOAA's own published levels: a solar radiation
storm from S1, a geomagnetic storm from G1 and a radio blackout from R3 (an X1 flare), each scale
on its own. R1 and R2 blackouts (M1 and M5 flares) are frequent near solar maximum and are shown
in the X-ray chart instead.

These are real-time products, not the science-quality records that NOAA's National Centers for
Environmental Information publish later. They contain occasional gaps and spikes that the
definitive data correct.

## The storm library

We extend the observation record with selected historical events. The same job imports them, a
little each run, from the public archives that keep the measurements: NOAA's National Centers for
Environmental Information for GOES [@ncei_goes_sem] [@ncei_goesr_l2], GFZ Potsdam for the
definitive Kp [@gfz_kp] and NASA's OMNI for the solar wind [@omni_hro]. An imported day has the
same rows and units as a day we recorded, and is marked as imported together with the satellite,
product, upstream file and checksum it came from. A day we recorded is never replaced, and an
imported day is written once.

The satellite for each storm is the one NOAA used as primary at the time. Where NOAA's event list
covers a storm, its listed proton peaks are reproduced by what was imported: 29,500 pfu above 10
MeV at 06:15 UTC on 29 October 2003, and 844 and 1,490 pfu on 8 and 11 September 2017, to the five
minutes [@swpc_sep_list]. For October 1989 the list gives a rounded 40,000 pfu; GOES-7 recorded
42,200 in the same five minutes.

### Reconstruction of historical channels

We label the following derived quantities in the archive.

- **Protons above 500 MeV before GOES-16.** NOAA published no such integral then; it is summed
  from the HEPAD channels above 500 MeV. At quiet times it reads about 0.09 pfu, where GOES-16 and
  later read about 0.2, so compare storms, not baselines, across that change.
- **Proton integrals from GOES-16.** NCEI archives the 13 differential channels and the integral
  above 500 MeV only, so the integrals from 1 to 100 MeV are integrated from the channels. Applied
  to the channels SWPC publishes today, the same method gives 1.4 to 2.1 times SWPC's own
  integrals at quiet times (median over six days we recorded, 2 at ≥10 MeV); how they compare
  during an event is not yet measured.
- **X-rays from GOES-8 to GOES-15.** NOAA's operational values were scaled by 0.7 (0.1 to 0.8 nm)
  and 0.85 (0.05 to 0.4 nm) to match GOES-7; the scaling is removed, as NOAA now prescribes
  [@ncei_xrs_readme_2025]. A flare reads 1.43 times its class as reported then: the X17.2 of 28
  October 2003 reads X24.6 on today's scale. The list below keeps the class as reported.
- **Solar wind.** OMNI shifts its values to the nose of the bow shock [@king_papitashvili_2005], so
  a replay applies no further lead from L1. OMNI has gaps where no monitor upstream had data,
  long ones in October 1989 and around the arrival of the Halloween storms of 2003.
- **Storms in the imported days.** NOAA's S and R levels follow from the measurements with the
  thresholds the pages use [@swpc_scales]. An S storm begins with three consecutive five-minute
  values at or above 10 pfu, NOAA's own event definition [@swpc_sep_list]. NOAA ends an event at
  its last value at or above 10 pfu, and so does the dose model's event (its dose stops counting at
  the first value below). The storm list waits for three values below before it closes the storm
  and dates its end at the first of them: our choice, so a flux wavering around 10 pfu as it decays
  is one storm, not dozens. G levels are not derived from imported Kp yet (see the storm episodes in the developer
  notes).

### Historical dose calculation

For an imported storm we fit the GOES proton spectrum at five-minute intervals while
the proton flux exceeds the event threshold. Outside the event we evaluate the steady
environment approximately hourly. We use φ for the corresponding month and definitive
Kp from GFZ [@gfz_kp]. A gap longer than 15 minutes without a usable spectrum interrupts
the event integral. We flag the missing interval and omit it from the accumulated dose.

The [comparison with published fluences](validation.md#live-solar-particle-spectra)
shows the sensitivity to the end time chosen for each event.

{{storm-library}}

## Sources

{{sources: live}}

### Storm library

Each storm has [its own page](../storms/) with hourly charts, a timeline and daily peaks.

{{sources: library}}
