---
title: Particle transport in air and aluminum
nav: Cosmic ray collisions
summary: Compare four incoming particles in air and aluminum. Follow a single track, rewind a collision or watch an entire shower.
status: stable
updated: 2026-12-14
card: og-collisions
card_alt: A cosmic ray striking a spacecraft wall
---

## Event selection and playback

[Open the replay](../collisions/) or [download the standalone viewer](../download/radiation-space-collisions.html).

Choose **ISS wall** or **Atmosphere**. Pick Iron-56, Proton, Helium-4 or Gamma ray to
start a replay. If you prefer reduced motion, press **Play** when ready.
Each bright point follows one particle. We extend the incoming trail to the edge
of the view to show the arrival direction. The simulation begins at time zero,
after the illustrated approach.

The colored line connects the name of a process to the spot where it happens.
Choose the name to pause for an explanation. From there, choose a particle to follow.

- **Follow a track.** While paused, hover to see its name and initial energy. For particles with mass, the display gives kinetic energy.
  Tap a track or choose **Explore a track** to see its history. The brightest line is the
  selected particle. Its ancestors appear above it in the list, its children indented below.
  Choose a row to jump to its birth. **Replay chain** follows the path from the incoming
  particle, slowing near each birth. Tap empty space to close. **Legend** highlights a family.
- **Rewind a collision.** Drag the timeline in either direction. The gold tick marks a
  nuclear reaction or electron–positron pair production.
- **Look closer.** Drag to orbit. Scroll or pinch to zoom. The air view widens the shower
  three times horizontally, or twelve times in the pair close-up. Clear **width** to see
  the same scale on all axes. Moving the camera keeps your framing during playback.
  The curved arrow restores the automatic camera.

## Pair production in aluminum

Select the [gamma-ray event](../collisions/?scene=wall&particle=gamma). One photon
disappears near the front face of the metal. An electron and a positron start there,
almost side by side. This is **pair production**. Near a nucleus, the photon's energy
supplies the mass and motion of the pair. The nucleus recoils. The two tracks can
look like one at this scale. Choose **Pair production** for a diagram with the tracks
spread apart, then follow each simulated track separately.

### Energy balance

The incoming gamma ray carries **56,000 MeV**. In this replay, the electron leaves with
45,827.416 MeV of kinetic energy and the positron with 10,171.562 MeV. Subtract both
from the photon energy. To the precision shown, **1.022 MeV** remains.

