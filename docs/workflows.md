# Workflows

> Status: stable · Updated 2026-12-28 · Applies to: the whole repository

The common tasks, step by step. Commands run from the repository root.

## Run the checks

```
make check
```

It runs, in order: formatting, the tests, the reference audit, the table hashes, the generated
references, the document checks, the site build and the checks on the built site. It ends with
`check: passed`. Two hooks run it for us; activate them once with `git config core.hooksPath .githooks`. The
pre-commit hook runs the three fastest checks. The pre-push hook runs all of `make check` (about
ten seconds) and refuses the push when it fails: there is no CI behind a push, and a push to
`main` is published within minutes, so this is where a failing test is stopped.

The Python engine has its own tests, which need SpacePy:

```
make engine-check
```

## Look at the site

```
make site && make serve
```

The site is at `http://127.0.0.1:8080/`. To build somewhere other than `dist/`, set `SITE_OUT`.

The link-preview cards (`site/static/og.jpg`, `og-mission.jpg`), the PNG app icons and the two
install screenshots are rendered from a built site by `tools/render-cards.mjs`, with the visual
check's fake clock and frozen live data (below), so the same code gives the same pictures. Rerun
it after a visual change worth showing in link previews or the install dialog;
`--only og,icons,screens,mission` picks what to redraw (`mission` is the Fly to Mars card). It
needs playwright-core and a Chromium, named in its header.

Short films of the site for video work (the 3D view pulling back from the Space Station, the live
card, the explorer and the game) are recorded by `tools/render-films.mjs` from the films listed in
`tools/visual/films.mjs`. It drives the released site by default, with the day's space weather, one
16 ms frame at a time on the same fake clock, and joins the frames with ffmpeg into 1920 x 1080
films at 60 frames a second, so no frame is dropped however slowly the machine draws. Films go to
`~/Build/radiation.space/films`, never into the repository. The page is drawn at twice the
film's size and scaled down. A step can dim the page around one element (`spot`) or move the frame
onto it (`push`). `--site DIR --live https://radiation.space/` films a build that is not released
yet with the day's space weather.

## Check the look of a change

```
make visual                 # the working tree against main
make visual BASE=HEAD~1     # against any revision
```

`tools/visual/run.mjs` builds the site twice, at `BASE` and from the working tree, renders every
view in `tools/visual/views.mjs` from both with the same browser and GPU, and compares them. A view
is the same when at most 0.05 % of its pixels differ by more than a tenth of full scale and its
interface text (`hud.txt`) and state snapshot (`state.json`, from the 3D explorer's state hook,
`apps/viz3d/src/testhook.js`) are unchanged. It exits with 1 when any view differs. Nothing is stored in the
repository: the report is `~/Build/radiation.space/visual/latest/report.html` (set `VISUAL_DIR` to
put runs elsewhere), with the base, working-tree and difference images side by side. A base
revision is built once and reused.

Run it before merging a change under `apps/viz3d/src/` that alters drawing (the scene, the
shaders, `styles.css`) and for every step of a refactor that should change nothing. A refactor
expects every view the same; a visual change expects exactly the views it meant to change.

It needs playwright-core and a Chromium, which are not dependencies of the site. Point
`PLAYWRIGHT_CORE` at a playwright-core folder and, optionally, `CHROME` at a browser; without
`CHROME` it looks for Chrome, then `chromium` on `PATH`, then Playwright's browser cache, and never
downloads one. `make visual` prints the setup when either is missing.

What keeps two renders of the same code identical:

- The page runs on a fake clock that starts paused at the view's time and steps in 16 ms frames,
  with `Math.random` seeded; CSS animations are finished or held before the screenshot.
