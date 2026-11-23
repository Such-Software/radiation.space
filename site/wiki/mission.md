---
title: Fly to Mars: what is real
nav: Fly to Mars
summary: The Mars mission game, what it computes, where every number comes from, and the liberties it takes.
status: draft
updated: 2026-11-22
---

[Fly to Mars](../mission/) is a short game on top of the model. You plan the outbound leg of a
crewed Mars mission in three choices (the launch window, the transit, the hull wall), fly the
cruise as the commander floating through the habitat, steer two course corrections, and fly the
aerocapture at Mars. When a solar storm comes, you get the crew into the shelter and stack water
panels against its thinnest walls. You arrive with a crew dose set against NASA's career limit.

The lesson the numbers carry: **the quiet Sun is not the safe Sun.** Near solar minimum no large
storm met a cycle-23 cruise, and cosmic rays alone gave the crew two thirds to four fifths of a
career limit behind 10 g/cm². Near maximum the cosmic-ray dose was about half that, and the
storms came. A shelter helps a lot against storms and very little against cosmic rays.

## Where the numbers come from

Every number in the game belongs to one of three classes, and the game shows which: a dotted
underline that names its source on hover or tap, and a small "game" tag on game settings.

| Class        | Examples                                                                   | Source                                                                                                                           |
| ------------ | -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Model        | crew dose rates, a storm's dose behind each wall, launch Δv, arrival speed | this site's model, computed ahead of time by `tools/build-mission-data.mjs` into `data/mission.json`                             |
| Cited        | the 600 mSv career limit, a storm's onset, peak and fluence, its flare, φ  | NASA-STD-3001 [@nasa_std_3001], the Top 30 list [@caltech_sampex_top30_sep], NOAA's event list [@swpc_sep_list], [@usoskin_2017] |
| Game setting | time compression, habitat area, water panels carried, the score's weights  | the game's own table, listed with a reason for each on the What is real card                                                     |

The game carries no model. The generator runs the same dose path as the 3D explorer's dose panel
(the hull wall, then 5 g/cm² of body, dose equivalent) and stores the doses at every depth the
game can produce; a drift test recomputes a sample so the file cannot fall behind the model. The
model is good to a factor of 2 to 3 for dose ([Dose](dose.md)), so the game shows doses to two
significant figures, with "about", and judges a mission by wide bands.

**Dose equivalent stands in for effective dose.** The career limit is an effective dose; the
game, like the dose ladder of the 3D explorer, compares it with dose equivalent at 5 g/cm² body
depth.

## The tradeoffs

### Cosmic rays against the solar cycle

Crew dose equivalent from galactic cosmic rays at 1 AU, mSv/day, from the model:

| φ (MV) | 3 g/cm² | 10 g/cm² | 20 g/cm² | 30 g/cm² | 60 g/cm² |
| ------ | ------- | -------- | -------- | -------- | -------- |
| 450    | 1.79    | 1.38     | 1.22     | 1.16     | 1.30     |
| 800    | 1.09    | 0.89     | 0.81     | 0.80     | 0.93     |
| 1000   | 0.88    | 0.73     | 0.68     | 0.67     | 0.80     |

The solar modulation potential φ is the monthly series of Usoskin et al. [@usoskin_2017]: their
Table 2 to 2016 and the Oulu updated series after. Two things stand out. A more active Sun (higher
φ) lets fewer cosmic rays in. And more wall is not always better: past about 30 g/cm² of aluminum
the model's crew dose rises again, because the wall makes neutrons and fragments faster than it
removes primaries. Slaba et al. (2017) find an optimal aluminum thickness for cosmic rays in the
same range [@slaba_2017]. The Plan screen shows the cosmic-ray dose for each wall, so a player can
find the minimum.

### Storms against the wall

A storm's dose falls fast with depth: from 10 to 30 g/cm² by a factor 3 to 5, while the
cosmic-ray dose falls by about 15 %. That asymmetry is the case for a storm shelter: a few tonnes
of water around a small room protect against storms, while no practical wall protects much
against cosmic rays.

### The windows of cycle 23

Economy transits, 10 g/cm² hull, crew dose from the model (rounded). "Storms" are Top 30 events
whose NOAA onset falls in the cruise; "sheltered" is the storm dose with the crew in the shelter
and the nine water panels where they help most.

| Window | Launch      | Days | Mean φ (MV) | Cosmic rays, mSv | Storms | Storms unsheltered, mSv | Storms sheltered, mSv | Smaller NOAA alerts |
| ------ | ----------- | ---- | ----------- | ---------------- | ------ | ----------------------- | --------------------- | ------------------- |
| 1996   | 21 Nov 1996 | 312  | 500         | 400              | 0      | 0                       | 0                     | 0                   |
| 1998/9 | 7 Feb 1999  | 327  | 650         | 350              | 0      | 0                       | 0                     | 4                   |
| 2001   | 16 Apr 2001 | 287  | 800         | 260              | 6      | 260                     | 57                    | 13                  |
| 2003   | 7 Jun 2003  | 202  | 870         | 170              | 4      | 210                     | 47                    | 4                   |
| 2005   | 11 Aug 2005 | 196  | 630         | 210              | 1      | 20                      | 4                     | 1                   |
| 2007   | 21 Sep 2007 | 360  | 460         | 500              | 0      | 0                       | 0                     | 0                   |

Three of the six windows meet no large storm. The quiet windows carry the highest doses.

### Transfers

