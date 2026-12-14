import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { indexEvent, lineage, chainClock, samplePath, lead } from '../src/history.js';
import air from '../../../site/static/events/atmosphere.json' with { type: 'json' };
import { started } from '../src/tracks.js';
test('positron ancestry is a path, with lower intensity on the sibling and the two annihilation photons', () => {
  const tree = indexEvent(air),
    i = tree.ids.get(5901);
  const { path, roles, offspring } = lineage(tree, i);
  assert.deepEqual(
    path.map((j) => air.tracks[j].id),
    [1, 17, 5449, 5901],
  );
  assert.ok(
    roles[i] > roles[0] &&
      roles[0] > roles[tree.ids.get(5917)] &&
      roles[tree.ids.get(5917)] > roles[tree.ids.get(5900)],
  );
  assert.deepEqual(
    offspring.slice(-2).map((j) => air.tracks[j].id),
    [5917, 5918],
  );
  const replay = chainClock(air, path);
  const end = air.tracks[i].points.at(-1);
  assert.equal(replay.at(0), 0);
  assert.equal(replay.at(replay.duration + 1), end[0] / air.durationNs);
  let last = 0;
  for (let k = 0; k <= 200; k++) {
    const u = replay.at((k * replay.duration) / 200);
    assert.ok(u >= last);
    last = u;
    assert.ok(samplePath(air, path, u).every(Number.isFinite));
  }
});
for (const [id, target, total] of [
  ['wall', 'Al27', 2447],
  ['atmosphere', 'N14', 48678],
]) {
  test(id + ' tally matches the exact event, time window and target', () => {
    const dir = new URL('../../../site/static/', import.meta.url);
    const data = readFileSync(new URL('events/' + id + '.json', dir));
    const e = JSON.parse(data);
    const t = JSON.parse(readFileSync(new URL('tallies/' + id + '.json', dir)));
    assert.equal(t.eventSha256, createHash('sha256').update(data).digest('hex'));
    assert.equal(t.impactTarget.species, target);
    assert.equal(t.displayedSecondaries, e.tracks.length - 1);
    assert.equal(t.timesNs.length, total);
    assert.equal(started(t.timesNs, e.durationNs), total);
    assert.equal(started(t.timesNs, -1), 0);
    assert.equal(started(t.timesNs, e.impactNs - 1e-6), id === 'wall' ? 354 : 0);
  });
}

test('illustrated approach joins each recorded primary without a position or speed jump', () => {
  for (const file of [
    'wall',
    'wall-alpha',
    'wall-gamma',
    'wall-proton',
    'atmosphere',
    'atmosphere-alpha',
    'atmosphere-gamma',
    'atmosphere-Fe56',
  ]) {
    const event = JSON.parse(
      readFileSync(new URL('../../../site/static/events/' + file + '.json', import.meta.url)),
    );
    const y = (u) => samplePath(event, [0], u)[1];
    assert.ok(y(-lead) > (event.id === 'wall' ? 7 : 7 * 40000));
    assert.equal(y(0), event.tracks[0].points[0][2]);
    const step = 1e-7;
    const ratio = (y(-step) - y(0)) / (y(0) - y(step));
    assert.ok(Math.abs(ratio - 1) < 0.0001, file);
  }
});
