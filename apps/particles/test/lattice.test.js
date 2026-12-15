import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { silicon, createLattice } from '../src/lattice.js';

test('Diamond-cubic silicon has eight sites per conventional cell and tetrahedral neighbors', () => {
  const { sites, bonds, origin, interstitial } = silicon();
  assert.equal(sites.filter((p) => p.toArray().every((v) => v >= -4 && v < 0)).length, 8);
  assert.equal(sites[origin].lengthSq(), 0);
  for (const [i, j] of bonds) assert.equal(sites[i].distanceToSquared(sites[j]), 3);
  const neighbors = bonds.filter(([i]) => i === origin).map(([, j]) => sites[j]);
  assert.equal(neighbors.length, 4);
  for (const a of neighbors) for (const b of neighbors) if (a !== b) assert.equal(a.dot(b), -1);
  assert.equal(Math.min(...sites.map((p) => p.distanceToSquared(interstitial))), 3);
});

test('Displacement preserves silicon atom count, releases four bonds and rewinds exactly', () => {
  const scene = new T.Group();
  const app = createLattice(scene);
  const [atoms, links, paths] = scene.children[0].children;
  const initial = links.count;
  const before = atoms.instanceMatrix.array.slice();
  app.draw(0.42, 512);
  const frames = () => paths.geometry.attributes.a.array.slice(0, 4 * paths.geometry.instanceCount);
  const storm = frames();
  assert.ok(storm.length > 400);
  app.draw(1, 1);
  assert.equal(links.count, initial - 4);
  const { sites, origin } = silicon();
  assert.equal(atoms.count, sites.length);
  for (let i = 0; i < sites.length; i++) {
    const start = i * 16;
    const moved = atoms.instanceMatrix.array.slice(start, start + 16).some((v, k) => v !== before[start + k]);
    assert.equal(moved, i === origin);
  }
  app.draw(0.42, 512);
  assert.deepEqual(frames(), storm);
  app.draw(0);
  assert.equal(links.count, initial);
  assert.deepEqual(atoms.instanceMatrix.array, before);
  app.dispose();
  assert.equal(scene.children.length, 0);
});