- Live data come from `tools/visual/fixtures/live`, served at `/live/` and current at
  `FIXTURE_NOW` in `views.mjs`: the ingest job's own output (the latest windows, the summary, the
  archive index, the rollups, the storm episodes) for one snapshot of NOAA's files. A view with
  `live: 's1'` reads `tools/visual/fixtures/live-s1` laid over it: the same snapshot with a
  synthetic S1 storm in progress and a four-hour GOES outage, for the storm, replay and time panel
  views. The network is never used.

To refresh the fixtures, save a snapshot of the upstream files and run the ingest code on it:
`node tools/visual/live-fixture.mjs --fetch DIR`, then
`node tools/visual/live-fixture.mjs --upstream DIR`, which prints the `FIXTURE_NOW` to set in
`views.mjs`. Nothing in them is written by hand.

- 3D views are v2 links with `nohl=1` and `shot=1`, so idle highlights never fire and there is
  no opening flight, welcome or hint; scene views also hide the interface.
- The footer's build revision is written the same in both builds.

Options: `--views a,b` renders only those views; `--profile swiftshader` renders on the CPU (the
default off macOS; scene views at half size), and renders compare only within one profile.
`--update` stores the working tree's renders as goldens under `VISUAL_DIR/golden/<profile>/`, and
`--golden` later compares against them instead of a base build, for drift across many commits.

To add a view, append it to `VIEWS` in `tools/visual/views.mjs` (the fields are described at the top
of the file). `npm test` checks that its name is unique, its selectors exist on the page and, for
the 3D explorer, that its query is a v2 link the codec reads in full and writes back unchanged.
A base revision older than the v2 codec does not read these links, so compare against one that
has it.

Verification: on an unchanged tree, `make visual` reports every view the same.

## Add a primer activity

1. Add an optional `activity` factory to the lesson, as in
   [light.js](../apps/particles/src/guide/light.js). Keep the existing variants, readings and
   drawing function for Watch, the quiz, links to specific frames and film capture.
2. Share the calculation and renderer between the guided lesson and the experiment.
   [The photon bench](../apps/particles/src/guide/photon-bench.js) keeps Explore and Challenge
   settings separate. On entry from Watch it uses the current wavelength and detector exposure.
3. Use [activity.js](../apps/particles/src/guide/activity.js) for the mode buttons, range controls,
   announcements, animation clock and cleanup. Populate `controls` and `actions`. Pass the session
   abort signal to any listeners that outlive those nodes. Give drag actions a keyboard equivalent.
4. Return `enter`, `paint`, `pause`, `moving`, `advance`, `watchSettings` and `write`.
   Call `changed()` after student input. The host calls `advance(seconds)` while it returns true.
   Paint from the current state so resizing never advances a task. Provide an immediate result
   with reduced motion. Call `complete()` when the student solves the last goal.
5. Check the outcome and its tolerance against the model in `apps/particles/test`. Exercise the
   controls, goal feedback and return to Watch in `tools/visual/guide.mjs`.

## Change a model

The Python engine is the reference, so a change starts there.

1. Change the model in `engine/spacerad/`, name its source in the module docstring, and add or
   update a test in `engine/tests/`.
2. `make engine-check`, then `make validate`, and read what changed in the validation results.
3. Port the change to the matching module in `model/src/`. Cite the source as `[ref:<id>]`.
4. `make fixture` to refresh the reference values, then `make check`.
5. If the stated accuracy changed, update the component's entry in `data/models.json`; the wiki
   renders it.
6. Describe the change in `CHANGELOG.md`.

Verification: the parity tests pass, and the validation results changed only where you expect.

## Add or correct a reference

1. Add the entry to `data/references.json` under an id of the form `author_year`. Fill the
   fields its kind requires; `node tools/ref-audit.mjs` names any that are missing.
2. Check the title, authors, year and venue against the publisher's record. Only then set
   `"verify": true`, with the date in `"accessed"`. If you cannot confirm it, leave it false
   and say what you tried in `"note"`. Do not invent a title to satisfy the schema.
3. Record what it is used for as a row in `data/provenance.json`, and cite it where it is used.
4. `make reference`, then `make check`.

