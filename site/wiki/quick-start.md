---
title: Using the explorers
nav: Using the explorers
summary: Controls of the 3D explorer and the spectrum explorer, and the self-contained offline copies.
status: draft
updated: 2026-12-13
---

## Try Probe first

[Follow the ISS](../?v=2&f=iss). Choose **Probe**. The marker on the spacecraft shows
an average over the ISS orbit. Tap nearby space to sample a single location instead.
Tap again to move the marker. **Dose & spectra** keeps the panel open as you sample.
**Done** returns to navigation.

- **Total dose** is the estimated crew dose equivalent over the selected time behind the
  indicated shielding. Change the duration in **Dose**. Under steady conditions, doubling
  the duration doubles the dose.
- **Flux** counts arrivals per square centimeter per second above each energy threshold.
  Protons above 100 MeV also count toward the 10 MeV total. Adding those two numbers would
  count the fastest protons twice. The **Spectra** tab has its own shielding control, so you
  can compare the incident flux outside the ISS with the crew dose inside.

In [the solar storm](../?watch=storm), choose **Probe** to pause the action.
Select the Sun or a loop to identify it. Once the camera pulls back, sample space
between the Sun and Earth. One astronomical unit (AU) is roughly the Earth–Sun
distance. Inside 0.3 AU the model is too uncertain for a local flux reading.

The storm peak estimates how many particles cross an area per second at the height
of the reference event. The animation shows how different particles travel. Counting
dots on the screen will give a different number.

## 3D explorer

The [3D explorer](../) opens live, at the present in real time with measured
[space weather](live-space-weather.md), showing every steady population at one band each. A first
visit starts on the Sun and flies in to Earth's radiation belts; a later visit opens at Earth with
a short move in. Any click, scroll or key takes over. Until you dismiss it, a line above the
timeline says how to move around and offers the tour. The guided tour has eleven stops, about two
minutes in total, and starts with the present: today's space weather and the timeline, then the
heliosphere, the solar wind and Parker spiral, galactic cosmic rays, Voyager 1, Jovian electrons,
the radiation belts and the magnetopause, cosmic-ray access and albedo neutrons, a solar particle
event, and dose and spectra. At each stop the other populations stay in view, dimmed, and the
stop's own population steps forward. When the tour ends, the display switches are yours again.

**Highlights and glow.** While nobody touches anything, one population in view now and then steps
forward for a few seconds with its name; clicking the name opens its card. Hovering a name in the
legend does the same on demand. A bloom makes dense particles glow; a device that cannot keep up
turns it off by itself. Both are switches under Display, and reduced-motion settings stop the
highlights and the opening flight.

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

**Deep-space probes.** The last button of the top bar lists Voyager 1 and 2, New Horizons and
Pioneer 10 and 11, on their JPL Horizons trajectories [@jpl_horizons]. In focus, a probe shows its
distance from the Sun and from Earth, the one-way light time, its speed and its region of the
heliosphere; Cruise runs the clock at one day per second. Where Voyager crossed the termination
shock and the heliopause, the measured dates and distances decide the region [@stone_2005]
[@stone_2008] [@stone_2013] [@stone_2019]; for the other probes the model's 90 and 122 AU do,
which are not measurements in those directions. The probe icon is schematic and not to scale. The
Moon is placed by a low-precision lunar series (about 0.3°); its own effect on the radiation is not
modeled yet.

**The timeline.** The bar at the bottom holds the clock. "Live" is the present at real time; a
pause stops the scene and keeps the view live for ten minutes, and play returns to the present.
Anywhere else the bar says "Recorded" (this site has measurements for that time, and the Now card
shows them as they were) or "Modeled" (before our record, in a gap of every feed or in the future),
with "Go live" beside it. The speed menu runs from real time to five days per second. The date
opens the time panel: the record of protons, X-rays, Kp and the solar wind over 24 h, 7 d, 30 d or
all of it, with its storms marked; drag along it to set the clock (the right end is live), or
Replay a storm from the list. Below are the simulated storms and any date from 1800 to 2050. See
[live space weather](live-space-weather.md#replays).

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

**Share.** Share opens the choices: Live (the link opens on whatever is happening when it is
opened) or This moment (the time on the clock, paused), with or without the camera, place and
layers, then Copy link or Save image. On a phone Share goes straight to the system share sheet,
with words that carry their time ("Space weather at 18:31 UTC, 22 Nov 2026: quiet."); More ›
Share options opens the same choices. Links are always on radiation.space.

**On a phone.** The tab bar holds Layers, Places, Probe, Dose and More. Places has the bodies, the
deep-space probes with their distance in light hours, the reference orbits with Follow, and Fly
to Mars. A sheet opens at half height above the timeline; drag its head up for the full height or
down to close it, and Back closes it too. Turned on its side, the phone shows the sheets as a
panel on the right.

The mapping from intensity to tracers is described in [visual encoding](visual-encoding.md).

## Spectrum explorer

The [spectrum explorer](../explorer/) opens on protons in the ISS orbit. Choose the particle
name above the graph to switch species. On a phone, **Settings** takes you to the controls
and **Back to graph** returns to the plot.

- **Location** selects an orbit or a distance from the Sun. Change the aluminum shielding
  to compare incident radiation with the spectrum inside a wall.
- **Solar events** adds energetic particles, flare photons or solar neutrons.
- **Advanced settings** controls the solar cycle, trapped radiation and geomagnetic activity.

Trace a curve to see which source contributes the largest share of the visible flux at that
energy. **Integrated flux** adds up the contributions across an energy range. Open **Compare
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
Hovering or focusing a row of the bin table shades its bin in the chart. In "Event fluence" mode
the event lines are read on the right axis, which has its own range and its own legend group,
because they are in cm⁻² MeV⁻¹, not per second; the left axis keeps the rates. "Peak flux" is
not offered for the two 1989 events, which have no peak on record.

**Saving.** The download button beside the species tabs saves the chart as an image (title,
scenario, legend and date) or the spectrum as CSV: every component on the model's energy grid,
with the unit of each column. "Copy CSV" copies the bin table, or saves it as a file where the
clipboard is not available. The address keeps the species tab and the lines you hid, so a copied
link opens the same view.

## Try a collision

In **More**, choose [Nuclear collision lab](../lab/) to line up two nuclei.
[Look down the beam](../lab/?view=beam) to see how much of the target lies in the way.
The [lab guide](lab.md) explains the counts. Choose
[Cosmic ray collisions](../collisions/) to follow particles through aluminum or air
in a [recorded simulation](collisions.md).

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
