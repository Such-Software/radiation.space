# Particle primer

> Status: stable · Updated 2026-12-14 · Applies to: particle primer and film exports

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
