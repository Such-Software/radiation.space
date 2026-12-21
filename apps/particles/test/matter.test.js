import test from 'node:test';
import assert from 'node:assert/strict';
import { ionCharge, ionEquation } from '../src/guide/helium.js';
import { arrival } from '../src/guide/matter.js';
import { lightSeconds, spectrum, spectrumReading } from '../src/guide/radiation.js';

test('the two radiative captures reverse the sequence of helium ionization steps', () => {
  for (const u of [0, 0.36, 0.5, 0.64, 1]) assert.equal(ionCharge(u, 1) + ionCharge(u, 2), 2);
  assert.equal(ionEquation(0, 2).join(' '), 'He²⁺ + e⁻ → He⁺ + γ');
  assert.equal(ionEquation(0.5, 2).join(' '), 'He⁺ + e⁻ → He + γ');
  assert.equal(ionEquation(1, 2).join(' '), 'He²⁺ + 2e⁻ → He + 2γ');
  assert.equal(ionEquation(1, 1).join(' '), 'He + 2γ → He²⁺ + 2e⁻');
});

test('spectrum presets recover their radio and visible frequencies, wavelengths and PET energy', () => {
  const at = (name) => spectrumReading(spectrum.position(spectrum.variants.indexOf(name)));
  assert.equal(at('Radio').frequency, '100 MHz');
  assert.equal(at('Microwave').frequency, '2.45 GHz');
  assert.equal(at('Visible').wavelength, '550 nm');
  assert.equal(at('Gamma').value, '511 keV');
  assert.equal(spectrumReading(0).wavelength, '1240 km');
  assert.equal(spectrumReading(1).wavelength, '1.24 am');
});

test('the compressed solar clock preserves relative arrival order and real light time', () => {
  assert.ok(Math.abs(lightSeconds - 499.004784) < 1e-6);
  assert.deepEqual(arrival(0), { light: 0, proton: 0, plasma: 0 });
  assert.deepEqual(arrival(1), { light: 1, proton: 1, plasma: 1 });
  assert.equal(arrival(0.26).light, 1);
  assert.equal(arrival(0.54).proton, 1);
  assert.equal(arrival(0.86).plasma, 1);
  for (let i = 0; i <= 100; i++) {
    const { light, proton, plasma } = arrival(i / 100);
    assert.ok(light >= proton && proton >= plasma);
  }
});
