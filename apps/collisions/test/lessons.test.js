import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { lessons } from '../src/lessons.js';
import { entries } from '../src/tracks.js';
const dir = new URL('../../../site/static/events/', import.meta.url);
for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
  test(file + ' teaches the selected event, including on rewind', () => {
    const event = JSON.parse(readFileSync(new URL(file, dir)));
    const air = event.id === 'atmosphere';
    const cue = lessons(event, file === event.id + '.json', air ? [] : entries(event));
    const hit = cue(event.impactNs);
    assert.equal(hit.track.process, event.impactProcess);
    assert.equal(hit.point[0], event.impactNs);
    assert.doesNotMatch(hit.text, /undefined/);
    if (event.impactProcess === 'conv') {
      assert.equal(hit.title, 'Pair production');
      assert.equal(hit.track.species, 'e+');
      assert.equal(hit.other.species, 'e-');
      assert.deepEqual(hit.track.points[0], hit.other.points[0]);
    }
    if (file === 'atmosphere.json') {
      assert.match(hit.text, /nitrogen-14/);
      const guided = (id) => cue(event.tracks.find((t) => t.id === id).points[0][0], true);
      assert.equal(guided(5917).title, 'Annihilation');
      assert.equal(guided(5901).title, 'Pair production');
      assert.equal(guided(5449).title, 'Pion decay');
    }
    const end = cue(event.durationNs);
    if (!air) assert.ok(end.text.startsWith(String(entries(event).length) + ' '));
    assert.equal(cue(0).track.id, 1);
    assert.equal(cue(event.impactNs), hit);
  });
}
