---
title: Live space weather
nav: Live space weather
summary: The measured conditions the 3D explorer shows and uses when its clock is at the present, where they come from and how old they may be.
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
3-hour interval not yet published. They are there for a measured solar-particle spectrum in the
model, the outer electron belt and a Kp that does not wait three hours.

## What the model takes from it

While the explorer is live, the magnetopause follows the measured solar wind: dynamic pressure
m_p n v² and IMF Bz replace the slider values [@shue_1997] (see
[geomagnetic shielding](geomagnetic-shielding.md)). The values are those measured at L1, about
1.5 million km upstream; the wind reaches Earth 40 to 80 minutes later, and no propagation is
applied. At a time this site recorded, it follows the wind and field recorded then, and its label
says "recorded"; with no record at that time, and in the future, it takes the defaults. Moving a
slider by hand overrides the measurement until the page is reloaded.

The dose on the card is the model's, labeled so, computed on the server from the measured
conditions with the same code the page runs, never in the browser: dose equivalent to the organs
in mSv per day, for the ISS crew inside the station and for deep space near Earth behind
10 g/cm² of aluminum. The details list each input the model uses, marked measured, published,
assumed or not modeled yet, with its source. Until the server's dose is available the card says
"Dose model unavailable". During a solar radiation storm the card adds the storm's own dose rate
where the model has the event's measured spectrum, and says "Does not include this storm's
protons yet." where it does not.

"Adjust inputs" in the details sets φ, the belt model, the solar-wind pressure and Bz for the
3D view and Dose and spectra; each says who set it, with a way back to the default or
the measurement. The card's dose does not move with them.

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

## How the data reach the page

The browser does not contact NOAA. A job on the server that hosts this site fetches each source
every five minutes, checks and converts it to one documented format, and writes it under
`/live/` on this site; the page reads the summary from there once a minute while it is visible.
The job also appends every new value to a dated archive, the record past conditions are replayed
from, with hourly and daily summaries of it for long spans and fast clocks. Upstream revisions of values already recorded are not applied. An offline copy
of the explorer has no live data, and its card says so.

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
