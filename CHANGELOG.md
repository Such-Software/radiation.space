# Changelog

Notable changes to radiation.space. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Every primer lesson, the photon bench included, shows its quiz in a box of its own. Answer it, or skip ahead; a skipped lesson stays uncounted. Steps are numbered in the order to take them.

- A link to a cosmic ray collision holds the moment on the timeline and the particle families shown.

- Leave a flight in Fly to Mars and come back to it. The title offers to resume on the same day with the same crew dose. Abandon now asks first.

- A spectrum explorer link carries the whole scenario: species, place, wall, solar events and settings. Open it or reload the page and the chart comes back as it was.

- Tap, point at or tab to any unit or abbreviation with a dotted underline on the home page to read what it means in one sentence. A [glossary](https://radiation.space/wiki/glossary.html) in the wiki lists them all.

- Open Learn (the primer) and Play (Fly to Mars) straight from the home page, on every screen size. The menu groups the site under Learn, Play and Labs. On Android the menu offers a full-screen view.

- Read, copy and change the source at [Such-Software/radiation.space](https://github.com/Such-Software/radiation.space) on GitHub.

- See the dose on the surface of the Moon and under 0.5, 1 or 2 m of soil. The Moon view now models the ground, which hides half the sky and sends neutrons back up. A new wiki page compares the result with the Chang'e 4 lander.

- Look up an [isotope](https://radiation.space/isotopes/), a [lesson](https://radiation.space/lessons/) or a [solar storm](https://radiation.space/storms/) on a page of its own that loads fast and works without a script. Isotope pages give the half-life, decay energies, chain and neighbors on the nuclide chart. Storm pages chart X-rays, protons, solar wind and Kp hour by hour. Each page opens the matching scene in 3D.

- On a phone, the first visit to the home page says what the view shows and offers the primer beside the tour. Each lesson's line about space now has its own source in the lesson's source list. The collision lab opens by asking what comes out, and the spectrum explorer puts its question beside the slider that answers it.

- Start the primer from a cover that shows the four chapters, your progress and a live scene. Each lesson now opens with a question, marks the steps you have looked at and highlights one thing to do next: the next step, then the quiz, then the next lesson. Progress stays on your device. The last lesson ends on a panel that leads to the live sky, the labs and email updates.

- Get updates by email from the new contact page, which also says how to use the site in a class, an exhibit or a video. The home page says in one sentence what it shows. Search engines get a sitemap and a canonical address for every page, and the primer and each lab have their own link preview.

- Explore a two-slit experiment in the photon lesson. Drag the slits, mark the paths and collect
  single hits. Try four challenges or take over a guided demonstration. Turn a third polarizer in the
  quantum eraser to bring back interference bands and compare complementary patterns. The laser,
  slit filters, rotating analyzer and detector appear together above the two readings. The lesson
  distinguishes the total photon rate from the contrast of the bands.

- Preview a particle population from the 3D legend and open a single weather chart from its reading. Compare astronaut and silicon doses outside and inside, then expand particle contributions or measurement references.

- Open the compass to move between the 3D view, primer, instruments, labs and wiki. Each stop suggests a related experiment or article. Wiki pages track reading progress and highlight the current section.

- Inspect labeled subshells and rotate angular orbital shapes. Slower decays show recoil, momentum arrows and a final energy estimate when evaluated masses support one.

- Watch the reacting nucleon change identity during decay. Scrub across the transition to compare counts, or replay from the parent. The separate Atom tour explains the two density models.
- Find an isotope directly from wiki search. Electron markers now share one size across an atom’s shells.

- Read neutral electron configurations by shell and subshell for every isotope. Paired markers share an orbital, and the electron gallery groups occupied orbitals by shell.

- Follow a guided transition from nucleons to electron density. Pause over a marker or cloud region to inspect an orbital in place. The nuclide chart highlights the selected element and distinguishes decay modes by symbol and color.

- Inspect occupied orbitals in Balls and Cloud. The isotope picker now centers the nuclide chart on the selected atom, and the periodic table groups elements by chemical family.

- Choose elements and isotopes in the atom viewer, inspect stability and play example decays offline or online.

- The [nuclear collision lab](site/wiki/lab.md) compares side and beam views of a sampled
  nuclear encounter. Vary the impact parameter, identify spectators or inspect a separate
  recorded iron collision in a simplified space station wall.

- The Earth in the 3D view is NASA's Blue Marble by day and Black Marble (city lights) on the night
  side, with a sea that glints and the air as a blue rim. The drawn coastline map shows until the
  photographs arrive (4096 pixels wide on a desktop, 2048 on a phone, decoded off the main thread),
  so the page loads no slower.
- `tools/render-films.mjs` records short films of the site for video work (the 3D view from the
  Space Station out to the planets, the live card, the explorer and the game), frame by frame on
  the visual harness's fake clock, from the steps in `tools/visual/films.mjs`.
- The model engine, `apps/shared/engine/`: the model and the shielding table in one script that
  runs in a Web Worker, so an orbit average (0.1 to 0.5 s on a desktop, longer on a phone) never
  stalls the page. The spectrum explorer computes there: a slider drag keeps the page responsive,
  only the newest scenario waits behind the one computing, and results that take a while dim
  while they are replaced. The one-file offline copy runs the same script as a `blob:` worker; a
  browser that refuses workers runs it on the page. The explorer's script drops from about 1 MB
  to 530 kB; the engine is 515 kB (235 kB gzip), loaded by the worker. `site-check` holds every
  app that can start the engine to shipping it. See `docs/architecture/overview.md`.
- The series client, `apps/shared/series/`: a live feed's value at any time and its rows over any
  span, from the latest window, the day files or the rollups as the clock's rate or the chart's
  span needs, with outages reported as outages, closed files kept in Cache Storage, at most three
  files a feed for a replay clock at any rate, and the summary and model inputs as they read at a
  past time. The 3D view's replay clock, Now card Details and time panel read through it, with the
  page's own poll as `live` (`poll: 0`), so `summary.json` is fetched once per change; a new
  summary makes every file whose period was still open when read (the latest windows, a day file,
  the month's hourly rollup, the year's daily rollup) read again before it next answers. See
  "The series client" in `docs/architecture/live-data.md`.
- The storm library: October 1989, the Halloween storms of 2003, September 2017 and May 2024 are
  imported into the live archive by the five-minute job itself, a little each run (new jobs start
  for 30 s, and one in progress finishes), from NOAA NCEI (GOES protons and X-rays), GFZ Potsdam
  (definitive Kp) and NASA OMNI (solar wind and field). Imported days have the live feeds' rows and units and are marked in
  `archive/<feed>/provenance.json` with satellite, product, upstream URL, size and sha256; a day
  we recorded is never replaced. GOES-16 days for May 2024 come from a small committed seed built
  from NCEI netCDF by `engine/scripts/build_library_seed.py`. Values that are ours are labeled:
  ≥500 MeV from HEPAD before GOES-16, GOES-16 integrals below 500 MeV, X-rays rescaled to true
  irradiance for GOES-8 to -15. The imported proton peaks reproduce SWPC's event list (29,500 pfu
  at 06:15 on 29 October 2003). `archive/events.json` lists the curated storms with what the
  archive holds of each, and storm episodes inside a storm's window carry its title. The wiki's
  Live space weather page describes each storm with its sources. `node
services/ingest/backfill.mjs` fills a local live directory at once.

- Dose now: every five minutes the live job runs the site's model for the measured inputs (φ from
  the newest published month, Kp from SWPC, the spectrum of a solar particle event in progress
  fitted to GOES, the belt epoch assumed) at three places: the ISS crew inside the station, deep
  space near Earth and geostationary orbit, both behind 10 g/cm² of aluminum. Each place has its
  steady dose per day, a likely range from the comparisons with DOSIS and MSL/RAD (dose
  equivalent 1 to 3 times the model value, absorbed dose 0.5 to 1.2 times) and its flags in
  words; during an event, the rate now in µSv/h and the dose since the event began. Published in
  `/live/latest/derived.json`, compactly in the summary, with an hourly history under
  `/live/derived/`. The registry gains entries for the three live inputs and for dose now, shown
  on the wiki's Live space weather page.
- Dose-now history over the past: a new last step of the live job, `services/ingest/history.mjs`,
  runs dose now over every five minutes the archive holds, the storm library once imported and
  the days the job missed, with the live step's own code, so a rebuilt day holds the rows the job
  would have written (every five minutes during a solar particle event, about hourly otherwise,
  the dose since an event began counted from the first run that saw it, carried across runs that
  could not fit a spectrum). A deploy that changes the model revision rebuilds the history, a
  little each run within 30 s, resuming where the last run stopped; `derived/YYYY/index.json` gives each day's revision, `archive/events.json` how much of
  each storm is covered, and `archive/index.json` what is pending. History rows gain the event's
  start and, when the fit was not accepted, the joined points the dose used.
  `backfill.mjs --derive` and `history.mjs --all` do the same at once on a developer machine.
- Validation of the live SEP fit against the model's reference events: every spectrum the live job
  fits to GOES during the library's storms is summed over its event and compared, at 10, 30, 60
  and 100 MeV, with the event fits of October 1989 and October 2003 that the model's presets use,
  and with the GOES channels themselves (`engine/validation/run_validation.py`, inputs written by
  `history.mjs --sep-extract`; the wiki's Validation page).
- `services/ingest/run.mjs --fixtures services/ingest/test/fixtures` runs the whole job offline on
  the recorded upstream files: a fixture is read by its upstream name, else by its feed's id.
- 3D explorer: storm replays. The date in the timeline opens the time panel: protons, X-rays, Kp
  and the solar wind as recorded by this site over 24 hours, 7 days, 30 days or the whole record,
  hatched where a feed has no record and each saying since when it is recorded, with a marker at
  every storm of S1, G2 or R3 and above. Drag along the tracks to set the clock (the right end is
  live), or Replay a storm from the list (an hour before it, at 5 min/s). The library's curated
  storms list there too once the archive holds them. The panel says that replays show measured
  values and the magnetopause, and that the 3D view does not draw measured solar protons.
- 3D explorer: the Now card off live. At a recorded time it is titled with that time and shows
  each feed as recorded then, or "No record at this time", or "Not recorded before" the feed's
  first day, never an older value as current; its sparklines are the 24 hours up to that time,
  and during a recorded radiation storm one line says the 3D view does not draw measured solar
  protons. Before the record and in the future it says "No measurements for this time", why, and
  Go live. Details describes the same time. The magnetopause follows the wind recorded then
  ("· recorded"). Recorded and Modeled in the timeline now follow each feed's samples, gaps
  included, not the days of the archive index.
- 3D explorer: Details charts the solar-wind speed and Bz at L1 beside the protons, X-rays and
  Kp, each broken at the gaps its feed's cadence allows.
- The site works offline once visited: a service worker, generated with each build, keeps the 3D
  page, its scripts and fonts, and opens a shared link without a network. It never answers for the
  live data, which always come from the network. Not in the one-file copies or a native shell.
- Visual checks: the frozen live data are the ingest job's own output for one snapshot of NOAA's
  files (`tools/visual/live-fixture.mjs`), now with the archive index, the rollups and the storm
  episodes, plus an S1 variant (a synthetic storm in progress and a GOES outage) laid over it.
  New views: the live card during S1, a replay inside the storm, the plain phone screen and the
  time panel on a phone; the desktop time panel shows the storm and the outage.
- 3D explorer: Share. One button (at the top right, and in the Now header on a phone) and `S`. On
  a touch screen with a system share sheet it opens at once; elsewhere, and from More › Share
  options on a phone, a popover offers Live (the link opens on whatever is happening) or This
  moment (paused at the clock's time), with or without the camera, place and layers, the link,
  Copy link and Save image. Links are always on radiation.space, and the words that go with them
  carry their time and say "model" for a model number ("Space weather at 18:31 UTC, 22 Nov 2026:
  quiet. ISS crew dose 0.61 mSv/day (model)."). A native shell's share bridge is used when
  present.
- 3D explorer on phones: Places, a fourth tab, with the bodies as a grid of named buttons, the
  deep-space probes with their distance in light hours, the reference orbits with Follow, and Fly
  to Mars ("Play the trip"). The navigation bar moves there. Sheets open at half height above the
  timeline and their head is a handle: drag up for the full height, down to close. Back closes a
  sheet, and closing one from the page goes back rather than adding a step.
- 3D explorer: a phone on its side, or any window under 501 px tall, gets the phone layout with a
  one-line Now header, the timeline and the tabs in one bottom row, and the sheets as a panel on
  the right.
- 3D explorer: on a touch screen a long press near Earth shows the readout of the field, belts and
  cutoff that a mouse gets on hover, and the dose ladders' references show their tip on a tap.
- 3D explorer: the coach line. A first visit ends its flight with one line above the timeline on
  how to move around, with Take the tour and ×; it goes after 12 seconds or at the first input,
  and does not come back once dismissed, once the tour starts, or after its third showing. A
  later visit opens at Earth with a short move in instead of the flight from the Sun.
- 3D explorer: the magnetopause is on by default, drawn with the bow shock on the side facing the
  Sun, and labeled at its nose with its distance: "Magnetopause 9.1 Rₑ · live" while the solar
  wind measured at L1 sets it.
- 3D explorer: a device tier. A touch device with four cores or fewer, or 4 GB of memory or less,
  draws half the tracers and starts without the glow.
- Visual checks: views for Share, Places, the Now sheet, the landscape phone, the tour's first
  stop on a phone, and Fly to Mars (its title, a plan and a result link).

- 3D explorer: the timeline, one row at the bottom of the view for the clock: the mode, always a
  word (Live, or Go live and Recorded where this site has measurements for the time, or Modeled),
  the date, play and pause, and a speed menu from real time (1×) to five days per second. The date
  opens the time panel: any date from 1800 to 2050, and the simulated storms, each started at its
  flare's recorded time with the camera kept where it is. A running simulated event shows a chip
  above the timeline with its T+ clock; it opens the flare NOAA recorded and the one the view
  draws, labeled "as recorded" or "illustrative", Watch from the Sun and Stop.
- 3D explorer: a toolbar at the top right (Layers, Dose and spectra, More). More holds the tour,
  the Mars game, the spectrum explorer, how it works, the sources, the shortcuts and the version.
  On a phone a tab bar (Layers, Dose, More) opens them as sheets above the timeline.
- 3D explorer: Dose and spectra, one drawer for the numbers about a place, with a Dose tab and a
  Spectra tab under a head that names the place and holds its controls (the reference orbits and
  Follow, the pin, the distance from the Sun). On the Space Station orbit the Dose tab sets the
  model's absorbed dose inside the station beside the DOSIS measurements, and it says in one line
  when its numbers are not the Now card's and why. "Simulate a solar event here" starts the chosen
  event at the clock's time without moving the camera. The spectrum and the orbit tracker are
  drawn by the shared chart, with a readout on hover, the components' shared colors and ion
  spectra per (MeV/n). Near Earth the spectra use the Kp NOAA measures while the view is live.

- 3D explorer: the Now card. The measured space weather now is the first thing on the page: NOAA's
  storm level as a sentence ("Quiet", "S1 minor solar radiation storm") with the value that sets
  it, the R, S and G chips, protons, X-rays, Kp, the solar wind and Bz with their last 24 hours as
  sparklines, and the model's dose for the ISS crew and deep space from the server's derived
  product ("Dose model unavailable" until it arrives). Clicking it opens Details in place: NOAA's
  forecast, charts of the last 24 hours, what the model uses now with each input's basis, the
  model inputs to adjust, SWPC's messages. On a phone it is a header that opens one sheet. `N`
  opens Details, `L` goes live. It replaces the strip under the clock and its popover.
- 3D explorer: the page loads a small first script (about 19 kB gzip, the build fails above 20 kB)
  with the live poll and the Now card, so live data are on screen before the 3D scene downloads;
  the scene takes the same poll from `globalThis.RS_APP`. The one-file copy inlines both.

- A purpose-built chart in `apps/shared/chart/` to replace Plotly: log, linear and UTC time axes,
  series grouped by unit (event fluence gets its own legend group, readout group, right-hand axis
  title and CSV unit), reference lines from the NOAA scales, step and bar marks, gaps at outages,
  hover, box zoom, touch readout and zoom buttons that leave page scroll and pinch alone, keyboard
  reading, a text alternative with a data table, "Save image" as a titled PNG and "Download data"
  as a CSV with a unit per column, and a 4.6 kB (gzip) sparkline entry for live cards. The
  spectrum explorer uses it; the 3D view's probe and the live charts follow in their own changes.
  See `docs/architecture/charts.md`.
- Spectrum explorer: "Save image" (a titled PNG with the scenario, legend and date) and "Download
  spectrum" (CSV of every component on the model's energy grid, a unit per column) under the
  download button beside the species tabs. The address keeps the species tab and the hidden lines
  (`?sp=iron&hide=acr`), so a link reopens the same view.
- Spectrum explorer: the chart and the bin table answer each other. A row under the pointer or the
  keyboard shades its bin in the chart, the chart's readout marks its bin in the table, and a
  hidden line dims its column.
- The build prints the chart's share of each app script (warning above 45 kB) and the size of the
  sparkline entry (warning above 5 kB gzip).
- Shared app code in `apps/shared/`: one number format, one color per radiation component (the 3D
  view's colors), the NOAA S, R and G thresholds tied to their channels, and file saving that
  opens the share sheet on phones. G is read in Kp thirds as SWPC's Kp plot names it: G1 from 5-
  (4.67) to 5+, G4 from 8- through 9-, G5 from 9o.
- Live data: an archive index (`archive/index.json` and one index per feed and year: rows, bytes,
  first and last time, coverage, live or backfill), hourly and daily rollups of the fast feeds
  (minimum, maximum, mean and last per field; not Kp, scales or alerts, whose day files serve
  every span) for long charts and fast replay, and `index.mjs --rebuild` to recompute them from
  the day files.
- Live data: storm episodes in `latest/storms.json`, one per run of SWPC's own S (from S1), G
  (from G1) or R (from R3) level, with start, end, peak level and the measurement behind it, and
  which are ongoing. A peak whose measurement arrives after the episode ends (a late Kp) is still
  picked up. Backfilled days get S and R levels from the measurements through
  `apps/shared/swpc-scales.js`; G waits until our record confirms that SWPC's real-time G counts a
  Kp of 5- as G1.
- Live data: `summary.json` carries 24-hour sparklines (`spark`: ≥10 MeV protons, X-rays, Kp, solar
  wind speed and Bz in 30-minute buckets), so a first paint needs one request.
- Live data: the steps after the feeds (`services/ingest/post.mjs`) run isolated, record their
  errors in `status.json` and alert operators like a stale feed.
- Live data: three more feeds recorded, not yet shown: GOES differential protons in 13 channels
  from 1 to 404 MeV (`dprotons`, with each channel's band in its fields), GOES ≥2 MeV electrons
  (`electrons`) and SWPC's 1-minute Kp estimate (`kp1m`), recorded now because upstream keeps
  them for 7 days (`kp1m` for 6 hours) and a day not recorded is lost.
- Live data: the harness for a server-side dose now (`services/ingest/derive.mjs`): one model
  evaluation per change of inputs, `latest/derived.json`, a compact `derived` entry in the
  summary, an hourly-or-on-change history under `derived/`, and the model and code revisions.
  It is wired in as a post step and switched off until the live-model physics lands.
  `status.json` records the code revision of each run.
- 3D explorer: short, readable links to a view (version 2: `?v=2&t=20031028T1110Z&r=600&l=storm&e=2003oct28_X17_W60_0`).
  The address bar follows the view, so copying it shares what is on screen; going somewhere new,
  following an orbit, going live or setting the time adds a history step that Back returns from,
  and on touch screens Back also closes the dose panel and the sheets. A link without a time opens
  live; a moment opens paused, or playing with a rate. Every older link keeps working and is
  rewritten once in the new form, a pixel pin as a point in space. Format and rules:
  `docs/architecture/state-and-links.md`; the wiki's quick start lists examples.
- 3D explorer: a small public interface for a native shell and tools, `window.radiationSpace`
  (`navigate`, `shareUrl`, `snapshot`, `ready`, version and revision); debug handles stay behind
  `?debug=1`. Share links are always on the public site (`SITE_URL`), whatever origin the page
  runs on.
- 3D explorer: it opens on every steady population (the Everything preset, now one band each and
  no synthetic storm; the old heavy set is "All bands"). A first visit starts on the Sun and flies
  in to Earth's belts, which light up on arrival.
- 3D explorer: emphasis. A featured population sparkles and glows while the others dim: each tour
  stop keeps every population in view and features its own; a population card, a hover on a legend
  name and the idle highlights (one population in view now and then, with its name) use it too.
- 3D explorer: glow, a bloom over the particle populations and the Sun drawn as a separate
  additive pass, so planets and colors are untouched; it switches itself off on a device that
  cannot keep up. Glow and Highlights are switches under Display.
- Link previews: a 1200 x 630 card (`og.jpg`) of the explorer with the title, and PNG icons for
  iOS home screens and the web manifest, all rendered by `tools/render-cards.mjs`.
- 3D explorer tour: two stops, "Voyager 1, a light-day out" (the outer heliosphere from 400 AU,
  with Voyager 1's measured crossings) and "Space weather now" (the live strip; skipped when no
  live data is served).
- 3D explorer: `?focus=` also takes an orbit (`iss`, `geo`, `molniya`, ...) and follows it.
- 3D explorer: deep-space probes. Voyager 1 and 2, New Horizons and Pioneer 10 and 11 fly on their
  JPL Horizons trajectories (`data/spacecraft.json`, launch to 2050, Hermite-interpolated, within
  100 km of Horizons at the flybys). In focus a probe shows its distance from the Sun and Earth, the
  one-way light time (Voyager 1 passed one light-day on 2026-11-18 near 10:17 UTC), its speed and
  its heliosphere region, decided for the Voyagers by their measured termination-shock and
  heliopause crossings, which are marked on the tracks. Cruise runs the clock at a day per second;
  the dose panel gives free-space dose at the probe. A schematic craft points its dish at Earth.
- 3D explorer: the Moon, at its position from a low-precision lunar series, with its orbit and a
  place in the top bar. Its own effect on radiation is not modeled yet.
- 3D explorer: the navigation bar is one row of drawn icons, Free then the Sun and planets, sized
  to read as the solar system; names are in the tooltips.
- Live space weather. A server-side job (`services/ingest`) records NOAA SWPC GOES protons and
  X-rays, Kp, L1 solar wind and field, the NOAA scales and SWPC alerts every five minutes into a
  same-origin `/live/` directory and a growing archive, and alerts operators through such-hq when
  a feed goes stale. The 3D explorer opens live (the present, real time): a strip under the clock
  shows the measured conditions, stale values are marked as such, and the magnetopause follows
  the measured solar wind. The "Now" button became "Live". Wiki: Live space weather.
- Optional analytics: one cookieless, self-hosted Umami script, declared in the
  `SITE_ANALYTICS` build variable or `site/analytics.json`, and off without either. The content security policy opens only that origin,
  the tag reports only from the listed hostnames and honors Do Not Track, the one-file copies
  never carry it, and the wiki's privacy section states what the build does.
- 3D explorer: a dose strip for the selected spacecraft orbit, giving the modeled absorbed dose
  behind 10 g/cm² Al and, for the ISS orbit, the DOSIS measurement in the Columbus module.
- 3D explorer: orbit classes (LEO, MEO, GEO, HEO). Rings, markers, trails and labels take the
  class color, every ring is labeled, and overlapping labels are dropped.
- 3D explorer: a Dose tab on small screens.
- Geant4 aluminum shell responses at 60 and 100 g/cm², extending the shielding range from 0.3 to
  100 g/cm².
- Shielding: the ISS interior distribution of Koontz et al. (2005), folded sector by sector, as a
  wall choice in the dose panel. The ISS dose strip uses it: 0.43 mGy/day at solar minimum and
  0.32 at solar maximum, against 0.195 to 0.36 measured in Columbus (DOSIS), where a single
  10 g/cm² wall gave 0.89.
- 3D explorer: a schematic 3D model of the ISS (Blender, generated by `apps/viz3d/models/iss.py`)
  at the ISS orbit when following it or close, with its solar arrays tracking the Sun.
- Every page footer credits Such Software, with a link to the product page.
- 3D explorer: a free view. Esc, the Free button or a second click on the body in focus leaves
  the body where the view is, and right-drag or Shift-drag then moves the view.
- Model: φ for a date. The monthly modulation potential of Usoskin et al. (2017) now runs from
  February 1951 to December 2025 (Table 2 of the paper to 2016, then the series the Oulu Cosmic
  Ray Station keeps up to date), in the engine table and in a new `data/phi_monthly.json` for the
  browser. `phiForDate(ms, table)` in the browser model and `gcr.phi_record` in the engine return
  φ with the month it comes from; past the newest month they hold its value and give its age.
  `engine/scripts/build_phi_monthly.py` regenerates both tables from the upstream file and refuses
  one that disagrees with Table 2; `docs/workflows.md` has the refresh procedure. The parity
  fixture gains a dated case and φ at seven moments.
- Model: measured SEP spectra. `evaluate()` takes, in place of a reference-event key, a
  spectrum object (`{ kind: 'band', band: [J0, g1, g2, R0] }` or
  `{ kind: 'table', table: [[E, J], ...], tail }`, integral intensity at 1 AU in cm⁻² s⁻¹) with
  `sepMode: 'rate'`; the engine takes the same object as `sep_event` with `sep_mode='rate'`.
  Cutoffs, heavy ions, shielding and dose apply as for the presets, and the result is flagged for
  the heavy-ion assumption. The parity fixture gains three cases built on GOES spectra of
  2003-10-29 06:15 and 1989-10-20 16:05 UTC (an ISS orbit at Kp 9, 1 AU, and 0.72 AU behind
  10 g/cm²).
- Data: the flare of each reference SEP event, sourced (`data/sep_event_flares.json`): GOES class,
  site, time and region from NOAA's flare reports, the pairing from the SWPC proton event list,
  and for August 1972 the Hα site with no class (it predates the GOES reports). The Halloween 2003
  flare was X17.2 at S16E08, the Bastille Day 2000 flare X5.7 at N22W07. The solar energetic
  particles page lists them.
- Engine: `spacerad.habitat`, the ISS interior shielding distribution and its sector fold, twin
  of the browser model's (depth dose interpolated between the simulated shells as the browser does
  it). The parity fixture gains the ISS interior at the wall and at organ depth, for 1 AU and the
  ISS orbit. On the ISS orbit the browser sits 8 % below the engine: its trapped-proton table
  (`data/orbit_data.json`) steps from 230 to 303 MeV across the upper edge of AP8 and holds half
  the 200 to 300 MeV protons, which carry the dose behind tens of g/cm². The test allows 10 %
  there until the table is rebuilt on a finer grid.
- Validation: the DOSIS dosimeters in Columbus against the model inside the ISS interior
  distribution, the shielding the website uses for the ISS. The model's absorbed dose is 1.3 to
  1.8 times the measurement there; the measured dose equivalent (absorbed dose times the measured
  quality factor 3.3) is 1.0 to 1.5 times the model's.
- Measured model inputs (`apps/shared/inputs/`, not yet wired to a page): `inputsAt` turns
  recorded GOES protons, Kp and the φ table into the model's inputs at a moment. A proton event is
  on by NOAA's definition; each GOES channel above 5 MeV, less its median over the day before the
  event, enters as a point or an upper limit, and the Band function is fitted to them and accepted
  within the registry's 0.7 to 1.4, else the points are used as a table, flagged. Kp is the
  3-hour index, or for the interval in progress the median of SWPC's 1-minute estimate over the
  last hour, flagged. Every rule and choice is in one module, every flag's words in another.
  Tested on NOAA NCEI GOES data of October 1989, October 2003 and September 2017
  (`tools/build-goes-fixtures.mjs`). Docs: `docs/architecture/live-inputs.md`.
- `make visual`: a visual regression check (`tools/visual/`). It builds the site at a base
  revision and from the working tree, renders fourteen views of both apps from each on a fake
  clock with frozen live data, and compares pixels, interface text and state, with a side-by-side
  report. Local only; `make check` gains its node tests and no browser. The 3D views are v2
  links, each the canonical link of its view (`npm test` decodes and re-encodes them), and the
  state is the explorer's state hook.
- Installing the site: the web manifest gains a 192 px icon, a separate maskable icon drawn inside
  the safe circle (the 512 px icon was marked "any maskable", which crops its edges), two install
  screenshots (phone and desktop), an id and categories. `tools/render-cards.mjs` renders them
  from a built site on the visual check's fake clock and frozen live data, and serves the site
  itself.
- Data for the Mars game: the 30 largest proton events of solar cycle 23 as one table of storms
  (Top 30 list and NOAA's event list, with each decision noted) and NOAA's proton events of 1996
  to 2008; the monthly modulation potential is the model's own table (`data/phi_monthly.json`).
  New reference: NOAA's proton event list.
- `data/mission.json` (`tools/build-mission-data.mjs`): what the Mars game needs from the model,
  computed once so that the game carries no model. Crew dose rates from cosmic rays by solar
  modulation, distance and wall; each storm's spectrum (the model's library event, or a stand-in
  fitted to both listed fluences), its >10 MeV time profile and its crew dose at every depth; the
  Mars windows of cycle 23 and of 2026 to 2035 from a Lambert solver (`tools/lib/lambert.mjs`),
  with Economy, Standard and Fast transits; and the Curiosity cruise check (the model gives 31
  mrad(Si)/day behind 10 g/cm², RAD measured 33.2). A drift test recomputes a sample.
- Fly to Mars (`/mission/`), a game on the model's numbers. Plan the outbound leg of a crewed
  Mars mission (a launch window of cycle 23 or the one open today, Economy, Standard or Fast, a
  hull wall from 3 to 60 g/cm²), fly the cruise as the commander floating through the habitat
  (push off rails, do science), and in each solar storm get the crew into the shelter and carry
  water panels to its thinnest walls while the true storm clock runs. Two course corrections are
  flown with one axis (turn to the burn attitude, hold it through the burn; fuel and accuracy feed
  the arrival), and the arrival is an aerocapture run. The result sets the crew dose against
  NASA's 600 mSv career limit, with stars, what-ifs, the Curiosity check, a link that replays the
  same mission and a 1200 x 630 card to share. Launch now flies the Mars window open today, or
  the next one, with the newest monthly φ and storms drawn by the launch date; Daily is the same
  mission for everyone each day. Every number names its source; the What is real card lists
  every liberty. Keys, mouse and touch, Assist, reduced motion, and an upright habitat on phones.
  Wiki: "Fly to Mars: what is real", which cites Slaba et al. (2017) for the cosmic-ray minimum
  near 30 g/cm² and Parker (1958) for the field line on the map.
- Link previews: a page can name its own card; the game's is `og-mission.jpg`.

### Changed

- The atom lesson has one Play tour button on every step, and the step shown follows the tour. The compass is gone; the menu button on every page takes its place.

- The collision lab and the cosmic ray collisions put fewer controls on screen and name them in words: "52 products", "Center of momentum", "Off-center hits". One Experiment menu holds the lab's views.

- Fly to Mars has one way to start, says "Launch day" while the ship leaves and keeps every label on a phone's screen.

- The spectrum explorer, silicon lab, wiki and reference pages share one header, with Learn, Play and a menu, and one style of button. The explorer says how to read its chart and names each source in plain words. The silicon lab cites the Henke 1993 paper and an archived table in place of links that no longer answer.

- The home page speaks plain English. The weather card names each measurement ("Geomagnetic activity", "Radio blackouts"), the legend groups cosmic rays and radiation belts, and orbits and storms go by name and date instead of codes. Buttons share one calm style.

- Share opens beside the Dose panel instead of over it. On a phone the panel steps aside and comes back.

- The 3D view opens closer to Earth and brighter. It shows every energy band of cosmic rays and trapped electrons, and particles grow with the window, so a large screen looks as full as a small one. A shared link that leaves out the camera or the populations opens this new view. Doses and spectra are unchanged.

- In a solar storm the dose line leads with the storm: the rate with the background included, and how many times the quiet rate that is. A 2003 replay used to show the quiet day's dose in bold.

- A link to the Moon, or to any dose, keeps the wall and the time span you chose. Menus are as tall in Safari as elsewhere. On a tablet held upright, the weather card is a one-line bar and the planet sits clear of the panels. Captions no longer cover the scale line. The Mars game names the month of its newest solar activity value.

- Compare the photon detector before and after each filter change. Identify the slit that passes
  horizontal light before restoring the bands. Primer quizzes hold each result and explain the
  selected answer until you choose to retry, compare or move on.

- The photon beam starts at 30 detections per second and remembers its rate on reset. Change
  each slit’s polarization to switch interference off and on. Solved goals and lesson quizzes
  highlight the next step.

- In the photon lesson, compare the electric and magnetic fields on aligned traces. Switching
  activities starts a fresh timeline at the chosen wavelength. Watch diffraction from each slit
  and see the beam brighten as the photon detector counts faster.
- The Space Station model is never wider than 12 % of Earth's radius on screen (it was 40 %), so
  it no longer dwarfs the planet as the view pulls back.
- Dose now: the ISS dose equivalent is compared with the DOSTEL measurement in Columbus (up to
  0.647 mSv/day, May 2016, Berger et al. 2017) instead of absorbed dose times a quality factor of
  3.3, which is one detector box in 2009 (Hofstätter et al. 2012) and not in Berger et al. 2016.
  Measured over model is 0.79 there and about 1.3 in cruise, so the likely range is 0.7 to 2 times
  the model, with no direction claimed. The Now card prints the range ("likely 0.38-1.1 mSv/day");
  Details says absorbed dose is at the wall and dose equivalent 5 g/cm² inside the body.
- The Dose and spectra drawer uses the server's φ while live, as the Now card's dose does, and
  prints φ with its basis.
- The storm dose line counts from the first run that saw the event, with its day, and says when
  the event began earlier.
- The storm cutoff flag starts at Kp 7- (G3, strong), where the G scale starts G3.
- Ending the tour returns to the live present at Earth; Views keep the clock live and offer their
  rate ("Play at 1 day/s"); library replays start at the storm, with a "from the start" link.
- The timeline's Live chip reads "Live · data late" (amber) while a headline feed is past its
  valid_until; the phone header shows Kp only while it is current.
- Replays of imported storms name NCEI, GFZ and OMNI, describe OMNI wind as already at the bow
  shock, and say SWPC messages were not imported.
- Large screens: the 3D page's panels are zoomed 1.5x from 2400x1300 and 2x from 3000x1600.
- Phones: the view centers its focus in the part a sheet or the tour card leaves uncovered.
- Live job: feeds are fetched four at a time within one 180 s deadline, status.json is saved
  after each feed and alert, an upstream outage sends one alert, and the library starts at most
  one fetching job a run, none past 150 MB resident.

- Storm episodes derived from imported days: an S episode needs three consecutive five-minute
  values at or above 10 pfu to start, NOAA's event definition, and three below to end, so a decay
  through the threshold is one episode instead of dozens.
- Wiki on phones: a long source name wraps instead of widening the page, and the labeled blocks
  (model method and checks, the storm library) put each label above its value.

- Measured inputs (`apps/shared/inputs/`): every input carries `value`, `measured` and `basis`,
  with a new `protons` input (the ≥10 MeV reading that decides whether an event is on), the
  wind's speed as its value, units on φ and the SEP's basis in words.
- `archive/index.json` points at dose now (`derived`: its result, history path, columns and days),
  and its `catalog` at the storm library's list, `archive/events.json`, instead of
  `archive/catalog.json`, which nothing wrote; the storm list stays `latest/storms.json`.
- The storm list's backfilled-day levels import `apps/shared/swpc-scales.js` directly; the
  comments and tests that waited for it are gone.
- 3D explorer: the tour starts with the present: its first stop is today's space weather, the Now
  card and then the timeline. Its stops are worded for the toolbar and the tab bar, point at the
  phone's tabs on a phone, and the old "Space radiation" opening is the second stop, so a
  `tour=N` link now opens what was stop N − 1 (`tour=1` is the present).
- 3D explorer: the coach line replaces the hint line under the view and the welcome card;
  `welcome=1` and `hint=1` (developer) show the coach line.
- 3D explorer: Save image moved from Display to the share popover; it reads a frame as it draws
  it, so the renderer keeps no drawing buffer (a frame-rate cost on phones). The file is
  `radiation-space-<UTC time>.png`, shared on a phone that takes files.
- 3D explorer: More names the game "Fly to Mars".
- 3D explorer: a link may open the Now card's Details (`u=now`) or Places on a phone
  (`u=places`), and the address bar records them.
- 3D explorer: pausing keeps the view live for ten minutes (and its link a live link); play
  returns to the present. A longer pause leaves live, as setting a date or a speed does.
- 3D explorer: the left panel is now the Layers drawer, closed by default: Views (Everything,
  Radiation belts, Inner heliosphere, Jovian electrons, Cosmic rays near Earth, Solar storm,
  simulated; links naming Overview still work), the populations with Clear all and Every band, and
  Display, folded. While it is open the Now card shows as its one-line pill. The site links, the
  tour and help buttons and the footer moved to More; Save PNG is Save image, under Display.
- 3D explorer: the legend is a row of names at the bottom left with the scale line; "Legend" opens
  the bands and fluxes. The probe and the dose panel are one drawer; the dose strip under the view
  is gone (its comparison with DOSIS is in the Dose tab). The transport bar, its slider and arrows,
  the date popover, the event badge and the event controls under Solar event are gone.
- 3D explorer: the probe and the dose panel compute in the model engine (`apps/shared/engine`),
  a Web Worker where the browser allows one, as the spectrum explorer does, so a place's spectra
  no longer hold up the scene; the engine script leaves the 3D view's main script. Their scenario
  is the shared `apps/shared/scenario.js`.

- 3D explorer: the Conditions sliders (φ, trapped belts, solar-wind pressure, IMF Bz) moved from
  the left panel to the Now card's Details, under "What the model uses now" › Adjust inputs, where
  each says whether it is the default, measured, set by a link or set by you, with "Use default"
  or "Use measured" to undo. The left panel, below the card, is titled Layers.
- Fly to Mars: the title's "Space weather now" chip reads the live directory through the shared
  series client (`apps/shared/series`, polling the summary once a minute while the page is
  visible) instead of the 3D explorer's live poll; `fresh` and `ago` moved to
  `apps/shared/series/fresh.js`. The game's script grows by 27 kB (the client and the feed list).
- Fly to Mars shares through the site's shared helpers (`apps/shared/share.js`, `save.js`): result
  links are always on the public site, also from the one-file copy or a native shell, and the card
  is saved as the chart's exports are (the share sheet on phones). `share()` takes files for that.
- Fly to Mars loads its table (`data/mission.json`) as its own hashed file, preloaded beside the
  script, instead of bundling it: the script is about 107 kB instead of 164 kB. The one-file copy
  carries the table inline; a hosted page opened from disk says it cannot read the table, points
  at the one-file copy and turns its controls off.
- Fly to Mars plays better. Course corrections: a cue under the ship says what to do now, the
  cone lights while the nose is in it, the engine lights with one soft flash and the stars stream
  past during the burn, and rings on the scope answer it beside the verdict's card. A key pressed
  or a touch made once a scene's opening card has been up a second closes it (a held key does
  not). In the cabin, a push-off leaves a puff on the rail, a placed panel flashes its wall and
  shows its new depth, and a push asked for just after leaving a rail still counts. Storm beats
  that run long (overlapping storms, many trips to the rack) speed up after 20 s. Assist only
  shelters in a small storm; in a big one it brings the shelter up to NASA's guideline first,
  thinnest wall first, however high the flux, and carries more only while the flux is under
  300 pfu. On large screens the expanded map and the ships in the flight scenes grow with the
  type.
- Number format (the shared `fmt` in `apps/shared/format.js`): 1000 to 9999 print as `1.23e3`,
  like every other exponent, instead of `1.23e+3`, and a missing value prints `–` instead of `0`.
  The spectrum explorer's tiles and tables use it; the 3D view's probe changes as it adopts it.
- Spectrum explorer: drawn by the site's own chart instead of Plotly, so its script is 1.03 MB
  instead of 5.71 MB. Hovering reads every visible line at one energy, a drag zooms, a legend click
  hides a line (twice quickly shows only it). On touch a vertical swipe over the chart scrolls the
  page; a tap reads values into the legend and Zoom in, Zoom out and Reset are buttons. Hidden
  lines are kept per species and, like the zoom, survive a change of the scenario.
- Spectrum explorer: the component colors are the 3D view's (`apps/shared/palette.js`), one color
  per population, with dashes as a second cue.
- Spectrum explorer: in "Event fluence" mode the SEP and solar-neutron lines get their own legend
  group and a right-hand axis title in cm⁻² MeV⁻¹; the bin table heads their columns "(fluence,
  cm⁻²)" and the Total "(rates)"; and "Copy CSV" gains a `# units:` line with the event columns
  marked as fluence outside the total. Column names are unchanged. When the clipboard is refused,
  "Copy CSV" saves the file instead.
- Spectrum explorer: the flux axis for nuclei reads (MeV/n)⁻¹, and the photon axis "photon energy".
- Spectrum explorer on phones: the results come first (scenario line, tiles, chart, tables) and
  the controls after them, with a "Change scenario" link and a sticky "Show the results" link;
  the tiles sit three to a row.
- 3D explorer: a version 2 link that names a view opens on it without the opening flight, and the
  welcome and hint appear as on the bare address; only `shot=1` turns all three off. Links
  without a version keep the old rule, where any parameter made a scripted view.
- 3D explorer source: `main.js` is split into modules (state store and address, boot, clock,
  live conditions, the scene's renderer, world, probe tracks, populations, emphasis, flights and
  orbit rings, labels, controls, panels, sheets, pointer, keyboard, cards, tour, highlights,
  opening flight) and a frame loop with a fixed, tested step order; `main.js` only wires them.
  Each step was a move with no change in behavior, checked against before-and-after screenshots
  and state snapshots. A parameter-free state hook (`testhook.js`) serves regression tooling.
- 3D explorer: past four populations the legend folds to one line of names (Fluxes expands it).
  Camera flights bring the target into view while zooming in, and pull back before moving out.
- Spectrum explorer: dark, on the site palette, like the 3D view and the wiki (a light palette
  remains under `data-theme="light"`); its date starts on today; the heliocentric distance reaches
  200 AU, with Neptune and Voyager 1 presets.
- Wiki on phones: the contents start folded under their summary line, so the article comes first.
- 3D explorer on phones: every body and the probe menu fit in the top bar, which no longer
  scrolls them out of sight; the scale line fits the screen.
- Scene labels hide when they would land under a panel or on top of another label, instead of
  poking out at panel edges; probe names win over crossing labels.
- The scale line leads with the distance and names the magnification second, in short form.
- A probe opens seen from its sunlit side, so the dish shows its lit face; its label clears the
  drawn craft. While cruising, the button reads "Back to now".
- Site copy states the current scope: interstellar space to low Earth orbit, on a live clock.
- Beyond the heliopause the model flag says the cosmic rays are the unmodulated interstellar
  spectrum and there are no ACRs, instead of calling ACRs unmodeled. The cosmic-ray cloud's radial
  table reaches 316 AU.
- 3D explorer: an address that names a focus (`?focus=mars`) is no longer overridden by the
  starting preset.
- GCR nuclei below 346 MeV/n take the proton spectral shape measured by Voyager 1 beyond the
  heliopause (H/He 12.2 ± 0.9, Cummings et al. 2016), scaled to meet Badhwar-O'Neill 2014 at
  346 MeV/n. BON14 overestimated low-energy helium there by up to ×100; the interstellar dose
  behind 0.3 g/cm² falls from 5.4 to 2.9 mGy/day. The ACR oxygen fit was redone against the
  same HELIOS bins (3.452e-5, index 3.594), and ACRs are now zero beyond the heliopause.
- 3D explorer: the navigation, clock, scale line and legend stack in one column between the side
  panels, so they no longer overlap each other or the panels at medium widths.
- 3D explorer: the dose panel's wall defaults to the ISS interior on the ISS orbit; a choice made
  in the menu holds until the probe moves elsewhere.
- 3D explorer: the ISS model is drawn no wider than 40 % of Earth's radius on screen and gives
  way to the orbit marker when smaller.
- 3D explorer: the clock tops out at 5 days/s instead of 1 yr/s, with finer steps below 1 h/s.
- 3D explorer: the default view shows the radiation belts and galactic protons only; Earth's
  field lines and the magnetopause start hidden, and fewer field lines are drawn when shown.
- 3D explorer: planet orbits fade out near a body, where they crossed the view as straight lines.
- 3D explorer: on small screens the welcome card is a title and two buttons.
- Engine: `Conditions(phi_MV=None)` takes φ from the monthly table for any date from February
  1951 to December 2025; it refused dates after 2016. Dates late in December 2016 now interpolate
  toward January 2017 instead of holding December.
- Model: the dose to targets moved from the 3D explorer into the model, `model/src/targets.js`
  (`doseAt`, `doseBehind`, `orbitDose`, `computeDoses`, the suit and body depths, the habitats),
  so the explorer, the live job and later the Mars game compute the same numbers.
  `apps/viz3d/src/dose.js` re-exports it bound to the shielding table. A record of the dose panel
  and strip at 14 walls and four environments (`tools/build-targets-fixture.mjs`) was written
  before the move and holds it: no number changed.
- References: NASA-STD-3001 Vol. 1 is cited at Revision C (approved 2023-09-15). The career limit,
  under 600 mSv effective dose, is unchanged; the entry now also records the design reference
  storm, the 30-day organ limits, the storm shelter guideline and the new cosmic-ray dose-rate
  requirement.
- Model: one table of planet elements. `model/src/planets.js` holds all eight planets and exports
  `helioXYZ` and `keplerXYZ`; the 3D explorer takes its planet positions from there instead of a
  copy of its own, and the parity test now checks Earth and Mars positions against the Python
  engine.

### Fixed

- The glow around Earth has the same strength on every screen. On high-density screens it washed the view out to white.

- A link to the 3D view with a mistyped preset opens the usual view instead of an empty one.

- Continue on the primer's cover opens the lesson you left, not lesson 1.

- The solar wind, cosmic rays and other populations of the heliosphere now stay in place when the 3D view centers on Earth or any body other than the Sun. They were drawn offset by the distance from the Sun to that body. Doses and spectra were not affected.

- In the collision lab, tracks below the ISS wall now pass behind it and show faintly through the glass, instead of being drawn over it.

- The browser's shielding table keeps the simulation's 10 output bins per decade for incident
  protons and helium (the other species stay merged to 5). Against the Python fold the browser
  model now stays within 2 % behind a wall, from 6 %, for 60 kB more (33 kB gzip); the parity
  tests hold 3 %, and the 8 % exception for a storm spectrum is gone.
- Validation with the shielding of the measured places, read off published plots: the DOSTEL
  location in Columbus (cosmic rays within 2 %, trapped protons 11 to 15 % high) and dosimeter
  location 1 of the Space Shuttle on two flights at 28.5° and about 600 km (AP8 as it is within
  10 %, with the factor of 2 a factor 1.8 to 1.9 high; at location 2 on the first flight the
  model is twice the measurement, and neutrons there are within a factor of 2). `habitat.COLUMBUS_DOSTEL` and
  `habitat.SHUTTLE_DLOC1` in the Python engine.
- Knock-on electrons behind a wall were counted twice in the absorbed dose: once in the
  stopping power of the ion that made them and once as electrons arriving from the wall. The
  dose now takes that energy off the electron part behind a wall (transfers above 0.43 MeV, the
  energy above which the wall tables carry them). Cosmic-ray absorbed dose falls by 5 % behind
  0.3 to 3 g/cm² and 2 % behind 60 g/cm²; dose equivalent by under 1 %.
- The explanation of the low mean quality factor on the Space Station. We used to say a point
  dose leaves out the fragments protons make in the body. A Geant4 run that follows each track's
  ancestry shows the fold already carries as much from the wall (about 440 pSv cm² above the
  absorbed dose per unit fluence of 0.6 to 1 GeV protons behind 30 g/cm², against about 330 in a
  water sphere), so that was not the cause. A Geant4 model of the DOSTEL telescope in the model's field
  (`engine/validation/dostel_telescope.py`), analyzed as the instrument is, reads 3.0 for cosmic
  rays and 1.14 for trapped protons against a measured 3.13 to 3.20 and 1.20 to 1.22: the
  telescope counts nuclear reactions in its silicon as high LET, and the gap is mostly one of
  definition.
- A second low orbit in the validation results: Shuttle STS-40 (39°, 287 km, 1991; Badhwar et
  al. 1992). The cosmic-ray dose agrees; the trapped dose depends too steeply on the unknown
  shielding to test AP8 there, and the authors' own AP8 calculation was low by 1.7, the opposite
  of the ISS result.
- Dose inside the Space Station. The factor of 2 on AP8 protons above 15 MeV in low orbit
  (Armstrong & Colborn 2000) is now an option, off by default, in both engines, the explorer and
  the live job. Against the DOSTEL telescopes in Columbus, which give the dose outside and inside
  the South Atlantic Anomaly apart (Berger et al. 2020), the model's cosmic-ray part was already
  within 13 %, and its trapped part was 1.6 to 1.7 times too high with the factor and is 14 to
  19 % low without it. The absorbed dose at the DOSIS epochs now falls inside the measured range
  (measured over model 0.73 to 1.13, from 0.57 to 0.80), and the 2016 dose equivalent is within
  4 %. The published ISS dose drops about 30 % (0.44 to 0.31 mGy/day at the explorer's
  defaults); the likely range of absorbed dose narrows from 0.5-1.2 to 0.7-1.2 times the model.
  `spacerad --trapped-correction` turns the factor on.
- Dose behind thick walls. The proton and helium response matrices of every thickness were rerun
  in Geant4 with up to 100 000 primaries per energy bin (ten times more). Behind 100 g/cm² a
  handful of single-hit helium recoils had put the cosmic-ray dose equivalent at 2.0 ± 0.5
  mSv/day, half again the 60 g/cm² value; it is now 1.5, and the statistical error of the recoil
  dose is below 3 % of the total at every thickness (`shielding.mc_error`, held by a test).
- The shielding fold no longer fills empty output bins by interpolating across them. For the
  sparse spectra of rare fragments behind thick walls that had multiplied their integral by up to
  30 and added about 11 % to the dose equivalent behind 60 g/cm². Both engines changed together.
- Trapped protons on the browser's orbit tables stopped at a grid point of 251 MeV, so the 200 to
  300 MeV band read half the engine's value. The table now carries points at 270, 285 and 300
  MeV; the browser's dose inside the Space Station rises about 5 % and agrees with the Python
  engine within 1 to 3 % (the parity test's 10 % exception for it is gone).
- The October 1989 storm fit (GLE 42): the low-energy exponent of the second component had the
  wrong sign (0.11 for -0.11). Every Band-function parameter was checked against Raukunen et al.
  (2018), Table 2; no other differs.
- A failing step in the 3D view's frame loop, a link with a crafted place name
  (`?focus=constructor`) or a request that never answers no longer freezes the view.
- Space or Enter on a focused button in the 3D view no longer also runs the global shortcut.
- The five-minute job drops upstream rows dated in the future and fails a feed whose key values
  all read as null, so a renamed upstream field shows as an error, not as silence.
- `spacerad` on the command line and `evaluate()` refuse unknown options, non-finite numbers and
  unknown thicknesses with a message naming the valid values; they used to return empty or NaN
  results.

- Replays show the dose of the replayed moment. The Now card used to drop its dose line off live,
  and the Dose and spectra drawer kept Kp 2, the scene's φ and no solar protons, so a replayed
  storm looked as quiet as today. Both now read the server's dose history
  (`live/derived/YYYY/YYYY-MM-DD.ndjson`) at the clock's time: the card prints that dose, its likely
  range and "Storm protons then" during an event; the drawer computes with the measured Kp, φ and
  the event spectrum fitted to GOES, and says so. Live, the drawer also uses the event spectrum of
  the server's dose now (before, only Kp and φ). The drawer also recomputes when the server's inputs
  land within a second of opening the page, which it used to miss.
- Old `?tour=N` links open the stop they named before Space weather now moved first.
- A run killed after appending no longer doubles the day files; a torn line no longer swallows the
  next row; the library alert no longer resolves between retries.
- Replay sparklines on the Now card appear (their timer was reset every 250 ms).
- The magnetopause and planet orbits free their GPU buffers when rebuilt.
- Engine calls made while it falls back to the page engine wait for it instead of failing.
- The time panel and Details say when a record could not load instead of drawing it as no record,
  and try again; the drawer says when the model could not compute.
- Damaged legacy links (`?t=garbage`, `?rate=abc`, an unknown event or spot) open instead of
  failing at boot.
- Scene labels hide under popovers; More closes an open phone sheet; a shared link leaves an open
  sheet out.
- Fly to Mars: trajectory numbers no longer carry the dose model's accuracy note; Launch now reads
  the live φ; "highest" marks only a dose that is.

- Spectrum explorer, "Event fluence" mode: the event lines have their own range on the right
  axis, so the fluence (up to 10¹⁰ cm⁻² MeV⁻¹) no longer sets the range of the rates and cuts
  GCR, the Total and the secondaries off the chart. The right range is the left one moved by
  whole decades, so one grid serves both axes; a box zoom zooms both. The nuclei table names its
  SEP column as fluence and its Total as rates, as the bin table does.
- Spectrum explorer: "Peak flux" can no longer be chosen for an event with no peak on record
  (GLE42 and GLE43, 1989), where it left the event out of the spectrum; the option says so and a
  note under it names the two spectra the event has.
- Spectrum explorer: with a mouse the legend flows at the width of its names, so "Secondary
  (splash/re-entrant)" stays on one line, and the event group follows on the same line, marked
  "right axis". On a phone with a pinned readout the chart shows one Reset, not two.
- Spectrum explorer: on a screen wider than 1680 px the page keeps that width, centered and
  framed by a line on both sides, and the chart is taller on a large screen. The result tiles keep
  each name on one line, so no tile is taller than its neighbors, and all seven fit one row on a
  1440 px screen.

- 3D explorer: in a page left open, the time panel's 7-day and 30-day tracks and a fast replay
  stopped at the hour the page first read them, and the newest stretch was hatched as "no record".
  Each new summary now reads again every day file, monthly and yearly rollup whose period was
  still open.
- 3D explorer: on a phone the Back gesture left the site from the time panel, More, the speed menu
  and Share options; it now closes them, as it closes the other sheets. A link with `u=time` opens
  the time panel, and opening it writes `u=time` to the address.
- 3D explorer: without the server's dose, Details listed "Kp 2 assumed" while the Dose and spectra
  drawer used the measured Kp; it now lists the Kp the drawer uses, measured or assumed.
- 3D explorer: the summary is fetched once per change, by the page's one poll; the replay client
  no longer fetches it again. The storm library's list (`archive/events.json`, the index's
  `catalog`) is asked for at most once in ten minutes, and not at all where the index names none
  (the client asked for `archive/catalog.json`, which nothing wrote).
- 3D explorer: off live, a time before every feed's record no longer names one start date for the
  whole record; times ahead of the clock are Modeled from the first second, not after 5 minutes.
  Any date is typed as 24-hour UTC (2003-10-29 06:00) instead of the browser's local 12-hour
  control. The time panel's "Live" tag no longer covers the last date on its axis, and the Now
  card's title is in sentence case live and off live alike.
- Visual checks: a base build without an element a view acts on counts as a difference instead of
  stopping the run, and the temporary copies of the S1 fixture are deleted.
- 3D explorer: a version 2 link whose time or rate does not read (`t=2024`, `r=fast`, often a
  link cut short in a message) opened on a guessed moment at a minute per second. The damaged key
  is ignored and the view opens live; a key counts only when its value reads.
- 3D explorer: the tour left its stops' display switches (the field lines, the magnetopause, the
  orbits) on after it ended, and the address bar and the links made afterwards carried them. They
  go back to the visitor's own when the tour ends.
- 3D explorer: on a phone the tour showed its stops without their text when it was started from
  the welcome card.
- 3D explorer: in a narrow window the Dose and spectra drawer could cover the Now card's Details;
  the card now stays above it.
- 3D explorer: the tour's solar storm stops open on the event their text describes (an X17 flare
  at W60 with the spectrum of 28 October 2003), not on the last event chosen in the controls.
- Fly to Mars: the saved card's right column and footer were drawn with the chart's leftover text
  alignment (centered and clipped); the chart now restores the canvas state it changes. A storm's
  all-clear debrief no longer stays up over the next course correction or the arrival, nor is it
  cut short by them (they wait until it has been read, and each flight scene clears the cabin's
  banners). The map's labels stay inside their box and clear of each other, and its caption wraps
  on a phone. The aerocapture's bars sit on a plate of their own, at the bottom on a phone,
  instead of under the ship, the corridor's names sit clear of its curved edges, and the map is
  hidden in the flight scenes, where it covered their gauges. The dose chart groups storms a few
  days apart under one label, as it did storms on the same day.
- 3D explorer: the "A solar storm" tour stop and the Solar storm preset called the simulated X17
  flare at W60 "the October 2003 event". That flare is illustrative, placed where the Parker
  spiral connects to Earth; the 28 October 2003 flare was near disk center. Both now say so, and
  name the 2003 event as the source of the proton spectrum only.
- 3D explorer: an idle highlight could freeze the view (the population was drawn inside the
  lookup and could match none). The arrival flash after the opening flight is gone, emphasis is
  gentler, highlights dim the rest only slightly and pick populations with a visible shape, and
  particle size follows the canvas so a 4K screen at scale 1 looks like any other.
- Both engines drew a 1 keV solar-wind peak beyond the termination shock, where there is no
  supersonic solar wind. It now ends at the model's 90 AU shock, flagged; the 3D view takes its
  boundary distances from the model instead of its own copies.
- `?focus=` with a name that is not a body or probe (for example `iss`) threw and left the view
  blank; an unknown name now opens on Earth.
- 3D explorer: camera flights between opposite directions passed through the focused body.
  Flights now turn along a great circle. Panning is off, since it moved the view center off the
  focused body; two-finger gestures zoom. The view no longer flips over the poles.
- 3D explorer: a tap on a touch screen now selects the orbit ring or planet under it.
- 3D explorer dose panel: a row whose depth lies beyond the thickest simulated wall printed
  "(capped at ${...})" literally. It now reads "(computed at 100 g/cm², the thickest simulated
  wall)".