Verification: the audit reports that every citation resolves, and the entry appears on the
wiki's references page with its uses.

## Add a wiki page

1. Create `site/wiki/<page>.md` with the front matter fields `title`, `summary`, `status` and
   `updated`.
2. List the page in `site/wiki/nav.json`.
3. Cite works as `[@<id>]`. Pull tables from their owner with a directive on a line of its own:
   `{{sources: <section>}}`, `{{model: <id>}}`, `{{models}}`, `{{references}}`,
   `{{data-manifest}}`, `{{not-modeled}}` or `{{include: <path>}}`.
4. Link other pages as `<page>.md`.

Verification: `make site` stops with a message naming the page if a citation, a link or a
directive is wrong.

## Rebuild a precomputed table

The tables under `data/` come from the Python engine. See [../engine/README.md](../engine/README.md)
for the environment.

```
python engine/scripts/build_orbit_data.py       # trapped spectra and field sampling per orbit
python engine/scripts/build_trapped_data.py     # belt structure for the 3D explorer
python engine/scripts/build_shield_data.py      # repack the Geant4 matrices for the browser
python engine/scripts/build_moon_data.py        # the same for lunar ground
node tools/data-manifest.mjs --write            # record the new hashes
make fixture && make check
```

Verification: `node tools/data-manifest.mjs --check` passes, and the parity tests pass.

Never edit a table by hand. The hash check exists to catch exactly that.

## Refresh the phi table

