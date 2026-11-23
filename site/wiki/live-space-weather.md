---
title: Live space weather
nav: Live space weather
summary: The measured conditions the 3D explorer shows, the dose the model gives for them at three places, where both come from and how far to trust them.
status: draft
updated: 2026-11-22
---

## What the explorer shows

The [3D explorer](../) opens live: the clock at the present, running in real time. Under the
clock a strip shows the conditions measured now; clicking it opens the details.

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
applied. Setting a time, changing the clock speed or pausing leaves live, and the sliders return
to their defaults. Moving a slider by hand overrides the measurement until the page is reloaded.

The dose the model gives for the present is computed on the server, not in the page: see
[dose now](#dose-now). The explorer's own dose panel still shows the scenario selected in it.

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
given per day: absorbed dose in water (mGy/day) and dose equivalent to organs (mSv/day); it
changes over days, as φ and Kp do. **During a solar particle event** its protons are given apart:
the present rate per hour (µSv/h and µGy/h), from the spectrum measured now, and the dose since
the event began, added up run by run. A rate is never multiplied out to a day, because an event's
intensity changes by orders of magnitude within hours.

For the inputs of late November 2026 (φ 908 MV, Kp 2, no event) the model gives the ISS crew
0.39 mGy/day and 0.54 mSv/day, deep space 0.25 mGy/day and 0.79 mSv/day, and geostationary orbit
1.2 mGy/day and 1.4 mSv/day. Dosimeters inside the station's Columbus module measured 0.26 to
0.36 mGy/day in 2012, about 0.86 to 1.2 mSv/day once multiplied by their measured mean quality
factor of 3.3 [@berger_2016].

**How far to trust it.** Every comparison with a measurement puts the model's dose equivalent
low, so each number comes with a likely range: 1 to 3 times the model value for dose equivalent
and 0.5 to 1.2 times for absorbed dose, rounded outward. The ranges come from the comparisons in
the [validation results](validation.md): the DOSIS dosimeters through the station's shielding
distribution [@berger_2016] and the MSL/RAD instrument in cruise to Mars [@zeitlin_2013]. No
measurement checks the solar-particle dose from a live spectrum; its range is wider, spanning
the spectra the measured points allow (the fit, the points joined, and an upper limit above
500 MeV taken as a point) before the same factors.

**Limits.**

- GOES measures from geostationary orbit, looking in two directions. Early in an event the flux
  is not the same in every direction, and four pi times the measured intensity is an
  approximation of the flux from all directions.
- The fit describes protons. Heavier ions keep the mean abundances of gradual events
  [@reames_2014], which underestimate iron in impulsive, iron-rich events.
- In severe geomagnetic storms (Kp 7 and above) the measured cutoffs fall further than the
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
The job also appends every new value to a dated archive, the record from which past conditions
will be replayed. Upstream revisions of values already recorded are not applied. An offline copy
of the explorer has no live data and shows no strip.

The job also writes the dose now, `latest/derived.json` with every input, place, range and flag,
and a compact copy in the summary that the page reads first. A history row is added each time an
input changes, and at least hourly, under `/live/derived/`.

The job keeps an index of what the archive holds, day by day and feed by feed, with hourly and
daily summaries (minimum, maximum, mean and last value) for long charts and fast replay. It also
lists the storms in our record. A storm is a run of NOAA's own published levels: a solar radiation
storm from S1, a geomagnetic storm from G1 and a radio blackout from R3 (an X1 flare), each scale
on its own. R1 and R2 blackouts (M1 and M5 flares) are frequent near solar maximum and are shown
in the X-ray chart instead.

These are real-time products, not the science-quality records that NOAA's National Centers for
Environmental Information publish later. They contain occasional gaps and spikes that the
definitive data correct.

## Sources

{{sources: live}}
