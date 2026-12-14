import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { picker, describe } from '../src/inspect.js';
import { ribbons } from '../src/light.js';

test('track label follows the recorded parent and gives initial kinetic energy', () => {
  assert.equal(
    describe({ species: 'e+', energyMeV: 0.512 }, { species: 'gamma' }),
    'Photon → Positron · 512 keV at birth',
  );
  assert.equal(describe({ species: 'Fe56', energyMeV: 56000 }), 'Iron-56 · 56 GeV at birth');
});

test('a stretched secondary can be selected only on its visible path, including after a rewind', () => {
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  camera.position.z = 2;
  camera.updateMatrixWorld();
  const uniforms = {
    size: { value: new T.Vector2(200, 200) },
    clock: { value: 0.75 },
    spread: { value: 3 },
    focus: { value: -1 },
  };
  const data = {
    durationNs: 1,
    tracks: [
      {
        species: 'proton',
        energyMeV: 500,
        points: [
          [0, 0, 0.5, 0],
          [0.5, 0, 0, 0],
        ],
      },
      {
        species: 'e-',
        energyMeV: 5,
        parent: 1,
        points: [
          [0.5, 0, 0, 0],
          [1, 0.3, 0, 0],
        ],
      },
    ],
  };
  const pick = picker(ribbons(data, 1, uniforms, false), camera, uniforms);
  assert.equal(pick(140, 100, 5), 1);
  assert.equal(pick(170, 100, 5), -1);
  uniforms.clock.value = 1;
  assert.equal(pick(170, 100, 5), 1);
  uniforms.clock.value = 0.25;
  assert.equal(pick(140, 100, 5), -1);
  assert.equal(pick(100, 65, 5), 0);
});
