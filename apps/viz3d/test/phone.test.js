/**
 * The phone layout's and share's pure parts (live-ux T12, T14, T15): the sheets' detents, the
 * device tier, Places' words, the coach line's words, and what a shared view is called.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { detentAfter } from '../src/hud/sheets.js';
import { tierOf, TRACER_SCALE } from '../src/scene/tier.js';
import { orbitDetail, lightHours } from '../src/now/places.js';
import { coachText } from '../src/story/coach.js';
import { viewText } from '../src/now/share.js';
import { PHONE, LANDSCAPE } from '../src/now/media.js';
import { ORBIT_DEFS } from '../src/orbits.js';
import { PRESETS, EVERYTHING } from '../src/layers.js';
import { AU_PER_LIGHT_DAY } from '../src/spacecraft.js';
import fs from 'node:fs';

test('a sheet handle: a tap switches the height, a drag up is full, down is half or closed', () => {
  assert.equal(detentAfter('half', 0), 'full');
  assert.equal(detentAfter('full', 3), 'half');
  assert.equal(detentAfter('half', -80), 'full');
  assert.equal(detentAfter('full', -80), 'full');
  assert.equal(detentAfter('full', 120), 'half');
  assert.equal(detentAfter('full', 300), 'close', 'a long swipe from full closes');
  assert.equal(detentAfter('half', 80), 'close');
  assert.equal(detentAfter('half', 30), null, 'too short to count');
  assert.equal(detentAfter('half', -20), null);
});

test('the low tier is a touch device with few cores or little memory', () => {
  assert.equal(tierOf({ coarse: true, cores: 4 }), 'low');
  assert.equal(tierOf({ coarse: true, cores: 8, memoryGB: 4 }), 'low');
  assert.equal(tierOf({ coarse: true, cores: 8, memoryGB: 8 }), 'full');
  assert.equal(tierOf({ coarse: true }), 'full', 'unknown hardware is not assumed weak');
  assert.equal(tierOf({ coarse: false, cores: 2, memoryGB: 2 }), 'full', 'a mouse is a desktop');
  assert.equal(TRACER_SCALE.low, 0.5);
});

test('Places names each orbit by its altitude and inclination, and probes by light time', () => {
  const iss = ORBIT_DEFS.find((o) => o.name === 'ISS');
  assert.equal(orbitDetail(iss), '400 km, 51.6°');
  for (const o of ORBIT_DEFS) assert.ok(orbitDetail(o).length > 0, o.key);
  assert.equal(lightHours(null, [1, 0, 0]), null);
  assert.ok(Math.abs(lightHours([1 + AU_PER_LIGHT_DAY, 0, 0], [1, 0, 0]) - 24) < 1e-9);
});

test('the coach line speaks to a mouse or a finger', () => {
  assert.match(coachText({ touch: false, phone: false }).line, /scroll to zoom, click a planet/);
  assert.match(coachText({ touch: true, phone: false }).line, /pinch to zoom, tap a planet/);
  assert.equal(coachText({ touch: true, phone: true }).line, 'Drag to look around. Pinch to zoom.');
  assert.equal(coachText({ touch: false, phone: false }).tour, 'Take the tour');
  assert.equal(coachText({ touch: true, phone: true }).tour, 'Tour');
});

test('a shared view is named by its preset, else by where it is', () => {
  const v = (layers, focus = 'earth', bodyName = 'Earth', follow = null) =>
    viewText({ layers, focus, follow, bodyName });
  assert.equal(v(PRESETS['Radiation belts'].layers), "Earth's radiation belts in 3D");
  assert.match(v(PRESETS['Jovian electrons'].layers, 'sun', 'Sun'), /^Jupiter's electrons/);
  assert.equal(v(EVERYTHING, 'mars', 'Mars'), 'Space radiation around Mars, in 3D');
  assert.match(v(EVERYTHING, 'free', null), /from the Sun to the heliopause/);
  assert.match(v(EVERYTHING, 'earth', 'Earth', 'geo'), /spacecraft orbit/);
});

test('the stylesheets spell the phone queries as media.js does', () => {
  const dir = new URL('../css/', import.meta.url);
  const css = fs
    .readdirSync(dir)
    .map((f) => fs.readFileSync(new URL(f, dir), 'utf8'))
    .join('\n');
  assert.ok(css.includes(`@media ${PHONE} {`), PHONE);
  assert.ok(css.includes(`@media ${LANDSCAPE} {`), LANDSCAPE);
  // every phone block is the full query, never the narrow width alone
  assert.doesNotMatch(css, /@media \(max-width: 760px\) \{/);
  assert.doesNotMatch(
    css,
    /@media \(min-width: 761px\)(?! and \(min-height: 501px\)| and \(max-width: \d+px\) and \(min-height: 501px\))/,
  );
});

test('Learn and Play are on the first screen of every layout, and the tabs are named in words', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const part = (from, to) => html.slice(html.indexOf(from), html.indexOf(to, html.indexOf(from)));
  for (const nav of [part('class="nc-id"', '</div>'), part('id="sitebar"', '</nav>')]) {
    assert.match(nav, /href="\{\{root\}\}particles\/"[^>]*>Learn</);
    assert.match(nav, /href="\{\{root\}\}mission\/"[^>]*>Play</);
  }
  const tabs = [...part('id="tabbar"', '</nav>').matchAll(/<span>([^<]+)<\/span>/g)].map((m) => m[1]);
  assert.deepEqual(tabs, ['Layers', 'Places', 'Probe', 'Dose', 'More']);
});
