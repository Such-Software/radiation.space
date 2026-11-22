---
title: Live space weather
nav: Live space weather
summary: The measured conditions the 3D explorer shows and uses when its clock is at the present, where they come from and how old they may be.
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
3-hour interval not yet published. They are there for a measured solar-particle spectrum in the
model, the outer electron belt and a Kp that does not wait three hours.

## What the model takes from it

While the explorer is live, the magnetopause follows the measured solar wind: dynamic pressure
m_p n v² and IMF Bz replace the slider values [@shue_1997] (see
[geomagnetic shielding](geomagnetic-shielding.md)). The values are those measured at L1, about
1.5 million km upstream; the wind reaches Earth 40 to 80 minutes later, and no propagation is
applied. Setting a time, changing the clock speed or pausing leaves live, and the sliders return
to their defaults. Moving a slider by hand overrides the measurement until the page is reloaded.

Nothing else in the model uses the measurements yet. In particular, the galactic cosmic-ray
modulation φ is not derived from current neutron-monitor rates, and a solar particle event in
progress does not change the dose panel, which shows the selected scenario.

## How the data reach the page

The browser does not contact NOAA. A job on the server that hosts this site fetches each source
every five minutes, checks and converts it to one documented format, and writes it under
`/live/` on this site; the page reads the summary from there once a minute while it is visible.
The job also appends every new value to a dated archive, the record from which past conditions
will be replayed. Upstream revisions of values already recorded are not applied. An offline copy
of the explorer has no live data and shows no strip.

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
