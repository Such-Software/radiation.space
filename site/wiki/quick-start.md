---
title: Using the explorers
nav: Using the explorers
summary: A short guide to the 3D explorer and the spectrum explorer, and to the one-file copies that work without a network.
status: draft
updated: 2026-11-15
---

## The 3D explorer

The [3D explorer](../) opens with a welcome card. **Take the tour** runs nine stops in about two
minutes: the heliosphere, the Parker spiral, galactic cosmic rays, Jovian electrons, the radiation
belts, the South Atlantic Anomaly, albedo neutrons, cosmic-ray access and a solar storm.

| To do this                | Do this                                                                                            |
| ------------------------- | -------------------------------------------------------------------------------------------------- |
| Orbit, zoom, pan          | Drag; scroll or pinch; right-drag                                                                  |
| Fly to a body             | Click a planet, its name or the top bar; keys `0` to `8`                                           |
| Move closer               | Double-click                                                                                       |
| See the dose somewhere    | Click empty space to drop a pin                                                                    |
| Put the probe on an orbit | Near Earth, click an orbit ring                                                                    |
| Follow a spacecraft       | Double-click its ring, or press `F`; `Esc` stops                                                   |
| Control time              | Top bar: play or pause (`Space`), slower and faster (`,` and `.`), "Now", click the date to set it |
| Take the tour             | `T`; arrow keys step, `Esc` leaves                                                                 |
| Hide the panels           | `H`                                                                                                |
| See every control         | `?`                                                                                                |

**Populations.** The left panel lists the populations in three groups: Heliosphere, Solar event
and Earth. Open a group and click an energy band to switch it on. The first time, a card explains
the population, flies to where it lives and gives its current numbers. Presets set layers and
camera together.

**Probe.** The right panel gives spectra at the focused body, on a chosen Earth orbit, or at a
pinned point. It uses the same model as the spectrum explorer.

**Dose here.** Click empty space to pin a point. The dose panel shows what a person and a silicon
chip would absorb there, bare and inside a spacecraft, split by particle type, on a ladder of
familiar reference doses. The [dose](dose.md) page explains how.

**Solar event.** In the Solar event group, pick a reference event, a flare class and a flare
site, then start the event. Photons, neutrons and protons leave the Sun at their true speeds on
the simulation clock.

**Near Earth.** Rest the cursor anywhere for the local L shell, belt flux and cosmic-ray cutoff.
The thin rings are seven reference orbits, from one like the Space Station's to a geostationary
transfer orbit.

What the tracers mean, and what they do not, is on the
[visual encoding](visual-encoding.md) page.

## The spectrum explorer

The [spectrum explorer](../explorer/) is a control rail and a set of readouts.

1. **Where.** An Earth orbit from the precomputed grid (13 altitudes by 5 inclinations, plus
   geostationary, Molniya and geostationary transfer), or a heliocentric distance.
2. **Solar cycle.** The modulation potential, the trapped-belt model, and which optional
   populations to include.
3. **Geomagnetic activity.** Kp, and whether the region above L = 5 counts as unshielded.
4. **Solar events.** A reference particle event, a flare class, solar neutrons.
5. **Inside a spacecraft.** An aluminum wall from 0.3 to 30 g/cm².

The readouts are a differential spectrum per species, the flux in energy bins you edit, a table
of nuclei above a threshold, and the notes that apply to your scenario. **Copy CSV** copies the
bin table.

## Without a network

Each explorer also comes as a single self-contained file. Save it, open it from disk, or send it
to someone; it needs no network and loads nothing.

- [3D explorer, one file](../download/radiation-space-3d.html)
- [Spectrum explorer, one file](../download/radiation-space-explorer.html)

## Scripted views

The 3D explorer reads its starting state from the address, which is useful for screenshots and
for linking to a particular view.

```
?preset=Radiation%20belts&focus=earth&dist=0.0009&az=200&el=12&pause=1
?event=sep2003_oct28&tau=7200      an event, two hours after onset
?tour=4                            open the tour at its fifth stop
?orbit=geo   ?follow=c_400_51.6    select a probe orbit; follow a spacecraft
?rate=3600   ?phi=550   ?t=2025-03-20
```