Launch dates, flight times, departure Δv and arrival speed come from Lambert arcs between Earth
and Mars positions from the Standish and Williams elements [@standish_williams_1992], with the Δv
from a 400 km parking orbit and the IAU 2015 nominal values for Earth [@prsa_2016]. Economy is the
cheapest flight of at most a year, Fast the cheapest of at most 150 days, Standard the cheapest
between them. Faster transits save cosmic-ray dose, cost launch Δv, and arrive faster, which makes
the aerocapture harder.

## Storms

Each storm is one row of a hand-curated map (`engine/spacerad/data/sep_storms_cycle23.csv`) from
the Top 30 events of cycle 23 [@caltech_sampex_top30_sep] to NOAA's list of proton events
[@swpc_sep_list]. The Top 30 gives each event's fluences above 10 and 30 MeV; NOAA gives the onset
(10 pfu crossed), the maximum, the 5-minute peak and the flare. A test checks that no event is
used twice. [Data and provenance](data.md) lists the sources.

- **Spectrum.** Where the model has the event in its library [@hu_semones_2022] (Halloween 2003 and
  4 November 2001 are the only two that meet a cruise), the game uses it. Otherwise a stand-in:
  the library shape nearest in the ratio of the two fluences, tilted by a power of rigidity so it
  matches both fluences exactly.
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

The 2026 Mars window is open on the day this page was written (13 October to 23 November 2026).
Launch now flies the window open today, or the next one, with the newest published φ: the one
this site's live dose uses (in the live summary), else the last month of the bundled monthly
series. φ is held there for the whole cruise.

The future's storms are unknown, so they are drawn from the cycle-23 Top 30 by the launch date, at
the storm rate of the cycle-23 window whose mean φ is nearest today's, at most four on a cruise.
Everyone who launches on the same day meets the same storms. When NOAA reports a radiation storm (S1 or more) at launch, the
cruise opens inside one: the Top 30 event of the same S level whose peak is nearest today's
measured flux, labeled as a stand-in.

## The shelter

The shelter is a ring of eight sectors. Each sector's depth is the hull wall, plus the ship's
structure on that side (0, 10 or 20 g/cm², a game setting), plus the water panels stacked against
it (10 g/cm² each, up to three). The dose inside is the mean over the sectors of the dose behind
each, the same sector method the 3D explorer uses for the ISS interior. Because a storm's dose
falls steeply with depth, the thinnest sector dominates, and each panel helps most against the
thinnest wall. Sectors stop at 95 g/cm², so with the body no dose is read past the 100 g/cm² end of
the shielding table.

NASA-STD-3001 Vol. 1 Rev. C, Table 4.8-4, recommends reconfigurable shielding already in the
vehicle for missions beyond low Earth orbit, about 15 g/cm² of water equivalent around the crew for
missions under six months and 20 g/cm² for longer ones [@nasa_std_3001]. A star rewards a shelter
whose every sector meets it at the peak of each large storm. The model knows only aluminum, so
the game counts water as the same mass of aluminum, which undersells water. The star check counts
the other way too: it adds the hull's aluminum to the water panels gram for gram against a water
equivalent, and per gram aluminum shields less than water, so the check flatters the hull.

## The arcade parts

None of the arcade layers carries a physical number, and none can dodge radiation: solar particles
arrive along the magnetic field and fill the space around the ship.

- **The zero-g dash.** You move by pushing off walls and rails; a small mid-air nudge is the
  game's. Water panels wait in a rack in the galley, far from the shelter. A trip out of the
  shelter during a storm costs you dose at the hull's rate, so the commander often ends with the
  highest dose of the crew, and the crew dose the game scores is the highest of the four. Assist
  makes that trade this way: in a big storm it always carries panels until the shelter's thinnest
  wall meets NASA's guideline, however high the flux, and more only while the flux is low; in a
  small one it only shelters. In the 2001 window one storm on each transit peaks too soon after
  its alert for it to get there (2 April on the fast one, 22 November on the economy one), so
  there Assist misses the shelter star.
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
- **Score (game):** 1000 × (1 − dose / 600) − 5 × wall − 50 × (Δv − 3.5 km/s, if positive) +
  science + 2 × fuel left + 100 per star. Wall mass and launch Δv are what make a thick wall and a
  fast transit not free.
- **Outbound only.** The surface stay and the way home come on top.

## Checked against Curiosity

On its way to Mars in 2011 and 2012, the silicon detector of Curiosity's Radiation Assessment
Detector measured 33.2 mrad(Si)/day [@zeitlin_2013]. The model gives 30.9 behind 10 g/cm² along
the game's track at that cruise's mean φ (580 MV, 1.28 AU), silicon at the wall, like for like.
The crew numbers of the game are lower than RAD's measured 1.84 mSv/day for two reasons: they are
dose equivalent to organs behind 5 g/cm² of body, about a fifth less than at the wall, and the
model at the wall is itself low there, measured over model about 1.3
([Dose](dose.md#comparison-with-measurements)).

## Not modeled

- The return leg and the stay at Mars.
- Storms beyond the cycle-23 Top 30, and any storm's dose from the NOAA list alone.
- Differences between what GOES saw at Earth and what a ship far from Earth would see; a ship far
  from Earth in longitude can see much more or much less [@lario_2006].
- Changes of a storm's spectrum during the event.
- The design reference storm of NASA-STD-3001 (Table 4.8-3) and its 250 mSv requirement, and the
  30-day limits: both need model work first.
