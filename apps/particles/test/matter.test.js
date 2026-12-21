import test from 'node:test';
import assert from 'node:assert/strict';
import { ionCharge, ionEquation, ionLight } from '../src/guide/helium.js';
import { heliumTransfer, electronPc } from '../src/guide/energy.js';
import { arrival } from '../src/guide/matter.js';
import { lightSeconds, spectrum, spectrumReading } from '../src/guide/radiation.js';

test('the two radiative captures reverse the sequence of helium ionization steps', () => {
  for (const u of [0, 0.36, 0.5, 0.64, 1]) assert.equal(ionCharge(u, 1) + ionCharge(u, 2), 2);
  assert.equal(ionEquation(0, 2).join(' '), 'He²⁺ + e⁻ → He⁺ + γ');
  assert.equal(ionEquation(0.5, 2).join(' '), 'He⁺ + e⁻ → He + γ');
  assert.equal(ionEquation(1, 2).join(' '), 'He²⁺ + 2e⁻ → He + 2γ');
  assert.equal(ionEquation(1, 1).join(' '), 'He + 2γ → He²⁺ + 2e⁻');
  assert.match(ionLight(0.45, 2), /55 eV · 22.5 nm/);
  assert.match(ionLight(0.68, 2), /25 eV · 49.6 nm/);
  assert.match(ionLight(1, 1), /25 eV then 55 eV/);
  assert.match(ionLight(1, 2), /55 eV then 25 eV/);
});

test('helium photons and electron waves conserve momentum with a recoiling ion', () => {
  assert.equal(heliumTransfer(0, 3, 0), null);
  assert.equal(heliumTransfer(1, 50, 0), null);
  for (const [stage, incoming, angle] of [
    [0, 25, 0.16],
    [1, 55, -0.16],
    [0, 50, -0.19],
  ]) {
    for (const capture of [true, false]) {
      const { binding, photon, kinetic, px, py, recoil } = heliumTransfer(stage, incoming, angle, capture);
      const pe = electronPc(kinetic);
      assert.ok(Math.abs(px + pe * Math.cos(angle) - photon) < 1e-8);
      assert.ok(Math.abs(py + pe * Math.sin(angle)) < 1e-8);
      assert.ok(px < 0 && recoil > 0);
      assert.ok(Math.abs(photon - binding - kinetic + (capture ? recoil : -recoil)) < 1e-10);
    }
  }
  const slow = heliumTransfer(0, 25, -0.19),
    fast = heliumTransfer(0, 50, -0.19);
  assert.equal(slow.electronNm.toPrecision(3), '1.91');
  assert.equal(fast.electronNm.toPrecision(3), '0.243');
  assert.equal(slow.photonNm / fast.photonNm, 2);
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
