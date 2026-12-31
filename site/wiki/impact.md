---
title: Reaction yields by impact parameter
nav: Yields by offset
summary: We compare the particles released in 98,304 simulated inelastic reactions, from nearly head-on collisions to grazing encounters.
status: stable
updated: 2026-12-14
card: og-lab
card_alt: The products of a simulated nuclear collision
---

[Replay iron event 88](../lab/?mode=events&run=Fe56-1&event=88&view=side&t=1).
For this nearly head-on encounter, Geant4 sampled an impact parameter of
**0.49 fm**. The reaction released **31 free neutrons**.
In [event 8](../lab/?mode=events&run=Fe56-1&event=8&view=side&t=1),
Geant4 sampled **7.12 fm**, a grazing encounter. The reaction released **no
free neutrons**. Both incident iron nuclei carried 56 GeV of kinetic energy.

We recorded the two transverse coordinates from the accepted simulation
attempt and calculated the offset from them. The neutron count played no
part in that calculation.

Choose **Off-center hits** in the reaction viewer to compare each example with other
reactions at similar offsets.

## From a central collision to a grazing collision

The **impact parameter** b is the sideways offset of the incoming path from
the target center. A femtometer (fm) is 10⁻¹⁵ m. For comparisons between
different nuclei, we divide b by the sum of two [nominal radii](lab-methods.md#transverse-overlap).
Each radius is 1.2 × ∛A fm, where A counts protons and neutrons.
For iron-56 and aluminum-27 the sum is 8.19 fm.

1. Open [free neutrons at 0.05×](../lab/?mode=impact&run=Fe56-1&b=0.05&metric=neutrons).
   The first column groups the 148 reactions with offsets below 0.10×.
   Together they released 4,379 free neutrons, or **29.59 per reaction**.
2. Drag to [0.85×](../lab/?mode=impact&run=Fe56-1&b=0.85&metric=neutrons).
   The column now contains 2,440 reactions. The mean falls to **5.80**.
   Thirty reactions released no free neutrons. We include those zeros in the mean.
3. Select [Largest A](../lab/?mode=impact&run=Fe56-1&b=0.85&metric=largest).
   The median mass number of the largest outgoing nucleus rises from **12**
   in the first column to **48** here. In a grazing collision, much of the
   projectile can pass outside the target and remain bound.

An offset alone cannot predict an individual reaction. Compare
[event 84](../lab/?mode=events&run=Fe56-1&event=84&view=side&t=1) at 5.775 fm
with [event 122](../lab/?mode=events&run=Fe56-1&event=122&view=side&t=1) at
5.773 fm. The first released four neutrons and left a nucleus with A = 48.
The second released 19 neutrons. Its largest fragment had A = 18.

## Reading the distribution

The gold outline marks the selected offset interval. Read up a column for the
outcomes observed in that interval. Each cell shows the **fraction of
that column’s reactions** with the indicated value. A brighter cell means a
larger fraction. We use a cube-root color scale to keep rare outcomes visible.
The colors give no measure of how often the incoming beam reacts.

The **mean** is the sum of the values divided by the number of reactions.
The white dot marks the **median**, the middle observation after sorting the
values. For an even sample we average the two middle observations. A hollow dot
flags fewer than 30 reactions. This is a warning about sample size, with no
statistical confidence level attached. Hatching means the interval is empty.

The diagram moves continuously. The statistics change when the slider enters
another column. **Replay event** opens the saved example closest to the slider
within that column. We keep the first 128 events per beam setting, every
event in columns with fewer than 30 reactions and the event nearest the
midpoint of any remaining column without an example. This selection affects
only the replays. All recorded events in the column contribute to its statistics.

## What qualifies as a reaction?

We count one accepted inelastic interaction on stationary aluminum-27 per
event. Elastic deflections and misses are absent. Inelastic scattering can
leave a nucleus excited. It can emit a photon and return to its original
ground state without losing a nucleon. The inelastic process label alone
therefore cannot establish fragmentation.

Select the [nine outermost iron events](../lab/?mode=impact&run=Fe56-1&b=1.45&metric=neutrons),
then open the count table. One event released no free neutrons, five released
one each and three released two each. The mean is 11/9, or **1.22 free neutrons
per event**. All nine changed at least one of the incident isotopes.

- In [event 2661](../lab/?mode=events&run=Fe56-1&event=2661&frame=lab&view=polar&product=3&t=1),
  the products were manganese-55, magnesium-26, two protons and three photons.
  This is the zero in the neutron table. The manganese emerged at 0.0483°.
- In [event 14473](../lab/?mode=events&run=Fe56-1&event=14473&frame=lab&view=polar&product=2&t=1),
  iron-56 emerged at 0.0976°. The remaining products were aluminum-26,
  one neutron and five photons.

We measure each angle from the incident beam using that product’s momentum.
After breakup there is no unique outgoing projectile angle. The separate
[near miss](../lab/?mode=geometry&b=1.45&view=side) estimates electric
deflection for two intact nuclei. It does not simulate these nine reactions.

## Counting products

We count all outgoing particles for **multiplicity**. A bound nucleus counts
once, regardless of its size. The separate counts cover free neutrons, free
protons, photons and fragments with A ≥ 2. Other particles, including pions,
can make the total exceed the sum of those four counts. **Largest nucleus** includes
free nucleons, so it equals 1 if no bound nucleus survives.

## Beyond the nominal edge

The dashed line at 1.00× marks tangency in the [geometry experiment](lab.md).
At [1.15× the outlines miss](../lab/?mode=geometry&b=1.15&view=side&play=1).
There we calculate electric deflection alone. Geant4 samples nucleon positions
from distributions with diffuse edges. The [same offset interval in the cascade](../lab/?mode=impact&run=Fe56-1&b=1.15&metric=neutrons)
contains 599 inelastic iron reactions. The two calculations use different
descriptions of a nuclear surface.

The map answers a conditional question. **Among the inelastic reactions in this
interval, which products emerged?** We have no count of incident ions that
passed without reacting. We cannot use the number of entries in a column to
estimate the probability of a reaction, a cross section or a dose in a spacecraft.

## How we record the offset

We use the [first inelastic reaction](reactions.md#isolating-the-first-reaction)
of iron-56, carbon-12 or helium-4 on aluminum-27 at 0.2 or 1 GeV per nucleon.
Each of the six runs contains 16,384 accepted reactions. Moving the slider
selects recorded outcomes. It does not change how Geant4 generated them.

In Geant4 11.4.1 the [Binary Light Ion Cascade](https://github.com/Geant4/geant4/blob/v11.4.1/source/processes/hadronic/models/binary_cascade/src/G4BinaryLightIonReaction.cc#L497-L591)
samples both nuclei. It draws two transverse coordinates independently and
uniformly on a square centered on the target origin. The half-width is the
sum of the two [sampled outer radii](https://github.com/Geant4/geant4/blob/v11.4.1/source/processes/hadronic/util/src/G4Fancy3DNucleus.cc#L189-L201).
We record b as the distance from the origin to that point. Our b describes
the initial approach. It gives neither a measured closest approach nor the
distance between a particular pair of nucleons.

The model [uses the lighter nucleus as its projectile](https://github.com/Geant4/geant4/blob/v11.4.1/source/processes/hadronic/models/binary_cascade/src/G4BinaryLightIonReaction.cc#L444-L457),
so it exchanges the roles of iron and aluminum internally. This leaves the
magnitude of the transverse offset unchanged.

An empty cascade result triggers a fresh draw of the nuclei and offset, up to
150 attempts per model call. The [hadronic process](https://github.com/Geant4/geant4/blob/v11.4.1/source/processes/hadronic/management/src/G4HadronicProcess.cc#L388-L425)
can also reject a final state and repeat the model call. Our observer saves the
offset from the successful attempt in the final call without drawing any new
random numbers. We check the secondary count against the recorded step and
check charge and baryon number for every reaction.

We repeated the [reaction gallery](reactions.md) seeds. All original fields
in the first 128 records of each run matched the gallery, including every
product momentum. This check lets us associate each replay with a sampled b.
It tests reproducibility. Experimental measurements would be needed to assess
how accurately the model predicts yields.

## Reproduce a column

Download the [event counts (CSV)](../impact-events.csv) or the
[histograms and run metadata (JSON)](../impact.json). Each CSV row gives the
run, event number starting at 1, b in fm, number of attempts in the final
model call, bin index and six outcomes.

Bins start at zero and include the lower edge only. Bin 8 covers
0.80 ≤ b/(R₁ + R₂) < 0.90. At the right endpoint, 1.50×, the slider shows
the adjacent interval from 1.40 up to 1.50. The CSV retains 21 reactions
at or above 1.50× across the six runs. These fall outside the plotted columns.

This calculation uses the event counts for the second step above.

```python
import csv
from statistics import mean, median

with open("impact-events.csv", newline="") as stream:
    rows = [row for row in csv.DictReader(stream)
            if row["run"] == "Fe56-1" and int(row["bin"]) == 8]

neutrons = [int(row["neutrons"]) for row in rows]
print(len(rows), sum(neutrons), neutrons.count(0))  # 2440 14156 30
print(f"{mean(neutrons):.2f}")                      # 5.80
print(median(int(row["largest"]) for row in rows))  # 48.0
```
