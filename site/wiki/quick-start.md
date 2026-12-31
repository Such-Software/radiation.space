---
title: Using the explorers
nav: Using the explorers
summary: A reproducible comparison of orbit averages, point samples and energy spectra, with controls and offline files.
status: draft
updated: 2026-12-15
---

## Orbit average and point sample

An estimate for the Space Station can describe the entire orbit or a single point along
it. The difference matters most where the orbit crosses the [South Atlantic Anomaly](radiation-belts.md).
Here we vary the sampling location while keeping the radiation and shielding settings fixed.

1. [Follow the ISS](../?v=2&f=iss) and select **Probe**. The spacecraft marker gives
   the reference orbit average. Open **Dose & spectra** and choose **Save reading**.
2. Select nearby space to place the marker at one location. Read the same threshold
   again. Moving the marker changes the local magnetic field and can change the
   contribution from trapped protons.
3. Read each ratio as the current flux divided by the saved flux at the same threshold.
   The bars scale to the largest current flux. The two proton thresholds overlap.
   Adding those rows would count the higher-energy protons twice.
4. Check the shielding recorded for each flux and dose. The dose calculation can use a different
   wall from the flux calculation. **Clear comparison** removes the reference. **Done** ends the session.

The **Dose** tab integrates the estimated crew dose equivalent over the selected duration.
Under steady conditions, doubling the duration doubles the dose. The **Spectra** tab
reports [flux](reading-the-numbers.md#flux) with its own shielding control. The integral
above 10 MeV already includes protons above 100 MeV. Subtracting the latter isolates
the intervening energy band.

## Event peak and travel time

During a [simulated solar storm](../?watch=storm), **Probe** pauses the scene.
Select the Sun or a loop to identify it. After the camera pulls back, compare light
travel time near Earth with a location halfway to the Sun. One astronomical unit
(AU) is approximately the Earth–Sun distance. Below 0.3 AU the explorer withholds
the local flux estimate.

The peak flux describes the maximum of the reference event. The moving markers show
[particle propagation](visual-encoding.md#encoding-rules). The number visible in a frame
cannot recover the event's peak intensity. For a measured time series, use the
[October 2003 replay](live-space-weather.md#the-october-2003-event).

## 3D explorer

The [3D explorer](../) starts with the clock running in real time. The Now card identifies
the available [space weather observations](live-space-weather.md). The first visit
begins at the Sun and moves toward Earth. Click, scroll or press a key to take control.
The guided tour introduces the timeline, particle layers and dose calculation. At each
stop the other populations dim so the selected population remains distinguishable.

Under **Display**, Highlights periodically emphasizes one visible population and Glow
brightens dense regions. A device with low rendering performance can disable glow
automatically. Reduced motion suppresses the opening flight and idle highlights.

| Action              | Control                                                                                                   |
| ------------------- | --------------------------------------------------------------------------------------------------------- |
| Orbit, zoom, pan    | Drag; scroll or pinch; right-drag                                                                         |
| Fly to a body       | Click a planet, its label or the top bar; keys `0` to `9`                                                 |
| Approach            | Double-click                                                                                              |
| Dose at a point     | Choose **Probe** or press `P`, then tap a location                                                        |
| Set the probe orbit | Near Earth, click an orbit ring                                                                           |
| Follow a spacecraft | Double-click its ring, or `F`; `Esc` stops                                                                |
| Simulation clock    | The timeline: play or pause (`Space`), the speed menu (`,` and `.`), Go live (`L`), the date (time panel) |
| Guided tour         | `T`, or More; arrow keys step, `Esc` exits                                                                |
| Share this view     | Share at the top right (in the Now header on a phone), or `S`                                             |
| Hide panels         | `H`                                                                                                       |
| Control reference   | `?`                                                                                                       |

### Spacecraft positions and time

The spacecraft menu lists Voyager 1 and 2, New Horizons and Pioneer 10 and 11 on
JPL Horizons trajectories [@jpl_horizons]. [Voyager 1](../?v=2&f=voyager1) provides
an example of distance, one-way light time and speed. **Cruise** advances one day
per second.

For the Voyagers, we assign the heliospheric region using measured crossings of
the termination shock and heliopause [@stone_2005] [@stone_2008] [@stone_2013]
[@stone_2019]. For the other probes we assume boundaries at 90 and 122 AU.
Spacecraft icons are schematic. The lunar position comes from a low-precision
series (about 0.3°). At the Moon we calculate
the dose [on the surface and under soil](lunar-surface.md).

The timeline distinguishes **Live**, **Recorded** and **Modeled** conditions.
A pause retains live status for ten minutes. Resuming during that interval
returns to the present. Select the date for measurement tracks, replay controls
and simulated events. The clock accepts dates from 1800 to 2050. [Archive coverage](live-space-weather.md#replays)
varies by instrument.

### Layers and sampling

**Layers.** The Layers button at the top right opens Views (presets that set the populations and
the camera together) and the populations, grouped as Heliosphere, Solar event and Earth. Each
energy band is a toggle. On first activation a card describes the population and moves the camera
to it. Display, folded at the bottom, holds the scene options. The row at the bottom left names
the populations shown; "Legend" opens their bands and fluxes.

**Dose and spectra.** Choose **Dose & spectra** on a Probe reading to inspect that location.
You can also open the panel with `D`. Its head names the place: an Earth orbit (with the seven reference orbits
to choose from and Follow), a pinned point, or the focused body. The Dose tab gives the dose to a
person and to a silicon chip, unshielded and behind a spacecraft wall, by particle type, against a
scale of reference doses; on the Space Station orbit it sets the model beside the DOSIS
measurements [@berger_2016]. The Spectra tab gives the spectra, from the same model as the
spectrum explorer; near Earth it uses the Kp NOAA measures while the view is live. See
[dose](dose.md).

**Simulated storms.** [Watch a solar storm](../?watch=storm) or choose **More → Watch a solar storm**.
The camera moves in toward a region of strong magnetic activity. The opening compresses
hours of changes into seconds. Its colors illustrate how hot loops can vary in extreme
ultraviolet light before a flare, as seen in
[NASA observations](https://science.nasa.gov/science-research/heliophysics/nasa-solar-observatory-sees-coronal-loops-flicker-before-big-flares/).
This scene illustrates a possible sequence. It cannot predict a flare.

At the burst, the simulation clock starts. Watch light race ahead of neutrons and
charged particles as the view widens. Drag to take over the camera or choose **Skip**
for the wide view. The time panel also offers historical events. To keep the camera
where it is, choose **Simulate a solar event here** in the Dose tab.

**Near Earth.** Press and hold empty space to sample the model on the plane through
Earth's center facing the camera. The reading gives altitude and, inside the modeled
belts, the local L shell, trapped flux and proton cutoff. Seven rings mark the reference orbits, from a Space Station orbit
to geostationary transfer. The magnetopause and the bow shock are drawn on the side facing the
Sun; the label at the magnetopause's nose gives its distance in Earth radii, with "live" while the
solar wind measured at L1 sets it.

**Sharing a comparison.** Select **This moment** to preserve the clock time or
**Live** to use current conditions when the link opens. Include the camera, place
and layers when comparing positions. On phones, **More → Share options** opens
the detailed controls. A saved image records the rendered view. For numerical
analysis use the spectrum CSV described below.

**On a phone.** The tab bar holds Layers, Places, Probe, Dose and More. Places has the bodies, the
deep-space probes with their distance in light hours, the reference orbits with Follow, and Fly
to Mars. A sheet opens at half height above the timeline; drag its head up for the full height or
down to close it, and Back closes it too. Turned on its side, the phone shows the sheets as a
panel on the right.

The mapping from intensity to tracers is described in [visual encoding](visual-encoding.md).

## Spectrum explorer

The [spectrum explorer](../explorer/) opens on protons in the ISS orbit. Choose the particle
name above the graph to switch species. On a phone, **Settings** takes you to the controls
and **Back to chart** returns to the plot.

- **Location** selects an orbit or a distance from the Sun. Change the aluminum shielding
  to compare incident radiation with the spectrum inside a wall.
- **Solar events** adds energetic particles, flare photons or solar neutrons.
- **Advanced settings** controls the solar cycle, trapped radiation and geomagnetic activity.

Trace a curve to see which source contributes the largest share of the visible flux at that
energy. **Total flux** adds up the contributions across an energy range. Open **Compare
energy ranges** to set the boundaries yourself, or **Model assumptions** to check the limits
of the calculation.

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
Hovering or focusing a row of the bin table shades its bin in the chart. With **Total over the event** selected
the event lines are read on the right axis, which has its own range and its own legend group,
because they are in cm⁻² MeV⁻¹, not per second; the left axis keeps the rates. **Peak** is
not offered for the two 1989 events, which have no peak on record.

### Exporting a spectrum

The download control saves a labeled chart or a CSV of each component on the model's
energy grid. **Copy CSV** exports the bin table, which contains integrated values
rather than differential samples. Include the units, species, orbit or distance,
event mode, solar conditions and wall depth with any comparison. The address
keeps the whole scenario: species, place, wall, solar events, settings and hidden curves. For example, the [iron tab](../explorer/?sp=Fe)
uses energy per nucleon, while the [proton tab](../explorer/?sp=H) uses energy per proton.

## Nuclear collision lab

The [collision lab](../lab/) opens in **Reactions**. The arrows step through
128 reactions for the selected beam. Choose **Event** to browse the sample by product count. [Pause at the reaction](../lab/?mode=events&run=Fe56-1&event=1&frame=lab&view=side&t=0.28)
or [inspect the outgoing particles](../lab/?mode=events&run=Fe56-1&event=1&frame=lab&view=side&t=1).
The parameter `t` measures progress through the animation from 0 to 1.
The reaction occurs at 0.28. At a fixed point in the expansion,
distance from the vertex in three dimensions represents speed. Rotate the view
to check for motion toward the camera.

In **Analyze**, **Yields** summarizes all 128 reactions for the beam setting.
**Balance** and **Products** describe the selected event. The [reaction methods](reactions.md)
include a worked example and the data download.

Select [Near miss](../lab/?mode=geometry&b=1.15&view=side&play=1) to see the two positive nuclei repel.
The dashed lines show where they would go without that force. Select **?** and **Show true bend** to remove the magnification.
**Reactions** returns to the event you left.

For contact, open **Experiment** and choose [Grazing contact](../lab/?mode=geometry&view=beam&b=0.8), **Abrasion** or **Head-on**.
These views look down the incoming beam.
Change the impact parameter to vary the [projected overlap](lab.md). To follow
particles through material after a reaction, use [Cosmic ray collisions](../collisions/)
and its [transport guide](collisions.md).

## Offline copies

Each explorer is also available as a single self-contained HTML file that requires no network
connection.

- [3D explorer, one file](../download/radiation-space-3d.html)
- [Nuclear collision lab, one file](../download/radiation-space-lab.html)
- [Cosmic ray collisions, one file](../download/radiation-space-collisions.html)
- [Spectrum explorer, one file](../download/radiation-space-explorer.html)

## Links to a view

The address bar of the 3D explorer follows the view: copy it to share what is on screen. Moving
to another body, following an orbit, going live or setting the time adds a step to the browser's
history, so Back returns to the view before. A link without a time opens live, on whatever is
happening when it is opened; a link with a time opens at that moment, paused, or playing when it
also has a rate.

```
?v=2&l=belts&c=21re_200_12                  the radiation belts, close in
?v=2&t=20031028T1110Z&r=3600&f=sun&l=inner  28 October 2003 around the Sun, at 1 h/s
?v=2&t=20261122T1840Z&r=300&e=2003oct28_X17_W60_7200   a simulated event, two hours after onset
?v=2&tour=5                                 the tour at its fifth stop
?v=2&f=iss   ?v=2&f=voyager1                follow the ISS orbit; open on a probe
?v=2&o=geo&u=dose                           the probe on the geostationary orbit, Dose tab open
?v=2&k=phi550_smax                          solar modulation 550 MV, belts at solar maximum
?nohl=1   ?glow=0                           without idle highlights; without glow (any link)
```

The keys: `t` moment (UTC), `r` clock rate, `p=1` paused, `f` focus (a body, a probe, an orbit to
follow), `c` camera (distance in Earth radii or AU, azimuth, elevation), `o` probe orbit, `l`
populations (a preset, then rows added as `<row><bands>` or removed as `~<row>`), `d` display
switches, `k` conditions, `e` simulated event, `pin` pinned point, `u` open panel, `tour` stop and
`s` population card.

Links written before this format keep working, and the address bar rewrites them once in the new
form:

```
?preset=Radiation%20belts&focus=earth&dist=0.0009&az=200&el=12&pause=1
?event=sep2003_oct28&tau=7200      an event, two hours after onset
?tour=4                            open the tour at the stop it named then (Electrons from Jupiter)
?focus=iss   ?focus=voyager1       follow an orbit by name; open on a probe
?orbit=geo   ?follow=c_400_51.6    select a probe orbit; follow a spacecraft
?rate=3600   ?phi=550   ?t=2025-03-20
```
