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
