import test from 'node:test';
import assert from 'node:assert/strict';
import { ions, beamReading, probeReading, protonRanges } from '../src/guide/ions.js';
import { alphaLines } from '../src/guide/alpha-lines.js';
import { isotopes, transitions } from '../src/guide/nuclides.js';
import { decayEnergy } from '../src/guide/decay-energy.js';
import { wafer, attenuationLength } from '../src/guide/wafer.js';
import { response } from '../src/sweep.js';

test('the same positive probe starts at 100 pm and follows inverse square repulsion', () => {
  const p = probeReading(1, 0);
  assert.equal(p.distancePm, 100);
  assert.ok(Math.abs(p.forceNn - 23.071) < 0.001);
  assert.equal(probeReading(2, 0).forceNn, 2 * p.forceNn);
  for (const z of [1, 2]) {
    let last = 0;
    for (let i = 0; i <= 100; i++) {
      const { distancePm, forceNn } = probeReading(z, i / 100);
      assert.ok(distancePm > last);
      assert.ok(Math.abs(forceNn * (distancePm / 100) ** 2 - z * p.forceNn) < 1e-9);
      last = distancePm;
    }
  }
});

test('the proton gains 1 MeV across 1 MV before bending in a 1 T field', () => {
  assert.ok(Math.abs(beamReading(0).kinetic - 0.25) < 1e-9);
  assert.ok(Math.abs(beamReading(1).kinetic - 1.25) < 1e-9);
  assert.ok(beamReading(0.5).progress < 0.5);
  assert.ok(Math.abs(beamReading(1).radiusCm - 16.16) < 0.02);
});

test('dominant alpha lines partition the mass difference between kinetic energy, recoil and excitation', () => {
  for (const [id, { kinetic, recoil, excitation, intensity }] of Object.entries(alphaLines)) {
    const atom = isotopes.get(id);
    const { daughter, mode } = transitions(atom).find((branch) => branch.mode.actor === 'alpha');
    assert.ok(intensity > 0 && intensity <= 100);
    assert.ok(recoil > 0 && recoil < kinetic);
    const { q } = decayEnergy(atom, daughter, mode);
    // DDEP and LiveChart use independent evaluations. Compare at keV resolution.
    assert.ok(Math.abs(kinetic + recoil + excitation - q) < 2, id);
  }
  assert.equal(alphaLines['Am-241'].excitation, 59.54);
  assert.match(ions.find((lesson) => lesson.id === 'alpha-sources').reading(1, 0), /Np-237 excited/);
});

test('the stopping depth ruler matches both PSTAR water ranges', () => {
  const stopping = ions.find((lesson) => lesson.id === 'stopping');
  for (const [i, cm] of [7.718, 15.77].entries()) {
    assert.equal(protonRanges[i].cm, cm);
    assert.ok(stopping.reading(1, i + 1).includes(cm.toFixed(2)));
    assert.ok(stopping.reading(0, i + 1).includes('0.00'));
  }
});

test('the silicon UV preset reflects most light with nanometer-scale bulk absorption', () => {
  const uv = response(wafer.position(2));
  assert.ok(uv.reflected > 0.67 && uv.absorbed < 0.33);
  assert.equal(attenuationLength(uv), '5.46 nm');
  assert.match(wafer.message(wafer.position(2)), /reflects/);
  assert.equal(attenuationLength(response(wafer.position(3))), '127 µm');
});
