import test from 'node:test';
import assert from 'node:assert/strict';
import { R_E_KM, R_SUN_AU, C_AU_S } from '../src/astro.js';
import { cardPosition, lightTime, earthSample, orbitSample, spaceSample } from '../src/hud/sampling.js';
import { tracerPosition } from '../src/story/storm-labels.js';

test('near-Sun sampling shows context, reserving spectra for the supported range', () => {
  assert.equal(lightTime(1), '8 min 19 s');
  assert.match(spaceSample(0.299).note, /extrapolate/);
  assert.ok(!spaceSample(0.299).model);
  assert.ok(spaceSample(0.3).model);
  assert.ok(spaceSample(60).model);
  assert.ok(!spaceSample(61).model);
  assert.equal(spaceSample(1, 'Moon', true).name, 'Surface of the Moon');
  assert.equal(spaceSample(1, 'Mars').name, 'Space near Mars');
});
test('a point at ISS altitude and a whole ISS orbit are distinct readings', () => {
  const orbit = orbitSample('c_400_51.6');
  const point = earthSample([1 + 400 / R_E_KM, 0, 0]);
  assert.match(orbit.name, /ISS orbit/);
  assert.match(orbit.note, /whole orbit/);
  assert.match(point.name, /400 km above Earth/);
  assert.match(point.detail, /Local/);
  assert.equal(point.orbit, undefined);
});
test('anchored readings stay inside the available viewport and leave their targets visible', () => {
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [1180, 820],
    [1280, 720],
    [1512, 982],
    [1920, 1080],
  ]) {
    const area = { width, top: 84, bottom: height - 64 },
      box = height < 500 ? { w: 264, h: 220 } : { w: 288, h: 240 };
    for (const rx of [0.1, 0.5, 0.9])
      for (const ry of [0.25, 0.5, 0.75]) {
        const x = width * rx,
          y = height * ry;
        const p = cardPosition(x, y, box, area, 38);
        assert.ok(p.left >= 0 && p.left + box.w <= width);
        assert.ok(p.top >= area.top && p.top + box.h <= area.bottom);
        assert.ok(x < p.left || x > p.left + box.w || y < p.top || y > p.top + box.h);
      }
  }
});
test('the storm tag follows an emitted photon or neutron and drops it after decay', () => {
  const aD = { getX: () => 1, getY: () => 0, getZ: () => 0 };
  const attributes = { aD, aT: { getX: () => 3 } };
  const layer = { obj: { geometry: { attributes } } };
  assert.equal(tracerPosition(layer, 0, 2, 0), null);
  assert.deepEqual(tracerPosition(layer, 0, 4, 0), [R_SUN_AU * 1.02 + C_AU_S, 0, 0]);
  assert.equal(tracerPosition(layer, 0, 4, Math.PI), null);
  attributes.aP = { getX: () => 0.5, getY: () => 3, getZ: () => 12 };
  assert.deepEqual(tracerPosition(layer, 0, 5, 0), [R_SUN_AU * 1.02 + C_AU_S, 0, 0]);
  assert.equal(tracerPosition(layer, 0, 16, 0), null);
});

test('the large flux card clears the center of a followed ISS on a landscape phone', () => {
  const position = cardPosition(422, 195, { w: 328, h: 255 }, { width: 844, top: 62, bottom: 332 }, 110);
  assert.ok(position.left + 328 < 422 || position.left > 422);
  assert.ok(position.top >= 62 && position.top + 255 <= 332);
});
