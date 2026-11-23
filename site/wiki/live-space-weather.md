---
title: Live space weather
nav: Live space weather
summary: The measured conditions the 3D explorer shows, the dose the model gives for them at three places, the famous storms the archive holds from before our record, where all of it comes from and how far to trust it.
status: draft
updated: 2026-11-22
---

## What the explorer shows

The [3D explorer](../) opens live: the clock at the present, running in real time. The card at
the top left (the header on a phone) shows the space weather now: NOAA's storm level as a
sentence, or "Quiet", with the measured value that sets it; the R, S and G scales; protons,
X-rays, Kp, the solar wind and Bz, each with its last 24 hours; and the model's dose for the ISS
crew and for deep space. Clicking the card opens the details: NOAA's forecast, charts of the last
24 hours, what the model uses, and SWPC's messages. `N` opens and closes them.

| Quantity                                  | Instrument and place                   | Cadence      | Shown as stale after |
| ----------------------------------------- | -------------------------------------- | ------------ | -------------------- |
| NOAA scales R, S, G and 3-day forecast    | SWPC product [@swpc_scales]            | minutes      | 3 h                  |
| Solar X-ray flux, 0.1 to 0.8 nm, as class | GOES, geostationary [@swpc_data]       | 1 min        | 30 min               |
| Integral proton flux ≥10 and ≥100 MeV     | GOES, geostationary [@swpc_data]       | 5 min        | 30 min               |
| Planetary K index                         | ground magnetometers [@swpc_data]      | 3 h interval | 7 h                  |
| Solar-wind speed, density, pressure       | L1 monitor active at SWPC [@swpc_rtsw] | 1 min        | 30 min               |
| Interplanetary field B and Bz (GSM)       | L1 monitor active at SWPC [@swpc_rtsw] | 1 min        | 30 min               |
| Alerts, watches and warnings, last 48 h   | SWPC forecasters [@swpc_alerts]        | as issued    | never                |

Proton flux is in pfu, particles cm⁻² s⁻¹ sr⁻¹. A value older than its limit is dimmed and its
age is given; it is never presented as current.

The headline is measured. NOAA's published scale levels rule; while that product is late, a level
is computed from the channel it is defined on (protons for S, X-rays for R, Kp for G
[@swpc_scales]). When levels on two scales are equal the headline names S first, then G, then R.

