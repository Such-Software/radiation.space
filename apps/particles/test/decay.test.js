import test from 'node:test';
import assert from 'node:assert/strict';
import { decayCaption, decayDuration } from '../src/guide/decay.js';
import library from '../data/decays.json' with { type: 'json' };

test('each decay has distinct, seekable teaching stages', () => {
  for (const mode of Object.values(library.modes)) {
    assert.ok(decayDuration(mode) >= 7000);
    const times = [0, 0.3, 0.48, 0.6, 0.8, 1];
    const sample = (t) => decayCaption(mode, t);
    const captions = times.map(sample);
    assert.ok(new Set(captions).size >= 3, mode.actor);
    assert.deepEqual(times.reverse().map(sample), captions.reverse());
  }
});

test('weak decays distinguish the captured electron and the two beta products', () => {
  const stages = (code) => [0.25, 0.48, 0.7, 0.95].map((t) => decayCaption(library.modes[code], t));
  assert.deepEqual(stages('B-'), [
    'Watch the neutron',
    'Neutron → proton',
    'Electron and antineutrino escape',
    'One more proton',
  ]);
  assert.deepEqual(stages('B+'), [
    'Watch the proton',
    'Proton → neutron',
    'Positron and neutrino escape',
    'One fewer proton',
  ]);
  assert.deepEqual(stages('EC'), [
    'An orbital electron approaches',
    'Proton + electron → neutron',
    'A neutrino escapes',
    'One fewer proton',
  ]);
});

import { decayPhase } from '../src/guide/decay.js';
import { decayEnergy, energyCaption } from '../src/guide/decay-energy.js';
import { isotopes, transitions } from '../src/guide/nuclides.js';

test('playback holds the separated products and gives them most of the timeline', () => {
  assert.equal(decayPhase(0.32), 0.48);
  assert.equal(decayPhase(0.85), 1);
  for (let i = 1; i <= 100; i++) assert.ok(decayPhase(i / 100) >= decayPhase((i - 1) / 100));
});
test('atomic mass accounting distinguishes positron emission, capture and two-body recoil', () => {
  function energy(id, i = 0) {
    const parent = isotopes.get(id);
    const { daughter, mode } = transitions(parent)[i];
    return decayEnergy(parent, daughter, mode);
  }
  assert.ok(Math.abs(energy('H-3').q - 18.59202) < 0.001);
  assert.ok(Math.abs(energy('F-18').q - 633.93) < 0.1);
  assert.ok(Math.abs(energy('F-18', 1).q - energy('F-18').q - 1022) < 0.01);
  const alpha = energy('Cf-252');
  assert.ok(Math.abs(alpha.recoil - 98.7) < 0.1);
  assert.equal(energy('Cf-252', 1), null);
  for (const row of isotopes.values())
    for (const { daughter, mode } of transitions(row)) {
      const e = decayEnergy(row, daughter, mode);
      if (!e) continue;
      assert.ok(e.q > 0 && !energyCaption(e, mode).includes('NaN'));
      if (e.kinetic) assert.ok(Math.abs(e.kinetic + e.recoil - e.q) < 1e-6);
    }
});
