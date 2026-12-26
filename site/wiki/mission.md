---
title: Fly to Mars and the outbound dose model
nav: Fly to Mars
summary: How launch date, transit time and shielding affect modeled crew dose on six historical Mars transfers.
status: draft
updated: 2026-12-13
card: og-mission
card_alt: Fly to Mars: a transfer orbit from Earth to Mars around the Sun, and the game title
---

In [Fly to Mars](../mission/), the 2003 economy transfer encounters four large solar
particle events. The 2007 transfer encounters none. Behind a 10 g/cm² hull the model
nevertheless gives a larger cosmic-ray contribution in 2007, about 530 mSv compared with
180 mSv in 2003. The later flight lasts 158 days longer, and weaker solar modulation lets
more galactic cosmic rays reach the spacecraft.

## A controlled comparison

On the planning screen, hold the departure window and transit fixed. Change the hull
from 10 to 30 g/cm², then select the heaviest option. The blue bars show the integrated
**cosmic-ray dose equivalent** along the same route. They exclude storms. The change
between bars therefore isolates the effect of the wall in this calculation.

During a storm the cabin and shelter estimates answer a different question. Each assumes
the current panel layout for the **entire event**. Moving a panel updates this comparison.
The crew total accumulates the dose actually modeled for each person's location and
time in the evolving radiation field. Moving panels cannot undo a dose already received.

## Where the numbers come from

A dotted underline identifies values with source information. Hover or tap to inspect
the source. Values marked **game** are choices we made for play.

| Class        | Examples                                                                   | Source                                                                                                                           |
| ------------ | -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Model        | crew dose rates, a storm's dose behind each wall, launch Δv, arrival speed | this site's model, computed ahead of time by `tools/build-mission-data.mjs` into `data/mission.json`                             |
| Cited        | the 600 mSv career limit, a storm's onset, peak and fluence, its flare, φ  | NASA-STD-3001 [@nasa_std_3001], the Top 30 list [@caltech_sampex_top30_sep], NOAA's event list [@swpc_sep_list], [@usoskin_2017] |
| Game setting | time compression, habitat area, water panels carried, the score's weights  | the game's own table, listed with a reason for each on the What is real card                                                     |

