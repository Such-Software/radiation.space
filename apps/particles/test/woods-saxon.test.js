import assert from 'node:assert/strict';
import test from 'node:test';
import { isotopes } from '../src/guide/nuclides.js';
import { nuclearProfile } from '../src/guide/woods-saxon.js';

test('the Woods–Saxon model uses the signed deformation of the selected isotope', () => {
  const get = (id) => nuclearProfile(isotopes.get(id));
  assert.equal(get('H-1'), null);
  assert.equal(get('He-4'), null);
  const iron = get('Fe-56'),
    gold = get('Au-197'),
    cf = get('Cf-252');
  assert.equal(iron.shape(1), iron.shape(0));
  assert.ok(gold.shape(1) < gold.shape(0));
  assert.ok(cf.shape(1) > cf.shape(0));
  assert.equal(cf.beta2, 0.236);
  assert.equal(cf.beta4, 0.015);
  assert.equal(cf.shape(0.5), cf.shape(-0.5));
  assert.notEqual(get('Sm-150').shape(1), get('Sm-154').shape(1));
  for (const u of [0, 0.25, 0.7, 1]) {
    const s = cf.shape(u);
    assert.equal(cf.proton(cf.rp * s, s), cf.p0 / 2);
    assert.equal(cf.neutron(cf.rn * s, s), cf.n0 / 2);
    assert.ok(cf.neutron(cf.rn * s + cf.an, s) < cf.n0 / 2);
  }
});

test('integrating the fitted densities recovers Z and N across the catalog', () => {
  // Independent of the generator's Gauss-Legendre rule. The axial profiles
  // are even in cos(theta), so Simpson integration over [0,1] suffices.
  let count = 0;
  const bins = 40;
  for (const atom of isotopes.values()) {
    const profile = nuclearProfile(atom);
    if (atom.a < 30) {
      assert.equal(profile, null);
      continue;
    }
    assert.ok(profile, atom.id);
    count++;
    let protons = 0,
      neutrons = 0;
    for (let j = 0; j <= bins; j++) {
      const shape = profile.shape(j / bins);
      assert.ok(shape > 0 && Number.isFinite(shape));
      const weight = j === 0 || j === bins ? 1 : j % 2 ? 4 : 2;
      for (let i = 0; i < 100; i++) {
        const r = (i + 0.5) * 0.2;
        const dv = (4 * Math.PI * r * r * 0.2 * weight) / (3 * bins);
        protons += dv * profile.proton(r, shape);
        neutrons += dv * profile.neutron(r, shape);
      }
    }
    assert.ok(Math.abs(protons - atom.z) < 0.001, atom.id + ' Z=' + protons);
    assert.ok(Math.abs(neutrons - (atom.a - atom.z)) < 0.001, atom.id + ' N=' + neutrons);
  }
  assert.equal(count, 3204);
});
