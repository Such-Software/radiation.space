import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { getParticle } from '../src/catalog.js';
import { paths, calculate, references } from '../src/experiments.js';
test('Each replay opens a primary or a named secondary of the advertised species', () => {
  const expected = {
    proton: 'proton',
    neutron: 'neutron',
    Fe56: 'Fe56',
    gamma: 'gamma',
    alpha: 'alpha',
    beta_minus: 'e-',
    beta_plus: 'e+',
    muon: 'mu-',
    pion: 'pi+',
  };
  for (const [id, species] of Object.entries(expected)) {
    const params = new URLSearchParams('scene=' + paths[id]);
    const particle = params.get('particle');
    const name = params.get('scene') + (particle && particle !== 'Fe56' ? '-' + particle : '');
    const event = JSON.parse(
      readFileSync(new URL('../../../site/static/events/' + name + '.json', import.meta.url)),
    );
    const track = event.tracks.find((t) => t.id === Number(params.get('track') ?? 1));
    assert.equal(track.species, species);
  }
});
test('the lattice supplies no damage prediction and photon budgets require a photon', () => {
  const alpha = getParticle('alpha');
  assert.equal(calculate(alpha, 'lattice', { count: 512 }), null);
  assert.throws(() => calculate(alpha, 'compton', { energy: 662, angle: 60 }), RangeError);
  assert.ok(references(alpha, 'lattice').every((s) => s.label && s.url.startsWith('https://')));
});
