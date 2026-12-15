import assert from 'node:assert/strict';
import test from 'node:test';
import { attenuation, attenuationSources, energies } from '../src/attenuation.js';

test('the selected NIST silicon energies use total mass attenuation in cm²/g', () => {
  assert.deepEqual(energies, [10, 20, 50, 100, 200, 500, 1000]);
  assert.deepEqual(
    energies.map((energy) => attenuation(energy, 300).muMass),
    [33.89, 4.464, 0.4385, 0.1835, 0.1275, 0.08748, 0.06361],
  );
  for (const { label, url } of attenuationSources) {
    assert.ok(label && new URL(url).hostname === 'physics.nist.gov');
  }
});

test('silicon attenuation lengths and 300 μm interaction probabilities have the expected scale', () => {
  // Wang et al., Rev. Sci. Instrum. 92, 043708, §III, doi:10.1063/5.0043013.
  assert.ok(Math.abs(attenuation(10, 300).meanFreePathUm - 127) < 1);
  assert.ok(Math.abs(attenuation(20, 300).meanFreePathUm - 962) < 1);
  // 300 μm of silicon has mass thickness 0.0699 g/cm² (NIST §2, Eq. 1).
  assert.ok(Math.abs(attenuation(10, 300).interaction - 0.90641741776) < 1e-11);
  assert.ok(Math.abs(attenuation(1000, 300).interaction - 0.00443646867) < 1e-11);
});

test('one mean free path transmits 1/e of the incident beam at each energy', () => {
  for (const energy of energies) {
    const { meanFreePathUm, transmission, interaction } = attenuation(energy, 0);
    assert.equal(transmission, 1);
    assert.equal(interaction, 0);
    const slab = attenuation(energy, meanFreePathUm);
    assert.ok(Math.abs(slab.transmission - 1 / Math.E) < 1e-15);
    assert.ok(Math.abs(slab.transmission + slab.interaction - 1) < 1e-15);
  }
});

test('thin and thick layers retain small probabilities without subtraction loss', () => {
  const { meanFreePathUm } = attenuation(100, 0);
  const thin = attenuation(100, meanFreePathUm * 1e-18);
  assert.ok(Math.abs(thin.interaction - 1e-18) < 1e-32);
  const thick = attenuation(100, meanFreePathUm * 50);
  assert.ok(Math.abs(thick.transmission - 1.928749848e-22) < 1e-31);
});

test('unsupported energies and invalid thicknesses fail explicitly', () => {
  for (const energy of [0, 11, 1001, Infinity, NaN, '10', null]) {
    assert.throws(() => attenuation(energy, 300), RangeError);
  }
  for (const thickness of [-1, Infinity, NaN, '300', null, undefined]) {
    assert.throws(() => attenuation(100, thickness), RangeError);
  }
});
