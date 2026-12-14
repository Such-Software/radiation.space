import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Box3, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { PLANETS } from '../src/astro.js';
import { bodyFrame, spin } from '../src/scene/planets.js';

test('the Moon faces Earth, and Venus and Uranus rotate retrograde', () => {
  const noon = Date.UTC(2000, 0, 1, 12);
  for (const key of PLANETS.map((p) => p.key).filter((key) => key !== 'earth')) {
    const { orientation, ratio } = bodyFrame(key);
    assert.ok(Math.abs(orientation.length() - 1) < 1e-10);
    assert.ok(ratio <= 1 && ratio > 0.9);
    const turn = spin(key, noon + 3600000) - spin(key, noon);
    assert.equal(turn < 0, ['venus', 'uranus'].includes(key));
  }
  assert.equal(spin('moon', noon, [1, 0, 0], [1, 1, 0]), Math.PI / 2);
});

test('station wing blankets lie on the four truss pivots before sun tracking', async () => {
  const buf = await readFile(new URL('../models/iss.glb', import.meta.url));
  const { scene } = await new GLTFLoader().parseAsync(
    buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
    '',
  );
  scene.updateMatrixWorld(true);
  let pairs = 0;
  scene.traverse((node) => {
    if (!node.isMesh || node.material.name !== 'solar_cells') return;
    assert.match(node.parent.name, /^array_(port|stbd)_[01]$/);
    const box = new Box3().setFromObject(node);
    const center = box.getCenter(new Vector3());
    assert.ok(center.distanceTo(node.parent.getWorldPosition(new Vector3())) < 0.01);
    const size = box.getSize(new Vector3());
    assert.ok(size.x < 0.01 && size.y > 72 && size.z > 11);
    pairs++;
  });
  assert.equal(pairs, 4);
});