That is the pair’s **rest energy**. Each particle has mass even when stationary, and
**E = mc²** gives the energy equivalent of that mass, about 0.511 MeV apiece.
The nearby nucleus takes up momentum and a little energy as it recoils. That puts the
[threshold for pair production](https://www-pub.iaea.org/MTCD/Publications/PDF/Pub1617web-1294055.pdf#page=69)
slightly above the pair’s rest energy. Below threshold, a photon cannot make this pair.

## Comparison at fixed kinetic energy

Select [helium-4 in air](../collisions/?scene=atmosphere&particle=alpha).
Three negative muons reach sea level in the displayed tracks. Switch to a gamma ray.
In that replay no displayed track reaches the ground before the clock stops.

The incoming particle carries 56 gigaelectronvolts (GeV) of kinetic energy at the wall
or 80 GeV in air. The mass of the particle changes what that means for its speed.
At the wall the proton has the full 56 GeV to itself. Divide the same energy among
the two protons and two neutrons in helium-4 and you get 14 GeV each. Iron-56 has just
1 GeV per proton or neutron on average.

## Iron fragmentation in aluminum

Choose **ISS wall** and **Iron-56**. A bare iron nucleus arrives with 56 GeV of kinetic energy.
That works out to about 262,684,000 meters per second, or 87.6% of light speed.
Its flight starts 30 cm above the middle of a 2 cm aluminum sheet.

- At **1.10 ns**, the iron starts to enter the metal. A nanosecond is a billionth of a second.
  The iron nucleus **ionizes** aluminum atoms, ejecting electrons before the first nuclear reaction.
- At **1.155 ns**, about two thirds of the way through, a collision with aluminum-27 causes **nuclear fragmentation**.
  Choose **Trace fragments** to pick out four products. The heavy purple fragment moving almost straight
  ahead is magnesium-25. The gold track belongs to an alpha particle, the nucleus of a helium atom.
  The red and cream tracks follow a proton and a neutron.
- By **4 ns**, 49 different particle tracks have crossed the lower face of the metal into the cabin air.
  The counter at the bottom includes tracks on both sides of the wall and inside it.

Those 49 crossings belong to one particular collision. A particle crossing the wall may miss you entirely.
Even if it reaches you, the [dose](dose.md) depends on how much energy it leaves behind.
The real Station has different amounts of [shielding](shielding.md) in different directions.

### Reaction products and geometry

We count 354 secondary tracks before the nuclear reaction and 38 direct products
at the reaction vertex. These include 13 protons, eight neutrons, three negative
pions, five photons, two deuterons, two tritons, three alpha particles,
nitrogen-15 and magnesium-25. The fragments and free nucleons carry 83 units
of baryon number. Including the negative pions, the net charge is +39 in
units of the proton charge. Subtracting the incoming iron (56, +26) gives
the target (27, +13), aluminum-27.

[Look down the beam](../lab/?mode=geometry&view=beam) and move the iron off center. The
[nuclear collision lab](lab.md) lets you change the overlap and count the protons
and neutrons in its path. The replay above shows one separate Geant4 simulation.

For a comparison across many primary collisions, [inspect the reaction sample](../lab/?mode=events).
The [sampling method and data](reactions.md) count products at the first inelastic
interaction. Compare those counts with the 38 direct products above. The 49 wall
crossings depend on subsequent transport through the material.

## Pion production and decay in air

Choose **Atmosphere** and **Proton**, then **Trace pair production** in **Legend**.
The clock now reads microseconds (µs), each a millionth of a second.

- A proton starts 40 km up. At **47.95 µs**, it strikes a nitrogen-14 nucleus at an altitude of 25.6 km.
  This is an **inelastic collision**. Some kinetic energy supplies the rest mass of new particles.
  Of the 20 outgoing particles, 12 are short-lived particles called **pions**. Six have no electric charge.
  Watch one of those neutral pions decay into two gamma rays.
- At **52.62 µs**, one photon disappears. An electron and a positron start at that same point.
  A positron is the electron's antimatter partner. It has the same mass and the opposite electric charge.
  This is pair production.
- At **77.49 µs**, the positron meets an electron. They annihilate. Follow the two new photons
  flying on from that point. The particles’ rest energy and kinetic energy leave as light.
  If both particles were at rest, each photon would carry about 0.511 MeV. Here the positron
  was moving, and the two photons carry about 305 MeV and 294 MeV.

Highlight **Muons**. Two positive muons make it all the way to sea level. Their landing points
are 3.62 km apart.

[Follow the positron](../collisions/?scene=atmosphere&particle=proton&track=5901)
to see the whole chain. The photon numbers distinguish different tracks of the same kind.

## Secondary counts and displayed tracks

The first reaction produces 12 pions, two kaons, two protons, a neutron and three alpha particles. Their interactions and decays feed the shower.
By 137 µs the simulation has created **48,678** new particles. The counter keeps counting
each birth even after a particle stops or disappears. The incoming proton is excluded.

The second counter shows how many paths we kept for drawing. Here we kept the proton
and 1,640 of those new particles. The iron example creates 2,447 particles by 4 ns,
with 331 new tracks shown alongside the iron. The other six events show track counts only.

The [air tally](../tallies/atmosphere.json) and [wall tally](../tallies/wall.json)
include every secondary Geant4 explicitly produced within each replay window.
The model handles some energy loss continuously, so the count does not include every
electron displaced from an atom. We identified each target nucleus by adding up the
charge and baryon number of the immediate products and subtracting the incoming particle.

## Transport settings and rendering

We recorded eight individual events with Geant4 11.4.1 [@geant4_2016], using the
[FTFP_BERT physics list](https://geant4.web.cern.ch/documentation/pipelines/master/plg_html/PhysicsListGuide/reference_PL/FTFP_BERT.html).
The air column has 80 horizontal layers following the
[U.S. Standard Atmosphere](https://ntrs.nasa.gov/citations/19770009539).
The spacecraft simulation uses a flat aluminum slab with air below it. The cabin interior,
Earth, trail colors, glow and the approach before the clock reaches zero are illustrations.

For clarity, the wall replay keeps tracks with at least 1 mm of net displacement.
The air replay keeps particles starting with at least 15 MeV of kinetic energy and omits neutrinos.
Both keep the ancestry of selected particles. The viewer connects saved positions between steps.

### Download the tracks

Each JSON file includes the times, positions, parent IDs and simulation settings.

| Target           | Iron-56                                | Proton                               | Helium-4                                  | Gamma ray                                 |
| ---------------- | -------------------------------------- | ------------------------------------ | ----------------------------------------- | ----------------------------------------- |
| Aluminum, 56 GeV | [Iron](../events/wall.json)            | [Proton](../events/wall-proton.json) | [Helium](../events/wall-alpha.json)       | [Photon](../events/wall-gamma.json)       |
| Air, 80 GeV      | [Iron](../events/atmosphere-Fe56.json) | [Proton](../events/atmosphere.json)  | [Helium](../events/atmosphere-alpha.json) | [Photon](../events/atmosphere-gamma.json) |

We selected examples to show what can happen. The site's [shielding calculations](shielding.md)
average over many particles to estimate the effects of different wall thicknesses.
