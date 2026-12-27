/** The static reference pages, built from the real data, and the facts on the isotope pages. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildPages } from '../lib/pages.mjs';
import * as iso from '../lib/isotopes.mjs';
import { ELEMENT_NAMES } from '../lib/elements.mjs';
import { repoRoot } from '../lib/files.mjs';
import { lessons } from '../../apps/particles/src/guide/index.js';

const ROOT = repoRoot(import.meta.url);
const pages = {};
const heads = {};
let last;
const { sitemap } = buildPages({
  root: ROOT,
  site: { version: '0.0.0', revision: 'test' },
  cssHref: 'assets/pages.css',
  stormJs: 'assets/storm.js',
  sharedHead: (root, page) => ((last = page), ''),
  emit: (rel, html) => ((pages[rel] = html), (heads[rel] = last)),
});
const get = (id) => iso.isotopes.get(id);
const near = (a, b, tolerance) => assert.ok(Math.abs(a / b - 1) < tolerance, `${a} is not near ${b}`);

test('every page is listed once and has its own title and description', () => {
  const rels = Object.keys(pages);
  assert.deepEqual(sitemap.map((p) => p.path).sort(), rels.sort());
  for (const key of ['title', 'description'])
    assert.equal(new Set(rels.map((r) => heads[r][key])).size, rels.length, `a ${key} is used twice`);
  for (const rel of rels) assert.doesNotMatch(pages[rel], /undefined|NaN|\{\{|>null</, rel);
});

test('every lesson, storm and element has a page', () => {
  for (const l of lessons) assert.ok(pages[`lessons/${l.id}.html`], l.id);
  const { storms } = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'services/ingest/library/storms.json'), 'utf8'),
  );
  assert.equal(Object.keys(pages).filter((r) => /^storms\/(?!index)/.test(r)).length, storms.length);
  assert.equal(ELEMENT_NAMES.length, 118);
  for (const name of ELEMENT_NAMES) assert.ok(pages[`isotopes/${name.toLowerCase()}.html`], name);
  // Spot checks that the names sit at the right atomic numbers.
  for (const [z, name] of [
    [13, 'Aluminum'],
    [55, 'Cesium'],
    [74, 'Tungsten'],
    [92, 'Uranium'],
    [118, 'Oganesson'],
  ])
    assert.equal(ELEMENT_NAMES[z - 1], name);
});

test('the structured data parses and ends on the page itself', () => {
  for (const [rel, html] of Object.entries(pages)) {
    const [crumbs] = JSON.parse(html.match(/application\/ld\+json">(.*?)<\/script>/s)[1]);
    assert.equal(
      crumbs.itemListElement.at(-1).item,
      `https://radiation.space/${rel.replace(/index\.html$/, '')}`,
    );
  }
});

test('half-lives keep the digits and the limits of the table', () => {
  const text = (id) => iso.lifeText(get(id));
  assert.equal(text('Cs-137'), '30.08 years');
  assert.equal(text('U-238'), '4.468 billion years');
  assert.equal(text('Ra-226'), '1,600 years');
  assert.equal(text('Fe-60'), '2.62 million years');
  assert.equal(text('Te-130'), 'more than 0.79 × 10²¹ years');
  assert.equal(text('Fe-56'), 'Stable');
});

test('mass, binding energy and activity match published values', () => {
  near(iso.atomicMass(get('U-238')), 238.050787, 1e-7); // AME2020
  near(iso.bindingPerNucleon(get('Fe-56')), 8.7904, 1e-4); // AME2020
  near(iso.activityPerGram(get('Ra-226')), 3.66e10, 0.01); // one gram of radium is about a curie
  near(iso.activityPerGram(get('Cs-137')), 3.21e12, 0.01);
  assert.equal(iso.activityPerGram(get('Te-130')), null, 'a limit gives no activity');
  assert.equal(iso.activityPerGram(get('Be-8')), null, 'no gram of beryllium-8 can exist');
});

test('the natural decay chains end where they should, and every member has a page', () => {
  const paged = new Set(iso.pageIsotopes());
  for (const [parent, end] of [
    ['U-238', 'Pb-206'],
    ['U-235', 'Pb-207'],
    ['Th-232', 'Pb-208'],
  ])
    assert.deepEqual(
      iso
        .chain(get(parent))
        .filter((r) => r.status === 'Stable')
        .map((r) => r.id),
      [end],
    );
  for (const row of paged) for (const member of iso.chain(row)) assert.ok(paged.has(member), member.id);
});

test('each decay conserves nucleons and charge in its daughter', () => {
  for (const row of iso.isotopes.values())
    for (const d of iso.decays(row)) {
      if (!d.daughter) continue;
      assert.ok(d.daughter.a <= row.a, `${row.id} ${d.code}`);
      if (/^(B-|EC|B\+|EC\+B\+)$/.test(d.code)) assert.equal(Math.abs(d.daughter.z - row.z), 1);
      if (d.code === 'A') assert.deepEqual([row.z - d.daughter.z, row.a - d.daughter.a], [2, 4]);
    }
});

test('the hourly storm series reproduces the sourced proton and Kp peaks', () => {
  const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')).storms;
  const series = read('data/storm_series.json');
  for (const s of read('services/ingest/library/storms.json')) {
    const max = (c) => Math.max(...series[s.id][c].filter((v) => v !== null));
    near(max('protons_ge10'), Math.max(...s.protons.map((p) => p.ge10_pfu)), 0.06);
    assert.equal(max('kp'), s.kp_max.value);
    for (const t of s.kp_max.t)
      assert.equal(series[s.id].kp[(Date.parse(t) - Date.parse(series[s.id].t0)) / 108e5], s.kp_max.value);
  }
});
