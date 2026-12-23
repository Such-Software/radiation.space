import assert from 'node:assert/strict';
import test from 'node:test';
import {
  fieldReading,
  hcEVnm,
  hitCount,
  intensity,
  lightProperties,
  slitField,
  waveStrength,
} from '../src/guide/photon-field.js';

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

test('field amplitude changes brightness independently of photon energy', () => {
  assert.deepEqual(waveStrength(0), { amplitude: 1, intensity: 1 });
  assert.deepEqual(waveStrength(0.32), { amplitude: 2, intensity: 4 });
  for (const t of [0, 0.21, 0.32]) {
    const { amplitude, intensity } = waveStrength(t);
    assert.equal(intensity, amplitude ** 2);
    assert.match(fieldReading(t, 0, 532), /2\.33 eV per photon/);
  }
  assert.match(fieldReading(0.65, 0, 532), /563\.5 trillion cycles per second/);
  assert.equal(fieldReading(1, 0, 532).match(/2\.33 eV/g).length, 1);
});

test('the animated field reaches the same profile used for detections at every wavelength', () => {
  for (let nm = 400; nm <= 700; nm++) {
    for (const two of [false, true]) {
      for (let y = -34; y <= 34; y++) {
        const [a, b] = slitField(1, y / 34, nm, two);
        assert.ok(Math.abs(a * a + b * b - intensity(y, nm, two)) < 1e-12);
      }
    }
    // A half-wavelength path difference cancels both quadratures,
    // so the highlighted node stays dark at every animation phase.
    const [a, b] = slitField(1, -nm / (150 * 34), nm, true);
    assert.ok(Math.hypot(a, b) < 1e-12);
  }
});

test('the two halves of the animated field agree before and at the sensor', () => {
  for (const two of [false, true]) {
    for (const x of [0, 0.1, 0.55, 1]) {
      for (const y of [0, 0.22, 0.79]) {
        const [a, b] = slitField(x, y, 532, two);
        assert.ok(Number.isFinite(a) && Number.isFinite(b));
        assert.deepEqual(slitField(x, -y, 532, two), [a, b]);
      }
    }
  }
});

test('the sensor gives the first detection time to register before speeding up', () => {
  assert.equal(hitCount(0.1), 1);
  assert.equal(hitCount(0.15), 2);
  assert.equal(hitCount(1), 2200);
  assert.match(fieldReading(0.3, 2), /Constructive interference/);
  assert.match(fieldReading(0.5, 2), /Destructive interference/);
  assert.match(fieldReading(1, 2), /Wave–particle duality/);
});