The modulation potential φ for a date comes from the monthly series of Usoskin et al. (2017),
which the Oulu Cosmic Ray Station keeps up to date. The model holds the newest month it has and
states its age, so nothing fails when the table is old; refresh it quarterly, or when the file
date on the [Oulu φ page](https://cosmicrays.oulu.fi/phi/phi.html) changes.

1. Download Dataset 2, `https://cosmicrays.oulu.fi/phi/Phi_mon_2017.txt`, to a scratch directory.
2. Regenerate both tables from it:

   ```
   python engine/scripts/build_phi_monthly.py <scratch>/Phi_mon_2017.txt --retrieved <YYYY-MM-DD>
   ```

   The script refuses a file that leaves a month out or that disagrees with Table 2 of the paper
   (1951 to 2016), and lists the recent months the station has revised since the last refresh.

3. `node tools/data-manifest.mjs --write`, and update the last month and the retrieval date in the
   manifest descriptions, in the `gcr` row of `data/provenance.json` and in
   `site/wiki/reading-the-numbers.md` and `site/wiki/galactic-cosmic-rays.md`.
4. `node tools/build-mission-data.mjs` (the Mars game reads the table; see below), then
   `node tools/data-manifest.mjs --write` again.
5. `make fixture`, `make engine-check` and `make check`. The parity fixture carries a dated case,
   so a revised month shows up there.
6. Add a line to `CHANGELOG.md` and commit.

Verification: `data/phi_monthly.json` ends at the newest month of the downloaded file, and the
checks pass.

## Add a storm to the library

1. Pick the window (a few quiet days before and after) and find SWPC's primary satellites of the
   time: NCEI's XRS readme lists them for X-rays [ref:ncei_xrs_readme_2025]; for protons, check
   that the candidate's ≥10 MeV peak matches SWPC's event list [ref:swpc_sep_list].
2. Add the storm to `services/ingest/library/storms.json`: title, window, share time, summary, and
   each flare, proton peak, Kp maximum and ground level enhancement with its `ref` and `as`
   (whose reading it is). Every ref must be in `data/references.json`.
3. Add its sources to `services/ingest/library/requests.json`: `ncei_eps` (GOES-6 to -12, with
   `hepad`), `ncei_epead` (GOES-13 to -15), `ncei_xrs`, `gfz_kp`, `omni_1min`. For GOES-16 and
   later, download the SGPS `sgps-l2-avg5m` and XRS `xrsf-l2-avg1m_science` days of the window
   from NCEI into a directory and run
   `cd engine && python scripts/build_library_seed.py --storm <id> --raw <dir> [--satellite N]`,
   then request the `seed` importer.
4. Run `node services/ingest/backfill.mjs --out <local live dir> --storm <id>`: every job must
   finish and every check pass. Add trimmed upstream fixtures to
   `services/ingest/test/fixtures/library/` when a new instrument era appears.
5. `make check`, and for a seed also the engine tests. Once deployed, the job imports the storm
   by itself within a few runs; `library/state.json` in the live directory shows its progress.
   The history step then computes its dose-now history (`derived/history.json` shows what is
   pending), and the next step below adds it to the SEP validation.

## Rebuild the dose-now history and the SEP validation

The job rebuilds the history by itself after a deploy that changes the model revision. On a
developer machine, and to refresh the SEP validation (needed after a change to the fit, the
model's reference events or the library):

```
node services/ingest/backfill.mjs --out <local live dir>        # the library, if not there yet
node services/ingest/history.mjs --out <local live dir> --all \
  --sep-extract engine/validation/inputs                         # about 25 minutes
cd engine && python validation/run_validation.py                 # the engine venv, with SpacePy
```

`--sep-extract` writes `engine/validation/inputs/library_derived_<storm>.ndjson.gz`: every
five-minute point of each solar particle event in the storm windows, with the spectrum the
history used and the GOES channels it was fitted to, each point checked against the history row
of the same minute. It refuses a storm whose history is missing or of another revision.
`run_validation.py` integrates the spectra over each event and compares them with the reference
events of `model/src/sep.js` (section "SEP spectra fitted to GOES in the storm library" of
`VALIDATION_RESULTS.md`, shown on the wiki's Validation page).

Verification: the extract reports as many points checked against the history as it wrote, and
the validation's fluences above 10 MeV agree with the GOES channel sums.

## Rebuild the Mars game data

`data/mission.json` is computed from the browser model, the shielding table, the planet
elements, the monthly phi table (`data/phi_monthly.json`) and two source files in
`engine/spacerad/data/`. Rebuild it after any change to those, which includes every refresh of
the phi table (above).

```
node tools/build-mission-data.mjs               # a few seconds
node tools/data-manifest.mjs --write
npm test
```

Verification: `apps/mission/test/data.test.js` passes; it recomputes a sample of the file with
the generator's own functions and fails on any drift. The storm table
(`sep_storms_cycle23.csv`) and the alert table are transcriptions: correct a row there, with a
note saying why, never in the JSON.

## Turn analytics on or off

The site runs no analytics unless it is configured. A hosting deployment passes the
configuration as JSON in the `SITE_ANALYTICS` environment variable at build time; ours does so
from Fleet, so this repository carries no company value. A self-hosted copy can instead commit
`site/analytics.json`. The variable wins when both are present. The shape is the same:

```json
{
  "provider": "umami",
  "script_url": "https://stats.example.org/script.js",
  "website_id": "00000000-0000-0000-0000-000000000000",
  "domains": ["example.org"]
}
```

`domains` lists the hostnames that may report; a preview, a local build or a copy hosted
elsewhere stays silent. Unset the variable, or delete the file, to turn analytics off.

Verification: `make site` prints the analytics line, `make check` confirms that every hosted
page declares the matching policy and that the one-file copies carry nothing, and the wiki's
privacy section states what the build does.

## Turn the updates form on or off

The contact page (`site/wiki/contact.md`) carries an email form only when the deployment
configures one, as JSON in the `SITE_SIGNUP` environment variable at build time or in a
committed `site/signup.json`. The variable wins when both are present. The file in this
repository is radiation.space's own; a copy hosted elsewhere should delete it or name its own
endpoint, which also refuses other origins.

```json
{ "endpoint": "https://api.example.org/subscribe", "app": "example", "contact": "hello@example.org" }
```

The form posts `{email, app}` as JSON to `endpoint` and expects `{ok: true}` or `{error}`. Our
endpoint is the shared signup service (double opt-in, described in the company docs under
`infra/shared-signup-service.md`). `contact` is optional and prints a mail link on the page.
The build adds the endpoint's origin to `connect-src` and nothing else; `form-action` stays
closed because the form is sent by script. A successful signup fires the Umami `lead` event
without the address. The `{{signup}}`, `{{signup-notice}}` and `{{contact}}` directives render
the form, what the privacy section says about it, and the address.

## Search engines and link previews

The build writes `sitemap.xml` with every hosted page, and each page names its public address
in a canonical link. `site-check` fails when a hosted page is missing from the sitemap. A wiki
page picks its link-preview card with `card: og-<name>` in its front matter; the cards are
rendered by `node tools/render-cards.mjs --only apps` and committed under `site/static/`.

## Change the reference pages

`tools/lib/pages.mjs` writes `isotopes/`, `lessons/` and `storms/` on every build. The text comes
from the owners of the data, so change it there:

- **Isotopes:** the primer's nuclide table, through `tools/lib/isotopes.mjs`. An isotope gets a page
  when it is stable, natural, lives at least a day or is on the short list `ALSO`, and so does
  everything it decays into. The others are listed on their element's page.
- **Lessons:** the lesson modules, `course.js` and the quizzes. Each page needs a still. After a scene
  changes, build the site and run `node tools/render-lessons.mjs <lesson>`.
- **Storms:** `services/ingest/library/storms.json`. After adding a storm, give it an address in
  `SLUG`, run `node tools/build-storm-series.mjs` once the live archive holds it, then
  `node tools/data-manifest.mjs --write`.

Check the look with `node tools/visual/pages.mjs`, or pass a revision to check the live site.

## Update the public mirror

After a push to our own remote, publish `main` to
[GitHub](https://github.com/Such-Software/radiation.space):

```
make mirror
node tools/mirror.mjs --check     # says whether the mirror is up to date
```

The mirror has the same files, messages and dates. Its commit hashes differ from ours, because an
address outside such.software becomes a GitHub no-reply address. A push never rewrites what the mirror holds.
Apply an accepted pull request here, then publish; never merge it on GitHub.

## Cut a release

1. Set the version in `package.json` and `engine/pyproject.toml`; they must agree.
2. Move the entries in `CHANGELOG.md` under the new version and date.
3. `make check` and `make engine-check`.
4. Tag the commit `v<version>`.
5. Build the site from that tag. The footer of every page then shows the version and the commit.

Publishing the built site to a host is outside this repository.

## Reusable checklist

- [ ] The task ended with the verification its section names.
- [ ] Generated files were regenerated, not edited.
- [ ] `CHANGELOG.md` describes anything a user would notice.

## Nuclear collision lab

Run `node tools/build-site.mjs`, then `node tools/visual/lab.mjs` with the same Chromium
environment as the [replay checks](#cosmic-ray-replays). The lab and its offline copy
use the same sampled geometry. The URL records the species, kinetic energy per nucleon,
offset as a fraction of summed radii, seed, clock fraction, observer frame and camera preset.

The default `/lab/` route replays reactions. To embed a worked example in a lesson,
link to `/lab/?mode=events&run=Fe56-1&event=1&product=1&frame=lab&view=polar&t=1`.
Run keys pair a projectile with kinetic energy in GeV/n. Event and product ordinals
start at 1. The standalone copy supports the same query string. Select **CM**
and verify that neutron 1 crosses 90°. Use **Event** to compare the extremes,
then check **Analyze** against [the event generator](../engine/GEANT4.md).

For reuse in another viewer, read schema 1 from `site/static/reactions.json` and
pass a single entry from `run.events` to `reaction(event, 'cm')` in
`apps/collisions/src/reactions.js`. The module has no DOM, rendering or package
dependencies. Keep the run key, seed, zero-based event ID, original product order,
generator provenance and residuals with any extracted example. A product index is
local to one event. Its direction and speed describe the vertex only. The sketch
of the approach and the projected overlap are separate from Geant4.

Open `/lab/?view=beam`. Check the projected count at zero offset, then move past 1.00×.
Switch frames, verify that the projected count is unchanged and play to first contact.
Choose **Replay ISS impact** and follow magnesium-25 into the recorded history. The calculated
geometry must never relabel or modify the fixed Geant4 tracks.

## Cosmic ray replays

Open `/collisions/` from More in the 3D explorer. Choose **ISS wall** or
**Atmosphere**, then Iron-56, Proton, Helium-4 or Gamma ray. Changing the projectile
starts its recorded event unless reduced motion is enabled. Direct links can specify both values, for example
`/collisions/?scene=wall&particle=gamma` or `/collisions/?scene=atmosphere&particle=alpha`.
The particle keys match Geant4 names (`Fe56`, `proton`, `alpha`, `gamma`).

- Drag the timeline to seek. Drag the scene to orbit, Shift-drag to pan, and
  scroll or pinch to zoom. Manual framing persists across replays and projectile changes
  on the same target. The curved arrow restores the cinematic camera.
- Hover while paused to read the particle name and kinetic energy at birth. Tap a track to
  pause and open its history. Use **Replay chain** to follow its ancestors at variable
  speed. The URL saves the selected track by event-local ID, for example
  `/collisions/?scene=atmosphere&particle=proton&track=5901`. Tap empty space to clear it.
- Open **Legend** to highlight a family. The original iron-on-aluminum and
  proton-in-air events also have guided traces. The air view expands horizontal
  distances by three, or twelve in the pair close-up. Clear the width checkbox for
  equal spatial scales.

The [replay guide](../site/wiki/collisions.md) links the eight individual histories.
[Geant4 event generation](../engine/GEANT4.md) documents their seeds, geometry,
display cuts, units and how to regenerate them. Each particle starts with the same
total energy for a given target, 56 GeV at the wall or 80 GeV in air. The cabin
count includes each track once when it first crosses the lower face of the slab.
A track born in cabin air increases the total but need never cross the slab.
The approach before time zero, the Blender cabin, Earth and the glow illustrate
the scene. Only the simulated aluminum sheet and surrounding media affect the wall
event. The standalone build is `dist/download/radiation-space-collisions.html`.

The cutaway and the Block 4 studio shots share the Blender scene in
`such-graphics`. To refresh the web model from that checkout, run these commands
from the root of this repository. The replay adds its own transparent roof
and draws the tracks over the cabin to keep every path visible.

```sh
out="$HOME/Build/such-graphics/cabin"
blender -b --python-exit-code 1 -P "$HOME/src/such-graphics/campaigns/motion/cabin.py" -- "$out" --export "$out/rs-cabin.glb"
cp "$out/rs-cabin.glb" apps/collisions/assets/cabin.glb
```

With the same browser setup as the other films, run the following after building.

```sh
node tools/visual/collisions.mjs
node tools/render-collisions.mjs
```

The first runs the interaction and layout checks on six device profiles. The
second writes four silent 1080p clips at 30 fps to
`~/Build/radiation.space/films/collisions/`. The wide clips include an approach
before the clock starts. The fraction of recorded time at video second t is
`1.13 * min(1, t / 14) - 0.13`, with negative values for the approach and a
one-second hold at the end. Set `COLLISION_OUTPUT` to use another output folder
and pass clip names such as `wall wall-branch` to render a subset. The two branch clips start
4.2 percent of the timeline before impact. The air close-up ends at 68 percent
of the timeline to frame pair production and annihilation. The data files in
`site/static/events/` are also the inputs to the Barns & Neutrons development
preview and the such-graphics film projections.
