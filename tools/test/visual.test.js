/**
 * The visual harness's pure parts, without a browser: the pixel comparison, the text diff, and the
 * view list (names, addresses, selectors, the frozen live fixture). The browser runs only in
 * `make visual`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { compareRGBA, diffLines } from '../visual/diff.mjs';
import { VIEWS, DEFAULT_HUD, FIXTURE_NOW, resolveView, viewHref } from '../visual/views.mjs';
import { decode, encode } from '../../apps/viz3d/src/state/url.js';
import { V2_KEYS } from '../../apps/viz3d/src/state/codec.js';
import { PRESENTATION_KEYS, DEV_KEYS } from '../../apps/viz3d/src/state/schema.js';

const ROOT = new URL('../../', import.meta.url).pathname;
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

/** A w x h RGBA image filled with one color. */
const fill = (w, h, rgba) => {
  const a = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) a.set(rgba, i * 4);
  return a;
};

test('identical images match with no differing pixel', () => {
  const a = fill(8, 4, [10, 20, 30, 255]);
  const r = compareRGBA(a, a.slice(), 8, 4);
  assert.equal(r.differing, 0);
  assert.equal(r.ratio, 0);
  assert.equal(r.box, null);
  assert.equal(r.pass, true);
  assert.equal(r.mask.length, 32);
});

test('a pixel differs only beyond the threshold, in any channel', () => {
  const a = fill(4, 4, [100, 100, 100, 255]);
  const b = a.slice();
  b.set([125, 100, 100, 255], 0); // 25 of 255: below 0.1
  b.set([100, 100, 127, 255], 4 * 6); // 27 of 255: above 0.1, at x 2, y 1
  b.set([100, 100, 100, 200], 4 * 13); // alpha: at x 1, y 3
  const r = compareRGBA(a, b, 4, 4, { threshold: 0.1, maxRatio: 0 });
  assert.equal(r.differing, 2);
  assert.equal(r.ratio, 2 / 16);
  assert.deepEqual(r.box, { x: 1, y: 1, w: 2, h: 3 });
  assert.equal(r.pass, false);
  assert.deepEqual(
    [...r.mask].flatMap((m, i) => (m ? [i] : [])),
    [6, 13],
  );
});

test('the pass mark is a share of the pixels', () => {
  const a = fill(100, 10, [0, 0, 0, 255]);
  const b = a.slice();
  b.set([255, 255, 255, 255], 0);
  assert.equal(compareRGBA(a, b, 100, 10, { maxRatio: 0.001 }).pass, true);
  assert.equal(compareRGBA(a, b, 100, 10, { maxRatio: 0.0009 }).pass, false);
  assert.equal(compareRGBA(a, b, 100, 10).pass, false, 'default: at most 0.05 % of pixels');
});

test('images of the wrong size are refused', () => {
  assert.throws(() => compareRGBA(fill(2, 2, [0, 0, 0, 0]), fill(2, 3, [0, 0, 0, 0]), 2, 2), /2 x 2/);
});

test('compareRGBA survives being sent to the browser as source text', () => {
  const remote = new Function('return ' + compareRGBA.toString())();
  const a = fill(3, 3, [0, 0, 0, 255]);
  const b = a.slice();
  b.set([0, 255, 0, 255], 16);
  const { mask, ...here } = compareRGBA(a, b, 3, 3);
  const { mask: m2, ...there } = remote(a, b, 3, 3);
  assert.deepEqual(there, here);
  assert.deepEqual([...m2], [...mask]);
});

test('text diffs show the changed lines only', () => {
  assert.deepEqual(diffLines('a\nb\nc', 'a\nb\nc'), []);
  assert.deepEqual(diffLines('a\nb\nc', 'a\nB\nc'), ['- b', '+ B']);
  assert.deepEqual(diffLines('a\nc', 'a\nb\nc'), ['+ b']);
  assert.deepEqual(diffLines('x\ny', ''), ['- x', '- y', '+ ']);
});

