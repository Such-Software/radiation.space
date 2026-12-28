/**
 * The v2 link registry: every population, preset, place, orbit, event and flare has a slug; slugs
 * are link-safe and unambiguous; and no shipped slug ever changes or disappears.
 *
 * The snapshot is fixtures/url-registry-v2.json. A new slug is added to it with
 *   UPDATE_URL_REGISTRY=1 node --test apps/viz3d/test/registry.test.js
 * which appends additions, writes the file formatted as prettier would, and refuses to change or
 * drop a shipped one.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as R from '../src/state/registry.js';
import { ROWS, PRESETS, TOUR } from '../src/layers.js';
import { ORBIT_DEFS } from '../src/orbits.js';
import { PLANETS, MOON } from '../src/astro.js';
import { PROBES } from '../src/spacecraft.js';
import { DEFAULT_CTX } from '../src/state/schema.js';
import { WALLS, MOON_WALLS, DUR } from '../src/dose.js';
import { isUnreserved } from '../../shared/url.js';
import * as SR from '../../../model/index.js';

const FIXTURE = fileURLToPath(new URL('./fixtures/url-registry-v2.json', import.meta.url));
const HTML = fs.readFileSync(fileURLToPath(new URL('../index.html', import.meta.url)), 'utf8');

const current = () => ({
  rows: { ...R.ROW_SLUGS },
  presets: { ...R.PRESET_SLUGS },
  none: R.NO_LAYERS_SLUG,
  ctx: [...R.CTX_FLAGS],
  bodies: { ...R.BODY_SLUGS },
  probes: { ...R.PROBE_SLUGS },
  orbits: { ...R.ORBIT_SLUGS },
  free: R.FREE_SLUG,
  events: { ...R.EVENT_SLUGS },
  flares: [...R.FLARES],
  panels: [...R.PANELS],
  walls: { ...R.WALL_SLUGS },
  durations: { ...R.DURATION_SLUGS },
});

test('every population, preset, place, orbit and event has a slug', () => {
  assert.deepEqual(Object.keys(R.ROW_SLUGS).sort(), ROWS.map((r) => r.id).sort());
  assert.deepEqual(Object.keys(R.PRESET_SLUGS).sort(), Object.keys(PRESETS).sort());
  assert.deepEqual(Object.keys(R.ORBIT_SLUGS).sort(), ORBIT_DEFS.map((o) => o.key).sort());
  assert.deepEqual(Object.keys(R.BODY_SLUGS).sort(), ['sun', ...PLANETS.map((p) => p.key), MOON.key].sort());
  assert.deepEqual(Object.keys(R.PROBE_SLUGS).sort(), PROBES.map((p) => p.key).sort());
  assert.deepEqual(Object.keys(R.EVENT_SLUGS).sort(), Object.keys(SR.EVENTS).sort());
  assert.deepEqual(
    Object.keys(R.WALL_SLUGS).sort(),
    [...new Set([...WALLS, ...MOON_WALLS].map(String))].sort(),
  );
  assert.deepEqual(Object.keys(R.DURATION_SLUGS).sort(), [...DUR.map(([, d]) => String(d)), 'event'].sort());
});

test('flare classes and display flags are the ones the interface offers', () => {
  // The simulated event's popover builds its flare menu from the registry, so the two cannot drift.
  const timeline = fs.readFileSync(new URL('../src/now/timeline.js', import.meta.url), 'utf8');
  assert.match(timeline, /FLARES\.map\(/);
  assert.ok(R.FLARES.every((f) => /^[MX]\d+$/.test(f)));
  const ctx = [...HTML.matchAll(/data-ctx="([a-z]+)"/g)].map((m) => m[1]);
  assert.deepEqual([...R.CTX_FLAGS].sort(), [...ctx].sort());
  for (const f of DEFAULT_CTX) assert.ok(R.CTX_FLAGS.includes(f), f);
  for (const s of TOUR) for (const f of s.ctx || []) assert.ok(R.CTX_FLAGS.includes(f), f);
});

test('the tour storm stops name the event their text describes', () => {
  // Set explicitly, so a stop opens on it whatever event was chosen before.
  const stops = TOUR.filter((s) => s.event);
  assert.ok(stops.length >= 1);
  for (const s of stops) {
    assert.ok(Object.hasOwn(R.EVENT_SLUGS, s.event.key), s.title);
    assert.ok(R.FLARES.includes(s.event.flare), s.title);
    assert.ok(Number.isInteger(s.event.west), s.title);
  }
  const storm = TOUR.find((s) => s.title === 'A solar storm');
  assert.deepEqual(storm.event, { key: 'sep2003_oct28', flare: 'X17', west: 60 });
  assert.match(storm.text, /X17 flare at W60/);
  assert.match(storm.text, /28 October 2003/);
});

test('slugs are link-safe and unambiguous', () => {
  const rows = Object.values(R.ROW_SLUGS);
  for (const s of rows)
    assert.match(s, /^[a-z]+$/, `population slug ${s}: letters only, so band digits can follow`);
  assert.equal(new Set(rows).size, rows.length);
  const presets = [...Object.values(R.PRESET_SLUGS), R.NO_LAYERS_SLUG];
  for (const s of presets) assert.match(s, /^[a-z]+$/, `preset slug ${s}`);
  assert.equal(new Set(presets).size, presets.length);
  for (const s of R.CTX_FLAGS) assert.match(s, /^[a-z]+$/);
  const places = [
    ...Object.values(R.BODY_SLUGS),
    ...Object.values(R.PROBE_SLUGS),
    ...Object.values(R.ORBIT_SLUGS),
    R.FREE_SLUG,
  ];
  assert.equal(new Set(places).size, places.length, 'a focus slug names one place');
  for (const s of places) assert.match(s, /^[a-z][a-z0-9]*$/);
  for (const s of Object.values(R.EVENT_SLUGS)) assert.match(s, /^\d{4}[a-z]{3}\d{2}$/);
  for (const s of [
    ...R.FLARES,
    ...R.PANELS,
    ...Object.values(R.WALL_SLUGS),
    ...Object.values(R.DURATION_SLUGS),
  ])
    assert.ok(isUnreserved(s) && !s.includes('_') && !s.includes('.'));
});

test('no shipped slug changed or disappeared (additions only)', async () => {
  const now = current();
  let shipped = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
  const check = (a, b, path) => {
    if (Array.isArray(a)) {
      for (const x of a) assert.ok(b.includes(x), `${path}: ${x} was removed`);
    } else if (typeof a === 'object') {
      for (const [k, v] of Object.entries(a)) {
        assert.ok(Object.hasOwn(b, k), `${path}.${k} was removed`);
        assert.equal(b[k], v, `${path}.${k} changed from ${v} to ${b[k]}`);
      }
    } else assert.equal(b, a, `${path} changed`);
  };
  for (const [k, v] of Object.entries(shipped)) check(v, now[k], k);
  if (process.env.UPDATE_URL_REGISTRY) {
    shipped = now;
    // Written as the repo's formatter writes it, so `make check` passes without a format step.
    const prettier = await import('prettier');
    const options = { ...(await prettier.resolveConfig(FIXTURE)), filepath: FIXTURE };
    fs.writeFileSync(FIXTURE, await prettier.format(JSON.stringify(shipped), options));
  }
  assert.deepEqual(now, shipped, 'a slug was added: run with UPDATE_URL_REGISTRY=1 to record it');
});
