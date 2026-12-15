import assert from 'node:assert/strict';
import test from 'node:test';
import { colors, family } from '../../collisions/src/tracks.js';
import { catalog, getParticle, particles, sources } from '../src/catalog.js';

// The first seven IDs are also the unlock keys in Barns & Neutrons.
const specimens = [
  ['proton', 'proton', '+1'],
  ['neutron', 'neutron', '0'],
  ['beta_minus', 'e-', '−1'],
  ['beta_plus', 'e+', '+1'],
  ['gamma', 'gamma', '0'],
  ['alpha', 'alpha', '+2'],
  ['neutrino', 'nu_e', '0'],
  ['Fe56', 'Fe56', '+26'],
  ['xray', 'gamma', '0'],
  ['muon', 'mu-', '−1'],
  ['pion', 'pi+', '+1'],
];

test('primer URLs identify the same particles and colors as the Hall and collision displays', () => {
  assert.equal(catalog.schema, 1);
  assert.equal(new Set(particles.map((p) => p.id)).size, particles.length);
  for (const [id, species, charge] of specimens) {
    const particle = getParticle(id);
    assert.equal(particle.id, id);
    assert.equal(particle.charge, charge, id);
    assert.equal(particle.color, colors[family(species)], id);
  }
  assert.equal(getParticle('unknown'), undefined);
});

test('each particle has a description, an interaction and traceable sources', () => {
  for (const p of particles) {
    for (const field of ['name', 'symbol', 'description', 'interaction']) {
      assert.ok(p[field].trim(), p.id + ' ' + field);
    }
    assert.ok(p.source_refs.length, p.id);
    for (const id of p.source_refs) {
      assert.ok(sources[id]?.label.trim(), id);
      assert.equal(new URL(sources[id].url).protocol, 'https:', id);
    }
  }
});
