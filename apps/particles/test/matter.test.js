import test from 'node:test';
import assert from 'node:assert/strict';
import { ionCharge, ionEquation, ionLight, ionReading } from '../src/guide/helium.js';
import { fieldAt, fieldLine } from '../src/guide/ion-field.js';
import { heliumTransfer, electronPc } from '../src/guide/energy.js';
import { arrival, matter } from '../src/guide/matter.js';
import { lightSeconds, spectrum, spectrumReading } from '../src/guide/radiation.js';

test('spherical 1s screening leaves an isotropic far field set by net charge', () => {
  const neutral = { charge: 0, shell: 1 };
  const one = { charge: 1, shell: 0.85 };
  const bare = { charge: 2, shell: 0.85 };
  assert.ok(fieldAt(4, 0, neutral)[0] < 1e-9);
  assert.ok(fieldAt(0.3, 0, neutral)[0] > 0);
  const [x, y] = fieldAt(4, 0, one);
  assert.equal(y, 0);
  assert.deepEqual(fieldAt(0, 4, one), [0, x]);
  assert.ok(Math.abs(x - 1 / 16) < 1e-10);
  assert.ok(Math.abs(fieldAt(4, 0, bare)[0] - 2 * x) < 1e-10);
});

test('a separated He⁺ and electron bend field lines toward the electron and give a dipole far field', () => {
  const pair = { charge: 1, shell: 0.85, free: { x: 1.6, y: 0, weight: 1 } };
  assert.ok(fieldAt(0, 0.9, pair)[0] > 0);
  const [x, y] = fieldLine(0.4, pair).at(-1);
  assert.ok(Math.hypot(x - pair.free.x, y - pair.free.y) < 0.09);
  // On the perpendicular bisector the far field falls as 1/r³.
  const near = fieldAt(0.8, 40, pair);
  const far = fieldAt(0.8, 80, pair);
  assert.equal(near[1], 0);
  assert.ok(Math.abs(near[0] / far[0] - 8) < 0.01);
});

test('energy and field readouts follow the free electron through loss and capture', () => {
  assert.match(ionReading(0, 0), /screened/);
  assert.match(ionReading(0.465, 0), /0.4 eV electron kinetic energy.*He⁺ \+ e⁻ · net 0/);
  assert.match(ionReading(0.728, 0), /He⁺ · \+e · radial field/);
  assert.match(ionReading(1, 1), /He²⁺ · \+2e · radial field/);
  assert.match(ionReading(0.085, 2), /He²⁺ \+ e⁻ · net \+e/);
  assert.match(ionReading(0.405, 2), /He⁺ · \+e · radial field/);
  assert.match(ionReading(0.558, 2), /He⁺ \+ e⁻ · net 0/);
  assert.match(ionReading(1, 2), /54.4 eV binding, 0.6 eV.*24.6 eV binding, 0.4 eV.*screened/);
});

test('ion cues introduce the dipole while the charges separate, then explain the remaining charge', () => {
  const lesson = matter.find((item) => item.id === 'ion');
  assert.match(lesson.before(0.465, 0), /temporary dipole/);
  assert.match(lesson.caption[0], /\+e/);
  assert.doesNotMatch(lesson.caption.join(' '), /dipole/);
});

test('the active packet and electron wavelength follow both transfers when scrubbing either direction', () => {
  for (const [variant, at, name, light, electron] of [
    [0, 0.094, 'Incoming photon', '49.6', '1.91'],
    [0, 0.527, 'Outgoing electron', '49.6', '1.91'],
    [1, 0.532, 'Incoming photon', '22.5', '1.61'],
    [1, 0.76, 'Outgoing electron', '22.5', '1.61'],
    [2, 0.39, 'Outgoing photon', '22.5', '1.61'],
    [2, 0.12, 'Incoming electron', '22.5', '1.61'],
    [2, 0.75, 'Outgoing photon', '49.6', '1.91'],
    [2, 0.55, 'Incoming electron', '49.6', '1.91'],
  ]) {
    const reading = ionReading(at, variant);
    assert.ok(reading.startsWith(name), reading);
    assert.ok(reading.includes(light + ' nm'), reading);
    assert.ok(reading.includes('electron wavelength ' + electron + ' nm'), reading);
    assert.doesNotMatch(ionReading(1, variant), /Incoming|Outgoing/);
  }
});

test('threshold comparisons retain the incident light while resolving the electron wave separately', () => {
  const lesson = matter.find((item) => item.id === 'ionization');
  for (const [v, photon, electron] of [
    [0, /25 eV.*6.04 PHz.*49.6 nm/, /kinetic energy 0.4 eV.*1.91 nm/],
    [1, /50 eV.*12.09 PHz.*24.8 nm/, /kinetic energy 25.4 eV.*0.243 nm/],
    [2, /3 eV.*725 THz.*413.3 nm/, /Photon passes unchanged/],
  ]) {
    const before = lesson.reading(0.2, v);
    const after = lesson.reading(1, v);
    assert.match(before, photon);
    assert.match(after, photon);
    assert.match(after, /threshold 24.6 eV/);
    assert.doesNotMatch(before, /kinetic energy/);
    assert.match(after, electron);
    if (v === 2) assert.doesNotMatch(after, /kinetic energy/);
  }
});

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
