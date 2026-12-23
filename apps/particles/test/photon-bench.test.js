import assert from 'node:assert/strict';
import test from 'node:test';
import { settingsFrom, reached, polarize, identifyPath } from '../src/guide/photon-bench.js';
import {
  arrivals,
  intensity,
  lightProperties,
  maskLayout,
  pitch,
  screenRadius,
  slitField,
  standard,
} from '../src/guide/photon-field.js';

const read = (query) => settingsFrom(new URLSearchParams(query));
test('optics restore only valid, in-range controls and snap to slider steps', () => {
  const defaults = read('');
  assert.deepEqual(defaults, { ...standard, nm: 532, rate: 30, path: 'both' });
  assert.deepEqual(read('spacing=0&nm=Infinity&distance=-4&width=21&rate=0&path=bad'), defaults);
  assert.deepEqual(read('spacing=60&nm=650&width=12&rate=17&distance=1.53&path=marked'), {
    spacing: 60,
    nm: 650,
    width: 12,
    rate: 17,
    distance: 1.55,
    path: 'marked',
  });
});

test('the measured spacing follows wavelength and distance and varies inversely with separation', () => {
  const base = read('spacing=80');
  assert.equal(pitch(base), 6.65);
  for (const changes of [{ distance: 2 }, { spacing: 40 }, { spacing: 60, distance: 1.5 }]) {
    const optics = { ...base, ...changes };
    assert.equal(pitch(optics), 13.3);
    assert.ok(reached(0, optics, 'spacing'));
  }
  assert.ok(!reached(0, { ...base, spacing: 40, path: 'marked' }, 'spacing'));
  assert.ok(!reached(0, { ...base, spacing: 40, nm: 533 }, 'spacing'));
  assert.ok(pitch({ ...base, nm: 650 }) > pitch(base));
});

test('a polarizing tag removes interference without closing either aperture', () => {
  const setup = read('spacing=68&distance=1.2&width=12');
  const firstNull = pitch(setup) / 2 / setup.distance;
  assert.ok(intensity(firstNull, setup.nm, true, setup) < 1e-24);
  assert.ok(intensity(firstNull, setup.nm, false, setup) > 0.95);
});

test('the polarization challenge requires observing both loss and recovery of interference', () => {
  for (const first of ['upper', 'lower']) {
    for (const second of ['upper', 'lower']) {
      const s = { ...read(''), axes: { upper: 'vertical', lower: 'vertical' } };
      assert.ok(!reached(1, s, 'polarize'));
      polarize(s, first, 'horizontal');
      assert.equal(s.path, 'marked');
      assert.ok(!reached(1, s, 'polarize'));
      const restore = () => polarize(s, second, first === second ? 'vertical' : 'horizontal');
      assert.equal(restore(), false);
      identifyPath(s, first === 'upper' ? 'lower' : 'upper');
      assert.equal(restore(), false);
      assert.equal(s.path, 'marked');
      identifyPath(s, first);
      assert.ok(!reached(1, s, 'identify'));
      assert.equal(restore(), true);
      assert.equal(s.path, 'both');
      assert.ok(!reached(1, s, 'clear'));
      assert.ok(reached(1, s, 'polarize'));
    }
  }
});

test('light from either slit agrees with the screen distribution at each geometry', () => {
  for (const nm of [400, 532, 700])
    for (const spacing of [30, 75, 120])
      for (const width of [5, 20])
        for (const distance of [0.6, 2]) {
          const optics = { nm, spacing, width, distance };
          for (const y of [-1, -0.5, 0, 0.25, 0.99]) {
            const angle = (screenRadius * y) / distance;
            const upper = slitField(1, y, nm, false, optics, -spacing / 2);
            const lower = slitField(1, y, nm, false, optics, spacing / 2);
            const coherent = Math.hypot(...upper.map((u, i) => (u + lower[i]) / 2)) ** 2;
            const tagged = (Math.hypot(...upper) ** 2 + Math.hypot(...lower) ** 2) / 2;
            assert.ok(Math.abs(coherent - intensity(angle, nm, true, optics)) < 1e-12);
            assert.ok(Math.abs(tagged - intensity(angle, nm, false, optics)) < 1e-12);
          }
          const { upper, lower, mid, height } = maskLayout(366, 266, spacing);
          for (const [where, center] of [
            [upper, -spacing / 2],
            [lower, spacing / 2],
          ]) {
            const y = (2 * (where - mid)) / height;
            assert.equal(slitField(0, y, nm, false, optics, center)[0], 1);
            assert.equal(slitField(0, -y, nm, false, optics, center)[0], 0);
          }
        }
});

test('rate changes keep hits in place, and a fresh exposure can use a different sample', () => {
  const defaults = read('');
  const a = arrivals(532, true, defaults);
  assert.deepEqual(arrivals(532, true, { ...defaults, rate: 1 }), a);
  assert.notDeepEqual(arrivals(532, true, defaults, 94), a);
  assert.deepEqual(arrivals(532, true, standard), a);
});

test('the energy challenge requires an actual single detection at the requested precision', () => {
  const violet = read('nm=413');
  assert.ok(!reached(2, violet, 'nm'));
  assert.ok(!reached(2, { ...violet, path: 'closed' }, 'fire'));
  for (let nm = 400; nm <= 700; nm++) {
    const energy = lightProperties(nm).energyEV;
    assert.equal(reached(2, { ...violet, nm }, 'fire'), Math.abs(energy - 3) < 0.05);
  }
});