### Removed

- Plotly.js, the spectrum explorer's former chart library (`plotly.js-dist-min`), from the
  dependencies, the bundles, the notices and the credits.
- The spectrum explorer's light palette and its theme listeners: nothing could switch to it, and
  four of its series colors fell below 3:1 contrast. The site is dark only.

## [0.1.0] - 2026-11-15

The first structured version. It carries the models and both explorers over from the prototype,
puts them on one model and one build, and adds the reference catalog, the wiki and the checks.

### Added

- The browser model as documented ES modules, one per population, with units and sources on
  every function. It reproduces the prototype model bit for bit.
- A catalog of 104 references with each bibliographic record checked against its publisher, and
  an audit that fails on a broken or unused citation.
- A wiki of 23 pages: one per population, plus shielding, dose, validation, the precomputed
  tables, the limits and the references. Pages cite the catalog and pull their source tables from
  it.
- A provenance manifest with a recorded hash for every precomputed table.
- One static site build: the 3D explorer, the spectrum explorer, the wiki and one-file offline
  copies of both explorers. No page loads anything from another origin, and a check enforces it.
- A small-screen layout for the 3D explorer, with the side panels as bottom sheets.
- Tests: parity of the browser model with the Python engine (49 integral fluxes and 3 doses),
  physical properties of the model, the 3D explorer's geometry, the catalog and the wiki.
- Tests for the Python engine, and a validation script that regenerates its results.

### Changed

- The orbit table is built at the reference engine's own orbit sampling, and its electron grid
  starts at 0.05 MeV, where the trapped-electron model starts returning flux.
- The 3D explorer draws the magnetopause with the Shue et al. (1997) formula, the one the
  reference engine uses and the one it cited. It had used the 1998 form.
- Text follows US spelling throughout.

### Fixed

- Trapped electrons below 1 MeV on low orbits were about 16 % low in the browser, because the
  first node of the orbit table fell where the model returns nothing.
- Several works were cited under the wrong authors, year or venue. The catalog now follows the
  publishers' records and notes each correction.
- The radial-scaling validation figure normalized its curves across a kink at 1 AU, which drew
  the solar particle curve 10 % low beyond 1 AU. The model was not affected.

### Known issues

- The nuclear de-excitation line shares of a flare sum to 1.01, so those lines are 1 % high.
- Four catalog entries could not be confirmed against a publisher record.
- The comparison with SHIELDOSE-2 at thin depths is unresolved; see the validation page.
