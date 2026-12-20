import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createRsApp } from '../src/now/rsapp.js';
import { R_E_AU } from '../src/astro.js';
import { installWeatherField } from '../src/scene/weather-field.js';

function setup(t) {
  const original = globalThis.RS_APP;
  const events = (globalThis.RS_APP = createRsApp());
  t.after(() => {
    if (original) globalThis.RS_APP = original;
    else delete globalThis.RS_APP;
  });
  const key = { dataset: {} };
  const earth = { mp: { r0: 10.3 } };
  for (const name of ['root', 'gse', 'geo', 'magC', 'eq']) earth[name] = new THREE.Group();
  const camera = new THREE.PerspectiveCamera();
  camera.position.z = 30 * R_E_AU;
  const app = {
    earth,
    three: { camera },
    st: { flow: 0, focus: 'earth' },
    frameWeather(distance) {
      this.reach = distance;
    },
    storm: { active: false },
    layers: { 'sw|0': {} },
    $: () => key,
  };
  const update = installWeatherField(app);
  const mesh = earth.gse.children[0];
  function frame() {
    return update({ sE: 1, dist: () => camera.position.length() });
  }
  function direction() {
    const mat = new THREE.Matrix4();
    mesh.getMatrixAt(0, mat);
    return new THREE.Vector3(0, 1, 0).transformDirection(mat);
  }
  return { app, mesh, frame, key, direction, select: (value) => events.emit('weather-field', value) };
}

test('a solar-wind selection outlives hover and yields to other previews', (t) => {
  const { app, mesh, frame, key, direction, select } = setup(t);
  app.emph = { ids: new Set(['sw']) };
  frame();
  assert.equal(mesh.visible, true);
  assert.equal(app.reach, undefined);
  select({ key: 'wind' });
  app.emph = null;
  assert.equal(frame(), 'wind');
  assert.ok(app.reach > 30 * R_E_AU);
  assert.equal(key.hidden, false);
  assert.ok(direction().x < -0.999);
  const first = mesh.instanceMatrix.array.slice();
  app.st.flow += 0.25;
  frame();
  assert.notDeepEqual(mesh.instanceMatrix.array, first);
  app.reducedMotion = true;
  frame();
  const still = mesh.instanceMatrix.array.slice();
  app.st.flow += 0.25;
  frame();
  assert.deepEqual(mesh.instanceMatrix.array, still);
  app.emph = { ids: new Set(['gcr_p']) };
  frame();
  assert.equal(mesh.visible, false);
  app.emph = null;
  frame();
  assert.equal(mesh.visible, true);
  select(null);
  frame();
  assert.equal(mesh.visible, false);
  assert.equal(key.hidden, true);
  assert.equal(app.reach, null);
  app.spotId = 'sw';
  assert.equal(frame(), 'wind');
  assert.equal(mesh.visible, true);
  app.spotId = null;
  frame();
  assert.equal(mesh.visible, false);
});

test('Bz flips along GSM north and distinguishes zero from missing data', (t) => {
  const { app, mesh, frame, key, direction, select } = setup(t);
  app.earth.geo.rotation.y = 0.21;
  app.earth.eq.rotation.x = 0.31;
  app.earth.gse.rotation.z = 0.4;
  for (const [bz, mode] of [
    [3, 'north'],
    [-3, 'south'],
    [0, 'zero'],
    [null, 'missing'],
    [undefined, 'missing'],
  ]) {
    select({ key: 'mag', bz });
    frame();
    assert.equal(key.dataset.direction, mode);
    assert.equal(mesh.visible, !!bz);
    if (bz) {
      const vector = direction();
      assert.ok(Math.abs(vector.x) < 1e-6);
      assert.ok(vector.z * Math.sign(bz) > 0.85);
      assert.ok(vector.y * Math.sign(bz) < -0.1);
    }
  }
  select({ key: 'kp' });
  frame();
  assert.equal(key.hidden, true);
  assert.equal(mesh.visible, false);
});
