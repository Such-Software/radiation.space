import { shells } from '../src/guide/shells.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { chartBranches, elements, isotopes, lookup, transitions } from '../src/guide/nuclides.js';
import { packing } from '../src/guide/nucleus.js';
import { Worker } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { once } from 'node:events';

test('every ground state preserves nucleon counts while lowering the potential or holding it fixed', async () => {
  assert.equal(elements.size, 118);
  assert.equal(isotopes.size, 3383);
  const stride = Math.min(6, availableParallelism());
  const results = await Promise.all(
    Array.from({ length: stride }, async (_, offset) => {
      const worker = new Worker(new URL('./nucleus-catalog.js', import.meta.url), {
        workerData: { offset, stride },
      });
      const [count] = await once(worker, 'message');
      return count;
    }),
  );
  assert.equal(
    results.reduce((total, count) => total + count, 0),
    isotopes.size,
  );
});
test('default isotope, stability and time bounds', () => {
  assert.equal(elements.get(6).example.id, 'C-12');
  assert.equal(isotopes.get('H-1').status, 'Stable');
  assert.equal(isotopes.get('Na-17').status, 'Unknown');
  assert.equal(isotopes.get('N-24').life, '<52 ns');
  assert.match(isotopes.get('B-16').life, /^>/);
  assert.equal(isotopes.get('H-4').life, 'unknown');
});
test('decay choices keep the mode and daughter together', () => {
  const choices = (id) =>
    transitions(isotopes.get(id)).map(({ mode, daughter }) => [mode.actor, daughter?.id]);
  assert.deepEqual(choices('C-12'), []);
  assert.deepEqual(choices('C-14'), [['beta_minus', 'N-14']]);
  assert.deepEqual(choices('F-18'), [
    ['beta_plus', 'O-18'],
    ['electron_capture', 'O-18'],
  ]);
  assert.deepEqual(choices('Be-8'), [['alpha', 'He-4']]);
  assert.deepEqual(choices('Fm-242'), [['fission', undefined]]);
});

test('isotope search and alternative branches', () => {
  assert.equal(lookup('3-H'), lookup('h3'));
  assert.equal(lookup('3-H').id, 'H-3');
  assert.equal(lookup('6').id, 'C-12');
  assert.equal(lookup('C-999'), undefined);
  assert.deepEqual(
    transitions(lookup('252-Cf')).map((x) => x.mode.actor),
    ['alpha', 'fission'],
  );
});

test('chart colors distinguish stable copper, decay families and extra branches', () => {
  const modes = (id) => chartBranches(lookup(id)).map((x) => x.mode);
  assert.deepEqual(modes('Cu-63'), ['Stable']);
  assert.deepEqual(modes('Cu-64'), ['EC+B+', 'B-']);
  assert.deepEqual(modes('Cu-65'), ['Stable']);
  assert.deepEqual(modes('Cu-66'), ['B-']);
  assert.deepEqual(modes('Cf-252'), ['A', 'SF']);
  assert.deepEqual(modes('Na-17'), ['Unknown']);
  const colors = new Map();
  for (const row of isotopes.values()) {
    const branches = chartBranches(row);
    if (row.status === 'Radioactive') assert.equal(branches.length, row.modes.length || 1);
    for (const { mode, mark, label, color } of branches) {
      assert.ok(mark && label && color);
      colors.set(mode, color);
    }
  }
  assert.equal(new Set(colors.values()).size, colors.size);
});

test('Fe-56 rotation preserves separated sphere surfaces', () => {
  const sites = packing({ z: 26, a: 56 });
  for (const [i, p] of sites.entries()) {
    for (const q of sites.slice(i + 1)) assert.ok(Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) > 1.999);
  }
  assert.equal(lookup('Cf').id, 'Cf-252');
});
test('all elements have repeatable, finite radial samples and one count marker per electron', () => {
  const first = shells(26, 0);
  for (let z = 1; z <= 118; z++) {
    const { points, markers } = shells(z, 0);
    assert.equal(markers.length, z);
    assert.equal(points.length, 6000);
    assert.ok(points.every((p) => Number.isFinite(p.x + p.y + p.z)));
  }
  assert.deepEqual(shells(26, 0), first);
  assert.notDeepEqual(shells(26, 1).points[0], first.points[0]);
});