Three more series are recorded already, though not shown yet, because NOAA keeps them for a week
at most (the 1-minute Kp for 6 hours) and a day not recorded is lost [@swpc_data]: the GOES
proton flux in 13 energy channels from 1 to 404 MeV (the spectrum, not only its integrals), the
GOES ≥2 MeV electron flux at geostationary orbit, and NOAA's 1-minute estimate of Kp for the
3-hour interval not yet published. The estimate already sets the Kp of [dose now](#dose-now)
until the interval's value is published; the other two are there for checking the fitted
spectrum against its 13 channels and for the outer electron belt.

## What the model takes from it

While the explorer is live, the magnetopause follows the measured solar wind: dynamic pressure
m_p n v² and IMF Bz replace the slider values [@shue_1997] (see
[geomagnetic shielding](geomagnetic-shielding.md)). The values are those measured at L1, about
1.5 million km upstream; the wind reaches Earth 40 to 80 minutes later, and no propagation is
applied. At a time this site recorded, it follows the wind and field recorded then, and its label
says "recorded"; with no record at that time, and in the future, it takes the defaults. Moving a
slider by hand overrides the measurement until the page is reloaded.

The dose on the card is the model's, labeled so, computed on the server from the measured
conditions with the same code the page runs, never in the browser (see [dose now](#dose-now)): dose equivalent to the organs
in mSv per day, for the ISS crew inside the station and for deep space near Earth behind
10 g/cm² of aluminum. The details list each input the model uses, marked measured, published,
assumed or not modeled yet, with its source. Until the server's dose is available the card says
"Dose model unavailable". During a solar radiation storm the card adds the storm's own dose rate
where the model has the event's measured spectrum, and says "Does not include this storm's
protons yet." where it does not.

"Adjust inputs" in the details sets φ, the belt model, the solar-wind pressure and Bz for the
3D view and Dose and spectra; each says who set it, with a way back to the default or
the measurement. The card's dose does not move with them.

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

The clock can be set to any past moment, and where this site recorded the feeds the card shows
them as they were: the bar under the view says "Recorded", the card's title gives the time, and
each condition is the value recorded at or just before it. Where a feed has no record at that
time (an outage, or before the day this site started recording it) the card says so, and never
shows an older value as if it were current. Each feed's record starts on its own day: the GOES
channels, Kp and the solar wind were not all recorded from the same date. Before the record and
in the future the bar says "Modeled" and the card "No measurements for this time".

The date in the bar opens the time panel. Its four tracks show the protons, the X-rays, Kp and
the solar wind over a day, a week, a month or the whole record, hatched where there is none, with
a marker at each storm (S1, G2 or R3 and above: the record keeps every level). Dragging along the
tracks sets the clock to that moment; the right end is live. Each storm in the list below them has
a Replay, which starts the clock an hour before it at five minutes a second. Any date, at the
foot of the panel, takes a time in UTC, typed as 2003-10-29 06:00 (24-hour).

A replay shows measured values and the magnetopause they set. The 3D view does not draw measured
solar protons: its solar-storm particles are the model's reference events, started from the
simulated storms. While a recorded radiation storm is under way the card says so. The server's
dose on the card is for the present only, so it is not shown for past times.

## Dose now

Every five minutes, after recording the measurements, the job runs this site's model for the
inputs above at three places, with the same code the explorer runs in the page (its spectra,
its aluminum shells and its dose to organs 5 g/cm² deep):

| Place                          | Behind                                                                                    |
| ------------------------------ | ----------------------------------------------------------------------------------------- |
| ISS crew, inside the station   | The station's shielding distribution at a point inside it, median 55 g/cm² [@koontz_2005] |
| Deep space near Earth, at 1 AU | 10 g/cm² of aluminum                                                                      |
| Geostationary orbit            | 10 g/cm² of aluminum                                                                      |

The first two travel in the summary the page reads first; geostationary orbit is in the full
result only.

Each place has two parts. The **steady environment**, everything but a solar particle event, is
given per day: absorbed dose in water at the wall, where a dosimeter would sit (mGy/day), and
dose equivalent to organs 5 g/cm² deeper (mSv/day); it changes over days, as φ and Kp do. The two
are taken at different depths, so dividing one by the other does not give a quality factor. **During a solar particle event** its protons are given apart:
the present rate per hour (µSv/h and µGy/h), from the spectrum measured now, and the dose since
the event began, added up run by run. A rate is never multiplied out to a day, because an event's
intensity changes by orders of magnitude within hours.

For the inputs of late November 2026 (φ 908 MV, Kp 2, no event) the model gives the ISS crew
0.39 mGy/day and 0.54 mSv/day, deep space 0.25 mGy/day and 0.79 mSv/day, and geostationary orbit
1.2 mGy/day and 1.4 mSv/day. Inside the station's Columbus module, at the wall, passive
dosimeters measured 0.26 to 0.36 mGy/day in 2012 [@berger_2016], and the DOSTEL telescopes up to
0.647 mSv/day dose equivalent at the end of May 2016 [@berger_2017].

**How far to trust it.** Each number comes with a likely range: 0.7 to 2 times the model value
for dose equivalent and 0.5 to 1.2 times for absorbed dose, rounded outward. The ranges come
from the comparisons in the [validation results](validation.md), each made where the detector
sat: the DOSIS and DOSTEL measurements through the station's shielding distribution
[@berger_2016] [@berger_2017] and the MSL/RAD instrument in cruise to Mars [@zeitlin_2013]. For
dose equivalent they point both ways (measured over model 0.79 on the ISS, about 1.3 in cruise),
and passive dosimeters measured a mean quality factor of 3.1 to 3.3 at one Columbus location
[@hofstatter_2012] against the model's 1.7 to 1.9, so the range is wide on both sides and no
direction is claimed. The same factors are applied to the organ value 5 g/cm² deeper, on the
model's own account of what that tissue stops. No
measurement checks the solar-particle dose from a live spectrum; its range is wider, spanning
the spectra the measured points allow (the fit, the points joined, and an upper limit above
500 MeV taken as a point) before the same factors.

**Limits.**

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

The browser does not contact NOAA. A job on the server that hosts this site fetches each source
every five minutes, checks and converts it to one documented format, and writes it under
`/live/` on this site; the page reads the summary from there once a minute while it is visible.
The job also appends every new value to a dated archive, the record past conditions are replayed
from, with hourly and daily summaries of it for long spans and fast clocks. Upstream revisions of values already recorded are not applied. An offline copy
of the explorer has no live data, and its card says so.

The job also writes the dose now, `latest/derived.json` with every input, place, range and flag,
and a compact copy in the summary that the page reads first. A history row is added each time an
input changes, and at least hourly, under `/live/derived/`. The job then runs the same model over
the past, a little each run: the imported storms, any hours it missed, and all of it again when
the model changes, so the history is always of the model the site runs today, and each day says
which revision of the model wrote it.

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

The archive also holds famous storms from before our record began. The same job imports them, a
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

Some values are ours, not the archive's, and are labeled as such where they are stored:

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

Once a storm is imported, the job computes its dose now as if it had been running then: every
five minutes while the protons were above NOAA's event threshold, about hourly otherwise, with
the spectrum fitted to that moment's GOES channels, φ of that month, and GFZ's definitive Kp
[@gfz_kp]. The dose since each event began is counted from the first five minutes the event
was seen; a stretch of more than 15 minutes without a spectrum to fit is left out of it and
flagged. Summed up to the flare that began the next ground level enhancement, the spectra fitted
in October 1989 and October 2003 come within 0.78 to 1.23 times the published event fits the
model's presets use, which is a check of the live fit itself; summed over NOAA's whole event,
which runs on through the later enhancements, they are 1.5 to 1.8 times the fit for October 1989
and 0.92 to 1.46 times for October 2003 (see the [validation results](validation.md)).

{{storm-library}}

## Sources

{{sources: live}}

### Storm library

{{sources: library}}