test('views have unique names, sizes and known pages', () => {
  const names = VIEWS.map((v) => v.name);
  assert.equal(new Set(names).size, names.length, 'names are unique');
  for (const v of VIEWS.map(resolveView)) {
    assert.match(v.name, /^[a-z0-9]+(-[a-z0-9]+)*$/, `${v.name}: lowercase words and dashes`);
    assert.ok(v.path in DEFAULT_HUD, `${v.name}: page "${v.path}" is a known page`);
    assert.ok(Number.isInteger(v.viewport.width) && v.viewport.width > 0, `${v.name}: width`);
    assert.ok(Number.isInteger(v.viewport.height) && v.viewport.height > 0, `${v.name}: height`);
    assert.ok(Number.isFinite(Date.parse(v.time)), `${v.name}: time`);
    assert.ok(v.settleMs >= 0, `${v.name}: settleMs`);
    assert.ok(!/^(\/|[a-z]+:)/.test(viewHref(v)), `${v.name}: address is relative to the site root`);
    if (v.live)
      assert.ok(
        fs.existsSync(path.join(ROOT, `tools/visual/fixtures/live-${v.live}/latest/summary.json`)),
        `${v.name}: live variant ${v.live} exists`,
      );
  }
});

test('the S1 variant holds a storm in progress at the fixture time', () => {
  const s = JSON.parse(read('tools/visual/fixtures/live-s1/latest/summary.json'));
  const storms = JSON.parse(read('tools/visual/fixtures/live-s1/latest/storms.json'));
  assert.equal(s.feeds.scales.S, 1);
  assert.ok(s.feeds.protons.ge10 >= 10);
  assert.ok(Date.parse(s.feeds.protons.valid_until) > Date.parse(FIXTURE_NOW));
  assert.deepEqual(
    storms.episodes.map((e) => [e.scale, e.ongoing]),
    [['S', true]],
  );
});

test('every selector a view uses exists on its page', () => {
  const pages = {
    '': read('apps/viz3d/index.html'),
    'explorer/': read('apps/explorer/index.html'),
    'mission/': read('apps/mission/index.html'),
  };
  for (const v of VIEWS.map(resolveView)) {
    const sels = [
      ...v.hud,
      ...v.actions.flatMap((a) => (a.click ? [a.click] : a.select ? [a.select[0]] : [])),
    ];
    for (const sel of sels) {
      const id = sel.match(/^#([\w-]+)$/)?.[1];
      assert.ok(id, `${v.name}: "${sel}" is an id selector`);
      assert.match(pages[v.path], new RegExp(`id="${id}"`), `${v.name}: #${id} is on the page`);
    }
    for (const a of v.actions)
      assert.ok(a.click || a.select || a.wait, `${v.name}: action ${JSON.stringify(a)} is known`);
  }
});

test('3D view queries are canonical v2 links the explorer decodes in full', () => {
  const now = Date.parse(FIXTURE_NOW);
  const allowed = new Set([...V2_KEYS, ...PRESENTATION_KEYS, ...DEV_KEYS]);
  for (const v of VIEWS.filter((v) => v.path === '')) {
    const q = new URLSearchParams(typeof v.query === 'string' ? v.query : v.query);
    for (const k of q.keys()) assert.ok(allowed.has(k), `${v.name}: "${k}" is a key the explorer reads`);
    const link = decode(q, now);
    assert.equal(link.version, 2, `${v.name}: a v2 link`);
    assert.equal(link.shot, true, `${v.name}: shot=1, no opening flight, welcome or hint`);
    assert.equal(q.get('nohl'), '1', `${v.name}: idle highlights off`);
    // A value the codec could not read is dropped, so the link it writes back would differ. The
    // live default writes no query; its view keeps v=2 so that it is decoded as a v2 link.
    const own = new URLSearchParams([...q].filter(([k]) => V2_KEYS.includes(k))).toString();
    assert.equal(
      encode(link.share),
      own === 'v=2' ? '' : own,
      `${v.name}: every value is read, in canonical form`,
    );
  }
});

test('the frozen live data are current at the fixture time', () => {
  const summary = JSON.parse(read('tools/visual/fixtures/live/latest/summary.json'));
  const now = Date.parse(FIXTURE_NOW);
  assert.equal(summary.v, 1);
  assert.ok(Date.parse(summary.generated) <= now, 'generated before the fixture time');
  for (const [id, f] of Object.entries(summary.feeds)) {
    assert.ok(Date.parse(f.newest) <= now, `${id}: newest is not in the future`);
    assert.ok(!f.valid_until || Date.parse(f.valid_until) > now, `${id}: still valid`);
    assert.ok(fs.existsSync(path.join(ROOT, `tools/visual/fixtures/live/latest/${id}.json`)), `${id}.json`);
  }
});
