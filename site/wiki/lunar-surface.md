---
title: The surface of the Moon
summary: The ground hides half the sky and sends particles back up. Soil stops a solar storm within half a meter. Cosmic rays take meters.
status: draft
updated: 2026-12-27
---

The Moon has no air and almost no magnetic field, so cosmic rays reach the ground.
The ground stops those that would come from below. It also becomes a source.
Cosmic rays break nuclei in the soil, and some of the fragments, mostly
neutrons, escape upward. We call this upward radiation **albedo**.

[Open the dose panel on the Moon](../?v=2&f=moon&u=dose) to compare an astronaut on
the surface with one under soil.

## Dose at solar minimum

We used the conditions of February 2019 (φ = 436 MV), when the Sun was quiet and cosmic rays
were near their maximum. The dose equivalent includes 5 g/cm² of body.

| Place            | Dose equivalent, mSv per year | Absorbed dose, mGy per year | Share from neutrons |
| ---------------- | ----------------------------- | --------------------------- | ------------------- |
| Surface, in suit | 444                           | 109                         | 8 %                 |
| Under 0.5 m      | 218                           | 107                         | 36 %                |
| Under 1 m        | 151                           | 68                          | 39 %                |
| Under 2 m        | 46                            | 20                          | 49 %                |

The statistical error of the simulation is below 2 % for the first two rows and about 5 % for the others.

The first half meter leaves the absorbed dose almost unchanged. New particles made in the soil
replace the ones it stops. The dose equivalent falls because heavy nuclei break up into
lighter ones, which do less damage per unit of energy.

## Dose in a solar storm

Storm protons have less energy, so soil stops most of them. For the whole event of October 2003:

| Place                    | Dose equivalent, mSv |
| ------------------------ | -------------------- |
| Surface, in suit         | 570                  |
| Behind 10 g/cm² aluminum | 72                   |
| Under 0.5 m              | 2.1                  |
| Under 1 m                | 0.4                  |

Choose **Simulate solar event** in the dose panel to run it.

## Comparison with a lander

China's Chang'e 4 carried the LND instrument to the far side. It measured the
charged-particle dose in January and February 2019 behind about 1 g/cm² [@zhang_2020_lnd].

| Quantity                              | LND         | Model |
| ------------------------------------- | ----------- | ----- |
| Absorbed dose in silicon, µGy/h       | 10.2 ± 1.1  | 9.1   |
| Dose equivalent, µSv/h                | 57.1 ± 10.6 | 64.5  |
| Mean quality factor                   | 4.3 ± 0.7   | 5.5   |
| Upward/downward protons, 65 to 77 MeV | 0.64 ± 0.07 | 0.77  |

Both doses fall within the measurement error. The quality factor and the proton ratio [@xu_2022_lnd] come
out high by more than that error. We did not adjust the model to these data. In the model the ground
supplies 17 % of the charged dose.

LND also recorded 3.1 ± 0.5 µGy/h from neutral particles in silicon. Its authors attribute part
of this to the lander. We do not compare it with the model.

## Comparison with other calculations

Two groups published doses under soil at solar minimum. They define dose differently from us and from
each other, so we expect differences.

| Soil, g/cm² | Model | [@matthiae_berger_2024] | [@dobynde_guo_2024] |
| ----------- | ----- | ----------------------- | ------------------- |
| 0           | 444   | 310                     |                     |
| 90          | 220   | 240                     |                     |
| 98          | 225   |                         | 401                 |
| 180         | 140   | 200                     |                     |
| 194         | 128   |                         | 285                 |
| 372         | 41    |                         | 112                 |

All values are in mSv per year. We read the last column from a plot in the preprint. We give the dose
at one depth in the body. The others average over a whole body, which shields itself, and Dobynde
and Guo weight neutrons and protons more heavily.

**Our model makes soil look more effective than they do.** They find that half a meter saves a quarter
of the dose or less, where we find half. All three agree that a shelter needs meters of soil against
cosmic rays.

## Method

We simulated cosmic-ray nuclei from hydrogen to iron striking flat ground in Geant4 and recorded
every particle that crossed a set of depths. The soil has the average composition measured at the
Apollo 17 site [@lunar_sourcebook_1991]. We convert meters to mass per area with the density profile
of the Apollo cores, which gives 81, 171 and 356 g/cm² for 0.5, 1 and 2 m.

At the surface we add the upward field to half of the free-space field. A suit or a wall
then changes both, through the [aluminum shells](shielding.md) used elsewhere.

{{model: moon}}

## What we leave out

- Hills, craters and a lander. Each hides more of the sky.
- The five or six days a month the Moon spends in Earth's magnetic tail. Cosmic rays pass
  through the tail almost unchanged.
- Electrons and gamma rays entering the ground, and natural radioactivity in the soil.
- Water or plastic in a shelter. Hydrogen slows neutrons better than soil does.
