---
title: Using the explorers
nav: Using the explorers
summary: Controls of the 3D explorer and the spectrum explorer, and the self-contained offline copies.
status: draft
updated: 2026-11-22
---

## 3D explorer

The [3D explorer](../) opens live, at the present in real time with measured
[space weather](live-space-weather.md), showing every steady population at one band each. A first
visit starts on the Sun and flies in to Earth's radiation belts; any click, scroll or key takes
over. The guided tour has eleven stops, about two minutes in total: the heliosphere, the solar
wind and Parker spiral, galactic cosmic rays, Voyager 1, Jovian electrons, the radiation belts,
cosmic-ray access and albedo neutrons, a solar particle event, the probe and dose, and today's
space weather. At each stop the other populations stay in view, dimmed, and the stop's own
population steps forward.

**Highlights and glow.** While nobody touches anything, one population in view now and then steps
forward for a few seconds with its name; clicking the name opens its card. Hovering a name in the
legend does the same on demand. A bloom makes dense particles glow; a device that cannot keep up
turns it off by itself. Both are switches under Display, and reduced-motion settings stop the
highlights and the opening flight.

| Action              | Control                                                                               |
| ------------------- | ------------------------------------------------------------------------------------- |
| Orbit, zoom, pan    | Drag; scroll or pinch; right-drag                                                     |
| Fly to a body       | Click a planet, its label or the top bar; keys `0` to `9`                             |
| Approach            | Double-click                                                                          |
| Dose at a point     | Click empty space to place a pin                                                      |
| Set the probe orbit | Near Earth, click an orbit ring                                                       |
| Follow a spacecraft | Double-click its ring, or `F`; `Esc` stops                                            |
| Simulation clock    | Top bar: play or pause (`Space`), slower and faster (`,` and `.`), "Live", date field |
| Guided tour         | `T`; arrow keys step, `Esc` exits                                                     |
| Hide panels         | `H`                                                                                   |
| Control reference   | `?`                                                                                   |

**Deep-space probes.** The last button of the top bar lists Voyager 1 and 2, New Horizons and
Pioneer 10 and 11, on their JPL Horizons trajectories [@jpl_horizons]. In focus, a probe shows its
distance from the Sun and from Earth, the one-way light time, its speed and its region of the
heliosphere; Cruise runs the clock at one day per second. Where Voyager crossed the termination
shock and the heliopause, the measured dates and distances decide the region [@stone_2005]
[@stone_2008] [@stone_2013] [@stone_2019]; for the other probes the model's 90 and 122 AU do,
which are not measurements in those directions. The probe icon is schematic and not to scale. The
Moon is placed by a low-precision lunar series (about 0.3°); its own effect on the radiation is not
modeled yet.

**Populations.** The left panel groups populations as Heliosphere, Solar event and Earth. Each
energy band is a toggle. On first activation a card describes the population and moves the camera
to it. Presets set layers and camera together.

**Probe.** The right panel gives spectra at the focused body, on a selected Earth orbit, or at a
pinned point, using the same model as the spectrum explorer.

**Dose.** A pin opens the dose panel: dose to a person and to a silicon chip, unshielded and
behind a spacecraft wall, by particle type, against a scale of reference doses. See
[dose](dose.md).

**Solar event.** The Solar event group selects a reference event, a flare class and a flare site.
Photons, neutrons and protons then propagate from the Sun at their physical speeds on the
simulation clock.

**Near Earth.** A cursor readout gives the local L shell, trapped flux and cosmic-ray cutoff.
Seven rings mark the reference orbits, from a Space Station orbit to geostationary transfer.

The mapping from intensity to tracers is described in [visual encoding](visual-encoding.md).

## Spectrum explorer

The [spectrum explorer](../explorer/) has five control groups:

1. **Location.** An Earth orbit from the precomputed grid (13 altitudes by 5 inclinations, plus
   geostationary, Molniya and geostationary transfer), or a heliocentric distance.
2. **Solar cycle.** Modulation potential, trapped-belt model, optional populations.
3. **Geomagnetic activity.** Kp, and whether L > 5 is treated as unshielded.
4. **Solar events.** Reference particle event, flare class, solar neutrons.
5. **Shielding.** Aluminum wall from 0.3 to 100 g/cm².

Outputs are the differential spectrum per species, fluxes in editable energy bins, a table of
nuclei above a threshold, and the caveats for the scenario. On a phone the results come first;
"Change scenario" jumps to the controls and "Show the results" jumps back.

**Reading the chart.**

| Action                  | Mouse                                                       | Touch                                                   |
| ----------------------- | ----------------------------------------------------------- | ------------------------------------------------------- |
| Read values             | Hover; every visible line is read at that energy            | Tap; the values appear in the legend                    |
| Move along the spectrum | Move the pointer                                            | Drag sideways after a tap                               |
| Zoom                    | Drag a box; a flat drag zooms energy only                   | Zoom in, Zoom out above the legend                      |
| Back to the full view   | Double-click, or Reset zoom                                 | Reset                                                   |
| Hide a line             | Click its legend entry; click twice quickly to show only it | Tap its legend entry; tap twice quickly to show only it |

On a keyboard, focus the chart and use the arrow keys (Shift for a decade), + and - to zoom, 0 to
reset. A vertical swipe over the chart scrolls the page and a pinch zooms the page, as elsewhere.
Hovering or focusing a row of the bin table shades its bin in the chart. In "Event fluence" mode
the event lines have their own legend group and axis title on the right, because they are in
cm⁻² MeV⁻¹, not per second.

**Saving.** The download button beside the species tabs saves the chart as an image (title,
scenario, legend and date) or the spectrum as CSV: every component on the model's energy grid,
with the unit of each column. "Copy CSV" copies the bin table, or saves it as a file where the
clipboard is not available. The address keeps the species tab and the lines you hid, so a copied
link opens the same view.

## Offline copies

Each explorer is also available as a single self-contained HTML file that requires no network
connection.

- [3D explorer, one file](../download/radiation-space-3d.html)
- [Spectrum explorer, one file](../download/radiation-space-explorer.html)

## Scripted views

The 3D explorer reads its initial state from URL parameters.

```
?preset=Radiation%20belts&focus=earth&dist=0.0009&az=200&el=12&pause=1
?event=sep2003_oct28&tau=7200      an event, two hours after onset
?tour=4                            open the tour at its fifth stop
?focus=iss   ?focus=voyager1       follow an orbit by name; open on a probe
?glow=0   ?nohl=1                  start without glow; without highlights
?orbit=geo   ?follow=c_400_51.6    select a probe orbit; follow a spacecraft
?rate=3600   ?phi=550   ?t=2025-03-20
```
