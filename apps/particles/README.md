# Particle primer

> Status: stable · Updated 2026-12-31 · Applies to: particle primer and film exports

Keep the identity of a particle separate from its interactions. The versioned
catalog in data/catalog.json is published at /particles/catalog.json. Preserve
the Hall IDs when adding entries. Each source_refs key must resolve in sources.
Godot uses its own copy and renderer.

To add an experiment, register its compatible species, assumptions and references
in src/experiments.js. Put quantitative calculations in a pure module with
explicit units and threshold tests. Keep display magnification, timing and
colors in the renderer. A schematic without a predictive model returns null.
For a transport replay, link to an actual track in paths and verify its identity
against the recorded event. Never treat a chosen diagram as a sampled outcome.

## Primer scenes

Keep lesson ids and variant order stable for saved URLs. Each exercise in
src/guide/investigate.js maps a prompt to an existing scene variant. Test
the feedback in tools/visual/guide.mjs when changing the choices. Atom and
ion views use the inspection controls in src/guide/view.js. Their camera and
sampling state are independent of the film timeline. Keep bound nucleon
colors, free matter waves and photon packets in src/material.js.

## Lesson script and flow

`src/guide/course.js` holds the teaching script. Each lesson has a question
(`ask`) that leads the page and a line that places the idea in space (`space`),
shown in the quiz box once its quiz is solved. The lesson's `body` stays the plain
statement of the idea for the manifest and the films. Keep `ask` and `space` short:
the UI audit allows 36 words in a lesson, beside the header, the quiz box and the
row that leads on.

`units` lists the symbols the lesson draws on its canvas. Details opens with them,
because a canvas cannot explain itself. Everywhere else, `write` and `rich` in
`src/guide/words.js` turn the units in a plain string into terms from
`apps/shared/terms`. On a canvas, `say(words, symbols)` in `src/guide/readout.js`
spells a quantity out on the page and keeps the symbols in a recorded film, so new
clips cut together with old ones.

## Quiz box

`src/guide/quiz.js` holds the box's states: closed, open, wrong, right and solved.
It is on the page in every lesson and mode, and `Answer` is the main action until
the quiz is solved. After that the main action is `Next`. `Skip to` moves on
without solving. An open quiz replaces the steps and puts an activity on hold.

The same file keeps progress in `localStorage` under `rs-primer-1`: the steps
seen, the quizzes solved and the last lesson. `#guide[data-stage]` is `explore`,
`check` or `done`. Every control works at any stage. The bare address opens the cover, and any `lesson` link
opens that lesson. The photon lesson opens in Watch on a first visit.

Light climbs in photon energy, so the ionization threshold follows ultraviolet.
A lesson's chapter comes from `chapters` in `src/guide/index.js`.

## Film export

From the repository root, build the site and select one or more presets.
The renderer uses the visual harness and ffmpeg.

```sh
node tools/build-site.mjs
node tools/render-collisions.mjs silicon-single silicon-shower compton photoelectric pair
```

Set COLLISION_OUTPUT to override ~/Build/radiation.space/films/collisions.
Each primer MP4 has a JSON sidecar. Preserve it with the shot. The film URL
exposes window.replay.ready, draw(t) for a normalized fraction from 0 to 1,
and snapshot() for the inputs, results, revision and references. Rebuild that
revision to repeat a shot. Playback seconds are editorial time.

## Illustrated lessons

The build exports /particles/lessons.json (schema 1). Use stable lesson IDs
and the variant URLs in the manifest. A URL uses a zero-based v and optional
normalized t. The film preset uses a one-based suffix, for example
`node tools/render-collisions.mjs guide-visible-3 guide-acceleration-1`.
The manifest supplies the exact preset alongside each variant. Lesson IDs
describe topics, separate from the particle IDs in the Hall catalog.

Regenerate water data with the Geant4 environment described in
engine/scripts/build_stopping.py and pass `--out site/static/water-stopping.json`.
The slider selects one computed row at a time. Its position does not represent
the distance through an absorber. The camera and illustrated tracks never
supply numerical energy-loss values.

## Silicon sweep and sodium

Rebuild the optical table with `node tools/build-silicon-optics.mjs`. The generator
verifies the input hashes and accepts two local source paths for offline builds.
The primer and silicon lab share the same energy mapping, wafer calculation and
drawing. Preset `sweep` renders the full energy scan. A lab link uses `mode=sweep`,
`thicknessUm` and normalized `t`. The wafer is bare, with no coating or substrate.

Use `guide-visible-3` for blue light on sodium, `guide-visible-4` for the
body-centered cubic unit cell and `guide-water-3` for the iron beam.

## Comparing lesson frames

Pause or scrub an animation, then choose another example to hold the same
fraction of playback. The address preserves the new variant and position.
Use this to compare the two proton ranges or the three photon outcomes.
The dashed dose curve is the other beam energy. Both curves are schematic.

In ionization, ultraviolet and interactions, the bar follows the incoming
photon's energy. The film sidecar records the selected outcome in
`result.incoming`, `result.unit` and `result.portions` (label and value pairs).
The result describes the whole event even when the frame precedes absorption.
Hydrogen and helium use rounded excitation or ionization energies. The 2 MeV
examples reuse the photon lab calculations. None of these examples samples
how often the event occurs.

## Isotope picker and decay scenes

Regenerate the offline rows from the Barns & Neutrons snapshot at
`c58b2eec49df490fb65f78fec9d413eb3c9e8d05` with
`python3 tools/build-isotopes.py ../barns-and-neutrons/data/fields/raw/iaea_ground_states.csv`
from this repository root. The importer checks the upstream provenance hash.
Rows retain Z, symbol, A, abundance (%), half-life, qualifier, unit, seconds, evaluated mass excess and its uncertainty in keV (null for extrapolated or missing masses), and
three reported mode fields. Only positive Z and nonnegative N are included.

`data/decays.json` maps LiveChart codes to portable scene descriptions. The actor
IDs follow Barns & Neutrons `scripts/atoms/nucleus_actor.gd`. The two paired
emission IDs extend that vocabulary. Each fixed transition gives daughter
changes dz and da, optional conversion site and incoming particle, and outgoing
symbols. Fission has variable products. The web adapter in `guide/decay.js`
uses the primer materials. No game checkout is needed to build or play.