We precompute the depth response with the same [dose method](dose.md#method) used
by the 3D explorer. The game reads these tables during flight. A regression test
recalculates selected values to detect changes in the dose engine. General dose
estimates carry uncertainties of roughly a factor of two to three.

The game uses dose equivalent at an additional body depth of 5 g/cm² as a proxy for
the effective dose used in the career standard. These quantities have different
definitions. The score describes one simulated outbound journey and cannot establish
compliance with an occupational limit.

## The tradeoffs

### Cosmic rays against the solar cycle

Crew dose equivalent from galactic cosmic rays at 1 AU, mSv/day, from the model:

| φ (MV) | 3 g/cm² | 10 g/cm² | 20 g/cm² | 30 g/cm² | 60 g/cm² |
| ------ | ------- | -------- | -------- | -------- | -------- |
| 450    | 1.87    | 1.48     | 1.35     | 1.29     | 1.36     |
| 800    | 1.15    | 0.96     | 0.91     | 0.88     | 0.97     |
| 1000   | 0.92    | 0.78     | 0.75     | 0.74     | 0.83     |

We use the monthly [solar modulation potential](reading-the-numbers.md#environmental-parameters)
φ from Usoskin et al. [@usoskin_2017], followed by the Oulu updates. Reading down a column
holds depth fixed. At 10 g/cm², raising φ from 450 to 1,000 MV reduces the predicted
rate from 1.48 to 0.78 mSv/day.

Reading across a row holds modulation fixed. At 450 MV the minimum among these five
samples is 1.29 mSv/day at 30 g/cm². Doubling that thickness raises the estimate to
1.36 mSv/day. [Nuclear reactions in aluminum](../collisions/?scene=wall&moment=impact)
produce neutrons and fragments. Their dose contribution can offset the benefit of
removing incident particles. Slaba et al. report a minimum in a similar depth range
[@slaba_2017].

### Storms against the wall

For the 2003 economy transit, increasing the hull from 10 to 30 g/cm² reduces the
modeled storm contribution from 214 to 51 mSv without the shelter. At a fixed 1 AU
and 450 MV, the same increase in thickness reduces the cosmic-ray rate by about 13 %.
This difference motivates the [localized storm shelter](#the-shelter).

### The windows of cycle 23

For each economy transfer we use a 10 g/cm² hull. The planning calculation samples
the cosmic-ray dose rate every two days along the trajectory and multiplies each rate
by the duration of its interval. We include large storms whose NOAA onset falls during
the transfer. For each storm we compare the bare hull with an occupied shelter, placing
each of nine panels in the sector where it reduces the mean dose most.

The values below are rounded outputs of `planMission` and `estimate` in
`apps/mission/src/sim/plan.js`, with `mode` set to `w` and `tr` to `eco`. We retain
enough digits to reproduce comparisons between plans. The [model uncertainties](limits.md)
are larger than the rounding interval.

| Window | Launch      | Days | Mean φ (MV) | Cosmic rays, mSv | Storms | Storms unsheltered, mSv | Storms sheltered, mSv | Smaller NOAA alerts |
| ------ | ----------- | ---- | ----------- | ---------------- | ------ | ----------------------- | --------------------- | ------------------- |
| 1996   | 21 Nov 1996 | 312  | 500         | 433              | 0      | 0                       | 0                     | 0                   |
| 1998/9 | 7 Feb 1999  | 327  | 646         | 377              | 0      | 0                       | 0                     | 4                   |
| 2001   | 16 Apr 2001 | 287  | 802         | 276              | 6      | 270                     | 62                    | 13                  |
| 2003   | 7 Jun 2003  | 202  | 871         | 181              | 4      | 214                     | 51                    | 4                   |
| 2005   | 11 Aug 2005 | 196  | 630         | 230              | 1      | 21                      | 4.7                   | 1                   |
| 2007   | 21 Sep 2007 | 360  | 458         | 530              | 0      | 0                       | 0                     | 0                   |

For the 2003 transfer the shelter reduces the storm contribution by about 76 %.
Adding 181 mSv from cosmic rays and 51 mSv from storms gives a planned total of
232 mSv. This simplified comparison omits time spent outside the shelter during
a storm.

### Transfers

We solve for trajectories connecting Earth at departure to Mars at arrival (Lambert
arcs). Planet positions follow the Standish and Williams elements [@standish_williams_1992].
We calculate departure Δv, the required change in speed from a 400 km parking orbit,
using the IAU 2015 nominal Earth values [@prsa_2016]. Economy minimizes Δv for trips
up to one year. Fast imposes a 150-day ceiling. Standard selects an intermediate
transfer. A shorter flight limits exposure time but can increase departure Δv and
arrival speed.

## Storms

Each storm is one row of a hand-curated map (`engine/spacerad/data/sep_storms_cycle23.csv`) from
the Top 30 events of cycle 23 [@caltech_sampex_top30_sep] to NOAA's list of proton events
[@swpc_sep_list]. The Top 30 gives each event's fluences above 10 and 30 MeV; NOAA gives the onset
(10 pfu crossed), the maximum, the 5-minute peak and the flare. A test checks that no event is
used twice. The [storm library](live-space-weather.md#the-storm-library) describes the separate GOES replay data.

- **Spectrum.** Two storms encountered on these cruises have published spectra
  in our library [@hu_semones_2022], Halloween 2003 and 4 November 2001. For other
  events we select the library spectrum with the closest ratio of fluences above
  30 and 10 MeV. We adjust its shape with a power of [rigidity](geomagnetic-shielding.md)
  and normalize it to reproduce both fluences.
- **Time profile.** The >10 MeV intensity rises log-linearly from 10 pfu at onset to the peak at
  maximum, then decays exponentially to all clear at 10 pfu [@swpc_scales], with the decay time
  set so the profile integrates to the storm's fluence. A storm's dose arrives in proportion to
  that profile. For Halloween 2003 the rise takes 18 hours and about four fifths of the fluence
  arrives after the peak, which is why the game rewards getting in early and thickening the
  shelter's thinnest wall.
- **The flare.** Class and location come from the lists. An X-class flare gives one soft bloom on
  screen, never more than one flash per second. Backside events (no class, or beyond the west
  limb) give no flare: the alert comes with the protons.
- **Smaller events.** NOAA events that are not in the Top 30 appear as a ticker alert with their
  real peak and S level. They add no dose, because their fluence is not in our sources.

The minimap draws the interplanetary magnetic field line through the ship as a Parker spiral
[@parker_1958], and in a storm particles stream out along it. The spiral uses a 400 km/s wind and
a sidereal solar rotation of about 25.4 days, the same values as the model's Jovian-electron
connection and the 3D explorer. They are typical values without a catalog citation yet, and the
game shows no number from them.

## Launch now

**Launch now** chooses the current launch window if one is open, otherwise the next
window. We use φ from the [live dose summary](live-space-weather.md#dose-now), falling
back to the last month in the bundled series. We hold that value fixed throughout the
cruise.

We estimate the storm rate from the cycle-23 window with the closest mean φ and
sample up to four events from the Top 30. Using the departure date as the random
seed makes a scenario repeatable for the same inputs. When NOAA reports a radiation
storm at launch (S1 or higher), we select a historical event from the same or
nearest severity level and match its peak to the current measured flux as closely
as possible. This is a scenario for the game, without predictive value.

## The shelter

The shelter is a ring of eight equal sectors. We calculate the dose behind each sector
and average the eight results. Averaging depths first would give a different result
because dose changes nonlinearly with depth. The amber sectors show the largest shares
of the storm dose.

Each sector's depth is the hull wall, plus the ship's
structure on that side (0, 10 or 20 g/cm², a game setting), plus the water panels stacked against
it (10 g/cm² each, up to three). This is a simplified version of the
[sector method for the ISS](shielding.md#habitats). Because a storm's dose
falls steeply with depth, the thinnest sector dominates, and each panel helps most against the
thinnest wall. Sectors stop at 95 g/cm², so with the body no dose is read past the 100 g/cm² end of
the shielding table.

NASA-STD-3001 Vol. 1 Rev. C, Table 4.8-4, recommends reconfigurable shielding already in the
vehicle for missions beyond low Earth orbit, about 15 g/cm² of water equivalent around the crew for
missions under six months and 20 g/cm² for longer ones [@nasa_std_3001]. A star rewards a shelter
whose every sector meets that threshold at the peak of each large storm. We use
aluminum responses for the water panels at equal mass per area. This can understate
the shielding benefit of water. The star criterion also counts aluminum gram for gram
toward a water-equivalent depth, which can overstate the protection from the hull.

## Flight mechanics

The maneuver controls and fuel costs are game mechanics. They do not steer the ship
around a solar particle event. Exposure during the cruise changes with time, position
and shielding.

- **Crew movement.** The commander retrieves water panels from the galley. Each trip
  outside the shelter adds dose at the cabin rate. Assist prioritizes shelter during
  small storms. During large storms it moves panels until the weakest sector reaches
  the target, then moves more only during low flux. Some 2001 events peak before
  it can complete the first stage.
- **Course corrections.** Real cruises coast for months between a handful of short
  trajectory-correction maneuvers. The game flies two: turn the ship to the burn attitude with its
  thrusters, then hold it while the engine fires and its thrust twists the ship. Pointing error
  sends the predicted arrival out of the target window, and a miss at the second one makes the
  entry at Mars steeper or shallower. The turn, the twist and the fuel gauge are the game's.
- **Aerocapture.** One pass through the atmosphere brakes the ship into orbit. Steering the lift up
  and down is how a lifting entry is flown; too high and the ship skips back out, too deep and it
  overheats. Either way a propulsive backup burn captures it, with no star.

## Scoring

- **Crew dose:** the highest of the four crew, against the 600 mSv career limit of NASA-STD-3001
  Vol. 1 Rev. C, 4.8.2 [@nasa_std_3001], in words ("about a third of a career limit") and in wide
  bands: well within (under a third), within (a third to two thirds), near the limit, over.
- **Stars:** the crew under the limit; the shelter meeting the guideline in every large storm (or,
  with no large storm, able to meet it with the panels carried); a clean aerocapture.
- **Score.** The dose term is 1,000 × max(0, 1 − dose / 600), rounded to the nearest
  point for dose in mSv. We subtract five points per g/cm² of hull and 50 per km/s of
  departure Δv above 3.5 km/s. We add science points, twice the remaining fuel and
  100 points per star. The rounded total has a lower bound of zero.
- **Outbound only.** The surface stay and the way home come on top.

## Checked against Curiosity

Curiosity’s Radiation Assessment Detector (RAD) measured 33.2 mrad(Si)/day in the
cruise interval from 6 December 2011 to 14 July 2012 [@zeitlin_2013]. We sample
a modeled transfer over that interval and calculate a mean silicon dose rate of
29.9 mrad(Si)/day behind 10 g/cm². The mean distance is 1.28 AU and the mean
modulation potential is 580 MV. The calculated silicon rate is about 10 % low.

RAD also reported 1.84 mSv/day of dose equivalent. The game’s crew estimate refers
to an additional 5 g/cm² of body depth. The [comparison at detector depth](dose.md#comparison-with-measurements)
separates errors in the radiation field from this change of scoring location.

## Not modeled

- The return leg and the stay at Mars.
- Storms beyond the cycle-23 Top 30, and any storm's dose from the NOAA list alone.
- Differences between what GOES saw at Earth and what a ship far from Earth would see; a ship far
  from Earth in longitude can see much more or much less [@lario_2006].
- Changes of a storm's spectrum during the event.
- The design reference storm of NASA-STD-3001 (Table 4.8-3) and its 250 mSv requirement, and the
  30-day limits: both need model work first.
