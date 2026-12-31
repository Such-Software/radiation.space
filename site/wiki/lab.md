---
title: Nuclear overlap in iron–aluminum collisions
nav: Nuclear collision lab
summary: We vary the offset of a 56 GeV iron beam, count the nucleons in its path and compare the geometry with independent Geant4 reactions.
status: stable
updated: 2026-12-14
card: og-lab
card_alt: The products of a simulated nuclear collision
---

[Open the geometry experiment](../lab/?mode=geometry), [inspect simulated reactions](../lab/?mode=events)
or [download the standalone lab](../download/radiation-space-lab.html).

An iron-56 nucleus contains 26 protons and 30 neutrons. The aluminum-27 target
contributes another 13 protons and 14 neutrons. We begin with **83 nucleons**
and keep all 83 throughout the approach. Gold rims identify which of those
protons and neutrons lie in the path of the other nucleus.

## Experiment 1. Vary the impact parameter

We used 1 GeV of kinetic energy per nucleon (GeV/n) and held the sampled positions
fixed with seed 457. In [Beam view](../lab/?view=beam), the two outlines
show the areas swept out by the nuclei along their initial paths. The distance
between their centers in this projection is the **impact parameter** b.
One femtometer (fm) is 10⁻¹⁵ m. For this pair the radii add to 8.19 fm.

Move **Impact parameter** from zero through 1.00× the sum of the radii.
Open the gold count to separate the two contributions. A center inside the
other outline counts as a **participant**. Each remaining nucleon counts
as a **spectator**. The table gives the results for this sample.

| Geometry                                    | Offset | Participants | Spectators |
| ------------------------------------------- | -----: | -----------: | ---------: |
| [Head-on](../lab/?view=beam&b=0)            |  0.00× |           70 |         13 |
| [Partial overlap](../lab/?view=beam&b=0.60) |  0.60× |           20 |         63 |
| [Grazing](../lab/?view=beam&b=0.80)         |  0.80× |            6 |         77 |
| [Narrow overlap](../lab/?view=beam&b=0.95)  |  0.95× |            0 |         83 |
| [Tangency](../lab/?view=side&b=1)           |  1.00× |            0 |         83 |
| [Near miss](../lab/?view=side&b=1.15)       |  1.15× |            0 |         83 |

Even head-on, 13 iron nucleons pass outside the smaller aluminum outline in projection.
At 0.60× the overlap contains 11 iron and nine aluminum nucleons. At 0.95× the
overlap falls between the sampled centers. Use **Resample positions** in the
isotope menu and **Apply** to repeat the test with a different arrangement.
The variation measures sensitivity to our sampling assumptions.

## Experiment 2. Change the observer

Play the [side view in the lab frame](../lab/?view=side&b=0.60&t=0). Aluminum is initially at rest.
Iron approaches at 87.6% of light speed. Switch to **Center of momentum**
(**Center** on a phone). Both nuclei now move, and their momenta cancel. Their lengths along the
beam change. The transverse overlap still contains 20 nucleons.

Select **?** and **Hold at contact** to keep the same framing
through first contact. **Show separation** restores the diagram of the
projected overlap.

The clock counts down to first contact in yoctoseconds (1 ys = 10⁻²⁴ s).
For a miss, zero marks the closest approach along the original straight paths.
In the [near miss](../lab/?b=1.15), electric repulsion turns the iron
through an estimated 0.071° in the lab frame and 0.266° in the center-of-momentum frame. Dashed lines mark the incoming directions.
The luminous trails show the bend with a common magnification applied to each
nucleus’s sideways displacement. Select **?** and **Show true bend**
to [compare the same pass without magnification](../lab/?b=1.15&scale=true&view=side&t=1). The [methods page](lab-methods.md) derives
the angles and contact times and describes the approximations near tangency.

**Side view**, **Top view**, **Beam view** and **Oblique view** change only the camera. Drag to rotate,
Shift-drag to pan and scroll or pinch to zoom. Changing the offset during playback
restarts the approach with the same sampled positions. Pause to compare offsets
at the same fraction of a pass. Copy the URL to share the settings and camera preset.

## From overlap to fragments

In a peripheral collision, interactions in the overlap can remove protons and
neutrons from each nucleus. The **abrasion** model estimates this initial loss.
An excited remnant can then cool by emitting more particles, a stage called
**ablation**. “Shearing” is a visual analogy for abrasion. A head-on collision
can leave too little spectator matter for this simple picture to be useful.

The gold tick marks first contact when there are participants. After contact
the clock reads **Diagram**. In the [exploded view](../lab/?b=0.6&t=1), we move
the 20 marked nucleons into the center and show the other 63 in two groups
according to their origin. Gold trails trace this rearrangement. No new particles
enter the diagram. The groups do not imply that two bound fragments survive.
The circular markers have illustrative sizes and can touch before the outlines meet.
Real nuclei have diffuse edges. Nucleons inside the overlap can escape interaction.
The count alone gives neither a yield of secondary particles nor a scattering angle
for a nuclear collision. See the [Geant4 abrasion and ablation model](https://geant4.web.cern.ch/documentation/dev/prm_html/PhysicsReferenceManual/hadronic/AbrasionAblation/index.html)
for an example of the additional reaction physics.

## Experiment 3. Compare yields at different offsets

Open [Off-center hits](../lab/?mode=impact&run=Fe56-1&b=0.05&metric=neutrons).
Keep the iron beam at 1 GeV per nucleon. Moving from 0.05× to
[0.85×](../lab/?mode=impact&run=Fe56-1&b=0.85&metric=neutrons) changes the
median free neutron count from 29 to 5. Each column groups simulated
inelastic reactions in a range of offsets. The [sampling methods](impact.md)
explain why the distribution extends beyond 1.00× even though the two
circles in the geometry diagram have separated.

In [the reaction sample](../lab/?mode=events), compare two iron-56 events at
1 GeV per nucleon. Count the free neutrons, then compare the masses of the
outgoing nuclei. We can hold the beam and target fixed and still obtain
different products. The [reaction methods](reactions.md) show how to check
each event against the initial charge and baryon number and how to calculate
an average over the sample. We recorded each replay’s offset in the cascade.
The positions of individual nucleons in the geometry diagram come from a
separate drawing model.

## Comparison with a transport calculation

[Replay the aluminum wall event](../lab/?replay=wall). We recorded this event separately
with Geant4. The lab controls cannot select its impact parameter. The reaction produces
38 immediate tracks, including eight neutrons and [magnesium-25](../collisions/?scene=wall&track=340).
By 4 ns the tally includes 2,447 secondaries, including electrons released before
the nuclear reaction and subsequent generations of particles.

The inset projects selected tracks onto one plane. Lines can cross at different depths.
We interpolate between recorded positions, pause at the reaction and widen the view
as the products separate. The [transport methods and event data](collisions.md)
give the selection criteria and the number of tracks crossing the cabin boundary.
