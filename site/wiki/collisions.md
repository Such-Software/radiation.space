---
title: Follow a cosmic ray
nav: Cosmic ray collisions
summary: Step through two simulated collisions, from an iron nucleus striking aluminum to a shower of particles in the air.
status: stable
updated: 2026-12-13
---

## One particle goes in. What comes out?

[Open the replay](../collisions/) or [download the standalone viewer](../download/radiation-space-collisions.html).
Play moves the camera with the incoming particle. Drag the timeline or scroll in either direction to see
where each track begins. Drag the scene to look around. The gold tick marks the first collision in which
the incoming nucleus breaks up or makes new particles.

A bright point marks a moving particle. It leaves a trail so you can follow its path back to its parent.
Select the **i** button to see the color key or highlight one family. Colors identify particles. Light,
line widths, stars and the view of Earth are illustrations.

## A wall between you and space

Choose **ISS wall**. A bare iron nucleus arrives with 56 gigaelectronvolts (GeV) of kinetic energy.
Its flight starts 30 cm above the middle of a 2 cm aluminum sheet. Imagine sitting on the other side.

- At **1.10 ns**, the iron starts to enter the metal. A nanosecond is a billionth of a second.
  Electrons come loose before the iron hits an aluminum nucleus.
- At **1.155 ns**, about two thirds of the way through, the iron breaks up.
  Choose **Trace fragments** to pick out four products. The heavy purple fragment moving almost straight
  ahead is magnesium. The gold track belongs to an alpha particle, the nucleus of a helium atom.
  The red and cream tracks follow a proton and a neutron.
- By **4 ns**, 49 different particle tracks have crossed the lower face of the metal into the cabin air.
  The counter at the bottom includes tracks on both sides of the wall and inside it.

Those 49 crossings belong to one particular collision. A particle crossing the wall may miss you entirely.
Even if it reaches you, the [dose](dose.md) depends on how much energy it leaves behind.
The real Station has different amounts of [shielding](shielding.md) in different directions.

## Light turns into matter

Choose **Atmosphere**, then **Trace pair production**. On a phone, look under **i**.
The clock now reads microseconds (µs), each a millionth of a second.

- A proton starts 40 km up. At **47.95 µs**, it strikes an air nucleus at an altitude of 25.6 km.
  One of the new particles, a neutral pion, almost immediately decays into two photons.
- At **52.62 µs**, one photon disappears. An electron and a positron start at that same point.
  A positron is the electron's antimatter partner. It has the same mass and the opposite electric charge.
  This is pair production.
- At **77.49 µs**, the positron meets an electron. They annihilate. Follow the two new photons
  flying on from that point. The positron was moving when it met the electron.

Choose **Atmosphere** again and highlight **Muons**. Two positive muons make it all the way to sea
level. Their landing points are 3.62 km apart. The replay widens the shower three times horizontally
and the pair close-up twelve times. Clear **width** to see the same scale on all axes.

## What the replay keeps

We recorded two individual events with Geant4 11.4.1 [@geant4_2016], using the
[FTFP_BERT physics list](https://geant4.web.cern.ch/documentation/pipelines/master/plg_html/PhysicsListGuide/reference_PL/FTFP_BERT.html).
The air column has 80 horizontal layers following the
[U.S. Standard Atmosphere](https://ntrs.nasa.gov/citations/19770009539).
The spacecraft example uses a flat aluminum slab with air below it.

For clarity, the wall replay keeps tracks with at least 1 mm of net displacement.
The air replay keeps particles starting with at least 15 MeV of kinetic energy and omits neutrinos.
Both keep ancestors of selected particles. The viewer connects saved positions between steps.
The [wall event](../events/wall.json) and [air event](../events/atmosphere.json) include the
times, coordinates, parent IDs and simulation settings. The two examples illustrate possible outcomes.
The site's [shielding calculations](shielding.md) use separate simulations averaged over many particles.
