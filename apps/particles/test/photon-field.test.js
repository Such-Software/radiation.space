import assert from 'node:assert/strict';
import test from 'node:test';
import { fieldReading, hcEVnm, hitCount, intensity, lightProperties } from '../src/guide/photon-field.js';

test('wavelength, frequency and energy agree throughout the visible control', () => {
  assert.ok(Math.abs(hcEVnm - 1239.84198433) < 1e-8);
  for (let nm = 400; nm <= 700; nm++) {
    const { color, hz, energyEV } = lightProperties(nm);
    assert.match(color, /^#[0-9a-f]{6}$/);
    assert.ok(Math.abs(nm * hz * 1e-9 - 299792458) < 1e-6);
    assert.ok(Math.abs(energyEV * nm - hcEVnm) < 1e-9);
  }
  assert.match(fieldReading(1, 0, 532), /532 nm, 563.5 THz, 2.33 eV/);
});

test('one slit sets the diffraction envelope and two add wavelength-dependent fringes', () => {
  for (const nm of [400, 532, 700]) {
    assert.equal(intensity(0, nm, false), 1);
    assert.equal(intensity(0, nm, true), 1);
    // First diffraction zero θ=λ/a and interference zero θ=λ/(2d).
    assert.ok(intensity(nm / 10, nm, false) < 1e-20);
    assert.ok(intensity(nm / 150, nm, true) < 1e-20);
    assert.ok(intensity(nm / 150, nm, false) > 0.98);
    for (let angle = 0; angle <= 34; angle++) {
      const level = intensity(angle, nm, true);
      assert.ok(level >= 0 && level <= intensity(angle, nm, false));
      assert.equal(level, intensity(-angle, nm, true));
    }
  }
});

test('one visible hit grows into a repeatable accumulation when scrubbing', () => {
  assert.equal(hitCount(0), 1);
  const counts = Array.from({ length: 101 }, (_, i) => hitCount(i / 100));
  assert.deepEqual(
    counts,
    counts.toSorted((a, b) => a - b),
  );
  assert.match(fieldReading(0, 1), /1 detection$/);
  assert.match(fieldReading(1, 2), /2200 detections$/);
});
