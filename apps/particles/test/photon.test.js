import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compton,
  electronRestKeV,
  pair,
  pairThresholdKeV,
  photoelectric,
  photonSources,
  siliconKKeV,
} from '../src/photon.js';

function close(value, expected, tolerance = 1e-9) {
  assert.ok(Math.abs(value - expected) <= tolerance, `${value} differs from ${expected}`);
}

test('Compton recoil conserves energy and vector momentum across the incident beam', () => {
  for (const energy of [10, 662, 2000, 56000000]) {
    for (const angle of [1e-7, 1, 30, 60, 90, 179, 180]) {
      const { photonKeV, electronKeV, electronAngleDeg } = compton(energy, angle);
      const theta = (angle * Math.PI) / 180;
      const phi = (electronAngleDeg * Math.PI) / 180;
      const momentum = Math.sqrt(electronKeV * (electronKeV + 2 * electronRestKeV));
      assert.ok(electronKeV > 0);
      assert.ok(electronAngleDeg >= 0 && electronAngleDeg < 90);
      close(photonKeV + electronKeV, energy, energy * 1e-12);
      close(photonKeV * Math.cos(theta) + momentum * Math.cos(phi), energy, energy * 1e-12);
      close(photonKeV * Math.sin(theta) - momentum * Math.sin(phi), 0, energy * 1e-12);
    }
  }
});

test('Compton limiting cases and a 662 keV line', () => {
  const forward = compton(662, 0);
  assert.equal(forward.electronAngleDeg, null);
  assert.equal(forward.photonKeV, 662);
  assert.equal(forward.electronKeV, 0);
  close(compton(electronRestKeV, 90).photonKeV, electronRestKeV / 2);
  const back = compton(electronRestKeV, 180);
  close(back.photonKeV, electronRestKeV / 3);
  assert.equal(back.electronAngleDeg, 0);
  close(compton(662, 60).photonKeV, 401.76, 0.005);
});

test('silicon K-shell ejects a photoelectron only above the edge', () => {
  assert.equal(siliconKKeV, 1.8389);
  assert.equal(photoelectric(1.8).allowed, false);
  assert.equal(photoelectric(siliconKKeV).electronKeV, null);
  const event = photoelectric(12);
  assert.ok(event.allowed);
  close(event.electronKeV, 10.1611);
  close(event.bindingKeV + event.electronKeV, 12);
});

test('silicon-28 recoil shifts pair threshold above the pair rest energy', () => {
  assert.equal(pair(1022).allowed, false);
  assert.equal(pair(1022).kineticKeV, null);
  close(pairThresholdKeV, 1022.01794, 0.00001);
  const edge = pair(pairThresholdKeV);
  assert.ok(edge.allowed);
  close(edge.kineticKeV, 0.02004, 0.00001);
  const event = pair(2000);
  close(event.restKeV, 2 * electronRestKeV);
  close(event.kineticKeV + event.restKeV, 2000);
});

test('invalid inputs fail rather than giving a physical result', () => {
  for (const e of [0, -1, Infinity, NaN, '12', null]) {
    for (const process of [compton, photoelectric, pair]) assert.throws(() => process(e, 45), RangeError);
  }
  for (const angle of [-1, 181, Infinity, NaN, '90', undefined])
    assert.throws(() => compton(662, angle), RangeError);
  for (const source of photonSources) assert.equal(new URL(source.url).protocol, 'https:');
});
