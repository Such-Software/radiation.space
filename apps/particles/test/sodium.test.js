import assert from 'node:assert/strict';
import test from 'node:test';
import { emissionReading, photoemission, sodiumSites, cellPm } from '../src/guide/sodium.js';

test('ideal sodium crystal has eight nearest neighbors along body diagonals', () => {
  const sites = sodiumSites(1, 1, 1);
  assert.equal(sites.length, 9);
  const distances = sites.map(({ x, y, z }) => cellPm * Math.hypot(x, y, z)).sort((a, b) => a - b);
  assert.equal(distances[0], 0);
  for (const d of distances.slice(1)) assert.ok(Math.abs(d - 371.35) < 0.01, d);
  const slab = sodiumSites(8, 2, 4);
  assert.equal(slab.length, 9 * 3 * 5 + 8 * 2 * 4);
  assert.equal(new Set(slab.map((p) => JSON.stringify(p))).size, slab.length);
  for (const { x, y, z } of slab) assert.ok(Number.isInteger(x + y) && Number.isInteger(y + z));
});

test('single-photon photoemission depends on photon energy, independently of brightness', () => {
  const red = photoemission(0),
    more = photoemission(1),
    blue = photoemission(2);
  assert.equal(red.photons, 1);
  assert.equal(more.photons, 3);
  assert.equal(red.energyEV, more.energyEV);
  assert.equal(red.maximumKineticEV, null);
  assert.equal(more.maximumKineticEV, null);
  assert.equal(blue.maximumKineticEV.toFixed(2), '0.36');
  assert.equal(blue.maximumKineticEV + blue.workEV, blue.energyEV);
  assert.equal(photoemission(3), null);
});

test('the visible sweep crosses the sodium threshold between 505 and 504 nm', () => {
  const red = photoemission(0, 0),
    violet = photoemission(0, 1);
  assert.equal(red.nm, 700);
  assert.equal(violet.nm, 400);
  assert.ok(violet.frequencyHz > red.frequencyHz);
  assert.equal(photoemission(0, 195 / 300).maximumKineticEV, null);
  assert.ok(photoemission(0, 196 / 300).maximumKineticEV > 0);
});

test('the fastest electron has a shorter wavelength as photons gain energy', () => {
  assert.equal(photoemission(1).minimumWavelengthNm, null);
  assert.match(emissionReading(1, 2), /minimum electron wavelength 2.05 nm/);
  assert.match(emissionReading(196 / 300, 0), /below 0.001 eV/);
  let previous = Infinity;
  for (let i = 196; i <= 300; i++) {
    const { minimumWavelengthNm } = photoemission(0, i / 300);
    assert.ok(minimumWavelengthNm > 0 && minimumWavelengthNm < previous);
    previous = minimumWavelengthNm;
  }
  assert.ok(Math.abs(previous - 1.5335) < 0.0001);
});
