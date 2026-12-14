---
title: What if two nuclei barely touch?
nav: Nuclear collision lab
summary: Line up two nuclei, shift one sideways and count the protons and neutrons in the path of the other.
status: stable
updated: 2026-12-13
---

[Open the nuclear collision lab](../lab/) or [download the standalone lab](../download/radiation-space-lab.html).

Imagine looking straight down the path of a fast iron nucleus, with an aluminum nucleus
in its way. If you aim at the center, will every part of the iron hit aluminum?

## Count what overlaps

[Look down the beam](../lab/?view=beam). Choose iron-56 as the incoming nucleus
and aluminum-27 as the target. Each small sphere represents a **nucleon**.
That’s either a proton or a neutron.

- **Iron-56** has 26 protons and 30 neutrons. The 56 counts both kinds together.
- **Aluminum-27** has 13 protons and 14 neutrons.

The lab marks **participants** in gold. Viewed down the beam, their centers lie
inside the outline of the other nucleus. The remaining nucleons are **spectators**.
Choose **20/83 in path** to open the count for the starting arrangement.
Of those 20, eleven come from iron and nine from aluminum. Add the spectators
and you have 83 nucleons in all, including 39 protons.

## Move the aim

The **impact parameter** is the sideways distance between the incoming path of the
iron nucleus’s center and the center of the aluminum nucleus. The lab measures that
offset in femtometers (fm), each a millionth of a billionth of a meter. It also
shows the offset as a fraction of the two radii added together.

1. **[Aim straight at the center](../lab/?view=beam&b=0).** At 0 fm, all 27 aluminum
   nucleons fit inside the outline of the larger iron nucleus. Some of the iron’s
   nucleons can miss even in a head-on pass.
2. **Slide sideways.** The outlines just touch at 1.00×, about 8.19 fm for this pair.
   Watch how the count changes in steps as individual nucleons enter or leave the overlap.
3. **[Try a near miss](../lab/?b=1.15).** The centers pass 15% farther apart than the
   sum of the radii. The model gives zero participants.

Can the outlines overlap with **zero** participants? Try a [grazing pass](../lab/?view=beam&b=0.95).
A narrow overlap can fall between the sampled centers. Choose **Resample positions**
in the nucleus settings, then **Apply** to test another arrangement.

[Switch to the side at closest approach](../lab/?t=0.5). Drag to rotate the view.
Move the time slider forward and back. We keep the midpoint centered and the paths straight. At closest approach
we shrink the gold markers to reveal the cut faces. This is a drawing convention.
The model keeps counting those nucleons. It does not calculate where they scatter.
Select a marker to follow it, or open the count and choose **Only spectators**.
Drag to rotate, Shift-drag to pan and scroll or pinch to zoom in the side view.
Select the curved arrow to reset the camera. Copy the page address to share the same
sample, aim and clock setting.

Choose **ISS wall** to scrub through a separate simulated event. The projection shows
the incoming iron nucleus and selected products of the first nuclear reaction. Depth
is flattened, so two paths can appear to cross without the particles interacting.
Between recorded positions, each marker moves along a straight segment.

## Can a near miss change direction?

Both nuclei are positively charged. They repel each other even when the outlines miss.
The displayed angle estimates this **Coulomb deflection** for the projectile only.
At 1 GeV/n and an offset of 1.15×, the iron example gives about 0.071°. We leave the
guides straight so you can measure the original offset.

For a small angle, integrate the sideways electric force along the straight path and
divide the resulting impulse by the incoming momentum. In radians the estimate is
`2 × 1.440 × Z₁ × Z₂ / (b × β × pc)`, with proton counts Z₁ and Z₂, b in fm,
speed β as a fraction of light speed, pc in MeV and the electric constant in MeV·fm.
It treats the nuclei as point charges, ignoring changes to the force during deflection.
It cannot rule out a nuclear reaction near the diffuse edges.

## What does the energy change?

The unit **GeV/n** means gigaelectronvolts per nucleon. It gives the kinetic energy of the incoming nucleus divided by its
number of protons and neutrons. At 1 GeV per nucleon, iron-56 carries 56 GeV in all.
It travels at about 87.6% of light speed. Change the energy while keeping the aim
and the nucleon positions fixed. The approach speed changes. The same nucleons
still lie in the path. In a real collision the probability of an interaction also
depends on energy. This model has no such probability calculation.

We calculate speed using relativistic kinetic energy and [isotope masses from NIST](https://physics.nist.gov/cgi-bin/Compositions/stand_alone.pl?ascii=ascii2&ele=&isotype=some).
We subtract electron masses to approximate a bare nucleus and neglect electron binding
energies. For easier comparison we keep drawing spheres, omitting the shortening along
the direction of flight that an observer in the target frame would infer.

The clock shows travel time as seen from the target. One yoctosecond (ys) is
10⁻²⁴ seconds. Zero marks the instant when the centers pass closest together.

## What comes out of the collision?

The lab illustrates the overlap idea behind **abrasion**, the stripping away of
part of a nucleus. The [LISE++ model guide](https://lise.frib.msu.edu/AA)
explains how physicists use that idea. Real nuclei have diffuse edges. A nucleon
in the overlap can pass through without interacting, and a remaining fragment can
carry enough energy to shed more particles.
The [Geant4 physics manual](https://geant4.web.cern.ch/documentation/dev/prm_html/PhysicsReferenceManual/hadronic/AbrasionAblation/index.html)
describes how more detailed models treat these stages.

You may hear this described as “shearing.” Here **abrasion** names the model for
removing nucleons in the overlap. **Ablation** describes further emissions as the
excited remnants cool. **Fragmentation** describes an outcome, the breakup of a
nucleus. A spray of tracks alone cannot tell us which mechanism produced it.

## How much should I trust the count?

The count is exact for the dots in this sample. Some hide behind others in projection.
The dots stand for protons and neutrons whose positions we sampled in a uniform sphere.
They are not measured positions or little solid balls inside real nuclei.
We approximate the radius in femtometers
as 1.2 times the cube root of the nucleon count. This is especially rough for light
nuclei. A random seed fixes the positions for repeatable comparisons. We space
centers at least 1 fm apart within each nucleus so you can distinguish them.
The marker sizes and colors are illustrative. Resampling explores sensitivity to the
positions, without giving experimental error bars.

The abrasion model stops at a geometric count. It cannot tell you which fragments will form or
how often a collision will occur. For a different experiment, [replay a 56 GeV iron
nucleus striking an aluminum wall](../collisions/?scene=wall&moment=impact). In that
[recorded Geant4 event](collisions.md), one fragment is magnesium-25. The lab’s aim
and seed have no effect on the replay.
